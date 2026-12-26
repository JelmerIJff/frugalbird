# Daelder: plan

Opgesteld op 11-11-2026 op basis van SPEC.md, CLAUDE.md, de bestanden in fixtures/ en
de actuele documentatie. Fiscale keuzes met bron staan in docs/beslissingen.md
(verwijzingen B1.. en O1..).

## Voortgang

- [x] Fase 1: spec en plan. Afwijkingen van SPEC.md en CLAUDE.md staan in paragraaf 1.
- [x] Fase 2: fundament (11-11-2026). Afwijkingen en uitgezochte punten staan onder
  "Fase 2: fundament" in paragraaf 9: geen bron-FK's op het journaal tot fase 3/4,
  btw-afsluitpost naar fase 6, TypeScript 7 met de TS 6-API voor typescript-eslint,
  strengere btw-checks in de database.
- [x] Fase 3: verkoop (11-11-2026). Afwijkingen staan onder "Fase 3: verkoop" in paragraaf 9:
  extra kolom `vat_snapshot`, geen foreign key voor het logo, `contact_ibans` naar fase 5,
  S3-adapter niet tegen een echte bucket getest, twee fase-2-tests met akkoord omgezet naar
  specificaties in src/db/app-privileges.ts en src/mcp/tool-manifest.ts.
- [x] Fase 4: inkoop (11-11-2026). Afwijkingen staan onder "Fase 4: inkoop" in paragraaf 9: extractie voorlopig
  getest met OpenAI (geen Anthropic-key), extra extractievelden, horeca-regel op de kostenrekening (B26),
  `reverse_purchase_document` erbij in MCP, e2e op een eigen dev-server met gemockte extractie.
- [x] Fase 5: bank (12-11-2026). Afwijkingen staan onder "Fase 5: bank" in paragraaf 9: eigen XML-lezer, extra
  kolommen en saldocontroles, `confirm_booking_proposals` erbij in MCP, via MCP geen nieuwe bankrekening, betalingsverschil
  zonder btw-effect (B27, O11), tegenboeken op de transactiedatum (B28), open punten voor fase 6.
- [x] Fase 6: rapporten, afsluiten, import en export (12-11-2026). Afwijkingen staan onder "Fase 6" in paragraaf 9:
  migraties 0005–0010, strenger btw-slot op de btw-rekeningen en btw-overboekingen (O12 opgelost), memoriaal met
  btw-codes, extra MCP-tools en `request_export` als schrijftool, XAF-import alleen-lezen via een databaseregel, bankimport
  weigert transacties in een afgesloten periode (heropenscript is nu een harde eis voor fase 7).
- [x] Fase 7: deploy (23-12-2026). Lokaal draaien in Docker is af (18-11-2026); Coolify vervalt op verzoek van de eigenaar.
  Het script voor heropenen (harde eis, B40) is af (23-12-2026, B65-B68). Afwijkingen staan onder "Fase 7: deploy" in paragraaf 9.
- [x] Fase 8: veilig op internet (25-12-2026). Afwijkingen en de bevindingen van de beveiligingsreview staan onder
  "Fase 8: veilig op internet" in paragraaf 9: extra limieten en grenzen aan importbestanden (B101-B105), een nieuw
  toestemmingsscherm, en geen migraties. Er staan geen bevindingen van hoog of middel niveau open.
- [x] Fase 9: profiel per rechtsvorm (25-12-2026). Afwijkingen staan onder "Fase 9: profiel per rechtsvorm" in paragraaf 9:
  boeken kan pas als de rekening voor het resultaat er is (B107), de rechtsvorm ligt ook vast na de eerste boeking (B108), en
  migratie 0015. De boekhoud-reviewer heeft geen open bevindingen.
- [x] Fase 10: administratie zonder btw (25-12-2026). Afwijkingen staan onder "Fase 10: administratie zonder btw" in paragraaf 9:
  zonder btw-aangifte wordt er ook niets op de btw-rekeningen geboekt (B115), concepten worden bij het wisselen omgezet (B113), en
  migratie 0016. De boekhoud-reviewer heeft geen open bevindingen.
- [x] Fase 11: bv en holding (26-12-2026). Afwijkingen staan onder "Fase 11: bv en holding" in paragraaf 9: de app weigert een
  resultaat twee keer te verdelen (B117), de grens voor excessief lenen loopt tot en met 2027 (O15), de afronding van
  dividendbelasting is een open vraag (O22), en migratie 0017. De boekhoud-reviewer heeft geen open bevindingen.
- [x] Fase 12: toegang voor de boekhouder (26-12-2026). Afwijkingen staan onder "Fase 12: toegang voor de boekhouder" in
  paragraaf 9: wie uitnodigt, een rol wijzigt of accepteert, moet net hebben ingelogd (B124, B126), een uitnodiging geeft
  hooguit Volledig (B127), en migratie 0018. De beveiligingsreview heeft geen open bevindingen van hoog of middel niveau.
- [x] Fase 13: auditfile-export
- [ ] Fase 14: vof en maatschap
- [ ] Fase 15: stichting en vereniging

Fase 8 t/m 15 zijn uitgewerkt op 24-12-2026, met een goal-prompt per fase, onder "Fase 8 t/m 15" in paragraaf 9.

Per fase: afvinken met een korte notitie over wat afwijkt van dit plan.

## 1. Beslissingen die je moet nalopen

Dit zijn de punten waar het plan afwijkt van SPEC.md of CLAUDE.md, of waar ik een
keuze heb gemaakt die je anders kunt willen.

1. **Better Auth-tabellen hebben geen administration_id.** Sessies, passkeys en
   OAuth-tokens horen bij een gebruiker, niet bij een administratie. Die tabellen
   staan in een eigen Postgres-schema `auth` met een eigen databaserol; de regel
   over administration_id en RLS geldt voor het schema `public`. De app-rol kan in
   `auth` alleen `users` lezen. Besloten op 11-11-2026; CLAUDE.md is hierop
   aangepast.
2. **Twee soorten periodeslot.** SPEC.md zegt dat een afgesloten periode geen
   boekingen accepteert. Een kwartaal sluit je in januari af na de aangifte, maar de
   afschrijving per 31-12 boek je pas bij de jaarafsluiting. Daarom: een btw-slot
   (kwartaal) weigert alleen journaalposten met btw-regels; een volledig slot (jaar)
   weigert alles. Beide dwingt de database af.
3. **Heropenen kan niet in de app.** Correcties gaan in de eerstvolgende open periode
   (B21). Heropenen kan alleen met `scripts/reopen.ts` onder de eigenaarsrol, met audit-regel (B65-B68).
4. **Uitbreidingen door je antwoorden:** import van de Moneybird-auditfile (XAF),
   memoriaalboeking, verkoop aan zakelijke EU-klanten (3b), inkoop in vreemde
   valuta. KOR kan niet aan in v1 (B22).
5. **Uitbreidingen uit de fixtures:** inkoop van goederen uit de EU (4b) en diensten
   van buiten de EU (4a), bon prive betaald (boeking tegen privestortingen), meerdere
   bankrekeningen in het model (parsers alleen voor ING), heic-foto's.
6. **MCP ruimer dan de lijst in SPEC.md,** omdat CLAUDE.md elke use-case via MCP eist
   tenzij SPEC.md hem uitsluit: producten aanmaken, een bon boeken, een bankboeking
   tegenboeken, memoriaalconcept, export aanvragen. Niet via MCP, naast de lijst uit
   SPEC.md: XAF-import en memoriaal definitief maken. Wil je "bon boeken" alleen in
   de UI, schrap dan `book_purchase_document`.
7. **Boekingsregels vullen een voorstel in,** ze boeken niet zelf. Er is wel een
   bulkactie "bevestig alle voorstellen". Die slaat een transactie over die past bij een
   openstaande factuur of bon, want de regel zou kosten of omzet en btw dubbel boeken.
8. **Geen e-mailverzending van facturen.** Je downloadt de pdf.
9. **Geanonimiseerde testbestanden zijn volledig verzonnen op de structuur na:** namen, IBAN's,
   kenmerken en omschrijvingen, en sinds het open source maken ook bedragen en datums (B69).
10. **Drizzle 0.45 (stabiel) in plaats van 1.0-rc.** Geen relational queries v1
    gebruiken, zodat de overstap naar 1.0 mechanisch blijft.

## 2. Wat de fixtures laten zien

- **ING CAMT.053** (camt.053.001.02): een statement per bestand, saldi OPBD en CLBD,
  elke boeking heeft een unieke `NtryRef` en `AcctSvcrRef`, een `TxDtls` per boeking,
  alles EUR en status BOOK. Tegenpartij staat in `RltdPties` (Cdtr of Dbtr naar
  richting); bij bankkosten en pinbetalingen ontbreekt die. Omschrijving in
  `RmtInf/Ustrd`, soms een gestructureerd kenmerk in `RmtInf/Strd/CdtrRefInf`.
- **ING CSV**: puntkomma, alles tussen aanhalingstekens, Engelse kolomkoppen
  (`Date`, `Name / Description`, `Account`, `Counterparty`, `Code`, `Debit/credit`,
  `Amount (EUR)`, `Transaction type`, `Notifications`, `Resulting balance`, `Tag`),
  datum `jjjjmmdd`, bedrag met komma, nieuwste regel eerst, geen unieke id per regel.
- **De twee bestanden bevatten dezelfde transacties.** Gemeten: de sleutel
  (boekdatum, bedrag met teken, tegenrekening) is in beide gelijk en komt nergens
  dubbel voor; het lopend saldo uit de CSV is gelijk aan beginsaldo plus cumulatief
  uit de CAMT. Hierop rust de ontdubbeling in paragraaf 5.5.
- **Bonnen**: een kassabon (pinbetaling, 21%), een Nederlandse factuur met 21%, een
  Duitstalige factuur met intracommunautaire levering (0%, btw-id's van beide
  partijen), een factuur waarop een vooruitbetaling is verrekend (te betalen bedrag
  wijkt af van subtotaal plus btw) en een heic-foto van 4032 x 3024.
- **Verkoopfacturen**: nummer `jjjj-nnnn`, een regel met aantal, prijs en 21%,
  vervaldatum 14 dagen, contactpersoon in de adressering.
- **Moneybird-export**: auditfile XAF 3.2 en 4.0 (50 rekeningen, 34 beginbalansregels,
  120 boekingen in 5 dagboeken, 4 btw-codes), kolommenbalans, balans,
  resultatenrekening en btw-overzicht. Die vier rapporten zijn de verwachte uitkomst
  voor de importtest in fase 6. In gebruik: 21% verkoop (1a), 21% inkoop (5b),
  binnen EU verlegd (4b) en buiten EU verlegd (4a).

## 3. Stack (versies gecontroleerd op 11-11-2026)

| Onderdeel | Keuze | Let op |
|---|---|---|
| Runtime | Node 24 LTS, pnpm 12 | |
| Framework | Next.js 16.4, React 19.2, App Router | `proxy.ts` in plaats van middleware; `cookies()`, `headers()` en `params` zijn async; Turbopack is standaard; `next lint` bestaat niet meer. Cache Components blijft uit: alles is per gebruiker en per administratie. |
| TypeScript | strict; 7.0 als Next, drizzle-kit en typescript-eslint ermee werken, anders laatste 5.x | Uitkomst vastleggen in fase 2. |
| Database | PostgreSQL 18 | `uuidv7()` is ingebouwd. |
| ORM | drizzle-orm 0.45, drizzle-kit 0.31, drizzle-zod | Policies met `pgPolicy`; `FORCE ROW LEVEL SECURITY`, triggers en functies in handgeschreven SQL-migraties (`drizzle-kit generate --custom`). |
| Validatie | Zod 4 | Ook vereist door de MCP SDK. |
| Auth | better-auth 1.7 met `@better-auth/passkey`, `@better-auth/mcp`, `@better-auth/cimd`, `jwt()` | De oude ingebouwde `mcp`-plugin bestaat niet meer; `@better-auth/mcp` is de OAuth 2.1-provider. |
| MCP | `@modelcontextprotocol/server` 2.x (`createMcpHandler`, `responseMode: 'json'`), `@modelcontextprotocol/client` in tests | Spec 2026-07-28 is stateless. `legacy: 'stateless'` aan laten staan: Claude documenteert nog de 2025-revisies. |
| UI | shadcn CLI 4 met `-b base` (Base UI), Tailwind 4, cmdk, TanStack Table 9 | Base UI gebruikt `render={...}` in plaats van `asChild`. |
| Tests | Vitest 5, Playwright 1.65 | Integratietests tegen een echte Postgres 18. Passkey in e2e via de virtuele WebAuthn-authenticator van Chromium. |
| Pdf | Playwright (Chromium) rendert een HTML-sjabloon | Chromium moet in het Docker-image. |
| Extractie | Anthropic SDK, model via `ANTHROPIC_MODEL` (standaard `claude-sonnet-5-5`), uitvoer volgens een strikt Zod-schema | Heic wordt eerst naar jpeg omgezet; de API-details opzoeken aan het begin van fase 4. |
| Opslag | S3-compatibel met een lokale-map-adapter | Sleutels onder `adm/{administration_id}/`. |

Mappen:

```
src/core/      pure functies: geld, btw, journaalposten, factuurtotalen, nummering,
               bankparsers, xaf-parser, matching, boekingsregels, rapporten
src/db/        Drizzle-schema, migraties, clients (app, auth), withAdministration
src/services/  use-cases: (ctx, input) => resultaat; validatie, audit, idempotentie
src/mcp/       serverfabriek en toolregister; een tool is schema plus service-aanroep
src/app/       routes en server actions; een action is sessie plus service-aanroep
src/lib/       auth, opslag, pdf, extractie
tests/         fixtures (geanonimiseerd), verwacht, integratie, mcp, e2e
scripts/       seed, create-user, anonymize-fixtures, backup, restore
```

`Ctx = { userId, administrationId, role, source: 'ui' | 'mcp' | 'system', clientId?, requestId }`.
Een lintregel verbiedt in `src/core` imports van `next`, `drizzle-orm`, `pg`, `node:*`
en alles buiten `src/core`.

## 4. Tenant-isolatie

### 4.1 Rollen

| Rol | Gebruik | Rechten |
|---|---|---|
| `frugalbird_owner` | migraties, seed, noodscripts | eigenaar van beide schema's, BYPASSRLS |
| `frugalbird_app` | de applicatie | geen eigenaar, NOBYPASSRLS, alleen DML op `public`; op de journaaltabellen en het audit log alleen SELECT en INSERT; in `auth` alleen SELECT op `users` |
| `frugalbird_auth` | Better Auth | alleen het schema `auth` |
| `frugalbird_backup` | pg_dump | alleen lezen, BYPASSRLS |

De app weigert te starten als haar rol superuser is, BYPASSRLS heeft of eigenaar van
een tabel is.

### 4.2 Helper en policies

`withAdministration(ctx, fn)` opent een transactie, zet
`set_config('app.user_id', ..., true)` en `set_config('app.administration_id', ..., true)`,
controleert het lidmaatschap en roept `fn(tx)` aan. Services krijgen alleen die `tx`;
er is geen andere weg naar de app-pool.

Functies `app.current_administration_id()` en `app.current_user_id()` lezen de
instelling en geven NULL terug als die ontbreekt, zodat een query zonder context
niets ziet.

Elke tabel in `public` behalve `administrations` en `memberships`:

```sql
ALTER TABLE t ENABLE ROW LEVEL SECURITY;
ALTER TABLE t FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON t FOR ALL TO frugalbird_app
  USING (administration_id = app.current_administration_id())
  WITH CHECK (administration_id = app.current_administration_id());
```

- `administrations`: SELECT als `id` de actieve administratie is of de gebruiker er
  lid van is; UPDATE alleen de actieve; geen INSERT of DELETE voor de app-rol.
- `memberships`: SELECT op de actieve administratie of op `user_id` van de gebruiker;
  geen INSERT, UPDATE of DELETE voor de app-rol. Administraties
  maak je met een script onder de owner-rol.
- Wie toegang heeft verandert alleen via databasefuncties (migratie 0018, B124). Uitnodigen, rol wijzigen en intrekken
  vragen het token van een geldige sessie van een eigenaar. De app-rol kan `app.user_id` zelf zetten maar geen sessies lezen,
  dus alleen die instelling is niet genoeg. Accepteren loopt via de auth-rol. Op `invitations` heeft de app-rol alleen SELECT.

Elke tenant-tabel heeft `UNIQUE (administration_id, id)`. Elke verwijzing is een
samengestelde foreign key `(administration_id, x_id)` naar `(administration_id, id)`.

### 4.3 Bewaking

Een catalogustest loopt over `pg_catalog` en faalt als een tabel in `public`
geen `administration_id` heeft (behalve `administrations`, die op `id` filtert), RLS
niet aan of niet geforceerd is, geen policy heeft, of een foreign key naar een
tenant-tabel heeft zonder `administration_id`. Een nieuwe tabel zonder policy laat dus
de testsuite falen. Dezelfde test faalt als het schema `auth` een tabel bevat die
niet in de door Better Auth gegenereerde lijst staat, of als de app-rol daar meer
mag dan SELECT op `users`.

## 5. Datamodel

Conventies: `id uuid` met `uuidv7()`; `administration_id uuid not null`; geld als
`bigint` in centen met de naam `*_cents`; aantallen als `*_milli` (duizendsten);
tarieven in basispunten; datums als `date`; geen `numeric` of float voor geld.
Teken in het journaal: positief is debet, negatief is credit.

### 5.1 Auth-schema (gegenereerd door Better Auth, meervoudige namen)

