// Anchored popover menus. CSS anchor positioning is not required: the
// menu is placed from the trigger's box and flipped to stay on screen.
export function anchorPopover(popover,trigger,{align="start",gap=6}={}){
  popover.addEventListener("beforetoggle",e=>{
    if(e.newState!=="open")return;
    place(popover,trigger,{align,gap});
  });
  popover.addEventListener("toggle",e=>{
    if(e.newState==="open"){
      place(popover,trigger,{align,gap});
      popover.querySelector("button:not(:disabled):not([hidden]),select,input")?.focus({preventScroll:true});
    }
  });
  popover.addEventListener("keydown",e=>{
    const items=[...popover.querySelectorAll("button:not(:disabled):not([hidden])")];
    const i=items.indexOf(document.activeElement);
    const go=n=>{e.preventDefault();items[(n+items.length)%items.length]?.focus();};
    if(e.key==="ArrowDown")go(i+1);
    if(e.key==="ArrowUp")go(i-1);
    if(e.key==="Home")go(0);
    if(e.key==="End")go(items.length-1);
    if(e.key==="Tab")popover.hidePopover();
  });
  popover.addEventListener("click",e=>{
    if(e.target.closest("button[role=menuitem],button[data-close]"))popover.hidePopover();
  });
}
export function place(popover,trigger,{align="start",gap=6,above=false}={}){
  const box=trigger.getBoundingClientRect();
  const width=Math.min(popover.offsetWidth||240,innerWidth-16), height=popover.offsetHeight||200;
  let left=align==="end"?box.right-width:box.left;
  left=Math.max(8,Math.min(left,innerWidth-width-8));
  let top=above?box.top-gap-height:box.bottom+gap;
  if(!above&&top+height>innerHeight-8)top=Math.max(8,box.top-gap-height);
  if(above&&top<8)top=box.bottom+gap;
  popover.style.setProperty("--menu-left",left+"px");
  popover.style.setProperty("--menu-top",top+"px");
  popover.style.setProperty("--menu-origin",(top<box.top?"bottom ":"top ")+(align==="end"?"right":"left"));
}
