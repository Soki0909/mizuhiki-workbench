// Names for icon-only controls: on hover, on keyboard focus, and on a long press.
// The name itself is already the accessible name, so this label is hidden from assistive technology.
const named=".icon-button,.tool,.seg.icons>button,[data-tip]";
const longPress=450;
/** @param {HTMLElement} control */
function wordsOf(control){
  // The browser's own tooltip would show a second label, so its words move here.
  if(control.title){control.dataset.tip=control.ariaDescription=control.title;control.removeAttribute("title");}
  return control.dataset.tip??control.getAttribute("aria-label")??control.textContent.trim();
}
export function setupTips(){
  const tip=document.createElement("div");
  tip.className="tip";tip.setAttribute("popover","manual");tip.setAttribute("aria-hidden","true");
  document.body.append(tip);
  if(typeof tip.showPopover!=="function")return;
  let owner=null, timer=0, closed=0, held=false, keys=false, pressed=0;
  const controlOf=e=>e.target.closest?.(named);
  function hide(){
    clearTimeout(timer);owner=null;
    if(tip.matches(":popover-open")){tip.hidePopover();closed=performance.now();}
  }
  function show(control,above){
    if(!control.isConnected||!control.getClientRects().length)return;
    tip.textContent=wordsOf(control);
    if(tip.matches(":popover-open"))tip.hidePopover();
    tip.showPopover();
    const box=control.getBoundingClientRect(), {offsetWidth:w,offsetHeight:h}=tip;
    const over=(above||box.bottom+h+8>innerHeight||box.top>innerHeight*.6)&&box.top-h-8>0;
    tip.style.left=Math.max(6,Math.min(innerWidth-w-6,box.left+box.width/2-w/2))+"px";
    tip.style.top=(over?box.top-h-6:box.bottom+6)+"px";
  }
  function later(control,wait,above=false){
    if(control===owner)return;
    hide();owner=control;
    timer=setTimeout(()=>show(control,above),wait);
  }
  document.addEventListener("pointerover",e=>{
    if(e.pointerType!=="mouse")return;
    if(tip.contains(e.target)){clearTimeout(timer);return;}
    const control=controlOf(e);
    // Moving along a row of icons shows the next name at once.
    if(control&&!e.buttons)later(control,performance.now()-closed<300||tip.matches(":popover-open")?0:380);
    else if(owner){clearTimeout(timer);timer=setTimeout(hide,120);}
  });
  document.documentElement.addEventListener("pointerleave",hide);
  document.addEventListener("focusin",e=>{const control=controlOf(e);// Focus handed back by a closing dialog after a tap is not a question about the button.
    if(keys&&control?.matches(":focus-visible"))later(control,380);else hide();});
  document.addEventListener("focusout",hide);
  document.addEventListener("pointerdown",e=>{
    hide();held=keys=false;pressed=e.timeStamp;
    const control=controlOf(e);
    if(!control||e.pointerType==="mouse")return;
    owner=control;
    timer=setTimeout(()=>{held=true;show(control,true);},longPress);
  },true);
  for(const type of ["pointerup","pointercancel"])document.addEventListener(type,e=>{
    if(e.pointerType==="mouse")return;
    clearTimeout(timer);
    // While drawing is slow the timer can run before a quick lift is heard: go by how long the finger was down.
    if(held&&e.timeStamp-pressed<longPress){held=false;hide();}
    if(held)timer=setTimeout(hide,900);else owner=null;
  },true);
  // A long press asks for the name; letting go must not also run the action.
  document.addEventListener("click",e=>{if(held&&controlOf(e)){e.preventDefault();e.stopImmediatePropagation();}held=false;},true);
  document.addEventListener("contextmenu",e=>{if(controlOf(e)&&(held||e.pointerType==="touch"))e.preventDefault();},true);
  document.addEventListener("keydown",e=>{keys=true;if(e.key==="Escape")hide();},true);
  document.addEventListener("scroll",hide,{capture:true,passive:true});
}