`users`, `sessions` (met extra veld `active_administration_id`), `accounts`,
`verifications`, `passkeys`, `jwks`, `oauth_clients`, `oauth_resources`,
`oauth_client_resources`, `oauth_refresh_tokens`, `oauth_access_tokens`,
`oauth_consents`, `oauth_client_assertions`. De definitieve lijst komt uit
`npx auth generate` in fase 2. `reference_id` op consent en refresh token bevat het
`administration_id` waarvoor het token geldt.

### 5.2 Kern

**administrations**: `name`, `legal_name`, `address_line1`, `address_line2`,
`postal_code`, `city`, `country_code`, `kvk_number`, `vat_id`, `iban`, `email`,
`phone`, `logo_document_id`, `invoice_number_format` (standaard `{jjjj}-{nnnn}`),
`default_payment_term_days` (14), `invoice_footer`, `vat_period` (check: `quarter`),
`kor_enabled` (check: `false`), `bookkeeping_start_date`, `legal_form` (check: `sole_proprietorship`, B70),
`onboarded_at` (leeg: de eigenaar ziet eerst de onboarding).

**memberships**: PK `(administration_id, user_id)`, `role` (`owner`, `bookkeeper`, `preparer`, `viewer`; in de app
Eigenaar, Volledig, Klaarzetten en Alleen lezen). Wat elke rol mag staat in `src/services/permissions.ts`.

**invitations**: `name`, `email` (kleine letters), `role` (niet `owner`), `token_hash` (sha256, uniek), `created_by_user_id`,
`expires_at` (7 dagen), `accepted_at`, `accepted_by_user_id`, `revoked_at`.

**ledger_accounts**: `code` (uniek per administratie), `name`,
`type` (`asset`, `liability`, `equity`, `revenue`, `expense`),
`system_role` (nullable, uniek per administratie: `debtors`, `creditors`,
`vat_receivable`, `vat_payable`, `vat_settlement`, `equity`, `private_deposits`,
`private_withdrawals`, `transfers`, `suspense`, `payment_differences`,
`fx_differences`, `vat_rounding`), `closes_at_year_end` (gaat de rekening bij de
jaarafsluiting naar nul; ligt vast bij elk type behalve `equity`),
`default_vat_code_id`, `archived_at`.
Trigger: `type`, `system_role` en `closes_at_year_end` wijzigen niet zodra er
journaalregels zijn; verwijderen kan alleen zonder regels (foreign key). Zonder
rekening met de rol `equity` weigert de database elke journaalpost.

**vat_codes**: `code` (uniek per administratie), `name`, `direction` (`sales`,
`purchase`), `rate_bps`, `mechanism` (`charged`, `reverse_charge`, `none`),
`base_rubric`, `vat_rubric`, `deduction_rubric` (alle drie nullable),
`period_basis` (`invoice_date`, `delivery_date`), `requires_customer_vat_id`,
`invoice_note`, `archived_at`. Trigger: tarief, mechanisme en rubrieken wijzigen
niet zodra de code is gebruikt; een nieuw tarief is een nieuwe code.

**number_sequences**: PK `(administration_id, kind, series_key)`, `next_value`.
`kind` is `sales_invoice` of `journal_entry`. Ophogen gebeurt met een rijslot in
dezelfde transactie als het stuk, zodat een rollback geen gat laat.

**journal_entries**: `entry_no` (uniek per administratie), `date`, `vat_date`,
`description`, `source_type` (`sales_invoice`, `purchase_document`,
`bank_transaction`, `private_payment`, `manual`, `vat_return`, `year_close`,
`opening_balance`, `ledger_import`), en een foreign key per bron:
`sales_invoice_id`, `purchase_document_id`, `bank_transaction_id`,
`manual_entry_id`, `vat_return_id`, `fiscal_year_closing_id`, `ledger_import_id`;
`reverses_entry_id` (uniek: een post wordt hooguit een keer tegengeboekt),
`created_by_user_id`, `created_via` (`ui`, `mcp`, `system`), `created_xact`.
Check: precies de foreign key die bij `source_type` hoort is gevuld
(`private_payment` gebruikt `purchase_document_id`, `opening_balance` gebruikt
`ledger_import_id`). Uitzondering sinds fase 6: `manual_entry_id` en
`fiscal_year_closing_id` mogen alleen bij hun soort staan, maar een `manual`- of
`year_close`-post zonder bronrij blijft toegestaan (memoriaal van voor fase 6, bankhistorie
van fase 5); de jaarafsluiting zelf heeft altijd haar rij.

**journal_lines**: `entry_id`, `line_no`, `ledger_account_id`, `amount_cents`
(check: niet 0), `description`, `contact_id`, `vat_code_id`, `vat_rubric`,
`vat_component` (`base`, `vat`), `sales_invoice_id`, `purchase_document_id`.
Check: een rubriek vereist een component en een btw-code.
De rubriek staat op de regel zelf. Het btw-overzicht telt regels per rubriek en
component; openstaande posten zijn de regels op debiteuren en crediteuren per
factuur of bon. Rapporten hebben dus alleen `journal_entries`, `journal_lines` en
`ledger_accounts` nodig.

**period_locks**: `kind` (`vat`, `full`), `start_date`, `end_date`,
`vat_return_id`, `closed_by_user_id`, `closed_at`. Exclusion constraint: geen
overlap binnen dezelfde administratie en soort. Alleen INSERT voor de app-rol.

**audit_log**: `occurred_at`, `actor_user_id`, `source` (`ui`, `mcp`, `system`),
`oauth_client_id`, `action`, `entity_type`, `entity_id`, `idempotency_key`,
`summary` (jsonb), `request_id`. Alleen INSERT en SELECT. Elke muterende service
loopt via een wrapper die de audit-regel in dezelfde transactie schrijft.

**idempotency_keys**: PK `(administration_id, action, key)`, `request_hash`,
`response` (jsonb). Zelfde sleutel en zelfde hash geeft het opgeslagen antwoord;
zelfde sleutel met andere invoer is een fout.

### 5.3 Database-constraints op het journaal

| Regel | Afdwinging |
|---|---|
| Debet is credit | Deferred constraint trigger op `journal_lines`: per post is de som 0 en zijn er minstens twee regels. |
| Journaal is onveranderlijk | Geen UPDATE of DELETE-recht voor de app-rol, plus een trigger die beide weigert. Regels kunnen alleen worden toegevoegd in de transactie waarin de post is gemaakt (`created_xact`). |
| Volledig slot | Trigger bij INSERT op `journal_entries`: weigert als `date` in een `full`-slot valt. |
| Btw-slot | Dezelfde deferred trigger: weigert als de post een regel met `vat_rubric` heeft en `vat_date` in een `vat`-slot valt. |
| Geen verwijzing buiten de administratie | Samengestelde foreign keys. |

Corrigeren is altijd een tegenboeking: een nieuwe post met omgekeerde tekens en
`reverses_entry_id`, gedateerd in een open periode.

### 5.4 Verkoop en inkoop

**contacts**: `is_customer`, `is_supplier`, `company_name`, `attention`,
`address_line1`, `address_line2`, `postal_code`, `city`, `country_code`, `email`,
`phone`, `kvk_number`, `vat_id`, `payment_term_days`, `default_expense_account_id`,
`default_purchase_vat_code_id`, `default_sales_vat_code_id`, `external_ref`,
`archived_at`.

**contact_ibans**: `contact_id`, `iban` (uniek per administratie). Wordt gevuld als
je een transactie aan een contact koppelt; voedt de match-suggesties.

**products**: `name`, `description`, `unit`, `unit_price_cents`, `vat_code_id`,
`revenue_account_id`, `archived_at`.

**documents**: `storage_key` (check: begint met `adm/{administration_id}/`),
`original_filename`, `mime_type`, `size_bytes`, `sha256` (uniek per administratie),
`kind` (`purchase`, `sales_pdf`, `bank_file`, `ledger_file`, `logo`, `export`),
`derived_from_document_id`, `uploaded_by_user_id`, `uploaded_via`.

**sales_invoices**: `kind` (`invoice`, `credit_note`), `status` (`draft`, `final`),
`number`, `contact_id`, `credited_invoice_id`, `invoice_date`, `delivery_date`,
`due_date`, `reference`, `notes`, `subtotal_cents`, `vat_cents`, `total_cents`,
`seller_snapshot`, `buyer_snapshot` (jsonb), `is_imported`, `finalized_at`,
`finalized_by_user_id`.
- `UNIQUE (administration_id, number)`.
- Check: `draft` heeft geen nummer; `final` heeft nummer, snapshots en totalen.
- Check: een creditfactuur heeft `credited_invoice_id`.
- Trigger: een rij met status `final` kan niet worden gewijzigd of verwijderd; dat
  geldt ook voor haar regels.
- "Betaald" is geen kolom maar volgt uit het journaal: het openstaande bedrag op
  debiteuren voor deze factuur is 0. De pdf wordt uit de snapshot gerenderd en als
  document bewaard; de factuurrij verandert daarbij niet.

**sales_invoice_lines**: `invoice_id`, `position`, `product_id`, `description`,
`quantity_milli`, `unit_price_cents`, `line_total_cents`, `vat_code_id`,
`vat_rate_bps`, `revenue_account_id`.

**purchase_documents**: `status` (`draft`, `booked`, `reversed`), `document_id`,
`contact_id`, `invoice_number`, `invoice_date`, `delivery_date`, `due_date`,
`currency` (standaard `EUR`), `total_foreign_cents`, `fx_rate_e6`, `subtotal_cents`,
`vat_cents`, `total_cents` (altijd EUR), `extraction_id`, `replaces_id`,
`is_imported`, `booked_at`, `booked_by_user_id`.
- Trigger: vanaf `booked` is alleen de overgang naar `reversed` toegestaan.
- Tegenboeken maakt een tegenpost en een nieuw concept met `replaces_id`.

**purchase_document_lines**: `purchase_document_id`, `position`, `description`,
`ledger_account_id` (kosten- of activarekening), `vat_code_id`, `amount_cents`
(excl. btw, EUR), `vat_cents` (zoals op de factuur; 0 bij verlegging),
`foreign_amount_cents`.

**extractions**: `document_id`, `status` (`pending`, `succeeded`, `failed`), `model`,
`prompt_version`, `result` (jsonb, gevalideerd met het Zod-schema), `error`,
`input_tokens`, `output_tokens`. Een extractie is een voorstel; ze boekt niets.

**manual_entries** (memoriaal): `status` (`draft`, `posted`), `date`, `description`,
`lines` (jsonb: rekening, bedrag, omschrijving), `posted_at`, `posted_by_user_id`.
Definitief maken controleert de regels en maakt de journaalpost. Geen btw-rubrieken
op memoriaalregels in v1.

### 5.5 Bank

**bank_accounts**: `iban` (uniek per administratie), `name`, `ledger_account_id`
(uniek), `import_start_date` (transacties van voor die datum worden overgeslagen;
die zitten in de geimporteerde historie).

**bank_imports**: `bank_account_id`, `document_id`, `format` (`camt053`, `ing_csv`;
later `psd2`), `period_start`, `period_end`, `opening_balance_cents`,
`closing_balance_cents`, `parsed_count`, `inserted_count`, `duplicate_count`.

**bank_transactions**: `bank_account_id`, `import_id`, `booking_date`, `value_date`,
`amount_cents` (positief is ontvangen), `counterparty_name`, `counterparty_iban`,
`description`, `payment_reference`, `end_to_end_id`, `mandate_id`,
`bank_reference`, `transaction_code`, `balance_after_cents`, `dedupe_key`,
`dedupe_seq`, `journal_entry_id` (de huidige boeking; NULL is onverwerkt), `raw`.
- `UNIQUE (administration_id, bank_account_id, dedupe_key, dedupe_seq)`.
- Trigger: de verwijzing in `journal_entry_id` moet een post zijn met dit
  `bank_transaction_id`.

**booking_rules**: `name`, `priority`, `match_field` (`counterparty_name`,
`counterparty_iban`, `description`), `match_operator` (`contains`, `equals`),
`match_value`, `direction` (`in`, `out`, `any`), `action` (`book`, `private`),
`ledger_account_id`, `vat_code_id`, `is_active`.

**Ontdubbeling.** `dedupe_key` is de hash van rekening, boekdatum, bedrag met teken
en tegenrekening. Een tegenrekening die geen IBAN is, telt niet mee: de CSV geeft
die wel, CAMT niet. `dedupe_seq` is het volgnummer binnen dezelfde sleutel. De
sleutels van opgeslagen transacties worden bij elke import opnieuw berekend uit hun
velden, want eerdere versies telden zo'n tegenrekening wel mee. Importeren is
`INSERT ... ON CONFLICT DO NOTHING`. Hetzelfde bestand, een
overlappend bestand of dezelfde periode in het andere formaat levert zo geen dubbele
transacties op. Na elke import controleert de service of beginsaldo plus som gelijk
is aan het eindsaldo en of dat aansluit op wat er al staat; een verschil is een
waarschuwing in het importresultaat. Bekende beperking: twee identieke transacties
op een dag, verdeeld over twee bestanden die elk maar een deel van die dag bevatten.
Verschilt alleen een tegenrekening die geen IBAN is, dan geeft de import een
waarschuwing (`duplicate_other_account`). Een bestand met de hele dag voegt de
ontbrekende transactie alsnog toe.

**Een bron, later meer.** Parsers leveren `ParsedStatement` (rekening, saldi,
transacties). De importservice kent alleen dat type; een PSD2-koppeling wordt later
een extra bron met dezelfde uitvoer.

### 5.6 Afsluiten en importeren

**vat_returns**: `period_start`, `period_end` (uniek per administratie),
`rubrics` (jsonb: exact en afgerond per rubriek), `payable_cents`, `filed_on`.
De afsluitpost brengt de saldi van te betalen en te vorderen btw naar de rekening
Btw-afdracht en het afrondingsverschil naar Afrondingsverschillen btw-aangifte
(B9). Daarna volgt het btw-slot, in dezelfde transactie.

**fiscal_year_closings**: `year` (uniek per administratie), `closed_at`. De
afsluitpost per 31-12 brengt het resultaat en de priverekeningen naar het eigen
vermogen; daarna volgt het volledige slot.

**ledger_imports**: `document_id`, `format` (`xaf_3_2`, `xaf_4_0`), `fiscal_year`,
`period_start`, `period_end`, `account_mapping`, `vat_code_mapping` (jsonb),
`entry_count`. Uniek per administratie en boekjaar.

## 6. Standaard grootboekschema

Vier cijfers, klassieke Nederlandse indeling. Rekeningen zijn aanpasbaar; de
rekeningen met een systeemrol kun je hernoemen maar niet verwijderen.

| Code | Naam | Type | Systeemrol |
|---|---|---|---|
| 0100 | Computers en apparatuur | activa | |
| 0110 | Afschrijving computers en apparatuur | activa | |
| 0120 | Inventaris | activa | |
| 0130 | Afschrijving inventaris | activa | |
| 0500 | Eigen vermogen | eigen vermogen | equity |
| 0510 | Privestortingen | eigen vermogen | private_deposits |
| 0520 | Prive-opnamen | eigen vermogen | private_withdrawals |
| 0530 | Prive: inkomstenbelasting en Zvw | eigen vermogen | |
| 1000 | Bank (een rekening per bankrekening: 1000, 1010, ...) | activa | |
| 1090 | Kruisposten | activa | transfers |
| 1100 | Debiteuren | activa | debtors |
| 1190 | Overige vorderingen | activa | |
| 1400 | Te vorderen btw | activa | vat_receivable |
| 1500 | Te betalen btw | passiva | vat_payable |
| 1550 | Btw-afdracht | passiva | vat_settlement |
| 1600 | Crediteuren | passiva | creditors |
| 1690 | Overige schulden | passiva | |
| 1990 | Vraagposten | activa | suspense |
| 4100 | Huisvesting en werkruimte | kosten | |
| 4200 | Kantoorkosten | kosten | |
| 4210 | Software en abonnementen | kosten | |
| 4220 | Hosting en domeinen | kosten | |
| 4230 | Telefoon en internet | kosten | |
| 4240 | Kleine apparatuur (tot EUR 450) | kosten | |
| 4300 | Reclame en marketing | kosten | |
| 4310 | Representatie en relatiegeschenken | kosten | |
| 4320 | Eten en drinken zakelijk | kosten | |
| 4400 | Reis- en verblijfkosten | kosten | |
| 4500 | Administratie en advies | kosten | |
| 4510 | Verzekeringen | kosten | |
| 4520 | Bankkosten | kosten | |
| 4600 | Opleiding en vakliteratuur | kosten | |
| 4700 | Uitbesteed werk | kosten | |
| 4800 | Afschrijvingskosten | kosten | |
| 4900 | Overige kosten | kosten | |
| 4910 | Betalingsverschillen | kosten | payment_differences |
| 4920 | Koersverschillen | kosten | fx_differences |
| 4930 | Afrondingsverschillen btw-aangifte | kosten | vat_rounding |
| 8000 | Omzet | omzet | |
| 8100 | Omzet EU (btw verlegd) | omzet | |
| 8900 | Overige opbrengsten | omzet | |

Een bv krijgt in plaats van 0500 t/m 0530 (B116):

