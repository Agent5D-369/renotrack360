import type {PrismaClient} from "@prisma/client";
import {z} from "zod";
import {DEFAULT_ORG_ID} from "./constants";
import {createHash} from "node:crypto";

const roles=["Field superintendent","Backup field superintendent","Field superintendent (either role)"] as const;
export const trades=["Site supervision and field coordination","Demolition and site protection","Framing and carpentry","Electrical","Plumbing","HVAC","Drywall","Painting","Cabinetry and countertops","Tile and waterproofing","Flooring","Finish carpentry","Roofing","Cleanup and haul-off","Other residential trade"] as const;
const start=["Within 2 weeks","2 to 4 weeks","1 to 2 months","Later or project dependent"] as const;
const line=z.string().trim().min(2).max(120).regex(/^[^\r\n]+$/);
const application=z.object({
  company:line,contact:line,email:z.string().trim().email().max(200),
  phone:z.string().trim().regex(/^[+()0-9. -]{10,25}$/).refine(v=>v.replace(/\D/g,"").length>=10),
  trade:z.enum([...trades,...roles]),area:line,availability:z.enum(start),crew:z.coerce.number().int().min(1).max(500),
  example:z.string().trim().min(20).max(1200),website:z.literal(""),consent:z.literal("yes")
});
export const tradePage:[string,string,string]=[
  "Austin remodeling subcontractors and trade partners",
  "Work with Flipside Renovations on whole-home remodels in Austin. We’re building a local network of trade crews and experienced on-site leads.",
  `<div class="guide"><article><small>Austin, Texas / Residential renovation</small>
  <p><a href="/austin-field-superintendent">Lead Austin jobs or provide backup superintendent coverage →</a></p>
  <h2>Know the scope before you bid.</h2>
  <p>We define the rooms, materials, access and work that comes before and after your trade. Tell us what you include, what you exclude and what you need from the crew ahead of you.</p>
  <a class="btn" href="#apply">Introduce your crew →</a>
  <h3>Who we want to meet</h3><p>Local site supervisors, carpenters, demolition crews, electricians, plumbers, HVAC contractors, drywall and paint crews, tile setters, flooring installers and cabinet specialists.</p>
  <h3>How we work together</h3><p>Confirm your start, flag changes before extra work and photograph work that will be covered. Our local lead coordinates access and inspections. Remote walkthroughs help owners make decisions.</p>
  <h3>What happens after you apply?</h3><p>We review your experience and availability. If there’s a match, we discuss references, insurance, relevant licenses and a possible paid trial scope. Applying is free and does not guarantee work.</p></article>
  <aside><img src="/brand/austin-kitchen.jpg" alt="North Austin kitchen opening onto the adjoining living room"><small>North Austin / Completed work</small><h3>Where trades meet</h3><p>A finished counter depends on cabinet layout, field measurements and the readiness of the opening. What do you check before accepting a handoff?</p><a href="/portfolio/austin">See the finished rooms →</a></aside></div>
  ${applyForm(false)}`
];
export const fieldPage:[string,string,string]=[
 "Austin field superintendent and backup coverage",
 "Run the job site on whole-home renovations in Austin. We’re meeting experienced residential superintendents for lead and relief assignments.",
 `<div class="guide"><article><h2>Own the handoff between trades.</h2><p>As lead, walk the site each working day. Check that materials and crews are ready, coordinate inspections and stop affected work when conditions change. Send a short video walkthrough and a written list of decisions to the project manager.</p><h3>Prefer relief assignments?</h3><p>Our backup takes over on agreed dates. Review the open items before arrival, confirm site conditions in person and hand back a photo log with the next steps.</p></article><aside><img src="/brand/austin-kitchen.jpg" alt="Completed North Austin kitchen"><h3>What comes next</h3><p>We look for occupied-home experience, clear documentation and sound judgment. Shortlisted applicants may be invited to a call, reference checks and a paid site trial. Terms and dates are agreed before work. Applying does not guarantee an assignment.</p></aside></div>${applyForm(true)}`
];
function applyForm(field:boolean){
 return `<article class="sequence" id="apply"><h2>${field?"Tell us about your site experience":"Tell us about your crew"}</h2>
  <p>Keep tax forms, identification, client addresses and insurance documents out of this form.</p>
  <form method="post" action="/">
  <input type="hidden" name="intent" value="trade"><input hidden name="website" autocomplete="off" tabindex="-1">
  <label>Business or crew name (use your name if independent)<input name="company" autocomplete="organization" minlength="2" maxlength="120" required></label>
  <label>Contact name<input name="contact" autocomplete="name" minlength="2" maxlength="120" required></label>
  <label>Email<input type="email" name="email" autocomplete="email" maxlength="200" required></label>
  <label>Phone<input type="tel" name="phone" autocomplete="tel" minlength="10" maxlength="25" required></label>
  <label>${field?"Coverage preference":"Primary trade"}<select name="trade" required><option value="">Choose a role</option>${(field?roles:trades).map(x=>"<option>"+x+"</option>").join("")}</select></label>
  ${field?'<input type="hidden" name="crew" value="1">':'<label>Crew size including you<input type="number" name="crew" min="1" max="500" required></label>'}
  <label>Austin areas served<input name="area" minlength="2" maxlength="120" required></label>
  <label>Next availability<select name="availability" required><option value="">Choose timing</option>${start.map(x=>"<option>"+x+"</option>").join("")}</select></label>
  <label class="full">${field?"Describe a time you stopped work before a wall was closed. What did you check, document and communicate? Include your usual coverage days.":"Describe a recent remodel and how you documented your work"} (20 characters minimum)<textarea name="example" rows="4" minlength="20" maxlength="1200" required></textarea></label>
  <label class="check full" style="display:flex;align-items:center;gap:10px"><input type="checkbox" style="width:20px;height:20px;flex:none" name="consent" value="yes" required>Flipside may contact me about trade opportunities.</label>
  <p class="full">We store applications in RenoTrack360 for review. <a href="/privacy">Privacy notice</a></p>
  <button class="btn full">Submit application →</button></form></article>`;
}

export async function captureTrade(db:PrismaClient,input:unknown,notify:()=>Promise<void>){
  const parsed=application.safeParse(input);
  if(!parsed.success)return false;
  const v=parsed.data;
  const dedupeKey="trade:"+createHash("sha256").update(JSON.stringify([DEFAULT_ORG_ID,v.email.toLowerCase(),v.company.toLowerCase(),v.trade,v.availability,v.example])).digest("hex");
  const result=await db.profile.createMany({skipDuplicates:true,data:[{
    organizationId:DEFAULT_ORG_ID,dedupeKey,profileType:"VENDOR_SUBCONTRACTOR",profileKind:"PERSON",
    clientStatus:"NOT_CLIENT",profileName:v.contact,companyName:v.company,email:v.email.toLowerCase(),phone:v.phone,location:v.area,
    source:"Flipside trade application",vendorOnboardingStatus:"NOT_STARTED",trustLevel:0,w9Status:"NEEDED",
    complianceNotes:"Unverified applicant. Check references, insurance and applicable licenses before any assignment.",
    notes:[v.trade,"Crew size: "+v.crew,"Availability at application: "+v.availability,"Consented to trade contact","Recent work:",v.example].join("\n"),
    nextFollowUp:new Date(Date.now()+86400000)
  }]});
  if(result.count)await notify().catch(()=>console.error("Trade application saved, alert failed"));
  return true;
}
