import { isFlipside, origin } from "@/lib/austin";
export function GET(req: Request) {
  const rules = isFlipside(req) ? "Allow: /$\nAllow: /about\nAllow: /austin-field-superintendent\nAllow: /austin-trade-partners\nAllow: /austin-renovation-estimator\nAllow: /austin-whole-home-remodel\nAllow: /austin-inherited-home\nAllow: /portfolio\nAllow: /privacy\nAllow: /terms\nAllow: /accessibility\nAllow: /requests\nAllow: /brand/\nAllow: /_next/static/\nAllow: /sitemap.xml\nDisallow: /\nSitemap: " + origin + "/sitemap.xml" : "Disallow: /";
  return new Response("User-agent: *\n" + rules + "\n", {headers: {"Content-Type":"text/plain", "Cache-Control":"public, max-age=300"}});
}
