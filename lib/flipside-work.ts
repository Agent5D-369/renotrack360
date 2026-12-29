const base="/brand/work/";
const path=(id:number|string)=>typeof id==="number"?base+id+".webp":"/brand/austin-"+id+".jpg";
const gallery=(...shots:[number|string,string][])=>`<div class="prints">${shots.map(([id,c])=>`<figure><a class="enlarge" href="${path(id)}"><img loading="lazy" src="${path(id)}" alt="${c}"></a><figcaption>${c}</figcaption></figure>`).join("")}</div>`;
const film=(name:string,poster:string,c:string)=>`<figure><video controls playsinline preload="none" aria-label="${c}" poster="${base+poster}.webp" src="${base+name}.mp4"></video><figcaption>Silent film / ${c}</figcaption></figure>`;
const compare=`<div class="reveal"><img src="${path(7107)}" alt="Finished kitchen with dark wood cabinets and pale counters"><img src="${path(5817)}" alt="Original white cabinets and exposed sink base"><b>Before</b><b>After</b><i></i><input type="range" value="44" aria-label="Percentage of original kitchen visible" oninput="this.parentNode.style.setProperty('--cut',this.value+'%')"></div>`;
export const feature=`<section id="work"><div class="intro"><div><small>New Port Richey, Florida / 2017 to 2018</small><h2>Before &amp; after</h2></div><p>The sink stayed under the window. The wall behind the cook opened up to the living room. Drag to compare two similar angles.</p></div>${compare}<div class="worklinks"><a href="/portfolio/new-port-richey">Tour the full renovation →</a><a href="/portfolio">Explore the portfolio</a></div></section>`;
const rooms=[
 ["Kitchen","From the sink to the stove","With the base cabinets out, the wall below the window was accessible before the new counters went in.",gallery([5817,"Before / Original corner kitchen"],[5952,"During / Sink wall opened"],[7107,"After / Wood cabinets and tile backsplash"])],
 ["Living room","A view through the wall","The solid partition divided the kitchen from the living space. A new opening gives both rooms a shared counter while keeping the lower part of the wall.",gallery([5833,"Before / Solid partition"],[5967,"During / Exposed framing"],[6481,"During / Opening finished in drywall"],[7117,"After / Counter from the living room"],[7521,"After / Stone ledge and brackets"])],
 ["Bathroom","Working back to the plumbing","Removing the vanity exposed the supply and drain lines. The window above the tub stayed in place, framed by darker tile and a recessed shelf.",gallery([5821,"Before / Tub and window"],[5826,"Before / Original shower fittings"],[5827,"Before / Original vanity"],[5955,"During / Wall behind the sink"],[6325,"During / Recess beside the window"],[6817,"During / Tile around the tub"],[7549,"Detail / Mosaic niche"],[7120,"After / Finished tub surround"],[7123,"After / Vanity and mirror"])],
 ["Floors","What the finish covers","Watch the crew pour and spread leveling compound. The last two views show the finished entry floor from opposite angles.",film("floor","floor","Mixing, pouring and spreading floor leveler")+gallery([5832,"Before / Hallway and original floor"],[7111,"After / Tile at the pass-through"],[7115,"After / Entry door and floor"])],
 ["Exterior","Garage and screened patio","The garage ceiling went from exposed framing to a finished surface. Outside, follow the back wall around to the screened enclosure.",gallery([5820,"Before / Garage interior"],[5838,"Before / Garage door and joists"],[7069,"After / Finished garage"],[6887,"During / Screen masked for paint"],[7087,"After / Rear patio exterior"])+film("patio","7087","Rear wall before work and finished screened patio")]
];
const next=`<div class="worklinks"><a href="/portfolio">All projects</a><a href="/#plan">Discuss an Austin renovation →</a></div>`;
const links=`<div class="worklinks">${rooms.map(([name],i)=>`<a href="/portfolio/new-port-richey#room${i}">${name}</a>`).join("")}</div>`;
export const work:Record<string,[string,string,string]>={
 "/portfolio":["Renovation portfolio","Explore finished Austin interiors and a documented whole-home renovation in Florida.",
 `<label class="filter">Show projects<select onchange="document.querySelectorAll('.browse a').forEach((a,i)=>a.hidden=this.value!=='' &amp;&amp; this.value!==String(i))"><option value="">All projects</option><option value="0">Whole-home rehab</option><option value="1">Finished Austin interiors</option></select></label><div class="browse"><a href="/portfolio/new-port-richey"><img src="${path(7107)}" alt="Wood cabinets and tile backsplash"><small>New Port Richey, FL / 2017 to 2018</small><h2>Whole-home rehab →</h2><p>Before, during and after · 3 short films</p></a><a href="/portfolio/austin"><img src="${path("living")}" alt="Austin living room"><small>Austin, TX / Near the Domain</small><h2>Connected living spaces →</h2><p>Finished interiors</p></a></div><h2>Explore by room</h2>`+links],
 "/portfolio/austin":["Connected living spaces","Austin, Texas / Near the Domain. A stone fireplace anchors the living room. Look through the opening to see how the kitchen connects to the seating area.",gallery(["living","Living room / Stone fireplace and wood floor"],["kitchen","Kitchen / View from the living area"],["bedroom","Bedroom / Window and wood flooring"],["bath","Bathroom / Painted vanity and dark frame"])+next],
 "/portfolio/new-port-richey":["Opening up a Florida home","New Port Richey, Florida / December 2017 to February 2018. Follow the work from an enclosed kitchen to a shared counter, then through the bath, garage and patio.",
 compare+`<p>Drag to compare the kitchen. Camera angles differ slightly. Select a photograph below for the full frame.</p>`+links+film("rooms","7107","Original kitchen, new pass-through, backsplash, vanity and tub")+rooms.map(([name,title,text,photos],i)=>`<article class="story" id="room${i}"><small>0${i+1} / ${name}</small><h2>${title}</h2><p>${text}</p>${photos}</article>`).join("")+next]
};
export const viewer=`<dialog aria-label="Project photographs"><div><button aria-label="Previous photograph">←</button><button>Close</button><button aria-label="Next photograph">→</button></div><img alt=""><p aria-live="polite"></p></dialog>
<script>
(()=>{
 const box=document.querySelector('dialog'),items=Array.from(document.querySelectorAll('.enlarge'));
 if(!box.showModal||!items.length)return;
 let pos=0;
 function show(i){pos=(i+items.length)%items.length;const photo=box.querySelector('img');photo.src=items[pos].href;photo.alt=items[pos].firstElementChild.alt;box.querySelector('p').textContent=(pos+1)+' / '+items.length+' · '+photo.alt}
 items.forEach((a,i)=>a.onclick=e=>{e.preventDefault();show(i);box.showModal()});
 const buttons=box.querySelectorAll('button');
 buttons[0].onclick=()=>show(pos-1);buttons[1].onclick=()=>box.close();buttons[2].onclick=()=>show(pos+1);
 box.onkeydown=e=>{if(e.key==='ArrowRight')show(pos+1);if(e.key==='ArrowLeft')show(pos-1)};
})()
</script>`;
