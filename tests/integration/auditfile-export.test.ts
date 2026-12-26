import '../helpers/storage';
import { beforeAll, describe, expect, it } from 'vitest';
import { ownerDb } from '../../src/db/admin';
import { bookBankTransaction, importBankFile, listBankTransactions, reverseBankBooking } from '../../src/services/bank';
import { closeFiscalYear, closeVatQuarter } from '../../src/services/closing';
import { createContact } from '../../src/services/contacts';
import { type Ctx } from '../../src/services/context';
import { requestExport } from '../../src/services/export';
import { createLedgerAccount } from '../../src/services/ledger-accounts';
import { createManualEntryDraft, postManualEntry } from '../../src/services/manual-entries';
import { ROLES } from '../../src/services/permissions';
import { bookPurchaseDocument, registerPrivatePayment, updatePurchaseDocumentDraft, uploadPurchaseDocument } from '../../src/services/purchases';
import { reopenPeriod } from '../../src/services/reopen';
import { getVatReport, listOpenItems, todayInNetherlands } from '../../src/services/reports';
import { exportAuditfile, expectSameBooks, trialBalance } from '../helpers/auditfile-round-trip';
import { ingCsv } from '../helpers/bank';
import { accountId, asOwner, createTenant, ownerUrl, vatCodeId } from '../helpers/db';
import { importAuditfile } from '../helpers/ledger-import';
import { tenantWithRoles } from '../helpers/members';
import { miniXaf } from '../helpers/mini-xaf';
import { answer, extractorAnswers, pdfBytes } from '../helpers/purchases';
import { completeSeller, dutchCustomer, finalInvoice, germanCustomer } from '../helpers/sales';

// PLAN.md fase 13: the auditfile (XAF 4.0) of a fiscal year from the service. Every file is checked with the
// official XSD and read back by our own import. Invented data. The bv and the MCP tool are in tests/mcp.

async function post(ctx: Ctx, date: string, description: string, lines: [code: string, cents: number, vat?: string][]) {
  const draft = await createManualEntryDraft(ctx, {
    date,
    description,
    lines: await Promise.all(lines.map(async ([code, amountCents, vat]) => ({ ledgerAccountId: await accountId(ctx.administrationId, code), amountCents, ...(vat ? { vatCodeId: await vatCodeId(ctx.administrationId, vat) } : {}) }))),
  });
  await postManualEntry(ctx, { id: draft.id });
}

async function purchase(ctx: Ctx, date: string, number: string, supplier: string, lines: [code: string, cents: number, vat: string][]) {
  extractorAnswers(answer());
  const up = await uploadPurchaseDocument(ctx, { filename: `${number}.pdf`, bytes: pdfBytes() });
  await updatePurchaseDocumentDraft(ctx, {
    id: up.id,
    newSupplier: { companyName: supplier, countryCode: 'NL' },
    invoiceNumber: number,
    invoiceDate: date,
    dueDate: null,
    lines: await Promise.all(lines.map(async ([code, amountCents, vat]) => ({ description: number, ledgerAccountId: await accountId(ctx.administrationId, code), amountCents, vatCodeId: await vatCodeId(ctx.administrationId, vat) }))),
  });
  return bookPurchaseDocument(ctx, { id: up.id });
}

async function reopenYear(ctx: Ctx, year: number) {
  const { db, close } = ownerDb(ownerUrl());
  try {
    await reopenPeriod(db, { administrationId: ctx.administrationId, email: `${ctx.userId}@example.test`, reason: 'Vergeten kosten', target: { kind: 'year', year } }, { confirm: true });
  } finally {
    await close();
  }
}

const count = (xml: string, part: string) => xml.split(part).length - 1;

