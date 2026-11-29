/* Trigger ladder card (paper only). Data: https://174-138-87-89.sslip.io/ladder.json every 15 s; fallback = last snapshot in localStorage. */
(function(){
const LIVE="https://174-138-87-89.sslip.io/ladder.json", POLL=15000, LS="kalshi_ladder_last2", TZ="America/New_York";
const card=document.getElementById("ladder-card"); if(!card) return;
const COL={"3":"#7a7a74","2.75":"#2f5bd3","2.5":"#1f8a4c","2.25":"#d4a017","2":"#c2410c","1.75":"#8e44ad",vcont:"#0e7490",wicky:"#be185d",lim_m2_2:"#0369a1",lim_m3_2:"#7c3aed",lim_50_2:"#b45309"};
const EXTRA={vcont:"video: continuation",wicky:"fade wicky only"};
const LIMIT={lim_m2_2:"limit −2¢ / 2m",lim_m3_2:"limit −3¢ / 2m",lim_50_2:"limit 50¢ / 2m"};
const rowIds=d=>(d.mults||[]).slice().sort((a,b)=>b-a).concat(d.extra_ids||["vcont","wicky"]).concat(d.limit_ids||Object.keys(LIMIT));
const isExtra=m=>!!(EXTRA[m]||EXTRA[String(m)]||LIMIT[m]||LIMIT[String(m)]);
const esc=s=>String(s??"").replace(/[&<>]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[m]));
const money=x=>x==null?"--":(x<0?"−$":"+$")+Math.abs(x).toFixed(2), c$=x=>x==null?"--":(x*100).toFixed(1)+"¢", pct=x=>x==null?"--":(x*100).toFixed(1)+"%";
const cls=x=>x==null||x===0?"":(x>0?"up":"dn");
const dtm=t=>new Date(t*1000).toLocaleString("en-US",{timeZone:TZ,month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
const dd=t=>new Date(t*1000).toLocaleDateString("en-US",{timeZone:TZ,month:"short",day:"numeric"});
let SEL="ALL";
const LC=()=>(LASTD&&LASTD.live_coins)||["ETH","ZEC","XRP","DOGE","BTC","BNB","NEAR","HYPE","SOL"], LROW=()=>(LASTD&&LASTD.live_row)||"lim_m2_2";
const label=(m,r)=>{if(isExtra(m)){const lv=(String(m)===LROW()&&LC().includes(SEL)); return `<b>${esc((r&&r.label)||EXTRA[m]||LIMIT[m]||m)}</b> ${lv?'<span class="pill pos">LIVE</span>':(String(m)===LROW()?'<span class="pill">paper (live row on all nine)</span>':'<span class="pill">paper</span>')}`;} const n=+m; return `${n.toFixed(2).replace(/0$/,"")}×${n===2.5?' <span class="pill">live trigger</span>':(n===3?' <span class="pill">former live</span>':"")}`;};
card.innerHTML=`<h2>Trigger ladder · paper · all coins <span id="ld-age">connecting…</span></h2>
<div class="sub" id="ld-intro" style="margin-bottom:12px"></div>
<div id="ld-sel" style="display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px"></div>
<h2 style="margin-top:6px">Maker limits vs taking the ask · 2.5× fade <span>paper only · maker fee 0</span></h2>
<div class="sub" id="ld-mk-intro" style="margin-bottom:8px"></div>
<div class="scroll" id="ld-mk"></div>
<div class="sub" id="ld-mk-at" style="margin:8px 0 16px"></div>
<h2 style="margin-top:6px">Backfill matrix · P&amp;L per trade by coin × trigger <span id="ld-mbf-sub"></span></h2><div class="scroll" id="ld-mbf"></div>
<h2 style="margin-top:18px">Forward-live matrix <span id="ld-mfw-sub"></span></h2><div class="scroll" id="ld-mfw"></div>
<h2 style="margin-top:18px"><span id="ld-selname" style="font-weight:600;color:var(--txt)"></span> · forward-live paper <span id="ld-fw-sub"></span></h2><div class="scroll" id="ld-fw"></div>
<div id="ld-fwchart" style="margin:10px 0 18px"></div>
<h2><span id="ld-selname2" style="font-weight:600;color:var(--txt)"></span> · backfill (real Kalshi prices) <span id="ld-bf-sub"></span></h2><div class="scroll" id="ld-bf"></div>
<div id="ld-bfchart" style="margin:10px 0 6px"></div>
<div class="sub" id="ld-foot" style="margin-top:8px"></div>`;
const $=s=>card.querySelector(s);
function table(rows,mults,note){
  const ms=mults;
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
  const ids=mults.slice(); s+=`</svg><div class="sub" style="margin-top:4px">`+ids.map(m=>`<b style="color:${COL[String(m)]||"#999"}">━</b> ${isExtra(m)?(EXTRA[m]||m):m+"×"}`).join(" &nbsp; ")+` &nbsp; cumulative P&amp;L, 1 contract per trigger</div>`;
  return s;
}
function bars(rows,mults){
  const ms=mults.slice(), vals=ms.map(m=>(rows[String(m)]||{}).pnl_per_trade), mx=Math.max(0.01,...vals.map(v=>Math.abs(v||0)));
  return `<div style="display:flex;gap:8px;align-items:flex-end;height:90px;margin-top:8px">`+ms.map((m,i)=>{const v=vals[i]||0,h=Math.round(Math.abs(v)/mx*38);
    return `<div style="flex:1;text-align:center;font-size:11px;color:var(--dim)"><div style="height:42px;display:flex;align-items:flex-end;justify-content:center">${v>0?`<i style="display:block;width:70%;height:${h}px;background:var(--green)"></i>`:""}</div><div style="border-top:1px solid var(--line)"></div><div style="height:42px;display:flex;align-items:flex-start;justify-content:center">${v<0?`<i style="display:block;width:70%;height:${h}px;background:var(--red)"></i>`:""}</div>${isExtra(m)?esc(EXTRA[m]||m):m+"×"} <b class="${cls(v)}">${(v*100>=0?"+":"−")+Math.abs(v*100).toFixed(1)}¢</b></div>`}).join("")+`</div><div class="sub">P&amp;L per trade</div>`;
}
function matrix(d,per){
  const ms=rowIds(d), cs=d.coins.concat(["ALL"]);
  const head=m=>isExtra(m)?esc((d.extra_labels&&d.extra_labels[m])||EXTRA[m]||m):`${m}×${m===d.live_mult?" ●":""}`;
  const cell=(c,m)=>{const r=((d.by_coin[c]||{})[per]||{}).rows; const x=r&&r[String(m)]; if(!x||!x.trades) return `<td class="r muted">--</td>`;
    const v=x.pnl_per_trade*100, live=((d.live_coins||[]).includes(c)&&m===d.live_mult);
    return `<td class="r ${cls(x.pnl_per_trade)}" style="${live?"outline:2px solid var(--green);outline-offset:-2px;":""}">${(v>=0?"+":"−")+Math.abs(v).toFixed(1)}¢<div class="muted" style="font-size:11px">${money(x.pnl)} · ${x.trades}</div></td>`};
  return `<table><thead><tr><th>Coin</th>${ms.map(m=>`<th class="r">${head(m)}</th>`).join("")}</tr></thead><tbody>`+
    cs.map(c=>`<tr style="${c===SEL?"background:var(--ybg)":""}"><td><b style="cursor:pointer" data-coin="${c}">${c==="ALL"?"All coins":c}</b>${(d.live_coins||[]).includes(c)?' <span class="pill pos">LIVE</span>':""}</td>${ms.map(m=>cell(c,m)).join("")}</tr>`).join("")+`</tbody></table>`;
}
function selbar(d){
  $("#ld-sel").innerHTML=["ALL"].concat(d.coins).map(c=>`<button data-coin="${c}" style="cursor:pointer;border:1px solid var(--line);border-radius:999px;padding:3px 12px;font:inherit;font-size:13px;background:${c===SEL?"var(--accent)":"var(--card)"};color:${c===SEL?"#fff":"var(--txt)"}">${c==="ALL"?"All coins":c}</button>`).join("");
}

function makerTable(d,coin){
  const M=d.maker||{}, R=M.rows||{};
  const order=[["taker",0,"ioc","taker (live rule)"],["ask-2",2,"through","limit −2¢ / 2m"],["ask-3",2,"through","limit −3¢ / 2m"],["fix50",2,"through","limit 50¢ / 2m"],
               ["ask-1",2,"through","limit −1¢ / 2m"],["ask-1",5,"through","limit −1¢ / 5m"],["ask-1",10,"through","limit −1¢ / 10m"],
               ["ask-2",5,"through","limit −2¢ / 5m"],["ask-2",10,"through","limit −2¢ / 10m"],
               ["ask-3",5,"through","limit −3¢ / 5m"],["ask-3",10,"through","limit −3¢ / 10m"],
               ["fix48",2,"through","limit 48¢ / 2m"],["fix48",5,"through","limit 48¢ / 5m"],["fix48",10,"through","limit 48¢ / 10m"],
               ["fix50",5,"through","limit 50¢ / 5m"],["fix50",10,"through","limit 50¢ / 10m"]];
  const get=(leg,N,md)=>R[coin+"|"+leg+"|"+N+"|"+md];
  const taker=get("taker",0,"ioc");
  const cell=(r,k,pp)=>{const v=r&&r[k]; if(v==null) return "--"; if(k==="fill_rate"||k.indexOf("wr_")==0) return (v*100).toFixed(1)+"%"; if(k.indexOf("cpt")==0||k==="cf_miss_cpt") return (v>=0?"+":"−")+Math.abs(v).toFixed(2)+"¢"; if(k[0]==="t") return (v>=0?"+":"−")+Math.abs(v).toFixed(2); return v;};
  const chosen={"limit −2¢ / 2m":1,"limit −3¢ / 2m":1,"limit 50¢ / 2m":1};
  let html=`<table><thead><tr><th>Setup</th><th class="r">Posted</th><th class="r">Fill %</th><th class="r">WR fill</th><th class="r">WR miss</th><th class="r">¢/fill</th><th class="r hide-s">t fill</th><th class="r">¢/trigger</th><th class="r">t</th><th class="r hide-s">vs taker</th><th class="r">P&amp;L</th></tr></thead><tbody>`;
  order.forEach(([leg,N,md,lab])=>{
    const r=get(leg,N,md); if(!r) return;
    const vs=taker&&r.cpt_trigger!=null&&taker.cpt_trigger!=null? r.cpt_trigger-taker.cpt_trigger:null;
    const hl=chosen[lab]?' style="background:var(--ybg)"':'';
    html+=`<tr${hl}><td>${chosen[lab]?"<b>"+lab+"</b> <span class='pill'>forward</span>":esc(lab)}</td><td class="r">${r.posted}</td><td class="r">${cell(r,"fill_rate")}</td><td class="r">${cell(r,"wr_filled")}</td><td class="r">${cell(r,"wr_missed")}</td><td class="r ${cls(r.cpt_filled)}">${cell(r,"cpt_filled")}</td><td class="r hide-s">${cell(r,"t_filled")}</td><td class="r ${cls(r.cpt_trigger)}">${cell(r,"cpt_trigger")}</td><td class="r">${cell(r,"t_trigger")}</td><td class="r hide-s ${cls(vs)}">${vs==null?"--":((vs>=0?"+":"−")+Math.abs(vs).toFixed(2)+"¢")}</td><td class="r ${cls(r.pnl_per_trigger)}">${money(r.pnl_per_trigger)}</td></tr>`;
  });
  html+="</tbody></table>";
  return html;
}
function makerAtNote(d,coin){
  const R=(d.maker||{}).rows||{}, labs=[["ask-2",2,"limit −2¢ / 2m"],["ask-3",2,"limit −3¢ / 2m"],["fix50",2,"limit 50¢ / 2m"]];
  const bits=labs.map(([leg,N,lab])=>{const r=R[coin+"|"+leg+"|"+N+"|at"]; if(!r) return null; return lab+": fill "+(r.fill_rate*100).toFixed(1)+"%, "+(r.cpt_trigger>=0?"+":"−")+Math.abs(r.cpt_trigger).toFixed(2)+"¢/trig (t "+(r.t_trigger>=0?"+":"−")+Math.abs(r.t_trigger).toFixed(2)+")";}).filter(Boolean);
  return bits.length?"At-price fills (less conservative: also count an opposite-side taker print at the exact bid): "+bits.join(" · ")+".":"";
}
let LASTD=null;
function draw(d,stale){
  LASTD=d; const live=d.live_coin||"BTC";
  $("#ld-age").textContent=stale?"showing last saved snapshot":"updated "+new Date(d.ts*1000).toLocaleTimeString("en-US",{timeZone:TZ,hour:"numeric",minute:"2-digit",second:"2-digit"})+" ET";
  $("#ld-intro").innerHTML=`The live bot's trigger (Coinbase 15m candle in a ranging market, body ≥ N× the prior-20 average, fade it) watched on <b>${d.coins.length} coins</b> (${d.coins.join(", ")}) at six strengths, plus two paper-only rows from a 15-minute candle video: <b>video: continuation</b> (a clean ≥2× impulse that breaks structure with the 15m EMA50, bet WITH the move) and <b>fade wicky only</b> (the 2.5× fade, only when the trigger candle has wicks over 20% of its range). Three more paper rows rest a maker bid on the 2.5× fade (limit −2¢, −3¢, or a fixed 50¢, cancelled 2 minutes after the open; fill only if a print trades 1¢ through the bid). <b>Real money since 7:00 PM ET Nov 28: all nine coins (${(d.live_coins||[live]).join(", ")}), the ${d.live_mult}× trigger with a post-only limit at the opening ask −2¢</b> (the “limit −2¢ / 2m” row: cancelled 2 min after the open, no chase, 75¢ cap, TP 90¢ resting, size 1→5 contracts stepping +1 after a win and −1 after a loss, same-window posted+filled entries capped at 40% of pool cash at the window start in order ETH, ZEC, XRP, DOGE, BTC, BNB, NEAR, HYPE, SOL, open+resting chart_fade cost capped at 60% of the pool). The rows here stay paper tracking (taker rows: 1 contract at the first real ask, chase, ${Math.round(d.cap*100)}¢ cap; take profit ${Math.round(d.tp*100)}¢, else Kalshi settlement). Win % counts trades with P&amp;L above zero. No orders are placed by any of these rows.`;
  selbar(d);
  const nm=SEL==="ALL"?"All coins":SEL; $("#ld-selname").textContent=nm; $("#ld-selname2").textContent=nm;
  const mkCoin=SEL==="ALL"?"ALL":SEL;
  $("#ld-mk-intro").textContent="Same 2.5× ranging-fade windows as the ladder. A limit is posted at open+22s only if it sits strictly below the opening ask and at or under 75¢ (so 50¢ posts on about half the windows). Conservative fill = a print of our side at least 1¢ through the bid (queue-safe). Missed triggers count as 0. All nine series are fee_type quadratic, maker fee 0; taker fee is 0.07·p·(1−p). Highlighted rows are the ones now paper-trading forward."; 
  $("#ld-mk").innerHTML=d.maker&&d.maker.rows?makerTable(d,mkCoin):"<div class='muted'>maker backfill not loaded</div>";
  $("#ld-mk-at").textContent=makerAtNote(d,mkCoin);
  const bc=d.by_coin[SEL]||{backfill:{rows:{}},forward:{rows:{}}}, bf=bc.backfill, fw=bc.forward;
  $("#ld-mbf-sub").textContent=bf&&d.by_coin.ALL.backfill.start_ts?`${dd(d.by_coin.ALL.backfill.start_ts)} → ${dd(d.by_coin.ALL.backfill.end_ts)} · ¢ per trade, then total P&L · trades`:"";
  $("#ld-mbf").innerHTML=matrix(d,"backfill");
  $("#ld-mfw-sub").textContent=`BTC since ${dtm(d.forward_start)} ET, other coins since ${dtm(d.forward_start_others)} ET`;
  $("#ld-mfw").innerHTML=matrix(d,"forward");
  const fr=(fw&&fw.rows)||{};
  $("#ld-fw-sub").textContent=fw&&fw.start_ts?`since ${dtm(fw.start_ts)} ET · logged at each window open`:"";
  const ids=rowIds(d); $("#ld-fw").innerHTML=table(fr,ids);
  $("#ld-fwchart").innerHTML=lines(fr,ids,"waiting for the first triggers — the lines draw as paper trades settle")+(Object.values(fr).some(r=>r.trades)?bars(fr,ids):"");
  const br=(bf&&bf.rows)||{};
  $("#ld-bf-sub").textContent=bf&&bf.start_ts?`${dtm(bf.start_ts)} → ${dtm(bf.end_ts)} ET · ${bf.windows_triggered||"?"} triggered windows`:"";
  $("#ld-bf").innerHTML=table(br,ids);
  $("#ld-bfchart").innerHTML=lines(br,ids,"backfill not loaded yet")+(Object.values(br).some(r=>r.trades)?bars(br,ids):"");
  const alt=d.alt_entry_20s;
  $("#ld-foot").textContent="Backfill entry = first same-side taker print from 22 s after the open (the bot sees each new market about 22 s in), ≤75¢, TP from Kalshi 1-minute candles; forward entry = the live ask polled every ~2 s. Backfill and forward stats are kept separate."+(alt?" BTC with the cheaper opening print (first 20 s, not reachable live), per trade: "+d.mults.slice().sort((a,b)=>b-a).map(m=>m+"× "+((alt[String(m)]||{}).pnl_per_trade*100).toFixed(1)+"¢").join(", ")+".":"")+" Past results are not a promise of future ones.";
  coinsPanel(d);
}
card.addEventListener("click",e=>{const c=e.target.closest("[data-coin]"); if(c&&LASTD){SEL=c.dataset.coin; draw(LASTD,false);}});
// per-coin trigger watch inside the scanner card (#sc-coins is created by scanner.js)
function coinsPanel(d){
  const el=document.getElementById("sc-coins"); if(!el) return;
  const w=d.watch||{}, now=Date.now()/1000, rows=d.coins.map(c=>{const x=w[c]; if(!x) return `<tr><td>${c}</td><td colspan="7" class="muted">no data</td></tr>`;
    const trig=x.trig_mults||[], hit=trig.length, liveHit=((d.live_coins||[d.live_coin]).includes(c)&&trig.includes(d.live_mult));
    const state=hit?`<b class="${liveHit?"up":""}">TRIGGER ${trig.map(m=>m+"×").join(" ")}</b> → buy ${x.last_side}${liveHit?' <span class="pill pos">LIVE</span>':' <span class="pill">paper</span>'}`:(x.regime==="trending"?'<span class="muted">trending: off</span>':'<span class="muted">watching</span>');
    const nowp=x.price>=100?x.price.toFixed(2):x.price.toPrecision(4);
    return `<tr style="${hit?"background:var(--ybg)":""}"><td><b>${c}</b></td><td class="r">${nowp}</td><td class="r">${x.regime}</td><td class="r">${x.last_ratio}×</td><td class="r hide-s">${x.forming_ratio==null?"--":x.forming_ratio+"×"}</td><td>${state}</td><td class="r hide-s">${c$(x.yes_ask)} / ${c$(x.no_ask)}</td><td class="r hide-s">${x.secs_left==null?"--":Math.max(0,x.secs_left)+"s"}</td></tr>`}).join("");
  const sig=(d.recent||[]).filter(r=>r.type==="signal").slice(0,6).map(r=>`${r.coin||"BTC"} ${r.mult}× → ${r.side} (${dtm(r.ts)})`).join(" · ");
  el.innerHTML=`<h2>All-coin trigger watch <span>${d.coins.length} Kalshi 15m crypto series · live: all nine at ${d.live_mult}× (limit −2¢)</span></h2><div class="scroll"><table><thead><tr><th>Coin</th><th class="r">Price</th><th class="r">Regime</th><th class="r">Last candle</th><th class="r hide-s">Forming</th><th>Trigger for the open window</th><th class="r hide-s">YES / NO ask</th><th class="r hide-s">Closes</th></tr></thead><tbody>${rows}</tbody></table></div><div class="sub" style="margin-top:6px">Trigger = last closed 15m candle ≥ N× the prior-20 average body in a ranging market (N = 1.75 to 3). Candle size shown as a multiple of that average.${sig?" Latest paper triggers: "+sig:""}</div>`;
}
async function tick(){
  try{const r=await fetch(LIVE,{cache:"no-store"}); if(!r.ok) throw 0; const d=await r.json(); if(!d.ok) throw 0; draw(d,false); try{localStorage.setItem(LS,JSON.stringify(d))}catch(e){}}
  catch(e){ try{const d=JSON.parse(localStorage.getItem(LS)); if(d) draw(d,true); else $("#ld-age").textContent="offline"}catch(_){ $("#ld-age").textContent="offline"} }
}
tick(); setInterval(tick,POLL);
})();
