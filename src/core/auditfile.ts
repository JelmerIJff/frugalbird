import { type Cents, allocate } from './money';
import { normalizeVatId, quarterPeriod } from './reports';
import { type AccountType, type SystemRole } from './seed-data';
import { type Rubric, type VatCodeDef, type VatComponent, vatOnBase } from './vat';
import { OWN_CLOSING_JOURNAL, OWN_DOCUMENT_JOURNALS, OWN_SOFTWARE } from './xaf';

/**
 * Writes the books of one fiscal year as an XML Auditfile Financieel (XAF) 4.0 (PLAN.md fase 13). What goes
 * in which field, with its source, is in docs/beslissingen.md B131-B137 and O23-O25. Everything here is pure:
 * the service reads the books, the text comes out.
 */

export class AuditfileError extends Error {}

export const AUDITFILE_NAMESPACE = 'http://www.odb.belastingdienst.nl/Belastingdienst/BCPP/1.1/structures/XmlauditfileXAF_4.0';

export type AuditfileSourceType =
  | 'sales_invoice'
  | 'purchase_document'
  | 'bank_transaction'
  | 'private_payment'
  | 'manual'
  | 'vat_return'
  | 'year_close'
  | 'opening_balance'
  | 'ledger_import';

interface AuditfileAddress {
  addressLine1: string | null;
  addressLine2: string | null;
  postalCode: string | null;
  city: string | null;
  countryCode: string;
}

export interface AuditfileAccount {
  id: string;
  code: string;
  name: string;
  type: AccountType;
  systemRole: SystemRole | null;
}

export interface AuditfileContact extends AuditfileAddress {
  id: string;
  name: string;
  email: string | null;
  kvkNumber: string | null;
  vatId: string | null;
  isCustomer: boolean;
  isSupplier: boolean;
}

export interface AuditfileLine {
  lineNo: number;
  accountId: string;
  /** Debit positive, credit negative. */
  amountCents: Cents;
  description: string | null;
  vatCode: string | null;
  vatRubric: Rubric | null;
  vatComponent: VatComponent | null;
  contactId: string | null;
  /** Number of the invoice or purchase document that the line is about. */
  documentNumber: string | null;
}

export interface AuditfileEntry {
  entryNo: number;
  date: string;
  sourceType: AuditfileSourceType;
  description: string;
  createdVia: 'ui' | 'mcp' | 'system';
  createdByName: string | null;
  /** The invoice or purchase document that this entry books. */
  document: { number: string | null; issuedOn: string | null; deliveredOn: string | null; contactId: string | null; currency: string; totalForeignCents: Cents | null } | null;
  /** The bank transaction that this entry books, with the ledger account of the bank account. */
  bank: { accountId: string; iban: string | null; counterpartyIban: string | null; reference: string | null } | null;
  lines: AuditfileLine[];
}

export interface AuditfileBooks {
  year: number;
  /** Day the file is made (YYYY-MM-DD). */
  createdOn: string;
  softwareVersion: string;
  /** False for an administration without VAT returns: it only has the VAT codes that are used. */
  withVat: boolean;
  company: AuditfileAddress & { name: string; kvkNumber: string | null; vatId: string | null };
  accounts: readonly AuditfileAccount[];
  vatCodes: readonly (VatCodeDef & { archived: boolean })[];
  contacts: readonly AuditfileContact[];
  /** Every entry up to and including the last day of the year; later ones are ignored. */
  entries: readonly AuditfileEntry[];
}

export interface Auditfile {
  xml: string;
  startDate: string;
  endDate: string;
  /** What the user should know about this file, in Dutch. */
  notices: string[];
}

// ===== XML text =====

/** Characters XML 1.0 does not allow, not even escaped. The u flag makes a lone surrogate match, not a pair. */
// eslint-disable-next-line no-control-regex
const ILLEGAL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff\ud800-\udfff]/gu;

/** Text without illegal characters, cut to `max` characters as the XSD counts them; null when nothing is left. */
function clean(value: string | null | undefined, max: number): string | null {
  const text = (value ?? '').replace(/\r\n?/g, '\n').replace(ILLEGAL, ' ').trim();
  const chars = [...text];
  return (chars.length > max ? chars.slice(0, max).join('').trimEnd() : text) || null;
}

const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** An element with text, or nothing when there is no text. */
const el = (name: string, text: string | number | null) => (text === null ? '' : `<${name}>${escapeXml(String(text))}</${name}>`);
/** An element with elements in it. */
const group = (name: string, ...parts: string[]) => `<${name}>${parts.join('')}</${name}>`;

