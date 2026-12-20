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


## Skidmatch v19.2 – mobil demonstration
- Develop a856f7a02519b165aca473197f2128d54d85430f: fem CI-flöden godkända vid föregående kontroll. Fristående syntetisk mobilversion dokumenterad i docs/lab-19-2.md.
- Ägarens iPhone-skärmbild bekräftar att syntetisk historik för 2026-02-03 visas på testwebbplatsen. Inte ett autentiserat Garmin- eller databastest. Förbättra svensk formatering, avrundning i visningen och grupperad mobilhistorik. Behåll originalprecision och lika-tider-kontrollfall.
- Privat driftsättning och autentiserat sluttest återstår. Ingen produktionsmigrering.


## Skidmatch v20 – utvecklingsstatus 2026-12-20
- Develop b95c21035dbab75c0377d57bd40b8a6602044c71: fem CI-flöden verifierat godkända. Gemensamma glidkurvor, mobilhistorik, syntetiska testfall och tidsmatchat väderunderlag för historik och tävlingsval. Se docs/lab-20.md för driftsättningsstatus och begränsningar.
- Ingen autentiserad sluttest eller uppdaterad mobilpublicering verifierad i denna GitHub-kontroll. Produktionsgrenarna var oförändrade. Privat driftsättning och integration i Vasaloppsresan måste verifieras separat före produktionsmerge.

## Privat v20-test på isolerad värd

