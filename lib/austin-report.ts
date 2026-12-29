import { brief, formatDay, permitSource, weatherSource } from "./austin";

type Data = Awaited<ReturnType<typeof brief>>;
type Market = NonNullable<Data["market"]>;
const escape = (s:string)=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const range = (p:Market["periods"][number]) => formatDay(p.from)+" – "+formatDay(p.to);

function chart(m:Market,key:"median"|"count"){
  const timing=key==="median";
  const current=m.periods[5], previous=m.periods[4];
  const value=current[key], prior=previous[key];
  const peak=Math.max(1,...m.periods.map(p=>p[key]??0));
  const diff=value!==null&&prior!==null?value-prior:null;
  const unit=timing?"days":"permits";
  return `<div class="trend" id="plot-${key}" ${timing?"":"hidden"}>
    <div><h3>${timing?"Application to permit":"Remodel permits issued"}</h3>
    <div class="headline"><b>${value??"—"}</b> ${unit}</div>
    <strong>${diff===null?"Too few records to compare":diff===0?"Unchanged from the prior 30 days":Math.abs(diff)+" "+unit+(diff>0?" more":" fewer")+" than the prior 30 days"}</strong>
    <p>${timing?"Median of "+current.sample+" issued permits with valid dates.":"Residential remodels, including additions with remodels."} ${range(current)}.</p></div>
    <figure><figcaption>${timing?"Median calendar days":"Permits issued"} · 30-day periods ending</figcaption>
    <div class="columns">${m.periods.map(p=>`<div title="${range(p)} · ${p.count} permits">
      <span class="track"><i style="height:${(p[key]??0)/peak*100}%"><b>${p[key]??"—"}</b></i></span>
      <span>${formatDay(p.to)}</span></div>`).join("")}</div></figure>
    </div>`;
}

function area(m:Market){
  const areas=m.areas.filter(a=>a.sample>=10).sort((a,b)=>b.count-a.count);
  if(!areas.length||m.city.median===null)return "";
  const first=areas[0];
  const max=Math.max(m.city.median, ...areas.map(a=>a.median??0),1);
  return `<article class="local">
    <h3>How does your ZIP compare?</h3>
    <p>Choose a ZIP to compare activity and median permit time. This device remembers your choice.</p>
    <label>Property ZIP<select id="area">${[...areas].sort((a,b)=>a.zip.localeCompare(b.zip)).map(a=>`<option value="${a.zip}" data-days="${a.median}" data-count="${a.sample}" data-volume="${a.count}" data-prior="${a.prior??""}" ${first===a?"selected":""}>${a.zip}</option>`).join("")}</select></label>
    <div aria-live="polite" id="area-result" data-max="${max}">
    <p id="volume">${first.prior===null?"":first.count+" permits issued in the last 180 days, compared with "+first.prior+" in the same window last year."}</p><div class="reading"><span id="area-name">${first.zip} · ${first.sample} permits</span><b id="area-days">${first.median} days</b></div>
    <div class="rail"><div id="area-bar" style="width:${100*first.median!/max}%"></div></div>
    <div class="reading"><span>Austin · ${m.city.sample} permits</span><b>${m.city.median} days</b></div>
    <div class="rail"><div style="width:${100*m.city.median/max}%"></div></div></div>
    <p class="fine">Bars show median days over 180 days. ZIPs need 10 usable records. The busiest ZIP appears first until you pick one.</p>
    </article>`;
}

function outlook(days:Data["days"]){
  return `<article class="outlook"><h3>Central Austin forecast</h3>
    <p>Planning exterior work? Check daytime rain chances before opening a roof or wall.</p>
    ${days.length?`<div class="days">${days.map(d=>`<div>
    <b>${new Date(d.date).toLocaleDateString("en-US",{timeZone:"UTC",weekday:"short"})}</b>
    <span>${formatDay(d.date)}</span><strong>${d.high}°F</strong>
    <div class="rain"><i style="height:${d.rain??0}%"></i></div>
    <b>${d.rain===null?"—":d.rain+"%"}</b></div>`).join("")}</div>
    <p class="fine">Daytime high and precipitation chance. ${formatDay(days[0].date)} · ${escape(days[0].condition)}</p>`:"<p>Forecast unavailable. Check the source for current conditions.</p>"}
    <a href="${weatherSource}">National Weather Service ↗</a></article>`;
}