const absolute = (n: bigint) => (n < 0n ? -n : n);

/** An amount without its sign: XAF gives the side in a field of its own. */
function amount(cents: bigint): string {
  const abs = absolute(cents);
  return `${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`;
}
const side = (cents: bigint) => (cents < 0n ? 'C' : 'D');

// ===== Parts =====

function address(a: AuditfileAddress): string {
  const street = clean([a.addressLine1, a.addressLine2].map((s) => s?.trim()).filter(Boolean).join(', '), 100);
  // Street and number are one field here: number and extension stay empty (B131).
  const streetParts = street ? `${el('streetname', street)}<number></number><numberExtension></numberExtension>` : '';
  return group('streetAddress', streetParts, el('city', clean(a.city, 50)), el('postalCode', clean(a.postalCode, 10)), el('country', a.countryCode));
}

/** VAT numbers of Greece and Northern Ireland start with letters that are not their ISO country code (B136). */
const VAT_PREFIX_COUNTRY: Record<string, string> = { EL: 'GR', XI: 'GB' };
/** The number of a business outside the EU in the One Stop Shop: no country at all. */
const NO_COUNTRY = 'EU';

function taxCountry(vatId: string, fallback: string): string {
  const prefix = /^[A-Z]{2}/.exec(vatId)?.[0];
  return prefix && prefix !== NO_COUNTRY ? (VAT_PREFIX_COUNTRY[prefix] ?? prefix) : fallback;
}

/** 35 characters at most: a uuid without its dashes. */
const relationId = (contactId: string) => contactId.replaceAll('-', '');

function vatDescription(c: VatCodeDef): string {
  const rubrics = [...new Set([c.baseRubric, c.vatRubric, c.deductionRubric].filter((r) => r !== null))];
  const tags = rubrics.length > 0 ? ` [${rubrics.map((r) => `NL/${r}`).join(', ')}]` : '';
  return `${clean(c.name, 100 - tags.length) ?? c.code}${tags}`;
}

const percentage = (bps: number) => `${Math.trunc(bps / 100)}.${String(bps % 100).padStart(2, '0')}0`;

interface Totals {
  count: number;
  debit: bigint;
  credit: bigint;
}
const newTotals = (): Totals => ({ count: 0, debit: 0n, credit: 0n });
function count(t: Totals, cents: bigint): void {
  t.count++;
  if (cents < 0n) t.credit -= cents;
  else t.debit += cents;
}
const totals = (t: Totals) => el('linesCount', t.count) + el('totalDebit', amount(t.debit)) + el('totalCredit', amount(t.credit));

/**
 * The VAT to state at each base line, by line number (B135): the VAT that was booked for its code in this
 * entry, spread over the base lines. `complete` is false when some VAT has no place at a base line (O24).
 */
function vatOfEntry(entry: AuditfileEntry, codes: ReadonlyMap<string, VatCodeDef>): { byLine: Map<number, Cents>; complete: boolean } {
  const byLine = new Map<number, Cents>();
  let complete = true;
  const used = new Set(entry.lines.flatMap((l) => (l.vatCode === null ? [] : [l.vatCode])));
  for (const code of used) {
    const def = codes.get(code);
    if (!def) throw new AuditfileError(`Onbekende btw-code ${code} in boeking ${entry.entryNo}.`);
    const lines = entry.lines.filter((l) => l.vatCode === code);
    const bases = lines.filter((l) => l.vatComponent !== 'vat');
    const vatLines = lines.filter((l) => l.vatComponent === 'vat');
    const sum = (ls: readonly AuditfileLine[]) => ls.reduce((a, l) => a + BigInt(l.amountCents), 0n);
    const deducted = def.mechanism === 'reverse_charge' ? sum(vatLines.filter((l) => l.vatRubric === def.deductionRubric)) : 0n;
    const all = sum(vatLines);
    const fits = def.mechanism === 'reverse_charge' ? all === 0n : def.mechanism === 'charged' || all === 0n;
    if (!fits || (bases.length === 0 && vatLines.length > 0)) {
      complete = false;
      continue;
    }
    const booked = def.mechanism === 'reverse_charge' ? deducted : all;
    if (vatLines.length === 0) {
      for (const b of bases) byLine.set(b.lineNo, 0);
      continue;
    }
    // Our own calculation per line first, then what the booked VAT differs from it.
    const own = bases.map((b) => vatOnBase(b.amountCents, def.rateBps));
    const rest = Number(booked - own.reduce((a, v) => a + BigInt(v), 0n));
    const weights = bases.map((b) => Math.abs(b.amountCents));
    const extra = allocate(rest, weights.some((w) => w > 0) ? weights : bases.map(() => 1));
    bases.forEach((b, i) => byLine.set(b.lineNo, own[i]! + extra[i]!));
  }
  return { byLine, complete };
}

