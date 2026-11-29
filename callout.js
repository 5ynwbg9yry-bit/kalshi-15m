/* Live trade callout card. Data: https://174-138-87-89.sslip.io/callout.json every 10 s; fallback = last snapshot in localStorage. Auto-trading stays on. Late calls (watch only): /late.json from kalshi-late-callouts. Mode switch POSTs to /mode with a passcode; the token is never stored in the page. */
(function(){
const HOST="https://174-138-87-89.sslip.io";
const LIVE=HOST+"/callout.json", LATE=HOST+"/late.json", MODE=HOST+"/mode", POLL=10000, LS="kalshi_callout_last1", TZ="America/New_York";
const card=document.getElementById("callout-card"); if(!card) return;
const esc=s=>String(s??"").replace(/[&<>]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[m]));
const c$=x=>x==null?"—":(Math.round(x*100))+"¢";
const money=x=>x==null?"—":(x<0?"−$":"+$")+Math.abs(x).toFixed(2);
const pct=x=>x==null?"—":(x*100).toFixed(0)+"%";
const pill=st=>{
  const map={posted:"act",filled:"act",triggered:"act",took_profit:"pos",settled_win:"pos",settled_loss:"neg",unfilled:"",skipped_window_cap:"warn",skipped_portfolio:"warn",skipped_ask:"warn",not_posted:"warn"};
  return `pill ${map[st]||""}`;
};
function statusLab(r){
  const s=r.status_label||r.status||"";
  if(/skipped \(portfolio cap\)/i.test(s)) return "Portfolio cap";
  if(/skipped \(window cap\)/i.test(s)) return "Window cap";
  return s;
}
const QUIET={skipped_window_cap:1,skipped_portfolio:1,skipped_ask:1,not_posted:1,unfilled:1};
let LAST=null, LATE_D=null, LATE_MISSING=true, MODE_MSG="", SHOW_FORM=false, STALE=false;
function age(ts){
  if(!ts) return "connecting…";
  const a=Math.max(0,Math.round(Date.now()/1000-ts));
  return a<90?`updated ${a}s ago`:`updated ${Math.round(a/60)} min ago`;
}
function leftLabel(d){
  const w=(d&&d.window)||{};
  let s=null;
  if(w.close_ts) s=w.close_ts-Date.now()/1000;
  else if(w.s_left!=null && d.ts) s=w.s_left-(Date.now()/1000-d.ts);
  if(s==null) return "";
  if(s<=0) return "window closed";
  const m=Math.floor(s/60), sec=Math.floor(s%60);
  return m+":"+String(sec).padStart(2,"0")+" left";
}
function tickClock(){
  if(!LAST) return;
  const ageEl=card.querySelector("#co-age");
  const leftEl=card.querySelector("#co-left");
  if(ageEl) ageEl.textContent=age(LAST.ts)+(STALE?" · cached":"");
  if(leftEl) leftEl.textContent=leftLabel(LAST);
  card.querySelectorAll("[data-cd]").forEach(el=>{const t=+el.getAttribute("data-cd"); if(t){ const v=cd(t); el.textContent=(v==="closed"&&el.hasAttribute("data-next"))?"a moment":v; }});
}
function execOf(d){
  const e=(d&&d.exec)||{};
  return (e.applied_mode||e.mode||"live");
}
function sideHtml(r){
  const dir=(r.dir||"").toUpperCase();
  const cls=dir==="UP"?"up":(dir==="DOWN"?"dn":"");
  const action=dir==="UP"||dir==="DOWN"?`BUY ${esc(dir)}`: `Buy ${esc(r.side||"—")}`;
  const side=r.side && (dir==="UP"||dir==="DOWN")?` <span class="co-side">${esc(r.side)}</span>`:"";
  return `<span class="${cls} co-action">${action}</span>${side}`;
}
function chips(line){
  if(!line) return "";
  const parts=String(line).split(/\s*·\s*/).flatMap(p=>p.split(/;\s*(?=T-\d)/));
  const out=[];
  for(let t of parts){
    t=t.trim(); if(!t) continue;
    let cls="co-chip", lab=t, m;
    if((m=t.match(/^W1–W5\s*(.*)$/i))){
      lab=/pending/i.test(m[1]||t)?"W1–W5 pending":t;
      cls+=" co-chip-mute";
    }else if((m=t.match(/^(T-\d)\s+(agrees|disagrees|pending)(?:\s*\(P=([0-9.]+)\))?/i))){
      const verb=m[2].toLowerCase();
      const p=m[3]!=null?` ${Math.round(+m[3]*100)}%`:"";
      lab=verb==="pending"?`${m[1]} pending`:`${m[1]} ${verb}${p}`;
      cls+=verb==="agrees"?" co-chip-ok":verb==="disagrees"?" co-chip-bad":" co-chip-mute";
    }else if(/broke past yesterday/i.test(t)){ lab="broke yesterday's high/low"; cls+=" co-chip-note"; }
    else if(/ran into yesterday/i.test(t)){ lab="rejected yesterday's level"; cls+=" co-chip-note"; }
    else if(/not near yesterday/i.test(t)){ lab="not near yesterday's levels"; cls+=" co-chip-mute"; }
    else if(/NY first-hour.*not available/i.test(t)){ lab="NY first hour n/a"; cls+=" co-chip-mute"; }
    else if(/NY first-hour/i.test(t)){ lab=t.replace(/NY first-hour tag/i,"NY first hour"); cls+=" co-chip-note"; }
    else if(/portfolio cap/i.test(t)){ lab="portfolio cap"; cls+=" co-chip-bad"; }
    else if(/window cap/i.test(t)){ lab="window cap"; cls+=" co-chip-bad"; }
    out.push(`<span class="${cls}">${esc(lab)}</span>`);
  }
  return out.length?`<div class="co-chips">${out.join("")}</div>`:"";
}
function one(r){
  const exp=r.expires_et?esc(r.expires_et):(r.cancel_s?`+${r.cancel_s}s`:"+120s");
  const pnl=(r.status==="took_profit"||r.status==="settled_win"||r.status==="settled_loss")&&r.pnl!=null
    ?` <span class="${r.pnl>0?"up":"dn"}">${money(r.pnl)}</span>`:"";
  const paper=r.exec==="paper"?`<span class="pill warn">Paper</span>`:"";
  return `<div class="co-signal">
    <div class="co-hero">
      <div class="co-hero-main">
        <div class="co-coin">${esc(r.coin)}</div>
        ${sideHtml(r)}
        <div class="co-px">${c$(r.limit)}</div>
      </div>
      <div class="co-hero-r">
        <span class="${pill(r.status)}">${esc(r.status_label||r.status||"")}${pnl}</span>
        ${paper}
      </div>
    </div>
    <div class="co-meta">
      <div><div class="k">Limit</div><div class="v">${c$(r.limit)}</div></div>
      <div><div class="k">Take-profit</div><div class="v">${c$(r.tp)}</div></div>
      <div><div class="k">Size</div><div class="v">${r.size??"—"}</div></div>
      <div><div class="k">Expires</div><div class="v">${exp}</div></div>
      ${r.ratio!=null?`<div><div class="k">Trigger</div><div class="v">${esc(String(r.ratio))}×</div></div>`:""}
    </div>
    ${chips(r.warning_line||"")}
  </div>`;
}
function todayList(d){
  const rows=(d.today&&d.today.rows)||[];
  if(!rows.length) return `<div class="sub">No callouts yet today.</div>`;
  const body=rows.map(r=>{
    const raw=r.time_et||"";
    const t=raw.replace(/^[A-Z][a-z]{2} \d+\s+/,"").replace(/ ET$/,"").replace(/:(\d{2})(?=\s)/,"").trim();
    const pnl=r.pnl==null?"":`<div class="${r.pnl>0?"up":"dn"}">${money(r.pnl)}</div>`;
    const paper=r.exec==="paper"?` <span class="pill warn">paper</span>`:"";
    const quiet=QUIET[r.status]?" co-quiet":"";
    const dir=r.dir?` <span class="co-tdir ${r.dir==="UP"?"up":(r.dir==="DOWN"?"dn":"")}">${esc(r.side||"")} · ${esc(r.dir)}</span>`:` <span class="co-tdir">${esc(r.side||"")}</span>`;
    return `<div class="co-trow${quiet}">
      <div class="co-twhen">${esc(t)}</div>
      <div>
        <div class="co-tline"><b>${esc(r.coin)}</b>${dir}${paper}</div>
        <div class="co-tsub">${c$(r.limit)} × ${r.size??"—"}</div>
      </div>
      <div class="co-tout"><div class="${pill(r.status)}">${esc(statusLab(r))}</div>${pnl}</div>
    </div>`;
  }).join("");
  return `<div class="co-today">${body}</div>`;
}
function wr(d){
  const t=d.today||{};
  const live=t.settled?`${t.wins}–${t.losses}${t.win_rate==null?"":" · "+pct(t.win_rate)}`:"no settled live callouts yet";
  if(!t.paper_settled) return live;
  return live+` · paper ${t.paper_wins}–${t.paper_losses}${t.paper_win_rate==null?"":" · "+pct(t.paper_win_rate)}`;
}
const LATE_K_ORDER={STRONG:0,LEAN:1};
function cd(ts){
  if(!ts) return "";
  const s=ts-Date.now()/1000;
  if(s<=0) return "closed";
  const m=Math.floor(s/60), sec=Math.floor(s%60);
  return m+":"+String(sec).padStart(2,"0");
}
function lateRec(r){
  if(!r) return "—";
  const n=(r.today_w||0)+(r.today_l||0);
  return n?`${r.today_w}–${r.today_l} <span class="${r.today_pnl>=0?"up":"dn"}">${money(r.today_pnl)}</span>`:"no settled calls";
}
function calSvg(c){
  const b=(c&&c.buckets)||[];
  const W=120,H=120,P=14, x=v=>P+(v-50)/50*(W-2*P), y=v=>H-P-(v)/100*(H-2*P);
  const pts=b.map(q=>`<circle cx="${x(q.stated).toFixed(1)}" cy="${y(q.hit).toFixed(1)}" r="${Math.max(2.5,Math.min(6,Math.sqrt(q.n)))}" class="lc-dot"><title>${esc(q.bucket)}: stated ${q.stated}% · hit ${q.hit}% · n=${q.n}</title></circle>`).join("");
  const line=b.length>1?`<polyline class="lc-line" points="${b.map(q=>x(q.stated).toFixed(1)+","+y(q.hit).toFixed(1)).join(" ")}"/>`:"";
  return `<svg viewBox="0 0 ${W} ${H}" class="lt-svg" role="img" aria-label="Calibration: stated vs hit">
    <line x1="${x(50)}" y1="${y(50)}" x2="${x(100)}" y2="${y(100)}" class="lc-diag"/>
    <text x="${P}" y="${H-2}" class="lc-ax">50%</text><text x="${W-P-14}" y="${H-2}" class="lc-ax">100%</text>
    ${line}${pts}</svg>`;
}
function lateRow(r){
  const dir=r.word==="UP"?"up":"dn";
  const tier=r.tier==="A"?`<span class="pill pos lt-tier">A · strong</span>`:`<span class="pill warn lt-tier">B · lean</span>`;
  const why=(r.reasons||[]).slice(0,3).map(t=>`<span class="co-chip co-chip-ok">${esc(t)}</span>`).join("");
  const opp=(r.against||[]).slice(0,2).map(t=>`<span class="co-chip co-chip-bad">${esc(t)}</span>`).join("");
  const inv=(r.invalid_if||[]).length?`<div class="lt-inv">Invalid if: ${esc(r.invalid_if.join(" · "))}</div>`:"";
  const edge=r.edge_after_fee==null?"—":(r.edge_after_fee>=0?"+":"−")+Math.abs(Math.round(r.edge_after_fee*100))+"¢";
  return `<div class="lt-row">
    <div class="lt-top">
      <span class="lt-coin">${esc(r.coin)}</span>
      <span class="lt-act ${dir}">BUY ${esc(r.word)}</span>
      <span class="lt-px">${c$(r.side_ask)}</span>
      ${tier}
      <span class="lt-cd" data-cd="${r.close_ts||""}">${cd(r.close_ts)}</span>
    </div>
    <div class="lt-sub">needs <b>${r.needs_pct!=null?r.needs_pct.toFixed(0):"—"}%</b> · we hit <b>${r.hit_pct!=null?r.hit_pct.toFixed(0):"—"}%</b> · edge <b>${edge}</b> after fees · T-${esc(r.k)} min</div>
    <div class="co-chips">${why}${opp}</div>
    ${inv}
  </div>`;
}
function lateBlock(){
  const badge=`<span class="pill warn lt-badge">WATCH ONLY: paper test, not a trade signal yet</span>`;
  const head=(sub)=>`<div class="lt-head"><h2 class="lt-h">Late calls <span>${sub}</span></h2>${badge}</div>`;
  if(LATE_MISSING || !LATE_D || LATE_D.ok===false || LATE_D.coming_soon)
    return `<div class="lt-wrap">${head("T-7 · T-6 · T-5 · T-3")}<div class="sub">Late-call feed is starting…</div></div>`;
  const d=LATE_D, rows=d.callouts||[];
  const calls=rows.filter(r=>r.verdict==="STRONG"||r.verdict==="LEAN").sort((a,b)=>(LATE_K_ORDER[a.verdict]-LATE_K_ORDER[b.verdict])||((b.edge_after_fee||0)-(a.edge_after_fee||0)));
  const nocall=rows.filter(r=>!(r.verdict==="STRONG"||r.verdict==="LEAN"));
  const nxt=d.next_checkpoint_ts?`next check in <span data-cd="${d.next_checkpoint_ts}" data-next="1">${cd(d.next_checkpoint_ts)}</span>`:"";
  const sub=[d.checkpoint_k?`T-${d.checkpoint_k}`:"", d.window_close_et?`window closes ${esc(d.window_close_et)}`:"", nxt].filter(Boolean).join(" · ");
  const rec=d.record||{};
  const recLine=`<div class="lt-rec"><span>Today</span><span><b>A</b> ${lateRec(rec.A)}</span><span><b>B</b> ${lateRec(rec.B)}</span><span class="lt-faint">scored at the real ask + fee</span></div>`;
  const reasonsOf=r=>(r.reasons&&r.reasons[0])||r.quality||"";
  const groups={};
  nocall.forEach(r=>{let g=reasonsOf(r); g=/already priced/.test(g)?"already priced":/outside 20-80c/.test(g)?"price outside 20–80¢":/data not trustworthy|missing|one-sided/.test(g)?"data not trustworthy":"no edge"; (groups[g]=groups[g]||[]).push(r.coin);});
  const nc=Object.keys(groups).length?`<div class="lt-nocall">No call: ${Object.entries(groups).map(([g,cs])=>`<span><b>${esc(cs.join(", "))}</b> ${esc(g)}</span>`).join(" · ")}</div>`:"";
  const body=!d.checkpoint_k?`<div class="lt-empty">Waiting for the next check (T-7, T-6, T-5, T-3 before each close).</div>`
    :calls.length?calls.map(lateRow).join(""):`<div class="lt-empty">No late call at T-${esc(d.checkpoint_k)}. Fewer, better calls: most windows are already priced right.</div>`;
  const c=d.calibration||{};
  const cal=`<div class="lt-cal">${calSvg(c)}<div class="lt-cal-t"><div><b>Calibration</b> · ${c.n||0} settled calls</div>
    ${c.n?`<div>Brier: ours ${(+c.brier_fair).toFixed(4)} · market ${(+c.brier_market).toFixed(4)} <span class="lt-faint">(lower is better)</span></div>`:`<div class="lt-faint">Fills in as windows settle.</div>`}
    ${(c.buckets||[]).map(q=>`<div class="lt-faint">${esc(q.bucket)}: said ${q.stated}% → hit ${q.hit}% (n=${q.n})</div>`).join("")}</div></div>`;
  return `<div class="lt-wrap">${head(sub)}${recLine}${body}${nc}${cal}</div>`;
}
function modeBar(d){
  const e=(d&&d.exec)||{};
  const mode=execOf(d);
  const pending=!!e.pending;
  const isLive=mode==="live";
  const pillCls=isLive?"pill pos":"pill warn";
  const label=isLive?"Live":"Paper";
  const next=isLive?"paper":"live";
  const note=pending
    ?(isLive?"Switch to paper pending":"Switch to live applies between windows")
    :(isLive?"Auto-trading on · 2.5× fade":"Paper mode · no live orders");
  const form=SHOW_FORM?`<span class="co-form">
      <input type="password" id="co-pass" placeholder="Passcode" autocomplete="off" spellcheck="false">
      <button type="button" data-co="confirm" data-next="${next}">Confirm ${next}</button>
      <button type="button" data-co="cancel">Cancel</button>
    </span>`:`<button type="button" data-co="open">Switch to ${next==="paper"?"Paper":"Live"}</button>`;
  return `<div class="co-mode">
    <span class="co-mode-k">Trading</span>
    <span class="${pillCls}">${label}</span>
    <span class="co-mode-note">${esc(note)}</span>
    <span class="co-mode-actions">${form}</span>
    <span class="sub" id="co-mode-msg">${esc(MODE_MSG)}</span>
  </div>`;
}
function headSub(d, stale){
  const w=d.window||{};
  const bits=[];
  if(w.label) bits.push(esc(w.label));
  bits.push(`<span id="co-left">${esc(leftLabel(d))}</span>`);
  bits.push(`<span id="co-age">${esc(age(d.ts))}${stale?" · cached":""}</span>`);
  return bits.join(" · ");
}
function emptyHtml(d){
  const em=(d.empty||{});
  const c=em.closest;
  let sub="";
  if(c){
    const ratio=c.ratio!=null?Number(c.ratio).toFixed(2).replace(/\.?0+$/,"")+"×":esc(String(c.ratio||""));
    const need=c.mult!=null?`${esc(String(c.mult))}×`: "2.5×";
    const regime=c.regime?` · ${esc(c.regime)}`:"";
    sub=`<div class="co-empty-s">Closest: <b>${esc(c.coin)}</b> at ${ratio}${regime}. Trigger is ${need}.</div>`;
  }
  return `<div class="co-empty"><div class="co-empty-t">${esc(em.message||"No callout this window")}</div>${sub}</div>`;
}
function draw(d, stale){
  LAST=d; STALE=!!stale;
  const keep=(()=>{
    const inp=card.querySelector("#co-pass");
    if(!SHOW_FORM||!inp) return null;
    return {v:inp.value,s:inp.selectionStart,e:inp.selectionEnd};
  })();
  const main=(d.callouts&&d.callouts.length)?d.callouts.map(one).join(""):emptyHtml(d);
  card.innerHTML=`<h2>Callout <span>${headSub(d,stale)}</span></h2>
    ${modeBar(d)}
    ${main}
    ${lateBlock()}
    <h2>Today’s callouts <span>${esc(wr(d))}</span></h2>
    ${todayList(d)}
    <div class="sub co-foot">Maker limit at the stated price (ask −2¢, cap 75¢). Sell at 90¢ or hold to the close. Warnings (W1–W5, learner T-5/T-7, yesterday’s high/low, NY first hour) don’t change the live rules.</div>`;
  if(SHOW_FORM){
    const inp=card.querySelector("#co-pass");
    if(inp){
      if(keep){ inp.value=keep.v; try{inp.setSelectionRange(keep.s,keep.e)}catch(e){} }
      inp.focus();
    }
  }
}
card.addEventListener("click", async ev=>{
  const btn=ev.target.closest("[data-co]"); if(!btn) return;
  const act=btn.getAttribute("data-co");
  if(act==="open"){ SHOW_FORM=true; MODE_MSG=""; if(LAST) draw(LAST,STALE); return; }
  if(act==="cancel"){ SHOW_FORM=false; MODE_MSG=""; if(LAST) draw(LAST,STALE); return; }
  if(act==="confirm"){
    const inp=card.querySelector("#co-pass");
    const pass=inp?inp.value:"";
    const next=btn.getAttribute("data-next")||"paper";
    if(!pass){ MODE_MSG="Enter the passcode"; if(LAST) draw(LAST,STALE); return; }
    MODE_MSG="Switching…"; if(LAST) draw(LAST,STALE);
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
    if(LAST) draw(LAST,STALE);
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
tick(); setInterval(tick,POLL); setInterval(tickClock,1000);
})();
