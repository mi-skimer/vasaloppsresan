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


## v20.3 – ägartest och produktionsgrind inför v21.0
- Skidmatch develop b11229311ee0fbee66ad5c1a7462236c69b1b715. Ägaren rapporterar v20.1 12/12 och v20.2 9/12. I v20.3 fungerar appväxling och omladdning utan ny inloggning. Gemensam kontokoppling och historik tidigare verifierade i testmiljön.
- Ägaren rapporterar att utloggning saknas i gränssnittet. Nätverksåterhämtning, begriplig rekommendation och gemensam utloggning ej godkända eller ej verifierade. Permanent adress och produktionsintegration ej verifierade.
- v21.0: synlig utloggning i gemensamt appskal, serveråterkallelse, kontobyte, nätverksåterhämtning, beständig privat drift, verifierad databevaring och återställningsplan. Granska aktuell main i båda projekt. Ingen produktionsmerge eller migrering innan säkerhets- och acceptansgrindar är uppfyllda. Dokumentationsuppdatering innebär ingen appändring.


## Skidmatch v22.0 – verifiering 2026-12-20
- Develop 9c3ce5a49f687e53ce5c3d50789849569b0c1bd6: samtliga fem GitHub Actions-flöden godkända. Se docs/v22.md. GI22.0, medelkurvor, historik, observationer och timväder i privat testversion. Ägaren har tidigare rapporterat fungerande GPS-baserad import i v21.3.
- Syntetisk känslighetsvalidering visar att ingångsfel kan försämra normalisering; abc-physics-v1 behålls. Ingen extern modellvalidering eller driftkorrigering. Timväder är uppskattat, inte snöytans tillstånd.
- Privat publicering, faktisk historikbevaring och autentiserat mobilsluttest återstår att verifiera. Tidigare sessions- och produktionsgrindar kvarstår. Ingen produktionsmerge eller migrering. Denna uppdatering ändrar endast dokumentation.


## v22.0 – ägaracceptans 2026-12-20
- Ägaren bekräftar privat v22.0 med Vasaloppsverifiering och bevarad historik. Ägartest 5/10: båda tidigare testtillfällena, medelkurvor, individuella kurvor och helskärm godkända.
- Återstående förbättringar: begripligt glidindex med högre som bättre, utveckling under pass, individuell historik och väderprofil, observationer om sugmotstånd samt begriplig rekommendation. Exakta felorsaker ännu ej fastställda.
- v22.1 ska förbättra dessa fem områden samlat, utan regression i godkända funktioner. Säkerhetskopiera befintlig privat lagring före uppdatering; använd samma privata värd. Permanent drift och återställningsprov återstår. Ingen produktionsmerge eller migrering. Endast dokumentation ändrad här.


## v22.1 – kontroll 2026-12-20
- Develop a230e63b830964ab0a6d0913f7c3f67793d0034c: fem CI-flöden godkända. Ägaracceptans och privat driftsättning av denna version återstår att verifiera.
- Ägaren önskar automatisk väderkoppling från FIT-tidsstämplar även för äldre sparade test. Återanvänd sparade åktider och vid behov ägarauktoriserad läsning av ursprunglig Garmin-aktivitet, utan dubbelimport eller ändring av originalmätning. Saknade eller tvetydiga tider kräver manuell reservväg. Bevara manuellt angiven temperatur och skilj uppskattat timväder från mätning. Ingen produktionsändring.


## v22.1 – ägaracceptans 2026-12-20
- Ägaren rapporterar 4/7 godkända: 37 glidåk bevarade, kurvor/helskärm, utveckling under pass och observationer. Skidhistorik, glidindex och rekommendation behöver förtydligas. Skärmbild visar privat skidhistorik med två jämförbara dagar för Fischer D13 mot Stak Allround.
- v22.2: slutsats först, tydliga separata skid- och referensval, numeriska index och datum/temperatur, begriplig osäkerhet och skillnad mellan testkandidater och tävlingsval. Automatisk väderkomplettering från sparade FIT-tider eller auktoriserad Garmin-återläsning. Bevara godkända funktioner, originaldata och privat värd. Ingen produktionsändring.


## v22.2 – verifiering 2026-12-21
- Develop b9241efe2c5c610c8d0cff136609a58a43262dd6: fem CI-flöden godkända. Ändringar i skidhistorik, testkandidater och automatisk väderkomplettering. Privat driftsättning, faktisk väderkomplettering och bevarande av 37 åk ska verifieras i ägartest. Ingen produktionsmerge eller migrering. Dokumentationsuppdatering enbart.


## v22.2 – ägaracceptans 2026-12-21
- Ägartest 5/6: 37 åk, glidindex, skidhistorik, jämförelse mellan skidpar och automatisk väderhämtning godkända. Rekommendationen behöver förtydligas.
- v22.3: Inför loppet ska börja med plats, datum och starttid, därefter förväntade förhållanden, rangordnat första- och andrahandsval baserat på mest relevanta jämförbara tester, sedan osäkerhet och underlag. Preliminära val vid svagt stöd; ingen fabricerad rangordning när jämförbara data saknas. Senaste testet får inte förväxlas med tävlingsval. Bevara godkända funktioner och privat lagring. Ingen produktionsändring.


## v22.3 – verifiering 2026-12-21
- Develop 5b4237a7e0cc8fd89716bbbf9b154a24ca910abf: samtliga fem CI-flöden godkända. Resultat först i mobilvyerna och väderstyrda skidval inför loppet. Ägarens önskemål: mindre text, visuella nyckeltal och diagram, detaljer vid behov.
- Ägartest ska verifiera plats/tid före rekommendation, första- och andrahandsval, begriplig osäkerhet, mobilvyer samt bevarande av 37 åk. Privat driftsättning och permanent lagring återstår att verifiera. Ingen produktionsmerge eller migrering. Endast dokumentation ändrad här.


## v22.3 – ägaracceptans 2026-12-21
- Ägartest 7/8 godkända inklusive mobilvyer, första-/andrahandsval, anpassad rekommendation, osäkerhet och 37 bevarade åk. Platsval behöver stödja valfri tävlingsplats, inte bara fördefinierade orter.
- Nästa steg: sökbar ort/anläggning/adress, verifierat koordinatval, frivillig aktuell position, sparade platser, korrekt lokal tidszon och väderprognos; manuell reservväg när prognos saknas. Bevara godkända funktioner och privat lagring. Permanent drift och återställningsprov kvarstår. Ingen produktionsändring.


