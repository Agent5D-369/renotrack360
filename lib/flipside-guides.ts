import {estimator} from "./flipside-estimator";
export const guides: Record<string,[string,string,string]> = {
  "/austin-renovation-estimator": estimator,
  "/austin-whole-home-remodel": [
    "Planning a whole-home remodel in Austin",
    "Flipside takes on Austin renovations generally starting at $50,000. The first budget decision is which parts of the house need to change together.",
    `<div class="guide"><article>
    <h2>What changes the cost?</h2><p><a href="/austin-renovation-estimator">Estimate my renovation budget →</a></p>
    <p>Two kitchens can look nearly identical when finished. Keep the sink under the window and you may be able to use the existing drain. Move it to an island in a slab home and the work can extend through the floor.</p>
    <p>Compare proposals room by room. Ask whether each includes demolition, access to plumbing, repairs to surrounding finishes and material allowances. A lower total can leave you paying separately to put the room back together.</p>
    <h2>What should happen first?</h2>
    <ol><li><strong>Set the scope.</strong> List what must work differently on move-in day and what can wait. Tell us if you need to stay in the home.</li>
    <li><strong>Walk the property.</strong> Look at the walls, floors and utilities affected by those changes. Identify unknowns before comparing budgets.</li>
    <li><strong>Plan the handoffs.</strong> Confirm layouts before rough-in and check concealed work before it gets covered. Review the price and timing of changes before approving them.</li></ol>
    <p>Allow time for design, permits, deliveries and construction separately. The <a href="/#brief">Austin permit brief</a> measures just the permit portion.</p>
    <a class="btn" href="#plan">Discuss my remodel →</a></article>
    <aside><img src="/brand/work/slab-wide.webp" alt="Open trench in the slab of an Austin home before concrete was replaced"><small>Austin / November 2019</small>
    <h3>Before the floor went back in</h3><p>An engineer inspected the trenches and steel before the pour. See the photographs and the city permit record.</p><a href="/portfolio/austin-slab">View the slab project →</a></aside></div>`
  ],
  "/austin-inherited-home": [
    "Renovating an inherited home in Austin",
    "Managing an Austin house from out of state? Start with a documented walkthrough, a local access contact and one person authorized to approve the work.",
    `<div class="guide"><article>
    <h2>Repair, renovate or sell as-is?</h2><p><a href="/austin-renovation-estimator">Compare selling now with renovating first →</a></p>
    <p>Start with what happens to the house next. If the family is undecided, ask for a room-by-room record of the current condition before choosing finishes.</p>
    <dl><dt>Preparing to sell</dt><dd>Ask your agent which issues buyers are likely to raise. Compare the cost and time of targeted repairs with a larger remodel and the option of listing now.</dd>
    <dt>Keeping the home</dt><dd>Describe who will live there and when. Consider layout, access and aging systems together so a later plumbing change doesn’t undo a new floor.</dd>
    <dt>Picking up unfinished work</dt><dd>Gather existing plans, inspection history and photos taken before walls closed. Flag anything the previous crew left unresolved.</dd></dl>
    <h2>How do I follow the work from another state?</h2>
    <p>Flipside sends weekly progress photos. When a change affects cost or timing, the designated decision-maker reviews it before the work proceeds. Tell us who needs updates and who can let the team in. Keep keys, codes and estate documents out of the form.</p>
    <a class="btn" href="#plan">Discuss the property →</a></article>
    <aside><img src="/brand/austin-living.jpg" alt="North Austin living room with a fireplace and an opening to the kitchen"><small>North Austin / Near the Domain</small>
    <h3>Share the same view</h3><p>Wide shots show how rooms connect. Detail photos help a family review individual finishes from a distance.</p><a href="/portfolio/austin">Walk through the finished rooms →</a></aside></div>`
  ]
};

export const guideCss = `
.guide{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:6vw;align-items:start}
.guide h2{font-size:clamp(28px,3vw,48px)}
.guide h2:not(:first-child){margin-top:40px}
.guide li,.guide dd{margin:0 0 16px}
.guide dt{font-weight:bold}
.guide aside{background:var(--subtle);padding-bottom:28px}
.guide aside>:not(img){margin:20px 24px 0;display:block}
.guide aside a,#owners a{font-weight:bold}
#plan fieldset{border:0;margin:0;padding:0;min-width:0;grid-column:1/-1}
#plan fieldset:not([hidden]){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}
#plan legend{padding:0;margin-bottom:18px;font-weight:bold}
#plan [hidden]{display:none}
#plan .back{background:none;color:inherit;border:none;cursor:pointer;text-decoration:underline;font:inherit;text-align:left;padding:10px 0}
@media(max-width:860px){.guide{grid-template-columns:1fr;gap:40px}}
@media(max-width:560px){#plan fieldset:not([hidden]){grid-template-columns:1fr}}
`;
