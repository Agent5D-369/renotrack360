import { captureTrade } from "@/lib/flipside-trades";
import { planningRange } from "@/lib/flipside-range";
import { estimateCss } from "@/lib/flipside-estimator";
import { guides, guideCss } from "@/lib/flipside-guides";
import { intro, storyCss } from "@/lib/flipside-story";
import { pages, footer, privateRequest } from "@/lib/flipside-pages";
import { feature, viewer } from "@/lib/flipside-work";
import { workCss } from "@/lib/flipside-style";
import { sendEmail } from "@/lib/email-sender";
import { report, reportCss, behavior } from "@/lib/austin-report";
import { brief, origin, isFlipside } from "@/lib/austin";
import { prisma } from "@/lib/prisma";
import { captureInquiry } from "@/lib/inquiry";
import { createHash } from "node:crypto";

const source = "Flipside Austin website";
const title = "Whole-Home Remodeling in Austin, TX | Flipside Renovations";
const description = "Plan a whole-house remodel in Austin, TX. Flipside handles design and construction, with weekly photo updates for local homeowners and out-of-state owners.";
const schema = { "@context":"https://schema.org", "@type":"HomeAndConstructionBusiness", name:"Flipside Renovations",
  url:origin, telephone:"+17277553547", foundingDate:"2017-01-17", founder:{"@type":"Person",name:"Rick Broider",url:origin+"/about",image:origin+"/brand/rick-portrait.webp",jobTitle:"Founder and project lead"}, image:origin+"/brand/austin-living.jpg", description, areaServed:{"@type":"City",name:"Austin, Texas"},
  hasOfferCatalog:{"@type":"OfferCatalog",name:"Austin renovations",itemListElement:["Whole-home remodeling","Remote owner renovation management","Pre-sale renovation","Renovation rescue"].map(name=>({"@type":"Offer",itemOffered:{"@type":"Service",name}}))} };
