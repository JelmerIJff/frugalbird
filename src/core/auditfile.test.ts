import { describe, expect, it } from 'vitest';
import { XSD_SHA256, consistencyProblems, xsdErrors } from '../../tests/helpers/auditfile';
import { type AuditfileBooks, type AuditfileEntry, type AuditfileLine, AuditfileError, buildAuditfile } from './auditfile';
import { STANDARD_CHART, STANDARD_VAT_CODES } from './seed-data';
import { type ImportMapping, accountBalances, deriveOpenItems, parseXaf, suggestAccountMapping, suggestVatCodeMapping, validateMapping } from './xaf';
import { child, children, parseXml, textAt } from './xml';

const roleOf = new Map(STANDARD_CHART.map((a) => [a.code, a.systemRole ?? null]));
let nextNo = 0;

type L = [account: string, cents: number, over?: Partial<AuditfileLine>];
function entry(date: string, sourceType: AuditfileEntry['sourceType'], lines: L[], over: Partial<AuditfileEntry> = {}): AuditfileEntry {
  const entryNo = ++nextNo;
  return {
    entryNo, date, sourceType, description: `Boeking ${entryNo}`, createdVia: 'ui', createdByName: 'Test Boekhouder', document: null, bank: null,
    lines: lines.map(([accountId, amountCents, o], i) => ({ lineNo: i + 1, accountId, amountCents, description: null, vatCode: null, vatRubric: null, vatComponent: null, contactId: null, documentNumber: null, ...o })),
    ...over,
  };
}
const base = (vatCode: string, vatRubric: AuditfileLine['vatRubric'] = null): Partial<AuditfileLine> => ({ vatCode, vatRubric, vatComponent: vatRubric ? 'base' : null });
const vat = (vatCode: string, vatRubric: AuditfileLine['vatRubric']): Partial<AuditfileLine> => ({ vatCode, vatRubric, vatComponent: 'vat' });

const CUSTOMER = '01a2ace8-8cfb-7ca4-8cc1-40bc30312467';
const SUPPLIER = '01a2ace8-8cfb-7ca4-8cc1-40bc30312468';
const contact = (id: string, over: Partial<AuditfileBooks['contacts'][number]> = {}): AuditfileBooks['contacts'][number] => ({
  id, name: 'Klant', email: null, kvkNumber: null, vatId: null, countryCode: 'NL', isCustomer: true, isSupplier: false, addressLine1: null, addressLine2: null, postalCode: null, city: null, ...over,
});

function books(entries: AuditfileEntry[], over: Partial<AuditfileBooks> = {}): AuditfileBooks {
  return {
    year: 2025, createdOn: '2026-02-01', softwareVersion: '0.4.0', withVat: true,
    company: { name: 'Voorbeeld', kvkNumber: '12345678', vatId: 'NL123456789B01', countryCode: 'NL', addressLine1: 'Kanaalweg 1', addressLine2: null, postalCode: '3526 KL', city: 'Utrecht' },
    accounts: STANDARD_CHART.map((a) => ({ id: a.code, code: a.code, name: a.name, type: a.type, systemRole: a.systemRole ?? null })),
    vatCodes: STANDARD_VAT_CODES.map((c) => ({ ...c, archived: false })),
    contacts: [contact(CUSTOMER), contact(SUPPLIER, { name: 'Leverancier', isCustomer: false, isSupplier: true })],
    entries, ...over,
  };
}

async function valid(b: AuditfileBooks) {
  const file = buildAuditfile(b);
  expect(await xsdErrors(file.xml)).toEqual([]);
  expect(consistencyProblems(file.xml)).toEqual([]);
  return { ...file, root: parseXml(file.xml), parsed: parseXaf(file.xml) };
}
const company = (root: ReturnType<typeof parseXml>) => child(root, 'company')!;
const journalsOf = (root: ReturnType<typeof parseXml>) => children(child(company(root), 'transactions'), 'journal');
const transactionsOf = (root: ReturnType<typeof parseXml>) => journalsOf(root).flatMap((j) => children(j, 'transaction'));
/** In the order of the bookings, not of the journals. */
const vatAmounts = (parsed: ReturnType<typeof parseXaf>) => [...parsed.transactions].sort((a, b) => Number(a.nr) - Number(b.nr)).map((t) => t.lines.map((l) => l.vat.map((v) => v.amountCents)));

