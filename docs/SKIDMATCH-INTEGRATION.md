# Gemensam samordning: Skidmatch och Vasaloppsresan

Uppdaterad 2026-12-19. Detta är den gemensamma samordningsfilen för båda projekten. Läs den och aktuell GitHub-kod före varje integrationsändring.

## Ansvar
- Skidmatch (mi-skimer/skidmatch): glidanalys, fysikmodell, skidregister, testhistorik och rekommendationer.
- Vasaloppsresan (mi-skimer/vasaloppsresan): appskal, navigering, träningsfunktioner, Garmin-integration och gemensam autentisering.
- Gränssnitt mellan systemen: samordnas i denna fil; ändringar ska vara bakåtkompatibla eller versionshanterade.

## Versionsstatus
- Skidmatch v13: separat mobilfil skidmatch-import-v13.html, publiceringscommit 68a998c0670a3d524d888d5cf81b605d1dad3c91. Källkod verifierad mot Skidmatch-commit a5adb22585430f61c6ead2f9b07830a81530b015; fyra CI-flöden godkända för källcommit. Autentiserat sluttest och Pages-tillgänglighet ännu inte verifierade.
- Server: skidmatch-reference-preview, senast rapporterad aktiv version 12 (app v13), JWT-verifiering på. Endast ägarauktoriserad läsning från Garmin.
- v14: separat testfil vasaloppsresan-skidmatch-v14-preview.html, commit f2e51ffaab98c2b15e16c13e78821fd278b1eae8. Inbäddad v13-flik efter godkänd inloggning. Integrationstester återstår. Ordinarie index.html ändrades inte av integrationscommitten.
- v14.1: rebaserad separat testfil `vasaloppsresan-skidmatch-v14-1-preview.html`, commit ed2422b978ff5002d1c09bdcd3a6f86d6bf04aa0; Pages-flödet godkänt. Använder ordinarie Vasaloppsresan 3.3.4 (82a765dfcc6d73604e53ac093727f9bd9650aedd) som bas. Användaren rapporterar fungerande testgränssnitt; fullständig autentiserad testmatris återstår.
- Automatisk Garmin/Concept2-import (Vasaloppsresan 3.3.4): serverfunktion `garmin-concept2-auto-sync` v1 med JWT-verifiering. Läsande databaskontroll 2026-12-19: inga dubbla käll-ID:n, dubbla resultatkopplingar eller föräldralösa resultat hittades för huvudkontot. Ingen lyckad automatisk körning bekräftad. Loggar visar lyckat synklås men HTTP 403 vid `vasalopp_activity_sync_snapshot`; `service_role` har EXECUTE på RPC men saknar SELECT på tränings- och resultattabellerna. Produktionsintegrationen är blockerad till separat behörighetsgranskning och godkänt autentiserat omkörningstest. Ingen produktionsdatabas eller appkod ändrades vid kontrollen.
- Skidregistret har separat autentisering; gemensam inloggning är inte implementerad.

## Integrationsregler
1. Hämta senaste main och aktuell utvecklingsgren före ändringar. Utgå aldrig från en gammal kopia av index.html vid sammanslagning.
2. Använd separat utvecklingsgren eller isolerad testfil. Ingen parallell redigering av samma produktionsfil utan samordning. Granska diff mot aktuell main före merge.
3. Bevara befintliga flikar, godkänd autentisering, Garmin- och Concept2-funktioner. Återanvänd Garmin-bryggan; duplicera inte hemligheter eller tokenflöden.
4. Behåll Skidmatchs separata databas och RLS. Läs befintligt skidregister (ski_pairs); ingen schemaändring eller migrering ingår i v14.
5. Testa flikbyten, mobil/Safari, inloggning, utloggning, kontobyte, nekad åtkomst, Garmin-import och skidregister. Kontrollera regressioner i övriga flikar. Skilj syntetiska tester från autentiserade sluttester.
6. Publicera ordinarie app först efter godkända tester och granskad diff. Dokumentera återställningscommit och verifiera faktisk Pages-publicering.
7. Uppdatera denna fil vid ändrad version, gränssnitt, ansvar, blockerare eller publicering. Ange commit, testresultat och nästa steg. Båda ChatGPT-projekten ska läsa filen inför arbete; filen skickar inte automatiska notiser.