describe('an eenmanszaak with VAT returns', () => {
  let ctx: Ctx;

  beforeAll(async () => {
    ({ ctx } = await createTenant('Auditfile eenmanszaak'));
    await completeSeller(ctx, 'Jansen & Zn <Café>');
    const customer = await dutchCustomer(ctx, { companyName: 'Müller & Søn <"Łódź"> \u{1F600}', email: 'post@example.test' });
    // 2024: revenue, a purchase with two lines at one rate, private, the bank.
    const inv = await finalInvoice(ctx, customer.id, { invoiceDate: '2024-02-10', deliveryDate: '2024-02-01', amountCents: 100099 });
    const bought = await purchase(ctx, '2024-03-01', 'L-1', 'Leverancier & Co', [['4200', 3333, 'I21'], ['4300', 3334, 'I21'], ['4600', 1000, 'I9']]);
    await registerPrivatePayment(ctx, { id: bought.id, date: '2024-03-01' });
    const imp = await importBankFile(ctx, {
      filename: 'bank.csv',
      bytes: ingCsv('NL13TEST0123456789', [
        { date: '2024-03-05', amountCents: 121120, name: 'Klant', iban: 'NL02XBNK0000000001', description: 'Betaling & dank <u>' },
        { date: '2024-06-10', amountCents: -5000, name: 'Eigen rekening', iban: 'NL02XBNK0000000003', description: 'Opname' },
      ]),
    });
    const txs = (await listBankTransactions(ctx, { bankAccountId: imp.bankAccountId, status: 'all' })).items;
    const paid = txs.find((t) => t.amountCents === 121120)!.id;
    const match = { type: 'match' as const, items: [{ kind: 'sales_invoice' as const, id: inv.id }] };
    await bookBankTransaction(ctx, { id: paid, booking: match });
    await reverseBankBooking(ctx, { id: paid });
    await bookBankTransaction(ctx, { id: paid, booking: match });
    await bookBankTransaction(ctx, { id: txs.find((t) => t.amountCents === -5000)!.id, booking: { type: 'private' } });
    // 2025: every kind of VAT, a credit side, an account of our own.
    await createLedgerAccount(ctx, { code: '4950', name: 'Kleding & <schoenen>', type: 'expense' });
    await finalInvoice(ctx, customer.id, { invoiceDate: '2025-01-20', amountCents: 1250 });
    await finalInvoice(ctx, customer.id, { invoiceDate: '2025-04-20', code: 'V9', amountCents: 999 });
    await finalInvoice(ctx, (await germanCustomer(ctx)).id, { invoiceDate: '2025-05-20', deliveryDate: '2025-05-19', code: 'VEUD', amountCents: 40000 });
    await purchase(ctx, '2025-06-01', 'L-2', 'Dienst EU', [['4210', 8000, 'IEUD'], ['4950', 1500, 'IGEEN']]);
    await finalInvoice(ctx, customer.id, { invoiceDate: '2025-08-01', amountCents: 5000 });
    const second = await finalInvoice(ctx, customer.id, { invoiceDate: '2025-08-02', amountCents: 5000 });
    await importBankFile(ctx, { filename: 'bank-2025.csv', bytes: ingCsv('NL13TEST0123456789', [{ date: '2025-09-01', amountCents: 6050, name: 'Klant', iban: 'NL02XBNK0000000001', description: 'Tweede' }], 216120) });
    const later = (await listBankTransactions(ctx, { bankAccountId: imp.bankAccountId, status: 'unprocessed' })).items;
    await bookBankTransaction(ctx, { id: later.find((t) => t.amountCents === 6050)!.id, booking: { type: 'match', items: [{ kind: 'sales_invoice', id: second.id }] } });
    await post(ctx, '2025-07-01', 'Afschrijving', [['4800', 20000], ['0110', -20000]]);
  }, 120_000);

  it('gives a valid file for a year that is not closed yet, and says so', async () => {
    const f = await exportAuditfile(ctx, 2024);
    expect(f).toMatchObject({ kind: 'export', exportKind: 'auditfile_xaf', originalFilename: 'DAEL2024.XAF', mimeType: 'application/xml', fileCount: 1 });
    expect(f.notices).toEqual([expect.stringContaining('2024 is nog niet afgesloten')]);
    expect(f.xml).toContain('<companyName>Jansen &amp; Zn &lt;Café&gt; Eenmanszaak</companyName>');
    expect(f.xml).toContain('<custSupName>Müller &amp; Søn &lt;"Łódź"&gt; \u{1F600}</custSupName>');
    expect(f.xml).not.toContain('<RGScode>');
    expect(f.xml).toContain('<bankAccNr>NL13TEST0123456789</bankAccNr><offsetBankAccNr>NL02XBNK0000000001</offsetBankAccNr>');
    expect(f.xml).toContain('<settDate>2024-02-01</settDate>');
    await expectSameBooks(ctx, 2024, f.xml, 'sole');
  });

  it('has the result of an earlier year that is not closed in the opening balance; the VAT reads back the same', async () => {
    const f = await exportAuditfile(ctx, 2025);
    const opening = f.xml.slice(f.xml.indexOf('<openingBalance>'), f.xml.indexOf('</openingBalance>'));
    expect(opening).toContain('<accID>8000</accID><amnt>1000.99</amnt><amntTp>C</amntTp>');
    const into = await expectSameBooks(ctx, 2025, f.xml, 'sole');
    const rubrics = async (c: Ctx, quarter: number) => Object.entries((await getVatReport(c, { year: 2025, quarter })).rubrics).map(([r, v]) => [r, v.baseCents, v.vatCents]);
    // Per quarter, because no delivery here is in another quarter than its invoice (B137).
    for (const quarter of [1, 2, 3, 4]) expect(await rubrics(into, quarter)).toEqual(await rubrics(ctx, quarter));
    // The second of two invoices with the same amount was paid: the first is still open, here and there.
    const open = async (c: Ctx) => (await listOpenItems(c, { date: '2025-12-31' })).items.map((i) => [i.kind, i.number, i.contactName?.slice(0, 5), i.openCents]).sort();
    expect(await open(into)).toEqual(await open(ctx));
    expect((await open(ctx)).filter(([, , , cents]) => cents === 6050)).toHaveLength(1);
  });

  it('has the closing, the counter entry of a reopening and the second closing as ordinary transactions', async () => {
    for (const quarter of [1, 2, 3, 4]) await closeVatQuarter(ctx, { year: 2024, quarter });
    await closeFiscalYear(ctx, { year: 2024 });
    const closed = await exportAuditfile(ctx, 2024);
    expect(closed.notices).toEqual([]);
    await expectSameBooks(ctx, 2024, closed.xml, 'sole');

    await reopenYear(ctx, 2024);
    const reopened = await exportAuditfile(ctx, 2024);
    expect(reopened.notices).toEqual([expect.stringContaining('2024 is nog niet afgesloten')]);
    expect(count(reopened.xml, '<transaction>')).toBe(count(closed.xml, '<transaction>') + 1);
    await expectSameBooks(ctx, 2024, reopened.xml, 'sole');

    await post(ctx, '2024-12-20', 'Vergeten kosten', [['4520', 1000], ['0510', -1000]]);
    await closeFiscalYear(ctx, { year: 2024 });
    const again = await exportAuditfile(ctx, 2024);
    expect(again.notices).toEqual([]);
    expect(count(again.xml, '<transaction>')).toBe(count(closed.xml, '<transaction>') + 3);
    await expectSameBooks(ctx, 2024, again.xml, 'sole');

    // The next year now opens without result accounts.
    const next = await exportAuditfile(ctx, 2025);
    expect(next.xml.slice(0, next.xml.indexOf('</openingBalance>'))).not.toMatch(/<accID>[48]\d{3}<\/accID><amnt>/);
    await expectSameBooks(ctx, 2025, next.xml, 'sole');
  }, 60_000);

  it('refuses a year without bookings, a year that has not begun and a missing year', async () => {
    const next = Number(todayInNetherlands().slice(0, 4)) + 1;
    await expect(requestExport(ctx, { kind: 'auditfile_xaf', year: 2019 })).rejects.toMatchObject({ code: 'validation', message: expect.stringContaining('In 2019 is niets geboekt') });
    await expect(requestExport(ctx, { kind: 'auditfile_xaf', year: next })).rejects.toMatchObject({ code: 'validation', message: expect.stringContaining('nog niet begonnen') });
    await expect(requestExport(ctx, { kind: 'auditfile_xaf' })).rejects.toMatchObject({ code: 'validation' });
  });
});