const sale = () => entry('2025-02-10', 'sales_invoice', [['1100', 12100, { contactId: CUSTOMER }], ['8000', -10000, base('V21', '1a')], ['1500', -2100, vat('V21', '1a')]], {
  document: { number: '2025-0001', issuedOn: '2025-02-10', deliveredOn: '2025-01-31', contactId: CUSTOMER, currency: 'EUR', totalForeignCents: null },
});

describe('the official XSD', () => {
  it('is the published file, unchanged', () => {
    expect(XSD_SHA256).toBe('a6f35d4639deb3c4a4dc1b060cbf946558c8d3291a84ff6a75de2a0f6590dd82');
  });

  it('finds mistakes: the check itself works', async () => {
    const { xml } = buildAuditfile(books([sale()]));
    expect(await xsdErrors(xml.replace('<curCode>EUR</curCode>', ''))).not.toEqual([]);
    expect(await xsdErrors(xml.replace('<amntTp>D</amntTp>', '<amntTp>X</amntTp>'))).not.toEqual([]);
    expect(consistencyProblems(xml.replace(/<totalDebit>[^<]+</, '<totalDebit>1.00<'))).toContain('openingBalance: totalDebit');
  });
});

describe('header and master data', () => {
  it('names the year, the software and the business', async () => {
    const { root, startDate, endDate } = await valid(books([sale()]));
    expect([startDate, endDate]).toEqual(['2025-01-01', '2025-12-31']);
    const h = child(root, 'header')!;
    expect(['fiscalYear', 'curCode', 'dateCreated', 'softwareDesc', 'softwareVersion', 'RGSVersion'].map((n) => textAt(h, n))).toEqual(['2025', 'EUR', '2026-02-01', 'Daelder', '0.4.0', null]);
    expect(['Commercenr', 'companyName', 'taxRegistrationCountry', 'taxRegIdent'].map((n) => textAt(company(root), n))).toEqual(['12345678', 'Voorbeeld', 'NL', 'NL123456789B01']);
    const address = child(company(root), 'streetAddress')!;
    // Street and number in one field: number and extension are there, empty (FunHie, B131).
    expect(address.children.map((c) => [c.name, c.text])).toEqual([['streetname', 'Kanaalweg 1'], ['number', ''], ['numberExtension', ''], ['city', 'Utrecht'], ['postalCode', '3526 KL'], ['country', 'NL']]);
  });

  it('escapes and cuts text to what the XSD allows', async () => {
    const name = 'Jansen & Zn <"B.V."> \u0001Café \u{1F600} Łódź ' + '\u{1F600}'.repeat(60);
    const { parsed } = await valid(books([entry('2025-03-01', 'manual', [['4200', 100, { description: 'a & b < c > d\nregel twee' }], ['1000', -100]], { description: 'Größe & <maat> ]]>' })], {
      company: { ...books([]).company, name, addressLine1: 'x'.repeat(300), postalCode: '12345678901234', city: 'y'.repeat(80) },
      contacts: [contact(CUSTOMER, { name, email: 'a&b@example.test', addressLine1: 'Straße 5', addressLine2: 'Hinterhaus', countryCode: 'DE' })],
    }));
    expect(parsed.company.name).toMatch(/^Jansen & Zn <"B\.V\."> {2}Café \u{1F600} Łódź/u);
    expect([...parsed.customersSuppliers[0]!.name].length).toBe(50);
    expect(parsed.customersSuppliers[0]!.name).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])/);
    expect(parsed.customersSuppliers[0]!.address?.street).toBe('Straße 5, Hinterhaus');
    expect(parsed.transactions[0]!.description).toBe('Größe & <maat> ]]>');
    expect(parsed.transactions[0]!.lines[0]!.description).toBe('a & b < c > d\nregel twee');
  });

  it('leaves the VAT number of the business empty when there is none (O23), and says so with VAT returns', async () => {
    const none = await valid(books([sale()], { company: { ...books([]).company, vatId: null } }));
    expect(child(company(none.root), 'taxRegIdent')!.text).toBe('');
    expect(none.notices).toEqual([expect.stringMatching(/btw-id/)]);
    const withoutVat = await valid(books([entry('2025-02-01', 'manual', [['4200', 100], ['1000', -100]])], { withVat: false, company: { ...books([]).company, vatId: null } }));
    expect(withoutVat.notices).toEqual([]);
  });

  it('gives each relation its type, the ISO country of its VAT number and an id of at most 35 characters', async () => {
    const { root } = await valid(books([sale()], {
      // The place of business of the company, not the country of its VAT number (FunHie).
      company: { ...books([]).company, vatId: 'DE123456789' },
      contacts: [contact(CUSTOMER, { vatId: 'EL 123.456.789', countryCode: 'GR' }), contact(SUPPLIER, { isSupplier: true, vatId: 'XI123456789', countryCode: 'IE' }), contact('01a2ace8-8cfb-7ca4-8cc1-40bc30312469', { isCustomer: false }), contact('01a2ace8-8cfb-7ca4-8cc1-40bc3031246a', { vatId: 'EU528000001', countryCode: 'US' })],
    }));
    expect(textAt(company(root), 'taxRegistrationCountry')).toBe('NL');
    const rows = children(child(company(root), 'customersSuppliers'), 'customerSupplier').map((c) => ['custSupID', 'taxRegistrationCountry', 'taxRegIdent', 'custSupTp'].map((n) => textAt(c, n)));
    expect(rows).toEqual([
      ['01a2ace88cfb7ca48cc140bc30312467', 'GR', 'EL123456789', 'C'],
      ['01a2ace88cfb7ca48cc140bc30312468', 'GB', 'XI123456789', 'B'],
      ['01a2ace88cfb7ca48cc140bc30312469', null, null, null],
      ['01a2ace88cfb7ca48cc140bc3031246a', 'US', 'EU528000001', 'C'],
    ]);
  });

  it('gives a relation its open balance at the start and the end, and none when both sides are open (O25)', async () => {
    const { root } = await valid(books([
      entry('2024-12-01', 'sales_invoice', [['1100', 5000, { contactId: CUSTOMER }], ['8000', -5000]]),
      entry('2025-02-01', 'bank_transaction', [['1000', 5000], ['1100', -5000, { contactId: CUSTOMER }]]),
      entry('2025-03-01', 'sales_invoice', [['1100', 700, { contactId: SUPPLIER }], ['8000', -700]]),
      entry('2025-03-02', 'purchase_document', [['4200', 300], ['1600', -300, { contactId: SUPPLIER }]]),
    ]));
    const rows = children(child(company(root), 'customersSuppliers'), 'customerSupplier').map((c) => ['opBalDesc', 'opBalTp', 'clBalDesc', 'clBalTp'].map((n) => textAt(c, n)));
    expect(rows).toEqual([['50.00', 'D', '0.00', 'D'], ['0.00', 'D', null, null]]);
  });

  it('gives no relation a balance when debtors or creditors have amounts without a relation, as after an import', async () => {
    const { root } = await valid(books([
      entry('2025-01-01', 'opening_balance', [['1100', 50000], ['0500', -50000]]),
      entry('2025-03-01', 'bank_transaction', [['1000', 20000], ['1100', -20000, { contactId: CUSTOMER }]]),
    ]));
    for (const c of children(child(company(root), 'customersSuppliers'), 'customerSupplier')) expect(['opBalDesc', 'clBalDesc'].map((n) => textAt(c, n))).toEqual([null, null]);
  });

  it('always has the parts with master data, also when they are empty (Toelichting 3.2)', async () => {
    const { root } = await valid(books([entry('2025-02-01', 'manual', [['4200', 100], ['1000', -100]])], { withVat: false, contacts: [] }));
    expect(child(company(root), 'customersSuppliers')!.children).toEqual([]);
    expect(child(company(root), 'vatCodes')!.children).toEqual([]);
  });

  it('has every account, and only the VAT codes that are used when there are no VAT returns', async () => {
    const withVat = await valid(books([sale()]));
    expect(withVat.parsed.accounts).toHaveLength(STANDARD_CHART.length);
    expect(withVat.parsed.accounts.filter((a) => a.kind === 'profit_loss').map((a) => a.id)).toEqual(STANDARD_CHART.filter((a) => a.type === 'revenue' || a.type === 'expense').map((a) => a.code));
    expect(withVat.parsed.vatCodes).toHaveLength(STANDARD_VAT_CODES.length);
    expect(withVat.parsed.vatCodes.find((c) => c.id === 'IEUD')).toMatchObject({ rubrics: ['4b', '5b'], payAccountId: '1500', claimAccountId: '1400' });
    expect(withVat.parsed.vatCodes.find((c) => c.id === 'V21')).toMatchObject({ rubrics: ['1a'], payAccountId: '1500', claimAccountId: null });
    const without = await valid(books([entry('2025-02-01', 'purchase_document', [['4200', 100, base('IGEEN')], ['1600', -100]])], { withVat: false }));
    expect(without.parsed.vatCodes.map((c) => c.id)).toEqual(['IGEEN']);
  });
});

