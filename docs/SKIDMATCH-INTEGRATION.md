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
- Automatisk Garmin/Concept2-import (Vasaloppsresan 3.3.4): serverfunktion `garmin-concept2-auto-sync` v1 med JWT-verifiering. Läsande databaskontroll 2026-12-19: inga dubbla käll-ID:n, dubbla resultatkopplingar eller föräldralösa resultat hittades för huvudkontot. Tidigare HTTP 403 i `vasalopp_activity_sync_snapshot` åtgärdad genom separat godkänd behörighetsfix. Autentiserad körning efter fixen bekräftad via serverstatus och HTTP 200. Omkörning efter sex timmars spärr återstår; produktion avvaktar även integrationssluttest. Ingen produktionsdatabas eller appkod ändrades vid kontrollen.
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

Före sammanslagning: lyckad första automatisk import efter behörighetsfix är verifierad; verifiera verklig återimport efter nästa tillåtna körning och att befintliga data bevaras. Genomför kvarvarande v14.2-tester och granska diff mot färsk main. v15–16 utvecklas separat och ingår inte i denna integration.

Aktuell testlänk för v14.2 (Pages-verifierad): https://mi-skimer.github.io/vasaloppsresan/vasaloppsresan-skidmatch-v14-2-preview.html

## Kontroll 2026-12-19 – v14.1
- Testfil uppdaterad i commit c8d63c029aa2208f4655ec92f3df9c7124332b5f mot aktuell main. Navigeringsstängning, rensning av iframe vid kontobyte, ogiltigförklaring av utvecklingshämtning och kompakt mobilnavigation förbättrade. Helskärmslänk rapporterades borttagen, men koden innehöll den fortfarande; korrigerad i v14.2.
- Sju statiska kontroller godkända: oförändrad index.html, navigeringshooks, autentiseringsvillkor, iframe-rensning, utvecklingsrensning, mobilregel och befintlig v13-länk. Uppdaterad testfil återläst identisk. Detta är inte körda webbläsartester.
- Produktionsfilens blob oförändrad: 8ab3aad34f9eec3620954e87868f4ab9682e60c0. Inga databas- eller serverändringar.
- Kvar: kör isolerade webbläsartester med simulerad autentisering, verifiera Pages, därefter ägarens autentiserade lästest. Ingen produktionsmerge ännu.

## Behörighetsfix för automatisk import 2026-12-19
- Ägaren godkände separat granskad behörighetsändring. Supabase-migration `vasalopp_activity_sync_service_read_insert`: endast SELECT och INSERT på `vasalopp_workouts` och `vasalopp_results` till serverrollen. Inga UPDATE/DELETE-behörigheter tillagda, ingen RLS- eller klientbehörighetsändring. Befintlig MAINTAIN-behörighet räcker för transaktionslåset. Återställning vid behov: REVOKE SELECT, INSERT på samma två tabeller från service_role (efter kontroll av eventuell senare ändring).
- Verifierat som serverrollen: snapshot och lås fungerar; syntetiskt RPC-test med ny källkoppling godkänt, upprepning nekades. Hela testtransaktionen återställdes. Efterkontroll visar oförändrade pass/resultat/minuter, inga dubbla källkopplingar eller föräldralösa resultat och ingen testpost kvar.
- Ingen ändring av Edge Function, index.html eller Skidmatchs databas. Autentiserad körning mot externa källor bekräftad vid efterkontroll nedan; verklig återimport och slutlig testmatris återstår.

## Skidmatch v15–16, 2026-12-19
- Deno-fel i v13-testet berodde på saknad läsbehörighet för HTML-fixtur. Begränsad fix 8fda1cfaaa17da97d6da7d0697832a83db4e9c14; Deno godkänt.
- v15 test-draft.mjs validerar testunderlag och bevarar originalmätning/preparering. Fem nya tester i fc987b9e850c54fc2a36644b73e0521fd16f7f3c.
- v16 kandidatfilter test-candidates.mjs med två tester, senaste commit 96b6d850526e708d34461efeec82800a4ba0e65c. Kräver injicerad GPS-analys; ingen automatisk Garmin-hämtning ännu. Kandidater kräver granskning, filtrering ersätter inte databasens unika nyckel.
- Snötemperatur och luftfuktighet utelämnas. Ingen produktionsändring. Kvar: verifiera senaste CI, granska schema och implementera atomisk lagring med ägarvalidering och unik källnyckel, anslut GPS-analys och Garmin-flöde.

