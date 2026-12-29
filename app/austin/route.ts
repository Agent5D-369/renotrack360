import { sendEmail } from "@/lib/email-sender";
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
  const result = await captureInquiry(prisma, Object.fromEntries(form), source, async () => {
    const to = process.env.FLIPSIDE_INQUIRY_ALERT;
    if (!to) throw new Error("Alert address missing");
    const result = await sendEmail({
      to, subject: "New Flipside renovation inquiry",
      text: "A new Austin project inquiry is in RenoTrack360. Open Leads and expand Austin inquiry.\nhttps://www.renotrack360.com/leads",
      html: '<p>A new Austin project inquiry is in RenoTrack360.</p><p><a href="https://www.renotrack360.com/leads">Open Leads</a> and expand Austin inquiry.</p>'
    });
    if (!result.sent) throw new Error("Email unavailable");
  }).catch(()=>"error");
  if (result==="error") return new Response("We could not save your request. Go back and try again.",{status:503});
  if (!result) return new Response("Check the email, five-digit ZIP and project details. Go back to correct them.",{status:400});
  return new Response('<!doctype html><meta name="viewport" content="width=device-width"><title>Project received</title><main style="max-width:35rem;margin:12vh auto;padding:2rem;color:#161615"><h1>Thank you. We received your project.</h1><p>Flipside will review the scope, location and timing you shared. Your request does not book a site visit.</p><a href="/">Back to Flipside Renovations</a></main>',{headers:{...headers,"X-Robots-Tag":"noindex"}});
}

