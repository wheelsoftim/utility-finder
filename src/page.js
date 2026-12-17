import { normalizeBasePath } from "./router.js";

function escHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

export function renderPage(config) {
  const base = normalizeBasePath(config.basePath);
  const clientCfg = JSON.stringify({
    base,
    examples: config.examples || [],
  }).replace(/</g, "\\u003c");

  const exampleButtons = (config.examples || [])
    .map((ex) => `<button type="button" data-q="${escHtml(ex.query)}">${escHtml(ex.label)}</button>`)
    .join("");

  const brandFooter = config.brand?.show !== false
    ? ` · A <a href="${escHtml(config.appsPageUrl || config.brand?.link || "/")}">${escHtml(config.brand?.name || "Wheels of Tim")}</a> project`
    : "";

  return String.raw`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${escHtml(config.appName)}</title>
<meta name="description" content="${escHtml(config.description)}">
<link rel="manifest" href="${escHtml(base)}/manifest.json">
<link rel="icon" href="${escHtml(base)}/icon.svg">
<link rel="apple-touch-icon" href="${escHtml(base)}/icon.svg">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="${escHtml(config.shortName || config.appName)}">
<meta name="theme-color" content="#0f1720">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>
:root{
  --bg:#f3f1ea;--card:#fffdf8;--ink:#15202b;--mut:#5b6773;--line:#e1dcd0;
  --acc:#1e5a8a;--acc2:#e7f0f8;--ok:#15693d;--okbg:#e3f5eb;--gold:#9a6b12;--goldbg:#fdf4dc;
  --shadow:0 1px 2px rgba(0,0,0,.05),0 8px 24px rgba(15,28,42,.08);
  --surface:var(--card);--text:var(--ink);--border:var(--line);
}
@media(prefers-color-scheme:dark){
  :root{
    --bg:#0f1720;--card:#17222e;--ink:#eaf0f6;--mut:#97a6b5;--line:#263545;
    --acc:#5aa4e0;--acc2:#192e42;--ok:#56c48a;--okbg:#132f22;--gold:#e5b84b;--goldbg:#2a2312;
    --shadow:0 1px 2px rgba(0,0,0,.4),0 8px 24px rgba(0,0,0,.35);
    --surface:var(--card);--text:var(--ink);--border:var(--line);
  }
}
*{box-sizing:border-box}
html,body{margin:0}
body{background:var(--bg);color:var(--ink);font:16px/1.5 Inter,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}
main{max-width:620px;margin:0 auto;padding:18px max(16px,env(safe-area-inset-right)) max(48px,calc(24px + env(safe-area-inset-bottom))) max(16px,env(safe-area-inset-left))}
h1{font:700 2rem/1.1 Fraunces,Georgia,serif;margin:10px 0 6px;letter-spacing:-.01em}
h2{font:600 1.12rem/1.25 Fraunces,Georgia,serif;margin:0}
.sub{color:var(--mut);margin:0 0 16px}
.chip{display:inline-flex;align-items:center;gap:6px;font-size:.8rem;font-weight:600;padding:4px 10px;border-radius:99px;background:var(--acc2);color:var(--acc)}
.search{position:relative}
.search input{width:100%;min-height:52px;font:500 17px Inter,system-ui,sans-serif;padding:14px 48px 14px 46px;border-radius:14px;border:1.5px solid var(--line);background:var(--card);color:var(--ink);box-shadow:var(--shadow);outline:none}
.search input:focus{border-color:var(--acc)}
.search svg.ico{position:absolute;left:15px;top:50%;transform:translateY(-50%);color:var(--mut);pointer-events:none}
.search button.clr{position:absolute;right:4px;top:50%;transform:translateY(-50%);border:0;background:none;color:var(--mut);font-size:20px;min-width:44px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;border-radius:10px}
.search button.clr:hover{color:var(--ink)}
#sug{position:absolute;left:0;right:0;top:calc(100% + 6px);background:var(--card);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow);z-index:1000;overflow:hidden}
#sug button{display:block;width:100%;min-height:44px;text-align:left;padding:11px 16px;border:0;border-top:1px solid var(--line);background:none;color:var(--ink);font:15px Inter,system-ui,sans-serif;cursor:pointer}
#sug button:first-child{border-top:0}
#sug button:hover,#sug button.on{background:var(--acc2)}
.examples{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 4px;align-items:center;font-size:.84rem;color:var(--mut)}
.examples button{min-height:44px;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:99px;padding:8px 14px;font:600 .84rem Inter,system-ui,sans-serif;cursor:pointer}
.examples button:hover{border-color:var(--acc);color:var(--acc)}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:16px;margin:14px 0;box-shadow:var(--shadow)}
.hero{position:relative;border-radius:18px 18px 0 0;overflow:hidden;background:#cfd8e0;height:clamp(200px,50vw,260px);margin:-16px -16px 14px}
#map{position:absolute;inset:0}
.tabs{position:absolute;right:10px;top:10px;z-index:600;display:flex;gap:4px}
.tabs button{min-height:44px;min-width:44px;border:0;background:rgba(15,23,32,.78);backdrop-filter:blur(6px);color:#fff;font:600 13px Inter,system-ui,sans-serif;padding:8px 14px;border-radius:99px;cursor:pointer}
.tabs button:hover{background:rgba(15,23,32,.92)}
.addr{font-weight:700;font-size:1.05rem}
.muted{color:var(--mut);font-size:.9rem;margin-top:4px}
.metaRow{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px}
.pill{display:inline-flex;align-items:center;gap:5px;font-size:.78rem;font-weight:600;padding:4px 10px;border-radius:99px;background:var(--acc2);color:var(--acc)}
.pill.ok{background:var(--okbg);color:var(--ok)}
.pill.warn{background:var(--goldbg);color:var(--gold)}
.pill.neutral{background:var(--line);color:var(--ink)}
.cardHead{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px}
.summary{font-weight:600;font-size:.98rem;margin-top:2px}
.provider{padding:12px 0 2px;border-top:1px solid var(--line);margin-top:10px}
.pTop{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.pName{font-weight:700;font-size:1rem}
.pSub{color:var(--mut);font-size:.84rem;margin-top:3px}
.actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.actions a{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:44px;padding:9px 14px;border-radius:10px;border:1px solid var(--line);color:var(--ink);text-decoration:none;font-size:.88rem;font-weight:600;background:var(--card)}
.actions a.primary{background:var(--acc2);color:var(--acc);border-color:transparent}
.actions a:hover{border-color:var(--acc);color:var(--acc)}
.note{background:var(--goldbg);color:var(--gold);border-radius:10px;padding:9px 11px;font-size:.85rem;margin-top:10px;font-weight:500}
.err{color:var(--gold);font-weight:600}
.asof{font-size:.84rem;color:var(--mut);margin-top:18px;padding:12px 14px;border-radius:14px;border:1px solid var(--line);background:var(--card)}
.asof a{color:var(--acc);font-weight:600;text-decoration:none}
.asof a:hover{text-decoration:underline}
.foot{color:var(--mut);font-size:.82rem;margin-top:18px;text-align:center;line-height:1.55}
.foot a{color:inherit}
.skel{height:14px;border-radius:7px;background:linear-gradient(90deg,var(--line),var(--acc2),var(--line));background-size:200% 100%;animation:sk 1.2s infinite}
@keyframes sk{to{background-position:-200% 0}}
@media(prefers-reduced-motion:reduce){.skel{animation:none}}
[hidden]{display:none!important}
</style>
</head><body>
<wot-bar></wot-bar>
<main>
<span class="chip">⚡ ${escHtml(config.tagline)}</span>
<h1>${escHtml(config.heading)}</h1>
<p class="sub">${escHtml(config.description)}</p>

<div class="search">
 <svg class="ico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
 <input id="q" autocomplete="off" inputmode="search" placeholder="e.g. 632 W 6th Ave or 290 E Herning Ave" aria-label="Alaska street address">
 <button id="clr" class="clr" type="button" aria-label="Clear address" hidden>×</button>
 <div id="sug" hidden></div>
</div>
<div class="examples" id="ex">
 <span>Try:</span>
 ${exampleButtons}
</div>

<section id="out" hidden>
 <div class="card">
  <div class="hero">
   <div class="tabs"><button type="button" id="pinBtn">Center Pin</button></div>
   <div id="map"></div>
  </div>
  <div class="addr" id="addr"></div>
  <div class="metaRow" id="meta"></div>
 </div>
 <div id="cards"></div>
 <div class="asof" id="asof"></div>
</section>

<p class="foot"><b>Disclaimer:</b> ${escHtml(config.disclaimer)}<br><br>No address queries are stored or logged on our servers.${brandFooter}</p>
</main>
<script type="module" src="${escHtml(base)}/shared/bar.js"></script>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
const CFG=${clientCfg};
const BASE=CFG.base;
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeHref=u=>{const s=String(u??"").trim();return /^(https?:\/\/|\/)/i.test(s)?s:"#"};
const store={get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v===null?"":JSON.stringify(v))}catch(e){}}};

let pick=null,map=null,marker=null,timer=null,active=-1,items=[];

$("#q").addEventListener("input",e=>{
  const v=e.target.value.trim();
  $("#clr").hidden=!v;
  clearTimeout(timer);
  if(v.length<3){$("#sug").hidden=true;return}
  timer=setTimeout(()=>doSuggest(v),220);
});

$("#clr").addEventListener("click",()=>{
  $("#q").value="";$("#clr").hidden=true;$("#sug").hidden=true;$("#out").hidden=true;
  store.set("auf1",null);$("#q").focus();
});

$("#q").addEventListener("keydown",async e=>{
  if(e.key==="Escape"){$("#sug").hidden=true;return}
  const b=[...$("#sug").querySelectorAll("button[data-i]")];
  if(!$("#sug").hidden&&b.length&&(e.key==="ArrowDown"||e.key==="ArrowUp")){
    e.preventDefault();
    active=(active+(e.key==="ArrowDown"?1:-1)+b.length)%b.length;
    b.forEach((x,i)=>x.classList.toggle("on",i===active));
    return;
  }
  if(e.key==="Enter"){
    e.preventDefault();
    if(!$("#sug").hidden&&items.length){choose(items[active<0?0:active]);return}
    const v=$("#q").value.trim();
    if(v.length>=3){await doSuggest(v);if(items.length)choose(items[0])}
  }
});

$("#ex").addEventListener("click",async e=>{
  const btn=e.target.closest("button[data-q]");
  if(!btn)return;
  $("#q").value=btn.dataset.q;$("#clr").hidden=false;
  await doSuggest(btn.dataset.q);
  if(items.length)choose(items[0]);
});

$("#pinBtn").addEventListener("click",()=>{
  if(map&&pick)map.setView([pick.lat,pick.lng],14);
});

async function doSuggest(v){
  try{items=await(await fetch(BASE+"/api/suggest?q="+encodeURIComponent(v))).json()}catch(e){items=[]}
  active=-1;
  const s=$("#sug");
  s.innerHTML=items.length
    ? items.map((a,i)=>'<button type="button" data-i="'+i+'">'+esc(a.label)+'</button>').join("")
    : '<button type="button" disabled>No Alaska address found. Try street number, street name, and city.</button>';
  s.hidden=false;
  s.querySelectorAll("button[data-i]").forEach(b=>b.addEventListener("click",()=>choose(items[+b.dataset.i])));
}

async function choose(a){
  if(!a)return;
  $("#sug").hidden=true;$("#q").value=a.label;$("#clr").hidden=false;
  pick=a;store.set("auf1",a);
  await resolve(a);
}

async function resolve(a){
  $("#out").hidden=false;
  $("#addr").textContent=a.label;
  $("#meta").innerHTML='<div class="skel" style="width:55%"></div>';
  $("#cards").innerHTML='<div class="card"><div class="skel" style="width:45%;height:20px;margin-bottom:10px"></div><div class="skel"></div></div>';
  $("#asof").innerHTML="";
  initMap(a);

  let data;
  try{
    const qs=new URLSearchParams({
      lat:a.lat,
      lng:a.lng,
      street:a.street||"",
      region:a.region||"",
      community:a.community||""
    });
    data=await(await fetch(BASE+"/api/lookup?"+qs)).json();
  }catch(e){
    data={error:"Could not reach the utility lookup service. Please try again."};
  }
  if(data.error){
    $("#meta").innerHTML='<span class="err">'+esc(data.error)+'</span>';
    $("#cards").innerHTML="";
    return;
  }

  const pills=[];
  if(data.area?.city)pills.push('<span class="pill neutral">'+esc(data.area.city)+'</span>');
  for(const s of data.services||[]){
    if(s.status==="confirmed"&&s.providers?.[0]){
      const short=s.providers[0].name.replace(/\s*\(.*?\)/g,"").replace(/\s+Association.*$/,"").replace(/\s+Natural Gas.*$/,"").replace(/\s+Utility.*$/,"");
      pills.push('<span class="pill ok">'+esc(s.label.split(" ")[0])+': '+esc(short)+'</span>');
    }
  }
  $("#meta").innerHTML=pills.join("");
  renderCards(data.services||[]);
  renderAsOf(data);
}

function statusPill(status){
  if(status==="confirmed")return '<span class="pill ok">Mapped service area</span>';
  if(status==="likely")return '<span class="pill warn">Likely / confirm</span>';
  if(status==="check")return '<span class="pill">Check availability</span>';
  if(status==="unavailable")return '<span class="pill neutral">Not mapped here</span>';
  return '<span class="pill warn">Confirm with landlord</span>';
}

function renderProvider(p){
  const acts=[];
  if(p.startServiceUrl){
    acts.push('<a class="primary" href="'+esc(safeHref(p.startServiceUrl))+'" target="_blank" rel="noopener">'+esc(p.actionLabel||"Start service")+' ↗</a>');
  }
  if(p.phone){
    acts.push('<a href="tel:'+esc(p.phone.replace(/[^\d+]/g,""))+'">'+esc(p.phone)+'</a>');
  }
  if(p.tollFree){
    acts.push('<a href="tel:'+esc(p.tollFree.replace(/[^\d+]/g,""))+'">Toll-free: '+esc(p.tollFree)+'</a>');
  }
  for(const ap of p.altPhones||[]){
    acts.push('<a href="tel:'+esc(ap.phone.replace(/[^\d+]/g,""))+'">'+esc(ap.label)+': '+esc(ap.phone)+'</a>');
  }
  if(p.website&&p.website!==p.startServiceUrl){
    acts.push('<a href="'+esc(safeHref(p.website))+'" target="_blank" rel="noopener">Official site ↗</a>');
  }
  return '<div class="provider">'+
    '<div class="pTop"><span class="pName">'+esc(p.name)+'</span>'+(p.certificate?'<span class="pill neutral">RCA Cert #'+esc(p.certificate)+'</span>':'')+'</div>'+
    (p.note?'<div class="pSub">'+esc(p.note)+'</div>':'')+
    (acts.length?'<div class="actions">'+acts.join("")+'</div>':'')+
  '</div>';
}

function renderCards(services){
  $("#cards").innerHTML=services.map(s=>{
    const extraLink=s.actionLink
      ?'<div class="actions"><a class="primary" href="'+esc(safeHref(s.actionLink.url))+'">'+esc(s.actionLink.label)+' ↗</a></div>'
      :"";
    return '<div class="card">'+
      '<div class="cardHead"><h2>'+esc(s.label)+'</h2>'+statusPill(s.status)+'</div>'+
      '<div class="summary">'+esc(s.summary)+'</div>'+
      (s.note?'<div class="note">'+esc(s.note)+'</div>':'')+
      (s.providers||[]).map(renderProvider).join("")+
      extraLink+
    '</div>';
  }).join("");
}

function renderAsOf(data){
  const label=data.lastValidatedLabel||data.lastValidated||"";
  const prefix=data.stale
    ? '<b>Could not re-verify since '+esc(label)+'</b> (directory checks may be out of date).'
    : '<b>Last validated '+esc(label)+'</b> against official utility websites and public GIS layers.';
  const links=(data.sources||[]).map(s=>'<a href="'+esc(safeHref(s.url))+'" target="_blank" rel="noopener">'+esc(s.label)+'</a>').join(" · ");
  $("#asof").innerHTML=prefix+'<br>Sources: '+links;
}

function initMap(a){
  if(typeof L==="undefined")return;
  if(!map){
    map=L.map("map",{zoomControl:false,scrollWheelZoom:false,attributionControl:true}).setView([a.lat,a.lng],14);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(map);
  }else{
    map.setView([a.lat,a.lng],14);
  }
  if(marker)marker.remove();
  marker=L.circleMarker([a.lat,a.lng],{radius:8,color:"#fff",weight:3,fillColor:"#1e5a8a",fillOpacity:1}).addTo(map);
  setTimeout(()=>map.invalidateSize(),50);
}

document.addEventListener("click",e=>{if(!e.target.closest(".search"))$("#sug").hidden=true});
const saved=store.get("auf1");
if(saved&&saved.lat){$("#q").value=saved.label;$("#clr").hidden=false;pick=saved;resolve(saved)}
</script>
</body></html>`;
}
