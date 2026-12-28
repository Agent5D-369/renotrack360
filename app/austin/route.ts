import { brief, origin, permitSource, weatherSource, isFlipside } from "@/lib/austin";
import { prisma } from "@/lib/prisma";
import { captureInquiry } from "@/lib/inquiry";
import { createHash } from "node:crypto";

const escapeText = (s: string) => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const source = "Flipside Austin website";
const title = "Austin Whole-Home Renovations | Flipside Renovations";
const description = "Austin design-build renovations for homeowners, out-of-town families and estate representatives. Plan a whole-house remodel, a pre-sale renovation or a project rescue.";
const schema = { "@context":"https://schema.org", "@type":"HomeAndConstructionBusiness", name:"Flipside Renovations",
  url:origin, image:origin+"/brand/austin-living.jpg", description, areaServed:{"@type":"City",name:"Austin, Texas"},
  hasOfferCatalog:{"@type":"OfferCatalog",name:"Austin renovations",itemListElement:["Whole-home remodeling","Remote owner renovation management","Pre-sale renovation","Renovation rescue"].map(name=>({"@type":"Offer",itemOffered:{"@type":"Service",name}}))} };
const options = (items: readonly string[]) => items.map(item => "<option>"+item+"</option>").join("");
const headers = {"Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store"};
const attempts = new Map<string,number[]>();
export async function POST(req: Request) {
  const host = req.headers.get("host");
  if (!host || req.headers.get("origin") !== "https://"+host || !req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) return new Response(null,{status:403});
  if (Number(req.headers.get("content-length") ?? Infinity)>16000) return new Response(null,{status:413});
  const key = createHash("sha256").update(req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",").at(-1) || "unknown").digest("hex");
  const recent = (attempts.get(key)??[]).filter(t=>Date.now()-t<600000);
  if (recent.length>=6) return new Response("Please try again in ten minutes.",{status:429});
  if (attempts.size>5000) attempts.delete(attempts.keys().next().value!);
  attempts.set(key,[...recent,Date.now()]);
  const form = await req.formData();
  const result = await captureInquiry(prisma, Object.fromEntries(form), source).catch(()=>"error");
  if (result==="error") return new Response("We could not save your request. Go back and try again.",{status:503});
  if (!result) return new Response("Check the email, five-digit ZIP and project details. Go back to correct them.",{status:400});
  return new Response('<!doctype html><meta name="viewport" content="width=device-width"><title>Project received</title><main style="max-width:35rem;margin:12vh auto;padding:2rem;color:#183c32"><h1>Thank you. We received your project.</h1><p>Flipside will review the scope, location and timing you shared. Your request does not book a site visit.</p><a href="/">Back to Flipside Renovations</a></main>',{headers:{...headers,"X-Robots-Tag":"noindex"}});
}