## v22.4 – verifiering 2026-12-21
- Develop 72fb471c8bdc73c35eabf897693e32ff3aacb146: fem CI-flöden godkända. Sökbara tävlingsplatser, frivillig GPS, lokal tid och manuellt väder. Ägaracceptans av platsval och privat driftsättning återstår att verifiera.
- Därefter prioritera permanent privat drift, krypterad säkerhetskopiering och återställningsprov på separat miljö före eventuell flytt. Bevara 37 åk, kontokoppling och originaldata. Ingen produktionsmerge eller migrering. Endast dokumentation ändrad här.


## v22.4 – ägaracceptans 2026-12-21
- Ägaren rapporterar 4/4 godkända: valfri plats, datum/starttid, platsanpassat väder och rekommendation samt bevarad tidigare historik. v22.4 är godkänd funktionell referensversion.
- v23.0 prioriterar permanent privat drift oberoende av Codex, beständig lagring, automatiska krypterade säkerhetskopior och verifierad återställning i separat miljö. Bevara befintlig värd tills verifierad återställning och säker övergång; inga produktionsändringar eller nya kostnadsåtaganden utan godkännande. Förbered gemensam autentisering enligt tidigare säkerhetsgrindar.


## v23.0 – ägaracceptans 2026-12-22
Ägaren rapporterar 4/4 godkända: testpass 21 december, samtliga 14 åk, hastighetskurvor samt skidpar och resultat. Codex rapporterar totalt 70 bevarade åk och verifierad backup/återställning. Slutlig produktionsväxling kräver fortfarande uttryckligt godkännande samt verifierade drift-, behörighets-, backup- och återgångsgrindar. Bevara v22.4 och originaldata tills säker övergång är verifierad.

## Skidmatch v23.0 i produktion 2026-12-22

Denna status ersätter tidigare väntelägen. Ägaren godkände konto- och registerkontrollen på ordinarie webbplats. Kontrollsidan togs bort i bb932fe och gav därefter 404. Vasaloppsresan 822e3b3 aktiverar Skidmatch med gemensam inloggning. De publicerade filerna matchade den testade versionen. Den gamla tjänsten v22.4 är stoppad och originaldata är bevarade. Den nya begränsade skrivaren är aktiverad.

Efter skrivstopp verifierades den krypterade slutkopian genom återläsning i en nätverkslös databas. Alla 16 tabeller och 70 befintliga åk stämde före och efter växlingen. Daglig backup är aktiv utan slutdatum. Kontrollera nästa körningskvitto. 266 automatiska tester och separata driftprov godkändes. Sparande, samtidiga dubbelimporter och återgång med nya åk provades isolerat. Inga teståk skapades i produktion.

Vid återgång ska skrivning först spärras, nya data säkras och avstämmas och endast en skrivare aktiveras. Se driftanvisningarna i Skidmatch docs/installed-23.md.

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


## Vasaloppsresan etapp 1 – daglig användning, 2026-12-22

- Separat utvecklingsgren `test/vasaloppsresan-etapp1`, bas 51d091a054f1056e99def8ec196db168957d4d73, verifierad kod- och testcommit 7a302c946f79cc359c06cf6600ba116f0de4cb48. Vasaloppsresan 3.4.0: korrekta ISO-veckor för nya pass, aktuell programvecka först, historik och kommande veckor i utfällbara grupper, kompakt navigering med Mer samt tydligare Garmin/Concept2-status. Befintliga pass behåller separat programvecka och träningsdatum. Daterade pass skiljs från ej daterade programförslag. Ordinarie synkmotor, kontobyte, utloggning, behörighetskontroll och Skidmatch-modulens anrop är oförändrade. Inga schema-, server-, behörighets- eller Skidmatch-moduländringar.
- Ägaren godkände uttryckligen publicering av endast en isolerad testfil och denna dokumentationsuppdatering efter godkända automatiska tester. `vasaloppsresan-etapp1-test.html` använder enbart fiktiva data i sidans minne, ingen produktionsautentisering, verklig import eller Skidmatch-lagring; nätverksanslutningar spärras. Testversionen ska inte användas för verkliga träningsresultat. Ordinarie index.html har blob e5c82f9e45e0b75002d8de19b78348d54f3d55d6 och ändras inte vid denna publicering.
- GitHub Actions run 51150059044: Chromium och WebKit båda godkända, per jobb 7/7 nya Node-tester, 10/10 äldre v14.2-regressionstester och 12/12 isolerade webbläsartester. Verifierat bl.a. vecka 52/53/1, nya pass, historik, syntetisk återupprepning utan dubbelregistrering, flikbyten, kontobyte, nekad åtkomst, utloggning, Skidmatch-integrationens livscykel med simulerad modul, återhämtningsnavigationens URL (inte innehållet på verklig återhämtningssida), synkstatus, mobil och desktop samt demots isolering. WebKit är inte ett fysiskt iOS/Safari- eller autentiserat sluttest. Lokalt webbläsartest kunde inte starta; CI användes. Tidigare testfixturfel åtgärdade. Ingen riktig användardata eller extern import ingår i testkörningen.
- Testlänk efter Pages-publicering: https://mi-skimer.github.io/vasaloppsresan/vasaloppsresan-etapp1-test.html . Kvar före produktionsmerge: ägarens acceptanstest, riktig autentiserad läskontroll av Vasaloppsresan/Skidmatch, automatisk import utan dubbelräkning, mobil/Safari, aktuell main-diff, godkännande av produktionsbyte och verifierad Pages-publicering. Vid appåtergång används aktuell produktionscommit (före merge); bevara alla sparade data. Ingen produktionsmerge eller databasändring i etapp 1.


## Vasaloppsresan etapp 1 – sluttest och produktionsbeslut, 2026-12-22

