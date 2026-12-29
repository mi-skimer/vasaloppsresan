# Etapp 5 – intelligent träningsuppföljning

Status 2026-12-29: produktionssatt efter ägarens iPhone-test, 326 automatiska testkörningar, SQL/regression/samtidighet, verklig ägarautentiserad kontosynk med två klienter och verifierad Pages-publicering. Se samordningsfilens etapp 5-avsnitt för test- och rollbackprotokoll. Tillfälliga autentiserade testvyer avpubliceras; fiktiv demo kvar.

## Veckorapport
- Utgår från exakt produktionssatt etapp 4:s veckologik, program-/nivåval, resultatvalidering, pulskällor och återhämtnings-RPC. Inga nya automatiska externa hämtningar.
- Kalenderregistrerad tid dividerad med ursprunglig programtid visas uttryckligen som tid, inte fysiologisk träningsbelastning eller avklarade programpass. Jämför pågående vecka med samma antal dagar föregående vecka. Historik och osäkra registreringar följer etapp 4.
- Fördelning per faktiskt registrerad träningsform, original- och utkastminuter per form, medelpuls och täckning per Garmin/Concept2, högsta sparade Garmin-maxpuls. Tvåkällor räknas inte dubbelt i den gemensamma täckningen. Tillförlitliga zonminuter saknas i det befintliga sparade underlaget: medelpuls omvandlas inte till pulszoner/intensitetsklass.
- Fyra kalenderveckors registrerade tid, träningsdagar samt 7-dagarsmedel för HRV, vilopuls och sömn (minst fem giltiga dagar, ingen framtidsprognos). Information saknad visas som streck.
- Nästa veckas programtid, återstående pass och kvalitets-/återhämtningsbaserat granskningsstöd. Ingen automatik ändrar träningsbeslut.

## Separat kontoutkast
- Produktionskandidat veckouppfoljning.html innehåller samma lokala utkastfunktion som etapp 4; samma kontoavgränsade lokala nyckel. Kontosparning och lokalsparning är separata och uttryckliga. Läser kontots senaste vecka automatiskt vid öppning/veckobyte; använder den automatiskt i vyn bara när inget lokalt/ändrat utkast finns. Vid olika utkast väljer ägaren vilket som ska användas; ingen automatisk överskrivning.
- Ny additiv tabell public.vasalopp_week_drafts_v1 med ägar-RLS, endast SELECT, begränsad INSERT/UPDATE, inget DELETE för klientroller. FK till auth.users, primärnyckel (user_id, week_start), strikt JSON-allowlist (workout-id, originalrevision, datum, träningsform, minuter), max 80 pass/64 KiB. Ingen träningshistorik, hälsa, käll- eller tokeninformation sparas. Separat SECURITY INVOKER RPC vasalopp_save_week_draft_v1, validerar auth.uid mot explicit förväntat konto, befintlig vasalopp_has_access, ISO-vecka, format och CAS-version; vid krock återgår konflikt utan överskrivning. Versions-trigger begränsar direkt skrivning till ägarens tabell. Tomt utkast sparas som ny version; ingen radering. Gamla revisioner filtreras på klienten mot aktuella, ej avklarade programrader; servern sparar endast utkast och ändrar aldrig träningspass. Fel på kontosynk påverkar inte lokal planering.
- Demo veckouppfoljning-test.html använder helt fiktiva data och CSP connect-src none. Autentiserad veckouppfoljning-lasprov.html läser endast befintliga ägaruppgifter; synktransport är simulerad i minnet. Ingen ny tabell eller spar-RPC anropas från testvyerna. Testa även simulerad konflikt mellan enheter.
- Ägaren har godkänt separat additiv tabell/RPC efter godkända automatiska tester och iPhone/Safari-test. Inga migrationsåtgärder före dessa grindar. Produktionspublicering förutsätter verifiering av nya ACL/RLS, oförändrade befintliga tabeller och överensstämmande GitHub Pages-blobbar. Ingen Edge-funktion eller förändring av gamla behörigheter.
- Ordinarie index får först vid godkänd release en ny länk och behåller den befintliga lokala veckoplaneringen. Befintliga Skidmatch-, synk-, väder-, puls- och återhämtningsfiler/automation lämnas orörda. Återgång: återställ indexlänken, återkalla EXECUTE på nya RPC och vid behov SELECT/INSERT/UPDATE på endast nya tabellen, behåll sparade utkast och originaldata.

## Testgrindar
Enhets- och webbläsarregressioner i Chromium/WebKit, mobilbredder, årsgräns, ägar-/kontobyte, källor och felhantering, isolerad PostgreSQL med ägarisolering, strikt validering och samtidighet. Verklig skrivskyddad förhandsvisning och ägarens iPhone/Safari-acceptans. Testfiler på isolerad gren; äldre temporära fixtures endast för regressionskörning, inte för publicering.


### Release 2026-12-29
Produktionssidan är verifierad: https://mi-skimer.github.io/vasaloppsresan/veckouppfoljning.html . Separat additiv migration `20261229111425_vasalopp_week_drafts_v1` godkänd och testad; inga ändringar i befintliga tabeller, behörigheter, Skidmatch eller väderutvärdering. Testposten i nya tabellen avlägsnades strikt efter återställning; inga verkliga utkast påverkades.