## Kontroll 2026-12-19 – automatisk import och v14.2
- Efter behörighetsfix: serverns last_success_at bekräftar lyckad automatisk körning, HTTP 200 för funktionen och snapshot-RPC. Inga felaktiga dubbla käll-ID:n, dubbla resultatkopplingar eller föräldralösa resultat i läsande efterkontroll. Ingen ny databasändring gjordes. Nästa serverkörning kan ske efter befintlig sex timmars spärr; verklig omkörning ännu ej verifierad.
- v14.1 publicerad och nåbar i Chrome; utan inloggning dold Skidmatch-flik, ingen iframe och synligt inloggningsformulär. Pages-build för 28264afe744f3fd87c6a06de2b6bf60558a61652 godkänd.
- v14.2 isolerad testfil `vasaloppsresan-skidmatch-v14-2-preview.html`, commit 183f370a84b01eb6e8fa2b79da39d4df0056b94d baserad på main 1b86fe8610e1346d2a26470214d48854394f9b42. Fix: ta bort kvarvarande helskärmslänk, rensa iframe vid rått identitetsbyte före behörighets-RPC, återkalla tidigare godkänt UI vid kontobyte, stäng iframe direkt vid utloggning och återhämtningsnavigation.
- `node --test tests/skidmatch-preview.test.mjs`: 10/10 godkända isolerade Node/VM-tester med simulerad DOM och autentisering; inga externa anrop. Inkluderar syntax, flikbyten, spärrar, kontobyte, tokenförnyelse, utloggning, nekad/stale kontroll och automatisk imports UI-spärr. Inte autentiserade webbläsartester och inte iOS/Safari. Produktions-index och v13-filen oförändrade; diff mot basen innehåller endast nya preview- och testfiler. Skidmatch v15–16 och databaser orörda.
- Pages-build för v14.2-commit 183f370a84b01eb6e8fa2b79da39d4df0056b94d godkänd (run 50502966461). Faktisk testadress öppnad i Chrome: rätt versionsetikett, inloggningsformulär synligt, Skidmatch dold, ingen iframe och ingen helskärmslänk utan inloggning. Ingen riktig användarsession fanns i testwebbläsaren.
- Kvar: autentiserat lästest av Garmin och separat skidregister, mobil/Safari och kontobyte/utloggning i riktig webbläsare; verifiera verklig återimport efter spärren. Innan produktion: kontrollera senaste main, samordna v15–16, granska diff och ange återställningscommit. Ingen produktionsmerge.

## Autentiserad efterkontroll 2026-12-19 – v14.2
- Ägaren loggade in via testwebbläsaren. Ordinarie träningssynk slutfördes och de sju navigationsflikarna visades. Skidmatch inbäddade v13 med återanvänd Vasaloppssession.
- Skrivskyddad Garmin-hämtning: automatisk referenssökning returnerade en kandidat (incomplete), val av den enda kandidaten gav status preview och analysvyn visades. Ingen aktivitetsidentifierare eller mätdata sparad i dokumentationen. Normalisering utelämnades; separat skidregisterinloggning visades men har inte verifierats ännu.
- I Chrome verifierade flikbyten från Skidmatch till Min profil, Träningsprogram, Träningskompisar, Min utveckling och Min träning: respektive vy öppnades och iframe togs bort varje gång. Simulerat kontobyte, nekad åtkomst och utloggning är godkända i Node-tester; verklig kontobyte/utloggning, återhämtning och iOS/Safari återstår. En tillfällig synkspärr visade avsedd varning vid försök att öppna Skidmatch under periodisk träningssynk; efter avslutad synk gick det att öppna.
- Autentiserad kontroll av automatisk import inom ordinarie serverintervall returnerade föregående sammanfattning (not_due). Läsande databaskontroll före/efter: antal tränings- och resultatposter samt summerade minuter exakt oförändrade, inga dubbla käll-ID:n, dubbla resultatkopplingar eller föräldralösa resultat. Detta verifierar spärren men inte en ny verklig extern import efter att intervallet löpt ut.
- Kvar före produktionsmerge: skrivskyddat registertest med separat konto, riktiga sessions-/mobiltester, återimport efter ordinarie spärr, samordning mot aktuell main och v15–16. Inga ändringar på servern, i databaser eller index.html.

