import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { memoryPages, validateXML } from 'xmllint-wasm';
import { type XmlElement, child, children, parseXml, textAt } from '../../src/core/xml';

/** Checks an exported auditfile as the Belastingdienst does: the official XSD, and the consistency rules of the FunHie. */

const XSD = readFileSync(path.resolve(import.meta.dirname, '../fixtures/xaf/xsd/XmlAuditfileFinancieel4.0.xsd'));
export const XSD_SHA256 = createHash('sha256').update(XSD).digest('hex');

/** What xmllint says is wrong according to the official XSD; empty when the file is valid. */
export async function xsdErrors(xml: string | Uint8Array): Promise<string[]> {
  const contents = typeof xml === 'string' ? xml : new TextDecoder('utf-8', { fatal: true }).decode(xml);
  const r = await validateXML({ xml: [{ fileName: 'auditfile.xaf', contents }], schema: [XSD.toString('utf8')], maxMemoryPages: memoryPages.GiB });
  return r.valid ? [] : r.errors.map((e) => e.rawMessage);
}

const cents = (text: string | null): bigint => {
  const m = /^(\d+)\.(\d\d)$/.exec(text ?? '');
  if (!m) throw new Error(`not an amount with two decimals: ${text}`);
  return BigInt(m[1]! + m[2]!);
};

function sums(lines: XmlElement[]) {
  let debit = 0n;
  let credit = 0n;
  for (const l of lines) {
    if (textAt(l, 'amntTp') === 'D') debit += cents(textAt(l, 'amnt'));
    else credit += cents(textAt(l, 'amnt'));
  }
  return { debit, credit };
}

/** Rules [0001] to [0010] of XMLAuditfileFinancieel_4.0_FunHie, and the references and unique numbers it describes. */
export function consistencyProblems(xml: string | Uint8Array): string[] {
  const root = parseXml(typeof xml === 'string' ? xml : new TextDecoder().decode(xml));
  const company = child(root, 'company')!;
  const problems: string[] = [];
  const unique = (what: string, values: (string | null)[]) => {
    const seen = new Set<string | null>();
    for (const v of values) {
      if (v === null || seen.has(v)) problems.push(`${what} ${v} is missing or not unique`);
      seen.add(v);
    }
    return seen;
  };
  const relations = unique('custSupID', children(child(company, 'customersSuppliers'), 'customerSupplier').map((e) => textAt(e, 'custSupID')));
  const accounts = unique('accID', children(child(company, 'generalLedger'), 'ledgerAccount').map((e) => textAt(e, 'accID')));
  const vatCodes = children(child(company, 'vatCodes'), 'vatCode');
  const vatIds = unique('vatID', vatCodes.map((e) => textAt(e, 'vatID')));
  const known = (what: string, set: Set<string | null>, value: string | null) => {
    if (value !== null && !set.has(value)) problems.push(`${what} refers to unknown ${value}`);
  };
  for (const v of vatCodes) for (const f of ['vatToPayAccID', 'vatToClaimAccID']) known(f, accounts, textAt(v, f));

  const start = textAt(root, 'header', 'startDate')!;
  const end = textAt(root, 'header', 'endDate')!;
  const periods = children(child(company, 'periods'), 'period').map((p) => ({ number: textAt(p, 'periodNumber'), from: textAt(p, 'startDatePeriod')!, to: textAt(p, 'endDatePeriod')! }));
  unique('periodNumber', periods.map((p) => p.number));
  if (periods[0]?.from !== start || periods.at(-1)?.to !== end) problems.push('periods do not cover the fiscal year');

  const checkTotals = (what: string, el: XmlElement | undefined, lines: XmlElement[]) => {
    if (!el) return void problems.push(`${what} is missing`);
    const { debit, credit } = sums(lines);
    if (textAt(el, 'linesCount') !== String(lines.length)) problems.push(`${what}: linesCount`);
    if (cents(textAt(el, 'totalDebit')) !== debit) problems.push(`${what}: totalDebit`);
    if (cents(textAt(el, 'totalCredit')) !== credit) problems.push(`${what}: totalCredit`);
    if (debit !== credit) problems.push(`${what}: debit is not credit`);
  };
  const ob = child(company, 'openingBalance');
  const obLines = children(ob, 'obLine');
  checkTotals('openingBalance', ob, obLines);
  unique('obLine nr', obLines.map((l) => textAt(l, 'nr')));
  for (const l of obLines) known('obLine', accounts, textAt(l, 'accID'));

  const tr = child(company, 'transactions');
  const journals = children(tr, 'journal');
  unique('jrnID', journals.map((j) => textAt(j, 'jrnID')));
  checkTotals('transactions', tr, journals.flatMap((j) => children(j, 'transaction')).flatMap((t) => children(t, 'trLine')));
  for (const j of journals) {
    known('offsetAccID', accounts, textAt(j, 'offsetAccID'));
    unique('transaction nr', children(j, 'transaction').map((t) => textAt(t, 'nr')));
    for (const t of children(j, 'transaction')) {
      const what = `transaction ${textAt(t, 'nr')}`;
      const lines = children(t, 'trLine');
      const { debit, credit } = sums(lines);
      if (debit !== credit) problems.push(`${what} is not balanced`);
      unique(`${what} line nr`, lines.map((l) => textAt(l, 'nr')));
      const period = periods.find((p) => p.number === textAt(t, 'periodNumber'));
      const date = textAt(t, 'trDt')!;
      if (!period || date < period.from || date > period.to) problems.push(`${what} is not in its period`);
      for (const l of lines) {
        known(what, accounts, textAt(l, 'accID'));
        known(what, relations, textAt(l, 'custSupID'));
        for (const v of children(l, 'vat')) known(what, vatIds, textAt(v, 'vatID'));
        if (textAt(l, 'docRef') === null) problems.push(`${what} has a line without docRef`);
      }
    }
  }
  return problems;
}
