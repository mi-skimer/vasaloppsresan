// Build outside the production tree. No auth tokens or real transports are inherited.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = fileURLToPath(new URL("../", import.meta.url));
const skid = resolve(process.argv[2] ?? join(here, "../skidmatch"));
copyFileSync(
  join(here, "scripts/owner-shell.mjs"),
  join(skid, "preview/owner-shell.mjs"),
);
const out = join(skid, "preview/integration201");
mkdirSync(out, { recursive: true });
const source = readFileSync(
  join(here, "vasaloppsresan-skidmatch-v14-2-preview.html"),
  "utf8",
);
const main = readFileSync(join(here, "index.html"), "utf8");
if (
  !source.includes("function invalidateSkidmatchIdentity") ||
  main.includes('id="skidmatchTab"')
)
  throw Error("Recheck app integration");
const stub = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; frame-src 'self'; form-action 'none'; base-uri 'none'">
<script>
const values193=new Map()
const demoStorage={getItem:k=>values193.get(k)??null,setItem:(k,v)=>values193.set(k,String(v)),removeItem:k=>values193.delete(k)}
let emitTestSession,approvedTest=false
function testAccount(id){
 approvedTest=id==='A'||id==='B'
 emitTestSession(id?'SIGNED_IN':'SIGNED_OUT',id?{user:{id:'fixture-'+id,email:id+'@example.invalid'}}:null)
}
function queryFixture(){
 const chain=new Proxy({},{get(_,key){if(key==='then')return resolve=>resolve({data:[],error:null});return ()=>chain}})
 return chain
}
const vasaloppDB={
 auth:{onAuthStateChange(fn){emitTestSession=fn;fn('INITIAL_SESSION',null)},async signOut(){testAccount(null);return {error:null}}},
 from:queryFixture,rpc:async name=>({data:name==='vasalopp_has_access'?approvedTest:[],error:null}),
 functions:{invoke:async()=>({data:{status:'not_due'}})}
}
</script>
<style>#loginForm{display:none!important}.test-controls{padding:10px;display:flex;flex-wrap:wrap;gap:6px}.test-controls button{font-size:14px}</style>`;
const controls = `<div class="test-controls"><b>TEST 20.1 · simulerade konton</b><button onclick="testAccount('A')">Konto A</button><button onclick="testAccount('B')">Konto B</button><button onclick="testAccount('denied')">Nekad</button><button onclick="logoutUser()">Avsluta konto</button></div>`;
const html =
  source.slice(0, source.indexOf("<script src=")) +
  stub +
  source.slice(source.indexOf("<meta charset="));
const page = html
  .replaceAll("localStorage.", "demoStorage.")
  .replace(/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/gi, "fixture-disabled")
  .replaceAll("Skidmatch 14.2", "Skidmatch 20.1")
  .replace("<body>", "<body>" + controls)
  .replace(
    "f.src='./skidmatch-import-v13.html';",
    "f.setAttribute('sandbox','allow-scripts');f.referrerPolicy='no-referrer';f.src='./glidtest.html';",
  );
if (
  !page.includes(controls) ||
  !page.includes("f.src='./glidtest.html'") ||
  page.includes("sb_publishable_")
)
  throw Error("Unexpected shell");
const staticDir = join(skid, "preview/static");
const child = readFileSync(join(staticDir, "index.html"), "utf8").replace(
  '<script type="module" src="./mobile.js"></script>',
  () =>
    '<script type="module">globalThis.fixtureRace={name:"Testlopp i Mora",lat:61.005,lon:14.54,discipline:"classic",localStart:"2027-03-07T08:00"};' +
    readFileSync(join(staticDir, "mobile.js"), "utf8").replaceAll(
      "</script",
      "<\\/script",
    ) +
    "</script>",
);
writeFileSync(join(out, "glidtest.html"), child);
copyFileSync(join(staticDir, "lab.css"), join(out, "lab.css"));
writeFileSync(join(out, "index.html"), page);