const options = (items: readonly string[]) => items.map(item => "<option>"+item+"</option>").join("");
const headers = {"Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store"};
const attempts = new Map<string,number[]>();
export async function POST(req: Request) {
  const host = req.headers.get("host");
  if (!host || req.headers.get("origin") !== "https://"+host || !req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) return new Response(null,{status:403});
  if (Number(req.headers.get("content-length") ?? Infinity)>16000) return new Response(null,{status:413});
  const key = createHash("sha256").update(req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",").at(-1) || "unknown").digest("hex");
  const form = await req.formData();
  if(form.get("intent")==="range"){
    const bucket="range:"+key;
    const times=attempts.get(bucket)?.filter(t=>Date.now()-t<60000)??[];
    if(times.length>=30)return new Response(null,{status:429});
    if(attempts.size>5000)attempts.delete(attempts.keys().next().value!);
    attempts.set(bucket,[...times,Date.now()]);
    let input:unknown;
    try{input=JSON.parse(String(form.get("input")))}catch{return new Response(null,{status:400})}
    const result=planningRange(input);
    return result?Response.json(result,{headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex"}}):new Response(null,{status:400});
  }
  const recent = (attempts.get(key)??[]).filter(t=>Date.now()-t<600000);
  if (recent.length>=6) return new Response("Please try again in ten minutes.",{status:429});
  if (attempts.size>5000) attempts.delete(attempts.keys().next().value!);
  attempts.set(key,[...recent,Date.now()]);

  if(form.get("intent")==="trade"){
    const ok=await captureTrade(prisma,Object.fromEntries(form),async()=>{
      const to=process.env.FLIPSIDE_INQUIRY_ALERT;
      if(!to)throw Error("Missing recipient");
      const result=await sendEmail({to,subject:"New Austin trade application",text:"Review this unverified applicant in RenoTrack360. https://www.renotrack360.com/profiles?type=APPLICANTS"});
      if(!result.sent)throw Error("Delivery failed");
    }).catch(()=>null);
    const message=ok?"Trade application received. We’ll review your experience and availability.":ok===null?"Unable to save. Go back and try again.":"Go back and check each field, including ten phone digits and a work example of at least 20 characters.";
    return new Response(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Trade application</title><main style="max-width:36rem;margin:12vh auto;padding:24px;font:18px/1.5 Arial"><h1>Flipside trade partners</h1><p>${message}</p><a href="/austin-trade-partners">Trade partners</a></main></html>`,{status:ok?200:ok===null?503:400,headers:{...headers,"X-Robots-Tag":"noindex"}});
  }
  if(form.get("intent")==="private") return privateRequest(form);
  const result = await captureInquiry(prisma, Object.fromEntries(form), source, async (_id,receiptTo) => {
    const to = process.env.FLIPSIDE_INQUIRY_ALERT;
    if (!to) throw new Error("Alert address missing");
    const result = await sendEmail({
      to, subject: "New Flipside renovation inquiry",
      text: "A new Austin project inquiry is in RenoTrack360. Open Leads and expand Austin inquiry.\nhttps://www.renotrack360.com/leads",
      html: '<p>A new Austin project inquiry is in RenoTrack360.</p><p><a href="https://www.renotrack360.com/leads">Open Leads</a> and expand Austin inquiry.</p>'
    });
    if(!result.sent)console.error("Staff alert failed",_id);
    if(receiptTo){
      const receiptKey="receipt:"+createHash("sha256").update(receiptTo.toLowerCase()).digest("hex");
      if((attempts.get(receiptKey)?.[0]??0)>Date.now()-86400000)return;
      attempts.set(receiptKey,[Date.now()]);
      const receipt=await sendEmail({to:receiptTo, subject:"Flipside received your Austin renovation inquiry",
        text:"Thank you for sharing your project with Flipside Renovations. We’ll review the location, scope and timing before contacting you. No visit or call is booked yet. Please keep access codes and personal documents out of email. If you didn’t submit this request, no action is needed."});
      if(!receipt.sent)console.error("Inquiry receipt failed",_id);
    }

  }).catch(()=>"error");
  if (result==="error") return new Response("We could not save your request. Go back and try again.",{status:503});
  if (!result) return new Response("Check the email, five-digit ZIP and project details. Go back to correct them.",{status:400});
  return new Response('<!doctype html><meta name="viewport" content="width=device-width"><title>Project received</title><main style="max-width:35rem;margin:12vh auto;padding:2rem;color:#161615"><h1>Thank you. We received your project.</h1><p>Flipside will review the scope, location and timing you shared. Your request does not book a site visit.</p><a href="/">Back to Flipside Renovations</a></main>',{headers:{...headers,"X-Robots-Tag":"noindex"}});
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const slug = url.searchParams.get("view") || "";
  const page = Object.hasOwn(pages,slug) ? pages[slug] : null;
  const calculator=slug==="/austin-renovation-estimator";
  const guide = Object.hasOwn(guides,slug);
  const data = page ? null : await brief();
  if(data && new URL(req.url).searchParams.get("brief")==="1") return new Response(report(data),{headers:{...headers,"X-Austin-Brief":"1","X-Robots-Tag":"noindex"}});
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="/brand/flipside-original.png"><title>${page ? page[0]+" | Flipside Renovations" : title}</title><meta name="description" content="${page?.[1] ?? description}"><link rel="canonical" href="${origin}${page?slug:"/"}">
<meta property="og:title" content="${page ? page[0]+" | Flipside Renovations" : title}"><meta property="og:description" content="${page?.[1] ?? description}"><meta property="og:url" content="${origin}${page?slug:"/"}"><meta property="og:image" content="${origin}${slug==="/portfolio/austin-slab"?"/brand/work/slab-wide.webp":"/brand/austin-living.jpg"}">
<script type="application/ld+json">${JSON.stringify(slug==="/about" ? {"@context":"https://schema.org","@type":"AboutPage",url:origin+"/about",name:"Meet Rick Broider",mainEntity:schema} : guide ? {"@context":"https://schema.org","@type":"WebPage",name:guides[slug][0],url:origin+slug,description:guides[slug][1],about:{"@type":"Service",name:guides[slug][0],areaServed:"Austin, Texas",provider:schema}} : schema)}</script>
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
${reportCss}
${workCss}${storyCss}${guideCss}${calculator?estimateCss:""}
#plan .check{display:flex;align-items:center;gap:10px}#plan .check input{width:20px;height:20px;margin:0;padding:0}
header{gap:clamp(14px,2vw,36px)}
.logo{width:clamp(76px,6.6vw,110px)}
.voice{font-size:16px;font-weight:bold;white-space:nowrap;text-decoration:none;color:var(--yellow)}
.hero{grid-template-columns:minmax(0,46fr) minmax(0,54fr);min-height:min(76svh,760px)}
.hero article{padding:clamp(26px,5vh,70px) 3vw clamp(26px,5vh,70px) var(--edge)}
.hero h1{font-size:clamp(40px,min(4.45vw,8.8vh),82px);max-width:16ch}
.hero p{margin:20px 0 26px;line-height:1.45;max-width:43ch}
.hero .fit{font-size:14px;margin:14px 0 0;color:#ccc}
.hero .actions{gap:12px}
.hero .actions a{padding:13px 18px;border:1px solid transparent;min-height:48px}
.hero .actions .budgetLink{border-color:#aaa;text-decoration:none}
.budgetLink:hover{border-color:var(--yellow)}
.tour{position:relative;align-self:stretch;display:block}
.tour img{position:absolute;inset:0;height:100%;object-position:50% 62%}
.tour span{position:absolute;bottom:20px;left:20px;background:#161615ed;padding:11px 16px;font-weight:bold;font-size:14px}
@media(max-width:1150px){header nav{gap:16px}nav a,.voice,header .btn{font-size:14px}header .btn{padding:12px}.hero .actions a{padding:12px;font-size:14px}}
@media(max-width:990px){header nav{display:none}.voice{margin-left:auto}.hero .actions a{font-size:13px;padding:11px 9px}}
@media(min-width:861px) and (max-height:650px){.hero small{margin-bottom:14px}.hero p:not(.fit){margin:14px 0 20px;font-size:16px}.hero{min-height:calc(100svh - 76px)}.logo{width:82px}}
@media(max-width:860px){.hero{grid-template-columns:1fr;min-height:0}.hero article{padding:32px var(--edge)}.hero h1{font-size:clamp(36px,8.8vw,56px)}.hero small{font-size:10px;letter-spacing:.06em}.tour{aspect-ratio:1.75}.tour span{bottom:12px;left:12px}.hero p{margin:16px 0 20px}.hero .actions{gap:8px}.hero .actions a{display:grid;place-items:center;flex:1}.logo{width:72px}.voice{font-size:15px}}
@media(max-width:480px){header{flex-wrap:wrap;gap:8px}header .btn{font-size:12px;min-height:40px;padding:8px}.logo{width:60px}header .voice{font-size:13px}}
@media(max-width:365px){.hero .actions a{flex-basis:100%}header:has(.btn) .voice{display:none}}
body>header{position:sticky;top:0;z-index:40;background:#161616;box-shadow:0 3px 14px #0002}html{scroll-padding-top:clamp(100px,12vw,168px)}@media(max-width:700px){html{scroll-padding-top:146px}}@media print{body>header{position:static}}</style></head><body>
<header><a class="logo" href="/#" aria-label="Flipside Renovations home"><img src="/brand/flipside-original.png" alt="Flipside Renovations"></a>
<nav aria-label="Main"><a href="/about">About us</a><a href="/portfolio">Portfolio</a><a href="/#owners">Remote owners</a><a href="/#brief">Austin today</a></nav>
<a class="voice" href="tel:+17277553547" aria-label="Call Flipside at 727 755 3547">(727) 755-3547</a>
${page?`<a class="btn" href="${(slug==="/austin-trade-partners"||slug==="/austin-field-superintendent")?"#apply":guide?"#plan":"/#plan"}">${(slug==="/austin-trade-partners"||slug==="/austin-field-superintendent")?"Apply to work with us":"Plan my renovation"}</a>`:""}</header>
<main>${page ? `<section class="edition"><small><a href="/">Flipside Renovations</a> / ${slug.startsWith("/portfolio")?"Project archive":slug==="/about"?"About us":(slug==="/austin-trade-partners"||slug==="/austin-field-superintendent")?"Trade partners":calculator?"Planning tools":guide?"Planning guide":"Website"}</small><h1>${page[0]}</h1><p>${page[1]}</p>${page[2]}</section>${viewer}` : data ? `<section class="hero dark"><article>
<small>Whole-home remodeling &nbsp; / &nbsp; Veteran-owned</small>
<h1>Renovate your Austin home from anywhere.</h1>
<p>Whether it’s your home or one you inherited, see progress every week in photos. You approve changes to cost and timing before the work begins.</p>
<div class="actions"><a class="btn" href="#plan">Discuss my project →</a><a class="budgetLink" href="/austin-renovation-estimator">Estimate my budget</a></div>
<p class="fit">Projects generally start at $50,000.</p></article>
<a class="tour" href="/portfolio/austin"><img fetchpriority="high" src="/brand/austin-living.jpg" alt="Finished North Austin living room and kitchen"><span>Tour this North Austin remodel →</span></a></section>
${feature}
${intro}
<section id="owners" class="split"><img loading="lazy" src="/brand/austin-kitchen.jpg" alt="Finished open kitchen and dining area viewed from the adjoining living room">
<article><small>For out-of-town owners</small><h2>Manage an Austin renovation from anywhere.</h2>
<p>Start with a documented walkthrough. Weekly photos show what changed, what’s next and where we need your decision.</p>
<details open><summary>How do I renovate an inherited house in Austin?</summary><p>Tell us who has access and who can approve work. We’ll document the condition of the house and help your family weigh repairs against a larger renovation.</p><p><a href="/austin-inherited-home">Plan an inherited home renovation →</a></p></details>
<details><summary>Which repairs should I make before selling?</summary><p>Share the listing window and your agent’s recommendations. We’ll separate necessary repairs from optional improvements and work backward from the target date.</p></details>
<details><summary>Can you finish a stalled remodel?</summary><p>Bring the plans and inspection history. We’ll review what’s visible, flag unresolved questions and define what it will take to finish.</p></details>
<details><summary>How do changes get approved?</summary><p>Review the price and schedule impact before approving a change. At handoff, keep your selections, project photos and warranty information together.</p></details></article></section>
<section id="brief">${report(data)}</section><script>${behavior}</script>
` : ""}${!page || guide ? `<section id="plan" class="split dark"><article><small>Start with the property</small><h2>What would you like to change?</h2><p>We focus on substantial renovations in Austin, generally starting at $50,000. If you’re unsure about budget, choose “Still planning.”</p><p>The first 30-minute video consultation is free. Our standard $750 on-site assessment includes field measurements, a written scope and a preliminary budget. We credit the full fee toward your renovation contract.</p><p>After you submit, we’ll review the scope and timing and contact you about the next step. Leave out access codes, financial records and estate documents.</p></article>
<form action="${isFlipside(req)?"/":"/austin"}" method="post">
${guide?`<input type="hidden" name="guide" value="${calculator?"Estimator":slug==="/austin-inherited-home"?"Inherited home":"Whole-home planning"}">`:""}
${calculator?'<input type="hidden" name="estimate"><p class="full" id="attached"></p>':""}
<fieldset id="property"><legend>1 of 2 · Your property</legend>
<label>Property ZIP<input name="zip" required inputmode="numeric" pattern="[0-9]{5}" maxlength="5"></label>
<label>Project<select name="project">${options(projects)}</select></label>
<label>Budget range<select name="budget" required><option value="">Choose a range</option>${options(budgets)}</select></label>
<label>Ideal start<select name="timing">${options(timings)}</select></label>
<button type="button" hidden class="btn full" id="continue">Continue to contact details →</button></fieldset>
<fieldset id="contact"><legend>2 of 2 · Your contact details</legend>
<button type="button" id="back" hidden class="back full">← Edit property details</button>
<label>Name<input name="name" autocomplete="name" required minlength="2" maxlength="100"></label><label>Email<input name="email" type="email" autocomplete="email" required maxlength="200"></label>
<label>Phone (optional)<input name="phone" type="tel" autocomplete="tel" maxlength="30"></label>
<label>Your role<select name="role" required><option value="">Choose your role</option>${options(roles)}</select></label>
<label class="full">What needs work? Who can provide access?<textarea name="details" rows="4" minlength="10" maxlength="2000" required placeholder="Include at least 10 characters."></textarea></label>
<label class="full">Preferred call window (Central time)<select name="callWindow"><option value="">Email me first</option><option value="Morning">Weekday morning</option><option value="Afternoon">Weekday afternoon</option></select></label>
<label class="full check"><input name="receipt" type="checkbox" value="yes">Email me a confirmation</label>
<input type="text" name="website" hidden style="display:none" tabindex="-1" autocomplete="off">
<p class="full">Flipside Renovations will use these details to review and respond to your inquiry. Submitting does not book a visit. <a href="/privacy">Privacy notice</a></p><button type="submit" class="btn full">Send my project details →</button></fieldset><p class="full" role="status" id="feedback" tabindex="-1"></p></form>
<script>
const form=document.querySelector('#plan form'),feedback=document.querySelector('#feedback'),button=form.querySelector('[type=submit]');
form.elements.callWindow.onchange=()=>{
  const phone=form.elements.phone;
  phone.required=!!form.elements.callWindow.value;
  phone.parentElement.firstChild.textContent=phone.required?"Phone for requested call":"Phone (optional)";
};
const propertyStep=form.querySelector('#property'),contactStep=form.querySelector('#contact');
const nextStep=form.querySelector('#continue'),backStep=form.querySelector('#back');
function showContact(open){
  propertyStep.hidden=open;
  contactStep.hidden=contactStep.disabled=!open;
  (open?contactStep:propertyStep).querySelector('input').focus();
  form.scrollIntoView({block:'start'});
}
nextStep.hidden=backStep.hidden=false;
contactStep.hidden=contactStep.disabled=true;
nextStep.onclick=()=>{if(form.reportValidity())showContact(true)};
backStep.onclick=()=>showContact(false);
form.addEventListener('keydown',e=>{
  if(e.key==='Enter' && e.target.name==='zip'){e.preventDefault();nextStep.click()}
});
form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(contactStep.hidden){nextStep.click();return}
  if(button.disabled)return;
  button.disabled=backStep.disabled=true;
  feedback.textContent='Sending your project details…';
  try{
    const response=await fetch(form.action,{method:'POST',body:new URLSearchParams(new FormData(form))});
    if(response.ok && !response.redirected){
      form.reset();
      feedback.textContent='Thank you. Flipside received your project details. We’ll review your plans and follow up using the contact information you shared.';

      form.replaceChildren(feedback);
    }else{
      feedback.textContent=response.status===429?'Please wait ten minutes before trying again.':response.status===400?'Check your email, five-digit ZIP and project description. Include at least ten characters.':'We couldn’t save your details. Please try again.';
      button.disabled=backStep.disabled=false;
    }
  }catch{feedback.textContent='Check your connection and try again. Your details are still here.';button.disabled=backStep.disabled=false;}
  feedback.focus();
});
</script></section>` : ""}</main>
${footer}</body></html>`,{headers:isFlipside(req)?headers:{...headers,"X-Robots-Tag":"noindex"}});
}
import { roles, projects, budgets, timings } from "@/lib/inquiry";