| Code | Naam | Type | Systeemrol |
|---|---|---|---|
| 0300 | Deelnemingen | activa | |
| 0310 | Verstrekte leningen | activa | |
| 0600 | Geplaatst kapitaal | eigen vermogen | |
| 0610 | Agioreserve | eigen vermogen | |
| 0620 | Herwaarderingsreserve | eigen vermogen | |
| 0630 | Wettelijke reserves | eigen vermogen | |
| 0640 | Statutaire reserves | eigen vermogen | |
| 0650 | Overige reserves | eigen vermogen | other_reserves |
| 0660 | Onverdeeld resultaat | eigen vermogen | equity |
| 0700 | Ontvangen leningen | passiva | |
| 1200 | Rekening-courant aandeelhouder | passiva | shareholder_current_account |
| 1210 | Rekening-courant groepsmaatschappijen | passiva | group_current_account |
| 1700 | Vennootschapsbelasting (te betalen of te vorderen) | passiva | corporate_tax_payable |
| 1710 | Te betalen loonheffingen | passiva | |
| 1720 | Te betalen nettolonen | passiva | |
| 1730 | Te betalen dividend | passiva | dividend_payable |
| 1740 | Te betalen dividendbelasting | passiva | dividend_tax_payable |
| 4000 | Lonen en salarissen | kosten | |
| 4010 | Sociale lasten | kosten | |
| 4530 | Rentelasten | kosten | |
| 8700 | Resultaat deelnemingen | omzet | |
| 8800 | Rentebaten | omzet | |
| 9000 | Vennootschapsbelasting | kosten | corporate_income_tax |

Het resultaat van een niet afgesloten jaar staat niet op een rekening; de balans
berekent het als "Resultaat lopend boekjaar".

## 7. Btw-codes en rubriek-mapping

"Grondslag" is de rubriek waarin de omzet of waarde komt, "btw" de rubriek van de
verschuldigde btw, "aftrek" de rubriek van de voorbelasting. Bron: B1 t/m B7.

| Code | Naam | Tarief | Mechanisme | Grondslag | Btw | Aftrek | Btw-datum |
|---|---|---|---|---|---|---|---|
| V21 | Verkoop 21% | 21% | berekend | 1a | 1a | | factuur |
| V9 | Verkoop 9% | 9% | berekend | 1b | 1b | | factuur |
| V0 | Verkoop 0% binnenland | 0% | geen | 1e | | | factuur |
| VVERL | Verkoop, btw verlegd (binnenland) | 0% | geen | 1e | | | factuur |
| VEUD | Verkoop diensten EU, btw verlegd | 0% | geen | 3b | | | levering |
| VVRIJ | Verkoop vrijgesteld | 0% | geen | | | | factuur |
| VGEEN | Verkoop zonder btw | 0% | geen | | | | factuur |
| I21 | Inkoop 21% | 21% | berekend | | | 5b | factuur |
| I9 | Inkoop 9% | 9% | berekend | | | 5b | factuur |
| IGEEN | Inkoop zonder aftrekbare btw | 0% | geen | | | | factuur |
| IVERL | Inkoop, btw verlegd (binnenland) | 21% | verlegd | 2a | 2a | 5b | factuur |
| IEUD | Inkoop diensten EU, btw verlegd | 21% | verlegd | 4b | 4b | 5b | levering |
| IEUG | Inkoop goederen EU | 21% | verlegd | 4b | 4b | 5b | factuur |
| IBEUD | Inkoop diensten buiten EU, btw verlegd | 21% | verlegd | 4a | 4a | 5b | factuur |

- VVERL en VEUD vereisen een btw-id bij de klant en zetten "btw verlegd" plus beide
  btw-id's op de factuur (B14).
- IGEEN dekt vrijgestelde inkoop, buitenlandse btw (B19), horeca (B20) en bankkosten:
  het brutobedrag gaat naar de kosten.
- Bij "verlegd" berekent de app de btw zelf over de grondslag en boekt die
  tegelijk op te betalen en te vorderen btw.
- 5a is de som van de btw uit 1a, 1b, 2a, 4a en 4b. Het totaal is 5a min 5b.
- Niet in v1: 1c, 1d, 3a, 3c, goederen naar de EU, invoer van goederen van buiten de
  EU, verkoop buiten de EU, KOR. Codes zijn data: een 9%-variant van een
  verleggingscode voeg je zelf toe.

Journaalposten per mechanisme (bedragen in centen, D is debet, C is credit):

| Stuk | Regels |
|---|---|
| Verkoop 21%, 100 excl. | D Debiteuren 12100; C Omzet 10000 (1a grondslag); C Te betalen btw 2100 (1a btw) |
| Verkoop EU-dienst, 100 | D Debiteuren 10000; C Omzet EU 10000 (3b grondslag) |
| Creditfactuur | Dezelfde regels met omgekeerd teken, in het tijdvak van de creditfactuur (O4). De debiteurenregel verwijst naar de oorspronkelijke factuur zolang die openstaat. |
| Inkoop 21%, 100 excl. | D Kosten 10000; D Te vorderen btw 2100 (5b btw); C Crediteuren 12100 |
| Inkoop verlegd, 100 | D Kosten 10000 (4b grondslag); D Te vorderen btw 2100 (5b btw); C Te betalen btw 2100 (4b btw); C Crediteuren 10000 |
| Bank: betaling van een bon | D Crediteuren; C Bank |
| Bank: direct boeken, 121 bruto met I21 | D Kosten 10000; D Te vorderen btw 2100 (5b btw); C Bank 12100 |
| Bank: prive | D Prive-opnamen; C Bank (of D Bank; C Privestortingen) |
| Bon prive betaald | D Crediteuren; C Privestortingen |
| Btw-afsluiting | D Te betalen btw; C Te vorderen btw; C of D Btw-afdracht; verschil naar 4930 |

Afronding: rekenkundig, half van nul af, per factuur per btw-code (B8). Een
creditfactuur is daardoor exact het spiegelbeeld van het origineel.

## 8. MCP

- Endpoint `/mcp`, alleen POST, JSON-antwoord, een verse server per request.
- `requireMcpAuth` controleert handtekening, issuer, audience (`{APP_URL}/mcp`) en
  verlooptijd. Geen token geeft 401 met `WWW-Authenticate` en `resource_metadata`;
  een write-tool met alleen `read` geeft 403 `insufficient_scope`.
- **Administratie uit het token.** Tussen inloggen en toestemming kies je de
  administratie (overgeslagen bij een lidmaatschap). `consentReferenceId` bewaart
  die keuze op consent en refresh token; `customAccessTokenClaims` zet haar als
  claim in het token en weigert uitgifte als het lidmaatschap weg is. Geen enkele
  tool heeft een parameter voor de administratie. Een connector is dus een
  administratie.
- Access tokens zijn JWT's en niet intrekbaar: levensduur 10 minuten, en
  `withAdministration` controleert het lidmaatschap bij elke aanroep opnieuw.
- Clients registreren via CIMD. Dynamic client registration blijft uit tenzij de
  proef met Claude in fase 2 laat zien dat het nodig is.
- Conventies: namen in snake_case, Zod-schema voor in- en uitvoer, bedragen als
  integer centen, lijsten met `limit` (maximaal 100) en `cursor`, annotaties
  `readOnlyHint`, `destructiveHint`, `idempotentHint`. Elke write-tool vereist
  `idempotency_key`.
- Bestanden: `get_document` en `request_export` geven een ondertekende download-URL
  die vijf minuten geldig is. Uploaden kan inline (base64 tot 5 MB) of via
  `request_document_upload`, dat een eenmalige upload-URL teruggeeft.

| Fase | Lezen (scope `read`) | Schrijven (scope `write`) |
|---|---|---|
| 2 | `get_administration`, `list_ledger_accounts`, `list_vat_codes` | |
| 3 | `list_contacts`, `get_contact`, `list_products`, `list_sales_invoices`, `get_sales_invoice`, `get_document` | `create_contact`, `update_contact`, `create_product`, `update_product`, `create_sales_invoice_draft`, `update_sales_invoice_draft`, `create_credit_note_draft` |
| 4 | `list_purchase_documents`, `get_purchase_document` | `request_document_upload`, `upload_purchase_document`, `update_purchase_document_draft`, `book_purchase_document`, `register_private_payment`, `reverse_purchase_document` |
| 5 | `list_bank_accounts`, `list_bank_transactions`, `get_bank_transaction` (met match-suggesties), `list_booking_rules` | `import_bank_file`, `book_bank_transaction`, `reverse_bank_booking`, `create_booking_rule`, `update_booking_rule`, `confirm_booking_proposals` |
| 6 | `get_vat_report`, `get_profit_and_loss`, `get_balance_sheet`, `list_open_items`, `get_ledger_account_statement`, `list_journal_entries`, `get_dashboard`, `get_period_status`, `get_trial_balance`, `list_manual_entries`, `get_manual_entry`, `get_vat_quarter` | `create_manual_entry_draft`, `update_manual_entry_draft`, `request_export` |
| 7 | | |
| 11 | | `create_result_appropriation_draft`, `reverse_private_payment` |
| 12 | `list_audit_log` | |

Niet via MCP: factuur definitief maken, memoriaal definitief maken, periode of jaar
afsluiten, XAF-import, alles wat verwijdert, instellingen, grootboekschema en
btw-codes wijzigen, mensen en rollen beheren.

## 9. Fases

Elke fase eindigt met groene `pnpm typecheck`, `pnpm lint` en `pnpm test` (en
`pnpm test:e2e` waar genoemd), een isolatietest per nieuwe service en per nieuwe
MCP-tool, en de catalogustest uit 4.3.

### Fase 2: fundament

Op te leveren:
- Project: Next.js, TypeScript strict, lint met de importgrens voor `src/core`,
  Vitest, Playwright, `docker compose` met Postgres 18, `.env.example`.
- Database: de vier rollen, de schema's `public` en `auth`, migraties onder de
  owner-rol, `withAdministration`, de tabellen uit 5.1 en 5.2, de constraints uit 5.3.
- `src/core`: geld (parsen, formatteren als `EUR 1.234,56`, verdelen), btw-berekening
  per factuur per code, btw uit een brutobedrag, verlegging, journaalpost bouwen en
  valideren, de posten per mechanisme uit paragraaf 7, optellen per rubriek.
- Seed: grootboekschema en btw-codes; de vaste testadministratie met minstens een
  boeking per btw-code en een creditfactuur, met de verwachte uitkomsten in
  `tests/fixtures/verwacht` (met de hand uitgerekend, niet door de code).
- Auth: inloggen met passkey, geen aanmelding, `scripts/create-user` dat een
  eenmalige registratielink voor de eerste passkey maakt, administratie kiezen.
- Services met tests: administratie lezen en wijzigen, grootboekrekeningen en
  btw-codes beheren, journaalpost boeken en tegenboeken.
- MCP: endpoint, OAuth via Better Auth, de drie read-tools, audit log en
  idempotentie-wrapper.
- App-schil: zijbalk, licht en donker, lege pagina's.

Tests die bewijzen dat het af is:
- Tabelgedreven in `src/core`: elke btw-code geeft de regels en rubrieken uit
  paragraaf 7; afronding op de grens (0,5 cent, negatieve bedragen, meerdere
  tarieven op een factuur); elke gebouwde post is in balans.
- Database, als app-rol met ruwe SQL: een ongebalanceerde post faalt bij commit; een
  post met een regel faalt; UPDATE en DELETE op het journaal falen; een regel
  toevoegen aan een bestaande post faalt; een post in een volledig slot faalt; een
  post met btw-regel in een btw-slot faalt en een post zonder btw-regel slaagt; een
  verwijzing naar een rij van een andere administratie faalt.
- Isolatie: met twee administraties ziet en wijzigt A niets van B, via elke service
  en elke MCP-tool; een query zonder context geeft nul rijen.
- MCP met de echte client tegen de route-handler: `tools/list`, een read-tool,
  401 zonder token, 401 met een verlopen of verkeerd ondertekend token, 403 bij een
  ontbrekende scope, en een token van administratie A leest nooit B.
- De app-rol heeft geen BYPASSRLS en is geen eigenaar (startcontrole plus test).
- De boekhoud-reviewer heeft geen open bevindingen.

In deze fase uitzoeken en vastleggen: werkt de Drizzle-adapter van Better Auth met
tabellen in een eigen schema; hoe de protected-resource-metadata onder
`/.well-known` in Next.js wordt geserveerd; of Claude via CIMD verbindt en welke
redirect-URI's nodig zijn; TypeScript 7 of 5.

Uitkomst (11-11-2026):
- **Drizzle-adapter en schema `auth`:** werkt. `npx auth generate` (pakket `auth`
  1.7.21) levert 13 tabellen; ze staan met `pgSchema('auth')` in
  `src/db/schema/auth.ts`. Het model `jwks` heet bij `usePlural` `jwkss`; de tabel heet
  `jwks`, de export blijft `jwkss`. De catalogustest bewaakt de lijst.
- **Metadata:** Better Auth beantwoordt de discovery-paden zelf; Next.js stuurt
  `/.well-known/oauth-protected-resource/[[...path]]` en
  `/.well-known/oauth-authorization-server/[[...path]]` door naar `auth.handler`. De
  401 van `/mcp` wijst naar `{APP_URL}/.well-known/oauth-protected-resource/mcp`; de
  issuer is `{APP_URL}/api/auth`.
- **CIMD met Claude:** niet lokaal te proberen (Claude moet de server via https
  bereiken). Open voor fase 7; DCR blijft uit.
- **TypeScript:** 7.0.2 (`tsc`, ook in `next build`). TS 7 heeft geen klassieke JS-API
  meer. Next.js 16.4 gebruikt standaard de CLI (`experimental.useTypeScriptCli`) en werkt
  ermee. typescript-eslint 8.72 heeft de API nodig (`typescript <6.1`): `.pnpmfile.cjs`
  maakt van de `typescript`-peer van typescript-eslint, `@typescript-eslint/*` en
  `ts-api-utils` een dependency op `npm:@typescript/typescript6@6.0.2`, het officiele
  compat-pakket met de TS 6-API. Overrides in package.json werken hier niet, omdat pnpm ze
  niet op peer-dependencies toepast. Zodra typescript-eslint TS 7 ondersteunt, vervalt de
  hook. vitest, tsx en drizzle-kit gebruiken esbuild en hebben geen `typescript` nodig.
- **Registratielink:** de passkey-plugin kent `registration.requireSession: false` met
  `resolveUser`; het eenmalige token uit `scripts/create-user` gaat mee als WebAuthn
  `context`, staat gehasht in `auth.verifications` en wordt na registratie verbruikt.
- **OAuth-flow:** een client moet in `auth.oauth_client_resources` aan de resource
  `{APP_URL}/mcp` gekoppeld zijn (CIMD doet dat bij registratie); het token-endpoint
  weigert aanroepen met sessiecookie zonder Origin (CSRF), een echte MCP-client heeft
  geen cookies. Het legacy-transport (2025-revisies) antwoordt met SSE, ook bij
  `responseMode: 'json'`; die optie geldt alleen voor de 2026-revisie.

Notitie bij afronding (11-11-2026), afwijkingen van dit plan:
- Lokaal Node 25 en pnpm 10.30 (`packageManager` in package.json); de compose-app draait
  op `node:24`. pnpm 12 is niet gebruikt.
- `journal_entries` heeft nog geen bron-foreign-keys en geen check per `source_type`, en
  `journal_lines` nog geen `contact_id`, `sales_invoice_id` en `purchase_document_id`:
  die tabellen bestaan pas vanaf fase 3 en 4. De kolommen en de check komen in de fase
  die de brontabel toevoegt. Fase 2 boekt met `source_type = 'manual'`.
- De btw-afsluitpost (paragraaf 7, laatste rij) zit niet in de kern van fase 2; die hoort
  bij de afronding van B9 in fase 6.
- Strenger dan gepland: de database controleert dat rubriek en component bij de
  btw-code horen en dat een btw-code-mapping past bij richting en mechanisme; een
  volledig slot sluit ook de btw-datum van posten met btw-regels; boeken en afsluiten
  sluiten elkaar uit met een advisory lock per administratie
  (`app.lock_periods_for_closing()` voor de afsluitservice in fase 6).
- `parseEuro` weigert de dubbelzinnige notatie "1.234". CAMT, ING-CSV en de
  extractie-API krijgen in fase 4 en 5 een eigen strikte parser.
- Opgegeven btw op een inkoopstuk mag per code hooguit 1 cent per regel afwijken van de
  berekende btw (leverancier rondt per regel af); meer is een invoerfout.
- Creditnota's worden aan de postbouwers met positieve regels aangeleverd; de bouwer
  draait de tekens om.
- Bewust open uit de review (geen fout, wel aandacht later): regelomschrijvingen gaan bij
  het samenvoegen van regels verloren (fase 3, factuurregels); de policy op
  `administrations` toont in context A alle kolommen van andere administraties van
  dezelfde gebruiker (services filteren op id); het toestemmingsscherm leest de actieve
  administratie bij het renderen en `consentReferenceId` bij akkoord; de balanstrigger
  draait per regel (kwadratisch, maximaal 500 regels per post).
- e2e (`pnpm test:e2e`) draait tegen de dev-database en maakt daar wegwerpgebruikers
  `e2e-…@example.test` aan. Passkey en de echte OAuth-flow zijn met de virtuele
  authenticator getest; CIMD met Claude zelf nog niet (fase 7).
- Boekhoud-reviewer: eerste ronde 9 "moet"- en 15 "kan"-bevindingen; alle "moet"-punten
  en K1, K3, K7, K10-K13, K15 en K16 opgelost en getest, de rest staat hierboven.
  Hercontrole: M1-M9 dicht, fixtures nagerekend; nieuwe punten N1 (deadlock boeken en
  afsluiten: gedeelde periodelock nu voor het nummerslot) en N2-N8 opgelost en getest
  (onder meer `invalid_grant` in plaats van 500 bij refresh zonder lidmaatschap, de
  OAuth-flow met twee administraties, en B8a in docs/beslissingen.md). Geen open
  bevindingen. De afsluitservice van fase 6 begint met `app.lock_periods_for_closing()`.

### Fase 3: verkoop

Op te leveren:
- Opslagadapter (lokale map en S3), `documents`.
- Schermen voor instellingen (bedrijfsgegevens, logo, nummerformaat, eerstvolgend
  nummer) en het grootboekschema.
