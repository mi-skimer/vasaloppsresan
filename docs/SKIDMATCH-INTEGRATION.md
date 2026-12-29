# Gemensam samordning: Skidmatch och Vasaloppsresan

Uppdaterad 2026-12-29. Detta är den gemensamma samordningsfilen för båda projekten. Läs den och aktuell GitHub-kod före varje integrationsändring.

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


## v20.3 – ägartest och produktionsgrind inför v21.0
- Skidmatch develop b11229311ee0fbee66ad5c1a7462236c69b1b715. Ägaren rapporterar v20.1 12/12 och v20.2 9/12. I v20.3 fungerar appväxling och omladdning utan ny inloggning. Gemensam kontokoppling och historik tidigare verifierade i testmiljön.
- Ägaren rapporterar att utloggning saknas i gränssnittet. Nätverksåterhämtning, begriplig rekommendation och gemensam utloggning ej godkända eller ej verifierade. Permanent adress och produktionsintegration ej verifierade.
- v21.0: synlig utloggning i gemensamt appskal, serveråterkallelse, kontobyte, nätverksåterhämtning, beständig privat drift, verifierad databevaring och återställningsplan. Granska aktuell main i båda projekt. Ingen produktionsmerge eller migrering innan säkerhets- och acceptansgrindar är uppfyllda. Dokumentationsuppdatering innebär ingen appändring.

## v21.0 – granskningskandidat

