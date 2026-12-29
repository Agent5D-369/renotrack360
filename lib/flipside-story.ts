const record = "https://data.austintexas.gov/resource/3syk-w9eu.json?$query=" + encodeURIComponent(
  "select permit_type_desc,status_current,completed_date where permit_number like '2019-203435 %' order by completed_date"
);

const stages = [
  ["Dec 14, 2017", 5833, "A solid wall separates the kitchen from the living room."],
  ["Dec 22, 2017", 5967, "With the wall open, you can see the framing below the future counter."],
  ["Jan 27, 2018", 6481, "Drywall defines the opening between the two rooms."],
  ["Feb 17, 2018", 7117, "The finished counter connects the kitchen to the living room."]
] as const;

export const story: [string,string,string] = [
  "Meet Rick Broider",
  "Rick owns Flipside Renovations and leads the work in Austin, from the first walkthrough to the final punch list.",
  `<div class="bio">
  <figure><img fetchpriority="high" src="/brand/rick-portrait.webp" alt="Portrait of Rick Broider in a black Flipside Renovations shirt"><figcaption>Rick Broider / AI-assisted portrait</figcaption></figure>
  <div><small>Veteran-owned / Austin, Texas</small><h2>From Florida to Austin</h2>
  <p>Rick started Flipside in Florida in January 2017. By that December, he was documenting a New Port Richey house with a kitchen cut off from the living room. You can follow that wall from the first walkthrough to the finished counter below.</p><p>Rick formerly held a Florida Certified Residential Contractor credential. Today he plans Austin renovations, coordinates the trades and handles selected field work himself.</p>
  <p>For a family managing a house from another state, the most important photo may be the one taken just before a wall closes. That’s when you can still see the framing, ask about a change and decide what happens next.</p>
  <p>Rick’s team sends weekly progress photos and brings changes to you for approval before the work goes ahead.</p>
  <a href="/#plan">Tell Rick about your home →</a></div></div>
  <article class="evidence" id="austin-record"><div><small>Austin, Texas / 2019 to 2020</small>
  <h2>What went under the concrete?</h2>
  <p>On one Austin remodel, moving plumbing meant cutting into the slab. Before the concrete went back in, an engineer inspected the trenches and reinforcing steel. The November 22, 2019 inspection confirmed that the steel placement and construction methods met the approved drawings.</p>
  <p>Flipside is listed on the building permit. The city also recorded separate electrical, plumbing and mechanical permits for the same home.</p><a href="/portfolio/austin-slab">See the work before the pour →</a></div>
  <div class="ledger"><small>One Austin remodel</small><h3>4 permits marked Final</h3>
  <dl><dt>Electrical</dt><dd>June 2, 2020</dd><dt>Building</dt><dd>June 9, 2020</dd><dt>Mechanical</dt><dd>June 9, 2020</dd><dt>Plumbing</dt><dd>June 9, 2020</dd></dl>
  <a href="${record}">Check City of Austin records ↗</a></div></article>
  <article id="field-notes"><small>New Port Richey, Florida / 2017 to 2018</small><h2>One wall, four stages</h2>
  <p>On December 14, Flipside proposed cutting an opening between the kitchen and living room for a granite counter up to five feet long. The proposal included an estimated three extra days for the change.</p><p><strong>Eight days later,</strong> the framing was visible in the December 22 photo. The four original photo dates below span 65 days, from the solid wall to the finished counter. The project start and handover dates can differ from the photo dates.</p>
  <div class="stages">${stages.map(([date,id,caption])=>`<figure><a class="enlarge" href="/brand/work/${id}.webp"><img loading="lazy" src="/brand/work/${id}.webp" alt="${caption}"></a><figcaption>${date}</figcaption><p>${caption}</p></figure>`).join("")}</div>
  <div class="worklinks"><a href="/portfolio/new-port-richey">See 25 photos and 3 short films →</a><a href="/portfolio/austin">Explore Austin interiors →</a></div></article>
  <article class="story" id="client-feedback" aria-labelledby="feedback-title">
  <small>Client correspondence / Shared anonymously</small>
  <h2 id="feedback-title">In our clients’ words</h2>
  <div class="owner-stories client-voices">
    <figure><blockquote>“The work on the side patio roof was amazing!”</blockquote>
    <figcaption>Patio roof · September 2017<br>Client email</figcaption></figure>
    <figure><blockquote>“We are very happy with the work so far, and thank you so much for being such a pleasure to work with as well.”</blockquote>
    <figcaption>Kitchen remodel · February 2020<br>Mid-project email</figcaption></figure>
    <figure><blockquote>“Thanks for helping me out with the repairs. I appreciate it.”</blockquote>
    <figcaption>Home repairs · August 2019<br>Reply to a repair invoice</figcaption></figure>
    <figure><blockquote>“If you’re recommending it, I’m approving it.”</blockquote>
    <figcaption>Electrical work · September 2022<br>Client approval for the second phase</figcaption></figure>
  </div>
  </article>
  <article class="story" id="owner-records"><small>From the project files</small><h2>How owners kept track</h2>
  <div class="owner-stories"><div><h3>Two units, two work plans</h3>
  <p>In 2020, one property client had work underway in two units. When the first reached flooring, Rick sent a progress update that also covered the plan for the second. A later change order identified the new countertops for the second unit.</p>
  <p>For a remote owner, the important questions are simple. Which home is this for? What changed? What needs my approval?</p></div>
  <div><h3>Four payment milestones</h3><p>The 2017 Florida agreement tied payments to signing, the stages before and after painting, and the final walkthrough. The last 10% of the original contract was due at that walkthrough.</p>
  <p>That schedule belonged to this particular renovation. Your written agreement sets the payment dates for your home.</p></div></div></article>
  <article class="story"><h2>Planning from out of town?</h2><p>Start with the property ZIP, who can let us in and the decision you need to make first. If you’re settling an estate, tell us who needs to see the walkthrough.</p><a class="btn" href="/#plan">Plan my Austin renovation</a></article>`
];