// ===== The file =====

interface Journal {
  id: string;
  description: string;
  type: 'S' | 'P' | 'B' | 'M' | 'Z';
  offsetAccount: string | null;
}

const JOURNALS = {
  sales: { id: OWN_DOCUMENT_JOURNALS[0], description: 'Verkoop', type: 'S', offsetAccount: null },
  purchase: { id: OWN_DOCUMENT_JOURNALS[1], description: 'Inkoop', type: 'P', offsetAccount: null },
  general: { id: 'MEMORIAAL', description: 'Memoriaal', type: 'M', offsetAccount: null },
  closing: { id: OWN_CLOSING_JOURNAL, description: 'Jaarafsluiting', type: 'M', offsetAccount: null },
  imported: { id: 'IMPORT', description: 'Geïmporteerde boekingen', type: 'Z', offsetAccount: null },
} as const satisfies Record<string, Journal>;

/** Builds the auditfile of a fiscal year. Throws AuditfileError when there is nothing to put in it. */
export function buildAuditfile(books: AuditfileBooks): Auditfile {
  const accounts = new Map(books.accounts.map((a) => [a.id, a]));
  const accountOf = (id: string) => {
    const a = accounts.get(id);
    if (!a) throw new AuditfileError(`Onbekende grootboekrekening ${id}.`);
    return a;
  };
  const roleAccount = (role: SystemRole) => books.accounts.find((a) => a.systemRole === role)?.code ?? null;
  const contactIds = new Set(books.contacts.map((c) => c.id));
  const codes = new Map<string, VatCodeDef>(books.vatCodes.map((c) => [c.code, c]));

  const firstDay = `${books.year}-01-01`;
  const endDate = `${books.year}-12-31`;
  const entries = books.entries.filter((e) => e.date <= endDate).sort((a, b) => a.entryNo - b.entryNo);
  // Books that begin with an imported opening balance during the year: the file begins there too (B132).
  const imported = entries.filter((e) => e.sourceType === 'opening_balance' && e.date >= firstDay).map((e) => e.date).sort()[0];
  const startDate = imported && !entries.some((e) => e.date < imported) ? imported : firstDay;
  const isOpening = (e: AuditfileEntry) => e.date < startDate || (e.sourceType === 'opening_balance' && e.date === startDate);
  const booked = entries.filter((e) => !isOpening(e));

  // Balances per account and per relation, at the start and at the end.
  const opening = new Map<string, bigint>();
  type Open = { debtors: bigint; creditors: bigint };
  const relationStart = new Map<string, Open>();
  const relationEnd = new Map<string, Open>();
  /** Amounts on debtors or creditors without a relation, as in an imported opening balance: nobody knows whose they are. */
  let unknownAtStart = false;
  let unknownAtEnd = false;
  const addOpen = (map: Map<string, Open>, contactId: string, key: keyof Open, cents: bigint) => {
    const o = map.get(contactId) ?? { debtors: 0n, creditors: 0n };
    o[key] += cents;
    map.set(contactId, o);
  };
  for (const e of entries) {
    const atStart = isOpening(e);
    for (const l of e.lines) {
      const cents = BigInt(l.amountCents);
      if (atStart) opening.set(l.accountId, (opening.get(l.accountId) ?? 0n) + cents);
      const role = accountOf(l.accountId).systemRole;
      if (role !== 'debtors' && role !== 'creditors') continue;
      if (l.contactId === null) {
        unknownAtStart ||= atStart;
        unknownAtEnd = true;
        continue;
      }
      if (atStart) addOpen(relationStart, l.contactId, role, cents);
      addOpen(relationEnd, l.contactId, role, cents);
    }
  }

  const openingTotals = newTotals();
  const obLines = [...opening]
    .filter(([, cents]) => cents !== 0n)
    .map(([id, cents]) => ({ code: accountOf(id).code, cents }))
    .sort((a, b) => (a.code < b.code ? -1 : 1))
    .map(({ code, cents }, i) => {
      count(openingTotals, cents);
      return group('obLine', el('nr', i + 1), el('accID', code), el('amnt', amount(cents)), el('amntTp', side(cents)));
    });
  if (booked.length === 0 && obLines.length === 0) throw new AuditfileError(`In ${books.year} is niets geboekt en er is geen beginbalans. Er is dus niets om in een auditfile te zetten.`);

  const periods = [1, 2, 3, 4]
    .map((n) => ({ n, ...quarterPeriod(books.year, n) }))
    .filter((p) => p.to >= startDate)
    .map((p) => ({ ...p, from: p.from < startDate ? startDate : p.from }));
  const periodOf = (date: string) => periods.find((p) => date <= p.to)!.n;

  const journalOf = (e: AuditfileEntry): Journal => {
    if (e.sourceType === 'sales_invoice') return JOURNALS.sales;
    if (e.sourceType === 'purchase_document') return JOURNALS.purchase;
    if (e.sourceType === 'ledger_import' || e.sourceType === 'opening_balance') return JOURNALS.imported;
    if (e.sourceType === 'year_close') return JOURNALS.closing;
    if (e.sourceType !== 'bank_transaction' || !e.bank) return JOURNALS.general;
    const account = accountOf(e.bank.accountId);
    return { id: `BANK-${account.code}`, description: account.name, type: 'B', offsetAccount: account.code };
  };

  const usedCodes = new Set<string>();
  const usedContacts = new Set<string>();
  const transactionTotals = newTotals();
  let withoutPlace = 0;
  const contactRef = (id: string | null) => {
    if (id === null) return null;
    if (!contactIds.has(id)) throw new AuditfileError(`Onbekende relatie ${id}.`);
    usedContacts.add(id);
    return relationId(id);
  };

  const transaction = (e: AuditfileEntry): string => {
    const { document: doc, bank } = e;
    const vat = vatOfEntry(e, codes);
    if (!vat.complete) withoutPlace++;
    const docRef = clean(doc?.number, 255) ?? clean(bank?.reference, 255) ?? String(e.entryNo);
    const controlLines = e.lines.filter((l) => ['debtors', 'creditors'].includes(accountOf(l.accountId).systemRole ?? ''));
    // The books have the foreign amount without VAT. With euro VAT added it is not what the supplier gets (B134).
    const vatAdded = e.lines.some((l) => l.vatComponent === 'vat' && codes.get(l.vatCode ?? '')?.mechanism === 'charged');
    const foreign = doc && doc.currency !== 'EUR' && doc.totalForeignCents !== null && !vatAdded && controlLines.length === 1 ? group('currency', el('curCode', doc.currency), el('curAmnt', amount(BigInt(doc.totalForeignCents)))) : '';
    const lines = e.lines.map((l) => {
      const cents = BigInt(l.amountCents);
      count(transactionTotals, cents);
      const onBank = bank !== null && l.accountId === bank.accountId;
      const vatCents = vat.byLine.get(l.lineNo);
      if (vatCents !== undefined) usedCodes.add(l.vatCode!);
      return group(
        'trLine',
        el('nr', l.lineNo),
        el('accID', accountOf(l.accountId).code),
        el('docRef', docRef),
        el('effDate', doc?.issuedOn ?? e.date),
        el('settDate', doc?.deliveredOn ?? null),
        el('desc', clean(l.description, 999)),
        el('amnt', amount(cents)),
        el('amntTp', side(cents)),
        el('custSupID', contactRef(l.contactId ?? doc?.contactId ?? null)),
        el('invRef', clean(l.documentNumber ?? doc?.number, 255)),
        el('bankAccNr', onBank ? clean(bank.iban, 35) : null),
        el('offsetBankAccNr', onBank ? clean(bank.counterpartyIban, 35) : null),
        vatCents === undefined
          ? ''
          : group('vat', el('vatID', l.vatCode), el('vatPerc', percentage(codes.get(l.vatCode!)!.rateBps)), el('vatAmnt', amount(BigInt(vatCents))), el('vatAmntTp', side(BigInt(vatCents)))),
        controlLines[0] === l ? foreign : '',
      );
    });
    return group(
      'transaction',
      el('nr', e.entryNo),
      el('desc', clean(e.description, 999)),
      el('periodNumber', periodOf(e.date)),
      el('trDt', e.date),
      el('Source', e.createdVia === 'mcp' ? `${OWN_SOFTWARE} (MCP)` : OWN_SOFTWARE),
      el('User', clean(e.createdByName, 999)),
      ...lines,
    );
  };

  const journals = new Map<string, { journal: Journal; transactions: string[] }>();
  for (const e of booked) {
    const journal = journalOf(e);
    const j = journals.get(journal.id) ?? { journal, transactions: [] };
    j.transactions.push(transaction(e));
    journals.set(journal.id, j);
  }
  const ORDER = ['S', 'P', 'B', 'M', 'Z'];
  const journalXml = [...journals.values()]
    .sort((a, b) => ORDER.indexOf(a.journal.type) - ORDER.indexOf(b.journal.type) || (a.journal.id < b.journal.id ? -1 : 1))
    .map(({ journal: j, transactions }) => group('journal', el('jrnID', j.id), el('desc', clean(j.description, 9999)), el('jrnTp', j.type), el('offsetAccID', j.offsetAccount), ...transactions));

  const balanceOf = (open: Open | undefined, prefix: 'opBal' | 'clBal', unknown: boolean) => {
    if (unknown) return ''; // Part of the balances has no relation (B136).
    if (open && open.debtors !== 0n && open.creditors !== 0n) return ''; // Two balances, one field (O25).
    const cents = open ? open.debtors + open.creditors : 0n;
    return el(`${prefix}Desc`, amount(cents)) + el(`${prefix}Tp`, side(cents));
  };
  const relations = books.contacts.map((c) => {
    const vatId = normalizeVatId(c.vatId);
    const type = c.isCustomer && c.isSupplier ? 'B' : c.isCustomer ? 'C' : c.isSupplier ? 'S' : null;
    return group(
      'customerSupplier',
      el('custSupID', relationId(c.id)),
      el('custSupName', clean(c.name, 50)),
      el('eMail', clean(c.email, 255)),
      el('commerceNr', clean(c.kvkNumber, 100)),
      vatId ? el('taxRegistrationCountry', taxCountry(vatId, c.countryCode)) + el('taxRegIdent', clean(vatId, 30)) : '',
      el('custSupTp', type),
      balanceOf(relationStart.get(c.id), 'opBal', unknownAtStart),
      balanceOf(relationEnd.get(c.id), 'clBal', unknownAtEnd),
      address(c),
    );
  });

  const vatCodes = books.vatCodes
    .filter((c) => usedCodes.has(c.code) || (books.withVat && !c.archived))
    .map((c) => {
      const pays = c.mechanism === 'reverse_charge' || (c.mechanism === 'charged' && c.direction === 'sales');
      const claims = c.mechanism === 'reverse_charge' || (c.mechanism === 'charged' && c.direction === 'purchase');
      return group('vatCode', el('vatID', c.code), el('vatDesc', vatDescription(c)), el('vatToPayAccID', pays ? roleAccount('vat_payable') : null), el('vatToClaimAccID', claims ? roleAccount('vat_receivable') : null));
    });

  const companyVatId = normalizeVatId(books.company.vatId);
  const notices: string[] = [];
  if (books.withVat && !companyVatId) notices.push('Er is geen btw-id ingevuld bij Instellingen. Dat veld is in de auditfile leeg.');
  if (withoutPlace > 0) {
    notices.push(`Bij ${withoutPlace} ${withoutPlace === 1 ? 'boeking' : 'boekingen'} staat de btw alleen als bedrag op de btw-rekening, zonder btw-code. Daar hoort die btw niet bij een regel met het bedrag waarover hij is berekend.`);
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n${`<auditfile xmlns="${AUDITFILE_NAMESPACE}">`}${[
    group(
      'header',
      el('fiscalYear', books.year),
      el('startDate', startDate),
      el('endDate', endDate),
      el('curCode', 'EUR'),
      el('dateCreated', books.createdOn),
      el('softwareDesc', OWN_SOFTWARE),
      el('softwareVersion', clean(books.softwareVersion, 20)),
    ),
    group(
      'company',
      el('Commercenr', clean(books.company.kvkNumber, 100)),
      el('companyName', clean(books.company.name, 255) ?? '-'),
      // Where the business is established; for a relation it is the country of its VAT number (FunHie).
      el('taxRegistrationCountry', books.company.countryCode),
      // Required by the XSD, also without a VAT number (O23).
      `<taxRegIdent>${escapeXml(clean(companyVatId, 30) ?? '')}</taxRegIdent>`,
      address(books.company),
      // Master data is always there, also when there is none (Toelichting 3.2).
      group('customersSuppliers', ...relations),
      group('generalLedger', ...books.accounts.map((a) => group('ledgerAccount', el('accID', a.code), el('accDesc', clean(a.name, 255) ?? a.code), el('accTp', a.type === 'revenue' || a.type === 'expense' ? 'P' : 'B')))),
      group('vatCodes', ...vatCodes),
      group('periods', ...periods.map((p) => group('period', el('periodNumber', p.n), el('startDatePeriod', p.from), el('endDatePeriod', p.to)))),
      group('openingBalance', totals(openingTotals), ...obLines),
      group('transactions', totals(transactionTotals), ...journalXml),
    ),
  ].join('\n')}</auditfile>\n`;
  return { xml, startDate, endDate, notices };
}