export function report(data:Data){
  const m=data.market;
  return `<div class="mast"><h2>Austin renovation brief</h2>
   ${m?`<span>Permits checked ${formatDay(data.checked!)}, ${data.checked!.slice(0,4)}</span>`:""}</div>
   ${m?`<div class="board" data-date="${m.periods[5].to}" data-median="${m.periods[5].median??""}" data-count="${m.periods[5].count}"><div class="switch"><button type="button" aria-pressed="true" aria-controls="plot-median">Permit time</button><button type="button" aria-pressed="false" aria-controls="plot-count">Permit volume</button></div>
   ${chart(m,"median")}${chart(m,"count")}<p class="since" hidden></p></div>`:"<p>Permit figures are unavailable. Check the city records below or revisit shortly.</p>"}
   <div class="panels">${m?area(m):""}${outlook(data.days)}</div>
   <details><summary>Where the numbers come from</summary>
   <p>We count residential building permits for remodels and combined additions and remodels in the <a href="${permitSource}">City of Austin permit database ↗</a>. The charts use six consecutive 30-day periods ending the day before the check date in Austin. ${m?"Latest recorded issue date in this sample is "+m.latest+".":""} City reporting may lag.</p>
   <p>Half the measured permits took at most the median number of calendar days from application to issue. That interval includes time spent on revisions. Open applications are excluded. Missing or reversed dates count toward volume only. A dash means insufficient data.</p>
   <p>These figures describe completed permits. Your project’s scope and review process will determine its timeline. We check permit records hourly and the forecast every 15 minutes when the page is visited.</p></details>`;
}

export const behavior = `
(function(){
 const root=document.getElementById("brief");
 function setup(){
  const board=root.querySelector(".board");
  if(board&&board.dataset.median)try{
    const key="flipside-market-v1";
    const saved=JSON.parse(localStorage.getItem(key)||"{}")||{};
    const current={date:board.dataset.date,median:Number(board.dataset.median),count:Number(board.dataset.count)};
    const previous=saved.current?.date===current.date?saved.previous:saved.current;
    if(previous?.date<current.date&&Number.isFinite(previous.median)&&Number.isFinite(previous.count)){
      const label=new Date(previous.date).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
      const change=(n,unit)=>n===0?"no change in "+unit:Math.abs(n)+" "+(n>0?"more ":"fewer ")+(Math.abs(n)===1?unit.slice(0,-1):unit);
      const note=root.querySelector(".since");
      note.textContent="Since your last visit (period ending "+label+"): "+change(current.median-previous.median,"days")+" and "+change(current.count-previous.count,"permits")+" in the rolling 30-day window.";
      note.hidden=false;
    }
    if(!saved.current||saved.current.date<=current.date)localStorage.setItem(key,JSON.stringify({current,previous}));
  }catch{}
  const buttons=root.querySelectorAll(".switch button");
  buttons.forEach(button=>button.onclick=()=>buttons.forEach(other=>{
    other.setAttribute("aria-pressed",String(button===other));
    document.getElementById(other.getAttribute("aria-controls")).hidden=other!==button;
  }));
  const select=root.querySelector("#area");
  if(!select)return;
  function show(){
    const item=select.selectedOptions[0];
    document.getElementById("volume").textContent=item.dataset.prior ? item.dataset.volume+" permits issued in the last 180 days, compared with "+item.dataset.prior+" in the same window last year." : "";
    document.getElementById("area-name").textContent=item.value+" · "+item.dataset.count+" permits";
    document.getElementById("area-days").textContent=item.dataset.days+" days";
    document.getElementById("area-bar").style.width=100*Number(item.dataset.days)/Number(document.getElementById("area-result").dataset.max)+"%";
  }
  try{const saved=localStorage.getItem("flipside-zip");if([...select.options].some(o=>o.value===saved))select.value=saved;}catch{}
  show();
  select.onchange=()=>{show();try{localStorage.setItem("flipside-zip",select.value)}catch{}};
 }
 setup();
 if(!root.querySelector(".trend")||!root.querySelector(".days")){
   let tries=0;
   async function retry(){
     try{
       const response=await fetch(location.pathname+"?brief=1");
       if(response.ok&&response.headers.get("X-Austin-Brief")==="1"){
         const template=document.createElement("template");
         template.innerHTML=await response.text();
         if(!root.querySelector(".trend")&&template.content.querySelector(".trend")&&!root.contains(document.activeElement)){
           root.replaceChildren(template.content);setup();
         }else if(!root.querySelector(".days")&&template.content.querySelector(".days")){
           root.querySelector(".outlook").replaceWith(template.content.querySelector(".outlook"));
         }
       }
     }catch{}
     if(++tries<4&&(!root.querySelector(".trend")||!root.querySelector(".days")))setTimeout(retry,tries*5000);
   }
   setTimeout(retry,2500);
 }
})();`;