export const intro = `<section class="dark founder"><div><small>Veteran-owned / Established in Florida in 2017</small><h2>Meet Rick Broider</h2></div><div><p>Rick owns Flipside and leads Austin projects. See how his team documented a kitchen wall opening and what an engineer checked before concrete covered the plumbing on an Austin remodel.</p><a href="/about">Read the Flipside story →</a></div></section>`;

export const storyCss = `
.owner-stories.client-voices{margin-top:36px;grid-template-columns:repeat(2,minmax(0,1fr));row-gap:18px}@media(max-width:700px){.owner-stories.client-voices{grid-template-columns:1fr}}
.client-voices figure{display:flex;flex-direction:column;border-left:5px solid var(--yellow);padding-left:clamp(14px,2vw,32px);margin:0 0 26px}
.client-voices blockquote{margin:0 0 24px;font:clamp(23px,2.1vw,34px)/1.25 Georgia,serif;letter-spacing:-.02em}
.client-voices figcaption{margin:auto 0 0;line-height:1.8;letter-spacing:.06em}
.owner-stories{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:0 5vw}.owner-stories h3{font-size:clamp(23px,2vw,32px)}
.bio,.evidence,.founder,.stages{display:grid;grid-template-columns:1fr 1fr;gap:5vw;align-items:center}
.bio img{aspect-ratio:4/5;object-position:center top}.bio figure{width:min(100%,560px);margin:auto}
.bio a,.evidence a,.founder a{font-weight:bold}
.founder a,.ledger small{color:var(--yellow)}
.founder p,.ledger h3,.stages p{margin-top:0}
.evidence{margin:clamp(48px,7vw,100px) 0;border-block:1px solid var(--line);padding:clamp(40px,5vw,80px) 0}
.ledger{background:var(--ink);color:var(--paper);padding:clamp(22px,3vw,54px)}
.ledger dl{display:grid;grid-template-columns:auto 1fr;margin:24px 0}
.ledger dt,.ledger dd{margin:0;padding:12px 0;border-top:1px solid #ffffff55}
.ledger dd{text-align:right;font-variant-numeric:tabular-nums}
.stages{margin-top:32px;grid-template-columns:repeat(4,1fr);gap:18px;align-items:start}
.stages img{aspect-ratio:4/3;cursor:zoom-in}
.stages figcaption{margin:15px 0 6px}
.stages a{display:block}
@media(max-width:1000px){.stages{grid-template-columns:1fr 1fr}}
@media(max-width:860px){.bio,.evidence,.founder{grid-template-columns:1fr}.bio figure{max-width:440px}}
@media(max-width:520px){.stages{grid-template-columns:1fr}.ledger{font-size:15px}}
`;