describe('opening balance and transactions', () => {
  it('has what was there before the year as opening balance, also result that was not closed (B133)', async () => {
    const { parsed } = await valid(books([
      entry('2024-11-01', 'manual', [['1000', 9000], ['8000', -9000]]),
      entry('2024-12-01', 'manual', [['4200', 2500], ['1000', -2500]]),
      entry('2025-02-01', 'manual', [['4200', 1000], ['1000', -1000]]),
      entry('2026-01-05', 'manual', [['4200', 77777], ['1000', -77777]]),
    ]));
    expect(parsed.opening!.lines.map((l) => [l.accountId, l.amountCents])).toEqual([['1000', 6500], ['4200', 2500], ['8000', -9000]]);
    expect(parsed.transactions).toHaveLength(1);
    expect(accountBalances(parsed).get('4200')).toMatchObject({ openingCents: 2500, debitCents: 1000, closingCents: 3500 });
  });

  it('never has an imported opening balance among the transactions; halfway the year the file starts there (B132)', async () => {
    const on = (date: string) => books([entry(date, 'opening_balance', [['1000', 500], ['0500', -500]]), entry('2025-08-20', 'ledger_import', [['4200', 100], ['1000', -100]])]);
    for (const date of ['2025-01-01', '2025-05-15']) {
      const { parsed, startDate, root } = await valid(on(date));
      expect(startDate).toBe(date);
      expect(parsed.opening!.lines).toHaveLength(2);
      expect(parsed.transactions).toHaveLength(1);
      expect(children(child(company(root), 'periods'), 'period').map((p) => textAt(p, 'periodNumber'))).toEqual(date.endsWith('01-01') ? ['1', '2', '3', '4'] : ['2', '3', '4']);
    }
    // The app does not allow bookings before it. If they were there, it would be an ordinary change, as in the reports (B56).
    const both = await valid({ ...on('2025-05-15'), entries: [entry('2025-02-01', 'manual', [['4200', 100], ['1000', -100]]), ...on('2025-05-15').entries] });
    expect(both.startDate).toBe('2025-01-01');
    expect(both.parsed.opening?.lines ?? []).toEqual([]);
    expect(both.parsed.transactions).toHaveLength(3);
  });

  it('puts each entry in its journal, with the references the books have', async () => {
    const bank = { accountId: '1000', iban: 'NL13TEST0123456789', counterpartyIban: 'NL02XBNK0000000001', reference: 'REF-1' };
    const { root } = await valid(books([
      sale(),
      entry('2025-04-02', 'purchase_document', [['4210', 1600, base('IGEEN')], ['1600', -1600, { contactId: SUPPLIER }]], { document: { number: 'US-9', issuedOn: '2025-04-01', deliveredOn: null, contactId: SUPPLIER, currency: 'USD', totalForeignCents: 2000 }, createdVia: 'mcp' }),
      entry('2025-04-03', 'bank_transaction', [['1000', 12100], ['1100', -12100, { contactId: CUSTOMER, documentNumber: '2025-0001' }]], { bank }),
      entry('2025-04-04', 'vat_return', [['1500', 2100], ['1550', -2100]], { createdVia: 'system', createdByName: null }),
    ]));
    expect(journalsOf(root).map((j) => ['jrnID', 'jrnTp', 'offsetAccID'].map((n) => textAt(j, n)))).toEqual([['VERKOOP', 'S', null], ['INKOOP', 'P', null], ['BANK-1000', 'B', '1000'], ['MEMORIAAL', 'M', null]]);
    const [s, p, b, v] = transactionsOf(root);
    const line = (t: typeof s, i: number) => Object.fromEntries(children(t, 'trLine')[i]!.children.map((c) => [c.name, c.children.length ? c.children.map((x) => x.text) : c.text]));
    expect(line(s, 1)).toEqual({ nr: '2', accID: '8000', docRef: '2025-0001', effDate: '2025-02-10', settDate: '2025-01-31', amnt: '100.00', amntTp: 'C', custSupID: CUSTOMER.replaceAll('-', ''), invRef: '2025-0001', vat: ['V21', '21.000', '21.00', 'C'] });
    expect(line(p, 1)).toMatchObject({ docRef: 'US-9', effDate: '2025-04-01', currency: ['USD', '20.00'] });
    expect(line(p, 0)).not.toHaveProperty('currency');
    expect(line(b, 0)).toMatchObject({ docRef: 'REF-1', effDate: '2025-04-03', bankAccNr: bank.iban, offsetBankAccNr: bank.counterpartyIban });
    expect(line(b, 1)).toMatchObject({ invRef: '2025-0001' });
    expect(line(b, 1)).not.toHaveProperty('bankAccNr');
    expect([s, p, b, v].map((t) => [textAt(t, 'periodNumber'), textAt(t, 'Source'), textAt(t, 'User')])).toEqual([
      ['1', 'Daelder', 'Test Boekhouder'], ['2', 'Daelder (MCP)', 'Test Boekhouder'], ['2', 'Daelder', 'Test Boekhouder'], ['2', 'Daelder', null],
    ]);
    expect(line(v, 0).docRef).toBe(textAt(v, 'nr'));
  });

  it('leaves the foreign amount out when euro VAT was added to it: the books only have it without VAT', async () => {
    const { xml } = await valid(books([
      entry('2025-04-02', 'purchase_document', [['4210', 9000, base('I21')], ['1400', 1890, vat('I21', '5b')], ['1600', -10890, { contactId: SUPPLIER }]], { document: { number: 'US-1', issuedOn: '2025-04-02', deliveredOn: null, contactId: SUPPLIER, currency: 'USD', totalForeignCents: 10000 } }),
    ]));
    expect(xml).not.toContain('<currency>');
    // Reverse charge adds nothing to what the supplier gets.
    const reverse = await valid(books([
      entry('2025-04-02', 'purchase_document', [['4210', 9000, base('IBEUD', '4a')], ['1400', 1890, vat('IBEUD', '5b')], ['1500', -1890, vat('IBEUD', '4a')], ['1600', -9000, { contactId: SUPPLIER }]], { document: { number: 'US-2', issuedOn: '2025-04-02', deliveredOn: null, contactId: SUPPLIER, currency: 'USD', totalForeignCents: 10000 } }),
    ]));
    expect(reverse.xml).toContain('<currency><curCode>USD</curCode><curAmnt>100.00</curAmnt></currency>');
  });

  it('refuses a year with nothing in it', () => {
    expect(() => buildAuditfile(books([]))).toThrow(AuditfileError);
    expect(() => buildAuditfile(books([entry('2026-01-05', 'manual', [['4200', 1], ['1000', -1]])]))).toThrow(AuditfileError);
  });

  it('keeps amounts exact far above what a float can add up', async () => {
    const big = 9_007_199_254_740_000;
    // Our own import refuses totals like this; the file itself is right.
    const { xml } = buildAuditfile(books([1, 2, 3].map(() => entry('2025-02-01', 'manual', [['1000', big + 1], ['0500', -big - 1]]))));
    expect(await xsdErrors(xml)).toEqual([]);
    expect(consistencyProblems(xml)).toEqual([]);
    expect(textAt(company(parseXml(xml)), 'transactions', 'totalDebit')).toBe('270215977642200.03');
  });
});