- Ägaren godkände demo 3.4.0 i iPhone/Safari och uttryckligen produktionssättning efter godkända tester. Kodkandidaten är fortsatt exakt blob `229f898cefc20a47dd24028bc41d88118c0be80a` (CI-commit 7a302c946f79cc359c06cf6600ba116f0de4cb48; run 51150059044, 58/58 testexekveringar). Kontobyte, nekad åtkomst och utloggning verifierade isolerat med simulerade sessioner; verkligt sluttest utfördes med en redan godkänd session utan utloggning eller ändring av konto.
- Ägaren godkände även det tidsbegränsade skrivskyddade autenticeringstestet. Commit 4188900ae4325b0a872ed8cbf7ae6743144883cc (Pages-run 51154864172) tillförde endast den temporära filen. 17 spärr-/tillåtelsekontroller godkända. Ingen verklig import i läsvyn; träningspass lästes med befintliga RLS/behörighetskontroller, lokala träningscacheändringar isolerades i minne. Riktiga data i vecka 52, datum för nytt pass (utan sparning), Min utveckling, Min profil, Träningsprogram, Träningskompisar och återgång till startsidan verifierade. Återhämtningsmenyn kontrollerad, innehållet på återhämtningssidan ej ändrat eller belastningstestat.
- Skidmatchs riktiga register och historik synligt verifierade både i 3.3.4 och i skrivskyddad 3.4.0. Mer-menyn förblir funktionell utan att stänga Skidmatch. Utvecklingskandidaten ändrar inte modulen, skidmatch-bryggan, autentisering, synkmotor eller serverfunktioner. Inga nya skidhistorikposter skapades. Stängd shadow DOM gör textavläsning ofullständig; visuell kontroll användes.
- Verklig automatisk Garmin/Concept2-omkörning efter sex timmars spärr verifierad via serverns senaste lyckade körning den 22 december 2026. Inga nya pass eller granskningsposter, inga dubbla käll-ID:n, dubbla resultatkopplingar, dubbla passkällor eller föräldralösa resultat. Före-/efterkontroller av tränings- och resultatrader inklusive kontrollsummor samt totalsummor matchade exakt. Ingen testdata skrevs i produktionsdatabas.
- Produktionsbeslut: applicera endast det CI-verifierade indexet, testfiler/workflow och denna samordningsuppdatering mot färsk main. Ta samtidigt bort temporär skrivskyddad testsida. Behåll den fiktiva demofilen. Skidmatch-modulens blob 0206183de124a4114c903a9d4485df144a3f2bee ska förbli oförändrad. Vid återställning: återställ endast index.html till blob e5c82f9e45e0b75002d8de19b78348d54f3d55d6 från 0e3039b95fa916edc1fd43515ae4a18e00735aeb i en ny commit; radera eller återställ aldrig verkliga data. Slutlig Pages-verifiering och läsande efterkontroll efter publicering dokumenteras separat.
- Nästa etapp: Min utveckling och Min återhämtning förbättras i separat utvecklingsgren/testfil, utan ändring av Skidmatch, befintliga beräkningsmodeller, dataskydd eller lagrade träningsdata. Ingen direkt produktionspublicering av etapp 3.

### Publiceringsverifiering 2026-12-22 – etapp 1 slutförd

- Produktionscommit `7144de1d908d90d9dbf55aae46256a3bbbf26605` med godkänd GitHub Pages-run 51155662022. Ordinarie webbplats öppnad med verklig inloggning: version 3.4.0 och vecka 52 verifierade. Skidmatchs historik visas med samma riktiga data. Automatisk Garmin/Concept2 visar korrekt att ingen ny kontroll görs inom ordinarie intervall. Efterkontroll med SELECT: identiska tränings- och resultatrader, summor och kontrollsummor före och efter release, inga dubbla käll-ID:n, dubbla resultatkopplingar eller föräldralösa resultat. Tillfällig läsfil borttagen från main; fiktiv demo kvar. Ingen databas-, behörighets-, Edge Function- eller Skidmatch-ändring.
- Versionsläget är Vasaloppsresan 3.4.0 i produktion. Fortsatt utveckling i etapp 3 utgår från senaste main; separata testfiler/gren, fiktiva data i demo, samma säkerhets- och regressionskrav.


## Etapp 3 – samordningsstatus 2026-12-22 (ej produktion)

- Separat gren `test/vasaloppsresan-etapp3`, senaste CI-kandidat `832ad9a309949b45ce054e93bc5d415a6fd24377`, med Vasaloppsresan 3.5.0-test samt återhämtning 4.9.0-test. Min utveckling: parvisa staplar för planerat/genomfört, exakt värde och extra tid samt nya nyckeltal. Återhämtning: Daglig översikt, Period & trender och Djupare analys. Alla äldre paneler, modeller och privata säkerhetsgränser kvar, återhämtningens inline-JavaScript exakt identiskt med produktion. Ingen ändring av Skidmatch, befintlig träningssynk, autentisering, RLS, Edge Functions eller databaser.
- Första CI-run 51157431129 fann horisontell överbredd i återhämtning på mobil, korrigerad responsiv layout. Ny CI-run 51158175652 godkänd i Chromium och WebKit: 21/21 Node-tester och 15/15 isolerade webbläsartester per motor (72/72 exekveringar), inklusive alla etapp 1-regressioner samt två fiktiva demovyer med blockerad nätverksåtkomst. Testerna innehåller ingen verklig tränings- eller hälsohistorik. Fysisk iPhone/Safari och verklig autentiserad etapp 3-kontroll återstår.
- Produktionsversionen förblir 3.4.0/återhämtning 4.8.1. Demofilerna ligger i utvecklingsgrenen och publiceras endast efter ägarens särskilda godkännande. Läs denna status och aktuell kod före vidare arbete. Ingen produktionsmerge för etapp 3.


## Etapp 3 – separat acceptansdemo, 2026-12-22

- Ägaren gav klartecken att ta nästa steg efter godkända 72/72 tester: publicera endast de två isolerade demofilerna så att iPhone/Safari kan provas. Kandidat 832ad9a309949b45ce054e93bc5d415a6fd24377, GitHub Actions run 51158175652, båda motorerna godkända. Exakt verifierade demoblobbar: träningsdemo `89412c2689b2f51e986af78d5315de045f81315c`, återhämtningsdemo `0c5b7ca915f04147c74d6919c706f34374de31d1`. Båda använder fiktiva data och CSP med `connect-src 'none'`; ingen autentisering, verklig lagring eller import. Testlänkar efter Pages-publicering: https://mi-skimer.github.io/vasaloppsresan/vasaloppsresan-etapp3-test.html och https://mi-skimer.github.io/vasaloppsresan/vasaloppsresan-etapp3-aterhamtning-test.html.
- Ordinarie index.html (blob `229f898cefc20a47dd24028bc41d88118c0be80a`), aterhamtning.html (blob `0216414356d9c30b414ee671c5615db2c4f37ffd`) och skidmatch21.mjs (blob `0206183de124a4114c903a9d4485df144a3f2bee`) ska förbli exakt oförändrade. Inga ändringar på servern, i databaser eller autentisering. Nästa steg: ägarens fysiska mobilacceptans, verklig autentiserad och skrivskyddad slutkontroll med separat godkännande, granska färsk diff innan produktionsbeslut. Återställning av demo: ta bort enbart de två demofilerna i ny commit, bevara samtliga produktionsfiler och data.

### Verifierad Pages-publicering

- Publiceringscommit `f3d97cfcb7f1b62f1962a103ae2a4b74f5702742`, Pages-run 51162391666 slutförd med success. Båda adresser öppnade och synliga i Chrome: träningsdemo 3.5.0-test visar fiktiva träningsdata, Min utveckling och jämförelsestaplar; återhämtningsdemo 4.9.0-test visar fiktiv historik, tre navigationsdelar och fungerande 7-dagarsfilter. Några djupanalysområden saknar fiktiva passdetaljer, visar därför väntetext eller tomma tabeller; ingen verklig hämtning sker. Samtliga tre ordinarie produktionsblobbar och båda testblobbar matchade exakt efter publiceringscommit. Fysiskt Safari/iPhone-ägartest och autentiserad etapp 3-slutkontroll återstår; produktion inte uppdaterad.


