# Daelder: boekhoudapp voor Nederlandse ondernemers, met een profiel per rechtsvorm

## Doel
Een zelf-gehoste webapp voor de ondernemer en wie die toegang geeft, zoals een boekhouder,
met een multi-tenant datamodel, die Moneybird vervangt voor een zzp'er
(eenmanszaak, btw-plichtig, kwartaalaangifte) met weinig omzet en vooral kosten.
De gebruiker is ontwikkelaar, geen boekhouder: de app moet boekhoudkundig correct
zijn zonder dat de gebruiker journaalposten hoeft te begrijpen.

## Uitgangspunten
- Dubbel boekhouden onder de motorkap. Elke factuur, bon en banktransactie leidt
  tot een journaalpost waarvan debet en credit gelijk zijn. De UI toont facturen,
  bonnen en transacties; het grootboek is een rapport, geen invoerscherm.
- Alle rapporten (btw, winst-en-verlies, balans) worden afgeleid uit journaalposten,
  nooit apart bijgehouden.
- Geld is altijd integer centen. Btw afronden per factuur, niet per regel.
- Definitieve stukken zijn onveranderlijk. Corrigeren gaat via een creditfactuur of
  een tegenboeking. Afgesloten perioden accepteren geen boekingen.
  Heropenen kan alleen met een script (B65-B68), niet in de app en niet via MCP.
- Multi-tenant datamodel. De tenant is de administratie. Tabellen: users,
  administrations, memberships (met rol). Elke andere tabel heeft administration_id,
  met samengestelde foreign keys zodat verwijzingen binnen een administratie blijven.
  Postgres row-level security op elke tabel; de app zet per transactie de actieve
  administratie en draait onder een rol zonder BYPASSRLS, migraties onder een aparte
  rol. Factuurnummers zijn uniek en doorlopend per administratie. Documenten staan
  onder een prefix per administratie. Publieke aanmelding en billing bouwen we niet:
  de eigenaar nodigt mensen uit.
- Alles wat AI voorstelt (bon-extractie, match-suggesties) is een voorstel dat de
  gebruiker bevestigt. Niets wordt automatisch geboekt.
- Nederlandse UI, Nederlandse boekhoudtermen, bedragen als EUR 1.234,56,
  datums als dd-mm-jjjj.

## Functionaliteit v1
0. Eerste keer inloggen: rechtsvorm (eenmanszaak of bv, ook als holding; de andere staan er
   als "komt later"), bedrijfsgegevens en de start van de boekhouding. Eenmalig, niet via MCP.
1. Instellingen: bedrijfsgegevens (naam, adres, KVK, btw-id, IBAN), logo,
   factuurnummerformaat, btw-tijdvak (kwartaal of geen btw-aangifte), KOR aan/uit.
2. Grootboekschema: standaard schema per rechtsvorm (eenmanszaak en bv) als seed:
   een gedeeld deel (omzet, kosten per categorie, bank, debiteuren, crediteuren, btw te
   betalen/te vorderen) en het eigen vermogen van de rechtsvorm (bij een eenmanszaak
   prive-opnamen en -stortingen en eigen vermogen; bij een bv kapitaal, reserves en
   onverdeeld resultaat, plus rekening-courant, belastingen, lonen en deelnemingen).
   Rekeningen zijn aanpasbaar.
3. Btw-codes als data: 21%, 9%, 0%, vrijgesteld, verlegd, EU-inkoop diensten,
   geen btw. Elke code heeft een mapping naar de aangifterubrieken
   (1a, 1b, 1e, 2a, 3b, 4a, 4b, 5b).
4. Contacten (klanten en leveranciers) en producten/diensten.
5. Verkoopfacturen: concept > definitief > betaald. Nummer pas bij definitief maken,
   doorlopend zonder gaten. Voldoet aan de Nederlandse factuureisen. Pdf-generatie.
   Creditfacturen.
6. Inkoop: upload van pdf of foto (ook via telefooncamera). Extractie van
   leverancier, datum, totaal, btw-bedrag en -tarief, omschrijving via de Claude API
   met een strikt schema. Gebruiker bevestigt en kiest de kostencategorie; de app
   onthoudt de categorie per leverancier. Een factuurnummer dat bij die leverancier al is
   geboekt, vraagt om bevestiging.
7. Bank: import van CAMT.053 (xml) en CSV (ING-formaat, begin met de bestanden
   in fixtures/). Idempotent: hetzelfde of een overlappend bestand opnieuw importeren
   geeft geen dubbele transacties. Per transactie: koppelen aan een openstaande
   factuur of bon (suggesties op bedrag, naam, factuurnummer in omschrijving),
   direct boeken op een grootboekrekening, of markeren als prive (bij een bv:
   rekening-courant aandeelhouder). Boekingsregels:
   "tegenpartij bevat X > boek op rekening Y met btw-code Z".
