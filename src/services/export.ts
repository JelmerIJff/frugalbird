import { createHash } from 'node:crypto';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { APP_PRIVILEGES } from '@/db/app-privileges';
import { documents } from '@/db/schema/public';
import { type Tx } from '@/db/types';
import { toCsv } from '@/lib/csv';
import { renderPdf } from '@/lib/pdf/render';
import { renderYearOverviewHtml } from '@/lib/pdf/year-overview-html';
import { consume } from '@/lib/rate-limit';
import { signDocumentUrl } from '@/lib/signed-url';
import { getStorage } from '@/lib/storage';
import { createZip, type ZipEntry } from '@/lib/zip';
import { auditfileName, buildAdministrationAuditfile } from './auditfile';
import { type Ctx, ServiceError } from './context';
import { documentWithUrlSchema, storeDocument } from './documents';
import { getYearOverview, todayInNetherlands } from './reports';
import { mutate, parseInput, read, requirePermission } from './run';

/**
 * Export (SPEC.md 9): every table of schema public as CSV, all documents as a zip, the year
 * overview as PDF, and the auditfile (XAF 4.0) of a fiscal year. The file is stored as a document of kind 'export' and returned with a download URL
 * that is valid for five minutes (PLAN.md 8). Everything is read as the app role inside the tenant
 * transaction, so RLS limits it to the active administration.
 */

export const EXPORT_KINDS = ['tables_csv', 'documents_zip', 'year_overview_pdf', 'auditfile_xaf'] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];

export const requestExportInput = z
  .object({
    kind: z.enum(EXPORT_KINDS),
    year: z.number().int().min(1900).max(9999).optional(),
    idempotencyKey: z.string().min(1).max(200).optional(),
  })
  .strict()
  .refine((v) => v.kind !== 'year_overview_pdf' || v.year !== undefined, { message: 'Een jaaroverzicht heeft een jaar nodig.', path: ['year'] })
  .refine((v) => v.kind !== 'auditfile_xaf' || v.year !== undefined, { message: 'Een auditfile heeft een boekjaar nodig.', path: ['year'] });

export const exportResultSchema = documentWithUrlSchema.extend({
  exportKind: z.enum(EXPORT_KINDS),
  fileCount: z.number().int().describe('Aantal bestanden in de zip (1 bij een pdf of auditfile).'),
  notices: z.array(z.string()).optional().describe('Alleen bij auditfile_xaf: wat je over dit bestand moet weten, bijvoorbeeld dat het jaar nog niet is afgesloten.'),
});
export type ExportResult = z.infer<typeof exportResultSchema>;

/** Every table in schema public, from the privilege spec (the catalog test keeps it equal to the database). */
export const EXPORT_TABLES: readonly string[] = Object.keys(APP_PRIVILEGES).sort();

const ZIP = 'application/zip';

const CSV_NOTE =
  'UTF-8 met BOM, komma, CRLF. Een leeg veld is NULL, "" is lege tekst. Bedragen (*_cents) in centen, positief is debet. ' +
  'Tekst die als formule zou beginnen (=, +, -, @, tab) en geen getal is, kreeg een apostrof ervoor.';

/**
 * Left out: the hash of an invitation link, and stored answers, which hold links that work for a few minutes for
 * whoever has them. Neither is bookkeeping.
 */
const NOT_EXPORTED: Record<string, readonly string[]> = { invitations: ['token_hash'], idempotency_keys: ['response'] };

/** One CSV per table, rows of the active administration only (RLS plus an explicit filter). */
async function tablesCsv(tx: Tx): Promise<ZipEntry[]> {
  const counts: [string, number][] = [];
  const files: ZipEntry[] = [];
  for (const table of EXPORT_TABLES) {
    const column = table === 'administrations' ? 'id' : 'administration_id';
    const r = await tx.execute(sql`select * from ${sql.identifier(table)} where ${sql.identifier(column)} = app.current_administration_id() order by 1, 2`);
    const fields = (r as unknown as { fields: { name: string }[] }).fields.map((f) => f.name).filter((f) => !NOT_EXPORTED[table]?.includes(f));
    files.push({ name: `${table}.csv`, data: Buffer.from(toCsv(fields, r.rows.map((row) => fields.map((f) => (row as Record<string, unknown>)[f]))), 'utf8') });
    counts.push([table, r.rows.length]);
  }
  // The index explains how to read the files (review finding 13): NULL, empty text, amounts, the guard.
  files.unshift({ name: 'tabellen.csv', data: Buffer.from(toCsv(['tabel', 'rijen', 'bestand', 'toelichting'], counts.map(([t, n]) => [t, n, `${t}.csv`, CSV_NOTE])), 'utf8') });
  return files;
}

/** A file name that is safe inside a zip on every platform: no path separators, reserved or control characters. */
function safeName(s: string): string {
  const cleaned = [...s].map((c) => (c.charCodeAt(0) < 32 || '\\/:*?"<>|'.includes(c) ? '_' : c)).join('');
  return cleaned.replace(/^\.+/, '_').slice(0, 120) || 'bestand';
}

interface DocRow {
  id: string;
  kind: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  storageKey: string;
  salesInvoiceId: string | null;
  derivedFromDocumentId: string | null;
  createdAt: Date;
}