## Skidmatch v15 – lagringsutkast 2026-12-19
- Klient-RPC och tre tester i fcace6e53f25284a85c0b759713c4c0e70ca1251: Node, Deno och demo godkända, browser pågick vid kontroll.
- SQL-granskningsutkast docs/sql/skidmatch-save-v15-draft.sql i Skidmatch develop, commit 553e29343d5aed298c0edbcb059626b313945081. Återanvänder test_sessions/test_results, föreslår unik Garmin-källa per ägare och bana, invoker-RPC och ägarkontroll. Originalmätning och preparering sparas som JSON. Alla nya åk markeras tills vidare ej jämförbara; normalisering och hastighetstabell återstår.
- Utkastet är inte en migrering och har inte körts. Kvar: isolerade PostgreSQL-tester av rollback, samtidighet, RLS, datavalidering och befintliga constraints; granska Supabase-dokumentation och generera migration först därefter. Ingen produktionsändring.

## Skidmatch v15 – PostgreSQL CI
- Fyra ordinarie CI-flöden godkända för b5e28a1ed35994986ec4286275e6d8a48e6a4c63. PostgreSQL-flödet föll på felaktig dollaravgränsning i rollback-test; korrigerat i 5b8ce7cc86bb8a52ef360d7526c4aac5c743edbf.
- Samtidig import med två separata anslutningar till syntetisk PostgreSQL 16 tillagd i fdde4f239ba3927d6eaaedd73d26c9c764b7c1b5. Garmin-ID normaliseras numeriskt i SQL-utkastet. Nya körningar ännu ej verifierade. Hastighetskurvor, normalisering och v16–19 återstår. Ingen produktionsändring.

## Skidmatch v15 – hastighetslagring
- SQL-utkast f945b962f5a9fb000e2780407eef2d01fa0d7461 sparar hastighetsprover atomiskt, m/s till km/h, saknade prover utelämnas från provtabellen men original bevaras. Samtidighetsskript korrigerat med heredoc i 394bc9a0f6ef87de140c8c2d1b25c72bce366d63.
- Fyra ordinarie CI godkända för 255fb76fe0018807e6109b0a47d00f46303c1c13; PostgreSQL-fixturens syntax korrigerad i 8757e5424d35361806c078590ba038aef8d25228. Hastighetsassertion tillagd. Ny CI ännu ej verifierad. Normalisering och v16–19 återstår. Ingen produktionsändring.

## Skidmatch v15 – normalisering
- PostgreSQL CI godkänd för 7c33142652b96457b67b0888b3a4a53ace733170 inklusive samtidighet och hastighetsprover. Normaliseringsutkast 35970f9092f8b1e5b4db7cae9aba9fd1c43fe39b sparar snapshot och åktider, fortsatt ej jämförbara. Fixtur korrigerad f2494570e610831e98d9259a53666b52c0be4d4a och assertion tillagd 66ec575279a7f208ea0e2ba31873f3002ec78fce. Ny CI återstår. Ingen produktionsändring.


## Skidmatch v19.1 – verifierad utvecklingsstatus 2026-12-19
- Develop 99db61d53046b25ef2db994dd20d919dfc9be2b5: samtliga fem CI-flöden godkända. Isolerad integrationsvy, ägaravgränsad Garmin-brygga, register- och historikläsning samt SQL-kandidat. Dokumentation: docs/lab-19-1.md i Skidmatch.
- Ingen verifierad driftsättning eller autentiserad sluttest. Nyimporterade resultat är spärrade för jämförelse tills betrodd validering finns. Separata sessioner och testorigin krävs. Syntetisk demo hålls separat.
- Nästa steg v19.2: isolerad testvärd och databas, verifiera schema och RLS, skrivskyddat register- och Garmin-test, betrodd normalisering, atomisk lagring i testdatabas och mobil sluttest. Ingen produktionsmigrering eller ändring av aktiv serverfunktion.