describe('VAT on the base lines (B135)', () => {
  it('has the VAT that was booked, spread over the base lines of the code', async () => {
    const { parsed } = await valid(books([
      // Three lines of 2.50: the VAT is rounded once, on 7.50.
      entry('2025-02-01', 'sales_invoice', [['1100', 908], ['8000', -250, base('V21', '1a')], ['8100', -250, base('V21', '1a')], ['8900', -250, base('V21', '1a')], ['1500', -158, vat('V21', '1a')]]),
      // A supplier that rounds differently.
      entry('2025-02-02', 'purchase_document', [['4200', 1000, base('I21')], ['1400', 211, vat('I21', '5b')], ['1600', -1211]]),
      // Reverse charge: the deduction.
      entry('2025-02-03', 'purchase_document', [['4210', 8000, base('IEUD', '4b')], ['1400', 1680, vat('IEUD', '5b')], ['1500', -1680, vat('IEUD', '4b')], ['1600', -8000]]),
      // A credit note.
      entry('2025-02-04', 'sales_invoice', [['1100', -12100], ['8000', 10000, base('V21', '1a')], ['1500', 2100, vat('V21', '1a')]]),
      // Codes without VAT.
      entry('2025-02-05', 'sales_invoice', [['1100', 500], ['8000', -500, base('V0', '1e')]]),
      // A manual entry with a base and no VAT.
      entry('2025-02-06', 'manual', [['4200', 1000, base('I21')], ['4300', 500, base('I21')], ['1000', -1500]]),
    ]));
    const amounts = vatAmounts(parsed);
    expect(amounts[0]!.flat().reduce((a, b) => a! + b!, 0)).toBe(-158);
    expect(amounts[0]!.slice(1, 4).every((v) => v.length === 1 && v[0]! <= -52 && v[0]! >= -54)).toBe(true);
    expect(amounts.slice(1)).toEqual([[[211], [], []], [[1680], [], [], []], [[], [2100], []], [[], [0]], [[0], [0], []]]);
  });

  it('leaves out what has no place next to a base line, and says so (O24)', async () => {
    const { parsed, notices } = await valid(books([
      entry('2025-02-01', 'manual', [['1400', 50, vat('I21', '5b')], ['4920', -50]]),
      entry('2025-02-02', 'manual', [['4210', 1000, base('IEUD', '4b')], ['1400', 210, vat('IEUD', '5b')], ['1000', -1210]]),
    ]));
    expect(vatAmounts(parsed).flat(2)).toEqual([]);
    expect(notices).toEqual([expect.stringMatching(/^Bij 2 boekingen/)]);
  });
});