- Vasaloppsresan a34a1ef3c4b33283d509535562de566678a43cb4 bygger på main 2046891304a78d85325b3dc5e92f6768c7a3162e. Ersätter granskningsunderlaget i PR 4. PR 1–4 har konflikter med main. Ingen develop hittades i Vasaloppsresan. Skidmatch develop 3b9fa2bae0697a97a257dd77bc327d6da474a0d4 granskas i Skidmatch PR 1.
- Bygg med node ../vasaloppsresan/scripts/build-skidmatch-201.mjs . från färdigbyggt Skidmatch. review21 använder aktuell app och samma ursprung för /integration-api. Befintlig index.html, Garmin, Concept2 och träningskod ligger kvar. Den privata testportalen och den syntetiska navigeringskontrollen är separata från produktionskandidaten.
- Konto nås från Skidmatch. Logga ut ligger överst under Konto. Testportalen har krypterad sessionslagring. Test med simulerad autentisering omfattade två flikar, återkallelse, kontoisolering, avbrott, återanslutning, tokenförnyelse och serveromstart. Ägaren har verifierat appväxling och omladdning på v20.3.
- Rekommendationen har slutsats, skäl och nästa steg. Statistik och urval innehåller detaljer. Historiskt snabbaste par skiljs från tävlingsvalet. Lokala vädertider visas.
- Krypterad kall säkerhetskopia återläst separat med identiskt databasinnehåll. Ägare, RLS, unikhet, fyra par, 15 åk, 765 mätpunkter och en koppling kontrollerade. Historik, original och koppling oförändrade efter bytet. Äldre testserver b112293 med skal c64482b läste återställd historik, revisioner, väder och profiler. Exakta återgångssteg i Skidmatch docs/lab-21.md. Separat extern förvaring återstår.
- Lokalt godkända Node 108, Deno 22 + 108, Vasaloppsresan 10 samt Chromium och serverkontroller. Inga kända sårbarheter rapporterades av npm audit för testserverns produktionsberoenden.
- Före produktion krävs privat HTTPS-värd med beständig disk utanför Codex, säkerhetsgranskning inklusive JWT, RLS och återkallelse i verklig miljö samt ett samlat ägartest med nätbyte, omstart, utloggning, kontobyte, bevarad historik och regression av Garmin, Concept2 och träning. Ingen produktionsändring eller ny kostnad är godkänd.
- Skidmatch 3b9fa2b fick 5/5 godkända CI-flöden på develop, inklusive Chromium och WebKit i [webbläsarkörningen](https://github.com/mi-skimer/skidmatch/actions/runs/50622123427).

## v21.1 – lokalt sökdatum och Garmin

Skidmatch develop 069545221dee6cba0be6ed00459666a18f222299 och mobiltest f0b6a5ed75af902ccd755830488d04daf114dc5d. Kontrollerade main i båda projekten, Skidmatch develop samt öppna PR. Produktionsgrenarna är oförändrade.

Referensläget låste datumfältet till 18 december och sökte bara efter ett bestämt pass med 15 åk. Den privata vyn använder nu enhetens kalenderdatum, Idag, Igår och manuellt datum. Vid byte rensas föregående förhandsvisning. Servern skiljer mellan tom dag, annan aktivitetstyp, redan importerad aktivitet, saknade GPS-passager och tekniska fel.

Den befintliga garmin-check tar endast sidparametrar. Testvärden filtrerar svaret på valt datum enligt Garmins lokala starttid och längdskidtyp. Den aktiva referensfunktionen kan bara hämta original för referensdagen. På testvärden kräver därför nya aktiviteter Exportera original i Garmin Connect på webben och val av ZIP eller FIT under rätt starttid. Använd testplatsens tidszon. Filen kontrolleras mot aktiviteten före GPS-analys med tidigare godkända banpunkter. Spara först efter kontroll av åk och tilldelning av skidpar. Automatisk filhämtning för valfritt datum kräver separat serveråtkomst till Garmin. Ingen aktiv Edge Function ändrades.

- Lokalt godkända Node 109, Deno 22 + 109, Vasaloppsresan 10 och mobil Chromium. Simulerad import med 22 åk på samma bana som tidigare tester med 12 och 15 åk. Fel tidszon, ogiltig fil, för få passager och upprepad import kontrollerade.
- Privat testvärd uppdaterad till 21.1. Krypterad kall kopia återläst separat. Historik, original och kontokoppling oförändrade efter bytet. Fyra skidpar, 15 åk och 765 mätpunkter verifierade.
- Det verkliga passet den 20 december är inte verifierat eller sparat. Inga privata aktivitetsfiler eller åtkomstuppgifter har lagts i GitHub.
- Samtliga fem CI-flöden godkända på develop, inklusive [mobil Chromium och WebKit](https://github.com/mi-skimer/skidmatch/actions/runs/50631495833) med valt datum och syntetisk FIT-fil.

## v21.2 – automatisk Garmin-hämtning via aktivitets-ID

Skidmatch develop 2469d3ee3edf18e4ed791d7bcaab6338ea2f3ae1, Vasaloppsresans mobiltest a5bf32421f413d4e547d1cddfc8fb33efa5ff87a. Ägaren bekräftade datumval och att aktiviteten den 20 december hittades i v21.1.

Rättelse till v21.1. Bara bryggans standardsökning utan aktivitets-ID är låst till 18 december. Testprocessen saknar GARMIN_API_KEY. Den aktiva skidmatch-reference-preview v12 kan hämta originalet med sitt befintliga serverkonto när aktivitets-ID skickas med. Ingen hemlighet kopieras. Den privata testvärden hämtar nu ID från ägarens datumfiltrerade garmin-check, hoppar över sparade aktiviteter och använder samma autentiserade brygga. Ett manuellt angivet ID styr inte den automatiska hämtningen.

Bryggan läser FIT och returnerar profiler från A–B–C-markörer. Automatisk granskning kräver minst två åk och att alla tre punkter i rätt ordning matchar exakt en aktiv ägarbana inom högst 12 meter. Antalet behöver inte vara 15. Skidpar väljs före lagring, då testvärden beräknar fysiknormaliseringen. Använd enhetens tidszon från testplatsen för Garmins lokala starttid. Vid saknade markörer eller osäker banmatchning behövs originalfil som reserv för analys direkt på den sparade banan. Behörighetsfel stoppar hämtningen.

Lokal verifiering med syntetiskt Garmin-svar och verklig FIT-tolkning omfattade 22 åk, normalisering, fel bana, nekad behörighet, reservimport och dubbelimport. Godkända tester i Node 109, Deno 22 + 109, Vasaloppsresan 10 och mobil Chromium. Testvärden visar 21.2 och nekar oinloggad sökning. Ägarens verkliga aktivitet har ännu inte provats med inloggad session i v21.2. Inga ändringar i produktion eller aktiva Edge Functions.

Samtliga fem CI-flöden godkända på develop, inklusive [automatisk hämtning och reservimport i mobil Chromium och WebKit](https://github.com/mi-skimer/skidmatch/actions/runs/50633272999). Krypterad kall kopia återläst separat och jämförd. Historik, original och kontokoppling oförändrade efter bytet.

## v21.3 – GPS-analys utan manuella markörer

Ägaren hittade aktiviteten den 20 december i v21.2. Referensbryggan beräknade profiler från manuella varvmarkörer. Utan markörer saknades därmed det underlag testvärden behövde för GPS-analys.

- Skidmatch develop 9bad95f941a1b6d98ecf54892ef33f2b2e4906f9. Vasaloppsresans mobiltest e6f352380310b7186e0fb3d0a4b65020ac341017. Inga ändringar på main.
- Separat skrivskyddad funktion skidmatch-gps-v213 i Skidmatch under supabase/functions. Den kräver JWT och verifierad ägare, använder befintlig Garmin-inloggning och validerar FIT/ZIP. Testvärden väljer aktivitet från ägarens datumfiltrerade lista och skickar endast aktiv bangeometri från ägarens register eller godkänd historik. Funktionen analyserar spåret med analyzeRegisteredCourse och returnerar åkprofiler. Granskning, skidval, fysiknormalisering och dubbelimportskydd finns kvar på testvärden.
- Lokal kontroll av 20–24 åk utan manuella markörer, varierande ingångshastighet, återvägar, ofullständiga passager, positionsfel och avbrott. Simulerade spår på sparad bangeometri gav rätt antal i samtliga fem fall. Test med syntetisk FIT genom hela kedjan gav 22 åk. Node 109, Deno 24 + 109 och Vasaloppsresan 10 godkända.
- Efter ägarens godkännande publicerades den separata funktionen skidmatch-gps-v213 version 1. Supabase visar ACTIVE med JWT-verifiering. Samtliga nio publicerade filer överensstämmer med paketet från Skidmatch 9bad95f. Oinloggade anrop till både app och funktion gav HTTP 401. Befintliga funktioner och databaser lämnades orörda.
- Det saknades en inloggad ägarsession i testwebbläsaren. Verklig Garmin-hämtning återstår att verifiera genom att välja 20 december 2026 och Hitta glidtester i v21.3. Kontrollera antal och profiler i förhandsvisningen utan att spara.
- Samtliga fem CI-flöden godkända på develop, inklusive [mobil Chromium och WebKit](https://github.com/mi-skimer/skidmatch/actions/runs/50650419749) med simulerad Garmin-transport. Kall krypterad kopia återläst separat. Historik, original och kontokoppling oförändrade efter bytet.

## Skidmatch 22.0 – privat utveckling

- Skidmatch develop 9c3ce5a49f687e53ce5c3d50789849569b0c1bd6 efter ca0f37ed33be649be77f4315fd811ba3db7d0804. Tidigare testversion 9bad95f941a1b6d98ecf54892ef33f2b2e4906f9. Vasaloppsresans appskal c1f8a75. Ingen ändring av main, aktiva funktioner eller produktionsdatabas.
- Medelkurvor per tilldelat par, valbara åk och SD, avståndsreglage, helskärm. GI22.0 har referens 100 och högre är bättre. Minst tre jämförbara åk per par. Historik per par, datum, temperatur, bana och modell. Åkordning, fart, råtid, normaliserad tid, spridning och förändring mellan halvor. Valfria observationer och timväder i befintliga testögonblicksbilder och revisioner. Äldre test kan kompletteras med tidsintervall.
- abc-physics-v1 kvarstår. Syntetisk känslighetsanalys i docs/v22.md. Ingen kausal slutsats eller automatisk spårkorrigering. Verkliga åk saknades i den aktuella arbetsytan.
- Lokalt 113 Node-tester, mobil Chromium och WebKit samt simulerad privat värd och gemensam kontokoppling godkända. Ägarskyddad molnförhandsvisning med syntetiska data verifierad på port 3000. Verklig privat värd, historik och Garmin kräver den tidigare värdens konfiguration och ägarsession. Verifiera bevarande och återställning där före byte. Använd aldrig testförhandsvisningen för privata data.
- GitHub Actions på 9c3ce5a godkänt i samtliga fem flöden. Development tests, Deno compatibility, PostgreSQL storage draft, Browser smoke tests och Demo preview.

## v22.0 – ägartest blockerat på den nya testadressen

Den tidigare angivna molnförhandsvisningen kör Skidmatch 9c3ce5a i syntetiskt läge. GET /config visade live=false och shared=false. Åtkomstskyddet på molnadressen räcker inte för ägartest. Den aktuella arbetsytan saknar v21.3-värdens privata katalog, konfiguration, nycklar, PGlite-databas och återläsningsarkiv. Ingen säkerhetskopia av ägarens historik har kunnat skapas här. Ingen start av ny tom ägardatabas, inget byte av den tidigare värden och ingen produktionsändring.

Lokal provuppgradering med simulerade konton och genererade GPS-spår från 9bad95f till 9c3ce5a godkänd. Krypterad kall kopia återlästes i separat katalog. Före och efter omstart jämfördes innehållet i nio tabeller inklusive originalmätningar, profiler, kontokoppling och revisioner. Anonyma anrop för historik, register, profiler, sökning, lagring och redigering nekades. Kontoväxling, återkallelse, RLS och Garmin-flöde prövades med simulerade tjänster.

Fortsätt på den tidigare privata värden. Bekräfta befintlig databas och rätt HTTPS-ursprung innan tjänsten stoppas. Följ docs/lab-21.md i Skidmatch för krypterad säkerhetskopiering och separat återläsning. Verifiera båda decemberpassen, samtliga övriga test, original, profiler, ägare, RLS och kontokoppling. Behåll nycklar och sessionskatalog på värden. Kontrollera live=true, shared=true, version 22.0, nekad obehörig åtkomst, riktig inloggning och beständig historik efter omstart. Verifiera GPS-sökning och dubbelimportskydd utan att spara om aktiviteter. Dela ägarlänken först efter kontroll.

### Kontroll av den krypterade kopian före värdbyte

Kör från färdigbyggda Skidmatch 9c3ce5a med Node 24, installerade host-beroenden och byggt ägarskal. Använd v21.3-värdens befintliga privata katalog D och namnet på en ny kall kopia enligt Skidmatch docs/lab-21.md. Arkivkatalogen behöver vara privat (0700) och ligga utanför databaskatalogen och Git.

```sh
node ../vasaloppsresan/tests/verifiera-skidmatch-v22.mjs "$D/config.json" "$D/keys/backup" "$D/archives/$ARCHIVE"
```

Kontrollen använder en separat återläsningskatalog, lyssnar på loopback och rensar sin arbetskopia efter körningen. Den läser aldrig upp sparade webbsessioner. Vid fel ska tidigare värd behållas. Kontrollprogrammet har provats med syntetiska arkiv och avvisade felaktig kontokoppling och saknade decemberpass. Riktig säkerhetskopiering, kontroll mot ägarens arkiv och inloggat driftsprov återstår.


## Skidmatch v22.0 – verifiering 2026-12-20
- Develop 9c3ce5a49f687e53ce5c3d50789849569b0c1bd6: samtliga fem GitHub Actions-flöden godkända. Se docs/v22.md. GI22.0, medelkurvor, historik, observationer och timväder i privat testversion. Ägaren har tidigare rapporterat fungerande GPS-baserad import i v21.3.
- Syntetisk känslighetsvalidering visar att ingångsfel kan försämra normalisering; abc-physics-v1 behålls. Ingen extern modellvalidering eller driftkorrigering. Timväder är uppskattat, inte snöytans tillstånd.
- Privat publicering, faktisk historikbevaring och autentiserat mobilsluttest återstår att verifiera. Tidigare sessions- och produktionsgrindar kvarstår. Ingen produktionsmerge eller migrering. Denna uppdatering ändrar endast dokumentation.


## v22.0 – ägaracceptans 2026-12-20
- Ägaren bekräftar privat v22.0 med Vasaloppsverifiering och bevarad historik. Ägartest 5/10: båda tidigare testtillfällena, medelkurvor, individuella kurvor och helskärm godkända.
- Återstående förbättringar: begripligt glidindex med högre som bättre, utveckling under pass, individuell historik och väderprofil, observationer om sugmotstånd samt begriplig rekommendation. Exakta felorsaker ännu ej fastställda.
- v22.1 ska förbättra dessa fem områden samlat, utan regression i godkända funktioner. Säkerhetskopiera befintlig privat lagring före uppdatering; använd samma privata värd. Permanent drift och återställningsprov återstår. Ingen produktionsmerge eller migrering. Endast dokumentation ändrad här.

## v22.1 – rangordning, utveckling och egna observationer

Skidmatch develop a230e63b830964ab0a6d0913f7c3f67793d0034c bygger på v22.0 9c3ce5a. Mobil- och arkivtester i Vasaloppsresan 343977a9b761c0f1240d5c4a35442fadfeef89f2. Senaste main 7a3197e innehåller ägarens 5/10 för v22.0. Inga ändringar på main eller i aktiva Garmin-funktioner.

Tidigare låg GI i stängda paneler per skidpar. Förändringen mellan halvor visades i sekunder utan diagram. Individuell historik krävde ett filter och observationen låg bland övriga ändringar. Tävlingsbeskedet kom efter väderformuläret och saknade ofta namn och marginal.

- Båda decemberpassen, samtliga 37 åk, åtta medelkurvor, individuella kurvor och helskärm kontrollerade i isolerad mobilvy på återläst kopia. Den privata lagringen användes inte för testskrivningar.
- Båda passen visade fyra rangordnade par och referensen 100. Glidindex per åk, ingångsfart, halvor och osäkerhet visas direkt. Timserie saknades i båda äldre passen. Ägaren kan ange start och slut för att hämta timväder. Ingen historisk väderutveckling har antagits.
- Skidhistorik har eget val av skidpar med datum- och temperaturaxel. Observationer sparas som revisioner och läses tillbaka. Test med simulerad ägare bekräftade snabbval och fritext efter serveromstart och omladdning.
- Inför loppet visar testkandidater, index och marginal först. Två historiska pass räcker inte för ett säkert tävlingsval. GI22.0 och fysikmodellen behålls. Beräkningar och begränsningar finns i Skidmatch docs/v22.1.md.
- Lokal kontroll godkänd i Node 116, Deno 24 + 116, Vasaloppsresan 10 och mobil Chromium. Testresultaten är tekniska kontroller. Ägarens iPhone-acceptans och ny autentiserad Garmin-hämtning återstår.
- Alla fem CI-flöden på develop och tre PR-kontroller godkända. [Mobil Chromium och WebKit](https://github.com/mi-skimer/skidmatch/actions/runs/50668394735) omfattar även snabbval, fritext och återläsning.
- Privat v22.1 publicerad i samma miljö med live och shared aktiverade. Krypterade kopior före och efter versionsbyte återlästa och verifierade. Samtliga nio tabeller identiska vid bytet och efter omstart. 15 + 22 åk, 1 887 mätpunkter, fyra skidpar och en kontokoppling bevarade. Samtliga sju kontroller av anonyma API-anrop gav HTTP 401. Ingen produktionsmerge eller ändring av produktionsdata.


## v22.1 – kontroll 2026-12-20
- Develop a230e63b830964ab0a6d0913f7c3f67793d0034c: fem CI-flöden godkända. Ägaracceptans och privat driftsättning av denna version återstår att verifiera.
- Ägaren önskar automatisk väderkoppling från FIT-tidsstämplar även för äldre sparade test. Återanvänd sparade åktider och vid behov ägarauktoriserad läsning av ursprunglig Garmin-aktivitet, utan dubbelimport eller ändring av originalmätning. Saknade eller tvetydiga tider kräver manuell reservväg. Bevara manuellt angiven temperatur och skilj uppskattat timväder från mätning. Ingen produktionsändring.


## v22.1 – ägaracceptans 2026-12-20
- Ägaren rapporterar 4/7 godkända: 37 glidåk bevarade, kurvor/helskärm, utveckling under pass och observationer. Skidhistorik, glidindex och rekommendation behöver förtydligas. Skärmbild visar privat skidhistorik med två jämförbara dagar för Fischer D13 mot Stak Allround.
- v22.2: slutsats först, tydliga separata skid- och referensval, numeriska index och datum/temperatur, begriplig osäkerhet och skillnad mellan testkandidater och tävlingsval. Automatisk väderkomplettering från sparade FIT-tider eller auktoriserad Garmin-återläsning. Bevara godkända funktioner, originaldata och privat värd. Ingen produktionsändring.

## v22.2 – historik, glidindex och väder per åk

[Skidmatch develop b9241ef](https://github.com/mi-skimer/skidmatch/commit/b9241efe2c5c610c8d0cff136609a58a43262dd6) kör privat i samma miljö med befintlig kontokoppling. Produktionsmiljön, Garmin-funktionerna och fysikmodellen är oförändrade.

- Historiken visar valt par, referens, placering, senaste värde, antal giltiga åk och ändring sedan föregående jämförbara test. Flera par kan visas tillsammans. Datum, temperatur, GI med två decimaler och osäkerhet visas vid punkterna. Två dagar ger ingen säker trend.
- 100 motsvarar referensen och 105 betyder 5 % kortare normaliserad glidtid. Senaste testets kandidater visas separat från tävlingsvalet. Två pass räcker inte för en säker tävlingsrekommendation.
- Tiderna hämtas från sparade mätningar eller via ägarens inloggade Garmin-koppling. Återläsning kräver matchande aktivitet, bana, antal, ordning och åktider. Timvädret beräknas vid läsning med avrundad plats vid B. Manuell temperatur har företräde. FIT-filer ger första och sista GPS-tid. Garmin-listans förflutna tid används när den täcker åken. Annars visas intervallet från första till sista glidåk.
- På återläst privat kopia visades temperatur, vind och nederbörd för två timmar och 22 tidsstämplade åk. De övriga 15 saknar individuella tider. Verifiera återläsning och hela passens gränser vid nästa ägarinloggning. Vid osäker matchning lämnas åken utan tilldelade tider.
- Krypterade kopior före och efter publicering har återlästs. Nio tabeller var identiska. Alla 37 åk, observationer, register och koppling finns kvar. Båda aktiviteterna avvisades i dubbelimporttestet. Sju privata anrop nekades utan inloggning.
- Lokala tester godkända i Node (116), Deno (24 + 116), Vasaloppsresan (10) och mobil Chromium. På återläst kopia vid 375 px verifierades två rangordningar, åtta medelkurvor, 37 åkkurvor, helskärm, flerparsdiagram och testresultat inför lopp. Ägarens kontroll på fysisk iPhone återstår.
- Samtliga fem CI-flöden på develop och tre PR-kontroller godkända, inklusive [Chromium och WebKit](https://github.com/mi-skimer/skidmatch/actions/runs/50734928601).


## v22.2 – verifiering 2026-12-21
- Develop b9241efe2c5c610c8d0cff136609a58a43262dd6: fem CI-flöden godkända. Ändringar i skidhistorik, testkandidater och automatisk väderkomplettering. Privat driftsättning, faktisk väderkomplettering och bevarande av 37 åk ska verifieras i ägartest. Ingen produktionsmerge eller migrering. Dokumentationsuppdatering enbart.


## v22.2 – ägaracceptans 2026-12-21
- Ägartest 5/6: 37 åk, glidindex, skidhistorik, jämförelse mellan skidpar och automatisk väderhämtning godkända. Rekommendationen behöver förtydligas.
- v22.3: Inför loppet ska börja med plats, datum och starttid, därefter förväntade förhållanden, rangordnat första- och andrahandsval baserat på mest relevanta jämförbara tester, sedan osäkerhet och underlag. Preliminära val vid svagt stöd; ingen fabricerad rangordning när jämförbara data saknas. Senaste testet får inte förväxlas med tävlingsval. Bevara godkända funktioner och privat lagring. Ingen produktionsändring.

## v22.3 – resultat först i fyra mobilvyer

[Skidmatch develop 5b4237a](https://github.com/mi-skimer/skidmatch/commit/5b4237a7e0cc8fd89716bbbf9b154a24ca910abf) samlar mobilförbättringarna och tävlingsvalet i samma version. Ingen produktionsändring eller ändring av fysikmodellen.

- Glidtest samlar datumval, Garmin-sökning, åkare, stil och förhållanden före tilldelningen av skidpar. Historik visar antal åk, högst uppmätt glidindex och diagram före rangordning och beräkningsdetaljer.
- Skidhistorik visar valt par, referens, senaste GI, förändring och diagram. Osäkerhet är synlig. Modellversion, väderkällor och avancerad statistik finns i stängda paneler.
- Inför loppet börjar med plats, stil och lokal starttid. Prognosen styr urvalet. Ett jämförelsetest kan väljas manuellt. Första- och andrahandsval skiljs från senaste glidtestet. Jämna värden, svagt stöd och risk för förändrat spår markeras.
- Om fullständig matchning saknas kan ett temperaturmässigt jämförbart test ge preliminära kandidater inom samma pass. Vind och nederbörd som avviker utesluter passet. Saknas två jämförbara par visas ingen rangordning. Prognos och snöantaganden behöver kontrolleras på plats.
- Lokalt godkända tester i Node (116), Deno (24 + 116), Vasaloppsresan (10), mobil Chromium samt för autentisering, lagring, väder, Garmin-import och observationer. En kontrollerad prognos på återläst privat kopia gav två kandidater vid matchning och noll vid tydligt avvikande temperatur. Alla 37 åkkurvor, åtta medelkurvor, helskärm, två rangordningar och flerparsdiagram kontrollerades vid 375 px.
- Visuell granskning av alla fyra vyerna i Chromium och WebKit 26.0 vid 375 × 812 med testdata. På privat kopia kontrollerades 320, 375, 390 och 430 px i Chromium utan sidledsspill. Navigeringsknapparna var minst 44 px höga. Ingen fysisk iPhone har testats.
- Samtliga fem CI-flöden och tre PR-kontroller godkända, inklusive [mobiltest i Chromium och WebKit](https://github.com/mi-skimer/skidmatch/actions/runs/50739867217). CI-bilderna använder enbart testdata.
- Privat v22.3 publicerad i befintlig miljö. Krypterade kopior före och efter återlästa. Nio tabeller identiska inklusive observationer, register och koppling. Sju privata anrop nekades utan inloggning. Ägartest med aktuell prognos och inloggad Garmin återstår.


## v22.3 – verifiering 2026-12-21
- Develop 5b4237a7e0cc8fd89716bbbf9b154a24ca910abf: samtliga fem CI-flöden godkända. Resultat först i mobilvyerna och väderstyrda skidval inför loppet. Ägarens önskemål: mindre text, visuella nyckeltal och diagram, detaljer vid behov.
- Ägartest ska verifiera plats/tid före rekommendation, första- och andrahandsval, begriplig osäkerhet, mobilvyer samt bevarande av 37 åk. Privat driftsättning och permanent lagring återstår att verifiera. Ingen produktionsmerge eller migrering. Endast dokumentation ändrad här.


## v22.3 – ägaracceptans 2026-12-21
- Ägartest 7/8 godkända inklusive mobilvyer, första-/andrahandsval, anpassad rekommendation, osäkerhet och 37 bevarade åk. Platsval behöver stödja valfri tävlingsplats, inte bara fördefinierade orter.
- Nästa steg: sökbar ort/anläggning/adress, verifierat koordinatval, frivillig aktuell position, sparade platser, korrekt lokal tidszon och väderprognos; manuell reservväg när prognos saknas. Bevara godkända funktioner och privat lagring. Permanent drift och återställningsprov kvarstår. Ingen produktionsändring.

## v22.4 – valfri tävlingsplats och lokalt startväder

[Skidmatch develop 72fb471](https://github.com/mi-skimer/skidmatch/commit/72fb471c8bdc73c35eabf897693e32ff3aacb146) bygger på v22.3 (5b4237a). Ändringen gäller den privata tjänsten. Produktionsmiljön, fysikmodellen, autentiseringen och Garmin-funktionerna är oförändrade.

- Inför loppet har explicit sökning efter ort, skidanläggning och adress. Användaren väljer bland förslagen. Manuella koordinater och befintliga snabbval finns kvar. Upp till fem senaste val visas under sessionen. Upp till åtta val kan sparas och rensas per konto på enheten. De ingår inte i databasarkivet.
- Nya sessionsskyddade anrop är `placeSearch` och `placeZone`. Söktext skickas till Photon (© OpenStreetMap) och text utan siffror eller kommatecken även till Open-Meteo (GeoNames). Inga sessionshuvuden följer med. GPS aktiveras med knapp och webbläsarbehörighet. Tidszonen slås upp lokalt på privat värd med geo-tz/all och timezone-boundary-builder. Vid osäker tidszon krävs manuellt val. Otydliga klockslag vid sommartidsbyte avvisas.
- Vid platsbyte med giltig starttid hämtas prognosen på nytt för rätt UTC-timme. Open-Meteo får plats avrundad till 0,01°. Egen temperatur, vind och nederbörd kan användas som preliminärt underlag. Föråldrade svar ignoreras.
- Direkta sök- och prognosprov för Falun, Lugnet, en Oslo-adress, Whistler Olympic Park och Sapporo gav lokala tidszoner och timprognoser. Chromium och WebKit med testdata verifierade tvetydiga förslag, simulerad GPS och nekad behörighet, sparade val, koordinater, nätverksfel, manuell reservväg och ändrat skidval.
- Lokalt godkända tester i Node (116), Deno (24 + 116), Vasaloppsresan (10) samt för plats, tid, väder, åtkomst, import och lagring. På återläst privat kopia verifierades 37 åkkurvor, åtta medelkurvor, två rangordningar, helskärm och flerparsdiagram. Alla fyra vyer kontrollerades vid 320–430 px.
- Alla fem CI-flöden på develop och tre PR-kontroller godkända, inklusive [Chromium och WebKit](https://github.com/mi-skimer/skidmatch/actions/runs/50747191147). Båda mobilvyerna för platsförslag granskades visuellt.
- Privat v22.4 publicerad på samma värd. Krypterade kopior före och efter återlästa, nio tabeller identiska inklusive 37 åk, 1 887 mätpunkter, register, observationer och kontokoppling. Båda sparade aktiviteterna avvisades i dubbelimporttestet. Nio privata anrop nekades utan inloggning. Återstår ägartest med fysisk iPhone, GPS-behörighet och egen inloggning. Ingen permanent drift eller produktionsmerge har gjorts.


## v22.4 – verifiering 2026-12-21
- Develop 72fb471c8bdc73c35eabf897693e32ff3aacb146: fem CI-flöden godkända. Sökbara tävlingsplatser, frivillig GPS, lokal tid och manuellt väder. Ägaracceptans av platsval och privat driftsättning återstår att verifiera.
- Därefter prioritera permanent privat drift, krypterad säkerhetskopiering och återställningsprov på separat miljö före eventuell flytt. Bevara 37 åk, kontokoppling och originaldata. Ingen produktionsmerge eller migrering. Endast dokumentation ändrad här.


## v22.4 – ägaracceptans 2026-12-21
- Ägaren rapporterar 4/4 godkända: valfri plats, datum/starttid, platsanpassat väder och rekommendation samt bevarad tidigare historik. v22.4 är godkänd funktionell referensversion.
- v23.0 prioriterar permanent privat drift oberoende av Codex, beständig lagring, automatiska krypterade säkerhetskopior och verifierad återställning i separat miljö. Bevara befintlig värd tills verifierad återställning och säker övergång; inga produktionsändringar eller nya kostnadsåtaganden utan godkännande. Förbered gemensam autentisering enligt tidigare säkerhetsgrindar.

## v23.0 – driftkandidat och återställningsprov

[Utvecklingsversion ec06e72](https://github.com/mi-skimer/skidmatch/commit/ec06e72112ddadae883580ba727b7c6b5f7f156e) och [driftinstruktion](https://github.com/mi-skimer/skidmatch/blob/ec06e72112ddadae883580ba727b7c6b5f7f156e/docs/v23.md). Den godkända v22.4-portalen på 72fb471 är fortsatt ordinarie privat testvärd. Ingen extern drift, produktionsmerge, migrering eller ny kostnad har aktiverats.

- Kall kopia i ursprungligt format och komprimerad v23-kopia med skyddad konfiguration. Båda använder AES-256-GCM. Befintligt verifieringsprogram kördes med SKIDMATCH_VERIFY_VERSION=22.4 respektive 23.0. Nio tabeller jämfördes. Två testdagar, 37 åk, 1 887 mätpunkter, originalmätningar, skidregister, kontokoppling, väder och observationer verifierades. Inga sessionsfiler eller nycklar ingår.
- Isolerad provåterställning med simulerad identitet verifierade öppning, omladdning, sparande av 12 syntetiska åk, omstart, ny inloggning och gemensam utloggning. Lokalt TLS-prov med Caddy och nio nekade anonyma anrop. Äkta ägarinloggning på en ny värd återstår.
- En Linux-värd med beständig disk, privat HTTPS och en enda skrivare är förberedd. Lokal provkörning av checkpoint, återställning, daglig kopia och månadskopia via rclone till lokal testkatalog. Upprepad körning bevarade tidigare kopior. Simulerat fel gav testlarm. Systemd-timer, larm och regler för 35 respektive 400 dagar behöver aktiveras och verifieras på godkänd separat infrastruktur.
- Vasaloppsresan äger identitet, träningsläsning och Garmin-bryggan. Skidmatch använder befintlig verifierad koppling, ägarkontroll, JWT och RLS. Samma navigation via ägarskalet. Inbäddning i ordinarie app och integration-api är avstängda på driftkandidaten. Behåll dessa spärrar tills ursprung, sessioner och utloggning är godkända.
- Nästa steg är ägarbeslut om värd, privat adress, separat lagring, återställningsnyckel och larm. Testa verklig extern återläsning och genomför en ny slutkopia under skrivstopp före godkänd växling. Undvik samtidiga skrivare och bevara nuvarande värd för återgång.
- Efter provet var samtliga nio tabeller i en ny kall kopia av ordinarie privat lagring oförändrade. Godkända lokala tester i Node (116), Deno (24 + 116), Vasaloppsresan (10), mobil Chromium och WebKit samt för lagring, identitet, väder och platsval. Alla fem CI-flöden på develop och tre PR-kontroller är godkända, inklusive [driftprov och mobiltest](https://github.com/mi-skimer/skidmatch/actions/runs/50755649104).

## v23.0 – Supabase och GitHub Pages, 2026-12-21

- Den här inriktningen ersätter förslaget om separat Linux-värd. Skidmatch develop 839aa44673967bdd3e970972d82bb6e8bfb507d8 innehåller Edge-kandidat, isolerat PostgreSQL-schema, registerläsning och krypterad återställning. Vasaloppsresan c8b01326a00a71e35c507a69621784fdcf02f619 innehåller separat Pages-bygge, sessionskontroll som SQL-utkast och mobilprov. Ordinarie index.html, main, publicerad app och båda Supabase-projekten är oförändrade.
- Vasaloppsresan äger appskal, inloggning, utloggning, åtkomstkontroll och Garmin. Skidmatch äger skidregister, testhistorik och analys. Servern verifierar aktiv session och befintlig koppling mellan kontona. Ägarkontroll och RLS krävs i privat schema. Ingen separat inloggning i Pages-kandidaten.
- Lokal PostgreSQL 17.12 gav identiska innehållskontroller för nio tabeller efter flytt och efter återställning från krypterad målbackup. Alla 37 åk och 1 887 mätpunkter bevarades med original, hastighetskurvor, väder och observationer. Identisk import gav inga dubbletter. Avvikande mål avvisades. Övrig historik i befintligt projekt hålls separat.
- Lokalt godkända prov omfattar Node 116, Deno 24 + 116, Vasaloppsresan 10 samt separat Pages-prov på mobil i Chromium och WebKit. Simulerad identitet, återkallad session, nekad åtkomst och syntetisk FIT med tolv åk testades mot isolerad databas. Verklig inloggning och Garmin i driftmiljö återstår.
- Inga nya kostnader. Free saknar testgrenar och båda kostnadsfria projektplatserna används. Behåll fungerande privat v22.4 som enda skrivare. Nästa steg är isolerat prov av Supabase-tjänster, pool och resursgränser, verifierad extern schemalagd backup, ägaracceptans och en färsk slutkopia under skrivstopp. Ingen produktionsväxling innan samtliga krav är uppfyllda.
- GitHub godkände fem flöden på develop och tre PR-kontroller, inklusive [mobil- och webbläsarprov](https://github.com/mi-skimer/skidmatch/actions/runs/50783181080). Den nya Pages- och PostgreSQL-kombinationen provades separat lokalt.

## v23.0 – lokalt prov med Supabase Edge Runtime, 2026-12-21

- Skidmatch develop aba4d773e41754b8a2ea1721b7bddc808a7e2989 stöder separat betrodd certifikatkedja för databas och backup. Den lokala körmiljön v1.83.0 fick 256 MB minne och två sekunders CPU-gräns. Okänd certifikatutfärdare nekades. Med betrodd utfärdare fungerade TLS och PostgreSQL med begränsad roll.
- Isolerat HTTP-prov med simulerad Auth, Garmin-lista, register och syntetisk FIT verifierade öppning, registersvar, import, samtidig dubbelsparning, historik, hastighetsprofiler, ändring och nekad åtkomst efter avslutad session. Två samtidiga anrop gav ett enda pass med tolv åk och 612 mätpunkter. Provdatabasen var separat från överföringsprovet med 37 åk.
- Verklig Supabase-gateway, anslutningspool, ägarinloggning och Garmin samt långa FIT-filer behöver fortfarande verifieras. Befintlig privat v22.4 är i drift. Ingen produktionsändring eller ny kostnad.
- Samtliga fem utvecklingsflöden och tre PR-kontroller godkändes för aba4d77, inklusive [webbläsarprovet](https://github.com/mi-skimer/skidmatch/actions/runs/50784974249). Edge-provet ovan kördes lokalt.

## v23.0 – Docker, säkerhetskopiering och återgång, 2026-12-21

- Skidmatch develop 2457bfaf192a7e90812a845471457b56e43ceddd och e12ddefb010e0f44aa208c3cea95634def4be8b1. Vasaloppsresans main cdfc7f39ecb3bc5a5adcd4c05d760a3f64323749 kontrollerad. Ordinarie index.html och vendor är oförändrade. Den lokala provmiljön ersätter behovet av betald testgren.
- Docker med PostgreSQL 17.12, Supabase Auth v2.199.0 och Supabase Edge Runtime v1.83.0. Syntetiska konton provade registrering, inloggning, medgivande, annat konto, tokenförnyelse och global utloggning mot riktiga lokala sessionsrader. Vasaloppsresans behörighetslista simulerades. Edge-provet omfattade FIT, fysik, dubbelsparning, kurvor och redigering. Inga produktionsanrop i dessa prov.
- Separat nätverksisolerat databasprov med nio jämförda tabeller, 37 bevarade åk och 1 887 mätpunkter. Både befintligt krypterat format och age-formatet återlästes. Fel nyckel och avkortad kopia underkändes. Återgång till en ny v22.4-minnesdatabas verifierades även efter tolv tillagda syntetiska åk och en redigering. Inga ändringar i ordinarie privat lagring.
- Privat Skidmatch har en inaktiv mall för dagliga GitHub Actions-kopior med publik mottagarnyckel, enbart krypterad artifact och 35 dagars retention. Ingen återställningsnyckel i GitHub. Separat månadskopia rekommenderas. Se docs/drift-23.md i Skidmatch för prisjämförelse, säkerhetskrav, växlingsordning och återgång.
- Lokala regressionstester godkända i Node, Deno, Chromium och WebKit samt tio Vasaloppsresan-tester. Skilj de lokala delproven från acceptans med verklig Supabase-gateway, anslutningspool, ägarinloggning, Garmin, större FIT och extern säkerhetskopia. Ingen ny server, betald gren, aktiverad backup eller produktionsväxling. Privat v22.4 är fortsatt enda skrivare.
- Senaste Skidmatch-versionen e12ddef har fem godkända GitHub-flöden och tre godkända PR-kontroller, inklusive [webbläsarprov](https://github.com/mi-skimer/skidmatch/actions/runs/50789310522). Docker-proven, återgången, granskningen med actionlint och kontroll av v22.4-kopian kördes separat lokalt.

## v23.0 – avgränsat ägarprov före installation, 2026-12-21

- Skidmatch develop 39e38ca9f1ad093303ca644c5ef5f8c8bc115df3 har separata installationsunderlag och docs/pilot-23.md. Vasaloppsresan 32e18ab40e05bdef73e6e7db0034357b8d0a9918 och f11ac5b639129d39a26166e3284e1997846add77 har separat lokal HTTPS-vy med minnessession och kontrollerade anropshuvuden. Ingen ändring av ordinarie index.html, vendor eller Pages.
- Båda Supabase-projekten kontrollerades skrivskyddat över TLS. Äldre historik är kvar. Inga nya roller, funktioner, tabeller eller driftsättningar har skapats där. Auth utan session gav 401. Verklig ägarinloggning och Garmin-hämtning återstår.
- Docker verifierade att installationsförsök stoppas vid osäker roll, saknad RLS eller omkörning. Två roller utan initial inloggning, läsrätt på begränsade objekt och inget skrivstöd för pilotklienten. Prov mot 19 syntetiska äldre åk och en skyddad kopia av 37 åk med 1 887 mätpunkter. Identisk import, register, profiler och kontrollsumma för backup godkändes.
- Lokal privat testvy verifierad i Chromium och WebKit med simulerade svar, inklusive nekad åtkomst för obehörigt konto och utloggning. Träningsdata och automatisk synk är avstängda där. Ordinarie Pages-kandidat provades separat med träning, program, navigering och simulerat Garmin-/Concept2-anrop. Den privata v22.4-portalen används fortfarande.
- Vänta på samlat ägarbeslut före ändringar i de två verkliga Supabase-projekten. Kontroll av Actions-budget och miljöbehörigheter behöver slutföras med ägaren. 35-dagarsmallen är inaktiv. Ingen extern kopia får aktiveras med privat nyckel i GitHub eller Supabase. Behåll spärr mot produktionsväxling och ordinarie publicering tills åtkomst, databevaring och extern återställning är verifierade.
- Samtliga fem utvecklingsflöden och tre PR-kontroller för 39e38ca godkändes, inklusive [webbläsarprov](https://github.com/mi-skimer/skidmatch/actions/runs/50792327251). Pilotens SQL- och rollprov samt den privata HTTPS-vyn kontrollerades separat lokalt.

## v23.0 – installerad privat läspilot, 2026-12-21

Ägaren godkände samlad pilotinstallation. Detta ersätter föregående vänteläge. Skidmatch develop 4056184 har installationsrapporten docs/installed-23.md i det privata repot. Den ordinarie appen, Pages och v22.4 använder fortsatt tidigare flöden.

- Båda Supabase-projekten har fått en ny JWT-skyddad funktion. Sessionskontroll, kontolänk, separat datakopia och begränsade läsroller är installerade. Den tillfälliga importen är stängd. Historik och kontrollsummor är avstämda.
- scripts/private-static-23.mjs exporterar fyra statiska filer från den isolerade vyn. Använd samma tre argument som private-23.mjs och en ny utdatakatalog som fjärde argument. Publicera endast på den separata ägarprivata webbplatsen. Inga användardata, privata inställningar eller nyckelfiler i utdatakatalogen.
- Lokala regressionsprov, webbläsarprov, krypterad återläsning och negativa molnprov genomförda. En verklig ägarsession behövs för att verifiera hela användarflödet, Garmin och utloggning i molnet. Extern schemalagd backup är fortsatt avstängd. Ingen produktionsväxling utan nytt beslut.

## v23.0 – verifiering efter inloggning, 2026-12-21

Skidmatch develop 412864f innehåller utökade prov och rapport. Båda pilotfunktionerna gav HTTP 200 efter ägarinloggningen. Åtkomstkontroll, registerkopplingar, profilordning och spärr mot rekommendation på för litet underlag är kontrollerade. Äldre åk ligger kvar separat och saknar mätserier. Väderleverantören svarade för prognos och historik. Lokala automatiska tester, mobilprov och krypterad återläsning lyckades.

Innan permanent växling återstår verifiering av Garmin och utloggning i verklig användarsession, separat begränsad anslutningsidentitet samt schemalagd extern backup med kostnadsspärr och återläsning. Den privata fliken finns på ägarens enhet. Automatisk träningssynk är avstängd i pilotvyn. Ingen produktionsväxling.

## v23.0 – verifierat pilotflöde och extern återläsning, 2026-12-21

Skidmatch develop 6fd9f83 sammanfattar verifieringen. Garmin och GPS svarade med HTTP 200 efter ägarinloggningen. Auth bekräftade utloggningen med HTTP 204. Pilotens 37 åk och 19 äldre åk ingick i en extern krypterad provkopia. Efter återhämtning och isolerad återläsning stämde alla 16 tabeller och 1 887 mätpunkter. Ett separat dagligt pilotjobb har schemalagts för 35 körningar. Första tidsstyrda körningen återstår.

Behåll v22.4 som enda skrivare. Innan permanent växling behövs separat nyckelförvaring, verifierad återkommande drift, begränsad anslutningsidentitet och slutavstämning av aktuell data. Beslut om produktionsväxling återstår. Ordinarie Pages och träningsflöden är oförändrade.

## v23.0 – godkänd pilot och förberedelse inför integration 2026-12-21

Skidmatch develop a871e77 innehåller separat läsidentitet, skyddad exportmetod och övergångsplan. Vasaloppsresan main cdfc7f3 har kontrollerats. scripts/check-cutover-23.sh bygger integrationskandidaten i en temporär katalog och provar både införande och återgång. Efter återgång är appfilerna identiska med main. Ordinarie webbplats, träning och synk är inte ändrade.

- Manuell extern backup och separat tidsstyrt engångsprov återlästes i nätverkslös databas. Alla 16 tabeller stämde. Det första ordinarie dagliga arkivet återstår att kontrollera. Uppföljning är planerad till 22 december 06.15 svensk tid.
- Historiken matchar den skyddade kopian. Gemensam autentisering, Garmin och utloggning är verifierade i pilotkedjan. Inga dubbletter av käll-ID eller föräldralösa resultat hittades vid ägarkontrollen. Automatiska tester av ordinarie flikar, Garmin och Concept2 använder simulerade svar. Ingen verklig produktionssynk utlöstes.
- Nästa steg är oberoende nyckelförvaring, verifiering av daglig backup och hela kedjan med den nya läsidentiteten på rätt ursprung. Behåll v22.4 som enda skrivare. Innan en skrivväxling måste begränsad skrivväg, slutavstämning och återgång med nya skrivningar verifieras. Inget växlingsbeslut ingår.
- Tillägg efter 3537c31. Skidmatch develop 6832d7c innehåller reproducerbart återgångsprov med tolv nya syntetiska FIT-åk och en redigering. Alla nio tabeller stämde efter isolerad återläsning i v22.4-format. Inga nya verkliga åk registrerades i provet. Den ordinarie skrivvägen är oförändrad.

## v23.0 – ordinarie daglig återställning verifierad 2026-12-22

Skidmatch develop d445d31 dokumenterar första ordinarie dagliga kopian. Datumfilen utan suffix hämtades från den privata arkivgrenen och återlästes i en ny nätverkslös databas. Filens och de 16 återlästa tabellernas kontrollsummor matchade körningskvittot. Ingen manuell ersättningskopia användes.

Oberoende nyckelförvaring, slutprov av åtkomst och skrivväg, färsk dataavstämning och ägarens växlingsbeslut återstår. v22.4 är fortsatt enda skrivare.

## v23.0 – avstämning mot v22.4 efter nattens kopia 2026-12-22

Skidmatch develop 8593384. Nattens ordinarie kopia var korrekt för molndatabasen men saknade ett pass som sparats i v22.4. Pilotens isolerade schema kompletterades utan överskrivning. En ny extern fil återlästes i nätverkslös databas med 70 åk totalt, 51 nyare med 2 601 punkter och 19 äldre. Alla nio källtabeller stämde. Den gamla dagsfilen behölls. Molnjobbet följer inte nya skrivningar i v22.4. Upprepa källkontrollen efter skrivstopp inför växling.

Pilotens begränsade läsanslutning är inkopplad. Obehöriga anrop nekades. Ett lyckat ägaranrop genom den uppdaterade vägen återstår. Separat skrivroll och dubblettskydd testades endast i isolerad miljö. Återgång med ytterligare 12 syntetiska FIT-åk och en redigering godkändes. 266 automatiska tester, mobilprov och reversibel appintegration godkändes. Oavhängig nyckelförvaring, slutprov på avsett ursprung och slutavstämning krävs före ägarens växlingsbeslut. v22.4 är enda skrivare. Ingen ändring av ordinarie Pages.

## v23.0 – ägaracceptans 2026-12-22
Ägaren rapporterar 4/4 godkända: testpass 21 december, samtliga 14 åk, hastighetskurvor samt skidpar och resultat. Codex rapporterar totalt 70 bevarade åk och verifierad backup/återställning. Slutlig produktionsväxling kräver fortfarande uttryckligt godkännande samt verifierade drift-, behörighets-, backup- och återgångsgrindar. Bevara v22.4 och originaldata tills säker övergång är verifierad.

## v23.0 – villkorat godkännande, produktionsväxling stoppad 2026-12-22

Ägartest 4/4 godkänt. Godkännandet gäller endast när alla drift- och säkerhetskrav är uppfyllda. Utvecklingsversionen i Skidmatch är 2484e11. Integrationskandidaten release/skidmatch-v23 (56b9db6) bygger direkt på main cd5e96b. Den har gemensam session och navigering och klarade Chromium och WebKit med simulerade svar. Den publicerade sidan kontrollerades mot oförändrad main. Ingen publicering eller aktivering av skrivning.

Förnyad återläsning av dagsfil och kompletterat arkiv godkänd. Samtliga 70 åk stämmer vid avstämningen. Ägaranrop genom den begränsade läsaren har lyckats. 266 automatiska tester godkända. I isolerad miljö provades även Garmin-sökning med simulerat svar, FIT-tolkning, biljettkontroll, sparande, dubblettskydd och återgång med nya åk. Inga dubbletter eller föräldralösa resultat hittades vid träningskontrollen.

Oberoende nyckelförvaring och återläsning med reservnyckeln är inte verifierade. Säkra fortsatt backupdrift, separat skrivväg och slutprov med rätt webbursprung före växling. Gör om källavstämningen vid skrivstopp. Behåll v22.4 och originaldatabasen.

### Förnyat säkerhetsprov 2026-12-22

Skidmatch develop 63eba92. Samtliga 70 befintliga åk hade oförändrade kontrollsummor före och efter provet. Två samtidiga skrivningar från begränsade anslutningar gav en import i isolerad miljö. Återgång med nya teståk lyckades. Alla 266 automatiska tester samt separata drift- och webbläsarprov godkändes.

Återläsning med en tillfällig nyckelkopia fungerade. Ägarens separat förvarade kopia återstår att verifiera. Skrivprovet använde simulerad aktivitetskälla. Permanent skrivväg med rätt webbursprung, fortsatt backupdrift och slutavstämning under skrivstopp återstår. Ingen produktionsväxling. v22.4 är kvar.

Utökat prov 2026-12-22 i Skidmatch develop e2b9c78. HTTP-hanteraren nekade fyra otillåtna fall före databasanslutning. Samtidig import och återgång godkändes med båda testunderlagen. Webbursprunget angavs i testanropen och externa tjänster simulerades. Verifiering från den riktiga webbplatsen återstår. Samtliga 70 åk stämmer fortfarande.

### Ägarens återställningsprov 2026-12-22

Återläsning med ägarens nedladdade nyckelkopia bekräftad av servern. Alla 16 tabeller och 70 åk stämde i isolerad miljö. Engångstjänsten är stängd. Separat förvaring behöver bekräftas av ägaren. Kontroll av permanent skrivväg från rätt webbplats, fortsatt backupdrift och slutavstämning under skrivstopp kvarstår före produktionsväxling.

### Driftkontroll 2026-12-22 efter ägarens bekräftelse

Nyckelfil och lösenord förvaras separat enligt ägaren. Nyckelprovet är slutfört. Skidmatch develop e5b6e60. Båda arkiven återlästes på nytt. Samtliga 70 befintliga åk och innehållsdigest för 16 tabeller stämde före och efter isolerat skrivprov. 266 automatiska tester samt separata driftprov godkändes. Gatewaykod, begränsad skrivaranslutning, samtidiga anrop och återgång är provade isolerat med simulerade externa svar.

Ingen produktionsväxling. Den aktiva gatewayen nekar webbplatsens ursprung med HTTP 403. Separat skrivroll och skrivfunktion saknas i drift. Nästa steg är att etablera separat skrivväg, prova den med riktig ägarsession och avskilda testdata på rätt ursprung samt säkra fortsatt automatisk backup efter den 25 januari 2027. Skrivstopp och ny avstämning görs först vid slutväxlingen. v22.4 är enda skrivare. Publicerad HTML motsvarar cd5e96b. Framåt- och bakåtändring verifierades mot samma version i en tillfällig katalog.

### Installerad gateway och spärrad skrivfunktion 2026-12-22

Skidmatch develop 9534566. Tidigare HTTP 403 för ordinarie webbursprung är avhjälpt. Både pilotens och ordinarie sidans förfrågningar med OPTIONS godkändes och främmande ursprung nekades. Piloten går fortsatt till läsaren. Separat skrivfunktion och begränsad roll är installerade med spärr i databasen. Det skarpa, skrivskyddade anslutningsprovet godkändes. Spärr, samtidighet och återgång har provats med isolerade data. Samtliga 70 åk stämmer. Alla 266 automatiska tester godkändes.

Befintlig daglig krypterad backup är aktiv utan slutdatum. Båda tidigare arkiven återlästes på nytt. Kontrollera löpande kvitton och lagringsutrymme. Den lokala v22.4-källan måste fortfarande skyddas separat.

Fristående skidmatch-kontroll-23.html läser endast konto och register via befintlig inloggning. Webbläsartest med simulerade svar godkänt. Autentiserat ägarprov på ordinarie ursprung och slutavstämning under skrivstopp kvarstår före växling. Ingen ändring av startsidan. v22.4 är enda skrivare.

### Fristående ägarkontroll på Pages 2026-12-22

Publicering ab99044 lade enbart till skidmatch-kontroll-23.html på main efter kontroll av cd5e96b, integration 162e956 och Skidmatch develop 9534566. Kontrollsidan, ordinarie startsida och befintligt Supabase-bibliotek hämtades med HTTP 200 och jämfördes byte för byte. Utloggat webbläsarprov med de hämtade filerna gav inloggningsuppmaning utan POST. Skrivspärren är aktiv, alla 70 åk stämmer mot det verifierade arkivet och schemat är fortsatt aktivt utan slutdatum.

Invänta resultatet av ägarens inloggningstest. Ta därefter bort endast kontrollsidan från Pages, verifiera borttagningen och bygg om kandidaten mot aktuell main inför slutavstämning och villkorad växling.

## Skidmatch v23.0 i produktion 2026-12-22

Denna status ersätter tidigare väntelägen. Ägaren godkände konto- och registerkontrollen på ordinarie webbplats. Kontrollsidan togs bort i bb932fe och gav därefter 404. Vasaloppsresan 822e3b3 aktiverar Skidmatch med gemensam inloggning. De publicerade filerna matchade den testade versionen. Den gamla tjänsten v22.4 är stoppad och originaldata är bevarade. Den nya begränsade skrivaren är aktiverad.

Efter skrivstopp verifierades den krypterade slutkopian genom återläsning i en nätverkslös databas. Alla 16 tabeller och 70 befintliga åk stämde före och efter växlingen. Daglig backup är aktiv utan slutdatum. Kontrollera nästa körningskvitto. 266 automatiska tester och separata driftprov godkändes. Sparande, samtidiga dubbelimporter och återgång med nya åk provades isolerat. Inga teståk skapades i produktion.

Vid återgång ska skrivning först spärras, nya data säkras och avstämmas och endast en skrivare aktiveras. Se driftanvisningarna i Skidmatch docs/installed-23.md.

## Äldre delsträckor · utvecklingsprov 2026-12-22

Skidmatch develop 870ec58. Säkerhetskopiering och återläsning verifierade före arbetet. Kandidaten visar äldre pass utan att duplicera originalen, jämför relativa index inom pass med gemensamt referenspar och håller medelfarter för delsträckor skilda från FIT-kurvor. Testad med ägaravgränsning i isolerad databas och syntetiska webbläsarprov i Chromium och WebKit. Sätt LEGACY_TEST=1 för extra kontroll i tests/review-21.mjs.

Produktionsmigreringen nekades av den automatiska godkännandekontrollen i väntan på uttryckligt tillstånd för en separat läsvy. Ingen publicering. Ordinarie webbplats, skrivfunktion och originalmätningar är oförändrade.

### Uppdatering av historik

Skidmatch develop 46aaf8a stöder varvtider och separata fartkurvor i den ägarbegränsade historiken. Läsvyn har godkänts och installerats. Kandidaten klarade Chromium och WebKit med syntetiska data. Datakorrigeringen och importen av fartprover nekades vid godkännandegranskningen. Kontrollera import och återläsning före publicering. Webbplatsen och skrivfunktionen är oförändrade.

## Äldre glidtest i Skidmatch v23

Skidmatch 46aaf8a och skrivfunktion version 4. Historik och Skidhistorik visar fartkurvor och delindex för äldre pass. Inför loppet visar historiska riktmärken när underlaget medger det. Väder är en uppskattning för testbanan. Manuell tidtagning och beräknad fart redovisas separat. Verifierat med isolerad återläsning samt syntetiska tester i Chromium och WebKit. Vid visningsfel kan föregående skidmatch21.mjs från 9e7f50a användas med samma tjänst. Behåll mätningarna.

### Gemensamma GPS-markeringar

Skidmatch v23 använder separata GPS-beräkningar när alla åk i ett äldre pass har samma A–B och B–C. Öppna skidparet i Historik för att se manuella originaltider och markeringen B. Skidhistorik och Inför loppet använder samma delindex. Blandade pass ger inget riktmärke. Skrivfunktion version 4 är oförändrad. Webbmodulen från bc2bb5f kan återställas separat utan dataförlust. Båda kopiorna före och efter ändringen verifierades i isolerad PostgreSQL.

## Testbackar i Skidmatch v23

Skrivfunktion version 5 lägger till ägarens sparade GPS-banor. Välj Testbackar, Skapa ny testbacke, datum och Hämta från Garmin. Välj starttid och kontrollera tre manuella LAP-markeringar i ordningen A, B, C. En uppackad FIT-fil kan också analyseras lokalt. Godkänn och spara banan, välj sedan Hitta glidtester i Glidtest. Importen kräver minst två kompletta passager på en registrerad bana. Kontrollera alltid skidpar före lagring.

Kartan ritas lokalt med norr uppåt. Endast ett aktivt klick öppnar en extern OpenStreetMap-länk med vald punkt. Väder hämtas med avrundad position vid B. Behåll GPS-uppgifter och aktivitetsspår utanför Git. Vid återgång fungerar webbmodulen från c1ad23e med version 5. Radera inga banor eller mätningar.

## Gemensam FIT-historik

Arkiverade pass med verifierad fysikanalys använder samma vyer för GI22.0, utveckling, fartkurvor, väder och skidhistorik som ordinarie tester. Vid lika täckning prioriteras ett referenspar som finns i fler arkiverade FIT-pass. Välj referens manuellt vid behov. Jämförelser hålls isär per bana, åkare, stil och modell. Blockordning och saknad preparering begränsar rekommendationerna. Manuell tid och GPS-tid visas under respektive skidpar. Återgång till webbmodulen från b73a673 kräver ingen ändring av mätdata. Skrivfunktion version 5 kvarstår.

## Jämförelse mellan testbackar

Skidhistorik visar samma skidpar mot samma referens i flera backar när åkare, stil och modellversion är gemensamma. Varje GI och standardfel beräknas inom respektive pass. Minst tre giltiga åk per par krävs. Behåll de banspecifika diagrammen och tolka skillnader med hänsyn till preparering, spår och väder. Råtider slås aldrig ihop. Vid återgång fungerar webbversion d703e09 utan att ändra några mätningar.

## 2026-12-29 – Garmin-sökning för skejt (utveckling)

Skidmatch develop `131df0a589ca563151c6598c9a00e6f262bd93aa` utgår från `76f8965`. Jämförd med Vasaloppsresan main `41337e6`, integration `a08f844` och den driftsatta sökfunktionen. Garmin-bryggan skickar activityType.typeKey som type. Vasaloppsresan känner igen skate_skiing_ws men Skidmatch uteslöt typen efter lokal datumkontroll och före FIT-hämtning. Både glidtest och banlistning använder nu den utökade listan. Ingen ändring av autentisering, dubblettkontroll, A/B/C, avstånd, toleranser eller fysik.

GPS-bryggan kan ge ett valfritt reason för hämtning/validering, tolkning, GPS-underlag, analys eller otillräckliga åk. Sökningen hanterar äldre svar och anger även när avståndskontrollen stoppar ett test. Ingen automatisk lagring.

Lokalt godkända tester omfattar 126 JS-tester i både Node och Deno, 29 TS-tester, 10 värdtester, isolerade behörighetsprov och Pages-kandidat i Chromium och WebKit. Återspelning med verkliga synkfält och simulerad GPS-tjänst gav filtered före rättningen och ett anrop efteråt. Originalspår och autentiserad FIT-hämtning återstår att verifiera utan lagring. Ingen produktionsändring. Före lansering ska GPS-brygga, writer och gränssnitt granskas mot då aktuell produktion och provas tillsammans.

### 2026-12-29 – Kontroll med originalfil efter filterrättningen

Skidmatch `131df0a` verifierad lokalt med ett verkligt Garmin-original och registrerade A/B/C-punkter. ZIP och FIT klarade integritetskontrollen. Lokal tid, distans och skejt stämde med synkposten. Reservimport och GPS-brygga med simulerad nätverkstransport gav samma unika bana och samma antal kompletta passager för manuell granskning. En passage visar inte om åkaren gled eller arbetade aktivt. Ingen lagring eller ändring av toleranser, konton eller produktion. Autentiserad hämtning direkt från Garmin återstår att kontrollera vid driftsättning.

### Produktionskontroll 2026-12-29

Publicerad i Vasaloppsresan main 5c59c97. Pages-modulen jämförd byte för byte med testad kandidat. GPS v2 och writer v7 är aktiva, nedläst kod stämmer och båda nekade anrop utan JWT med HTTP 401. Ingen import vid kontrollen. Verifiera direkt Garmin-hämtning vid nästa ägarinloggade sökning. Återställningsbas för klienten är 41337e6 och för serverkoden 76f8965 med tidigare produktionskonfiguration.