8. Rapporten per periode: btw-overzicht per rubriek met drill-down naar de
   onderliggende boekingen, winst-en-verliesrekening, balans, openstaande posten,
   grootboekkaart per rekening.
9. Export: alle tabellen als CSV, alle documenten als zip, jaaroverzicht als pdf,
   auditfile (XAF 4.0) per boekjaar.
10. Dashboard: te betalen/te ontvangen btw dit kwartaal, onverwerkte transacties,
    bonnen zonder transactie, openstaande facturen.
11. Periode afsluiten (kwartaal na aangifte, jaar na jaarafsluiting). Bij een bv daarna de
    resultaatbestemming: een memoriaalconcept dat het resultaat verdeelt over reserves en
    dividend, na het besluit van de aandeelhouders.
12. MCP-server op /mcp (Streamable HTTP, stateless, OAuth 2.1 via Better Auth, scopes
    read en write). UI en MCP-tools roepen dezelfde functies in src/services aan;
    geen logica in de tools zelf. Lezen: transacties, documenten, facturen,
    btw-overzicht, rapporten, open posten, grootboekrekeningen. Schrijven:
    factuurconcept, contact, bon uploaden, bankbestand importeren, transactie boeken,
    boekingsregel. Niet via MCP: factuur definitief maken, periode afsluiten
    of heropenen, verwijderen, instellingen, mensen en rollen beheren. Elke mutatie komt in een audit log met bron (ui/mcp);
    write-tools accepteren een idempotency key.
13. Toegang voor anderen: de eigenaar nodigt per administratie iemand uit met een link (7 dagen
    geldig, een keer te gebruiken, in te trekken; de app verstuurt geen e-mail), wijzigt de rol en
    trekt de toegang in. Rollen: Eigenaar, Volledig (de hele boekhouding, niet de bedrijfsgegevens
    en niet de toegang van anderen), Klaarzetten (concepten en uploaden, niet boeken) en Alleen lezen
    (alles bekijken en exporteren). De rechten gelden in de UI en via MCP; de laatste eigenaar kan
    niet weg. Iedereen met toegang ziet wie wat deed. Wie bij meer administraties hoort, wisselt daartussen.

## Buiten scope v1
PSD2-bankkoppeling, btw-aangifte indienen via Digipoort, Peppol/UBL, offertes,
periodieke facturen, herinneringen, urenregistratie, activa/afschrijvingen,
ICP-opgave, publieke aanmelding, abonnementen en billing, online betalen.
Voor de bv: salarisadministratie, aangiften vennootschapsbelasting, dividendbelasting en
loonheffingen, de jaarrekening opstellen en deponeren, consolidatie, een fiscale eenheid en
een boekjaar dat geen kalenderjaar is.
Ontwerp wel zo dat bankkoppeling (zelfde interface als bestandsimport) en
afschrijvingen later passen.

## Stack
Next.js (App Router, server actions), TypeScript strict, Postgres + Drizzle,
shadcn/ui met Base UI-primitives, Tailwind, Zod, Better Auth (passkey, MCP-plugin),
Vitest, Playwright (e2e en pdf-rendering), Anthropic SDK voor bon-extractie, MCP TypeScript SDK,
S3-compatibele opslag voor documenten met een lokale-map-adapter voor development.
Docker Compose voor lokaal, Dockerfile voor deploy op Coolify.

## UI
Modern, rustig, snel. Zijbalk-navigatie, tabellen met toetsenbordbediening,
command palette, licht en donker. De verwerk-flow (transactie of bon > boeken) moet
met het toetsenbord in een paar toetsen te doen zijn; dat is het scherm waar de
gebruiker de meeste tijd doorbrengt.

## Kwaliteitseisen
- De app is geschikt om achter HTTPS op internet te draaien.
- De boekhoudkern (journaalposten, btw-berekening, rubriek-mapping, rapporten) en de
  bankparsers zijn pure functies zonder framework-afhankelijkheden, met
  tabelgedreven tests. Minimaal: elke btw-code, afronding, creditfactuur,
  dubbele import, periode-afsluiting.
- Database-constraints dwingen af: debet = credit per journaalpost, unieke
  factuurnummers, geen mutaties in afgesloten perioden.
- Een vaste testadministratie (seed) met bekende uitkomsten voor btw-overzicht,
  winst-en-verlies en balans, gebruikt in de tests.
- Isolatietests: voor elke service en elke MCP-tool een test met twee administraties
  die bewijst dat A niets van B kan lezen of wijzigen. MCP-tools lezen de
  administratie uit het token, nooit uit de invoer.
- Backups: script voor database-dump plus documenten naar object storage, en een
  restore-script dat getest is.
