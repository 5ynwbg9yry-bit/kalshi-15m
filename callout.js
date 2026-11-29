/* Live trade callout card. Data: https://174-138-87-89.sslip.io/callout.json every 10 s; fallback = last snapshot in localStorage. Auto-trading stays on. Late-window paper feed: /late.json (coming soon if missing). Mode switch POSTs to /mode with a passcode; the token is never stored in the page. */
(function(){
const HOST="https://174-138-87-89.sslip.io";
const LIVE=HOST+"/callout.json", LATE=HOST+"/late.json", MODE=HOST+"/mode", POLL=10000, LS="kalshi_callout_last1", TZ="America/New_York";
const card=document.getElementById("callout-card"); if(!card) return;
const esc=s=>String(s??"").replace(/[&<>]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[m]));
const c$=x=>x==null?"—":(Math.round(x*100))+"¢";
const money=x=>x==null?"—":(x<0?"−$":"+$")+Math.abs(x).toFixed(2);
const pct=x=>x==null?"—":(x*100).toFixed(0)+"%";
const pill=st=>{
  const map={posted:"",filled:"",triggered:"",took_profit:"pos",settled_win:"pos",settled_loss:"neg",unfilled:"",skipped_window_cap:"warn",skipped_portfolio:"warn",skipped_ask:"warn",not_posted:"warn"};
  return `pill ${map[st]||""}`;
};
let LAST=null, LATE_D=null, LATE_MISSING=true, MODE_MSG="", SHOW_FORM=false;
function age(ts){
  if(!ts) return "connecting…";
  const a=Math.max(0,Math.round(Date.now()/1000-ts));
  return a<90?`updated ${a}s ago`:`updated ${Math.round(a/60)} min ago`;
}
function execOf(d){
  const e=(d&&d.exec)||{};
  return (e.applied_mode||e.mode||"live");
}
function sideHtml(r){
  const side=esc(r.side||"—");
  const dir=r.dir?` (${esc(r.dir)})`:"";
  const cls=r.dir==="UP"?"up":(r.dir==="DOWN"?"dn":"");
  return `<span class="${cls}"><b>Buy ${side}</b>${dir}</span>`;
}
function one(r){
  const exp=r.expires_et?`Expires ${esc(r.expires_et)}`:(r.cancel_s?`Expires +${r.cancel_s}s`:"Expires +120s");
  const pnl=(r.status==="took_profit"||r.status==="settled_win"||r.status==="settled_loss")&&r.pnl!=null
    ?` <span class="${r.pnl>0?"up":"dn"}">${money(r.pnl)}</span>`:"";
  const ratio=r.ratio!=null?` · ${r.ratio}×` : "";
  const paper=r.exec==="paper"?` <span class="pill warn">PAPER</span>`:"";
  return `<div class="co-row">
    <div class="co-top">
      <div class="co-coin">${esc(r.coin)} ${sideHtml(r)}${paper}</div>
      <span class="${pill(r.status)}">${esc(r.status_label||r.status||"")}${pnl}</span>
    </div>
    <div class="co-meta">
      <span>Limit <b>${c$(r.limit)}</b></span>
      <span>Take-profit <b>${c$(r.tp)}</b></span>
      <span>Size <b>${r.size??"—"}</b></span>
      <span>${esc(exp)}</span>${ratio?`<span class="hide-s">${ratio.slice(3)}</span>`:""}
    </div>
    <div class="co-warn">${esc(r.warning_line||"")}</div>
  </div>`;
}
function todayTable(d){
  const rows=(d.today&&d.today.rows)||[];
  if(!rows.length) return `<div class="sub">No callouts yet today.</div>`;
  const body=rows.map(r=>{
    const t=(r.time_et||"").replace(/^Nov \d+ /," ").replace(/ ET$/,"");
    const pnl=r.pnl==null?"":`<span class="${r.pnl>0?"up":"dn"}">${money(r.pnl)}</span>`;
    const paper=r.exec==="paper"?` <span class="pill warn">paper</span>`:"";
    return `<tr>
      <td>${esc(t)}</td>
      <td><b>${esc(r.coin)}</b>${paper}</td>
      <td>${esc(r.side||"")}${r.dir?` <span class="sub">${esc(r.dir)}</span>`:""}</td>
      <td class="r">${c$(r.limit)}</td>
      <td class="r">${r.size??"—"}</td>
      <td>${esc(r.status_label||r.status||"")} ${pnl}</td>
    </tr>`;
  }).join("");
  return `<div class="scroll"><table><thead><tr><th>Time</th><th>Coin</th><th>Side</th><th class="r">Limit</th><th class="r">Size</th><th>Outcome</th></tr></thead><tbody>${body}</tbody></table></div>`;
}
function wr(d){
  const t=d.today||{};
  const live=t.settled?`live ${t.wins}–${t.losses}${t.win_rate==null?"":" ("+pct(t.win_rate)+")"}`:"no settled live callouts yet today";
  if(!t.paper_settled) return live;
  return live+` · paper ${t.paper_wins}–${t.paper_losses}${t.paper_win_rate==null?"":" ("+pct(t.paper_win_rate)+")"}`;
}
function lateBlock(){
  const title=`<h2>Late-window calls (T-7–close) <span>paper feed</span></h2>`;
  if(LATE_MISSING || !LATE_D || LATE_D.ok===false || LATE_D.coming_soon){
    return `<div class="co-late">${title}<div class="co-empty" style="font-weight:500">Coming soon</div></div>`;
  }
  const rows=LATE_D.callouts||LATE_D.calls||LATE_D.rows||LATE_D.items||[];
  if(!rows.length){
    const msg=LATE_D.empty&&(LATE_D.empty.message||LATE_D.empty.msg)||LATE_D.message||LATE_D.msg||"No late-window call this window";
    return `<div class="co-late">${title}<div class="co-empty" style="font-weight:500">${esc(msg)}</div></div>`;
  }
  const html=rows.map(r=>{
    if(typeof r==="string") return `<div class="co-row"><div class="co-warn">${esc(r)}</div></div>`;
    const coin=r.coin||r.ticker||r.symbol||"";
    const side=r.side||"";
    const dir=r.dir||"";
    const st=r.status_label||r.status||r.state||"";
    const lim=r.limit??r.px??r.price;
    const size=r.size??r.count;
    const tp=r.tp??r.take_profit;
    const warn=r.warning_line||r.note||r.why||"";
    return `<div class="co-row">
      <div class="co-top"><div class="co-coin">${esc(String(coin))} ${side?sideHtml({side:String(side).toUpperCase(),dir:dir}):""} <span class="pill warn">PAPER</span></div>
      ${st?`<span class="${pill(r.status||"")}">${esc(st)}</span>`:""}</div>
      <div class="co-meta">${lim!=null?`<span>Limit <b>${c$(+lim)}</b></span>`:""}${tp!=null?`<span>Take-profit <b>${c$(+tp)}</b></span>`:""}${size!=null?`<span>Size <b>${esc(size)}</b></span>`:""}</div>
      ${warn?`<div class="co-warn">${esc(warn)}</div>`:""}
    </div>`;
  }).join("");
  return `<div class="co-late">${title}${html}</div>`;
}
function modeBar(d){
  const e=(d&&d.exec)||{};
  const mode=execOf(d);
  const pending=!!e.pending;
  const isLive=mode==="live";
  const pillCls=isLive?"pill pos":"pill warn";
  const label=isLive?"LIVE":"PAPER";
  const next=isLive?"paper":"live";
  const pendingLab=pending?` <span class="sub">${isLive?"switch to paper pending":"switch to live applies between windows"}</span>`:"";
  const form=SHOW_FORM?`<span class="co-form">
      <input type="password" id="co-pass" placeholder="Passcode" autocomplete="off" spellcheck="false">
      <button type="button" data-co="confirm" data-next="${next}">Confirm ${next}</button>
      <button type="button" data-co="cancel">Cancel</button>
    </span>`:`<button type="button" data-co="open">Switch to ${next==="paper"?"Paper":"Live"}</button>`;
  return `<div class="co-mode">
    <span class="${pillCls}">${label}</span>${pendingLab}
    ${form}
    <span class="sub" id="co-mode-msg">${esc(MODE_MSG)}</span>
  </div>`;
}
function draw(d, stale){
  LAST=d;
  const w=d.window||{};
  const staleLab=stale?" · cached":"";
  const mode=execOf(d);
  const sub=`${esc(w.label||"")} · ${mode==="paper"?"PAPER (no live orders)":"live 2.5× fade, same as the bot"} · <span id="co-age">${esc(age(d.ts))}${staleLab}</span>`;
  let main;
  if(d.callouts&&d.callouts.length){
    main=d.callouts.map(one).join("");
  }else{
    const em=(d.empty||{});
    const closest=em.closest?` Closest: <b>${esc(em.closest.coin)}</b> ${esc(String(em.closest.ratio))}× vs ${esc(String(em.closest.mult||2.5))}×${em.closest.regime?` (${esc(em.closest.regime)})`:""}.`:"";
    main=`<div class="co-empty">${esc(em.message||"No callout this window")}${closest}</div>`;
  }
  card.innerHTML=`<h2>Callout <span>${sub}</span></h2>
    ${modeBar(d)}
    ${main}
    ${lateBlock()}
    <h2 style="margin-top:16px">Today’s callouts <span>${esc(wr(d))}</span></h2>
    ${todayTable(d)}
    <div class="sub" style="margin-top:8px">When a coin triggers, post a maker limit at the stated price (opening ask −2¢, never above 75¢). Sell at 90¢ or hold to the close. In Live the bot takes the same trade automatically. Paper mode keeps the same triggers, sizing and 90¢ exit but sends no orders. W1–W5, learner T-5/T-7, yesterday’s high/low and the New York first-hour tag are warnings only — they do not change the live rules.</div>`;
  if(SHOW_FORM){const inp=card.querySelector("#co-pass"); if(inp) inp.focus();}
}
card.addEventListener("click", async ev=>{
  const btn=ev.target.closest("[data-co]"); if(!btn) return;
  const act=btn.getAttribute("data-co");
  if(act==="open"){ SHOW_FORM=true; MODE_MSG=""; if(LAST) draw(LAST,false); return; }
  if(act==="cancel"){ SHOW_FORM=false; MODE_MSG=""; if(LAST) draw(LAST,false); return; }
  if(act==="confirm"){
    const inp=card.querySelector("#co-pass");
    const pass=inp?inp.value:"";
    const next=btn.getAttribute("data-next")||"paper";
    if(!pass){ MODE_MSG="Enter the passcode"; if(LAST) draw(LAST,false); return; }
    MODE_MSG="Switching…"; if(LAST) draw(LAST,false);
    try{
      const r=await fetch(MODE,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({mode:next,passcode:pass}),cache:"no-store"});
      const j=await r.json().catch(()=>({}));
      if(r.status===401){ MODE_MSG="Wrong passcode"; SHOW_FORM=true; }
      else if(r.status===429){ MODE_MSG="Too many tries — wait and try again"; SHOW_FORM=true; }
      else if(!r.ok||j.ok===false){ MODE_MSG=j.error||("Could not switch ("+r.status+")"); SHOW_FORM=true; }
      else {
        SHOW_FORM=false;
        MODE_MSG=j.message||("Mode set to "+next);
        if(LAST){ LAST.exec=j; }
      }
    }catch(e){ MODE_MSG="Network error"; SHOW_FORM=true; }
    if(LAST) draw(LAST,false);
    tick();
  }
});
async function tick(){
  try{
    const r=await fetch(LIVE,{cache:"no-store"});
    if(!r.ok) throw 0;
    const d=await r.json();
    if(!d||d.ok===false) throw 0;
    try{
      const lr=await fetch(LATE,{cache:"no-store"});
      if(lr.ok){ const ld=await lr.json(); LATE_MISSING=!ld||ld.ok===false||!!ld.coming_soon; LATE_D=ld; }
      else { LATE_MISSING=true; LATE_D=null; }
    }catch(e){ LATE_MISSING=true; LATE_D=null; }
    draw(d,false);
    try{localStorage.setItem(LS,JSON.stringify(d))}catch(e){}
  }catch(e){
    try{
      const d=JSON.parse(localStorage.getItem(LS));
      if(d) draw(d,true);
      else card.innerHTML=`<h2>Callout <span>offline</span></h2><div class="sub">Couldn’t reach the live callout feed.</div>`;
    }catch(_){
      card.innerHTML=`<h2>Callout <span>offline</span></h2><div class="sub">Couldn’t reach the live callout feed.</div>`;
    }
  }
}
tick(); setInterval(tick,POLL);
})();
