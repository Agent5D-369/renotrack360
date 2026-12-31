import { tradePage, fieldPage } from "./flipside-trades";
import { guides } from "./flipside-guides";
import { story } from "./flipside-story";
import { z } from "zod";
import { sendEmail } from "./email-sender";
import { work } from "./flipside-work";
const topics=["Access or copy","Correction","Deletion","Portfolio removal","Privacy preference","Appeal","Accessibility","Other"] as const;
const contact='<p><a href="/requests">Send a private request →</a></p>';
const date="Updated December 29, 2026";
export const pages:Record<string,[string,string,string]>={
 ...work,
 ...guides,
 "/austin-trade-partners":tradePage,
 "/austin-field-superintendent":fieldPage,
 "/about":story,
 "/privacy":["Privacy notice","How Flipside Renovations LLC handles website inquiries, browser preferences and project photographs.",
 `<p>${date}</p><h3>Project inquiries</h3><p>We use your name, contact details, property ZIP, inquiry page, role, project description, budget range and timing to assess the work and respond. We store inquiries in RenoTrack360 and send a private email alert. Please omit access codes, financial records and estate paperwork.</p>
 <h3>Private planning invitations</h3><p>RenoTrack360 stores room measurements, uploaded plans, images and video, consultation bookings, field reports and trade responses for project review. Anyone with your private link can access its invitation until it expires or is revoked. Keep it private. Stripe processes assessment payments. We record payment status and project credits. Use the private request form to request removal.</p><h3>Trade applications</h3><p>We store contact details, service area, crew size, availability and work examples in RenoTrack360 to assess fit and contact applicants about projects. Use the private request form to request correction or deletion.</p><h3>Budget calculator</h3><p>We process scope and area measurements to return a planning range. Your sale comparison stays in the browser. If you submit an inquiry after calculating, we include the displayed planning summary, any preferred call window and your email preferences in the inquiry. You can request a confirmation by email.</p><h3>Website services</h3><p>Hosting, error monitoring and email providers help operate the site and deliver requests. Technical logs may include IP address, browser, time and page requested. To limit abuse, we check recent submissions against a hashed network address over a ten-minute window. We may disclose information when required by law.</p>
 <h3>Austin brief</h3><p>This browser stores your selected ZIP and recent market summaries for return comparisons. Clear them here or in browser settings. Visiting the brief again can save a new summary.</p>
 <button class="btn" onclick="try{for(const k of ['flipside-zip','flipside-market-v1'])localStorage.removeItem(k);this.textContent='Saved brief cleared'}catch{this.textContent='Use browser settings to clear site data'}">Clear saved brief</button>
 <h3>Records and requests</h3><p>Project correspondence may remain in project records and email for follow-up, recordkeeping and dispute resolution. Use the private form to ask about access, correction, deletion, preferences or an appeal. We may need to confirm your identity. To flag a portfolio image, give the page and caption. Please leave out the street address. Requests go to a private inbox outside the sales pipeline.</p>`+contact],
 "/terms":["Website terms","These terms cover use of the Flipside Renovations LLC website.",`<p>${date}</p>
 <h3>Planning a project</h3><p>An inquiry starts a conversation. It does not reserve a crew, create a construction agreement or authorize work. Scope, price, timing, payment and warranties belong in a separate written agreement. Confirm your authority to act for an owner or estate before sharing information.</p>
 <h3>Market information</h3><p>The Austin brief uses public records and forecasts that may change, lag or contain errors. Historical issuance times include applicant time. They cannot predict a specific approval, cost, sale price or safe work window. Verify requirements with the relevant authority.</p>
 <h3>Portfolio and permitted use</h3><p>Past projects illustrate individual results. Photos may show different viewpoints and films are edited for length. Share links freely. Ask before republishing photos, video or branding unless your use is otherwise permitted by law. Do not submit spam, impersonate others or interfere with the service.</p>`+contact],
 "/accessibility":["Accessibility","If a comparison, video or form is hard to use, tell us which page and what format would help.",`<p>Use Tab to reach the divider and arrow keys to compare. The full project includes individual stills. In the photo viewer, use the left and right arrows to browse and Escape to close. The films are silent with on-screen labels and written summaries.</p>`+contact],
 "/requests":["Private requests","For privacy, photo removal or accessibility help. Your message goes directly to our private inbox.",`<form method="post" action="/"><input type="hidden" name="intent" value="private"><label>Request<select name="topic">${topics.map(t=>`<option>${t}</option>`).join("")}</select></label><label>Reply email<input type="email" required maxlength="200" autocomplete="email" name="email"></label><label class="full">Message<textarea name="message" rows="6" required maxlength="1800"></textarea></label><p class="full">For removals include the page and caption. Omit addresses, IDs and private documents. <a href="/privacy">Privacy notice</a></p><button class="btn full">Send private request</button></form>`]
};
export const footer=`<footer>Flipside Renovations LLC · Austin, Texas<a href="tel:+17277553547">(727) 755-3547</a><a href="/austin-renovation-estimator">Cost estimator</a><a href="/austin-whole-home-remodel">Remodel planning</a><a href="/austin-inherited-home">Inherited homes</a><a href="/austin-trade-partners">Trade partners</a><a href="/about">About us</a><a href="/portfolio">Portfolio</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/accessibility">Accessibility</a><a href="/requests">Private requests</a><a href="#">Top ↑</a></footer>`;
export async function privateRequest(form:FormData) {
 const parsed=z.object({topic:z.enum(topics),email:z.string().trim().email().max(200),message:z.string().trim().min(1).max(1800)}).safeParse(Object.fromEntries(form));
 const response=(status:number,message:string)=>new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Private request</title><main style="max-width:34rem;margin:10vh auto;padding:20px;font:18px system-ui"><h1>${message}</h1><a href="/requests">Private requests</a> · <a href="/">Home</a></main></html>`,{status,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex"}});
 if(!parsed.success)return response(400,"Go back and check your email and message.");
 const {topic,email,message}=parsed.data;
 const to=process.env.FLIPSIDE_INQUIRY_ALERT;
 const text=[topic,email,message].join("\n\n");
 const html="<pre>"+text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")+"</pre>";
 if(to && (await sendEmail({to,subject:"Flipside private request / "+topic,text,html}).catch(()=>({sent:false}))).sent)return response(200,"Thank you. Your private request was sent.");
 return response(503,"We couldn’t send your message. Go back and try again.");
}