export const reportCss=`
#brief{font-variant-numeric:tabular-nums;padding-block:clamp(44px,5vw,90px);font-size:16px}
#brief .mast,.reading{display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap}
#brief .mast{margin-bottom:28px}#brief .mast span,.fine{font-size:14px;color:#52524d}
#brief h2{font-size:clamp(36px,4vw,68px)}#brief h3{font-size:clamp(22px,2vw,34px)}
.board{padding:clamp(20px,3.5vw,60px);background:var(--ink);color:var(--paper)}
.board .since{border-top:1px solid var(--line);padding-top:16px;margin:28px 0 0;max-width:none;color:var(--yellow)}.switch{display:flex;gap:4px;margin-bottom:32px}.switch button{font:700 14px var(--font);color:inherit;background:transparent;cursor:pointer;border:1px solid #858581;padding:12px 18px;min-height:44px}
.switch button[aria-pressed=true]{background:var(--yellow);border-color:var(--yellow);color:var(--ink)}
.switch button:hover{border-color:var(--yellow)}
.trend:not([hidden]),.panels{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:4vw;align-items:end}
.trend p{color:#cececa;margin:8px 0 0;font-size:15px}.headline{font-weight:700;font-size:clamp(24px,2.2vw,36px);margin:12px 0 18px}
.headline b{font-size:clamp(72px,8.5vw,146px);letter-spacing:-.04em;line-height:1;color:var(--yellow)}
.columns,.days{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:3%;text-align:center;font-size:14px}
.track{display:flex;align-items:end;height:clamp(122px,11vw,195px);margin:42px 0 12px;border-bottom:1px solid #999}
.track i,.rain i{position:relative;display:block;width:100%;background:#868680;font-style:normal}
.columns>div:last-child i{background:var(--yellow)}.columns>div:last-child{color:var(--yellow)}
.track b{position:absolute;bottom:calc(100% + 4px);left:0;width:100%;font-size:18px}
.trend figcaption{color:var(--subtle);margin:0 0 10px}
.panels{grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;margin:42px 0}
.panels p{margin:12px 0 20px}.local label{display:flex;align-items:center;gap:16px}
.local select{width:auto;margin:0;padding:10px 34px 10px 12px;border-color:var(--ink);font-weight:700}
.reading{margin:18px 0 5px;font-size:15px}.rail{background:var(--subtle)}.rail div{height:13px;background:#868680}
#area-bar{background:var(--ink);border-right:5px solid var(--yellow)}
.days{grid-template-columns:repeat(5,minmax(0,1fr));gap:2%;margin:26px 0 18px}
.days span,.days strong{display:block}.days strong{font-size:clamp(18px,1.7vw,28px);margin:8px 0}.rain{height:40px;display:flex;align-items:end;background:var(--subtle);margin:0 8% 6px}.rain i{background:var(--ink)}
@media(max-width:900px){.trend:not([hidden]),.panels{grid-template-columns:minmax(0,1fr);gap:36px}.headline b{font-size:82px}.columns{gap:2%}}
@media(max-width:520px){.board{margin-inline:calc(-1 * var(--edge))}.columns{font-size:12px}.track b{font-size:14px}.switch button{padding:10px 12px}.days{font-size:12px}.trend figcaption{font-size:11px;letter-spacing:.05em}.reading{font-size:14px}.columns>div>span:last-child{display:block;max-width:4ch;margin:auto;line-height:1.35}}
`;