- Contacten en producten.
- Verkoopfacturen: concept bewerken, definitief maken (nummer, snapshot, journaalpost
  in een transactie), pdf, creditfactuur, factuur met btw verlegd aan een EU-klant.
- MCP-tools van fase 3.

Tests:
- Nummering: twee facturen tegelijk definitief maken geeft opeenvolgende nummers;
  een mislukte poging laat geen gat; een concept heeft geen nummer; het jaar in het
  nummer volgt de factuurdatum.
- Onveranderlijkheid in de database: UPDATE en DELETE op een definitieve factuur en
  haar regels falen als app-rol.
- De journaalpost van elke factuur is gelijk aan de verwachting uit paragraaf 7; een
  creditfactuur is het spiegelbeeld en verlaagt de openstaande post van het origineel.
- Pdf: de tekst uit de gerenderde pdf bevat elk verplicht gegeven uit B11 en B12, en
  bij verlegging de tekst en beide btw-id's (B14); een creditfactuur noemt het
  oorspronkelijke nummer (B15).
- Definitief maken weigert een factuur met een verleggingscode zonder btw-id van de
  klant, en een factuurdatum in een gesloten periode.
- Playwright: van concept naar definitieve factuur met kloppende journaalpost en pdf.

Notitie bij afronding (11-11-2026), afwijkingen van dit plan:
- **Snapshot:** naast `seller_snapshot` en `buyer_snapshot` heeft `sales_invoices` een kolom
  `vat_snapshot` (btw per code met naam, tarief, mechanisme en factuurtekst, plus de verwijzing
  naar de gecrediteerde factuur). De factuurtekst van een btw-code mag wijzigen, de pdf van een
  definitieve factuur niet.
- **Bedragen:** regels en totalen van een creditfactuur staan positief in de database; `kind`
  geeft het teken. De pdf en de UI tonen ze negatief.
- **Database:** een trigger maakt een definitieve factuur en haar regels onveranderlijk; bij het
  definitief maken controleert hij regels, subtotaal en actuele tarieven. Een deferred trigger
  eist precies een journaalpost per definitieve factuur, met debiteurenregels gelijk aan het
  getekende totaal. Journaalregels verwijzen alleen naar definitieve facturen. `journal_entries`
  heeft nu `sales_invoice_id` met een check per `source_type`; `journal_lines` heeft `contact_id`
  en `sales_invoice_id`. De check op `line_total_cents` rekent in de database met dezelfde afronding.
- **Creditfactuur:** de debiteurenregel verwijst naar de oorspronkelijke factuur zolang die
  openstaat. Staat er minder open dan gecrediteerd wordt, dan splitst de regel: de rest wordt een
  eigen (negatieve) open post van de creditfactuur. Meer crediteren dan het origineel wordt geweigerd,
  in totaal en per btw-code (B77).
  Het generieke tegenboeken weigert verkoopposten ("corrigeer met een creditfactuur").
- **Definitief maken** controleert ook dat EU-diensten (3b) naar een klant in een ander EU-land
  gaan, en weigert een factuur waarop EU-diensten en andere codes een verschillende btw-datum
  zouden krijgen. Vervaldatum: betaaltermijn van het contact, anders die van de administratie.
- **Nummering:** reeks per kalenderjaar als het formaat `{jjjj}` of `{jj}` bevat, anders een reeks.
  Het eerstvolgende nummer is in te stellen zolang in die reeks nog geen factuur definitief is
  gemaakt (doornummeren vanuit Moneybird); daarna ligt het vast.
- **Logo:** `administrations.logo_document_id` heeft geen foreign key, omdat de catalogustest
  terecht eist dat elke foreign key naar een tenant-tabel `administration_id` bevat en
  `administrations` die kolom niet heeft. De service controleert de verwijzing; RLS doet de rest.
- **Documenten:** opslag is content-addressed (`adm/{id}/{soort}/{sha256}.{ext}`), dus een
  teruggedraaide transactie laat hoogstens een ongebruikt bestand achter. De pdf van een definitieve
  factuur wordt bij de eerste opvraag gerenderd en als document bewaard, niet in de transactie van
  het definitief maken. `get_document` geeft een HMAC-ondertekende URL naar `/api/documenten/[id]`,
  vijf minuten geldig; de route controleert het lidmaatschap opnieuw.
- **S3:** de adapter (`@aws-sdk/client-s3`) is geschreven maar niet tegen een echte bucket getest;
  tests gebruiken de lokale map. Testen hoort bij fase 7 (backup naar object storage).
- **MCP:** write-tools zonder scope `write` geven een HTTP 403 `insufficient_scope` (de body wordt
  vooraf gelezen) en weigeren ook in de tool zelf. Playwright staat in `serverExternalPackages`.
- **Niet gebouwd:** `contact_ibans` (pas nodig in fase 5 bij het koppelen van transacties).
  Contacten en producten verwijderen kan niet, alleen archiveren.
- **Bestaande tests:** `tests/integration/catalog.test.ts` (exacte rechten per tabel) en
  `tests/mcp/mcp.test.ts` (exacte toollijst) waren momentopnamen van fase 2 en faalden door elke
  nieuwe tabel of tool. Met akkoord van de gebruiker eenmalig omgezet: de verwachting staat nu als
  specificatie in `src/db/app-privileges.ts` en `src/mcp/tool-manifest.ts`. De tests vergelijken de
  database en `tools/list` exact met die bestanden, eisen dat elke tabel in `public` een regel heeft,
  houden journaal, audit log, periodesloten en documenten append-only, en controleren het
  toolmanifest tegen de tabel in paragraaf 8 (juiste fase en kolom, en elke tool van een afgeronde
  fase bestaat). Volgende fases passen alleen die twee bestanden aan, niet de tests. Verder is geen
  bestaande test gewijzigd of verwijderd.
- Tests: `src/core/sales-invoice.test.ts` (totalen, afronding, nummering, controles, posten per
  code, creditfactuur), `tests/integration/sales.test.ts` (nummering gelijktijdig en zonder gaten,
  onveranderlijkheid als app-rol, journaalposten, creditfacturen, weigeringen, pdf-tekst voor B11,
  B12, B14, B15), `tests/integration/sales-isolation.test.ts` en `tests/mcp/sales-tools.test.ts`
  (isolatie per service en per tool), `tests/e2e/verkoop.spec.ts` (concept tot definitief met
  journaalpost, pdf en creditfactuur). De UI is gebouwd door de ui-builder.

### Fase 4: inkoop

Op te leveren:
- Upload van pdf en foto (ook via de camera van de telefoon), heic naar jpeg met
  behoud van het origineel, ontdubbeling op sha256.
- Extractie via de Claude API met het Zod-schema: leverancier (naam, btw-id, KVK,
  land, IBAN), soort stuk, nummer, datum, valuta, totaal, btw per tarief,
  btw-behandeling (berekend, verlegd, intracommunautair, geen, buitenlandse btw),
  omschrijving. Bedragen komen als decimale tekst en worden in `src/core` naar
  centen omgezet.
- Voorstel bevestigen: leverancier koppelen of aanmaken, categorie en btw-code
  kiezen, boeken. De categorie en btw-code worden per leverancier onthouden.
- Vreemde valuta: valuta en bedrag op het stuk, het bedrag in euro bij het boeken
  (O3 eerst opzoeken); het verschil bij betaling gaat naar Koersverschillen.
- Bon prive betaald; tegenboeken met een nieuw concept.
- MCP-tools van fase 4.
- `scripts/eval-extractie`: draait de extractie lokaal op `fixtures/bonnen` en
  vergelijkt met de bekende bedragen. Schrijft niets in de repository.

Tests:
- Het Zod-schema weigert ontbrekende en extra velden; een afgekeurd antwoord wordt
  een mislukte extractie, geen half voorstel.
- Uploaden en extraheren maken geen journaalpost; pas boeken doet dat.
- Journaalposten voor: 21%, twee tarieven op een bon, verlegd EU-dienst, EU-goederen,
  buiten EU, geen btw, een factuur met verrekende vooruitbetaling, vreemde valuta.
- De tweede bon van dezelfde leverancier krijgt de onthouden categorie als voorstel.
- Dezelfde upload twee keer geeft een document; dezelfde idempotency key geeft
  hetzelfde antwoord.
- Een bon boven EUR 100 zonder klantgegevens geeft een waarschuwing (B18).
- Playwright met een gemockte extractie: van upload tot geboekte journaalpost.
- Niets uit `fixtures/` staat in de repository (test op `git ls-files`).

Notitie bij afronding (11-11-2026), afwijkingen van dit plan:
- **Extractie:** `src/lib/extraction.ts` roept de Claude API aan (`client.beta.messages.create`, model uit
  `ANTHROPIC_MODEL`, standaard `claude-sonnet-5-5`) met structured outputs volgens `extractionAnswerSchema` in
  `src/core/purchase.ts`, effort `high` en de server-side fallback bij een weigering. Het antwoord wordt in `src/core`
  opnieuw strikt gevalideerd (ontbrekende en extra velden geweigerd) en daarna naar centen omgezet; een afgekeurd
  antwoord of een API-fout wordt een mislukte extractie zonder voorstel. Velden boven het plan: `amount_due`
  (verrekende vooruitbetaling), `supply_type` (goederen of diensten, voor IEUG/IEUD), `customer_details_on_document`
  (B18). Foto's gaan rechtop en hooguit 2000 px naar de API. `EXTRACTION_MOCK=1` geeft een vast antwoord (e2e).
- **Upload:** het bestandstype volgt uit de eerste bytes, niet uit naam of header. HEIC blijft bewaard; de JPEG is een
  afgeleid document (`derived_from_document_id`) dat wordt uitgelezen en getoond.
- **Database:** nieuwe tabellen `extractions`, `purchase_documents`, `purchase_document_lines` (migratie 0003) met RLS.
  Extra kolommen boven 5.4: `description` en `customer_details_on_document` op het stuk; regels hebben `amount_cents`
  nullable (concept in vreemde valuta zonder koers). Triggers: vanaf `booked` alleen de overgang naar `reversed`;
  regels van een geboekt stuk liggen vast; een afgeronde extractie verandert niet; een deferred trigger eist precies
  één boeking waarvan de crediteurenregels gelijk zijn aan min het totaal, en bij `reversed` de tegenboeking.
  `journal_entries` en `journal_lines` hebben `purchase_document_id`; de check per `source_type` dekt nu ook
  `purchase_document` en `private_payment`.
- **Onthouden per leverancier:** bij boeken krijgt het contact de rekening en btw-code van de grootste kostenregel.
  Een voorstel neemt de rekening over; een onthouden verleggingscode beslist tussen IEUG en IEUD. Niet-aftrekbare
  horeca hangt aan de kostenrekening, niet aan de leverancier (B26): een leverancier die één keer zonder btw is geboekt,
  verliest later geen aftrek. Kies je een bekende leverancier op een concept, dan worden de regels opnieuw voorgesteld.
- **Leverancier koppelen** op btw-id, KVK-nummer of genormaliseerde naam (zonder rechtsvorm). Niet op IBAN:
  `contact_ibans` komt in fase 5.
- **Vreemde valuta (B24, O3 opgelost):** koers per stuk als eenheden vreemde valuta per euro maal 10^6; elke regel wordt
  omgerekend. `total_foreign_cents` is de som van de regels exclusief btw. Het koersverschil bij betaling
  (rekening 4920) hoort bij het koppelen van banktransacties in fase 5. Open: O10.
- **Verrekende vooruitbetaling (B25):** een regel zonder btw op 1190; crediteuren krijgen het te betalen bedrag.
- **Tegenboeken** maakt een tegenpost, zet het stuk op `reversed` en maakt een nieuw concept met `replaces_id`; een
  (deels) betaald stuk wordt geweigerd. Het generieke tegenboeken weigert inkoopposten en neemt bij een privébetaling
  de verwijzing naar het stuk mee, zodat de open post terugkomt.
- **MCP:** `reverse_purchase_document` toegevoegd aan de tabel in paragraaf 8 (CLAUDE.md: elke use-case via MCP).
  `request_document_upload` geeft een HMAC-ondertekende URL naar `POST /api/uploads` (15 minuten); de nonce is de
  idempotency key, dus de URL accepteert één bestand. Concept verwijderen kan alleen in de UI.
- **e2e:** Playwright start een eigen dev-server op poort 3200 (sinds fase 7; 3100 is de lokale productie-app) met `NEXT_DIST_DIR=.next-e2e` en `EXTRACTION_MOCK=1`,
  zodat e2e naast een gewone `pnpm dev` draait en nooit de API aanroept. Daarvoor is `distDir` in next.config.ts
  instelbaar.
- **Voorlopig OpenAI (op verzoek, 11-11-2026):** er was geen Anthropic-key. `src/lib/extraction.ts` heeft daarom ook
  een OpenAI-extractor (Responses API, structured outputs met hetzelfde schema en dezelfde instructies, model uit
  `OPENAI_MODEL`, standaard `gpt-6.1-terra`). Claude blijft de standaard; OpenAI wordt gebruikt met
  `EXTRACTION_PROVIDER=openai` of als alleen `OPENAI_API_KEY` is gezet. De echte bonnen gaan dan naar OpenAI.
  `pnpm eval:extractie` met OpenAI: vijf van vijf stukken voldoen aan het schema en kloppen met de bekende bedragen,
  btw-codes en waarschuwingen. Vergeleken (12-11-2026): `gpt-6-astra`, `gpt-6.1-sol`, `gpt-6.1-terra` (twee runs) en
  `gpt-5-mini` 5/5; `gpt-5.4-mini`, `gpt-5.4-nano` en `gpt-5-nano` 4/5 (missen de verrekende vooruitbetaling of het
  te betalen bedrag). Terra is de goedkoopste die alles goed had: ongeveer een halve cent per stuk, 4 tot 7 seconden. Het Claude-pad is nog niet tegen de echte API gedraaid; dat volgt zodra er een key is.
- **Eval:** `pnpm eval:extractie` leest `fixtures/bonnen` uit en vergelijkt met `fixtures/bonnen/verwacht.json` (ook
  genegeerd door git); de uitvoer toont alleen bedragen en codes. Een integratietest bewaakt dat `git ls-files
  fixtures` alleen `fixtures/LEESMIJ.md` bevat.
- **Niet gebouwd:** invoer van goederen van buiten de EU (waarschuwing in het voorstel), een inkoopcreditnota als eigen
  soort (een creditnota krijgt negatieve regels).
- Tests: `src/core/purchase.test.ts` en `src/core/file-type.test.ts`, `tests/integration/purchases.test.ts`,
  `tests/integration/purchases-isolation.test.ts`, `tests/integration/fixtures-not-committed.test.ts`,
  `tests/mcp/purchase-tools.test.ts`, `tests/e2e/inkoop.spec.ts`. De UI is gebouwd door de ui-builder.

### Fase 5: bank

Op te leveren:
- `scripts/anonymize-fixtures`: maakt uit `fixtures/` de bestanden in
  `tests/fixtures` (namen, IBAN's, kenmerken en omschrijvingen vervangen, bedragen en
  datums behouden), plus de verwachte parse-uitkomst per bestand.
- Parsers in `src/core`: CAMT.053 en ING-CSV (Engelse en Nederlandse kolomkoppen).
- Bankrekeningen, import met ontdubbeling en saldocontrole.
- Match-suggesties (pure functie): bedrag, factuurnummer in de omschrijving, IBAN van
  een bekend contact, naam, datum.
- Boeken: koppelen aan een of meer facturen of bonnen, direct op een rekening met
  btw-code, prive, tussen eigen rekeningen, btw-betaling; betalingsverschil;
  tegenboeken.
- Boekingsregels en de bulkbevestiging.
- De verwerk-flow met toetsenbordbediening.
- MCP-tools van fase 5.

Tests:
- Elk bestand in `tests/fixtures` geeft exact de verwachte transacties; het aantal
  en de som kloppen met de kop van het bestand; een kapot bestand geeft een fout en
  importeert niets.
- Hetzelfde bestand twee keer: nul nieuwe transacties. CSV na CAMT van dezelfde
  periode: nul nieuwe. Een overlappend bestand: alleen de nieuwe.
- Saldocontrole: een bestand met een ontbrekende transactie geeft een waarschuwing.
- Match-suggesties en boekingsregels tabelgedreven, inclusief volgorde en geen match.
- Journaalposten voor elk boekingstype; een deelbetaling laat het restant open; na
  een volledige betaling is de factuur betaald; tegenboeken zet de transactie terug
  op onverwerkt en de factuur weer open.
- Een bankboeking met btw zonder document geeft een waarschuwing.
- Playwright: van import tot geboekte journaalpost met alleen het toetsenbord.
- De boekhoud-reviewer heeft geen open bevindingen.

Notitie bij afronding (12-11-2026), afwijkingen van dit plan:
- **Testbestanden:** `pnpm anonymize:fixtures` (`scripts/anonymize-fixtures.ts`) schrijft `tests/fixtures/bank/ing-camt053.xml`,
  `ing.csv` en per bestand `*.verwacht.json`. De verwachte uitkomst komt uit het verzonnen model van het script, niet uit de
  parsers. Dezelfde transactie krijgt in beide bestanden dezelfde verzonnen waarden. Bedragen, datums, saldi en bankcodes zijn
  behouden; tijdstippen en BIC's van tegenpartijen zijn vervangen. Het script weigert te schrijven als een originele waarde
  of een onbekend XML-element in de uitvoer staat, en print alleen aantallen.
