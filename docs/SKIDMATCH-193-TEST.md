# Separat appskal för Skidmatch 19.3

Använd Node 24 och två lokala utcheckningar. Bygg Skidmatch med `npm ci --prefix host`, `node scripts/build-lab.mjs` och `node host/build-static.mjs` i Skidmatch-katalogen. Kör sedan `node scripts/build-skidmatch-193.mjs ../skidmatch` här. Öppna preview/integration193/index.html via en separat statisk HTTP-server i Skidmatch. Ordinarie index.html lämnas orörd.

Bygget utgår från den separata v14.2-vyn med appskalets befintliga godkännandeflöde. Databas, autentisering, lokal lagring och externa anrop är ersatta av simulerade svar och minne i sidan. Inga inloggningsuppgifter ska anges. Ett separat iframe med sandbox kör den fristående syntetiska Skidmatch-versionen. Den får inga sessioner från föräldern. Flikbyte eller kontobyte tar bort ramen och dess historik. Den här versionen kan inte spara träning eller hämta verkliga aktiviteter.

Kör `node --test tests/*.test.mjs` för befintliga kontroller och `node tests/mobile-193.mjs ../skidmatch` med Playwright i Skidmatch för Chromium och WebKit. Ange SYSTEM_CHROMIUM för att enbart testa en lokalt installerad Chromium. Välj Nekad, sedan Konto A och fliken Skidmatch. Prova Konto B och Avsluta konto. Verklig identitet och träningssynkronisering kräver en annan, behörig testmiljö.
