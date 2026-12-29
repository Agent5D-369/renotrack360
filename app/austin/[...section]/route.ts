import { GET as render } from "../route";
import { pages } from "@/lib/flipside-pages";

export async function GET(req:Request, context:{params:Promise<{section:string[]}>}) {
  const slug="/"+(await context.params).section.join("/");
  if(!Object.hasOwn(pages,slug)) return new Response(null,{status:404});
  const url=new URL(req.url);
  url.search="?view="+encodeURIComponent(slug);
  return render(new Request(url,{headers:req.headers}));
}
