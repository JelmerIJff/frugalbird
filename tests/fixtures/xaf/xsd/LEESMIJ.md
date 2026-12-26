# XSD van de XML Auditfile Financieel 4.0

`XmlAuditfileFinancieel4.0.xsd` komt ongewijzigd uit de zip "XAF v4.0.3" van de Belastingdienst:

- pagina: https://odb.belastingdienst.nl/documentatie/xml-auditfile-financieel-xaf-4-0-3/
- zip: https://odb.belastingdienst.nl/wp-content/uploads/2025/04/XMLAuditfile-Financieel-XAF-v-4.0.3.zip, opgehaald op 26-12-2026

De tests van de auditfile-export controleren elk bestand met deze XSD (`tests/helpers/auditfile.ts`), ook op GitHub, zonder
internet. Een test vergelijkt de controlesom, zodat het bestand niet ongemerkt verandert. Bij een nieuwe versie: het bestand
vervangen, de controlesom in de test aanpassen en B131 in docs/beslissingen.md nalopen.