export async function GET(req: Request) {
  const data = await brief();
  const today = new Date().toLocaleDateString("en-US",{timeZone:"America/Chicago",month:"long",day:"numeric",year:"numeric"});
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="/brand/flipside-original.png"><title>${title}</title><meta name="description" content="${description}"><link rel="canonical" href="${origin}/">
<meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:url" content="${origin}/"><meta property="og:image" content="${origin}/brand/austin-living.jpg">
<script type="application/ld+json">${JSON.stringify(schema)}</script>
<style>
/* Hallmark · pre-emit critique: P5 H5 E4 S5 R4 V4 */
:root{--ink:#161615;--paper:#fff;--subtle:#f2f1ec;--yellow:#ff0;--line:#aaa9a1;--font:Arial,Helvetica,sans-serif;--edge:clamp(20px,5.5vw,108px)}
*{box-sizing:border-box}html,body{overflow-x:clip;margin:0}body{background:var(--paper);color:var(--ink);font:17px/1.55 var(--font)}::selection{background:var(--yellow);color:var(--ink)}
header,nav,footer,.actions{display:flex;align-items:center;gap:clamp(18px,3vw,56px)}header,footer{justify-content:space-between;padding:0 var(--edge)}header,.dark{background:var(--ink);color:var(--paper)}header{border-bottom:1px solid #ffffff33}
.logo{width:120px;flex:none}img{display:block;width:100%;object-fit:cover}nav{margin-left:auto}a{color:inherit;text-underline-offset:5px;text-decoration-thickness:1px}nav a,footer a,.actions a,.btn{font-size:15px;font-weight:700;white-space:nowrap}nav a,.btn{text-decoration:none}nav a:hover,.dark a:not(.btn):hover{color:var(--yellow)}:focus-visible{outline:3px solid currentColor;outline-offset:4px;box-shadow:0 0 0 5px var(--yellow)}
.btn{background:var(--yellow);color:var(--ink);display:inline-flex;justify-content:center;align-items:center;gap:20px;padding:15px 22px;min-height:48px;font-family:var(--font);border:0;cursor:pointer}.btn:hover{background:var(--paper);color:var(--ink)}.btn:disabled{opacity:.75;cursor:wait}
h1,h2,h3,p,figure{margin:0}h1,h2,h3{line-height:1.02;letter-spacing:-.04em;text-wrap:balance;overflow-wrap:anywhere}h1{font-size:clamp(46px,5.6vw,96px)}h2{font-size:clamp(36px,4.1vw,72px)}h3{font-size:clamp(22px,2vw,34px);letter-spacing:-.025em}p{max-width:62ch;margin:18px 0}small,figcaption,summary{font-weight:700;font-size:12px;letter-spacing:.11em;text-transform:uppercase}small{display:block;margin-bottom:22px}.dark small{color:var(--yellow)}
section{padding:clamp(50px,6vw,110px) var(--edge)}.split,.hero,.photos,form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5vw;align-items:center}.hero{grid-template-columns:minmax(0,44fr) minmax(0,56fr);padding:0;gap:0}.hero article{padding:clamp(48px,6vw,110px) 4vw clamp(48px,6vw,110px) var(--edge)}.hero>img{height:100%;min-height:0;object-position:48% center}.hero p{font-size:clamp(17px,1.3vw,22px);max-width:39ch;color:var(--subtle);margin:26px 0 32px}.actions{gap:24px;flex-wrap:wrap}
.intro{display:flex;justify-content:space-between;align-items:end;gap:32px;margin-bottom:36px}.intro p{max-width:37ch;margin:0}.photos{gap:clamp(12px,1.6vw,32px)}.crop{overflow:hidden;aspect-ratio:1.34;position:relative}.crop img{position:absolute;width:200%;height:200%;max-width:none;object-fit:fill}.end img{right:0}.bath img{bottom:0}figcaption{margin:12px 0 24px}.end+figcaption span{background:var(--yellow);padding:4px 6px}
#owners{background:var(--subtle)}#owners img{aspect-ratio:1.2;object-position:58% center}details{border-top:1px solid var(--line)}summary{padding:17px 0;cursor:pointer;letter-spacing:0;text-transform:none;font-size:18px}details p{margin:0 0 18px}#brief{align-items:start;padding-block:48px;font-size:15px}#brief h2,#brief h3{font-size:28px}#brief small{margin-bottom:12px}#plan{align-items:start;grid-template-columns:minmax(0,4fr) minmax(0,6fr)}form{gap:18px;align-items:start}label,form p,footer{font-size:14px}form p{margin:0}label{min-width:0;font-weight:700}input,select,textarea{font:16px var(--font);padding:14px;width:100%;min-width:0;display:block;margin-top:6px;background:var(--paper);border:1px solid var(--line);border-radius:0;color:var(--ink)}textarea{resize:vertical}.full{grid-column:1/-1}footer{padding-block:28px;flex-wrap:wrap}#feedback{color:var(--yellow);font-size:17px}#feedback:empty{display:none}
@media(max-width:1050px){.actions{gap:16px}.hero .btn{padding:14px}.hero h1{font-size:clamp(40px,5vw,56px)}nav{gap:18px}}
@media(max-width:860px){.hero,.split,#plan{grid-template-columns:minmax(0,1fr)}nav{display:none}.logo{width:94px}.hero article{padding:38px var(--edge)}.hero h1{font-size:clamp(42px,8vw,66px);max-width:16ch}.hero p{margin:18px 0 24px}.hero>img{aspect-ratio:1.78;height:auto}.intro{display:block;margin-bottom:24px}.intro p{margin-top:16px}#owners img{aspect-ratio:1.7}.split{gap:32px}.btn,header .btn,.actions a{font-size:14px}.btn{padding:13px 15px}small{margin-bottom:16px}}
@media(max-width:560px){form{grid-template-columns:minmax(0,1fr)}.photos{grid-template-columns:minmax(0,1fr);gap:0}.logo{width:82px}figcaption{margin:7px 0 20px}#plan{gap:10px}.hero h1{font-size:clamp(37px,10vw,52px)}.actions a{font-size:13px}.actions{gap:14px}.hero .btn{padding:13px}footer{gap:10px}}
</style></head><body>
<header><a class="logo" href="#" aria-label="Flipside Renovations home"><img src="/brand/flipside-original.png" alt="Flipside Renovations"></a>
<nav aria-label="Main"><a href="#work">Before &amp; after</a><a href="#owners">Remote owners</a><a href="#brief">Austin today</a></nav>
<a class="btn" href="#plan">Plan my renovation</a></header>
<main><section class="hero dark"><article><small>Austin, Texas &nbsp; / &nbsp; Veteran owned</small>
<h1>Whole-home renovations in Austin.</h1>
<p>One team for design and construction. See the work each week and approve changes before they happen, whether you live here or a thousand miles away.</p>
<div class="actions"><a class="btn" href="#plan">Plan my renovation</a><a href="#work">See the work ↓</a></div></article>
<img fetchpriority="high" src="/brand/austin-living.jpg" alt="Completed living room with a stone fireplace, wood floors and a kitchen pass-through"></section>
<section id="work"><div class="intro"><div><small>Flipside project archive</small><h2>Before &amp; after</h2></div><p>One home, two rooms. See how new cabinetry, lighter counters and a new tile surround changed the space.</p></div>
<div class="photos">
<figure><div class="crop"><img src="/brand/kitchen-bath.jpg" alt="Original kitchen with white cabinet doors and a corner sink"></div><figcaption>Kitchen / Before</figcaption></figure>
<figure><div class="crop end"><img src="/brand/kitchen-bath.jpg" alt="Finished kitchen with wood cabinetry and pale counters"></div><figcaption>Kitchen / <span>After</span></figcaption></figure>
<figure><div class="crop bath"><img loading="lazy" src="/brand/kitchen-bath.jpg" alt="Original bathroom with beige wall tile around the tub"></div><figcaption>Bathroom / Before</figcaption></figure>
<figure><div class="crop end bath"><img loading="lazy" src="/brand/kitchen-bath.jpg" alt="Finished bathroom with a tiled tub surround and new vanity"></div><figcaption>Bathroom / <span>After</span></figcaption></figure>
</div></section>
<section id="owners" class="split"><img loading="lazy" src="/brand/austin-kitchen.jpg" alt="Finished open kitchen and dining area viewed from the adjoining living room">
<article><small>For out-of-town owners</small><h2>Manage an Austin renovation from anywhere.</h2>
<p>Start with a documented walkthrough. Weekly photos show what changed, what’s next and where we need your decision.</p>
<details open><summary>Inherited a property?</summary><p>Tell us who has access and who can approve work. We’ll document the condition of the house and help your family weigh repairs against a larger renovation.</p></details>
<details><summary>Getting ready to sell?</summary><p>Share the listing window and your agent’s recommendations. We’ll separate necessary repairs from optional improvements and work backward from the target date.</p></details>
<details><summary>Taking over unfinished work?</summary><p>Bring the plans and inspection history. We’ll review what’s visible, flag unresolved questions and define what it will take to finish.</p></details>
<details><summary>How do changes get approved?</summary><p>Review the price and schedule impact before approving a change. At handoff, keep your selections, project photos and warranty information together.</p></details></article></section>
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
<p class="full">Flipside Renovations will use these details to review and respond to your inquiry. Submitting does not book a visit.</p><button class="btn full">Send my project details →</button><p class="full" role="status" id="feedback" tabindex="-1"></p></form>
<script>
const form=document.querySelector('form'),feedback=document.querySelector('#feedback'),button=form.querySelector('button');
form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(button.disabled)return;
  button.disabled=true;
  feedback.textContent='Sending your project details…';
  try{
    const response=await fetch(location.pathname,{method:'POST',body:new URLSearchParams(new FormData(form))});
    if(response.ok && !response.redirected){
      form.reset();
      feedback.textContent='Thank you. Flipside received your project details. We’ll review your plans and follow up using the contact information you shared.';

      form.replaceChildren(feedback);
    }else{
      feedback.textContent=response.status===429?'Please wait ten minutes before trying again.':response.status===400?'Check your email, five-digit ZIP and project description. Include at least ten characters.':'We couldn’t save your details. Please try again.';
      button.disabled=false;
    }
  }catch{feedback.textContent='Check your connection and try again. Your details are still here.';button.disabled=false;}
  feedback.focus();
});
</script></section></main>
<footer>Flipside Renovations LLC · Austin, Texas<a href="#">Back to top ↑</a></footer></body></html>`,{headers:isFlipside(req)?headers:{...headers,"X-Robots-Tag":"noindex"}});
}
import { roles, projects, budgets, timings } from "@/lib/inquiry";