## Säkerhetskrav
- Minsta behörighet; inga privata nycklar, lösenord, JWT, personliga Garmin-data eller råa FIT-filer i GitHub, loggar eller samordningsfil.
- Serverhemligheter stannar på servern. JWT, ägarauktorisering och RLS får inte kringgås. Klientens fliksynlighet är inte en säkerhetsgräns.
- Separera sessioner mellan databaser tills en säker gemensam identitetslösning är verifierad. Rensa känsligt UI vid utloggning och kontobyte.
- Inga ändringar i produktionsdatabas, RLS, andra Edge Functions eller autentiseringsinställningar inom v14 utan separat granskning och nödvändigt godkännande.
- Vid osäkerhet om behörighet eller produktionspåverkan: stoppa just det riskfyllda steget, fortsätt säkra steg och dokumentera hindret.

## Nästa steg
Verifiera v14-testfilen, genomför integrationstester och åtgärda fel. Kontrollera särskilt sessionsisolering och att testfilen använder samma produktionsbackend (testfil är inte en separat datamiljö). Integrera därefter mot senaste ordinarie app först när testerna är godkända.

Före sammanslagning: åtgärda importbehörighet efter separat granskning/godkännande; verifiera lyckad körning, att återimport inte lägger till tid eller pass, och att befintliga data bevaras. Genomför kvarvarande v14.1-tester och granska diff mot färsk main.

Aktuell testlänk: https://mi-skimer.github.io/vasaloppsresan/vasaloppsresan-skidmatch-v14-1-preview.html

## Kontroll 2026-12-19 – v14.1
- Testfil uppdaterad i commit c8d63c029aa2208f4655ec92f3df9c7124332b5f mot aktuell main. Navigeringsstängning, rensning av iframe vid kontobyte, ogiltigförklaring av utvecklingshämtning och kompakt mobilnavigation förbättrade. Helskärmslänk borttagen för att minska kvarvarande separat UI-session.
- Sju statiska kontroller godkända: oförändrad index.html, navigeringshooks, autentiseringsvillkor, iframe-rensning, utvecklingsrensning, mobilregel och befintlig v13-länk. Uppdaterad testfil återläst identisk. Detta är inte körda webbläsartester.
- Produktionsfilens blob oförändrad: 8ab3aad34f9eec3620954e87868f4ab9682e60c0. Inga databas- eller serverändringar.
- Kvar: kör isolerade webbläsartester med simulerad autentisering, verifiera Pages, därefter ägarens autentiserade lästest. Ingen produktionsmerge ännu.

## Behörighetsfix för automatisk import 2026-12-19
- Ägaren godkände separat granskad behörighetsändring. Supabase-migration `vasalopp_activity_sync_service_read_insert`: endast SELECT och INSERT på `vasalopp_workouts` och `vasalopp_results` till serverrollen. Inga UPDATE/DELETE-behörigheter tillagda, ingen RLS- eller klientbehörighetsändring. Befintlig MAINTAIN-behörighet räcker för transaktionslåset. Återställning vid behov: REVOKE SELECT, INSERT på samma två tabeller från service_role (efter kontroll av eventuell senare ändring).
- Verifierat som serverrollen: snapshot och lås fungerar; syntetiskt RPC-test med ny källkoppling godkänt, upprepning nekades. Hela testtransaktionen återställdes. Efterkontroll visar oförändrade pass/resultat/minuter, inga dubbla källkopplingar eller föräldralösa resultat och ingen testpost kvar.
- Ingen ändring av Edge Function, index.html eller Skidmatchs databas. Autentiserad körning mot externa källor och slutlig v14.1-testmatris återstår; produktion avvaktar dem.

## Skidmatch v15–16, 2026-12-19
- Deno-fel i v13-testet berodde på saknad läsbehörighet för HTML-fixtur. Begränsad fix 8fda1cfaaa17da97d6da7d0697832a83db4e9c14; Deno godkänt.
- v15 test-draft.mjs validerar testunderlag och bevarar originalmätning/preparering. Fem nya tester i fc987b9e850c54fc2a36644b73e0521fd16f7f3c.
- v16 kandidatfilter test-candidates.mjs med två tester, senaste commit 96b6d850526e708d34461efeec82800a4ba0e65c. Kräver injicerad GPS-analys; ingen automatisk Garmin-hämtning ännu. Kandidater kräver granskning, filtrering ersätter inte databasens unika nyckel.
- Snötemperatur och luftfuktighet utelämnas. Ingen produktionsändring. Kvar: verifiera senaste CI, granska schema och implementera atomisk lagring med ägarvalidering och unik källnyckel, anslut GPS-analys och Garmin-flöde.
