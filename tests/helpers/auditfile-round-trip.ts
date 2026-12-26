import { expect } from 'vitest';
import { completeOnboarding } from '../../src/services/administration';
import { type Ctx } from '../../src/services/context';
import { readDocument } from '../../src/services/documents';
import { type ExportResult, requestExport } from '../../src/services/export';
import { getTrialBalance } from '../../src/services/reports';
import { consistencyProblems, xsdErrors } from './auditfile';
import { createTenant } from './db';
import { importAuditfile } from './ledger-import';
import { createPrivateLimited } from './private-limited';

/** Exports a year, checks the file with the official XSD and the rules of the FunHie, and gives it back. */
export async function exportAuditfile(ctx: Ctx, year: number): Promise<ExportResult & { xml: string }> {
  return readAuditfile(ctx, await requestExport(ctx, { kind: 'auditfile_xaf', year }));
}

export async function readAuditfile(ctx: Ctx, exported: ExportResult): Promise<ExportResult & { xml: string }> {
  const xml = Buffer.from((await readDocument(ctx, exported.id)).bytes).toString('utf8');
  expect(await xsdErrors(xml)).toEqual([]);
  expect(consistencyProblems(xml)).toEqual([]);
  return { ...exported, xml };
}

/** The trial balance without the ids, which differ per administration. */
export async function trialBalance(ctx: Ctx, year: number) {
  return (await getTrialBalance(ctx, { year })).items.map(({ accountId: _id, ...rest }) => rest);
}

export type Kind = 'sole' | 'sole_without_vat' | 'bv' | 'bv_without_vat';

/** An empty administration of the same kind. */
export async function emptyAdministration(kind: Kind, name: string): Promise<Ctx> {
  if (kind === 'bv' || kind === 'bv_without_vat') return createPrivateLimited({ name, vatPeriod: kind === 'bv' ? 'quarter' : 'none' });
  const { ctx } = await createTenant(name);
  if (kind === 'sole_without_vat') await completeOnboarding(ctx, { legalForm: 'sole_proprietorship', vatPeriod: 'none' });
  return ctx;
}

/** Reads the file into an empty administration with the suggested mapping: the trial balance is exactly the same. */
export async function expectSameBooks(from: Ctx, year: number, xml: string, kind: Kind): Promise<Ctx> {
  const original = await trialBalance(from, year);
  expect(original.length).toBeGreaterThan(0);
  const into = await emptyAdministration(kind, `Teruggelezen ${kind} ${year}`);
  await importAuditfile(into, Buffer.from(xml, 'utf8'), `DAEL${year}.XAF`);
  expect(await trialBalance(into, year)).toEqual(original);
  return into;
}