## Skidmatch v19.2 · isolerad mobilvärd

Skidmatch develop bf243e3743f4de43c39b1aad82f1002d63c05532. Kontrollerad mot Skidmatch main aa5c72afc1fbface929b939f8e9b46cb575ed274 och Vasaloppsresan main 518346b3eaaeb8466aa0ad78593b89ba27f19bd4. Körinstruktion och iPhone-checklista finns i docs/lab-19-2.md i Skidmatch.

- Separat Node 24-värd med /v192.html. Syntetiskt läge körs bakom privat HTTPS-portal. Privat läge är inte aktiverat. Den ordinarie appen och aktiva serverfunktioner är oförändrade.
- Två minnesbaserade Supabase-sessioner, verifiering via respektive Auth-tjänst, explicit ägarpar och återanvändning av Garmin-bryggans tokenleverantör och FIT-analys. Endast läsning från register och Garmin-aktiviteter. Inga användaruppgifter, aktivitetsfiler eller nycklar i repot.
- Åk på servern ligger till grund för normalisering och jämförelsebeslut. Testvärden sparar i separat PGlite under RLS. Historik och loppval använder verifierade åk. Ingen produktionsmigrering.
- Lokalt godkända 101 Node-tester, 101 JavaScript- och 22 TypeScript-tester i Deno. Syntetiska testfall för två SDK-sessioner, förnyelse, kontobyte, JWT-separation, utloggning, FIT, dubbletter, ägarkontroll, 12 åk och 612 hastighetsprover. Privat konfiguration med simulerade leverantörer verifierad över omstart. Chromium godkänd mot den startade testvärden.
- Verklig kontroll begränsades till läsning av schemametadata och aggregerad registerstatus. Återstår att konfigurera en aktiv A–B–C-bana, ge testvärden behörig åtkomst till befintlig hemlighetshantering och ägarpar samt sluttesta med verkliga sessioner, Garmin och iPhone. Separata miljöer krävs fortsatt.
- GitHub Actions godkände samtliga fem flöden på bf243e3. Development tests 50544541646, Deno compatibility 50544541472, PostgreSQL storage draft 50544541527, Demo preview 50544541510 och Browser smoke tests 50544541523 inklusive mobilflödet i Chromium och WebKit.

## Skidmatch v19.2 · separat HTTPS-publicering

- Ägarprivat syntetiskt mobiltest på https://skidmatch-glidtest-192.mimermartin.chatgpt.site/ . Sites bekräftade aktiv version 1 med källcommit 4ef75ad2ef52fa89cfae92cecdca19b0c0a27d13. Oinloggad HTTPS-förfrågan visade Continue with ChatGPT. Använd samma ChatGPT-konto som äger webbplatsen. Inloggning på fysisk iPhone återstår.
- Skidmatch develop a856f7a02519b165aca473197f2128d54d85430f bygger en statisk version i preview/static. Endast syntetiska FIT-data, analys och historik i flikens minne. Inga privata register, Garmin-anrop eller anslutningar till produktionsdatabas. Avsluta test eller ladda om för att rensa. Samma publiceringsfiler som testades lokalt i Chromium.
- Skidmatch Pages är avstängt och integrationen fick 403 på Pages-inställningarna. Vasaloppsresans Pages använder main och lämnades orörd. Ingen ny betaltjänst. Ingen ändring av autentisering, RLS eller aktiva Edge Functions.
- Deno-kontroll av Garmin-bryggan godkänd. Hela Node-värden stoppade i esbuild under Deno utan underprocessbehörighet. Lokal PGlite-katalog och sessionsminne har ingen beständig motsvarighet i en fristående Edge Function. Privat version kräver separat Node 24-värd, behörig hemlighetshantering, godkänt ägarpar och aktiv bana enligt docs/lab-19-2.md. Syntetiskt test av två SDK-sessioner, servernormalisering, dubblettskydd och återläsning efter omstart godkänt.
- GitHub Actions godkände samtliga fem flöden på a856f7a. Development tests 50549017820, Demo preview 50549017823, Deno compatibility 50549017825, PostgreSQL storage draft 50549017776 och Browser smoke tests 50549017847. Chromium och WebKit testade både den fristående versionen och Node-värden med syntetiska åk.
