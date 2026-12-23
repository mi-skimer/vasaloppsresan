# Pulsanalys och väderpilot 1 – testkandidat

Bas: Vasaloppsresan main 2b34d63d48a67786cc63dbfcdf49cd3e62839962 (3.5.2 och 4.9.0). Skidmatchs main kontrollerad separat; ingen ändring av Skidmatch. Utvecklingsgren test/vasaloppsresan-puls1.

## Vyer
- pulsanalys-test.html: helt fiktiva data i minne, CSP connect-src none. Kompakt tvåkolumnslayout på mobil.
- pulsanalys.html: befintlig inloggning, verifierat konto och vasalopp_has_access, owner-filtrerade SELECT samt befintlig skrivskyddad vasalopp_recovery_snapshot. Inga nya API-funktioner eller synk-/sparoperationer. Rensar vid sign-out, kontobyte, pagehide. Separata länkar från Min utveckling och Min återhämtning i grenkandidaten; befintlig inline-JavaScript oförändrad.
- vadertest.html: isolerad, manuellt angiven offentlig testplats, explicit klick och godkännande före Open-Meteo-anrop. Två samtidiga anrop Best Match / metno_seamless, högst 24 h, UTC, °C, %, m/s och två decimaler i koordinater som aktuell Skidmatch-kod (develop 76f89652598786e920e56973d51d85b35efe9acc, weather.mjs utan uttryckligt models-val). Spara hämtningstid, koordinater, modellidentifierare och giltighetstider genom att kopiera JSON. SMHI stationsobservation kompletteras manuellt. Temperatur-MAE jämförs på samma tid (max 15 min), inom 20 km, separat plats/station/horisont. Ingen automatisk publicering, lagring, geolokalisering eller väderkälla i Skidmatch ändras. MET Nordic hämtas via Open-Meteo, inte direkt från Yr; Best Match kan redan använda samma modell. Exakt modellinitiering och verifiering av modellfallback återstår. Stationens höjd dokumenteras manuellt; samma prognosplats och jämförbara stationsförhållanden krävs före slutsats. Luftdata är inte snömätningar.

## Analysgränser
- Sparade resultat räknas en gång; källanspråk valideras över hela historiken. Källor väljs separat, inga kombinerade pulsvärden. Saknade/flagade/multiaktivitetsvärden utelämnas från pulsstatistiken. Maxpuls används endast när verifierad Garmin-sammanfattning finns. Passens medelpuls räknas ovägt inom vald sport; täckning i registrerad tid är inte tid mätt i zon.
- SkiErg: bevarar tidigare referensanalys, ny jämförelse endast samma namn, verifierad fast tid/distans, utan registrerad vila, unika och o-flagade parts. Liknande medelpuls ±3 slag/min är en jämförelsemarginal, inte en fysiologisk slutsats.
- Återhämtning: inom samma källa och träningsform, endast en registrerad aktivitet per dag, matchad hälsosignal samma och nästa datum; jämförelsegräns i medelpuls väljs manuellt, median visas först vid minst tre kompletta datumpar per värde. Ingen kausalitet eller träningsordination.
- Pulskurvor, zonminuter och pulsdrift kräver validerade tidsstämplade prover och personliga zoner. FIT/stroke-API tillgång och licens/ägarkontroll återstår. Ingen ny lagring eller rå FIT-ingest i denna etapp.

## Testgrindar
11 lokala nya Node-tester godkända. Lokal webbläsarkörning omöjlig pga saknad binär. CI Chromium/WebKit + samtliga tidigare regressions- och PostgreSQL-tester startas på utvecklingsgrenen. Ägarens uttryckliga godkännande innan publicering av fiktiv demo och fristående väderpilot; verkligt skrivskyddat kontotest, fysiskt iPhone/Safari, komplett regressionsstatus och aktuell main-diff före produktionsbeslut. Säkerhetskopiering/återgång: återställ enbart länkar i index och återhämtning, avpublicera nya vyer vid behov. Ingen dataändring krävs.

Källspecifikationer: https://open-meteo.com/en/docs/metno-api , https://open-meteo.com/en/docs , https://opendata.smhi.se/metobs .