### Kompakt återhämtningsdemo efter ägarfeedback – 2026-12-22

- Nyckeltalskort i återhämtningsvyn visas nu i två kolumner på skärmbredder 320–720 px, med mindre mellanrum och radbrytning utan kapning. En kolumn under 320 px; desktop, diagram och tabeller behåller tidigare layout. Samma rena CSS-ändring i separat kandidat och fiktiv demo. Ingen ändring av JavaScript, autentisering, datalagring, beräkningar eller Skidmatch.
- Grencommit `817572e54bae8369aae62a53133188db54835188`, [CI-run 51165167602](https://github.com/mi-skimer/vasaloppsresan/actions/runs/51165167602): 21/21 Node- och 16/16 webbläsartester godkända i vardera Chromium och WebKit (74/74 testkörningar). Nytt regressionstest bekräftar två kolumner och frånvaro av överbredd vid 320/375/390/430 px, desktoplayout vid 1366 px, i både privat kandidat med syntetisk indata och fiktiv demo.
- Endast återhämtningsdemofilen (ny blob `e50dc59bf45e4130796a4b938afdaf3b669ca0d4`) och denna samordning uppdateras på main. Träningsdemot och de tre ordinarie produktionsblobbarna lämnas exakt oförändrade. Ägarens fysiska iPhone/Safari-kontroll av den kompakta layouten och autentiserad, skrivskyddad etapp 3-slutkontroll återstår inför produktion.


### Etapp 3 – ägaracceptans och tillfälligt skrivskyddat sluttest, 2026-12-22

- Ägaren bekräftar iPhone/Safari och kompakt kortlayout godkänd samt godkänner uttryckligen tillfälliga autentiserade läsvyer och release först efter godkända tester. CI-run 51165167602 (74/74) och publicerad fiktiv demo (Pages-run 51165625109) verifierade.
- Två tillfälliga filer: vasaloppsresan-etapp3-lasprov.html och vasaloppsresan-etapp3-aterhamtning-lasprov.html. Ordinarie sessions- och behörighetskontroller/RLS ligger kvar; läsvyn använder befintlig inloggning och isolerad träningscache. Fetch-spärr mot mutationer/import och externa anrop, 40/40 isolerade nätverkskontroller godkända. Återhämtningens läsvy hämtar enbart den befintliga ägaravgränsade STABLE snapshot-funktionen samt sparade pass, inte Garmin/Concept2; delar som kräver extern intervallhämtning begränsas uttryckligen i läsvyn. Skidmatch endast tidigare verifierade läsåtgärder. Inga verkliga uppgifter i GitHub. Testfilerna tas bort efter sluttest; produktionsfiler/Skidmatch oförändrade.


## Etapp 3 – produktionsbeslut, 2026-12-22

- Ägaren har godkänt iPhone/Safari, kompakt kortlayout och produktionssättning efter godkända tester. Autentiserad skrivskyddad kontroll via commit 7513cea1d555f2541f8124ea7f33e388808013d4, Pages-run 51170086197: Min utveckling visar parvisa staplar och exakt tabell i 4/8/säsongsperiod, träningsdagar och aktuell vecka 52; Skidmatchs riktiga historik öppnas och program-/träningsflik fungerar. Återhämtning visar sparad historik, alla tre ankare, sju nyckeltal och nio periodkort, 7-dagarsfilter, diagram och detaljerade analystabeller. Inga verkliga skrivningar eller importanrop; Concept2-extern hämtning avsiktligt spärrad. Session återanvändes; kontobyte, nekad åtkomst och utloggning verifierade isolerat, ej i användarens riktiga session. 40/40 isolerade nätverksspärrtester godkända. Alla sex granskade tabeller identiska före/efter läsprov, inklusive träning/hälsa; inga dubbla käll-ID:n, dubbla resultatkopplingar eller föräldralösa resultat. Skidmatchs mätdata/register/fartprover har kontrollsummor för efterkontroll.
- Slutkandidat `8f4362c8b74ef0d252e7d7811e4803116c7a474e`: **Vasaloppsresan 3.5.0 och privat återhämtning 4.9.0**. [CI-run 51172401172](https://github.com/mi-skimer/vasaloppsresan/actions/runs/51172401172) godkänd i båda motorerna, 21/21 Node och 16/16 webbläsartester per motor, totalt 74/74. Föregående körning 51170246397 godkänd i Chromium men fastnade i WebKit-installationen; ny körning har exakt samma kodblobbar och båda motorerna godkända. Utvecklingsvy och responsiv återhämtning är enda funktions-/layoutändringar. Versionstexter uppdaterade; återhämtningens inline-JavaScript och Skidmatch-brygga exakt identiska med tidigare produktion. Ingen ändring av Garmin-/Concept2-synk, behörigheter, server, databas eller Skidmatch.
- Publiceringsbeslut: applicera endast två verifierade produktionsblobbar (index `4c53297d30ff16c9847f2664c0d07f26f76e7a5f`, återhämtning `09d39987c8dd16538d467a4a5a68164634a90e3f`), etapp 3-testfiler/workflow och denna samordning mot aktuell main. Ta bort endast de två temporära skrivskyddade läsfilerna; båda fiktiva demofilerna och alla andra filer bevaras. Skidmatch-modul blob `0206183de124a4114c903a9d4485df144a3f2bee` oförändrad. Återgång: återställ index.html till `229f898cefc20a47dd24028bc41d88118c0be80a` och aterhamtning.html till `0216414356d9c30b414ee671c5615db2c4f37ffd` från föregående produktionsläge main `06dc4340a514aa79c867f998faa4e089cc28444c` i ny commit, bevara samtliga data och senare Skidmatch-ändringar. Efter Pages-publicering verifieras verklig inloggning, vyer, synkstatus, Skidmatch och kontrollsummor; antecknas separat.


### Etapp 3 slutförd – verifierad produktion 2026-12-22

- Produktionscommit `35e54c3373b0a6bb7b7d747e7ed416a8a12cba11`, [Pages-run 51173009106](https://github.com/mi-skimer/vasaloppsresan/actions/runs/51173009106) slutförd med success. Ordinarie webbplats öppnad med befintlig verklig inloggning: app 3.5.0, vecka 52, utvecklingens parvisa staplar, återhämtning 4.9.0 med kompakt mobilregel, tre navigationsdelar, sju veckokort, nio periodkort och 7-dagarsfilter verifierade i livevyn. Skidmatchs riktiga historik öppnad och återgång till startsidan fungerade. Ordinarie Garmin/Concept2 visade 'Ingen ny kontroll' enligt serverns intervall; återhämtningen visade sparad historik och ingen ny Garmin-hämtning behövdes. Ingen tvingad import eller testregistrering. Faktisk iPhone-layout godkänd av ägaren före release; kontobyte och utloggning testade isolerat.
- Läsande efterkontroll: identiska radantal och kontrollsummor i sex Vasaloppsresan-tabeller (workouts, results, private health, profiles, program bank, week preferences) och sju Skidmatch-tabeller i aktivt skid23-schema (athletes, ski models, ski pairs, test courses, test sessions, test results, run speed samples). Inga dubbla käll-ID:n, dubbla resultatkopplingar eller föräldralösa resultat. Båda senast lyckade synktidpunkter oförändrade. Inga ändringar av server, behörigheter, data eller Skidmatch. Tillfälliga läsfiler borttagna från publicerad commit; fiktiva demofiler kvar.
- Versionsläge i produktion: Vasaloppsresan 3.5.0, återhämtning 4.9.0. Etapper 1 och 3 genomförda. Nästa utvecklingsarbete utgår från senaste main, samordningsfil och separata testmiljöer.


## Träningssynk 5.0.0 – separat testpublicering, 2026-12-23
- Gren `test/vasaloppsresan-sync5`, kandidat `96a8b7d30d966cd7b3f29f3f0fd5045f574aa819`, bas `a5c9a75b8b93c1eaa3d2b94bdb33dc3159a0964f`. [CI-run 51241364576](https://github.com/mi-skimer/vasaloppsresan/actions/runs/51241364576): 35/35 Node-tester och 25/25 webbläsartester i vardera Chromium och WebKit (120/120). WebKit är inte fysiskt iOS/Safari. Lokal webbläsare saknade binär; CI verifierat. Separat kalenderveckoavstämning, källsummor var för sig, styrke-/uppvärmningskandidater och överlappande klocktid, granskningskort och minnesbaserad provsumma. Automatisk serverimport, befintlig 4.9.0-planering, RLS, käll-ID:n, verklig lagring och Skidmatch är oförändrade. Bedömningar sparas inte; nya källkopplingar eller ändringar av träningsresultat görs inte automatiskt.
- Endast de CI-verifierade separata vyerna `synk-v500.html` (inloggnings- och ägaravgränsad skrivskyddad kontroll) och `synk-v500-test.html` (fiktiva data, CSP connect-src none), samt docs/TRAINING-SYNC-5.md och denna status tillförs main. Ägaren har begärt separat testversion, data bevarade och produktion först efter godkända tester. Ordinarie index.html blob `4c53297d30ff16c9847f2664c0d07f26f76e7a5f`, återhämtning `09d39987c8dd16538d467a4a5a68164634a90e3f`, Skidmatch `0206183de124a4114c903a9d4485df144a3f2bee` och tidigare granskningsvy `e9fadeb0acdf2ff1778a723b4b47a301da86d224` ska vara oförändrade. Testlänkar: https://mi-skimer.github.io/vasaloppsresan/synk-v500-test.html och https://mi-skimer.github.io/vasaloppsresan/synk-v500.html. Kvar före produktionslänk och versionsnummer 3.5.1: Pages-verifiering, autentiserad läskontroll, fysisk iPhone/Safari, läsande efterkontroll, färsk diff mot main. Ingen ändring av tränings- eller skiddata.


### Träningssynk 5.0.0 – verifierad testpublicering och slutkontroll
- Publiceringscommit `53ddfbd1410d98ba456d6b9387e764f79225f36c`, Pages-run 51241712203 success. Exakta testblobbar `76e1bd1d5e021eaf200a9c832a0d57f37752ef07` (autentiserad skrivskyddad vy) och `330974a383f6b3f1a3b6e62f77d9cef90d506a28` (fiktiv demo), samma som CI. Ordinarie app, återhämtning, Skidmatch och 4.9.0-granskningsfil verifierade oförändrade.
- Autentiserad läskontroll av publicerad vy i Chrome: separata källsummor och tre periodval visades, befintlig träningsregistrering matchades som möjlig kandidat och två överlappande källaktiviteter spärrades i provavstämning; ingen import, lagring eller ny källkoppling. Periodbyte återställde provbedömningar. Läsande före/efterkontroll visar identiska radantal och kontrollsummor för vasalopp_workouts, vasalopp_results och vasalopp_private_health. Inga privata träningsuppgifter i GitHub. Automatisk serverimport och Skidmatch har inte ändrats.
- Fysisk iPhone/Safari-acceptans av den nya vyn återstår före produktionslänk och versionsnummer 3.5.1. Ägaren har tidigare godkänt produktionssättning när samtliga tester är godkända. Efter acceptans: hämta färsk main, applicera endast testad indexblob `18d5666809f898c449339b910befa4c6166953f1` (om bas oförändrad), testfiler/workflow och samordningsstatus. Bekräfta Pages och kontrollsummor efteråt. Bevara samtliga sparade data.


## Träningsavstämning 5.1.0 – beständig användarmatchning (2026-12-23)
- Gren `test/vasaloppsresan-sync51`, kandidat `200da8345bddad1698c8365d7073c2ba3baed424`; [CI-run 51268704487](https://github.com/mi-skimer/vasaloppsresan/actions/runs/51268704487) godkänd i Chromium och WebKit (45 Node- och 30 webbläsartester per motor), samt separat PostgreSQL 16-jobb med RLS, åtkomst/ACL, käll-ID:n, atomisk matchning, stale-revision och samtidiga sparförsök. Endast fiktiva testdata. Ägaren har uttryckligen godkänt ny begränsad databas-RPC och verifierande serverfunktion efter godkända tester.
- Veckans okopplade pass prioriteras, historiska pass används som mall för ett nytt pass, alternativ träning och extrapass kan bekräftas. Stark Garmin/Concept2-koppling räknas en gång; övriga överlappningar, redan kopplade aktiviteter och konflikter blockeras. Ingen ändring av befintlig automatisk import, Skidmatch, befintliga tabeller eller åtkomstpolicyer. Se `docs/TRAINING-SYNC-51.md`.
- Endast verifierad fiktiv demo `synk-v510-test.html` (blob `9daaad1b016d37cba03114e6e88cd6716be4ea2c`, CSP connect-src none, lagring enbart i sidminnet) och dokumentationen publiceras på main för fysisk iPhone/Safari-acceptans. Testlänk https://mi-skimer.github.io/vasaloppsresan/synk-v510-test.html. Produktionsindex 3.5.0, återhämtning 4.9.0, Skidmatch och tidigare synkvyer lämnas oförändrade. Inga nya livefunktioner eller databasändringar ännu. Efter fysisk acceptans: ytterligare autentiserad läskontroll, färsk main/schema/ACL-kontroll, namngiven migration och verifierad Edge-deploy, kontroll av ägarens befintliga data, sedan enbart verifierade produktionsfiler med återgångsplan. Produktionsindexkandidat `2344896c4e40d9ea940aeffac5ff9818a75ef1d7`, matchningsvyn `ca41f3316d1392aa0fea228453336460b2e3cd05`. Ingen verklig testregistrering eller ändring av skiddata.

### 5.1.0 – ägaracceptans och tillfälligt läsprov 2026-12-23
- Ägaren rapporterar att den publicerade fiktiva testversionen verkar bra. CI-kandidat och demoblob verifierade, produktionsindex och Skidmatch oförändrade. Tillfällig `synk-v510-lasprov.html` använder samma ägaravgränsade läsflöde; hela sparhändelsen ersatt av skrivskyddsbesked och knappen spärrad. Ingen ny funktion eller databasändring i denna commit. Läsande integritetskontroll före slutprov: inga dubbla källanspråk, dubbla pass eller resultat, eller föräldralösa resultat. Läsprovfilen tas bort vid produktionsbeslut.

## Träningsavstämning 5.1.0 – produktionsbeslut 2026-12-23
- Ägaren rapporterade att demovyn verkar bra efter uppmaning att testa den på iPhone. Fysisk acceptans tolkad som godkännande av demot; verklig skrivning på mobil har inte testats. Samtliga 150 automatiska Node- och webbläsartester, separat PostgreSQL 16-jobb och Pages-demo är godkända (CI 51268704487).
- Autentiserad skrivskyddad kontroll i publicerad tillfällig läsvy, Pages-run 51270935837: aktuella, föregående och rullande kalenderperioder fungerar; aktuella källtider överensstämmer, alla hämtade käll-ID:n i granskningsperioden är redan kopplade och inga nya eller osäkra pass föreslås. Ingen verklig sparning eller import. Positiva sparfall testade med fiktiva data i isolerad CI, inte genom att skapa en verklig träningspost.
- Godkänd separat Supabase-migration `20261223070007/vasalopp_training_match_v1` med exakt CI-verifierat SQL i docs/sql/training-match-v1.sql. Två tillagda SECURITY INVOKER-funktioner med tom search_path; endast authenticated har EXECUTE, inga ändringar i befintliga tabeller/RLS, gamla funktioners ACL eller kod. Nytt och tidigare källanspråksuttag matchar för alla befintliga pass. Live negativa SQL-kontroller under autentiserad roll (dublett, okänt mål och nekad identitet) godkända i återställda transaktioner. Inga nya advisory-fynd. Befintliga tränings-/resultat-/hälsoraders antal och kontrollsummor exakt samma före/efter lästest och migration; inga dubbla/föräldralösa resultat eller källanspråk. Ingen verklig testregistrering.
- Edge `vasalopp-sync-match` v1 ACTIVE, verify_jwt true, exakta tre CI-testade källfiler återlästa och matchar. Samtliga tidigare Edge Functions oförändrade i version och kodchecksumma, inklusive automatisk import och Skidmatch. Begränsat invoker-RPC med explicit ägarkontroll; tidigare källbryggor återanvänds. Direkta klienträttigheter är inte utökade.
- Produktionsbeslut: applicera CI-verifierad indexblob `2344896c4e40d9ea940aeffac5ff9818a75ef1d7` (länktext, länkadress och versionsnummer 3.5.2 är enda indexändringar) och matchningsvy `ca41f3316d1392aa0fea228453336460b2e3cd05`, testkod, verifierad SQL/Edge-kod och dokumentation; ta bort enbart tillfällig `synk-v510-lasprov.html`. Återhämtning `09d39987c8dd16538d467a4a5a68164634a90e3f`, Skidmatch `0206183de124a4114c903a9d4485df144a3f2bee` och tidigare synkvyer kvar exakt. Återgång: återställ indexblob `4c53297d30ff16c9847f2664c0d07f26f76e7a5f` i ny commit från föregående main, vid behov återkalla EXECUTE på nya RPC och spärra ny Edge-funktion; radera inte användardata eller äldre funktioner. Efter Pages-publicering verifieras livevy och data på nytt.

### Publiceringsverifiering 5.1.0 – slutförd 2026-12-23
- Produktionscommit `fb01603f11d43460d2a986f8c46404cf1752c0aa`, GitHub Pages-run [51271887945](https://github.com/mi-skimer/vasaloppsresan/actions/runs/51271887945) success. Öppnad i verklig autentiserad Chrome-session: 3.5.2, aktuell programvecka, korrekt sparad träningshistorik efter cacheuppdatering, fungerande meny och synkstatus. Automatisk kontroll visade inga nya pass eller granskningsposter. Länk från startsidan öppnade 5.1.0 och korrekt jämförelse utan nya/osäkra aktiviteter. Skidmatchs riktiga Historik öppnad visuellt och återgång till startsidan fungerade; ingen skidhistorik ändrad. Inga verkliga matchningar sparades i testet eftersom alla hämtade källor redan var kopplade; lyckade sparfall verifierade i isolerad CI.
- Slutkontroll: identiska kontrollsummor för samtliga rader i vasalopp_workouts, vasalopp_results, vasalopp_private_health före/efter lästest, migration och publicering. Skidmatchs separata databas: sju aktiva skid23-tabeller med samma kontrollsummor före/efter livekontrollen. Noll dubbletter av pass, resultat och källanspråk samt noll föräldralösa resultat. Äldre Edge Functions och Skidmatch/recovery-blobbar oförändrade. Inga nya säkerhetsadvisory-fynd. Tillfällig läsfil borttagen, fiktiv demo kvar. Versionsläge: Vasaloppsresan 3.5.2, avstämning 5.1.0, återhämtning 4.9.0. Klart för ordinarie användning.


## Pulsanalys och väderpilot 1 – verifierad separat utvecklingsgren 2026-12-23
- Gren `test/vasaloppsresan-puls1`, bas `2b34d63d48a67786cc63dbfcdf49cd3e62839962`, verifierad kandidat `69562ad374ff917cec2e7fe430ebc079d95d258e`. [CI-run 51317400828](https://github.com/mi-skimer/vasaloppsresan/actions/runs/51317400828) success: 56/56 Node- och 34/34 webbläsartester i vardera Chromium och WebKit (180/180 exekveringar), separat PostgreSQL 16-jobb inkl. samtidighet/RLS godkänt. Första CI hade två testfixturfel på simulerad inloggning (global namnkonflikt); isolerad fixtur och ny fullt godkänd körning. WebKit är inte fysisk iPhone/Safari. Ingen verklig inloggning, synk eller mutation i test.
- Skrivskyddad kandidat `pulsanalys.html`: separat Garmin/Concept2, täckning i registrerad tid, medelpuls per sport, Garmin maxpuls, jämförbara SkiErg-referenser och deskriptiv jämförelse mot nästa dags HRV/vilopuls/sömn. Gräns i medelpuls väljs manuellt, inte pulszoner; ingen träningsordination. Två navigationslänkar i grenkandidaten, ordinarie inline-JavaScript, befintliga synk- och återhämtningsfunktioner kvar. Fiktiv `pulsanalys-test.html` med CSP connect-src none. Pulskurvor, zonminuter, pulsdrift och validerad åtkomst till tidsstämplade prover återstår.
- `vadertest.html` endast offentlig plats efter bekräftelse, hämtning Best Match och metno_seamless via Open-Meteo (inte direkt Yr). Skidmatch develop 76f89652598786e920e56973d51d85b35efe9acc weather.mjs använder Open-Meteo utan explicit modellval, två decimaler i koordinater. Piloten matchar avrundningen, UTC, prognostid och modell; maxtid 24 h, jämför temperaturfel mot manuellt kompletterade SMHI-observationer. Ingen automatisk loggning, direkt SMHI-hämtning eller förändring av Skidmatch. Exakt modellinitiering, verkliga stationsjämförelser, källval och bedömning av representativitet återstår.
- Endast denna samordning uppdateras på main, inga demofiler eller verkliga läsvyer publicerade ännu. Ordinarie index.html blob 2344896c4e40d9ea940aeffac5ff9818a75ef1d7, återhämtning 09d39987c8dd16538d467a4a5a68164634a90e3f och Skidmatch 0206183de124a4114c903a9d4485df144a3f2bee oförändrade. Ingen produktionsdatabas, RLS, Edge Function, lagrad data eller faktisk väderhämtning påverkad. Nästa: efter särskilt ägargodkännande publicera enbart fiktiv demo och separat väderpilot; verklig skrivskyddad läsvy efter separat godkännande, fysisk iPhone/Safari och färsk diff innan produktionsbeslut. Se grenens docs/PULSE-1.md.


### Separat testpublicering – ägarens godkännande 2026-12-23
- Ägaren godkände uttryckligen publicering av de två testvyerna på GitHub Pages för fysisk iPhone/Safari-kontroll, med bevarade befintliga data och produktionsversion. Exakt CI-verifierad kandidat `69562ad374ff917cec2e7fe430ebc079d95d258e`, [CI 51317400828](https://github.com/mi-skimer/vasaloppsresan/actions/runs/51317400828) success (180/180 samt PostgreSQL-jobb). Endast `pulsanalys-test.html` blob `7fef5ec170f6f66a1e812eb660c1999479d84d86` och `vadertest.html` blob `fccce4ce2e175bbf393489981c61b8bd19537972` samt denna dokumentationsuppdatering läggs till mot färsk main `4f7b9a68fb6945ca31e463234033394d77eb3d17`.
- Pulsvyn innehåller enbart fiktiva data och CSP blockerar nätverksanrop. Väderpiloten anropar bara Open-Meteo vid uttryckligt val av offentlig plats, inga privata koordinater, Garmin-/Concept2-anrop, autentisering, databasskrivningar eller automatisk loggning. Ingen faktisk SMHI-/Yr-integration ännu.
- Testadresser: https://mi-skimer.github.io/vasaloppsresan/pulsanalys-test.html och https://mi-skimer.github.io/vasaloppsresan/vadertest.html. Produktionsindex 3.5.2, återhämtning 4.9.0, Skidmatch, synk och all data ska förbli oförändrade. Ingen länk i ordinarie app och ingen publicering av `pulsanalys.html`. Vid återgång: ta bort endast de två testfilerna i ny commit, bevara samtliga produktionsfiler och data. Efter publiceringsverifiering återstår användarens iPhone/Safari-test, separat godkännande och skrivskyddat slutprov med riktiga värden.

- **Publiceringsverifiering:** publiceringscommit `a494772fc8322f7db40cd9a7e7a50b3c8cd06115`, [Pages-run 51320010967](https://github.com/mi-skimer/vasaloppsresan/actions/runs/51320010967) success. Båda adresser öppnade i Chrome och visade rätt funktionella testvyer; pulsdemon renderade fiktiva kort, SkiErg-tabell och fiktiv väderjämförelse. Väderpiloten visade platsformulär, uttrycklig bekräftelse och SMHI-avstämning; ingen faktisk prognoshämtning eller dataöverföring utfördes. Alla tre produktionsblobbar och bägge testblobbar återlästa och exakt oförändrade. Fysisk iPhone/Safari och användarens funktionella acceptanstest återstår. Ingen produktionsdatabas eller funktion ändrad.


### Väderpilot – ortsnamn för iPhone-test 2026-12-23
- Ägaren önskar ortsnamn i stället för koordinater. Separat gren `test/vasaloppsresan-vaderort` från `98ce6329dde798d9b3172ebe5e049a0a80773059`, exakt kandidat `dbdefa3bb112d27612105cc50e4ee907bc98b2fe`, [CI-run 51325645582](https://github.com/mi-skimer/vasaloppsresan/actions/runs/51325645582) success med 5/5 Node- och 5/5 webbläsartester i vardera Chromium och WebKit, 20/20 testexekveringar. Simulerade geocoding- och prognossvar; mobilbredd, tvetydiga orter, uttryckligt val, nekad bekräftelse, fel, sena svar, manuell reservväg, oförändrad prognos/MAE. WebKit är inte fysiskt iOS-test.
- Sök offentligt ortsnamn i Sverige via Open-Meteos geocoding-API (https://geocoding-api.open-meteo.com), endast efter uttrycklig bekräftelse och aktivt sökklick. Träffar med ort/län/kommun där tillgängligt och koordinat, explicit val. Endast söktermen skickas vid ortsökning; vald punkt avrundas som tidigare vid separat prognoshämtning. Ortens punkt är uppskattning av testbacken; manuell koordinatinmatning under utfällbart alternativ. Ingen GPS, autentisering, ny lagring, import eller databasanrop. Oförändrade prognosmodeller, matchade tider och manuell SMHI-avstämning. CSP tillåter enbart de två Open-Meteo-värdarna.
- Publicera endast testfil `vadertest.html` blob `8a4800a8c97b70a508c5e9584f815dbeb97b8e3f` och denna samordning mot färsk main. Samma adress https://mi-skimer.github.io/vasaloppsresan/vadertest.html . Tidigare testfil `fccce4ce2e175bbf393489981c61b8bd19537972` kan återställas i ny commit. Produktionsindex 3.5.2, återhämtning 4.9.0, Skidmatch, träningssynk, pulsdemo, serverfunktioner och befintliga data oförändrade. Ägarens iPhone-test återstår.


### Automatisk 14-dagars väderutvärdering – separat test 2026-12-23
- Ägaren godkände automatisering och 14 dagars separat utvärdering, valde offentliga orter Mora och Linköping. Försöks-ID `temperature-14d-2026-12`; inga privata koordinater, inloggning, Garmin/Concept2, Supabase, träningsdata eller Skidmatch. Station väljs automatiskt bland aktiva SMHI-stationer inom 25 km och med färsk kvalitetskod G; fryses därefter. Mora A (104580, 5,6 km från centrum) och Linköping-Malmslätt (85240, 5,9 km). Prognoser vid stationens tvådecimalspunkt, UTC, Best Match och metno_seamless via Open-Meteo (inte direkt Yr). Cirka 6/12/24 h; endast matchade par sparas före giltighet. SMHI parameter 1, exakt giltighetstid, G, senaste dygnet samt latest-months vid behov. Inga saknade observationer interpoleras. MAE, bias, antal, identiska prognoser, ort/horisont; Best Match kan redan använda MET Nordic och återkommande prognoser för samma mättid är inte oberoende.
- Kandidat `e0da92d2101ab2b4ecb0c52e26da7897368c760e` på `test/vasaloppsresan-weather-eval`, bas `b549496b33a8db9b0ee06a3ad1d1a41741352ba8`. [CI 51329517530](https://github.com/mi-skimer/vasaloppsresan/actions/runs/51329517530): både Chromium och WebKit godkända (12/12 Node + 5/5 browser i vardera, 34/34 exekveringar). Lokal browser saknade tillgänglig Chromium-binär; riktiga browserprov körda i CI. Separat live-provider-jobb misslyckades med HTTP 429 från Open-Meteo på GitHub-runner; SMHI fungerade. Lokal live-provning i arbetsmiljön gav 6/6 prognospar och båda stationerna utan fel. GitHub-schemat **publiceras inte**; inga CI-skrivbehörigheter aktiveras på main. Den godkända alternativa driften är en tidsbegränsad ChatGPT-automation var sjätte timme (64 tillfällen, första 2026-12-23 19:17 CET), med verifierad exakt insamlarkod, färsk branch head, endast add/update av en offentlig JSON-fil och förväntad SHA. Fel rapporteras, ingen automatisk upprepad kringgång av källbegränsning.
- Första faktiska insamling lyckad, 2026-12-23T12:15:27.846Z–2027-01-06T12:15:27.846Z, 6 prognospar (6 identiska vid första tillfället; ännu 0 mätningar, inga påhittade resultat). 48 timmars observationsfrist till 2027-01-08T12:15:27.846Z. Rådata enbart `weather-eval-data.json` på gren `weather-eval-data`, första commit `809140ff98a66bf41b59dd7b1344412cc2246cec`. Automationen aktiv men första schemalagda körningen ännu inte genomförd. Läsbart test på https://mi-skimer.github.io/vasaloppsresan/vaderutvardering.html ; ingen länk eller ändring i ordinarie app. Enbart verifierade `weather-eval/config.json`, `weather-eval/collector.mjs`, `vaderutvardering.html` och isolerade testfiler samt denna samordning läggs till på main. Vid återgång: pausa/avsluta automatiseringen, låt separat datagren bevaras, ta bort endast nytillkomna isolerade filer i ny commit. Produktionsindex 3.5.2, återhämtning 4.9.0, Skidmatch, synk och tidigare testvyer ska vara exakt oförändrade. Nästa: fysisk iPhone-test, verifiera schemalagda insamlingar och bedöm jämförelsen efter 14 dagar plus observationsfrist; inget nytt väderval i produktion utan godkännande.


### Pulsanalys – skrivskyddat slutprov 2026-12-23
- Ägaren godkände test med verkliga data och produktion först efter godkända tester. Bas main `8ced0af22f88a697e3a7963978790d71898692b0`; första läsvy `ab56fa9c1f3cfa1a5f82970003e2c915a8a54b68`, exakt kandidat `69562ad374ff917cec2e7fe430ebc079d95d258e`, Pages 51351190303 success. RLS aktiv, restriktiv åtkomst och ägarpolicy, anon SELECT/EXECUTE saknas; verifierad session, ägarfiltrerade SELECT och befintliga STABLE SECURITY INVOKER åtkomst-/snapshot-RPC. Inga skriv-/import-/synkflöden eller DB/RLS/Edge-ändringar.
- Verklig ägarautentiserad Chrome-läsning godkänd; oberoende aggregerad SQL-avstämning av sparade Garmin/Concept2-källvärden (antal, registrerad tid, avrundade medelpulsvärden och Garmin max), filter, SkiErg och återhämtning godkända. Ingen ny direkt leverantörshämtning. Anonyma REST-anrop till alla tre tabeller 401. Samtliga tre datakontrollsummor identiska före/efter. Skidmatch orörd. Fann blanksteg i träningsformsnamn; trimmas enbart vid analys, inga data ändras. Kandidat `29851a20022d88d5fc8fa0b8717fe197109c6e7e`, `pulsanalys.html` blob `2b28d1848229658cd6e2bae43596894a30db3910`; [CI 51352517806](https://github.com/mi-skimer/vasaloppsresan/actions/runs/51352517806) success, 57 Node +35 browser per Chromium/WebKit (184/184), PostgreSQL också godkänt. Tidigare CI 51352103746 föll enbart på testfixturens stängda detaljtabell, korrigerad. Slutlig testpublicering `abf958a6f46f6a73c429e2adce5e5c4e27903320`, Pages 51353023264 success; ägaren bekräftade fysiskt iPhone/Safari-test och godkände produktion. Produktionsbeslut: mot samma färska main, exakt godkänd pulsblob som `pulsanalys.html`, endast länkinsättning i index (`2b66814f53601f6d627138666b9bac8cff5e8ff7`) och återhämtning (`007040db5c2339c1c8d5504aa2f1611bea3d8dc4`), ta bort tillfällig läsvy. Ingen versionshöjning i befintliga appskal; inga synk-, DB-, RLS- eller Edge-ändringar. Återgång: återställ index `2344896c4e40d9ea940aeffac5ff9818a75ef1d7` och återhämtning `09d39987c8dd16538d467a4a5a68164634a90e3f`, avpublicera endast pulsfilen, återlägg vid behov läsvyn med samma blob. Skidmatch, befintliga data, fiktiv demo och väderutvärdering (inklusive datagren/schemaläggning) orörda. Produktionslänk https://mi-skimer.github.io/vasaloppsresan/pulsanalys.html . Efter publicering: verifiera Pages, källblobs, live läsning och datakontrollsummor.
