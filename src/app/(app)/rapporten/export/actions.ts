'use server';

import { type ActionResult, runAction } from '@/lib/action';
import { requireActionCtx } from '@/lib/session';
import { type ExportKind, requestExport } from '@/services/export';

export interface ExportOutcome {
  downloadUrl: string;
  filename: string;
  sizeBytes: number;
  notices?: string[];
}

export async function startExport(kind: ExportKind, year: number | undefined, idempotencyKey: string): Promise<ActionResult<ExportOutcome>> {
  const ctx = await requireActionCtx();
  return runAction(async () => {
    const r = await requestExport(ctx, { idempotencyKey, kind, ...(kind === 'year_overview_pdf' || kind === 'auditfile_xaf' ? { year } : {}) });
    return { downloadUrl: r.downloadUrl, filename: r.originalFilename, sizeBytes: r.sizeBytes, notices: r.notices };
  });
}
