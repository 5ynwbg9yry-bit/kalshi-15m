/* Live trade callout card. Data: https://174-138-87-89.sslip.io/callout.json every 10 s; fallback = last snapshot in localStorage. Auto-trading stays on. */
(function(){
const LIVE="https://174-138-87-89.sslip.io/callout.json", POLL=10000, LS="kalshi_callout_last1", TZ="America/New_York";
const card=document.getElementById("callout-card"); if(!card) return;
const esc=s=>String(s??"").replace(/[&<>]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[m]));
const c$=x=>x==null?"—":(Math.round(x*100))+"¢";
const money=x=>x==null?"—":(x<0?"−$":"+$")+Math.abs(x).toFixed(2);
const pct=x=>x==null?"—":(x*100).toFixed(0)+"%";
const pill=st=>{
  const map={posted:"",filled:"",triggered:"",took_profit:"pos",settled_win:"pos",settled_loss:"neg",unfilled:"",skipped_window_cap:"warn",skipped_portfolio:"warn",skipped_ask:"warn",not_posted:"warn"};
  return `pill ${map[st]||""}`;
};
function age(ts){
  if(!ts) return "connecting…";
  const a=Math.max(0,Math.round(Date.now()/1000-ts));
  return a<90?`updated ${a}s ago`:`updated ${Math.round(a/60)} min ago`;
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
  return `<div class="co-row">
    <div class="co-top">
      <div class="co-coin">${esc(r.coin)} ${sideHtml(r)}</div>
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
    return `<tr>
      <td>${esc(t)}</td>
      <td><b>${esc(r.coin)}</b></td>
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
  if(!t.settled) return "no settled callouts yet today";
  const rate=t.win_rate==null?"":` (${pct(t.win_rate)})`;
  return `today ${t.wins}–${t.losses}${rate}`;
}
function draw(d, stale){
  const w=d.window||{};
  const staleLab=stale?" · cached":"";
  const sub=`${esc(w.label||"")} · live 2.5× fade, same as the bot · auto-trading is on · <span id="co-age">${esc(age(d.ts))}${staleLab}</span>`;
  let main;
  if(d.callouts&&d.callouts.length){
    main=d.callouts.map(one).join("");
  }else{
    const em=(d.empty||{});
    const closest=em.closest?` Closest: <b>${esc(em.closest.coin)}</b> ${esc(String(em.closest.ratio))}× vs ${esc(String(em.closest.mult||2.5))}×${em.closest.regime?` (${esc(em.closest.regime)})`:""}.`:"";
    main=`<div class="co-empty">${esc(em.message||"No callout this window")}${closest}</div>`;
  }
  card.innerHTML=`<h2>Callout <span>${sub}</span></h2>
    ${main}
    <h2 style="margin-top:16px">Today’s callouts <span>${esc(wr(d))}</span></h2>
    ${todayTable(d)}
    <div class="sub" style="margin-top:8px">When a coin triggers, post a maker limit at the stated price (opening ask −2¢, never above 75¢). Sell at 90¢ or hold to the close. The bot takes the same trade automatically. W1–W5, learner T-5/T-7, yesterday’s high/low and the New York first-hour tag are warnings only — they do not change the live rules.</div>`;
}
async function tick(){
  try{
    const r=await fetch(LIVE,{cache:"no-store"});
    if(!r.ok) throw 0;
    const d=await r.json();
    if(!d||d.ok===false) throw 0;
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