/** All documents of the administration except earlier exports, each under its kind, plus a manifest. */
async function documentsZip(ctx: Ctx): Promise<ZipEntry[]> {
  const rows: DocRow[] = await read(ctx, (tx) =>
    tx
      .select({
        id: documents.id,
        kind: documents.kind,
        originalFilename: documents.originalFilename,
        mimeType: documents.mimeType,
        sizeBytes: documents.sizeBytes,
        sha256: documents.sha256,
        storageKey: documents.storageKey,
        salesInvoiceId: documents.salesInvoiceId,
        derivedFromDocumentId: documents.derivedFromDocumentId,
        createdAt: documents.createdAt,
      })
      .from(documents)
      .where(and(eq(documents.administrationId, ctx.administrationId), ne(documents.kind, 'export')))
      .orderBy(asc(documents.createdAt), asc(documents.id)),
  );
  const storage = getStorage();
  const files: ZipEntry[] = [];
  const manifest: unknown[][] = [];
  for (const d of rows) {
    const bytes = await storage.get(d.storageKey);
    if (createHash('sha256').update(bytes).digest('hex') !== d.sha256) throw new Error(`Document ${d.id} does not match its sha256`);
    const name = `documenten/${d.kind}/${d.createdAt.toISOString().slice(0, 10)}-${d.id.slice(-12)}-${safeName(d.originalFilename)}`;
    files.push({ name, data: bytes, modifiedAt: d.createdAt });
    manifest.push([d.id, d.kind, d.originalFilename, d.mimeType, d.sizeBytes, d.sha256, d.salesInvoiceId, d.derivedFromDocumentId, d.createdAt, name]);
  }
  files.unshift({
    name: 'documenten.csv',
    data: Buffer.from(toCsv(['id', 'kind', 'original_filename', 'mime_type', 'size_bytes', 'sha256', 'sales_invoice_id', 'derived_from_document_id', 'created_at', 'bestand'], manifest), 'utf8'),
  });
  return files;
}

/** Jaaroverzicht as PDF: profit and loss, balance sheet per 31-12 and the VAT return per quarter. */
export async function renderYearOverviewPdf(ctx: Ctx, year: number): Promise<Uint8Array> {
  const overview = await getYearOverview(ctx, { year });
  return renderPdf(renderYearOverviewHtml({ ...overview, generatedOn: todayInNetherlands() }));
}

/**
 * Makes an export, stores it as a document of kind 'export' and returns it with a download URL that
 * is valid for five minutes. Every role may; the request is in the audit log.
 */
export async function requestExport(ctx: Ctx, input: z.input<typeof requestExportInput>): Promise<ExportResult> {
  const { idempotencyKey: key, ...q } = parseInput(requestExportInput, input);
  await requirePermission(ctx, 'export.request');
  const wait = consume('exportUser', ctx.userId);
  if (wait) throw new ServiceError('rate_limited', `Je hebt veel exports achter elkaar gemaakt. Probeer het over ${Math.ceil(wait / 60)} minuten opnieuw.`);
  const today = todayInNetherlands();
  // Work that does not need the transaction is done before it: files from storage, the PDF.
  let prepared: { files?: ZipEntry[]; pdf?: Uint8Array } = {};
  if (q.kind === 'documents_zip') prepared = { files: await documentsZip(ctx) };
  if (q.kind === 'year_overview_pdf') prepared = { pdf: await renderYearOverviewPdf(ctx, q.year!) };
  const stored = await mutate(ctx, { action: 'export.request', entityType: 'document', input: q, idempotencyKey: key }, async (tx) => {
    let file: { filename: string; mimeType: string; bytes: Uint8Array; count: number; notices?: string[] };
    if (q.kind === 'tables_csv') {
      const files = await tablesCsv(tx);
      file = { filename: `daelder-tabellen-${today}.zip`, mimeType: ZIP, bytes: createZip(files), count: files.length };
    } else if (q.kind === 'documents_zip') {
      const files = prepared.files!;
      file = { filename: `daelder-documenten-${today}.zip`, mimeType: ZIP, bytes: createZip(files), count: files.length };
    } else if (q.kind === 'auditfile_xaf') {
      const { xml, notices } = await buildAdministrationAuditfile(tx, ctx, q.year!);
      file = { filename: auditfileName(q.year!), mimeType: 'application/xml', bytes: Buffer.from(xml, 'utf8'), count: 1, notices };
    } else {
      file = { filename: `daelder-jaaroverzicht-${q.year}.pdf`, mimeType: 'application/pdf', bytes: prepared.pdf!, count: 1 };
    }
    const doc = await storeDocument(tx, ctx, { kind: 'export', filename: file.filename, mimeType: file.mimeType, bytes: file.bytes });
    return { result: { doc, count: file.count, ...(file.notices ? { notices: file.notices } : {}) }, entityId: doc.id, summary: { exportKind: q.kind, year: q.year ?? null, sizeBytes: doc.sizeBytes, fileCount: file.count } };
  });
  const signed = signDocumentUrl({ administrationId: ctx.administrationId, userId: ctx.userId, documentId: stored.doc.id, clientId: ctx.clientId });
  return { ...stored.doc, downloadUrl: signed.url, downloadUrlExpiresAt: signed.expiresAt, exportKind: q.kind, fileCount: stored.count, ...(stored.notices ? { notices: stored.notices } : {}) };
}
