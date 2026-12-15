// Short, schematic helix in the title margin. No plot values are animated here.
(() => {
  const svg = document.getElementById("strands");
  const ns = svg.namespaceURI;
  const add = (tag, attributes) => {
    const el = document.createElementNS(ns, tag);
    for (const [key,value] of Object.entries(attributes)) el.setAttribute(key,value);
    svg.append(el);
    return el;
  };
  const bars = Array.from({length:42},(_,i) => add("line",{
    "stroke-width": 2, "stroke-linecap":"round", stroke:i%4 ? "#80bece" : "#d89d67"
  }));
  const paths = ["#00699d","#128376"].map(stroke=>add("path",{
    fill:"none",stroke,"stroke-width":3.6,"stroke-linecap":"round"
  }));
  const dots = paths.map(p=>bars.map((_,i)=>add("circle",{fill:p.getAttribute("stroke")})));
  const reduce=window.matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  function draw(angle){
    const y=(x,s)=>52+Math.sin(x/24+angle+s*Math.PI)*33;
    for(const [s,path] of paths.entries()){
      let d="";
      for(let x=5;x<=295;x+=1)d+=(x===5?"M":"L")+x+" "+y(x,s).toFixed(2);
      path.setAttribute("d",d);
      for(const [i,bar] of bars.entries()){
        const x=i*7+6;
        bar.setAttribute("x"+(s+1),x);
        bar.setAttribute("y"+(s+1),y(x,s));
        const dot=dots[s][i];
        dot.setAttribute("cx",x);dot.setAttribute("cy",y(x,s));
        dot.setAttribute("r",3.1+1.25*Math.cos(x/24+angle+s*Math.PI));
      }
    }
  }
  const buttons=[...document.querySelectorAll("[data-dose]")];
  function sync(){
    const field=document.getElementById("p-tmg");
    const block=document.getElementById("compare-input");
    block.hidden=!field || !document.getElementById("sweep");
    if (!block.hidden)for(const btn of buttons)btn.setAttribute("aria-pressed",btn.dataset.dose===field.value);
  }
  for(const button of buttons)button.addEventListener("click",()=>{
    const field=document.getElementById("p-tmg");
    if(!field)return;
    field.value=button.dataset.dose;
    field.dispatchEvent(new Event("input",{bubbles:true}));
    sync();
  });
  new MutationObserver(sync).observe(document.getElementById("readings"),{childList:true});
  sync();
  function animate(){
    cancelAnimationFrame(frame);
    if(reduce.matches||!svg.clientWidth){draw(0);return;}
    const t0=performance.now();
    const tick=t=>{
      const f=Math.min(1,Math.max(0,(t-t0)/2700));
      draw(Math.PI*2*(1-Math.cos(f*Math.PI))/2);
      if(f<1 && !reduce.matches)frame=requestAnimationFrame(tick);
    };
    tick(t0);
  }
  animate();
  new MutationObserver(animate).observe(document.getElementById("experiment-title"),{childList:true});
})();
