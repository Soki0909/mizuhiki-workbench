// Small DOM builders shared by every panel. Keep semantics native.
import {icon} from "../icons.mjs";

export const $=id=>document.getElementById(id);
export const pressed=(node,active)=>node.setAttribute("aria-pressed",String(Boolean(active)));

export function el(tag,text="",className=""){
  const node=document.createElement(tag);
  if(text)node.textContent=text;
  if(className)node.className=className;
  return node;
}

/** @param {{name?:string,key?:string,active?:boolean,disabled?:boolean,primary?:boolean,icon?:string,className?:string,title?:string}} options */
export function button(text,action,options={}){
  const b=el("button","",[options.primary?"primary":"",options.className??""].join(" ").trim());
  b.type="button";
  if(options.icon)b.append(icon(options.icon));
  if(text)b.append(document.createTextNode(text));
  if(options.name)b.setAttribute("aria-label",options.name);
  if(options.title)b.title=options.title;
  if(options.key)b.dataset.key=options.key;
  if(options.active!==undefined)pressed(b,options.active);
  b.disabled=Boolean(options.disabled);
  b.addEventListener("click",action);
  return b;
}

export function field(label,control){
  const l=el("label","","field");
  l.append(el("span",label),control);
  return l;
}

export function input(type,value="",options={}){
  const n=el("input");
  n.type=type;
  n.value=value;
  Object.assign(n,options);
  return n;
}

export function select(items,value){
  const s=el("select");
  for(const [id,label] of items){const option=el("option",label);option.value=id;s.append(option);}
  if(value!=null&&items.some(([id])=>String(id)===String(value)))s.value=value;
  return s;
}

export function section(parent,title,{collapsible=false,open=true,key}={}){
  const block=el(collapsible?"details":"section","","section");
  if(collapsible){
    block.open=open;
    block.append(el("summary",title));
    if(key){
      block.dataset.key=key;
      block.addEventListener("toggle",()=>sectionMemory.set(key,block.open));
      if(sectionMemory.has(key))block.open=sectionMemory.get(key);
    }
  }else if(title)block.append(el("h3",title));
  parent.append(block);
  return block;
}
const sectionMemory=new Map();

export function row(parent,...children){
  const r=el("div","","row");
  r.append(...children.filter(Boolean));
  parent.append(r);
  return r;
}

export function swatch(color){
  const mark=el("span","","swatch");
  mark.style.backgroundColor=color;
  mark.setAttribute("aria-hidden","true");
  return mark;
}

/**
 * Number field with a scrubbable axis label (drag left/right), arrow-key
 * steps, and commit on Enter/blur. The label drag is an addition; typing
 * and keyboard steps remain the primary, drag-free path.
 */
export function numberField({label,axis,value,unit="",step=1,min=-10000,max=10000,digits=1,onCommit,name,disabled=false}){
  const wrap=el("div","","field");
  if(label)wrap.append(el("span",label));
  const box=el("div","","num");
  const id="n"+Math.random().toString(36).slice(2,8);
  const tag=el("label",axis??"");
  tag.htmlFor=id;
  const n=input("number",format(value),{step,min,max,id,disabled});
  n.inputMode="decimal";
  if(name)n.setAttribute("aria-label",name);
  else if(label)n.setAttribute("aria-label",label);
  let committed=Number(n.value);
  function format(v){return Number.isFinite(v)?String(Math.round(v*10**digits)/10**digits):"";}
  function commit(){
    const v=Number(n.value);
    if(n.value===""||!Number.isFinite(v)){n.value=format(committed);return;}
    const clamped=Math.min(max,Math.max(min,v));
    n.value=format(clamped);
    if(clamped!==committed){committed=clamped;onCommit(clamped);}
  }
  n.addEventListener("keydown",e=>{
    if(e.key==="Enter"){e.preventDefault();commit();}
    if(e.key==="Escape"){n.value=format(committed);n.blur();}
  });
  n.addEventListener("change",commit);
  if(axis&&!disabled){
    let start=null;
    tag.addEventListener("pointerdown",e=>{
      start={x:e.clientX,value:Number(n.value)||0};
      tag.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    tag.addEventListener("pointermove",e=>{
      if(!start)return;
      const dx=e.clientX-start.x;
      n.value=format(start.value+Math.round(dx/4)*step*(e.shiftKey?10:1));
    });
    const end=()=>{if(start){start=null;commit();}};
    tag.addEventListener("pointerup",end);
    tag.addEventListener("pointercancel",()=>{start=null;n.value=format(committed);});
  }
  box.append(...(axis?[tag]:[]),n,...(unit?[el("span",unit,"unit")]:[]));
  wrap.append(box);
  return wrap;
}

export function stateBadge(text,tone){
  const s=el("span","","state");
  s.dataset.tone=tone;
  s.append(icon({ok:"check",warn:"warn",danger:"warn",none:"dash"}[tone]),document.createTextNode(text));
  return s;
}