describe('books that were imported', () => {
  it('goes out again with the same trial balance and total of open items', async () => {
    const { ctx } = await createTenant('Auditfile overstap');
    await importAuditfile(ctx);
    const f = await exportAuditfile(ctx, 2025);
    expect(f.xml).toContain('<jrnID>IMPORT</jrnID>');
    const into = await expectSameBooks(ctx, 2025, f.xml, 'sole');
    const open = async (c: Ctx) => {
      const r = await listOpenItems(c, { date: '2025-12-31' });
      return [r.receivables.totalCents, r.payables.totalCents];
    };
    expect(await open(into)).toEqual(await open(ctx));
  }, 120_000);

  it('starts on the day of an opening balance during the year', async () => {
    const { ctx } = await createTenant('Auditfile halverwege');
    await importAuditfile(ctx, miniXaf({ startDate: '2025-07-01', opening: [['4000', 50000], ['0500', -50000]], txs: [{ date: '2025-08-01', lines: [['4000', 1000], ['8000', -1000]] }] }));
    const f = await exportAuditfile(ctx, 2025);
    expect(f.xml).toContain('<startDate>2025-07-01</startDate><endDate>2025-12-31</endDate>');
    expect(f.xml).toContain('<periods><period><periodNumber>3</periodNumber><startDatePeriod>2025-07-01</startDatePeriod>');
    expect(count(f.xml, '<transaction>')).toBe(1);
    await expectSameBooks(ctx, 2025, f.xml, 'sole');
  });
});

