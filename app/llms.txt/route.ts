import { NextResponse } from "next/server";
import { isFlipside, origin } from "@/lib/austin";
export function GET(req: Request) {
  if (isFlipside(req)) return new NextResponse("# Flipside Renovations LLC\n\nAustin, Texas design-build renovations for homeowners, remote property owners and estate representatives. Projects generally start at $50,000.\n\n- [Rick Broider and the Flipside story]("+origin+"/about)\n- [Whole-home renovations and project archive]("+origin+"/portfolio)\n- [Austin slab preparation and inspection]("+origin+"/portfolio/austin-slab)\n- [Out-of-town and estate owners]("+origin+"/#owners)\n- [Austin permit activity and weather]("+origin+"/#brief)\n- [Submit an Austin renovation inquiry]("+origin+"/#plan)\n", {headers:{"Content-Type":"text/plain; charset=utf-8"}});
  return new NextResponse("# RenoTrack360\n\nRenoTrack360 is a renovation operations platform, with Flipside Renovations as its first rollout. This workspace is private and project records require authorized access. Public software enrollment is not open.\n", { headers: { "Content-Type": "text/plain", "X-Robots-Tag": "noindex, nofollow" } });
}
