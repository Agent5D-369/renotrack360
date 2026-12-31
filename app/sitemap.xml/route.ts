import { isFlipside, origin } from "@/lib/austin";
export function GET(req: Request) {
  if (!isFlipside(req)) return new Response(null,{status:404});
  return new Response('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+["/","/about","/austin-trade-partners","/austin-field-superintendent","/austin-renovation-estimator","/austin-whole-home-remodel","/austin-inherited-home","/portfolio","/portfolio/austin","/portfolio/austin-slab","/portfolio/new-port-richey","/privacy","/terms","/accessibility","/requests"].map(path=>"<url><loc>"+origin+path+"</loc></url>").join("")+'</urlset>',{headers:{"Content-Type":"application/xml"}});
}