- **Parsers:** CAMT.053 versie 001.02 t/m 001.13 en ING-CSV (Engelse en Nederlandse koppen, `;` of `,`, met of zonder
  saldokolom). `src/core/xml.ts` is een eigen strikte XML-lezer zonder DTD of externe entiteiten, zodat er geen afhankelijkheid
  bijkomt en XXE niet kan. Een kapot bestand (ongeldige XML, aantal of som die niet klopt met `TxsSummry`, andere valuta, een
  ongeldig bedrag of datum, een rij met te weinig velden, twee rekeningen) geeft een fout en importeert niets, ook geen
  rekening of document. Een ontbrekende transactie zonder kopregel geeft een waarschuwing. Alleen boekingen met status BOOK.
  Transacties van 0 worden overgeslagen. Meerdere afschriften in één CAMT-bestand worden samengevoegd als ze op elkaar aansluiten.
- **Ontdubbeling:** `dedupe_key` is de sha256 van rekening, boekdatum, bedrag met teken en tegenrekening (alleen een IBAN). Een
  overgeslagen transactie met een andere tegenrekening die geen IBAN is, geeft een waarschuwing. Getest: hetzelfde
  bestand twee keer, CSV na CAMT en omgekeerd, een overlappend bestand.
- **Saldocontroles:** drie waarschuwingen in het importresultaat:
  - het bestand zelf (begin plus transacties is eind; lopend saldo in de CSV);
  - aansluiting op de vroegste eerdere import;
  - de opgeslagen som in de periode van het bestand tegen eind- min beginsaldo. Deze gaat uit van hele dagen per bestand,
    zoals ING exporteert.
- **Database (migratie 0004):** naast 5.5 heeft `bank_imports` de kolommen `skipped_count`, `warnings`, `created_by_user_id`
  en `created_via`. Een importregel wordt na zijn transacties geschreven (uitgestelde foreign key) en is append-only.
  `bank_accounts` heeft `archived_at`. `journal_entries` heeft `bank_transaction_id` met de check per `source_type`.
  Uitgestelde triggers eisen:
  - hooguit één levende boeking per transactie, en `journal_entry_id` wijst daarnaar;
  - elke boeking zet precies het transactiebedrag op de grootboekrekening van de bank;
  - een tegenboeking hoort bij dezelfde transactie.

  Verder:
  - Geïmporteerde velden veranderen niet.
  - De grootboekrekening van een bankrekening wordt alleen via haar transacties geboekt (en door beginbalans, XAF-import en
    jaarafsluiting).
  - Een nieuwe bankrekening krijgt 1000 Bank als die vrij en ongebruikt is, anders 1010, 1020, ...
- **Importstartdatum:** standaard de `bookkeeping_start_date` van de administratie. Beginsaldo en periode worden opgeschoven
  over wat is overgeslagen.
- **Boeken:**
  - **match:** een of meer facturen of bonnen, ook creditnota's ertussen; de volgorde bepaalt de verdeling bij een
    deelbetaling.
  - **direct:** rekening met of zonder btw-code. Niet op debiteuren, crediteuren, de btw-rekeningen of een bankrekening.
  - **privé**, **tussen eigen rekeningen** (Kruisposten) en **btw-betaling** (Btw-afdracht).
  - **Verschil afboeken:** naar 4910 Betalingsverschillen zonder btw-effect (B27, open vraag O11). Naar 4920 Koersverschillen
    alleen bij een inkoopstuk in vreemde valuta (B24).
  - **Waarschuwingen:** bij btw zonder document, omzet zonder factuur en een afgeboekte onderbetaling.
  - **Vergrendeling:** de gekoppelde stukken worden vergrendeld, zodat twee betalingen niet samen meer afboeken dan er
    openstaat (getest).
  - **IBAN onthouden:** het IBAN wordt in `contact_ibans` bij het contact onthouden.
- **Tegenboeken** gebeurt altijd op de datum van de oorspronkelijke boeking (B28). Het generieke tegenboeken weigert bankposten.
- **MCP:**
  - `confirm_booking_proposals` is toegevoegd aan de tabel in paragraaf 8, omdat CLAUDE.md elke use-case via MCP eist. Het
    antwoord bevat per boeking de waarschuwingen.
  - `import_bank_file` maakt via MCP geen nieuwe bankrekening aan, want dat is een instelling; het weigert een onbekend IBAN.
    In de app gebeurt het automatisch.
  - Alleen in de app: bankrekening wijzigen of archiveren en een regel verwijderen.
- **UI** (gebouwd door de ui-builder):
  - `/bank`: rekeningen, import (ook slepen, meerdere bestanden), "Bevestig alle voorstellen" met de waarschuwingen, en
    instellingen en archiveren per rekening.
  - `/bank/verwerken`: de verwerk-flow met toetsenbord:
    - `↑`/`↓` of `j`/`k` wisselt transactie, `1`-`5` kiest een suggestie, `Enter` boekt (suggestie of regelvoorstel);
    - `p` privé, `t` tussen eigen rekeningen, `b` btw-betaling;
    - `d` direct, met rekening en btw-code door typen en `Enter`;
    - bij een verschil `r`/`v`/`f`;
    - verwerkt-tab met journaalpost en tegenboeken.
  - `/bank/regels`: boekingsregels.
- **Uit de review, ook gebouwd:**
  - Afboeken van een verschil vereist het verschil als bedrag (`differenceCents`, MCP `difference_cents`), als controle
    tegen een vergissing.
  - CAMT neemt de andere partij als tegenpartij als de verwachte kant de eigen rekening is of ontbreekt (storno).
  - Het IBAN van de laatst bevestigde koppeling wint in `contact_ibans`, zodat een verkeerde koppeling zich herstelt.
  - Bij direct boeken en in regels hoort een verkoopcode bij een omzetrekening en een inkoopcode bij een kosten- of
    activarekening.
  - Een herhaalde bulkbevestiging met dezelfde sleutel na een afgebroken run meldt ook wat de eerste run boekte.
  - De controle op opgeslagen transacties loopt bij een CSV alleen over de hele dagen tussen de eerste en de laatste dag,
    zodat een bestand dat midden op een dag begint geen vals alarm geeft.
  - Gearchiveerde rekeningen staan op `/bank` met een knop "Terugzetten".
- **Naar fase 6** (opgenomen in de opleverlijst hieronder): een pad voor correcties in een gesloten periode, en onverwerkte
  transacties van een gearchiveerde rekening bij het afsluiten van een kwartaal.
- **Tests:**
  - core: `src/core/bank-statement.test.ts` (elk testbestand exact, varianten, kapotte bestanden, saldo, ontdubbeling),
    `bank-matching.test.ts`, `booking-rules.test.ts`, `bank-booking.test.ts` (journaalpost per type, verdeling, waarschuwingen);
  - integratie en MCP: `tests/integration/bank.test.ts`, `tests/integration/bank-isolation.test.ts`,
    `tests/mcp/bank-tools.test.ts`;
  - e2e: `tests/e2e/bank.spec.ts`, met van import tot geboekte journaalpost alleen met het toetsenbord.

  Boekhoud-reviewer: eerste ronde 5 "moet" en 14 "kan", tweede ronde 2 "moet" en 6 "kan", derde ronde 2 "kan". Alle punten
  zijn opgelost of als fase-6-werk in de opleverlijst gezet. Geen bestaande test is gewijzigd of verwijderd.

### Fase 6: rapporten, afsluiten, import en export

Op te leveren:
- Rapporten in `src/core`: btw-overzicht per rubriek met drill-down naar de regels,
  winst-en-verliesrekening, balans, openstaande posten, grootboekkaart, en een lijst
  per klant voor de ICP-opgave.
- Dashboard.
- Kwartaal afsluiten: btw-overzicht vastleggen, afsluitpost, btw-slot. Voorwaarden:
  geen onverwerkte transacties (ook niet van een gearchiveerde bankrekening) en geen conceptbonnen in het kwartaal.
- Jaar afsluiten: afsluitpost en volledig slot. Voorwaarde: vier btw-sloten.
- Memoriaal: concept en definitief maken. Ook voor correcties van een bankboeking in een gesloten periode (B28): andere
  rekening of btw-code, en een betaling verplaatsen naar een andere factuur of bon (memoriaalregel met verwijzing naar het
  stuk op debiteuren of crediteuren).
- XAF-import (3.2 en 4.0): rekeningen en btw-codes koppelen aan het eigen schema,
  contacten overnemen, beginbalans en boekingen als journaalposten, openstaande
  debiteuren en crediteuren als geimporteerde stukken zodat latere betalingen
  koppelbaar zijn. Geimporteerde historie is alleen-lezen.
- Export: elke tabel als CSV, alle documenten als zip, jaaroverzicht als pdf.
- MCP-tools van fase 6.

Tests:
- Op de vaste testadministratie zijn btw-overzicht, winst-en-verlies en balans exact
  gelijk aan `tests/fixtures/verwacht`.
- Eigenschappen: de balans is in evenwicht op elke datum; de som van alle
  grootboekkaarten is 0; de drill-down per rubriek telt op tot het rubriekbedrag;
  de afgeronde aangifte volgt B9.
- XAF: na import van de geanonimiseerde auditfile zijn kolommenbalans, balans,
  resultatenrekening en btw-overzicht gelijk aan de Moneybird-rapporten; twee keer
  importeren van hetzelfde jaar wordt geweigerd.
- Afsluiten: na een kwartaal staan te betalen en te vorderen btw op 0 en staat het
  te betalen bedrag op Btw-afdracht; een nieuwe factuur in dat kwartaal faalt op de
  database-constraint (test met ruwe SQL als app-rol); na het jaar faalt elke post
  in dat jaar; afsluiten is niet beschikbaar via MCP.
- Export: de CSV's van administratie A bevatten geen rij van B; de zip bevat elk
  document van A en geen van B.
- Een bankboeking in een afgesloten kwartaal wordt met een memoriaalboeking in een open periode gecorrigeerd, ook naar een
  andere factuur; een onverwerkte transactie van een gearchiveerde rekening blokkeert het afsluiten.
- De boekhoud-reviewer heeft geen open bevindingen.

Notitie bij afronding (12-11-2026), afwijkingen van dit plan:
- **Database (migraties 0005 t/m 0009):** tabellen `vat_returns`, `fiscal_year_closings`, `manual_entries`,
  `ledger_imports` met RLS; bronverwijzingen op `journal_entries`. Afwijkend van 5.2: `manual_entry_id` en
  `fiscal_year_closing_id` zijn een implicatie in plaats van een gelijkwaardigheid, omdat memoriaal van voor fase 6 en
  de bankhistorie van fase 5 zonder bronrij bestaan. Extra kolommen: `created_xact` op de afsluit- en importtabellen,
  `ledger_import_id` op `sales_invoices` en `purchase_documents`. `vat_returns` is niet append-only: de aangiftedatum
  mag één keer worden gezet (B38–B42); `fiscal_year_closings` en `ledger_imports` zijn append-only.
- **Sloten:** het btw-slot dekt ook elke regel op Te betalen en Te vorderen btw, niet alleen regels met een rubriek
  (B38). Een "btw-overboeking" (alleen 1400/1500/1550 zonder code) is de enige memoriaal zonder rubriek op een
  btw-rekening; zo worden de uit Moneybird meegenomen btw-saldi (O12, opgelost) naar Btw-afdracht gebracht.
  Afsluitposten worden in de app niet tegengeboekt; heropenen gaat met het script van fase 7 (B65-B68).
- **Afsluiten (B32, B39, B40):** kwartalen op volgorde en pas na afloop; blokkades zijn onverwerkte transacties (ook
  van gearchiveerde rekeningen) en conceptbonnen in het kwartaal of zonder datum; conceptfacturen en conceptmemoriaal
  worden alleen gemeld. Een jaar vereist alle btw-sloten, het vorige jaar volledig gesloten, en dezelfde blokkades over
  het hele jaar. Een bankimport slaat transacties in een volledig gesloten of geïmporteerde periode over met een
  waarschuwing. Afronding van de aangifte: B9 met negatieve bedragen uitgewerkt in B30 (bij verlegging kan dat EUR 1
  teruggave geven).
- **Memoriaal (B31, B41):** regels mogen een btw-code hebben, in afwijking van 5.4, voor correcties van een bankboeking
  in een gesloten periode (B28); regels op debiteuren of crediteuren verwijzen naar het stuk. Tegenboeken van een
  memoriaal kan in een open periode.
- **Rapporten:** "Resultaat lopend boekjaar" wordt berekend; resultaat van eerdere, niet afgesloten jaren staat apart.
  Extra: kolommenbalans en zoeken in het journaal. De ICP-lijst (B29) zit in `get_vat_report`. Te betalen en te
  vorderen btw zijn na afsluiting 0 op btw-datum, niet altijd op boekdatum (B42).
- **Export:** "elke tabel als CSV" is één zip met een CSV per tabel plus `tabellen.csv` met toelichting; CSV-injectie
  wordt voorkomen zonder getallen te veranderen; NULL en lege tekst zijn te onderscheiden. Exports zijn documenten van
  soort `export` en staan in het audit log.
- **MCP:** boven de tabel in paragraaf 8 toegevoegd: `get_trial_balance`, `list_manual_entries`, `get_manual_entry`,
  `get_vat_quarter` en `update_manual_entry_draft` (CLAUDE.md: elke use-case via MCP). `request_export` staat bij
  schrijven, omdat het een document en een auditregel aanmaakt. Niet via MCP: afsluiten, memoriaal definitief maken of
  tegenboeken, XAF-import (getest).
- **XAF-import (B33–B37, B50–B59):** alleen-lezen via een databaseregel in plaats van een periodeslot; één import per
  administratie; openstaande posten afgeleid per relatie (een auditfile koppelt betalingen niet); bankrekeningen uit
  de IBAN's van de auditfile. Na import van de geanonimiseerde auditfile (3.2 en 4.0) zijn kolommenbalans,
  winst-en-verlies en btw-overzicht gelijk aan de Moneybird-rapporten en de balans per rekening; de totalen van de
  balans wijken in presentatie af omdat Moneybird negatieve groepen aan de andere kant zet (B57). Bekende beperking:
  een betaling van een abonnement met hetzelfde bedrag kan een latere factuur dekken in plaats van de beginbalans (B50).
  De testbestanden bevatten geen echte namen, nummers, bedragen of datums (B59, B69).
- **Werkwijze:** gebouwd door parallelle agents (rapporten, afsluiten en memoriaal, XAF-import) en de ui-builder.
  `TEST_DATABASE` is instelbaar, zodat suites naast elkaar draaien. Bestaande tests: één fase-5-test viel door de
  strengere bron-check en is opgelost door de check te versoepelen, niet de test; aangepast zijn alleen de
  fase-6-tests zelf (onder meer `request_export` naar schrijven).
- **Tests:** core `reports`, `vat-closing`, `manual-entry`, `xaf`, `xaf-review`, `reports-opening`; integratie
  `reports`, `reports-isolation`, `closing`, `closing-fixes`, `closing-isolation`, `csv`, `vat-drilldown`,
  `ledger-import`, `ledger-import-isolation`; MCP `report-tools`, `manual-entry-tools`, `phase6-fix-tools`,
  `ledger-import-not-in-mcp`, `phase6-rereview`; e2e `rapporten`, `afsluiten`, `xaf-import`.
- **Boekhoud-reviewer:** ronde 1 (rapporten, afsluiten, memoriaal) 3 "moet" en 17 "kan"; XAF 5 "moet" en 12 "kan"; herreview
  1 "moet" en 2 "kan" plus 6 "kan" bij XAF; slotronde 2 "kan" en 1 "kan" bij XAF. Alles opgelost met een test of vastgelegd
  als beslissing (B29–B42, B50–B64). Geen open bevindingen.

### Fase 7: deploy

Op te leveren:
- Dockerfile (`output: 'standalone'`, Chromium voor pdf, migraties bij het starten
  onder de owner-rol), health-endpoint.
- `scripts/backup`: database-dump onder de backup-rol plus documenten naar
  S3-compatibele opslag. `scripts/restore`.
- Noodscript voor het heropenen van een periode, met audit-regel. Harde eis sinds fase 6 (B40): een bankbestand met
  nog niet ingelezen transacties in een afgesloten periode wordt geweigerd, en alleen heropenen lost dat op.
- `docs/deploy.md`: stappen en environment-variabelen voor Coolify, de vier
  databaserollen, de eerste gebruiker en administratie, de MCP-server als connector
  in Claude.

Tests:
- `docker build` slaagt en de container beantwoordt het health-endpoint.
- Een backup terugzetten in een lege database geeft een identiek btw-overzicht en
  een identieke balans, en dezelfde documenten (op sha256).
- De app start niet met een rol die BYPASSRLS heeft.

Uitvoering (18-11-2026), afwijkingen van het plan:
- **Lokaal in plaats van Coolify:** op verzoek van de eigenaar draait de app lokaal in Docker. Het compose-project
  `frugalbird-prod` ([docker-compose.prod.yml](docker-compose.prod.yml)) heeft `db`, `app` en `backup`, luistert alleen op
  `127.0.0.1:3100` en staat los van de ontwikkelomgeving. `scripts/init-prod-env.sh` schrijft `.env.prod` met willekeurige
  wachtwoorden; `pnpm prod` is de compose-afkorting. [docs/deploy.md](docs/deploy.md) beschrijft dit in plaats van Coolify.
  SPEC.md noemt nog Coolify en is niet gewijzigd.
- **Image:** standalone-server, Chromium headless shell, Postgres 18-client en de scripts gebundeld met esbuild (`pnpm
  build:ops`, `/app/ops`). Next's file tracing nam playwright-core maar deels mee; de Dockerfile kopieert de volledige
  pakketten. De Next-build typecheckt niet in Docker (`SKIP_BUILD_TYPECHECK`), want `tests/` zit niet in de build-context;
  `pnpm typecheck` dekt dat. De root-layout is `force-dynamic`: zonder database bij de build mag niets worden voorgerenderd.