export async function GET(req: Request) {
  const data = await brief();
  const today = new Date().toLocaleDateString("en-US",{timeZone:"America/Chicago",month:"long",day:"numeric",year:"numeric"});
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta name="description" content="${description}"><link rel="canonical" href="${origin}/">
<meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:url" content="${origin}/"><meta property="og:image" content="${origin}/brand/austin-living.jpg">
<script type="application/ld+json">${JSON.stringify(schema)}</script>
<style>
*{box-sizing:border-box}html{scroll-padding:24px}body{margin:0;background:#faf7ef;color:#18362e;font:17px/1.58 Arial,sans-serif}header,section,footer{padding:clamp(32px,6vw,100px) 6vw}header,nav,footer{display:flex;align-items:center;justify-content:space-between;gap:2vw}header{padding-block:20px}a{color:inherit;text-underline-offset:5px}nav a,.logo,.btn{text-decoration:none}nav a:hover{text-decoration:underline}.logo{font:bold 32px Georgia;letter-spacing:-1.5px}.logo span,small{display:block;font:700 11px/1.5 Arial;letter-spacing:2px;text-transform:uppercase}.btn{display:inline-block;background:#194435;color:white;font:bold 15px Arial;border:0;padding:17px 22px;border-radius:3px;cursor:pointer}.btn:hover{background:#985334}h1,h2,h3{font:normal clamp(36px,4.6vw,80px)/1.06 Georgia;letter-spacing:-.045em;margin:20px 0}h2{font-size:clamp(34px,3.6vw,65px)}h3{font-size:28px;letter-spacing:-.02em}p{max-width:58ch}img{display:block;width:100%;object-fit:cover}.split,.grid,form{display:grid;grid-template-columns:1fr 1fr;gap:4vw;align-items:center}.hero{padding:0 0 0 6vw;grid-template-columns:42fr 58fr}.hero article{padding:45px 0}.hero img{height:clamp(510px,45vw,760px);object-position:45% center}.hero .btn{margin:14px 22px 12px 0}.dark{background:#18362e;color:#faf7ef}.band{padding-block:21px;text-align:center;letter-spacing:1px;font-size:14px}.grid{grid-template-columns:repeat(3,1fr);align-items:start}.grid article{border-top:1px solid;padding-top:9px}.sand{background:#ede7da}.brief{align-items:start}.brief a{font-size:14px}form{gap:16px;align-items:start}label{font-size:14px}input,select,textarea{display:block;width:100%;min-width:0;font:16px Arial;padding:13px;border:1px solid #c8c3b6;border-radius:2px;background:white;color:#18362e;margin-top:5px}label{min-width:0}.full{grid-column:1/-1}form .btn{background:#f1d3ab;color:#18362e}form .btn:hover{background:white}footer{font-size:14px;padding-block:30px}
@media(max-width:840px){nav{display:none}.split,.grid{grid-template-columns:1fr;gap:24px}.hero{padding:0}.hero article{padding:32px 6vw 0}.hero img{height:54vw}.logo{font-size:26px}.btn{font-size:14px;padding:15px}.logo span{font-size:9px}h1{font-size:clamp(42px,8vw,62px)}form{grid-template-columns:1fr}.band{font-size:12px}footer{flex-wrap:wrap}}
</style></head><body>
<header><a class="logo" href="#">Flipside<span>Renovations</span></a><nav><a href="#work">Our work</a><a href="#owners">Remote owners</a><a href="#brief">Austin today</a></nav><a class="btn" href="#plan">Plan my renovation</a></header>
<main><section class="split hero"><article><small>Austin, Texas &nbsp; / &nbsp; Design-build</small>
<h1>Turn the home you have into the home you actually want.</h1>
<p>Whole-home renovations in Austin, from the first walkthrough to the final handoff. Follow the work, review costs and make decisions from here or across the country.</p>
<a class="btn" href="#plan">Plan my renovation</a><a href="#work">See our work ↓</a></article>
<img fetchpriority="high" src="/brand/austin-living.jpg" alt="Flipside renovation with warm wood flooring and an open view from the living room into the kitchen"></section>
<section class="dark band">Veteran owned &nbsp; · &nbsp; Austin, Texas &nbsp; · &nbsp; Projects from $50,000</section>
<section class="split" id="work"><img loading="lazy" src="/brand/kitchen-bath.jpg" alt="Flipside project archive showing the kitchen and bathroom before and after renovation"><article><small>From our project archive</small><h2>Two rooms, one renovation.</h2><p>In the kitchen, darker cabinets frame light counters. In the bathroom, a tiled shower replaces the tub. Look closely at the storage, lighting and finishes as well as the layout.</p><p>For a whole house, we start by asking which rooms need to work differently and what’s worth keeping.</p></article></section>
<section id="owners" class="sand"><small>Renovating an Austin home from out of town</small><h2>Own the property, even if you’re miles away.</h2>
<div class="grid"><article><h3>Inherited a home?</h3><p>Tell us who can provide access, who approves decisions and whether you plan to keep, rent or sell. A documented walkthrough gives everyone the same starting point.</p></article>
<article><h3>Preparing to sell?</h3><p>Bring your agent’s recommendations and listing window. We can separate necessary work from optional upgrades and plan the sequence around your target date.</p></article>
<article><h3>Taking over unfinished work?</h3><p>Share the existing plans and inspection history. We’ll review what’s visible, identify open questions and define a scope for finishing the renovation.</p></article></div>
<h3>How you stay involved</h3><p>Review progress photos and upcoming decisions in weekly updates. See the cost and schedule impact of changes before approving them. At handoff, keep a record of selections, photos and warranty information.</p><a href="#plan">Tell us about your Austin property →</a></section>
<section class="split brief" id="brief"><article><small>Austin renovation brief · ${today}</small><h2>What’s happening in Austin?</h2>
<p>${data.count ? "<strong>"+Number(data.count)+" residential remodel permits</strong> in the city’s 30-day window checked "+data.checked+". Latest issue date in this count: "+escapeText(data.latest)+".":"View the city’s latest remodel activity at the source."}</p>
<p>Includes residential building permits for remodels and additions with remodels. Permit volume measures activity. It can’t tell you what your project will cost or when a crew is available.</p><a href="${permitSource}">City of Austin permit records ↗</a></article>
<article><small>Central Austin forecast</small><h3>${escapeText(data.weather || "Check the local forecast")}</h3><p>If your scope opens the roof or exterior walls, ask how the crew will protect the house between workdays. For a vacant property, agree on who will check it after a storm.</p><a href="${weatherSource}">National Weather Service forecast ↗</a></article></section>
<section id="plan" class="split dark"><article><small>Start with the property</small><h2>What would you like to change?</h2><p>We focus on substantial renovations in Austin, generally starting at $50,000. Share the ZIP code and a few details so we can review fit before scheduling a walkthrough.</p><p>For an estate, please leave out financial records, access codes and personal documents.</p></article>
<form method="post"><label>Name<input name="name" autocomplete="name" required minlength="2" maxlength="100"></label><label>Email<input name="email" type="email" autocomplete="email" required maxlength="200"></label>
<label>Phone (optional)<input name="phone" type="tel" autocomplete="tel" maxlength="30"></label><label>Property ZIP<input name="zip" required inputmode="numeric" pattern="[0-9]{5}" maxlength="5"></label>
<label>Your role<select name="role">${options(roles)}</select></label><label>Project<select name="project">${options(projects)}</select></label>
<label>Budget range<select name="budget" required><option value="">Choose a range</option>${options(budgets)}</select></label><label>Ideal start<select name="timing">${options(timings)}</select></label>
<label class="full">What needs work? Who can provide access?<textarea name="details" rows="4" minlength="10" maxlength="2000" required></textarea></label>
<input type="text" name="website" hidden style="display:none" tabindex="-1" autocomplete="off">
<label class="full">Flipside Renovations will use these details to review and respond to your inquiry. Submitting does not book a visit.</label><button class="btn full">Send my project details →</button></form></section></main>
<footer>Flipside Renovations LLC · Austin, Texas<a href="#">Back to top ↑</a></footer></body></html>`,{headers:isFlipside(req)?headers:{...headers,"X-Robots-Tag":"noindex"}});
}
import { roles, projects, budgets, timings } from "@/lib/inquiry";
