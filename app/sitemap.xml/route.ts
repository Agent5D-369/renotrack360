import { isFlipside, origin } from "@/lib/austin";
export function GET(req: Request) {
  if (!isFlipside(req)) return new Response(null,{status:404});
  return new Response('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'+origin+'/</loc></url></urlset>',{headers:{"Content-Type":"application/xml"}});
}
