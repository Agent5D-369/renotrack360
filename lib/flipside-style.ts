export const workCss=`
.slab-shots,.browse .slab-link:not([hidden]){display:grid;grid-template-columns:repeat(3,1fr);gap:2vw}
.slab-shots img{height:auto;cursor:zoom-in}
.slab-shots a{display:block}
.slab-shots figcaption{margin-bottom:0}
.slab-shots p{margin-top:6px}
.browse .slab-link:not([hidden]){grid-column:1/-1;grid-template-columns:minmax(180px,300px) 1fr;align-items:center;border-block:1px solid var(--line);padding:26px 0}
.browse .slab-link img{height:auto}
@media(max-width:720px){.slab-shots,.browse .slab-link:not([hidden]){display:block}.slab-shots figure,.browse .slab-link img{max-width:360px;margin:0 auto 32px}}

.reveal{position:relative;aspect-ratio:1.85;--cut:44%;background:#191919;overflow:hidden}
.reveal img,.reveal input{position:absolute;inset:0;width:100%;height:100%;margin:0}
.reveal img+img{clip-path:inset(0 calc(100% - var(--cut)) 0 0)}
.reveal input{opacity:0;cursor:ew-resize}
.reveal:focus-within{outline:4px solid #996c00;outline-offset:3px}
.reveal i{position:absolute;left:var(--cut);height:100%;border-left:3px solid yellow}
.reveal i:after{content:"↔";position:absolute;top:50%;transform:translate(-50%,-50%);background:yellow;padding:7px 13px;font:bold 25px Arial}
.reveal b{position:absolute;top:12px;left:12px;background:#111;color:white;padding:5px 12px;font-size:14px}
.reveal b+b{left:auto;right:12px}
.worklinks{display:flex;flex-wrap:wrap;gap:12px 28px;justify-content:space-between;padding:22px 0;font-weight:bold}
.edition{max-width:1600px;margin:auto}
.edition>p:first-of-type,.story p{font-size:clamp(18px,1.55vw,24px);margin:24px 0 40px}
.edition h3{margin-top:40px}
.edition form{max-width:740px;gap:20px}
.prints,.browse{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.5vw}
.browse{grid-template-columns:1.3fr 1fr;margin-bottom:50px}
.filter{display:block;max-width:320px;margin-bottom:24px}.browse a{text-decoration:none}
.browse a:hover h2{text-decoration:underline}
.browse small{margin:18px 0}
.browse img{height:clamp(250px,31vw,520px)}
.story{padding:52px 0 20px;border-top:1px solid #999}
.prints img[src$="bath.jpg"]{object-position:50% 58%}.prints img{aspect-ratio:1.35;cursor:zoom-in}
.prints a{display:block}
.prints figure:last-child:nth-child(odd){grid-column:1/-1}
.prints figure:last-child:nth-child(odd) img{aspect-ratio:2}
.edition video{display:block;background:black;width:100%;aspect-ratio:16/9;max-height:76vh;object-fit:contain}
dialog{background:#141414;color:white;width:96vw;border:none;padding:14px}
dialog::backdrop{background:#000d}
dialog img{height:65vh;object-fit:contain}
dialog div{display:flex;justify-content:space-between;margin-bottom:12px}
dialog button{background:yellow;border:none;padding:12px 18px;font:bold 18px Arial;cursor:pointer}
@media(max-width:720px){.browse,.prints{display:block}.reveal,.prints figure:last-child:nth-child(odd) img{aspect-ratio:1.22}.worklinks{justify-content:start}.browse p{margin-bottom:36px}footer{gap:18px}}
`;
