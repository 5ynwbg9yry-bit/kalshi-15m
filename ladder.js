/* Trigger ladder card (paper only). Data: https://174-138-87-89.sslip.io/ladder.json every 15 s; fallback = last snapshot in localStorage. */
(function(){
const LIVE="https://174-138-87-89.sslip.io/ladder.json", POLL=15000, LS="kalshi_ladder_last", TZ="America/New_York";
const card=document.getElementById("ladder-card"); if(!card) return;
const COL={"3":"#7a7a74","2.75":"#2f5bd3","2.5":"#1f8a4c","2.25":"#d4a017","2":"#c2410c","1.75":"#8e44ad"};
const esc=s=>String(s??"").replace(/[&<>]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[m]));
const money=x=>x==null?"--":(x<0?"−$":"+$")+Math.abs(x).toFixed(2), c$=x=>x==null?"--":(x*100).toFixed(1)+"¢", pct=x=>x==null?"--":(x*100).toFixed(1)+"%";
const cls=x=>x==null||x===0?"":(x>0?"up":"dn");
const dtm=t=>new Date(t*1000).toLocaleString("en-US",{timeZone:TZ,month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
const dd=t=>new Date(t*1000).toLocaleDateString("en-US",{timeZone:TZ,month:"short",day:"numeric"});
const label=(m,r)=>(r&&r.live?`<b>${m.toFixed(2).replace(/0$/,"")}×</b> <span class="pill pos">LIVE</span>`:`${m.toFixed(2).replace(/0$/,"")}×${m===3?' <span class="pill">former live</span>':""}`);
card.innerHTML=`<h2>Trigger ladder · paper <span id="ld-age">connecting…</span></h2>
<div class="sub" id="ld-intro" style="margin-bottom:12px"></div>
<h2 style="margin-top:6px">Forward-live paper <span id="ld-fw-sub"></span></h2><div class="scroll" id="ld-fw"></div>
<div id="ld-fwchart" style="margin:10px 0 18px"></div>
<h2>Backfill (real Kalshi prices) <span id="ld-bf-sub"></span></h2><div class="scroll" id="ld-bf"></div>
<div id="ld-bfchart" style="margin:10px 0 6px"></div>
<div class="sub" id="ld-foot" style="margin-top:8px"></div>`;
const $=s=>card.querySelector(s);
function table(rows,mults,note){
  const ms=mults.slice().sort((a,b)=>b-a);
  return `<table><thead><tr><th>Trigger</th><th class="r">Trig/day</th><th class="r">Trades</th><th class="r">Win %</th><th class="r hide-s">TP hits</th><th class="r">Avg entry</th><th class="r">P&amp;L</th><th class="r">Per trade</th></tr></thead><tbody>`+
  ms.map(m=>{const r=rows[String(m)]||rows[m]; if(!r) return ""; return `<tr><td>${label(m,r)}</td><td class="r">${r.trig_per_day==null?"--":r.trig_per_day}</td><td class="r">${r.trades}${r.open?` <span class="muted">(+${r.open} open)</span>`:""}</td><td class="r">${pct(r.wr)}</td><td class="r hide-s">${r.tp}</td><td class="r">${c$(r.avg_entry)}</td><td class="r ${cls(r.pnl)}">${money(r.pnl)}</td><td class="r ${cls(r.pnl_per_trade)}">${r.pnl_per_trade==null?"--":(r.pnl_per_trade*100>=0?"+":"−")+Math.abs(r.pnl_per_trade*100).toFixed(1)+"¢"}</td></tr>`}).join("")+`</tbody></table>`;
}
function lines(rows,mults,empty){
  const W=640,H=220,L=44,R=10,T=10,B=24; const all=[];
  mults.forEach(m=>{const r=rows[String(m)]; if(r) r.curve.forEach(p=>all.push(p))});
  if(all.length<2) return `<div class="muted" style="padding:14px;text-align:center;border:1px dashed var(--line);border-radius:8px">${empty}</div>`;
  const x0=Math.min(...all.map(p=>p[0])), x1=Math.max(...all.map(p=>p[0]))||x0+1, ys=all.map(p=>p[1]).concat([0]);
  const y0=Math.min(...ys), y1=Math.max(...ys), sx=t=>L+(t-x0)/Math.max(1,x1-x0)*(W-L-R), sy=v=>T+(1-(v-y0)/Math.max(1e-9,y1-y0))*(H-T-B);
  let s=`<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;display:block"><line x1="${L}" x2="${W-R}" y1="${sy(0)}" y2="${sy(0)}" stroke="var(--line)"/>`;
  [y0,(y0+y1)/2,y1].forEach(v=>{s+=`<text x="${L-4}" y="${sy(v)+4}" text-anchor="end" font-size="10" fill="var(--dim)">${v<0?"−":""}$${Math.abs(v).toFixed(1)}</text>`});
  s+=`<text x="${L}" y="${H-6}" font-size="10" fill="var(--dim)">${dd(x0)}</text><text x="${W-R}" y="${H-6}" text-anchor="end" font-size="10" fill="var(--dim)">${dd(x1)}</text>`;
  mults.forEach(m=>{const r=rows[String(m)]; if(!r||!r.curve.length) return; const pts=[[x0,0]].concat(r.curve).map(p=>`${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(" ");
    s+=`<polyline fill="none" stroke="${COL[String(m)]||"#999"}" stroke-width="${r.live?3:1.6}" points="${pts}"/>`});
  s+=`</svg><div class="sub" style="margin-top:4px">`+mults.slice().sort((a,b)=>b-a).map(m=>`<b style="color:${COL[String(m)]}">━</b> ${m}×`).join(" &nbsp; ")+` &nbsp; cumulative P&amp;L, 1 contract per trigger</div>`;
  return s;
}
function bars(rows,mults){
  const ms=mults.slice().sort((a,b)=>b-a), vals=ms.map(m=>(rows[String(m)]||{}).pnl_per_trade), mx=Math.max(0.01,...vals.map(v=>Math.abs(v||0)));
  return `<div style="display:flex;gap:8px;align-items:flex-end;height:90px;margin-top:8px">`+ms.map((m,i)=>{const v=vals[i]||0,h=Math.round(Math.abs(v)/mx*38);
    return `<div style="flex:1;text-align:center;font-size:11px;color:var(--dim)"><div style="height:42px;display:flex;align-items:flex-end;justify-content:center">${v>0?`<i style="display:block;width:70%;height:${h}px;background:var(--green)"></i>`:""}</div><div style="border-top:1px solid var(--line)"></div><div style="height:42px;display:flex;align-items:flex-start;justify-content:center">${v<0?`<i style="display:block;width:70%;height:${h}px;background:var(--red)"></i>`:""}</div>${m}× <b class="${cls(v)}">${(v*100>=0?"+":"−")+Math.abs(v*100).toFixed(1)}¢</b></div>`}).join("")+`</div><div class="sub">P&amp;L per trade</div>`;
}
function draw(d,stale){
  const bf=d.backfill||{}, fw=d.forward||{};
  $("#ld-age").textContent=stale?"showing last saved snapshot":"updated "+new Date(d.ts*1000).toLocaleTimeString("en-US",{timeZone:TZ,hour:"numeric",minute:"2-digit",second:"2-digit"})+" ET";
  $("#ld-intro").innerHTML=`Same scanner trigger as the live bot (Coinbase 15m candle in a ranging market, body ≥ N× the prior-20 average, fade it), run at six strengths side by side. <b>${d.live_mult}× is the one trading real money</b>; the others are paper only (1 contract, entry at the first real ask, chase, ${Math.round(d.cap*100)}¢ cap, take profit ${Math.round(d.tp*100)}¢, else Kalshi settlement). Win % counts trades with P&amp;L above zero. No orders are placed by any of these rows.`;
  const fr=fw.rows||{}, nfw=Object.values(fr).reduce((a,r)=>a+r.trades+r.triggers,0);
  $("#ld-fw-sub").textContent=fw.start_ts?`since ${dtm(fw.start_ts)} ET · live paper, logged at each window open`:"";
  $("#ld-fw").innerHTML=nfw||fw.start_ts?table(fr,d.mults):"";
  $("#ld-fwchart").innerHTML=lines(fr,d.mults,"waiting for the first triggers — the lines draw as paper trades settle")+(Object.values(fr).some(r=>r.trades)?bars(fr,d.mults):"");
  const br=bf.rows||{};
  $("#ld-bf-sub").textContent=bf.start_ts?`${dtm(bf.start_ts)} → ${dtm(bf.end_ts)} ET · ${bf.meta&&bf.meta.windows_triggered_ge_1_75||"?"} triggered windows`:"";
  $("#ld-bf").innerHTML=table(br,d.mults);
  $("#ld-bfchart").innerHTML=lines(br,d.mults,"backfill not loaded yet")+(Object.values(br).some(r=>r.trades)?bars(br,d.mults):"");
  const alt=bf.meta&&bf.meta.alt_entry_20s; $("#ld-foot").textContent="Backfill entry = first same-side taker print from 22 s after the open (the bot sees each new market about 22 s in), ≤75¢, TP from Kalshi 1-minute candles; forward entry = the live ask polled every ~2 s. Backfill and forward stats are kept separate."+(alt?" With the cheaper opening print (first 20 s, not reachable live) per trade: "+d.mults.slice().sort((a,b)=>b-a).map(m=>m+"× "+((alt[String(m)]||{}).pnl_per_trade*100).toFixed(1)+"¢").join(", ")+".":"")+" Past results are not a promise of future ones.";
}
async function tick(){
  try{const r=await fetch(LIVE,{cache:"no-store"}); if(!r.ok) throw 0; const d=await r.json(); if(!d.ok) throw 0; draw(d,false); try{localStorage.setItem(LS,JSON.stringify(d))}catch(e){}}
  catch(e){ try{const d=JSON.parse(localStorage.getItem(LS)); if(d) draw(d,true); else $("#ld-age").textContent="offline"}catch(_){ $("#ld-age").textContent="offline"} }
}
tick(); setInterval(tick,POLL);
})();