- **Start:** bij een superuser-URL eerst rollen en database (`bootstrapDatabase`), dan de migraties onder de owner-rol; de
  server krijgt de superuser-, owner- en backup-URL niet in zijn omgeving. De seed draait niet in productie.
- **Backups naar een lokale map, niet naar S3:** een map per backup met dump, documenten en manifest (sha256), uit één
  snapshot (`pg_export_snapshot`). De backupservice draait elke `BACKUP_EVERY_HOURS` en houdt `BACKUP_KEEP` backups.
  De S3-adapter is daardoor nog steeds niet tegen een echte bucket getest. Migratie 0011 geeft de backup-rol leesrecht op
  het schema `drizzle`, anders weigert `pg_dump` en mist een teruggezette database zijn migratiegeschiedenis.
- **Restore:** alleen in een lege database, als owner met `--no-owner` (alle tabellen en eigen functies zijn van de owner,
  dus dat verliest niets); de rechten van de andere rollen komen uit de dump. `--database` en `--storage-dir` controleren
  een backup zonder de echte database te raken.
- **Tests:** `tests/integration/backup-restore.test.ts` (identiek btw-overzicht, balans en documenten na terugzetten, weigert
  een niet-lege database en een gewijzigde dump, opruimen, de backup-rol mag de app niet starten). `pg_dump` 18 komt uit
  `postgres:18` via Docker als de lokale versie ouder is (`PG_TOOLS_DOCKER`). `docker build` en het health-endpoint zijn met
  de hand gecontroleerd, net als create-user, backup en restore in de container en een pdf via Chromium; dat zit niet in
  `pnpm test`.
- **MCP in de container (gevonden op 22-12-2026):** elke MCP-aanroep met token gaf een 500, omdat de app haar JWKS via `APP_URL`
  (poort 3100) ophaalde en in de container op 3000 luistert. `INTERNAL_APP_URL` in het image lost dat op;
  `tests/mcp/port-mapping.test.ts` bewaakt het.
- **Verouderd factuurconcept (gevonden op 22-12-2026):** het factuurscherm slaat alle velden op en wiste zo een wijziging die intussen
  via MCP of een ander tabblad was gedaan. Een concept heeft nu een `version` (uit `updated_at`); het scherm stuurt die mee bij
  opslaan en definitief maken, en een oudere versie wordt geweigerd. Via MCP is `expected_version` optioneel. Inkoopconcepten en
  memoriaalconcepten hebben deze controle nog niet.
- **Heropenen (23-12-2026, B65-B68):** `scripts/reopen.ts` en `src/services/reopen.ts`, uitgewerkt in
  [docs/voorstel-heropenen.md](docs/voorstel-heropenen.md). Migratie 0012: opheffen van een slot en heropenen van een afsluiting
  alleen door de eigenaarsrol, met de exacte tegenboeking van de afsluitpost; uniciteit en sloten tellen alleen wat nog
  geldt. De geschiedenis staat op het periodescherm en in `get_period_status`. Getest in `tests/integration/reopening.test.ts`,
  `backup-restore` (terugzetten met een heropende periode), `report-tools` (MCP) en e2e `afsluiten`. Niet opgelost: een
  vergeten bon met btw in een ingediend kwartaal op de eigen boekdatum, en het verwerken van een suppletie.

### Open source (23-12-2026)

Geen fase uit het oorspronkelijke plan. De repository is klaargemaakt om openbaar te worden:
- Licentie AGPL-3.0 (`LICENSE`), README en bijdrageregels in het Engels, app en boekhouddocumentatie blijven Nederlands.
- Testbestanden en tests bevatten geen echte bedragen, datums of saldi meer (B69). De test van de balans vergelijkt per
  rekening en niet meer met Moneybirds eigen totalen, die er door B57 toch al van afweken.
- CI op GitHub Actions: typecheck, lint, core- en integratietests en e2e.
- De ontwikkeldatabase en -app luisteren alleen nog op `127.0.0.1`. `shadcn` is een devDependency: alleen de css is nodig bij de build.
- De bouwprompts per fase staan ter documentatie in [docs/historie/bouwprompts.md](docs/historie/bouwprompts.md).
- Nieuwe vormgeving "Reiger": lettertype Archivo, lijnen in plaats van kaders, een okeren markering voor wat gekozen is of nog
  werk vraagt, eigen iconen (`src/components/icons.tsx`) en een reiger als beeldmerk. Wijkt af van de eerdere schermen:
  - De bovenbalk is vervallen. Thema, administratie wisselen en uitloggen staan onderaan het menu, dat ingeklapt kan worden.
    Op de telefoon opent het over het hele scherm.
  - De rapporten staan in het menu onder Rapporten. Bank en Inkoop tonen daar hoeveel er te verwerken is (`getWorkCounts`,
    dezelfde aantallen als `get_dashboard` via MCP, dus geen nieuwe tool).
  - Bank verwerken is een tabel met de details onder de gekozen regel. Op de telefoon staat elke transactie op een eigen scherm.
    De toetsen zijn gelijk gebleven, maar boeken alleen nog een transactie die in beeld is.
  - Tabellen tonen bedragen zonder "EUR" als de kop of omschrijving dat al zegt; schermlezers krijgen het wel.
- Zelf hosten zonder broncode: [deploy/docker-compose.yml](deploy/docker-compose.yml) met een image van `ghcr.io`, dat
  `.github/workflows/release.yml` bij een tag `v*` bouwt. [install.sh](install.sh) installeert dat met één commando. `daelder init` maakt de `.env`. De eigen installatie
  (`docker-compose.prod.yml`, `pnpm prod`) is niet veranderd. De backupservice stopt nu met een melding als de backupmap
  niet schrijfbaar is, in plaats van zonder backups door te draaien.
- Onboarding na de eerste keer inloggen (`/start`, migratie 0013): rechtsvorm, bedrijfsgegevens en startdatum. Alleen de
  eenmanszaak is te kiezen (B70). Bestaande administraties slaan het over, een `viewer` ziet het niet. Het is een instelling
  en dus geen MCP-tool; `get_administration` geeft de rechtsvorm wel terug.
  De startdatum is daarna bij Instellingen te wijzigen.
  `create-user` vraagt geen bedrijfsnaam meer: een nieuwe gebruiker krijgt een administratie zonder naam en vult die hier in.
- Dubbele inkoopfacturen (24-12-2026, B71), naar aanleiding van een reactie op de openbare versie: dezelfde factuur als pdf en
  als foto werd twee keer geboekt, omdat alleen het bestand zelf werd vergeleken. `src/core/purchase-duplicates.ts` vergelijkt nu
  per leverancier; bij een al geboekt factuurnummer vraagt het scherm om bevestiging en weigert `book_purchase_document` zonder
  `confirm_duplicate`. Ook eerder geboekte dubbele stukken tonen de waarschuwing. Geen migratie en geen nieuwe tool.
  Een bankbetaling die al rechtstreeks als kosten is geboekt, geeft op het stuk dezelfde vraag (`payment_booked_directly`). Valt die betaling in een afgesloten
  periode, dan zegt de melding hoe het stuk toch wordt geboekt en het dubbele deel er met een memoriaalboeking uit gaat.
- Naam gewijzigd van Frugalbird naar Daelder (24-12-2026, B72): app, commando, image, installatiescript en documentatie. Wat in
  bestaande databases, volumes en backups zit, houdt de oude naam. Het image verschijnt onder beide namen en het commando
  `frugalbird` blijft werken, zodat een installatie van v0.1.0 gewoon bijwerkt.

### Fase 8 t/m 15: internet, rechtsvormen en boekhouder

Opgesteld op 24-12-2026. Aanleiding: de app is openbaar en mensen hosten hem zelf, dus ook op internet. Er is vraag naar
andere rechtsvormen, en veel ondernemers laten hun boekhouding door een boekhouder doen. Fiscale regels met bron staan in
[beslissingen.md](docs/beslissingen.md) (B80 t/m B92), wat nog open is in O13 t/m O20.

- **Fase 8, veilig op internet en veilig bijwerken:** eerst. De updatetest daaruit is bij elke volgende fase nodig.
- **Fase 9, profiel per rechtsvorm:** na fase 8. Voorbereiding; er verandert niets zichtbaars.
- **Fase 10, administratie zonder btw:** na fase 9. Nodig voor een holding die alleen aandelen houdt en voor veel stichtingen.
- **Fase 11, bv en holding:** na fase 10.
- **Fase 12, toegang voor de boekhouder:** na fase 8. Heeft de rechtsvormen niet nodig en mag dus eerder.
- **Fase 13, auditfile-export:** na fase 8, verder los.
- **Fase 14, vof en maatschap:** na fase 9.
- **Fase 15, stichting en vereniging:** na fase 10.

**Werkwijze.** Een sessie per fase, een voor een: bijna elke fase heeft een migratie en raakt dezelfde tests. Commit na elke fase.
De goals draai je in auto mode. Fase 9, 10, 11 en 14 vragen het sterkste model; schermen gaan naar ui-builder. Elke fase begint
met het lezen van haar open vragen: is er een nodig om verder te kunnen, dan stopt de sessie en stelt ze die, in plaats van te gokken.

**Geldt voor elke fase**
- De eerste stap is SPEC.md bijwerken met alleen de wijziging die bij die fase staat. Akkoord op dit plan is akkoord op die wijziging.
- Bestaande tests blijven gelijk. De uitzonderingen staan per fase genoemd; een andere test wijzigen vraagt eerst akkoord.
- Een rechtsvorm gaat pas open in de onboarding en in `administrations_legal_form_check` als alles van zijn fase af is.
- Bestaande installaties blijven werken; zie hieronder.
- README.md, SECURITY.md en docs/deploy.md beloven niets wat nog niet werkt.

**Bestaande installaties (B93).** Er draaien al installaties op v0.1.0 en v0.2.0, ook met de oude naam. Voor elke fase geldt:
- Bijwerken blijft `docker compose pull && docker compose up -d`. Wie zijn `.env` en Compose-bestand niet aanraakt, houdt een
  werkende app. Een nieuwe instelling is optioneel en heeft een veilige standaardwaarde; iets nieuws in het Compose-bestand ook.
- Iets wat nu werkt wordt niet ineens geweigerd. Een bestaande installatie met een onhandige instelling krijgt een waarschuwing;
  alleen een nieuwe installatie wordt geweigerd.
- De updatetest (fase 8) slaagt vanaf elke uitgebrachte versie, ook als iemand versies overslaat: balans, winst-en-verlies,
  btw-overzicht, afgesloten perioden, documenten, passkeys en MCP-koppelingen zijn na de update gelijk.
- Een migratie verwijdert geen gegevens en wijzigt geen bestaande boekingen, facturen of sloten.
- Bestaande MCP-tools houden hun naam en betekenis. Een nieuw veld is optioneel voor administraties die er al waren.
- `install.sh` en `deploy/docker-compose.yml` worden van `main` gehaald, terwijl het image van de laatste release komt. Ze moeten
  op `main` dus altijd werken met het laatst uitgebrachte image.
- De release notes noemen wat een gebruiker merkt, zoals een keer opnieuw inloggen.

### Fase 8: veilig op internet

Wat er al is: inloggen alleen met passkeys, geen openbare aanmelding, een container zonder root, de pdf-maker zonder netwerk, en de
standaardlimiet van Better Auth op de inlogroutes. Wat ontbreekt staat hieronder.

SPEC.md: onder Kwaliteitseisen komt "De app is geschikt om achter HTTPS op internet te draaien".

Op te leveren:
- **Veilig bijwerken, als eerste.** Nu start de backupservice pas nadat de app gezond is, dus na de migraties. Voortaan maakt de
  app zelf een backup voordat hij een migratie uitvoert, en alleen dan. Lukt dat niet, dan gaat de update door en toont de app een
  waarschuwing (B93). Die backup telt mee bij het opruimen, maar de laatste van voor een migratie blijft altijd staan. In
  docs/deploy.md staat hoe je teruggaat: de vorige versie vastzetten en die backup terugzetten.
- **Updatetest in CI:** een verzonnen database per uitgebrachte versie in tests/fixtures, met boekingen, een afgesloten jaar en
  kwartaal, een passkey en een MCP-koppeling. Elke release voegt de zijne toe.
- **Beveiligingsheaders** op elk antwoord: Content-Security-Policy, HSTS als `APP_URL` https is (alleen voor dat adres, zonder
  subdomeinen), geen insluiting in een frame, `nosniff`, en geen Referer (registratielinks hebben een token in de URL). Het
  beleid mag opslag in S3 en de terugkeer naar een MCP-client na toestemming niet blokkeren.
- **Limieten.** Het echte IP-adres achter een proxy: alleen de ingestelde proxy wordt vertrouwd (`TRUSTED_PROXIES`), een zelf
  meegestuurde `X-Forwarded-For` telt niet. Eigen limieten op registratielinks, `/mcp`, uploaden en bon-extractie (die kost geld).
  In het geheugen: er draait een container. Zonder `TRUSTED_PROXIES`, zoals bij iedereen die nu al een proxy heeft, lijkt al het
  verkeer van een adres te komen. De limieten zijn dan ruim genoeg voor normaal gebruik en de app wijst op de instelling.
- **Uploads** worden geweigerd voordat ze helemaal zijn ingelezen, ook zonder `content-length` en ook bij server actions zonder sessie.
- **Scherm "Mijn toegang":** eigen passkeys bekijken, een tweede toevoegen en verwijderen (nooit de laatste), en andere sessies
  en gekoppelde MCP-clients intrekken. Persoonlijk en dus niet via MCP. Alle passkeys kwijt blijft `create-user` op de server.
- **Sessies:** een vastgelegde maximale duur (bestaande gebruikers loggen hooguit een keer opnieuw in, MCP-koppelingen
  blijven), en opnieuw je passkey gebruiken voor passkeys beheren en (fase 12) mensen uitnodigen.
- **HTTPS bij installatie:** een optionele Caddy in `deploy/docker-compose.yml` met automatisch certificaat, en een keuze in
  `install.sh`. Zonder domein blijft alles op `127.0.0.1`. Een `http`-adres dat niet lokaal is wordt bij een nieuwe
  installatie geweigerd (dat doet `init` al); een bestaande installatie start gewoon en krijgt een waarschuwing.
- **Afhankelijkheden:** een controle op bekende lekken in CI en automatische updatevoorstellen.
- **Documentatie:** wat je zelf moet doen (updates, firewall, versleutelde schijf, een backup buiten de server), en in
  SECURITY.md precies wat is nagekeken en door wie. "Audited" staat er alleen na een externe audit.

Tests: bijwerken vanaf v0.1.0 en v0.2.0 met het oude Compose-bestand en de oude `.env`, ook achter een proxy zonder
`TRUSTED_PROXIES` en met een backupmap die niet schrijfbaar is; een migratie die halverwege faalt laat de database ongewijzigd;
headers op pagina, API en MCP; een vervalst IP omzeilt de limiet niet; een te grote upload zonder lengte stopt; intrekken
van een sessie of client werkt direct; e2e via Caddy met HTTPS: registreren, inloggen, uploaden en een MCP-koppeling.

Notitie bij afronding (25-12-2026), afwijkingen van dit plan:
- **Geen migratie en geen nieuwe tabel.** Een installatie van v0.1.0 krijgt nog wel de migraties van v0.2.0, met de backup vooraf.
- **De updatetest** staat op twee plekken. `tests/integration/releases.test.ts` (in `pnpm test`) werkt een verzonnen installatie per
  versie bij en vergelijkt de cijfers. `tests/docker/` (`pnpm test:docker`, een eigen job in CI) doet hetzelfde met de echte images,
  het oude Compose-bestand en de oude `.env`, ook achter een bestaande proxy. `pnpm release-fixture` maakt de fixture van een release.
- **HTTPS** is getest via Caddy met een eigen certificaat. Een echt domein met een certificaat van Let's Encrypt is niet getest.
- **Meer dan gepland, door de review:** het toestemmingsscherm toont het adres van de app, koppelen vraagt een verse inlog (B101),
  limieten op onbekende MCP-clients (B102), grenzen aan importbestanden (B104) en aan databaseverbindingen (B105).
- **Niet gedaan:** een passkey zonder controle van de gebruiker blijft toegestaan (B103).

Beveiligingsreview (25-12-2026) door twee subagents die de code niet hadden geschreven: een voor inloggen, tokens, proxy en
installatie, een voor uploads, parsers, pdf en tenant-isolatie. Ze lazen de code en vielen een draaiende installatie aan; elke
oplossing is door dezelfde reviewer nagerekend. `boekhoud-reviewer` keek de wijzigingen in de importparsers na en vond geen
boekhoudfout. Geen externe audit.

| Bevinding (middel) | Oplossing |
|---|---|
| Het toestemmingsscherm toonde alleen de naam die de app zelf koos | Adres van de app, bestemming en duur van de toegang staan erop |
| Onbekenden konden het opzoeken van MCP-clients opmaken en de database vullen | Limieten per adres en samen; ongebruikte clients verdwijnen na een uur |
| Een oude of gestolen sessie gaf blijvende toegang via MCP, later ook nog via een POST | Verse inlog verplicht; alleen GET |
| ING-bestand, auditfile, dubbele transacties, koppelen aan facturen en btw-regels zoeken konden de server minuten ophouden | Snellere algoritmes en grenzen (B104); uitkomst vergeleken met de oude code |
| De bronvelden van een CSV en het voorbeeld van een auditfile konden de database of het geheugen vullen | Grenzen aan kolommen, tekst en aantal meldingen |
| Zwaar werk begon voordat de rol was gecontroleerd | Eerst de rol, dan het werk |
| Een gebruiker kon alle databaseverbindingen bezetten | Hooguit 4 van de 10 per gebruiker en per administratie (B105) |
| Veel bankbestanden tegelijk van een gebruiker konden het geheugen vullen en de server stoppen | Beurten per gebruiker, voordat een bestand wordt gelezen (B105) |

