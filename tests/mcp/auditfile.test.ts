import '../helpers/storage';
import { randomUUID } from 'node:crypto';
import { type Client as McpClient, Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeFiscalYear } from '../../src/services/closing';
import { type Ctx } from '../../src/services/context';
import { type ExportResult } from '../../src/services/export';
import { postManualEntry } from '../../src/services/manual-entries';
import { ROLES } from '../../src/services/permissions';
import { completeOnboarding } from '../../src/services/administration';
import { type Kind, expectSameBooks, readAuditfile } from '../helpers/auditfile-round-trip';
import { createTenant } from '../helpers/db';
import { startAppServer } from '../helpers/http-server';
import { tenantWithRoles } from '../helpers/members';
import { HOLDING, OPERATING, type PrivateLimitedSpec, bookPrivateLimitedYear, closeQuarters, createPrivateLimited, decisionArgs } from '../helpers/private-limited';
import { signAccessToken } from '../helpers/tokens';
import { bookYearWithoutVat, callTool } from '../helpers/without-vat';

// PLAN.md fase 13: request_export gives the auditfile (XAF 4.0) of a fiscal year to a real MCP client. The
// fixed test administrations of phase 10 and 11: a bv with and without VAT returns, an eenmanszaak without.

let server: Awaited<ReturnType<typeof startAppServer>>;

async function connect(t: Pick<Ctx, 'userId' | 'administrationId'>): Promise<McpClient> {
  const token = await signAccessToken({ userId: t.userId, administrationId: t.administrationId, scope: 'read write' });
  const client = new Client({ name: 'daelder-test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${server.url}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
  return client;
}

/** The file through the tool, valid and read back into an empty administration. */
async function check(ctx: Ctx, client: McpClient, year: number, kind: Kind, notices: unknown[]) {
  const made = await callTool<ExportResult>(client, 'request_export', { kind: 'auditfile_xaf', year, idempotency_key: randomUUID() });
  expect(made).toMatchObject({ exportKind: 'auditfile_xaf', mimeType: 'application/xml', originalFilename: `DAEL${year}.XAF`, fileCount: 1, notices });
  expect(made.downloadUrl).toContain(`/api/documenten/${made.id}?`);
  const { xml } = await readAuditfile(ctx, made);
  await expectSameBooks(ctx, year, xml, kind);
  return xml;
}
const open = (year: number) => expect.stringContaining(`${year} is nog niet afgesloten`);

beforeAll(async () => {
  server = await startAppServer();
}, 60_000);
afterAll(async () => {
  await server?.close();
});

describe.each<[string, PrivateLimitedSpec, Kind]>([
  ['a bv with VAT returns', OPERATING, 'bv'],
  ['a holding without VAT returns', HOLDING, 'bv_without_vat'],
])('%s', (_name, spec, kind) => {
  it('exports a closed and an open year, with the decision about the result in between', async () => {
    const ctx = await createPrivateLimited(spec);
    const client = await connect(ctx);
    await bookPrivateLimitedYear(ctx, client, spec, 2024);
    await closeQuarters(ctx, spec, 2024);
    await closeFiscalYear(ctx, { year: 2024 });
    await check(ctx, client, 2024, kind, []);
    await bookPrivateLimitedYear(ctx, client, spec, 2025);
    const decision = await callTool<{ id: string }>(client, 'create_result_appropriation_draft', await decisionArgs(ctx, spec, 2024));
    await postManualEntry(ctx, { id: decision.id });
    const xml = await check(ctx, client, 2025, kind, [open(2025)]);
    expect(xml).toContain('<Source>Daelder (MCP)</Source>');
    await client.close();
  }, 180_000);
});

describe('an eenmanszaak without VAT returns', () => {
  it('exports the year before and after its closing, without a VAT number', async () => {
    const { ctx } = await createTenant('Auditfile zonder btw');
    await completeOnboarding(ctx, {
      legalForm: 'sole_proprietorship', vatPeriod: 'none', name: 'Test Zonder Btw', addressLine1: 'Kanaalweg 1', postalCode: '3526 KL', city: 'Utrecht',
      kvkNumber: '12345678', iban: 'NL91ABNA0417164300', bookkeepingStartDate: '2025-01-01',
    });
    const client = await connect(ctx);
    await bookYearWithoutVat(ctx, client);
    const before = await check(ctx, client, 2025, 'sole_without_vat', [open(2025)]);
    expect(before).toContain('<taxRegIdent></taxRegIdent>');
    expect(before).toContain('<currency><curCode>USD</curCode><curAmnt>20.00</curAmnt></currency>');
    expect(before).not.toContain('<vatID>V21</vatID>');
    await closeFiscalYear(ctx, { year: 2025 });
    await check(ctx, client, 2025, 'sole_without_vat', []);
    await client.close();
  }, 180_000);
});

describe('request_export with auditfile_xaf', () => {
  it('works for every role, gives the same file for the same key and needs a year', async () => {
    const { people } = await tenantWithRoles('Auditfile MCP rollen');
    const owner = await connect(people.owner.ctx);
    const accounts = await callTool<{ items: { id: string; code: string }[] }>(owner, 'list_ledger_accounts');
    const id = (code: string) => accounts.items.find((a) => a.code === code)!.id;
    const draft = await callTool<{ id: string }>(owner, 'create_manual_entry_draft', { date: '2025-03-01', description: 'Inleg', lines: [{ ledger_account_id: id('1000'), amount_cents: 1000 }, { ledger_account_id: id('0510'), amount_cents: -1000 }], idempotency_key: 'inleg' });
    await postManualEntry(people.owner.ctx, { id: draft.id });
    for (const role of ROLES) {
      const client = role === 'owner' ? owner : await connect(people[role].ctx);
      const args = { kind: 'auditfile_xaf', year: 2025, idempotency_key: `rol-${role}` };
      const first = await callTool<ExportResult>(client, 'request_export', args);
      const second = await callTool<ExportResult>(client, 'request_export', args);
      expect([role, second.id, second.notices]).toEqual([role, first.id, first.notices]);
      const missing = await client.callTool({ name: 'request_export', arguments: { kind: 'auditfile_xaf', idempotency_key: `leeg-${role}` } });
      expect(missing.isError).toBe(true);
      expect(JSON.stringify(missing.content)).toContain('validation');
      await client.close();
    }
  });
});

describe('the description of request_export', () => {
  it('explains the kind and says when the year is required', async () => {
    const { ctx } = await createTenant('Auditfile omschrijving');
    const client = await connect(ctx);
    const tool = (await client.listTools()).tools.find((t) => t.name === 'request_export')!;
    const properties = tool.inputSchema.properties as Record<string, { description?: string; enum?: string[] }>;
    expect(properties.kind!.enum).toEqual(['tables_csv', 'documents_zip', 'year_overview_pdf', 'auditfile_xaf']);
    expect(properties.kind!.description).toContain('XAF 4.0');
    expect(properties.year!.description).toContain('auditfile_xaf');
    await client.close();
  });
});
