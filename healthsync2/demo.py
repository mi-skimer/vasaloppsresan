from pathlib import Path
p=Path(__file__).parent
css=(p/'server/status.css').read_text()
model=(p/'server/status-model.js').read_text()
h="""<!doctype html><html lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'"><title>Vasaloppsresan – Test av Garmin-synk</title><style>
:root{color-scheme:light;--ink:#193849;--muted:#59727c;--nav:#123e4a;--line:#d8e4e6;--bg:#edf3f4}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,sans-serif}header{background:var(--nav);color:white;padding:22px max(16px,calc((100vw - 760px)/2))}h1{font-size:clamp(25px,4vw,36px);line-height:1.15;margin:6px 0}main{max-width:800px;margin:auto;padding:16px}h2{font-size:20px;margin:0 0 10px}p{margin:8px 0}.muted,small{font-size:13px;color:var(--muted)}.panel{background:white;border:1px solid var(--line);border-radius:14px;padding:16px;min-width:0;margin:0 0 14px}label{font-weight:600;display:block;margin:10px 0 4px}button,select{font:inherit;min-height:44px;border:1px solid #b9ccd2;border-radius:8px;padding:8px 12px;color:var(--ink);background:white;max-width:100%}button{background:var(--nav);color:white;font-weight:600;cursor:pointer}select{width:100%;margin-bottom:10px}button:focus-visible,select:focus-visible{outline:2px solid #1689a2;outline-offset:2px}""" + css + """</style></head><body><header><p>Vasaloppsresan · 4.10.1 – testversion</p><h1>Garmin-synkronisering</h1></header><main><section class="panel"><h2>Prova olika synkroniseringslägen</h2><p>Fiktiva data. Inga anrop till Garmin eller Supabase och ingenting sparas.</p><label for="scenario">Testläge</label><select id="scenario"><option value="partial">Delvis lyckad – väntar på nytt försök</option><option value="success">Lyckad hämtning</option><option value="empty">Lyckat svar utan nya mätningar</option><option value="failed">Misslyckad hämtning</option><option value="working">Annan hämtning kan pågå</option><option value="ready">Ny hämtning möjlig</option><option value="old">Äldre historik utan detaljerad status</option></select><button id="refresh">Uppdatera (simulerat)</button></section><section class="panel"><h2>Din privata tränings- och hälsohistorik</h2><p id="msg" role="status" aria-live="polite"></p><p id="lastSync" class="muted"></p><section id="healthSyncPanel" class="health-sync-panel" aria-label="Garmin-synkronisering"></section><small>Testvyn visar samma statuskort och beräkningar som den föreslagna produktionsversionen.</small></section></main><script>""" + model + """
const scenarios={
 partial:{outcome:'partial',sources:{hrv:{status:'error',reason:'http_error',http:503},sleep:{status:'rate_limited',reason:'rate_limited',http:429},summary:{status:'ok'},vo2:{status:'empty'}}},
 success:{outcome:'synced',sources:{hrv:{status:'ok'},sleep:{status:'ok'},summary:{status:'ok'},vo2:{status:'ok'}}},
 empty:{outcome:'synced',sources:{hrv:{status:'empty'},sleep:{status:'no_values'},summary:{status:'ok'},vo2:{status:'empty'}}},
 failed:{outcome:'failed',reason:'token_error',sources:{hrv:{status:'not_attempted'},sleep:{status:'not_attempted'},summary:{status:'not_attempted'},vo2:{status:'not_attempted'}}}
};
function show(){
 const mode=document.getElementById('scenario').value,now=Date.parse('2027-01-02T08:02:00Z'),s=scenarios[mode]||scenarios.partial;
 const row={next_attempt_at:new Date(now+(mode==='ready'?-60000:mode==='success'||mode==='empty'?6*3600000:80000)).toISOString(),lease_id:mode==='working'?'synthetic-lock':null,last_attempt:mode==='old'?null:{...s,v:1,at:'2027-01-02T07:48:00Z'}};
 const dates={hrv:mode==='success'?'2027-01-02':'2027-01-01',sleep:mode==='success'?'2027-01-02':'2027-01-01',summary:'2027-01-02',vo2:'2026-12-31'};
 const m=HealthSyncStatus.model(row,dates,now,mode==='working'||mode==='partial'?'not_due':mode==='failed'?'error':'');
 HealthSyncStatus.render(document.getElementById('healthSyncPanel'),m);document.getElementById('msg').textContent=m.message;
 document.getElementById('lastSync').textContent='Senaste fullständiga hämtning: '+(mode==='success'||mode==='empty'?'2027-01-02 08:48':'2027-01-01 09:21')+' (fiktiv)';
}
document.getElementById('scenario').addEventListener('change',show);
document.getElementById('refresh').addEventListener('click',show);
show();
</script></body></html>"""
(p/'aterhamtning-synkstatus-test.html').write_text(h)
