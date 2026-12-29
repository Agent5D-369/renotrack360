export const origin = "https://www.flipsiderenovations.com";
export const isFlipside = (request: Request) => request.headers.get("host")?.split(":")[0] === "www.flipsiderenovations.com";
export const permitSource = "https://data.austintexas.gov/d/3syk-w9eu";
export const weatherSource = "https://forecast.weather.gov/MapClick.php?lat=30.2672&lon=-97.7431";

const day = 86400000;
const zone = "America/Chicago";
const iso = (d: number) => new Date(d).toISOString().slice(0,10);
const dateKey = (d: number) => new Date(d).toLocaleDateString("sv-SE",{timeZone:zone});
export const formatDay = (d: string) => new Date(d).toLocaleDateString("en-US",{timeZone:"UTC",month:"short",day:"numeric"});
const parse = (d?:string) => typeof d==="string" ? Date.parse(d.slice(0,10)) : NaN;
type RecordRow = {issue_date:string; applieddate?:string; original_zip?:string};
type Entry = {age:number; days:number; zip?:string};
function stats(entries:Entry[],minimum=10) {
  const days = entries.map(e=>e.days).filter(n=>Number.isFinite(n)&&n>=0).sort((a,b)=>a-b);
  const n=days.length;
  const median=n>=minimum ? (days[Math.floor((n-1)/2)]+days[Math.floor(n/2)])/2 : null;
  return {count:entries.length, sample:n, median};
}

export function market(rows:RecordRow[],today:string) {
  if(!Array.isArray(rows)||!rows.length||rows.length>=5000) return null;
  const end=Date.parse(today)-day;
  const history=rows.map(r=>({
    age:(end-parse(r.issue_date))/day,days:(parse(r.issue_date)-parse(r.applieddate))/day,zip:r.original_zip
  })).filter(e=>Number.isInteger(e.age)&&e.age>=0);
  const entries=history.filter(e=>e.age<180);
  const age=Math.min(...entries.map(e=>e.age));
  if(age>13)return null;
  const periods=Array.from({length:6},(_,i)=>{
    const start=(5-i)*30;
    return {...stats(entries.filter(e=>e.age>=start&&e.age<start+30)),
      from:iso(end-(start+29)*day),to:iso(end-start*day)};
  });
  const zips=[...new Set(entries.map(e=>e.zip).filter((zip):zip is string=>typeof zip==="string" && /^\d{5}$/.test(zip)))].sort();
  const priorEnd=new Date(end);
  priorEnd.setUTCFullYear(priorEnd.getUTCFullYear()-1);
  const offset=(end-priorEnd.getTime())/day;
  const previous=history.filter(e=>e.age>=offset&&e.age<offset+180);
  return {periods,latest:iso(end-age*day),city:stats(entries),
    areas:zips.map(zip=>({zip,prior:previous.length?previous.filter(e=>e.zip===zip).length:null,...stats(entries.filter(e=>e.zip===zip))}))};
}

type Period={startTime:string;endTime:string;isDaytime:boolean;temperature:number;temperatureUnit:string;
  shortForecast:string;probabilityOfPrecipitation?:{value:number|null}};
export function daytime(periods:Period[],now:number){
  if(!Array.isArray(periods))return [];
  return periods.filter(p=>p.isDaytime&&Date.parse(p.endTime)>now&&Number.isFinite(Date.parse(p.startTime))
    &&p.temperatureUnit==="F"&&Number.isFinite(p.temperature)&&typeof p.shortForecast==="string")
    .slice(0,5).map(p=>{
      const rain=p.probabilityOfPrecipitation?.value;
      return {date:dateKey(Date.parse(p.startTime)),high:p.temperature,condition:p.shortForecast,
        rain:typeof rain==="number"&&rain>=0&&rain<=100?rain:null};
    });
}

async function read(url:string) {
  const response=await fetch(url,{headers:{"User-Agent":"FlipsideRenovations/1.0 (www.flipsiderenovations.com)"},
    cache:"no-store",signal:AbortSignal.timeout(45000)});
  if(!response.ok)throw Error("Source unavailable");
  return response.json();
}

// Refresh independently so a slow City export cannot block the site or suppress the forecast.
function feed<T>(load:()=>Promise<T>,interval:number,expiry:number) {
  let last:{value:T;at:number}|undefined, pending:Promise<void>|undefined, next=0;
  return async ()=>{
    const now=Date.now();
    if(!pending&&now>=next){
      pending=load().then(value=>{
        if(!value)throw Error("Incomplete feed");
        last={value,at:Date.now()};
        next=Date.now()+interval;
      }).catch(()=>{next=Date.now()+60000;}).finally(()=>{pending=undefined;});
    }
    if(!last&&pending)await Promise.race([pending,new Promise(resolve=>setTimeout(resolve,1100))]);
    return last&&now-last.at<expiry?last:null;
  };
}
const permits=feed(async()=>{
  const today=dateKey(Date.now());
  const since=iso(Date.parse(today)-548*day);
  const query="select issue_date,applieddate,original_zip where permittype='BP' and permit_class_mapped='Residential' and work_class in ('Remodel','Addition and Remodel') and issue_date >= '"+since+"' order by issue_date desc limit 5000";
  return market(await read("https://data.austintexas.gov/resource/3syk-w9eu.json?$query="+encodeURIComponent(query)),today);
},3600000,2*day);
const forecast=feed(async()=>{
  const periods:Period[]=(await read("https://api.weather.gov/gridpoints/EWX/156,91/forecast"))?.properties?.periods;
  if(!daytime(periods,Date.now()).length)throw Error("No forecast");
  return periods;
},900000,7200000);

export async function brief(){
  const [city,nws]=await Promise.all([permits(),forecast()]);
  return {market:city?.value, checked:city?dateKey(city.at):null, days:daytime(nws?.value??[],Date.now())};
}
