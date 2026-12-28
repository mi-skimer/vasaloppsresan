# Etapp 4 – intelligent veckoplanering

Status 2026-12-28: isolerad kandidat, produktion kräver godkänd automatisk regression och fysisk iPhone/Safari-avstämning.

## Omfattning
- ISO-veckor i Europe/Stockholm och säsongens befintliga program-/nivåval; programtid, registrerad tid, återstående pass och kalender. Osäkra resultat undantas och markeras. Faktiskt datum används för träningstid och programvecka används för planstatus.
- Befintliga sparade pulsvärden (Garmin/Concept2 och källmarkering) samt befintlig återhämtnings-RPC, HRV, vilopuls och sömn. Inga nya hälsodata eller egna medicinska trösklar. Saknade värden visas som saknade, inte noll. Förslag är beskrivande och ändrar aldrig något automatiskt.
- Flytta eller ersätt ännu ej genomförda pass inom vald vecka i ett separat utkast. Originalprogram, resultat, pulsvärden, synk och träningsregistrering ändras inte. Genomförda eller osäkra pass får inte ändras. Utkast jämförs mot originalets revision och ogiltiga ändringar ignoreras.
- Demo `veckoplanering-test.html`: helt fiktiva data, inga nätverksanrop. `veckoplanering-lasprov.html`: autentiserad läsvy med befintliga användarbehörigheter; endast minnesutkast, försvinner när vyn laddas om. Ingen import, Edge-funktion eller skrivning.
- Kandidat `veckoplanering.html`: samma funktion med uttrycklig lokal utkastlagring per verifierat konto på aktuell webbläsare. Inte synkroniserad mellan enheter, och inte en ändring av ursprungliga pass. Inga hälsovärden i utkastlagringen. Befintlig indexfil får vid release endast länken till planeringsvyn.

## Säkerhet och samordning
Inga nya tabeller, policies, RPC:er, Edge-funktioner eller ändringar av befintlig databas. Endast ägarfiltrerade SELECT-anrop på befintliga tabeller och befintliga åtkomst-/återhämtnings-RPC:er. Vid byte av konto, utloggning eller misslyckad verifiering töms privat vy. Skidmatch, träningsavstämning, väderutvärdering och dess automatisering lämnas orörda. Inga riktiga data i repo eller testfixture.

## Testgrindar
Enhetstester, Chromium/WebKit (inklusive mobilbredder, årsgräns vecka 53–1, kontoavgränsning, läsvy och utkast), tidigare tränings-/matchnings-/Skidmatch-/väderregression, isolerade databas- och samtidighetstester. Kontroll av verklig autentiserad läsvy och befintlig data före produktionssättning; fysisk iPhone/Safari bekräftas av ägaren. Vid produktion införs endast kandidat och länk samt test/dokumentationsfiler, efter kontroll av nyaste main. Återställning: ta bort länken och kandidatfilen; originaldata påverkas inte.
