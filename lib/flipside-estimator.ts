export const estimator:[string,string,string]=[
  "Austin renovation cost estimator",
  "Get a preliminary budget for a multi-room or whole-home renovation in Austin. Compare renovating with selling as-is. No email required.",
  `<div id="estimate">
  <form id="scopeForm" method="post">
    <label class="full">What will change?
    <select name="scope"><option value="refresh">Surface updates</option><option selected value="remodel">Multi-room remodel</option><option value="rebuild">Full interior gut</option></select></label>
    <p class="full" id="scopeHint">Kitchen or bath work alongside new finishes and selected system changes.</p>
    <label class="full">How would you like to measure?
    <select name="mode"><option value="total">I know the affected square footage</option><option value="rooms">Add room dimensions</option></select></label>
    <label class="full" id="feetLabel">Area being renovated (sq ft)
    <input type="number" name="feet" min="300" max="12000" required placeholder="Example: 1800"></label>
    <div class="full" id="roomList" hidden></div>
    <button type="button" class="full plain" id="addRoom" hidden>+ Add another room</button>
    <p class="full">Count each area once. Use 300 to 12,000 sq ft of existing interior space. For a single kitchen, bath or addition, <a href="#plan">request a scope review</a>.</p>
    <button class="btn full">Show my budget range →</button>
    <p class="full" id="calcError" role="alert"></p>
  </form>
  <aside id="result" tabindex="-1" aria-live="polite">
    <small>Austin, Texas / Planning range</small>
    <h2 id="range">Start with the rooms you’ll change.</h2>
    <p id="rangeNote">Use the floor area getting work, even if it’s only part of the house.</p>
    <div id="rangeLinks" hidden><a class="btn" href="#plan" id="carry">Discuss this estimate →</a><p><a href="#sell">Compare selling as-is ↓</a></p></div>
  </aside></div>
  <noscript>Enable JavaScript for the calculator or use the project form below.</noscript>
  <details class="basis"><summary>How should I use this range?</summary>
  <p>RenoTrack360 totals room measurements. The estimate uses broad <a href="https://www.housedoctors.com/austin-tx/blog/austin-remodeling-construction-costs/how-much-do-remodeling-and-home-additions-cost-i/">2026 Austin planning benchmarks</a> for the scope you choose. It’s a starting point, not a Flipside bid or a cap. A walkthrough can reveal changes to structure, utilities and access. Confirm design, permits, finish allowances and contingency separately.</p>
  <p>Flipside generally takes on projects starting at $50,000. <a href="/austin-whole-home-remodel">Compare scopes before comparing bids →</a></p></details>
  <article id="sell"><small>For sellers and estate representatives</small><h2>Renovate or sell as-is?</h2>
  <p>Calculate a range above, then use two expected sale prices from a local agent. These sale figures stay in your browser.</p>
  <form id="saleForm" autocomplete="off">
  <label>As-is sale price ($)<input type="number" min="1" max="100000000" required></label>
  <label>Sale after work ($)<input type="number" min="1" max="100000000" required></label>
  <label class="full">Additional costs of renovating before selling ($)<input type="number" min="0" max="100000000" required placeholder="Holding, financing and extra selling costs"></label>
  <button class="btn full" type="submit">Compare both paths →</button>
  <output class="full" aria-live="polite"></output>
  </form><p>Illustration before taxes. A positive difference favors renovating under your assumptions. Sale prices and project costs can change. <a href="/austin-inherited-home">Planning for an inherited home?</a></p></article>
  <script defer src="/brand/budget.js"></script>`
];
export const estimateCss=`
#estimate{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:5vw;align-items:start}
#estimate [hidden]{display:none}
#estimate form,#sell form{grid-template-columns:repeat(2,minmax(0,1fr));width:100%}
#estimate p{margin:0}
#estimate .btn,#sell button{border:1px solid var(--ink)}
#result{background:var(--ink);color:white;padding:clamp(24px,4vw,64px)}
#result small,#result h2{color:var(--yellow)}
#result h2,#sell h2{font-size:clamp(30px,3.5vw,56px)}
#result p{margin-top:22px}
#rangeLinks{margin-top:28px}
#roomList>div{display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:end;margin-bottom:10px}
.plain,#roomList button{font:inherit;text-decoration:underline;background:none;border:none;cursor:pointer;padding:10px 0;text-align:left}
.basis,#sell{margin-top:42px}
#sell{background:var(--subtle);padding:clamp(20px,4vw,60px)}
#sell output{font-weight:bold;font-size:20px}
@media(max-width:820px){#estimate{grid-template-columns:1fr}#sell form{grid-template-columns:1fr}}
`;