describe('who gets what', () => {
  it('every role may make one, and it is in the audit log', async () => {
    const { administrationId, people } = await tenantWithRoles('Auditfile rollen');
    await post(people.owner.ctx, '2025-03-01', 'Inleg', [['1000', 1000], ['0510', -1000]]);
    for (const role of ROLES) {
      const f = await exportAuditfile(people[role].ctx, 2025);
      expect([role, f.exportKind]).toEqual([role, 'auditfile_xaf']);
    }
    const audit = await asOwner<{ actor_user_id: string }>(`select actor_user_id from audit_log where administration_id = $1 and action = 'export.request'`, [administrationId]);
    expect(audit.rows.map((r) => r.actor_user_id).sort()).toEqual(ROLES.map((r) => people[r].userId).sort());
  });

  it('has nothing of another administration, and an outsider gets nothing', async () => {
    const A = await createTenant('Auditfile A');
    const B = await createTenant('Geheim B');
    for (const [t, cents] of [[A, 11111], [B, 98765]] as const) {
      await completeSeller(t.ctx, t === A ? 'Bedrijf A' : 'Geheim B');
      const c = await createContact(t.ctx, { companyName: t === A ? 'Klant van A' : 'Geheime klant', addressLine1: 'Marktplein 2', postalCode: '2801 AA', city: 'Gouda', countryCode: 'NL' });
      await finalInvoice(t.ctx, c.id, { invoiceDate: '2025-02-10', amountCents: cents });
      await purchase(t.ctx, '2025-02-11', t === A ? 'A-1' : 'GEHEIM-1', t === A ? 'Leverancier van A' : 'Geheime leverancier', [['4200', cents, 'I21']]);
      await createLedgerAccount(t.ctx, { code: '4999', name: t === A ? 'Eigen rekening A' : 'Geheime rekening', type: 'expense' });
    }
    const f = await exportAuditfile(A.ctx, 2025);
    expect(f.xml).toContain('Klant van A');
    expect(f.xml).not.toMatch(/geheim/i);
    expect(f.xml).not.toContain('987.65');
    const others = await asOwner<{ id: string }>(
      `select id::text from contacts where administration_id = $1 union all select id::text from ledger_accounts where administration_id = $1 union all select id::text from journal_entries where administration_id = $1`,
      [B.administrationId],
    );
    expect(others.rows.length).toBeGreaterThan(0);
    for (const { id } of others.rows) {
      expect(f.xml).not.toContain(id);
      expect(f.xml).not.toContain(id.replaceAll('-', ''));
    }
    const total = (await trialBalance(A.ctx, 2025)).reduce((sum, a) => sum + BigInt(a.debitCents), 0n);
    expect(f.xml.slice(f.xml.indexOf('<transactions>'))).toContain(`<totalDebit>${total / 100n}.${String(total % 100n).padStart(2, '0')}</totalDebit>`);
    await expect(requestExport({ ...A.ctx, administrationId: B.administrationId }, { kind: 'auditfile_xaf', year: 2025 })).rejects.toMatchObject({ code: expect.stringMatching(/forbidden|not_found/) });
  });
});