Hoog: geen. Na de laatste hercontrole staat ook niets van middel niveau meer open. Nog te doen buiten deze fase:
`tests/integration/sales-isolation.test.ts` vergelijkt rijen zonder vaste volgorde en kan daardoor een enkele keer falen; bestaande
tests zijn in deze fase niet aangepast. De open punten van laag niveau staan in [SECURITY.md](SECURITY.md).

```text
/goal Fase 8 uit PLAN.md is af: alle onderdelen onder "Fase 8: veilig op internet" zijn gebouwd en getest, een vervalste X-Forwarded-For omzeilt de limieten aantoonbaar niet, inloggen, uploaden en een MCP-koppeling werken via Caddy met HTTPS, een installatie van v0.1.0 en van v0.2.0 werkt na de update met haar oude Compose-bestand en .env ongewijzigd, ook achter een bestaande proxy, met een backup van vlak voor de migratie, en een onafhankelijke beveiligingsreview (een verse subagent die de code niet heeft geschreven, op inloggen, uitgifte van tokens, uploads, parsers, tenant-isolatie en de proxy-instelling) heeft geen open bevindingen van hoog of middel niveau. Bewijs: pnpm typecheck, pnpm lint, pnpm test en pnpm test:e2e tonen exit 0 in dit gesprek en fase 8 is afgevinkt in PLAN.md met de bevindingen van de review. Geen bestaande tests aangepast of verwijderd. Zet niets online en push niets. Of stop na 50 beurten en vat samen wat nog open staat.
```

### Fase 9: profiel per rechtsvorm

SPEC.md: de titel en "standaard schema voor een eenmanszaak" worden "per rechtsvorm"; er gaat nog geen nieuwe rechtsvorm open.

Op te leveren:
- **`src/core/legal-form-profiles.ts`:** per rechtsvorm het grootboekschema (een gedeeld deel plus het eigen vermogen), waar een
  privéboeking heen gaat, waar het resultaat bij de jaarafsluiting heen gaat, en de woorden op het scherm. Geen losse
  vergelijkingen op rechtsvorm buiten dit bestand.
- **Afsluiten per rekening.** Nu gaat elke vermogensrekening behalve 0500 bij de jaarafsluiting naar nul, in `isYearClosingAccount`
  en nog eens in de databasecontrole (0012). Bij een bv zou dat het aandelenkapitaal wissen. Er komt een kolom
  `ledger_accounts.closes_at_year_end`; code en database lezen allebei die. De migratie vult hem zo dat de eenmanszaak precies
  hetzelfde blijft doen. Hij ligt vast zodra er op de rekening is geboekt. De systeemrol `equity` betekent voortaan: de rekening
  waar het resultaat heen gaat.
- **Schema na de keuze.** `createAdministration` laadt het schema nu voordat de rechtsvorm bekend is. `create-user` laat het
  vermogensdeel voortaan weg en de onboarding voegt het toe, in dezelfde transactie. Tot de onboarding klaar is weigert
  de app boekingen, ook via MCP.
- **Administraties die er al zijn** houden hun hele schema, ook eigen rekeningen; de migratie verwijdert geen rekening. Is de
  onboarding nog niet gedaan (`onboarded_at` leeg) maar is er al iets geboekt, dan blijft het een eenmanszaak en blijft boeken
  gewoon werken. Is er nog niets geboekt, dan voegt de onboarding alleen toe wat de gekozen rechtsvorm nog mist en archiveert ze
  het ongebruikte vermogensdeel.
- **De rechtsvorm ligt vast** na de onboarding. Van eenmanszaak naar bv is een nieuwe administratie.
- XAF-import, de prompt voor bon-extractie, MCP-beschrijvingen, balans en jaaroverzicht halen hun rekeningen en woorden uit het profiel.

Tests: de vaste testadministratie en de jaarafsluiting geven voor en na de migratie dezelfde bedragen, ook met zelf toegevoegde
vermogensrekeningen en met boekingen van voor de onboarding; een vermogensrekening die
blijft staan houdt haar saldo na het afsluiten, en de database weigert een afsluitpost die haar leegt; boeken voor de onboarding faalt.

Uitgevoerd (25-12-2026), met deze afwijkingen en keuzes (B106-B108, migratie 0015):
- **Boeken voor de onboarding** hangt aan de rekening met de rol `equity`: zonder die rekening weigert de database elke journaalpost
  en zegt de app dat de inrichting nog moet. Een administratie van een oudere versie heeft die rekening al. Daar blijft boeken dus
  ook werken als er nog niets is geboekt en de onboarding niet is gedaan. Het plan noemde alleen het geval met boekingen, maar
  een update mag niets weigeren wat eerst werkte (B93).
- **De rechtsvorm** ligt ook vast zodra er is geboekt, niet pas na de onboarding. De database weigert een wijziging.
- **Jaaroverzicht:** er stonden geen woorden van een rechtsvorm in; de rekeningen komen uit het journaal. Er is niets aan veranderd.
- **Rekeningtype "Eigen vermogen"** bij Instellingen en in de import blijft een vast woord, naast Activa, Schulden, Omzet en Kosten.
- **`closes_at_year_end` staat niet in de app of in `list_ledger_accounts`:** er valt voor de eenmanszaak niets te kiezen.
- **Verwijderde standaardrekening:** is er niets geboekt, dan zet de onboarding een standaardrekening die de eigenaar had verwijderd
  terug ("alleen toevoegen wat mist"). Is er wel geboekt, dan verandert de onboarding geen enkele rekening.
- **De afsluitcontrole** (0012) kijkt nu naar `closes_at_year_end` en de rol `equity` in plaats van naar het type. Een nieuwe check
  houdt die rol en de twee privérollen op vermogensrekeningen, zodat een afsluitpost nog steeds geen activa of schulden raakt (B62).
- **`scripts/seed.ts`** laadt het vermogensdeel alleen bij administraties die zijn ingericht of het al hebben.
- **MCP:** elk verzoek leest eerst de rechtsvorm voor de woorden in de toolbeschrijvingen, in een korte transactie extra. Die telt
  mee in de grenzen van B105; is het te druk, dan gelden de standaardwoorden.
- **Voor fase 11:** `suggestAccountMapping`, `validateBookingRule` en `buildYearClosing` vallen zonder profiel terug op de
  eenmanszaak, omdat bestaande tests ze zo aanroepen. Alle aanroepen in de app geven het profiel mee; houd dat zo. De uitleg in
  de onboarding ("werkt nu voor de eenmanszaak") verandert als er een rechtsvorm opengaat.
- **Vergelijking per release** (`tests/integration/legal-form-migration.test.ts`): een installatie van 0.1.0, 0.2.0 en 0.3.0, met
  een eigen vermogensrekening en boekingen zonder afgeronde onboarding, geeft voor en na 0015 dezelfde cijfers. 2025 heropenen en
  opnieuw afsluiten geeft dezelfde afsluitpost als die release maakte.

```text
/goal Fase 9 uit PLAN.md is af: grootboekschema, privéboeking en jaarafsluiting komen uit een profiel per rechtsvorm in src/core, code en database bepalen per rekening (closes_at_year_end) of die bij de jaarafsluiting naar nul gaat, het vermogensdeel van het schema wordt pas bij de onboarding geladen, en een database van v0.1.0 en van v0.2.0 met boekingen en een afgesloten jaar geeft na de migratie exact dezelfde balans, winst-en-verliesrekening en btw-cijfers. Bv, vof en stichting blijven geweigerd. De boekhoud-reviewer heeft geen open bevindingen meer. Bewijs: pnpm typecheck, pnpm lint, pnpm test en pnpm test:e2e tonen exit 0 in dit gesprek en fase 9 is afgevinkt in PLAN.md. Geen bestaande tests aangepast of verwijderd. Of stop na 40 beurten en vat samen wat nog open staat.
```

### Fase 10: administratie zonder btw

SPEC.md: bij Instellingen wordt het btw-tijdvak "kwartaal of geen btw-aangifte". De KOR blijft buiten scope (O5).

Op te leveren:
- Een keuze in de onboarding: doet deze onderneming btw-aangifte? Opgeslagen als `vat_period` = `none` naast `quarter` (B82).
- Zonder btw: btw op een inkoop hoort bij de kosten, facturen hebben geen btw, en btw-codes, btw-overzicht en kwartalen zijn weg uit
  schermen en dashboard. De btw-tools in MCP geven een duidelijke melding.
- Het jaar sluit af zonder btw-kwartalen. De database weigert in zo'n administratie elke journaalregel met een btw-rubriek.
- Bij een inkoop uit een ander EU-land, of met verlegde btw, waarschuwt de app dat een losse aangifte nodig kan zijn, met uitleg
  over de grens van EUR 10.000 voor goederen. De app maakt die aangifte niet (B83).
- De keuze ligt vast na de eerste boeking. Later wel of niet btw-plichtig worden is een open vraag (O13).

Tests: een tweede vaste testadministratie zonder btw met met de hand uitgerekende uitkomsten; van bon tot jaarafsluiting;
bestaande administraties met btw veranderen niet.

Uitgevoerd (25-12-2026), met deze afwijkingen en keuzes (B109-B115, migratie 0016):
- **De btw-rekeningen** worden zonder btw-aangifte niet gebruikt (B115). Het plan noemde alleen de rubriek, maar btw zonder rubriek
  bleef dan op de balans staan. De database, de bank, boekingsregels, het memoriaal en de import weigeren ze. Een auditfile met btw
  op de regels kan niet worden geïmporteerd in zo'n administratie.
- **De keuze** ligt ook vast na een afgesloten btw-kwartaal zonder boekingen (B112). Tot dan kan zij ook bij Instellingen.
- **Wisselen met concepten** (B113): naar geen aangifte krijgt een conceptinkoop de btw in de bedragen. Terug naar kwartaal kan pas
  zonder conceptregels en zonder actieve producten die geen btw hebben.
- **Vaste btw-codes** van producten, contacten, boekingsregels en rekeningen worden genegeerd en niet getoond, maar niet gewist (B114).
- **Facturen** noemen geen btw. Een tekst over een vrijstelling zet de gebruiker zelf in de voettekst (B110).
- **De waarschuwing** (B109) houdt niets tegen en telt de grens niet bij. Betaalde btw van een losse aangifte boek je op de
  kostenrekening. Of een organisatie zonder btw-id ook bij diensten aangifte moet doen, is open vraag O21.
- **MCP:** geen nieuwe tool. `vat_code_id` is optioneel geworden op inkoopregels en producten; met btw-aangifte geeft weglaten een
  melding van de service in plaats van een schemafout. In `get_dashboard` is `vat` leeg zonder btw-aangifte.
- **Voor fase 11 en verder:** `getDashboard` houdt zijn oude type, omdat bestaande tests dat gebruiken; schermen en MCP gebruiken
  `getDashboardView`. Nieuwe code die een btw-code of rekening aanneemt, gebruikt `checkCodeFits` en `checkAccountFits`.
- **Vergelijking per release** (`tests/integration/without-vat-migration.test.ts`): een installatie van 0.1.0, 0.2.0 en 0.3.0 geeft
  voor en na 0016 dezelfde cijfers, en houdt btw-aangifte per kwartaal.

```text
/goal Fase 10 uit PLAN.md is af: een administratie zonder btw-aangifte werkt van onboarding tot jaarafsluiting in de UI en via MCP, btw op inkopen gaat naar de kosten, de database weigert daar journaalregels met een btw-rubriek, een inkoop uit de EU geeft de waarschuwing uit het plan, en de uitkomsten kloppen met een met de hand uitgerekende testadministratie in tests/fixtures/verwacht. Administraties met btw geven dezelfde cijfers als ervoor. De boekhoud-reviewer heeft geen open bevindingen meer. De updatetest slaagt vanaf elke uitgebrachte versie. Bewijs: pnpm typecheck, pnpm lint, pnpm test en pnpm test:e2e tonen exit 0 in dit gesprek en fase 10 is afgevinkt in PLAN.md. Geen bestaande tests aangepast of verwijderd. Of stop na 40 beurten en vat samen wat nog open staat.
```

### Fase 11: bv en holding

SPEC.md: de bv komt bij de rechtsvormen. Buiten scope komen te staan: salarisadministratie, aangiften Vpb, dividendbelasting en
loonheffingen, de jaarrekening opstellen en deponeren, consolidatie, een fiscale eenheid en een boekjaar dat geen kalenderjaar is.

Op te leveren:
- **Schema:** geplaatst kapitaal, agio, wettelijke en statutaire reserves, overige reserves en onverdeeld resultaat (B84);
  deelnemingen; leningen; rekening-courant met de aandeelhouder en met groepsmaatschappijen; te betalen Vpb, loonheffingen, nettoloon,
  dividend en dividendbelasting; lonen en sociale lasten; rente; resultaat deelnemingen; vennootschapsbelasting.
- **Privé bestaat niet.** De knop en de toets P boeken op rekening-courant aandeelhouder en heten ook zo. Een bon die de
  aandeelhouder zelf betaalde gaat dezelfde kant op.
- **Jaarafsluiting:** het resultaat na belasting gaat naar onverdeeld resultaat; kapitaal en reserves blijven staan (B85).
- **Resultaatbestemming** is een eigen stap na het besluit van de aandeelhouders: een deel naar de reserves, een deel dividend, met
  15% dividendbelasting of zonder inhouding aan een moeder-bv (B86). De app zet een memoriaalconcept klaar op de datum van het
  besluit; via UI en MCP (`create_result_appropriation_draft`). Definitief maken blijft een aparte stap.
- **Winst-en-verliesrekening:** resultaat voor belasting, vennootschapsbelasting, resultaat na belasting. De Vpb zelf vul je in; de
  app rekent hem niet uit.
- **Balans** vermeldt dat hij van voor de resultaatbestemming is, zolang die niet is geboekt.
- **Holding:** deelnemingen tegen verkrijgingsprijs, ontvangen dividend als bate. Nettovermogenswaarde kan met een
  memoriaalboeking (O14). Elke bv is een eigen administratie, toe te voegen met `create-user --administration`; de app boekt niets
  automatisch in de andere bv.
- **Signalen, geen advies:** termijnen voor vaststellen en deponeren (B87), en een melding als de schuld van de aandeelhouder in de
  buurt van de grens voor excessief lenen komt. Die grens staat als tabel per jaar, omdat hij na 2026 waarschijnlijk daalt (O15).
- **De onboarding zegt vooraf wat niet kan:** een fiscale eenheid voor de btw, een gebroken of verlengd boekjaar, maandaangifte.
- **Import** van een auditfile van een bv: kapitaal en reserves komen op de juiste rekeningen, niet op Eigen vermogen.

Te wijzigen bestaande tests: alleen de asserties die beweren dat een bv wordt geweigerd of "Komt later" is
(`tests/integration/services.test.ts`, `tests/e2e/onboarding.spec.ts`). `tests/mcp/mcp.test.ts` leest de fase uit de tabel in
paragraaf 8 als een cijfer; vanaf fase 10 moet dat `\d+` worden, verder niets.

Tests: twee vaste testadministraties, een werkmaatschappij en een holding zonder btw, over twee boekjaren, met winst, verlies,
dividend met en zonder inhouding, en een rekening-courant die van schuld naar vordering gaat.

Uitgevoerd (26-12-2026), met deze afwijkingen en keuzes (B116-B120, migratie 0017):
- **Schema** (paragraaf 6): eigen codes naast die van de eenmanszaak (B116). Rekening-courant aandeelhouder, rekening-courant
  groepsmaatschappijen en vennootschapsbelasting staan op de balans aan de kant van hun saldo (B118).
- **Resultaatbestemming** (B117): verdeelt wat op Onverdeeld resultaat staat; de rest gaat naar Overige reserves. De app weigert als
  hetzelfde resultaat daardoor twee keer verdeeld zou worden, en waarschuwt als een memoriaalconcept niet meer klopt met de rekening
  of als het jaar is heropend. Dividend boven de reserves geeft een waarschuwing, geen weigering.
- **Signalen** (B119, B120): de termijnen staan bij Periodes en op het dashboard, tot het resultaat is bestemd. De grens voor
  excessief lenen staat in een tabel tot en met 2027; voor latere jaren zwijgt de app tot de wettekst is bevestigd (O15).
- **Afronding van dividendbelasting** is nergens gevonden: open vraag O22. De app rondt af op de dichtstbijzijnde cent.
- **Import:** de RGS-codes zijn vergeleken met RGS 3.9. Vermogen zonder herkende code of naam wordt een eigen rekening.
- **MCP:** `create_result_appropriation_draft` staat ook bij een eenmanszaak in de lijst en geeft daar een melding, omdat de
  bestaande catalogustest de lijst exact met het manifest vergelijkt. Nieuwe uitvoervelden zijn optioneel en ontbreken bij een
  eenmanszaak.
- **Bestaande tests:** naast de genoemde regels is in `tests/mcp/legal-form.test.ts` een regel aangepast (de geweigerde rechtsvorm is
  nu `partnership`), met akkoord vooraf, en is 0.3.0 toegevoegd aan `tests/docker/update.spec.ts`, zoals in de opdracht stond.
- **Voor fase 14 en 15:** `planEquityAccounts` archiveert bij een andere keuze alleen vermogensrekeningen, niet de andere
  rekeningen van een bv. Dat kan nu niet voorkomen, want een schema wordt alleen voor een eenmanszaak vooraf geladen.

