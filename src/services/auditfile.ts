import { type AnyColumn, type SQL, and, asc, eq, isNull, lte, sql } from 'drizzle-orm';
import packageJson from '../../package.json';
import { AuditfileError, type Auditfile, type AuditfileEntry, type AuditfileSourceType, buildAuditfile } from '@/core/auditfile';
import { type AccountType, type SystemRole } from '@/core/seed-data';
import { type Rubric, type VatCodeDef, type VatComponent } from '@/core/vat';
import { administrations, bankAccounts, bankTransactions, contacts, fiscalYearClosings, journalEntries, journalLines, ledgerAccounts, purchaseDocuments, salesInvoices, vatCodes } from '@/db/schema/public';
import { type Tx } from '@/db/types';
import { type Ctx, ServiceError } from './context';
import { todayInNetherlands } from './reports';
import { userNames } from './user-names';
import { loadVatPeriod } from './vat-period';

/** Reads the books of a fiscal year and writes them as an auditfile (XAF 4.0), for requestExport (PLAN.md fase 13). */

/** A name of eight positions, as the Belastingdienst describes it (Toelichting 1.4, B131). */
export const auditfileName = (year: number) => `DAEL${year}.XAF`;

/** One of these ids, as one parameter: there can be more of them than a query can have parameters. */
const oneOf = (column: AnyColumn, ids: readonly (string | null)[]): SQL => sql`${column} = any(${sql.param([...new Set(ids.filter((id) => id !== null))])}::uuid[])`;

async function loadEntries(tx: Tx, ctx: Ctx, endDate: string): Promise<AuditfileEntry[]> {
  const inAdministration = ctx.administrationId;
  // Entries and lines in one query, so that a booking made in the meantime is in it completely or not at all.
  const rows = await tx
    .select({
      entryNo: journalEntries.entryNo,
      date: journalEntries.date,
      sourceType: journalEntries.sourceType,
      entryDescription: journalEntries.description,
      createdVia: journalEntries.createdVia,
      createdByUserId: journalEntries.createdByUserId,
      entryInvoiceId: journalEntries.salesInvoiceId,
      entryPurchaseId: journalEntries.purchaseDocumentId,
      bankTransactionId: journalEntries.bankTransactionId,
      lineNo: journalLines.lineNo,
      accountId: journalLines.ledgerAccountId,
      amountCents: journalLines.amountCents,
      description: journalLines.description,
      vatCode: vatCodes.code,
      vatRubric: journalLines.vatRubric,
      vatComponent: journalLines.vatComponent,
      contactId: journalLines.contactId,
      lineInvoiceId: journalLines.salesInvoiceId,
      linePurchaseId: journalLines.purchaseDocumentId,
    })
    .from(journalLines)
    .innerJoin(journalEntries, and(eq(journalEntries.administrationId, journalLines.administrationId), eq(journalEntries.id, journalLines.entryId)))
    .leftJoin(vatCodes, and(eq(vatCodes.administrationId, journalLines.administrationId), eq(vatCodes.id, journalLines.vatCodeId)))
    .where(and(eq(journalLines.administrationId, inAdministration), lte(journalEntries.date, endDate)))
    .orderBy(asc(journalEntries.entryNo), asc(journalLines.lineNo));

  const invoices = new Map(
    (
      await tx
        .select({ id: salesInvoices.id, number: salesInvoices.number, issuedOn: salesInvoices.invoiceDate, deliveredOn: salesInvoices.deliveryDate, contactId: salesInvoices.contactId })
        .from(salesInvoices)
        .where(and(eq(salesInvoices.administrationId, inAdministration), oneOf(salesInvoices.id, rows.flatMap((r) => [r.entryInvoiceId, r.lineInvoiceId]))))
    ).map((i) => [i.id, i]),
  );
  const purchases = new Map(
    (
      await tx
        .select({
          id: purchaseDocuments.id,
          number: purchaseDocuments.invoiceNumber,
          issuedOn: purchaseDocuments.invoiceDate,
          deliveredOn: purchaseDocuments.deliveryDate,
          contactId: purchaseDocuments.contactId,
          currency: purchaseDocuments.currency,
          totalForeignCents: purchaseDocuments.totalForeignCents,
        })
        .from(purchaseDocuments)
        .where(and(eq(purchaseDocuments.administrationId, inAdministration), oneOf(purchaseDocuments.id, rows.flatMap((r) => [r.entryPurchaseId, r.linePurchaseId]))))
    ).map((p) => [p.id, p]),
  );
  const bank = new Map(
    (
      await tx
        .select({ id: bankTransactions.id, accountId: bankAccounts.ledgerAccountId, iban: bankAccounts.iban, counterpartyIban: bankTransactions.counterpartyIban, reference: bankTransactions.bankReference })
        .from(bankTransactions)
        .innerJoin(bankAccounts, and(eq(bankAccounts.administrationId, bankTransactions.administrationId), eq(bankAccounts.id, bankTransactions.bankAccountId)))
        .where(and(eq(bankTransactions.administrationId, inAdministration), oneOf(bankTransactions.id, rows.map((r) => r.bankTransactionId))))
    ).map((b) => [b.id, b]),
  );
  const names = await userNames(tx, rows.map((r) => r.createdByUserId));

  const entries = new Map<number, AuditfileEntry>();
  for (const r of rows) {
    let entry = entries.get(r.entryNo);
    if (!entry) {
      const sourceType = r.sourceType as AuditfileSourceType;
      const invoice = sourceType === 'sales_invoice' && r.entryInvoiceId ? invoices.get(r.entryInvoiceId) : undefined;
      const purchase = sourceType === 'purchase_document' && r.entryPurchaseId ? purchases.get(r.entryPurchaseId) : undefined;
      entry = {
        entryNo: r.entryNo,
        date: r.date,
        sourceType,
        description: r.entryDescription,
        createdVia: r.createdVia as AuditfileEntry['createdVia'],
        createdByName: r.createdByUserId ? (names.get(r.createdByUserId) ?? null) : null,
        document: invoice ? { ...invoice, currency: 'EUR', totalForeignCents: null } : (purchase ?? null),
        bank: (r.bankTransactionId && bank.get(r.bankTransactionId)) || null,
        lines: [],
      };
      entries.set(r.entryNo, entry);
    }
    entry.lines.push({
      lineNo: r.lineNo,
      accountId: r.accountId,
      amountCents: r.amountCents,
      description: r.description,
      vatCode: r.vatCode,
      vatRubric: r.vatRubric as Rubric | null,
      vatComponent: r.vatComponent as VatComponent | null,
      contactId: r.contactId,
      documentNumber: (r.lineInvoiceId ? invoices.get(r.lineInvoiceId)?.number : r.linePurchaseId ? purchases.get(r.linePurchaseId)?.number : null) ?? null,
    });
  }
  return [...entries.values()];
}

