// Separate loopback build. Only the Auth SDK and read-only Skidmatch pilot may use the network.
import { createServer } from "node:https";
import { readFileSync, mkdtempSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
export function privateServer(skid, cert, key) {
  if (statSync(key).mode & 0o077) throw Error("Private TLS key required");
  const dir = mkdtempSync("/tmp/v23-owner-");
  execFileSync(process.execPath, [
    fileURLToPath(new URL("./build-pages-23.mjs", import.meta.url)),
    resolve(skid),
    dir,
  ]);
  const read = (f) => readFileSync(join(dir, f));
  const source = read("index.html").toString();
  const [, base] =
    source.match(/createClient\(\s*'(https:\/\/[a-z0-9]+\.supabase\.co)'/) ??
    [];
  const [, publicKey] = source.match(/'(sb_publishable_[\w-]+)'/) ?? [];
  if (!base || !publicKey) throw Error();
  const once = (text, from, to) => {
    if (text.split(from).length !== 2) throw Error("Review upstream shell");
    return text.replace(from, () => to);
  };
  let html = once(
    source,
    "const vasaloppDB = window.supabase?.createClient(",
    `
const pilotMemory = new Map()
const pilotStorage={getItem:k=>pilotMemory.get(k)??null,setItem:(k,v)=>pilotMemory.set(k,String(v)),removeItem:k=>pilotMemory.delete(k)}
const pilotClient = window.supabase?.createClient(`,
  );
  html = once(
    html,
    "persistSession: true,",
    "persistSession: false, detectSessionInUrl:false,",
  );
  html = once(
    html,
    "storageKey: 'vasaloppsresan-auth'",
    "storageKey: 'isolated-skidmatch-pilot'",
  );
  html = once(
    html,
    "autoRefreshToken: true\n    }\n  }\n);",
    `autoRefreshToken: true
    }
  }
);
const vasaloppDB={
 auth:pilotClient.auth,
 from(){const chain=new Proxy({},{get(_,k){if(k==='then')return resolve=>resolve({data:[],error:null});if(['insert','upsert','update','delete'].includes(k))return ()=>{throw Error('Skrivskyddad testversion')};return ()=>chain}});return chain},
 async rpc(name){
   if(name!=='vasalopp_has_access')return {data:[],error:null}
   const access=await pilotClient.rpc(name)
   if(access.error||access.data!==true)return {data:false}
   const {data:{session}}=await pilotClient.auth.getSession()
   if(!session?.access_token)return {data:false}
   const r=await fetch("${base}/functions/v1/skidmatch-v23",{
     method:"POST",cache:"no-store",credentials:"omit",redirect:"error",signal:AbortSignal.timeout(15000),
     headers:{authorization:"Bearer "+session.access_token,apikey:"${publicKey}","content-type":"application/json"},
     body:JSON.stringify({action:"open"})
   })
   if(!r.ok)return {data:false}
   const data=await r.json()
   return {data:!!data?.owner&&data.subject===session.user.id}
 },
 functions:{invoke:async()=>({data:{status:'not_due'}})}
}
`,
  );
  html = once(
    html.replaceAll("localStorage.", "pilotStorage."),
    "<body>",
    '<body><aside role="status">Privat v23.0 · Endast läsning. Träningsdata och automatisk synk är avstängda i testet.</aside>',
  );
  const start = html.indexOf("async function logoutUser()");
  const end = html.indexOf("if(vasaloppDB){onApprovedAuth", start);
  if (start < 0 || end <= start) throw Error("Review sign-out");
  html =
    html.slice(0, start) +
    `async function logoutUser(){
 if(logoutBusy)return
 logoutBusy=true
 dispatchApproved("SIGNED_OUT",null)
 pilotMemory.clear()
 try{const result=await pilotClient.auth.signOut({scope:"local"});if(result.error)throw result.error;location.replace("/")}
 catch{document.body.textContent="Sessionen kunde inte avslutas på servern. Stäng testfönstret och kontrollera kontot."}
}
` +
    html.slice(end);
  const assets = new Map([
    ["/", ["text/html; charset=utf-8", html]],
    ["/skidmatch21.css", ["text/css", read("skidmatch21.css")]],
    ["/skidmatch21.mjs", ["text/javascript", read("skidmatch21.mjs")]],
    [
      "/vendor/supabase-2.120.0.umd.js",
      ["text/javascript", read("vendor/supabase-2.120.0.umd.js")],
    ],
  ]);
  return createServer(
    { cert: readFileSync(cert), key: readFileSync(key) },
    (req, res) => {
      res.setHeader("cache-control", "no-store");
      res.setHeader("referrer-policy", "no-referrer");
      res.setHeader("x-content-type-options", "nosniff");
      res.setHeader(
        "content-security-policy",
        `default-src 'none'; script-src 'self' 'unsafe-inline';style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src ${base}/auth/v1/token ${base}/auth/v1/user ${base}/auth/v1/logout ${base}/rest/v1/rpc/vasalopp_has_access ${base}/functions/v1/skidmatch-v23; frame-ancestors 'none';form-action 'none';base-uri 'none'`,
      );
      const asset = assets.get(req.url);
      if (
        req.headers.host !== "127.0.0.1:4230" ||
        req.method !== "GET" ||
        !asset
      ) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.setHeader("content-type", asset[0]);
      res.end(asset[1]);
    },
  );
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  privateServer(...process.argv.slice(2)).listen(4230, "127.0.0.1");