```text
/goal Fase 11 uit PLAN.md is af: een bv en een holding werken van onboarding tot en met jaarafsluiting en resultaatbestemming in de UI en via de MCP-tools uit het plan, aandelenkapitaal en reserves blijven na de jaarafsluiting staan, het resultaat na belasting staat op onverdeeld resultaat, privé boekt op rekening-courant aandeelhouder, en balans en winst-en-verliesrekening van twee met de hand uitgerekende testadministraties (werkmaatschappij en holding, elk twee boekjaren) kloppen exact met tests/fixtures/verwacht. De eenmanszaak geeft dezelfde cijfers als ervoor. De boekhoud-reviewer heeft geen open bevindingen meer. De updatetest slaagt vanaf elke uitgebrachte versie. Bewijs: pnpm typecheck, pnpm lint, pnpm test en pnpm test:e2e tonen exit 0 in dit gesprek en fase 11 is afgevinkt in PLAN.md. Van de bestaande tests zijn alleen de regels aangepast die het plan bij fase 11 noemt. Bij een fiscale regel zonder bron: niet gokken, vastleggen als open vraag. Of stop na 60 beurten en vat samen wat nog open staat.
```

### Fase 12: toegang voor de boekhouder

De eigenaar kiest per persoon hoeveel die mag, en kan dat altijd wijzigen of intrekken. **Volledig** is de standaard, omdat veel
ondernemers alles door hun boekhouder laten doen (B80).

| Wat | Eigenaar | Volledig | Klaarzetten | Alleen lezen |
|---|---|---|---|---|
| Alles bekijken, rapporten, exporteren | ja | ja | ja | ja |
| Contacten, producten, concepten, bonnen en bankbestanden uploaden | ja | ja | ja | nee |
| Bonnen en banktransacties boeken en tegenboeken, boekingsregels | ja | ja | nee | nee |
| Facturen en memoriaal definitief maken | ja | ja | nee | nee |
| Kwartaal en jaar afsluiten, auditfile importeren | ja | ja | nee | nee |
| Grootboekschema en btw-codes | ja | ja | nee | nee |
| Bedrijfsgegevens, IBAN, logo, factuurnummering, onboarding | ja | nee | nee | nee |
| Mensen uitnodigen, rol wijzigen, toegang intrekken | ja | nee | nee | nee |

Een ondernemer die ook dat laatste uit handen geeft, maakt de boekhouder mede-eigenaar. Heropenen blijft een script (B68).

SPEC.md: "boekhouder-login" verdwijnt uit Buiten scope; de rollen komen bij de functionaliteit. Mensen en rollen beheren komt
in de lijst "Niet via MCP".

Op te leveren:
- **Rollen:** `memberships.role` wordt `owner`, `bookkeeper`, `preparer` of `viewer`. Bestaande leden houden hun rol;
  een bestaande `viewer` mag voortaan ook exporteren.
- **Een lijst met rechten** in `src/services/permissions.ts`: elke actie die `mutate` kent, met de laagste rol die hem mag. Een
  actie zonder regel wordt geweigerd en een test vergelijkt de lijst met de code. `mutate` laat nu alleen de eigenaar door; daardoor
  kan een `viewer` nu ook niet exporteren.
- **De schermen** tonen geen knoppen die je niet mag gebruiken; de server blijft de controle doen.
- **Uitnodigen:** de eigenaar vult naam, e-mailadres en rol in en krijgt een link om zelf te versturen (de app verstuurt geen
  e-mail). Zeven dagen geldig, een keer te gebruiken, in te trekken, alleen als hash bewaard. Wie nog geen account heeft maakt een
  passkey; wie er al een heeft logt in en accepteert.
- **Database:** tabel `invitations` met `administration_id`, RLS en isolatietest. De app-rol krijgt geen vrije schrijfrechten op
  `memberships`: uitnodigen, accepteren, rol wijzigen en intrekken gaan via databasefuncties die zelf controleren of de aanvrager
  eigenaar is. De laatste eigenaar kan niet weg.
- **Intrekken werkt direct,** ook voor een open sessie en een gekoppelde MCP-client.
- **Wie deed wat:** een scherm en een MCP-leestool `list_audit_log`, en de naam bij elke boeking.
- **Meer klanten:** een boekhouder met meer administraties op dezelfde installatie wisselt daartussen. Bij klanten die elk zelf
  hosten heeft hij per adres een eigen passkey.
- **Documentatie** voor de eigenaar: hoe je iemand toegang geeft, en dat een verwerkersovereenkomst nodig kan zijn (O18).

Tests: elke actie met elke rol, via service en MCP; iemand met een lagere rol kan zichzelf niet ophogen, ook niet met directe SQL
onder de app-rol; een link werkt een keer, niet na intrekken en niet voor een andere administratie.

Uitgevoerd (26-12-2026), met deze afwijkingen en keuzes (B124-B130, migratie 0018):
- **Database** (B124): de functies die toegang wijzigen vragen het token van een geldige sessie van een eigenaar, omdat de app-rol
  `app.user_id` zelf zet. Uitnodigen, een rol wijzigen en accepteren vragen een inlog van hooguit 10 minuten geleden;
  intrekken niet, want dat moet altijd meteen kunnen.
- **Rollen:** een bankrekening toevoegen of wijzigen hoort bij Volledig (B125). Een uitnodiging geeft hooguit Volledig; mede-eigenaar
  wordt iemand door daarna de rol te wijzigen (B127).
- **Uitnodigen** (B126): een account dat al een passkey of toegang heeft, of dat op de server is gemaakt, krijgt er via een link nooit
  een passkey bij. Accepteren beëindigt de andere sessies van die persoon.
- **Intrekken** (B128) verwijdert ook de gekoppelde apps van die persoon voor die administratie.
- **`create-user`** vraagt een keuze (`--remove-passkeys` of `--keep-passkeys`) voor een account dat met een uitnodiging is gemaakt.
- **Export:** de CSV-export laat de hash van uitnodigingen en opgeslagen antwoorden met tijdelijke links weg (B129).
- **Bestaande tests:** alleen de regel over exporteren door een `viewer` in `tests/integration/connecting.test.ts` is aangepast, en
  0.4.0 is toegevoegd aan `tests/docker/update.spec.ts`, zoals in de opdracht stond.
- **Oud tabblad** (B130, niet in het plan): elke pagina en elke wijziging controleert of de administratie op het scherm nog de actieve
  is. Dat werd nodig nu iemand bij meer administraties kan. Een nieuwe server action gebruikt daarom `requireActionCtx`.
- **Beveiligingsreview:** acht rondes door een subagent die de code niet had geschreven. Wat laag is en open blijft staat in
  SECURITY.md.

```text
/goal Fase 12 uit PLAN.md is af: een eigenaar nodigt via een link iemand uit als Volledig, Klaarzetten of Alleen lezen, wijzigt die rol en trekt de toegang in, de rechten kloppen exact met de tabel bij fase 12 en zijn voor elke actie en elke rol getest via service en MCP, de app-rol kan zichzelf in de database geen toegang of hogere rol geven, intrekken werkt direct voor sessies en MCP-tokens, en een Playwright-test loopt van uitnodiging tot een door de boekhouder afgesloten kwartaal. Een onafhankelijke beveiligingsreview door een verse subagent heeft geen open bevindingen van hoog of middel niveau. De updatetest slaagt vanaf elke uitgebrachte versie. Bewijs: pnpm typecheck, pnpm lint, pnpm test en pnpm test:e2e tonen exit 0 in dit gesprek en fase 12 is afgevinkt in PLAN.md. Geen bestaande tests aangepast of verwijderd, behalve het fasecijfer in tests/mcp/mcp.test.ts als fase 11 dat nog niet deed. Of stop na 50 beurten en vat samen wat nog open staat.
```

### Fase 13: auditfile-export

SPEC.md: bij Export komt "auditfile (XAF 4.0) per boekjaar".

Op te leveren:
- XAF 4.0 per boekjaar, als pure functie in `src/core`, in `request_export` (UI en MCP) naast csv, zip en pdf. Alleen 4.0: vanaf
  01-01-2027 accepteert de Belastingdienst geen oudere versie (B88).
- Beginbalans, alle journaalposten, relaties, btw-codes en grootboekrekeningen, met controletotalen. Geen RGS-codes, want de app
  gebruikt ze niet zelf.
- Een jaar dat nog niet is afgesloten mag ook; het scherm meldt dat het dan nog kan veranderen.

Tests: geldig volgens de officiële XSD; onze eigen import leest het bestand terug met dezelfde kolommenbalans; namen met `&`, `<`
en accenten; een jaar met een heropening en tegenboekingen. Laat daarna een boekhouder een testbestand inlezen (O17).

Uitgevoerd (26-12-2026), met deze afwijkingen en keuzes (B131-B137, open vragen O23-O25, geen migratie):
- **Controle op de XSD:** de officiële XSD (4.0.3) staat ongewijzigd in `tests/fixtures/xaf/xsd` en de tests controleren elk bestand
  ermee via `xmllint-wasm` (alleen voor de tests), zonder internet en dus ook op GitHub. Dezelfde helper controleert de tien regels
  uit de functionele specificatie, zoals totalen en unieke nummers.
- **Beginbalans** (B132, B133): gelijk aan de kolommenbalans, dus ook met het resultaat van een eerder jaar dat nog niet is
  afgesloten. Een jaar zonder boekingen of een jaar dat nog niet is begonnen wordt geweigerd.
- **Meldingen:** de export geeft `notices` terug, op het scherm en via MCP: het jaar is nog niet afgesloten, het btw-id ontbreekt, of
  btw heeft geen plek bij een regel (O24).
- **Import** (B137, niet in het plan): een auditfile uit Daelder herkent de import. Rekeningen en btw-codes worden op hun eigen code
  voorgesteld en een betaling hoort bij de factuur die in het bestand staat. Voor bestanden van andere pakketten verandert er niets.
- **MCP:** de uitleg over de auditfile staat bij de parameter `kind`, niet in de omschrijving van de tool. Een bestaande test keurt
  het woord daar af, omdat de import niet via MCP mag.
- **Scherm:** de jaarkeuze heet "Periode", omdat een bestaande e2e-test het veld "Jaar" op een deel van de tekst zoekt.
- **Nog te doen:** een boekhouder een testbestand laten inlezen (O17).

```text
/goal Fase 13 uit PLAN.md is af: request_export levert in de UI en via MCP een auditfile XAF 4.0 per boekjaar, het bestand is geldig volgens de officiële XSD van odb.belastingdienst.nl, onze eigen import leest het terug in een lege administratie met exact dezelfde kolommenbalans, en er staat niets in van een andere administratie. De boekhoud-reviewer heeft geen open bevindingen meer. De updatetest slaagt vanaf elke uitgebrachte versie. Bewijs: pnpm typecheck, pnpm lint, pnpm test en pnpm test:e2e tonen exit 0 in dit gesprek en fase 13 is afgevinkt in PLAN.md. Geen bestaande tests aangepast of verwijderd. Of stop na 30 beurten en vat samen wat nog open staat.
```

### Fase 14: vof en maatschap

SPEC.md: vof en maatschap komen bij de rechtsvormen. Buiten scope: een cv, in- en uittreden tijdens het jaar en de aangifte per vennoot.

Op te leveren:
- **Vennoten:** tabel `partners` met naam en winstpercentage, en per vennoot eigen rekeningen voor kapitaal, stortingen, opnamen en
  inkomstenbelasting. Twee tot negen vennoten. De btw blijft van de vof als geheel (B89).
- **Privé vraagt welke vennoot,** bij de bank, bij een zelf betaalde bon en in boekingsregels. Met het toetsenbord: P en dan het
  cijfer van de vennoot. MCP krijgt `partner_id`, verplicht bij een vof en verboden bij andere rechtsvormen, zodat
  bestaande koppelingen niets merken.
- **Jaarafsluiting met winstverdeling:** de app stelt een verdeling voor op percentage, tot op de cent sluitend. Je past de
  bedragen per vennoot aan als het contract een arbeidsbeloning of rente kent (B90). De som moet precies het resultaat zijn; dat
  dwingt de database af. Privé van elke vennoot gaat naar zijn eigen kapitaal.
- **Overzicht per vennoot** in jaaroverzicht en MCP: beginkapitaal, stortingen, opnamen, winstaandeel, eindkapitaal.

Te wijzigen bestaande tests: alleen de asserties dat een vof wordt geweigerd of "Komt later" is.

Tests: een vof met twee en een met drie vennoten, winst en verlies, percentages die niet mooi uitkomen, aangepaste bedragen, en
heropenen en opnieuw afsluiten met een andere verdeling.

```text
/goal Fase 14 uit PLAN.md is af: een vof met twee en met drie vennoten werkt van onboarding tot jaarafsluiting in de UI en via MCP, elke privéboeking hoort bij een vennoot, de winstverdeling is bij het afsluiten aan te passen en de database weigert een verdeling die niet exact het resultaat is, en kapitaal per vennoot klopt met een met de hand uitgerekende testadministratie in tests/fixtures/verwacht. Heropenen en opnieuw afsluiten met een andere verdeling werkt. Andere rechtsvormen geven dezelfde cijfers als ervoor. De boekhoud-reviewer heeft geen open bevindingen meer. De updatetest slaagt vanaf elke uitgebrachte versie. Bewijs: pnpm typecheck, pnpm lint, pnpm test en pnpm test:e2e tonen exit 0 in dit gesprek en fase 14 is afgevinkt in PLAN.md. Van de bestaande tests zijn alleen de regels aangepast die het plan bij fase 14 noemt. Of stop na 50 beurten en vat samen wat nog open staat.
```

### Fase 15: stichting en vereniging

SPEC.md: stichting en vereniging komen bij de rechtsvormen. Buiten scope: ledenadministratie en contributie innen, begroting,
aangifte Vpb, de publicatie voor een ANBI en gedeeltelijke btw-aftrek.

Op te leveren:
- **Schema:** vrij vermogen, bestemmingsreserves en bestemmingsfondsen; contributies, giften, subsidies en opbrengst van
  activiteiten; kosten van activiteiten. Het resultaat gaat naar het vrije vermogen, reserves en fondsen blijven staan.
- **Privé bestaat niet.** De knop verdwijnt. Een bon die een bestuurslid voorschoot komt op een schuld aan dat bestuurslid.
- **Woorden:** "staat van baten en lasten" in plaats van winst-en-verliesrekening, in schermen, pdf en MCP-beschrijvingen.
- **Btw:** wel of geen aangifte (fase 10). Wie zowel belaste als vrijgestelde activiteiten heeft, krijgt in de onboarding te horen
  dat de app de aftrek niet verdeelt (O20).
- **Signalen, geen advies:** jaarstukken binnen zes maanden (B91), en dat Vpb kan spelen bij een onderneming (B92).

Te wijzigen bestaande tests: alleen de asserties dat een stichting of vereniging wordt geweigerd of "Komt later" is.

```text
/goal Fase 15 uit PLAN.md is af: een stichting zonder btw en een vereniging met btw werken van onboarding tot jaarafsluiting in de UI en via MCP, het resultaat gaat naar het vrije vermogen terwijl bestemmingsreserves en fondsen blijven staan, privé boeken is onmogelijk, een voorgeschoten bon staat als schuld op de balans, en de staat van baten en lasten en de balans kloppen met met de hand uitgerekende testadministraties in tests/fixtures/verwacht. Andere rechtsvormen geven dezelfde cijfers als ervoor. De boekhoud-reviewer heeft geen open bevindingen meer. De updatetest slaagt vanaf elke uitgebrachte versie. Bewijs: pnpm typecheck, pnpm lint, pnpm test en pnpm test:e2e tonen exit 0 in dit gesprek en fase 15 is afgevinkt in PLAN.md. Van de bestaande tests zijn alleen de regels aangepast die het plan bij fase 15 noemt. Of stop na 40 beurten en vat samen wat nog open staat.
```

## 10. Risico's

| Risico | Gevolg | Waar opgelost |
|---|---|---|
| Better Auth-adapter werkt niet met een eigen Postgres-schema | Auth-tabellen in `public` met een gedocumenteerde uitzondering en zonder rechten voor de app-rol; dat vraagt eerst jouw akkoord en een nieuwe aanpassing van CLAUDE.md | Fase 2 |
| Claude ondersteunt de stateless spec of CIMD anders dan gedocumenteerd | DCR aanzetten of redirect-URI's aanpassen | Fase 2, proef met een echte connector |
| TypeScript 7 botst met een tool | Tool krijgt de TS 6-API via `@typescript/typescript6` (zie fase 2); anders terug naar 6.0 | Fase 2 |
| Drizzle 1.0 verschijnt tijdens de bouw | Niet overstappen tot na fase 7 | |
| Extractie leest een bon verkeerd | Voorstel wordt altijd bevestigd; eval-script meet de kwaliteit | Fase 4 |
| Koersregel voor de btw-grondslag is onbekend (O3) | Vreemde valuta wacht tot het is opgezocht | Fase 4 |
| Chromium maakt het image groot | Aanvaard; alternatief is een aparte pdf-container | Fase 7 |
| De app wordt op internet gezet terwijl hij daar nog niet op is beoordeeld (staat in SECURITY.md) | Anderen kunnen bij de boekhouding | Fase 8, als eerste |
| Een update maakt een bestaande installatie stuk | Iemand kan niet bij zijn boekhouding | Regels voor bestaande installaties (paragraaf 9) en de updatetest van fase 8 |
| Een nieuwe rechtsvorm verandert de cijfers van bestaande eenmanszaken | Verkeerde balans na een update | Fase 9: vergelijking voor en na de migratie, op elke volgende fase herhaald |
| Een bv-eigenaar denkt dat de app ook de Vpb-aangifte en de jaarrekening doet | Te late of ontbrekende aangifte | Fase 11: vooraf melden in onboarding en README |
