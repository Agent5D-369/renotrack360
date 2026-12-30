(() => {
  const byId = id => document.getElementById(id);
  const form = byId("scopeForm"), sale = byId("saleForm"), list = byId("roomList");
  const {scope,mode,feet} = form.elements;
  const inquiry = document.querySelector("#plan form");
  const attached = byId("attached"), scenario = inquiry.elements.estimate;
  const money = n => n.toLocaleString("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0});
  const notes = {
    refresh:"Paint, flooring and surface finishes across several rooms. Keep fixtures and layouts in place.",
    remodel:"Kitchen or bath work alongside new finishes and selected system changes.",
    rebuild:"Interior demolition, major system replacements and layout changes within the existing footprint."
  };
  let range, version = 0;
  const output = sale.querySelector("output");
  function reset(){
    version++;
    range = null;
    output.textContent = "";
    byId("rangeLinks").hidden = true;
    byId("calcError").textContent = "";
    byId("range").textContent = "Ready to calculate";
    byId("rangeNote").textContent = "Show your range to compare both sale scenarios.";
    scenario.value = "";
    attached.textContent = "";
    byId("scopeHint").textContent = notes[scope.value];
  }
  function addRoom(){
    const row = document.createElement("div");
    row.innerHTML = '<label>Length (ft)<input type="number" min="1" max="150" step="0.01" required></label><label>Width (ft)<input type="number" min="1" max="150" step="0.01" required></label><button type="button" aria-label="Remove room">Remove</button>';
    row.querySelector("button").onclick = () => {
      if(list.children.length===1) return;
      row.remove();
      syncRooms();
      reset();
    };
    list.append(row);
    syncRooms();
    row.querySelector("input").focus();
  }
  function syncRooms(){
    const rooms = mode.value==="rooms";
    byId("feetLabel").hidden = feet.disabled = rooms;
    byId("addRoom").hidden = list.hidden = !rooms;
    byId("addRoom").disabled = list.children.length>=30;
    list.querySelectorAll("input").forEach(i=>i.disabled=!rooms);
    list.querySelectorAll("button").forEach(b=>b.disabled=list.children.length===1);
  }
  mode.onchange=()=>{syncRooms();if(!list.hidden&&!list.children.length)addRoom()};
  byId("addRoom").onclick=addRoom;
  form.oninput=reset;
  mode.onchange();
  byId("scopeHint").textContent=notes[scope.value];
  form.onsubmit=async e=>{
    e.preventDefault();
    reset();
    const token=version;
    const area=feet.disabled?{mode:"rooms",rooms:Array.from(list.children,row=>Array.from(row.querySelectorAll("input"),i=>i.valueAsNumber))}:{mode:"total",feet:feet.valueAsNumber};
    const submit=form.querySelector(".btn");
    submit.disabled=true;
    try{
      const response=await fetch("/",{method:"POST",body:new URLSearchParams({intent:"range",input:JSON.stringify({scope:scope.value,area})})});
      if(!response.ok)throw Error(response.status===400?"Check the dimensions. Total area must be 300 to 12,000 sq ft.":response.status===429?"Please pause for a minute before calculating again.":"");
      const data=await response.json();
      if(token!==version)return;
      range=data;
      const amount=money(data.low)+" to "+money(data.high)+(data.open?"+":"");
      byId("range").textContent=amount;
      const summary=scope.selectedOptions[0].text+" · "+data.feet.toLocaleString("en-US")+" sq ft";
      byId("rangeNote").textContent=summary+". Preliminary only. "+(data.high<50000?"This range is below our usual $50,000 project size.":"A walkthrough is needed to price the actual work.");
      byId("rangeLinks").hidden=false;
      byId("result").focus();
      scenario.value=summary+" · "+amount;
      attached.textContent="Included with your inquiry: "+scenario.value;
    }catch(err){
      if(token===version)byId("calcError").textContent=/^(Check|Please)/.test(err.message)?err.message:"Couldn’t calculate. Try again or request a review below.";
    }finally{submit.disabled=false}
  };
  sale.oninput=()=>output.textContent="";
  sale.onsubmit=e=>{
    e.preventDefault();
    if(!range){output.textContent="Calculate the renovation range above first.";return}
    const [now,later,extra]=Array.from(sale.querySelectorAll("input"),i=>i.valueAsNumber);
    const diff=later-now-extra;
    output.textContent="Difference versus selling now: "+money(diff-range.high)+" to "+money(diff-range.low)+". Break-even sale price after work: "+money(now+extra+range.low)+" to "+money(now+extra+range.high)+"."+(range.open?" Costs above the illustrated high end would reduce proceeds further.":"");
  };
})();