Skidmatch develop efc6da1 och 81886b8 har fem godkända GitHub-flöden vardera. Chromium och WebKit körde syntetiska mobiltester inklusive appskalet från 45a111f (PR #3). Den separata ägarvyn körs på en privat Cloud-adress som delas direkt med ägaren. Appskalet använder fortsatt simulerade sessioner. Ingen ändring av produktion, aktiva funktioner eller main.

- Värden verifierar två separata användarsessioner och ägar-ID innan registerläsning eller anrop till den befintliga referensbryggan. Endast referensdatumet stöds i denna driftsättning. Normal import har inget nytt ID-krav.
- Inga registrerade banor hittades. A, B och C från bryggans markörer kräver granskning och sparas med testet i lokal PGlite. Detta registrerar ingen bana i produktionsregistret. Filer överlever processomstart men saknar garanti vid borttagning av miljön.
- Syntetiska tester täcker 15 åk, fördelningen 4/3/4/4, godkännande, dubblettskydd, originalprov, historik och omstart. Kör tests/private-v20.cjs med Node från byggd Skidmatch-katalog med Playwright och Chromium. Detta separata test simulerar autentisering och API med verklig klientkod.
- Ägaren öppnar den privata länken i Safari och loggar in på båda kontona. Välj Hitta glidtester. Kontrollera åkare, tre punkter, 15 åk, skidpar, deltider, GPS och kurvor före godkännande. Ange väder manuellt. Kontrollera historik efter ny inloggning och sök igen för att upptäcka dubbletter. Kontrollera att utloggning rensar vyn och att ett annat konto nekas åtkomst.
- Tidigare Safari-resultat dokumenterade FIT-läsning och behov av granskning. Verkliga tider, modell, osäkerhet, väder och kontoövergångar är ännu inte slutverifierade. Blockvis åkordning kan förväxla spårförändringar med skillnader mellan skidpar. Upprepa med växlande ordning före säkrare slutsatser.

## Skidmatch v20.1

Ägaren har bekräftat v20 med autentisering, verklig Garmin-import, historik och appväxling i Safari. Historiskt väder och förklaringar till ofullständigt rekommendationsunderlag behövde förbättras.

Den privata v20.1-värden har tre flikar och versionshanterade kompletteringar i isolerad lagring. Bryggan saknar absolut starttid för referensen. Ange den i Historik och hämta vädret igen utan ny import. Egen temperatur har företräde. För rekommendationer krävs känd valla, slipning och struktur samt jämförbara tester. Se docs/lab-20-1.md i Skidmatch.

Separat testintegration finns i scripts/build-skidmatch-201.mjs och tests/mobile-201.mjs. Kör med sökvägen till byggd Skidmatch som argument. Appskalet skickar ett syntetiskt loppexempel vid byggtid med name, lat, lon, discipline och localStart i enhetens tidszon. Testet kontrollerar åtkomst, flikar, förval, navigation, byte av konto och utloggning. Ingen sessionsdelning med den privata värden eller ändring av produktion. Nytt verkligt Safari-test återstår.

## Skidmatch 20.2 · gemensam testinloggning

Ägaren rapporterar 12 av 12 godkända praktiska iPhone-tester för v20.1 (a666c4c). Bland annat fungerade historik, väder, redigering, normalisering, prognos och beständig testlagring. Denna bekräftelse gäller v20.1.

V20.2 har ett separat skrivskyddat appskal i scripts/owner-shell.mjs. Testvärden verifierar Vasaloppsresans session och vasalopp_has_access. Vid första koppling och registeruppdatering krävs också separat Skidmatch-verifiering och aktivt val. Ägar-ID och projekt kontrolleras. Den lokala kopplingen ger tillgång till testhistoriken och en registerkopia. Konto kan återkalla den. Ingen produktionsändring eller överföring av sessioner mellan appskal och iframe.

Syntetiska tester i tests/shared-202.mjs täcker första verifiering, navigering, utloggning, återinloggning och frånkoppling. Den statiska integrationsdemonstrationen är fortsatt isolerad. Se docs/lab-20-2.md i Skidmatch för driftsättning och återgång.

### Verifiering av 20.2

Skidmatch develop 5c3e8fb följdes av 6d8857e, som visar sparbekräftelsen först när historiken har lästs tillbaka. Alla fem CI-flöden godkändes på 6d8857e med appskalet 2b60dec. Chromium och WebKit klarade de syntetiska testerna för inloggning, koppling, återinloggning, utloggning, frånkoppling och minimerade skidpar. Separata servertester verifierade fel konto med samma e-postadress, nekad åtkomst, tokenbyte, RLS och omstart. Statistiken visas under respektive skidpar och i utfällbart urval inför lopp.

Den isolerade testvärden kör 20.2 på /vasaloppsresan.html. Originalmätningar och historik inklusive kompletteringar var identiska före och efter omstart. Ägarens verkliga kontokoppling och nya iPhone-test återstår. En fristående privat HTTPS-värd med beständig disk är förberedd i dokumentationen men inte provisionerad.

## Skidmatch v20.3 · verifierad testversion

Ägaren rapporterar 9 av 12 godkända iPhone-kontroller för v20.2. Gemensam inloggning, koppling, historik, fyra skidpar, 15 åk, minimering, statistik och navigering fungerade. Avbrott vid appväxling, otydligt tävlingsval och obekräftad gemensam utloggning kvarstod.

Skidmatch b112293 och testskalet c64482b använder en serverhanterad session med Secure, HttpOnly och SameSite=Strict. Tidigare rensade pagehide vyn och en omladdning förlorade minnessessionen. Nätfel vid återkomst kunde också logga ut användaren. Den nya vyn döljer personuppgifterna tills behörigheten är kontrollerad. Sessionsuppgifterna finns i serverminnet. Ny inloggning krävs efter 30 minuters inaktivitet eller serveromstart. Registeruppdatering kräver ägarverifiering och bevarar historiska skidpar. Loppvyn skiljer historiskt resultat från aktuell rekommendation och visar lokal prognostid och temperaturgränser.

Alla fem CI-flöden godkändes på b112293. Syntetiska HTTPS-tester i Chromium och WebKit omfattar återkomst, omladdning, nätfel, utloggning i två flikar och återkallelse. Separata tester täcker inaktivitet, samtidiga förnyelser, ägargränser och registeruppdatering. Verklig kontokoppling, historik och originalmätningar var oförändrade efter driftsättning. Anonyma anrop nekades.

Nuvarande privata värd använder /vasaloppsresan.html. Ägarens Safari-test av 20.3 återstår. En oberoende HTTPS-drift kräver en kompatibel privat värd med beständig disk. Inga ändringar av produktion, aktiva funktioner eller main. Se docs/lab-20-3.md i Skidmatch för återtest och återgång.