describe('reading it back with our own import', () => {
  const chart = STANDARD_CHART.map((a) => ({ code: a.code, name: a.name, type: a.type, systemRole: a.systemRole ?? null }));

  it('suggests the own account and VAT code for everything, and the mapping is complete', async () => {
    const { parsed } = await valid(books([
      sale(),
      entry('2025-02-05', 'sales_invoice', [['1100', 500], ['8000', -500, base('VVRIJ')]]),
      entry('2025-02-06', 'purchase_document', [['4240', 4000, base('IEUG', '4b')], ['4210', 100, base('IGEEN')], ['1400', 840, vat('IEUG', '5b')], ['1500', -840, vat('IEUG', '4b')], ['1600', -4100]]),
      entry('2025-12-31', 'year_close', [['8000', 10500], ['4240', -4000], ['4210', -100], ['0500', -6400]]),
    ]));
    const accounts = suggestAccountMapping(parsed, chart);
    for (const [id, s] of accounts) expect(s).toEqual({ kind: 'existing', code: id });
    const codes = suggestVatCodeMapping(parsed, STANDARD_VAT_CODES);
    expect([...codes]).toEqual([['V21', 'V21'], ['VVRIJ', 'VVRIJ'], ['IGEEN', 'IGEEN'], ['IEUG', 'IEUG']]);
    expect(validateMapping(parsed, {
      accounts: new Map([...accounts].map(([id, s]) => [id, s.code])),
      targetRoles: roleOf, targetTypes: new Map(chart.map((a) => [a.code, a.type])),
      vatCodes: new Map([...codes].map(([id, code]) => [id, STANDARD_VAT_CODES.find((c) => c.code === code)!])),
    })).toEqual([]);
  });

  it('takes the account with the same code only when it is the same account', async () => {
    const extra = [
      { id: '1010', code: '1010', name: 'Lening van de bank', type: 'liability' as const, systemRole: null },
      { id: '0540', code: '0540', name: 'Agio', type: 'equity' as const, systemRole: null },
      { id: '1050', code: '1050', name: 'Creditcard', type: 'liability' as const, systemRole: null },
      { id: '8950', code: '8950', name: 'Workshops', type: 'revenue' as const, systemRole: null },
    ];
    const lines: L[] = [['1010', -500], ['0540', -300], ['1050', -100], ['8950', -200], ['1100', 1100, { contactId: CUSTOMER }]];
    const { parsed } = await valid(books([
      entry('2025-02-01', 'manual', lines),
      entry('2025-12-31', 'year_close', [['8950', 200], ['0500', -200]]),
    ], { accounts: [...books([]).accounts, ...extra] }));
    const plain = suggestAccountMapping(parsed, chart);
    // New accounts keep their code; the type follows the numbering of the chart, also when the closing made the balance zero.
    expect(plain.get('0540')).toEqual({ kind: 'new', code: '0540', name: 'Agio', type: 'equity' });
    expect(plain.get('8950')).toEqual({ kind: 'new', code: '8950', name: 'Workshops', type: 'revenue' });
    expect(plain.get('1050')).toEqual({ kind: 'new', code: '1050', name: 'Creditcard', type: 'liability' });
    // The same code is another account here, or already belongs to a bank account (B64).
    const bank = { code: '1010', name: 'Bank ING', type: 'asset' as const, systemRole: null };
    expect(suggestAccountMapping(parsed, [...chart, bank]).get('1010')).toMatchObject({ kind: 'new', name: 'Lening van de bank' });
    expect(suggestAccountMapping(parsed, [...chart, { ...bank, name: 'Lening van de bank', bankAccount: true }]).get('1010')).toMatchObject({ kind: 'new' });
    // An account with a role is that account, also after renaming it.
    expect(suggestAccountMapping(parsed, chart.map((a) => (a.code === '1100' ? { ...a, name: 'Klanten' } : a))).get('1100')).toEqual({ kind: 'existing', code: '1100' });
  });

  describe('which invoice was paid', () => {
    const invoice = (no: string, date: string, contactId = CUSTOMER) =>
      entry(date, 'sales_invoice', [['1100', 12100, { contactId }], ['8000', -10000, base('V21', '1a')], ['1500', -2100, vat('V21', '1a')]], { document: { number: no, issuedOn: date, deliveredOn: null, contactId, currency: 'EUR', totalForeignCents: null } });
    const paid = (no: string | null, date: string, cents = 12100) => entry(date, 'bank_transaction', [['1000', cents], ['1100', -cents, { contactId: CUSTOMER, documentNumber: no }]]);
    const openOf = async (entries: AuditfileEntry[], replace: (xml: string) => string = (x) => x) => {
      const file = parseXaf(replace((await valid(books(entries))).xml));
      const mapping: ImportMapping = {
        accounts: new Map(STANDARD_CHART.map((a) => [a.code, a.code])), targetRoles: roleOf, targetTypes: new Map(STANDARD_CHART.map((a) => [a.code, a.type])),
        vatCodes: new Map(STANDARD_VAT_CODES.map((c) => [c.code, c])),
      };
      return deriveOpenItems(file, mapping).items.map((i) => [i.number, i.openCents]);
    };

    it('reads it from the file, not from amount and date', async () => {
      const entries = [invoice('2025-0001', '2025-01-10'), invoice('2025-0002', '2025-02-10'), paid('2025-0002', '2025-03-01')];
      expect(await openOf(entries)).toEqual([['2025-0001', 12100]]);
      // Other software: the rule of B35, as before.
      expect(await openOf(entries, (x) => x.replace('<softwareDesc>Daelder<', '<softwareDesc>Ander<'))).toEqual([['2025-0002', 12100]]);
    });

    it('a payment that was taken back and booked again, and one in parts', async () => {
      const back = entry('2025-03-01', 'bank_transaction', [['1000', -12100], ['1100', 12100, { contactId: CUSTOMER, documentNumber: '2025-0002' }]]);
      expect(await openOf([invoice('2025-0001', '2025-01-10'), invoice('2025-0002', '2025-02-10'), paid('2025-0002', '2025-03-01'), back, paid('2025-0002', '2025-03-01', 5000)])).toEqual([['2025-0001', 12100], ['2025-0002', 7100]]);
    });

    it('two documents with the same number: the one with the amount of the payment', async () => {
      const bought = (cents: number, date: string) => entry(date, 'purchase_document', [['4200', cents, base('IGEEN')], ['1600', -cents, { contactId: SUPPLIER }]], { document: { number: 'F-1', issuedOn: date, deliveredOn: null, contactId: SUPPLIER, currency: 'EUR', totalForeignCents: null } });
      const pays = entry('2025-03-01', 'bank_transaction', [['1000', -20000], ['1600', 20000, { contactId: SUPPLIER, documentNumber: 'F-1' }]]);
      expect(await openOf([bought(10000, '2025-01-10'), bought(20000, '2025-02-10'), pays])).toEqual([['F-1', -10000]]);
    });

    it('what is paid too much stays with nobody, not on another invoice or the opening balance', async () => {
      expect(await openOf([invoice('2024-0009', '2024-12-10'), invoice('2025-0001', '2025-01-10'), invoice('2025-0002', '2025-02-10'), paid('2025-0001', '2025-03-01', 13000)])).toEqual([['Beginbalans 2025', 12100], ['2025-0002', 12100]]);
    });

    it('an invoice of an earlier year is in the opening balance, not one of this year with the same amount', async () => {
      expect(await openOf([invoice('2024-0009', '2024-12-10'), invoice('2025-0001', '2025-01-10'), paid('2024-0009', '2025-02-01')])).toEqual([['2025-0001', 12100]]);
      const back = entry('2025-02-01', 'bank_transaction', [['1000', -12100], ['1100', 12100, { contactId: CUSTOMER, documentNumber: '2024-0009' }]]);
      expect(await openOf([invoice('2024-0009', '2024-12-10'), invoice('2025-0001', '2025-01-10'), paid('2024-0009', '2025-02-01'), back, paid('2024-0009', '2025-02-01')])).toEqual([['2025-0001', 12100]]);
    });
  });

  it('does not do that for a file of other software, or when a code means something else here', async () => {
    const { xml } = buildAuditfile(books([sale()]));
    const other = parseXaf(xml.replace('<softwareDesc>Daelder<', '<softwareDesc>Ander pakket<'));
    expect(suggestAccountMapping(other, chart).get('8000')).toMatchObject({ kind: 'new' });
    const own = parseXaf(xml);
    expect(suggestAccountMapping(own, chart.map((a) => (a.code === '8000' ? { ...a, type: 'asset' as const } : a))).get('8000')).toMatchObject({ kind: 'new' });
    expect(suggestVatCodeMapping(own, STANDARD_VAT_CODES.map((c) => (c.code === 'V21' ? { ...c, rateBps: 1900 } : c))).get('V21')).toBeNull();
  });
});