/** The auditfile of a fiscal year of the active administration. A year that is not closed yet is allowed, with a notice. */
export async function buildAdministrationAuditfile(tx: Tx, ctx: Ctx, year: number): Promise<Auditfile> {
  const today = todayInNetherlands();
  if (year > Number(today.slice(0, 4))) throw new ServiceError('validation', `${year} is nog niet begonnen. Kies een jaar waarin al is geboekt.`);
  const [administration] = await tx.select().from(administrations).where(eq(administrations.id, ctx.administrationId));
  if (!administration) throw new ServiceError('not_found', 'Administratie niet gevonden.');
  const entries = await loadEntries(tx, ctx, `${year}-12-31`);
  const accounts = await tx
    .select({ id: ledgerAccounts.id, code: ledgerAccounts.code, name: ledgerAccounts.name, type: ledgerAccounts.type, systemRole: ledgerAccounts.systemRole })
    .from(ledgerAccounts)
    .where(eq(ledgerAccounts.administrationId, ctx.administrationId))
    .orderBy(asc(ledgerAccounts.code));
  const codes = await tx.select().from(vatCodes).where(eq(vatCodes.administrationId, ctx.administrationId)).orderBy(asc(vatCodes.code));
  const relations = await tx.select().from(contacts).where(eq(contacts.administrationId, ctx.administrationId)).orderBy(asc(contacts.createdAt), asc(contacts.id));
  const [closing] = await tx
    .select({ id: fiscalYearClosings.id })
    .from(fiscalYearClosings)
    .where(and(eq(fiscalYearClosings.administrationId, ctx.administrationId), eq(fiscalYearClosings.year, year), isNull(fiscalYearClosings.reopenedAt)));
  try {
    const file = buildAuditfile({
      year,
      createdOn: today,
      softwareVersion: packageJson.version,
      withVat: (await loadVatPeriod(tx, ctx.administrationId)) !== 'none',
      company: { ...administration, name: administration.legalName ?? administration.name },
      accounts: accounts.map((a) => ({ ...a, type: a.type as AccountType, systemRole: a.systemRole as SystemRole | null })),
      vatCodes: codes.map((c) => ({
        code: c.code,
        name: c.name,
        direction: c.direction as VatCodeDef['direction'],
        rateBps: c.rateBps,
        mechanism: c.mechanism as VatCodeDef['mechanism'],
        baseRubric: c.baseRubric as Rubric | null,
        vatRubric: c.vatRubric as Rubric | null,
        deductionRubric: c.deductionRubric as Rubric | null,
        periodBasis: c.periodBasis as VatCodeDef['periodBasis'],
        requiresCustomerVatId: c.requiresCustomerVatId,
        invoiceNote: c.invoiceNote,
        archived: c.archivedAt !== null,
      })),
      contacts: relations.map((c) => ({ ...c, name: c.companyName })),
      entries,
    });
    return closing ? file : { ...file, notices: [`${year} is nog niet afgesloten. De cijfers in dit bestand kunnen dus nog veranderen.`, ...file.notices] };
  } catch (e) {
    if (e instanceof AuditfileError) throw new ServiceError('validation', e.message);
    throw e;
  }
}
