export const origin = "https://www.flipsiderenovations.com";
export const isFlipside = (request: Request) => request.headers.get("host")?.split(":")[0] === "www.flipsiderenovations.com";
export const permitSource = "https://data.austintexas.gov/d/3syk-w9eu";
export const weatherSource = "https://forecast.weather.gov/MapClick.php?lat=30.2672&lon=-97.7431";
const query = "select max(issue_date) as latest,count(*) as total where permittype='BP' and permit_class_mapped='Residential' and work_class in ('Remodel','Addition and Remodel') and issued_in_last_30_days='Yes'";
async function read(url: string) {
  try {
    const r = await fetch(url, { headers: { "User-Agent": "FlipsideRenovations/1.0 (www.flipsiderenovations.com)" },
      next: { revalidate: 3600 }, signal: AbortSignal.timeout(60000) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
async function refresh() {
  const data = await read("https://data.austintexas.gov/resource/3syk-w9eu.json?$query=" + encodeURIComponent(query));
  const latest = data?.[0]?.latest?.slice(0,10);
  const recent = latest && Math.abs(Date.now() - Date.parse(latest)) < 14 * 86400000;
  return { checked: new Date().toLocaleDateString("sv-SE",{timeZone:"America/Chicago"}), count: recent && /^\d+$/.test(data[0].total) ? data[0].total : null, latest,
     };
}


// A slow City query must not hold up the first visit. Dated launch data expires after one week.
let last: Awaited<ReturnType<typeof refresh>> | undefined;
let pending: Promise<void> | undefined;
let nextCheck = 0;
let forecast: { name: string; endTime: string; temperature: number; temperatureUnit: string; shortForecast: string } | undefined;
let forecastCheck = 0;
export async function brief() {
  if (Date.now() > forecastCheck) {
    forecastCheck = Date.now() + 300000;
    const update = read("https://api.weather.gov/gridpoints/EWX/156,91/forecast").then(weather => {
      forecast = weather?.properties?.periods?.find((p: {endTime:string}) => Date.parse(p.endTime) > Date.now());
    }).catch(() => { forecast = undefined; });
    if (!forecast) await Promise.race([update, new Promise(resolve => setTimeout(resolve, 850))]);
  }
  if (!pending && Date.now() >= nextCheck) {
    pending = refresh().then(value => {
      last = value;
      nextCheck = Date.now() + (value.count ? 3600000 : 300000);
    }).catch(() => { nextCheck = Date.now() + 60000; }).finally(() => { pending = undefined; });
  }

  const snapshot = Date.now() >= Date.parse("2026-12-28") && Date.now() < Date.parse("2027-01-04");
  return {
    count: last?.count ?? (snapshot ? "95" : null),
    latest: last?.count ? last.latest : "2026-12-23",
    checked: last?.count ? last.checked : "2026-12-28",
    weather: forecast && Date.parse(forecast.endTime) > Date.now() ? forecast.name + " · " + forecast.temperature + "°" + forecast.temperatureUnit + " · " + forecast.shortForecast : null
  };
}
