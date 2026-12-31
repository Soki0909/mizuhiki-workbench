// The colour screen: choose a knot, pick a cord, run a finger over the colours.
import {createHistory} from "../history.mjs";
import {loadDraft,saveDraft,storageKey} from "../storage.mjs";
import {createModelWorker} from "../worker-client.mjs";
import {makeWorkspace,readWorkspace,recolor as recolorWorkspace,serialize,maxImportBytes} from "../domain.mjs";
import {knotTypes,families} from "../knots.mjs";
import {exportFilename} from "../export-name.mjs";
import {setupPwa} from "../pwa.mjs";
import {applyIcons,icon} from "../icons.mjs";
import {howTo} from "../how-to.mjs";
import {setupTips} from "../ui/tips.mjs";
import {showGround} from "./ground.mjs";
import {createAtmosphere} from "./atmosphere.mjs";
import {createStage} from "./stage.mjs";
import {loadShape,loadTight,loose,shapeFromStrands} from "./shapes.mjs";
import {drawKnot} from "./picture.mjs";
import {swatches,seasons,arrange,readingOf,isMetal} from "./swatches.mjs";
import {nameOf as looksLike,dress,baseOf,isPlain} from "./thread.mjs";
import {createMine} from "./mine.mjs";
import {tints,toHex,sealOf} from "./color.mjs";
import {createGizmo} from "../ui/gizmo.mjs";
import {solarTerm,seasonOf} from "./season.mjs";
import {readStudio,updateStudio,workStorage,workKeys,legacyWork,newId,studioKey,maxNotes} from "./store.mjs";
import {initialDoc,offered,wearing,knotInfo,isWork,colorsOf,titleOf,sizeOf,bundlesOf,bundleRange,paint,moveCord,grade,applyPairing,changeCount,changeKnot,materials,maxCount} from "./doc.mjs";

const $=id=>document.getElementById(id);
const el=(tag,className="",text="")=>{const n=document.createElement(tag);if(className)n.className=className;if(text)n.textContent=text;return n;};
const root=document.documentElement;
const quiet=matchMedia("(prefers-reduced-motion:reduce)"), still=()=>quiet.matches;
const runWorker=createModelWorker();

let history, notes=[], mine=[], ground="mist", tight=false, selected=new Set([0]), entry=.5, shown=null, saveFailed=false, lastStandard=null;
const works=new Map();
const doc=()=>history.current;
/** What the maker calls a cord: the name it was registered under, or that of its colour and kind. */
const nameOf=cord=>mine.find(m=>m.cord===cord)?.name||looksLike(cord);
const centreOf=node=>{const b=node.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2];};

/* ---------- 知らせ ---------- */
let toastTimer=0, toastDone=null;
function say(text,{action,run,done,time=action?8000:2600}={}){
  endToast();
  // Inside an open dialog the message must sit in that dialog to be reachable and announced.
  (document.querySelector("dialog[open]")??document.body).append($("toast"));
  $("toast-action").hidden=!action;
  $("toast-action").textContent=action??"";
  $("toast-action").onclick=()=>{toastDone=null;run();endToast();};
  toastDone=done??null;
  $("toast").showPopover();
  $("status").textContent=text;
  toastTimer=setTimeout(endToast,time);
}
function endToast(){
  clearTimeout(toastTimer);
  const finish=toastDone;toastDone=null;finish?.();
  if($("toast").matches(":popover-open"))$("toast").hidePopover();
}
const fail=error=>say(error.message??String(error),{time:7000});

/* ---------- 保存 ---------- */
function save(change=()=>({})){
  try{
    const next=updateStudio(localStorage,known=>({doc:doc(),ground,tight,...change(known)}));
    notes=next.notes;mine=next.mine;saveFailed=false;
    return true;
  }catch{
    if(!saveFailed)say("この端末に保存できません。空き容量かブラウザーの設定を確認してください。",{time:7000});
    saveFailed=true;
    return false;
  }
}
/** A work made in the editor: its workspace, cord ids and drawable shape. */
function readWork(id){
  if(works.has(id))return works.get(id);
  const store=workStorage(localStorage,id), draft=loadDraft(store);
  if(!draft)throw new Error("この作品は端末に見つかりません。");
  const {workspace,compiled}=draft.draft, {strands}=compiled.model;
  if(!strands.length)throw new Error("この作品にはまだ水引がありません。編集で形を作ってください。");
  const work={store,raw:store.getItem(storageKey),workspace,variants:draft.variants,sources:compiled.sources,
    ids:strands.map(s=>s.id),colors:strands.map(s=>s.color.toLowerCase()),shape:shapeFromStrands(strands,"work/"+id,workspace.design.scene.parts.some(p=>p.provenance?.template))};
  works.set(id,work);
  return work;
}
function saveWork(id,colors){
  const work=readWork(id);
  let next=work.workspace;
  colors.forEach((c,i)=>{if(c!==work.colors[i])next=recolorWorkspace(next,[work.ids[i]],c,work.sources);});
  if(next===work.workspace)return;
  work.raw=saveDraft(work.store,next,work.variants,{expected:work.raw});
  work.workspace=next;work.colors=[...colors];
}
const shapeFor=async d=>isWork(d)?readWork(d.work).shape:tight&&await loadTight(d.knot,d.count)||loadShape(d.knot,d.count);

const reach=[...document.querySelectorAll(".reach button")];

/** The bundle the chosen cords belong to, or null when they reach into both. */
function chosenBundle(d){
  const size=sizeOf(d), touched=new Set([...selected].map(i=>Math.floor(i/size)));
  return touched.size===1?[...touched][0]:null;
}
/** 束の選び方は、1本 → その束 → 全部 → 1本 と一巡する。一束の結びでは束と全部が同じ。 */
function widen(d){
  const size=sizeOf(d), n=colorsOf(d).length, bundle=chosenBundle(d);
  if(selected.size===n)return [0];
  const start=(bundle??0)*size, whole=bundle===null||selected.size===size;
  return whole?Array.from({length:n},(_,i)=>i):Array.from({length:size},(_,i)=>start+i);
}
/* ---------- 変更の一本道 ---------- */
/**
 * `origin`: where along the cord the dye enters; `at`: the point on the page the background is dyed from;
 * `merge`: refine the last step of the history instead of adding one.
 */
function commit(next,{origin=entry,at=null,merge=false}={}){
  if(JSON.stringify(next)===JSON.stringify(doc())){present({origin,at});return;}
  try{if(isWork(next))saveWork(next.work,next.colors);}catch(error){present();fail(error);return;}
  if(merge)history.replace(next);else history.commit(next);
  if(!isWork(next))lastStandard=next;
  save();
  present({origin,at});
}
let showing=0;
async function present({origin=.5,at=null}={}){
  const d=doc(), colors=colorsOf(d), order=++showing;
  for(const i of selected)if(i>=colors.length)selected.delete(i);
  if(!selected.size)selected.add(0);
  renderControls();
  atmosphere.dye(colors,ground,at??centreOf($("stage")));
  try{
    const shape=await shapeFor(d);
    // A later change wins over a shape that arrives late.
    if(order!==showing)return;
    if(shown===shape.key)stage.recolor(colors,{origin});
    else stage.show(shape,colors,{size:sizeOf(d),bundles:bundlesOf(d)});
    shown=shape.key;
    root.dataset.ready="true";
  }catch(error){if(order===showing)fail(error);}
}
function travel(direction){
  if(direction==="undo"?!history.canUndo:!history.canRedo)return;
  history[direction]();
  try{if(isWork(doc()))saveWork(doc().work,doc().colors);}
  catch(error){history[direction==="undo"?"redo":"undo"]();fail(error);return;}
  if(!isWork(doc()))lastStandard=doc();
  save();present();
}

/* ---------- 道具の表示 ---------- */
const cordName=(d,i)=>{const size=sizeOf(d);return (bundlesOf(d)>1?["ひと束めの","ふた束めの"][Math.floor(i/size)]:"")+(i%size+1)+"本目";};
const numerals="〇一二三四五六七";
/** The name of the colour, written large and upright beside the work. A small screen shows it only while trying. */
function showHue(color,trying){
  const hue=$("hue"), reading=color&&isPlain(color)?readingOf(color):"";
  hue.classList.toggle("trying",trying);
  if(hue.dataset.color===(color??""))return;
  hue.dataset.color=color??"";
  if(!reading){hue.replaceChildren();return;}
  const ruby=el("ruby","",nameOf(color));
  ruby.append(el("rt","",reading));
  hue.replaceChildren(ruby);
}
/** Names what a colour will go to and its colour. Returns the colour when all chosen cords share one. */
function readout(trying=null){
  const d=doc(), colors=colorsOf(d), chosen=[...selected], shades=new Set(chosen.map(i=>colors[i]));
  const bundle=chosenBundle(d), size=sizeOf(d);
  const whose=chosen.length===1?cordName(d,chosen[0]):chosen.length===colors.length?(bundlesOf(d)>1?"両方の束":"全部"):chosen.length===size&&bundle!==null?["ひと束め","ふた束め"][bundle]:chosen.length+"本";
  const color=trying??(shades.size===1?[...shades][0]:null);
  $("readout").replaceChildren(el("span","whose",whose),"　"+(color?nameOf(color):shades.size+"色"));
  showHue(color,trying!==null);
  return shades.size===1?[...shades][0]:null;
}
/** The name of the knot, and the others of its family beside it. The rest are one press away, in the list. */
function renderKnots(d){
  const current=isWork(d)?null:d.knot, {family}=knotInfo(current??lastStandard?.knot??initialDoc().knot), nav=$("knot-names");
  const shownNow=family+"/"+offered(current).length;
  if(nav.dataset.family!==shownNow){
    nav.dataset.family=shownNow;
    nav.querySelectorAll("[data-knot]").forEach(b=>b.remove());
    $("all-knots").before(...offered(current).filter(k=>k.family===family).map(({key,label})=>{
      const b=el("button","",label);
      b.dataset.knot=key;
      b.onclick=()=>key===doc().knot?openKnots():chooseKnot(key);
      return b;
    }));
  }
  for(const b of nav.querySelectorAll("[data-knot]"))b.setAttribute("aria-pressed",String(b.dataset.knot===current));
  const link=$("how-to"), how=current&&howTo(current);
  link.hidden=!how;
  if(how)link.href=how.url;
}
function renderControls(){
  const d=doc(), colors=colorsOf(d), size=sizeOf(d), work=isWork(d);
  renderKnots(d);
  $("count").hidden=work;
  $("work-title").hidden=!work;$("work-title").textContent=work?d.title:"";
  $("count-value").textContent=work?"":numerals[d.count]+"本"+(bundlesOf(d)>1?"ずつ":"");
  $("count-down").disabled=work||d.count<=1;$("count-up").disabled=work||d.count>=maxCount;
  // Keep the same buttons while the number of cords is unchanged, so focus and movement carry on.
  const skein=$("skein"), layout=size+"/"+bundlesOf(d);
  if(skein.dataset.layout!==layout){
    skein.dataset.layout=layout;
    skein.classList.toggle("many",colors.length>14);
    skein.replaceChildren();
    colors.forEach((_,i)=>{
      if(i&&i%size===0)skein.append(el("span","gap"));
      const b=el("button","cord");
      b.dataset.cord=i;
      b.classList.toggle("first",i%size===0);b.classList.toggle("last",i%size===size-1);
      skein.append(b);
    });
  }
  for(const b of skein.querySelectorAll(".cord")){
    const i=Number(b.dataset.cord);
    dress(b,colors[i]);
    b.setAttribute("aria-pressed",String(selected.has(i)));
    b.setAttribute("aria-label",cordName(d,i)+"、"+nameOf(colors[i]));
  }
  // With two bundles, a line under one says that the pairings below go to it.
  const bundle=chosenBundle(d);
  skein.classList.toggle("paired",bundlesOf(d)>1);
  for(const b of skein.querySelectorAll(".cord"))b.classList.toggle("aimed",bundlesOf(d)>1&&(bundle===null||Math.floor(Number(b.dataset.cord)/size)===bundle));
  const wider=selected.size===colors.length?"1本に戻す":bundlesOf(d)>1&&bundle!==null&&selected.size<size?"この束を選ぶ":bundlesOf(d)>1?"両方の束を選ぶ":"全部を選ぶ";
  $("select-all").querySelector(".icon-label").textContent=wider;
  $("pairings").setAttribute("aria-label","四季の取り合わせ"+(bundlesOf(d)>1?"（"+(bundle===null?"両方の束":["ひと束め","ふた束め"][bundle])+"）":""));
  const color=readout();
  let focusable=null;
  for(const b of $("tones").children){
    const on=b.dataset.color===color;
    b.setAttribute("aria-checked",String(on));
    b.tabIndex=-1;
    if(on)focusable=b;
  }
  (focusable??$("tones").firstElementChild).tabIndex=0;
  $("free-color").value=baseOf(color??colors[[...selected][0]]);
  if(!$("mine").hidden)holdings.render(color);
  markPairings();
  $("view-tight").disabled=work||loose.has(d.knot);
  $("select-all").setAttribute("aria-pressed",String(selected.size===colors.length));
  const one=selected.size===1?[...selected][0]:null, [start,end]=one===null?[0,0]:bundleRange(d,one);
  $("move-left").disabled=one===null||one===start;$("move-right").disabled=one===null||one===end-1;
  for(const b of reach)b.disabled=$(b.dataset.for).disabled;
  $("grade").disabled=size<3;
  $("undo").disabled=!history.canUndo;$("redo").disabled=!history.canRedo;
  $("note-count").textContent=notes.length||"";
  $("menu-editor").querySelector("span:nth-child(2)").textContent=work?"形の編集に戻る":"形を編集";
  $("open-editor").dataset.tip=work?"形の編集に戻る":"形を編集（ベータ）";
  $("stage").setAttribute("aria-label",titleOf(d)+"、"+colors.length+"本。"+materials(d).slice(0,6).map(m=>nameOf(m.color)+m.cords+"本").join("、"));
  root.style.setProperty("--seal",sealOf(colors));
  // The background choices in the menu show what the present colours would give.
  const light=tints(colors,"mist").map(toHex), deep=tints(colors,"night").map(toHex);
  ["a","b","c"].forEach((k,i)=>{root.style.setProperty("--tint-"+k,light[i]);root.style.setProperty("--deep-"+k,deep[i]);});
}
function select(indices,{trace=true,origin=.5}={}){
  selected=new Set(indices);entry=origin;
  renderControls();
  if(trace)stage.trace([...selected],origin);
}

/* ---------- 束：選ぶ・並べ替える ---------- */
/** Show colours without keeping them. */
function preview(view,cords=null){
  const colors=colorsOf(view);
  stage.recolor(colors,{origin:entry,quick:true});
  for(const b of $("skein").querySelectorAll(".cord")){
    const i=Number(b.dataset.cord);
    dress(b,colors[i]);
    if(cords)b.setAttribute("aria-pressed",String(cords.includes(i)));
  }
}
function setupSkein(){
  const skein=$("skein");
  let drag=null, dragged=false;
  skein.addEventListener("click",e=>{
    const b=e.target.closest(".cord");
    // The click that ends a drag must not select again.
    if(!b||dragged){dragged=false;return;}
    const i=Number(b.dataset.cord);
    if(e.shiftKey||e.ctrlKey||e.metaKey){const next=new Set(selected);if(!next.delete(i)||!next.size)next.add(i);select(next);}
    else select([i]);
  });
  skein.addEventListener("pointerdown",e=>{
    const b=e.target.closest(".cord");
    drag=null;dragged=false;
    if(!b||e.button>0||skein.classList.contains("many"))return;
    const from=Number(b.dataset.cord);
    drag={from,at:from,x:e.clientX,id:e.pointerId,start:doc(),view:doc()};
  });
  skein.addEventListener("pointermove",e=>{
    if(!drag||e.pointerId!==drag.id)return;
    if(!dragged){
      if(Math.abs(e.clientX-drag.x)<12)return;
      dragged=true;skein.setPointerCapture(e.pointerId);
      select([drag.from],{trace:false});
    }
    const [start,end]=bundleRange(drag.start,drag.from), cells=skein.querySelectorAll(".cord");
    const left=cells[start].getBoundingClientRect().left, right=cells[end-1].getBoundingClientRect().right;
    const to=start+Math.max(0,Math.min(end-start-1,Math.floor((e.clientX-left)/((right-left)/(end-start)))));
    if(to===drag.at)return;
    drag.at=to;drag.view=moveCord(drag.start,drag.from,to);
    preview(drag.view,[to]);
  });
  const finish=e=>{
    if(!drag||e.pointerId!==drag.id)return;
    const {view,at,from,start}=drag;
    drag=null;
    if(!dragged)return;
    if(e.type==="pointerup"&&view!==start){selected=new Set([at]);commit(view);}
    else{selected=new Set([from]);present();}
    setTimeout(()=>{dragged=false;},0);
  };
  skein.addEventListener("pointerup",finish);skein.addEventListener("pointercancel",finish);
  skein.addEventListener("keydown",e=>{
    const b=e.target.closest(".cord"), step={ArrowLeft:-1,ArrowRight:1}[e.key];
    if(!b||!step)return;
    e.preventDefault();
    const n=colorsOf(doc()).length;
    if(e.altKey)moveSelected(step);
    else select([(Number(b.dataset.cord)+step+n)%n]);
    skein.querySelector(`[data-cord="${[...selected][0]}"]`).focus();
  });
}
function moveSelected(step){
  if(selected.size!==1)return;
  const [from]=selected, next=moveCord(doc(),from,from+step);
  if(next===doc())return;
  selected=new Set([from+step]);
  commit(next);
}

/* ---------- 色見本：なぞって試し、離して決める ---------- */
function setupTones(){
  const tones=$("tones");
  tones.append(...swatches.map(({name,hex})=>{
    const b=el("button","tone"+(isMetal(hex)?" metal":""));
    b.dataset.color=hex;b.style.setProperty("--c",hex);b.title=name;
    b.setAttribute("role","radio");b.setAttribute("aria-label",name);
    return b;
  }));
  const cells=[...tones.children];
  let under=null, held=null, session=null;
  const cellAt=e=>{const b=document.elementFromPoint(e.clientX,e.clientY)?.closest?.(".tone");return b&&tones.contains(b)?b:null;};
  function lift(cell){
    under?.classList.remove("under");under=cell;cell?.classList.add("under");
  }
  function hover(cell){
    if(cell===under)return;
    lift(cell);
    // A faint tick for each colour a finger crosses, where the device has one.
    if(held!==null&&cell&&!still()&&matchMedia("(pointer:coarse)").matches)navigator.vibrate?.(5);
    preview(cell?paint(doc(),selected,cell.dataset.color):doc());
    readout(cell?.dataset.color);
  }
  const apply=(cell,how)=>commit(paint(doc(),selected,cell.dataset.color),{at:centreOf(cell),...how});
  tones.addEventListener("pointerdown",e=>{
    if(e.button>0||held!==null)return;
    held=e.pointerId;session=null;
    // Touch captures the first cell implicitly; the whole field should receive the stroke.
    tones.setPointerCapture(e.pointerId);
    hover(cellAt(e));
  });
  tones.addEventListener("pointermove",e=>{
    if(held===null){if(e.pointerType==="mouse")hover(cellAt(e));}
    else if(e.pointerId===held)hover(cellAt(e));
  });
  tones.addEventListener("pointerup",e=>{
    if(e.pointerId!==held)return;
    held=null;
    const cell=cellAt(e);
    lift(null);
    // Letting go outside the field gives up the trial.
    if(cell)apply(cell);else{preview(doc());readout();}
  });
  tones.addEventListener("pointercancel",()=>{held=null;hover(null);});
  tones.addEventListener("pointerleave",()=>{if(held===null)hover(null);});
  // Enter, Space and assistive technology arrive as a click without a pointer.
  tones.addEventListener("click",e=>{const cell=e.target.closest(".tone");if(cell&&e.detail===0&&!e.pointerType){session=null;apply(cell);cell.focus();}});
  tones.addEventListener("keydown",e=>{
    const i=cells.indexOf(e.target), step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-12,ArrowDown:12,Home:-(i%12),End:11-i%12}[e.key];
    if(i<0||step===undefined)return;
    e.preventDefault();
    const cell=cells[i+step];
    if(!cell||!step)return;
    // One run of arrow keys is one step in the history.
    const target=[...selected].join();
    apply(cell,{merge:session===target});session=target;
    cell.focus();
  });
  tones.addEventListener("focusout",e=>{if(!tones.contains(e.relatedTarget))session=null;});
  let choosing=false;
  $("free-color").addEventListener("input",e=>{commit(paint(doc(),selected,e.target.value.toLowerCase()),{merge:choosing});choosing=true;});
  $("free-color").addEventListener("change",()=>{choosing=false;});
}
const wear=(pairing,at)=>commit(applyPairing(doc(),pairing,chosenBundle(doc())),{origin:.5,at});
/** In the opened list, the one the chosen bundle wears now. */
function markPairings(){
  if(!$("pairing-sheet").open)return;
  const d=doc(), name=wearing(d,isWork(d)?null:chosenBundle(d)), bundle=chosenBundle(d);
  for(const b of $("pairing-list").querySelectorAll("[data-pairing]"))b.setAttribute("aria-pressed",String(b.dataset.pairing===name));
  $("pairing-aim").textContent=bundlesOf(d)>1?(bundle===null?"両方の束":["ひと束め","ふた束め"][bundle])+"の色":"";
}
/** Every pairing at once. The sheet leaves the work in sight and stays open, so one after another can be tried. */
function openPairings(){
  $("pairing-list").replaceChildren(...seasons.map(season=>{
    const section=el("section"), title=el("h3","",season.name), grid=el("div","pairing-grid");
    title.id="season-"+season.name;section.setAttribute("aria-labelledby",title.id);
    grid.append(...season.pairings.map(pairing=>{
      const b=el("button","pairing wide"), strip=el("span","strip"), name=el("span","pairing-name",pairing.name);
      for(const c of arrange(pairing,sizeOf(doc())>7?7:Math.max(5,sizeOf(doc())))){const i=el("i");dress(i,c);strip.append(i);}
      if(pairing.reading!==pairing.name)name.append(el("small","",pairing.reading));
      b.append(strip,name);b.dataset.pairing=pairing.name;
      b.onclick=()=>wear(pairing,centreOf($("stage")));
      return b;
    }));
    section.append(title,grid);
    return section;
  }));
  $("pairing-sheet").showModal();
  markPairings();
  const now=$("pairing-list").querySelector("[aria-pressed=true]");
  // Focus goes to the one in use; opening alone should not scroll a list that starts with it out of sight.
  if(now){now.focus({preventScroll:true});now.scrollIntoView({block:"nearest"});}else $("pairing-sheet").scrollTop=0;
}
function renderPairings(){
  const now=seasonOf(new Date());
  $("pairings").replaceChildren(...seasons.map(season=>{
    const group=el("div","season"), label=el("span","season-name",season.name);
    group.setAttribute("role","group");group.setAttribute("aria-label",season.name);
    group.classList.toggle("now",season.name===now);
    group.append(label,...season.pairings.map(pairing=>{
      const b=el("button","pairing"), strip=el("span","strip");
      for(const c of arrange(pairing,5)){const i=el("i");i.style.setProperty("--c",c);strip.append(i);}
      b.append(strip,el("span","",pairing.name));b.title=pairing.reading;
      b.onclick=()=>wear(pairing,centreOf(b));
      return b;
    }));
    return group;
  }));
  // Where the strip scrolls sideways, it opens at the present season.
  const strip=$("pairings"), current=strip.querySelector(".now");
  strip.scrollLeft=current.offsetLeft-strip.offsetLeft-16;
  $("term").textContent=solarTerm(new Date());
}

/* ---------- 結びと本数 ---------- */
function showKnotName(smooth=true){
  const b=$("knot-names").querySelector("[aria-pressed=true]");
  b?.scrollIntoView({behavior:smooth&&!still()?"smooth":"auto",inline:"start",block:"nearest"});
}
/** 結び帖: every knot, drawn in the colours and the number of cords chosen now. */
async function openKnots(){
  const dialog=$("knot-list"), base=isWork(doc())?lastStandard??initialDoc():doc(), current=isWork(doc())?null:base.knot;
  if(dialog.open)return;
  endToast();
  $("knot-families").replaceChildren(...families.map(({key,label})=>{
    const section=el("section"), grid=el("ul","knot-grid"), title=el("h3","",label);
    title.id="family-"+key;section.setAttribute("aria-labelledby",title.id);
    grid.append(...offered(current).filter(k=>k.family===key).map(knot=>{
      const li=el("li"), b=el("button","knot-card"), picture=el("canvas");
      picture.width=picture.height=300;picture.setAttribute("aria-hidden","true");
      b.dataset.choose=knot.key;b.setAttribute("aria-pressed",String(knot.key===current));
      b.append(picture,el("span","knot-label",knot.label));
      if(knot.aka)b.append(el("span","knot-aka",knot.aka));
      b.onclick=()=>{dialog.close();if(knot.key!==current)chooseKnot(knot.key);};
      li.append(b);
      return li;
    }));
    section.append(title,grid);
    return section;
  }));
  root.classList.add("showing-knots");
  dialog.showModal();dialog.scrollTop=0;
  const now=dialog.querySelector("[aria-pressed=true]")??dialog.querySelector("[data-choose]");
  now.focus({preventScroll:true});now.scrollIntoView({block:"nearest"});
  try{
    for(const b of dialog.querySelectorAll("[data-choose]")){
      const next=changeKnot(base,b.dataset.choose);
      // One at a time, so a press or a scroll never waits for the whole list.
      await new Promise(done=>setTimeout(done));
      if(!b.isConnected||!dialog.open)return;
      drawKnot(b.querySelector("canvas"),await shapeFor(next),colorsOf(next),{night:ground==="night"});
    }
  }catch(error){fail(error);}
}
function chooseKnot(key){
  commit(changeKnot(isWork(doc())?lastStandard??initialDoc():doc(),key));
  requestAnimationFrame(()=>showKnotName());
}
function setCount(step){
  const d=doc(), next=changeCount(d,d.count+step);
  if(next===d)return;
  const all=selected.size===colorsOf(d).length;
  selected=new Set(all?colorsOf(next).map((_,i)=>i):[...selected].map(i=>Math.floor(i/d.count)*next.count+Math.min(next.count-1,i%d.count)));
  commit(next);
}

/* ---------- ブックマーク ---------- */
const sameDoc=(a,b)=>JSON.stringify([a.work,a.knot,a.count,colorsOf(a)])===JSON.stringify([b.work,b.knot,b.count,colorsOf(b)]);
const addNote=note=>save(known=>({notes:[{at:Date.now(),...note},...known.notes]}));
/** Room for one more. Nothing is ever dropped to make space. */
function hasRoom(){
  if(notes.length<maxNotes)return true;
  say("ブックマークは"+maxNotes+"件までです。使わないものを外してください。",{time:6000});
  return false;
}
function keep(){
  let d=doc();
  if(!isWork(d)&&notes.some(n=>sameDoc(n.doc,d))){say("この配色はもうブックマークしてあります。");return;}
  if(!hasRoom())return;
  const id=newId();
  try{
    if(isWork(d)){
      // Keep a copy, so that further changes to the open work leave the kept one alone.
      const title=[...d.title].slice(0,76).join("")+"の写し";
      saveDraft(workStorage(localStorage,id),{...readWork(d.work).workspace,title},[]);
      d={work:id,title,colors:[...d.colors]};
    }
  }catch(error){fail(error);return;}
  if(!addNote({id,doc:d}))return;
  renderControls();
  // The mark and count on the bookmark button are the confirmation; the words are for screen readers.
  $("open-notes").classList.remove("got");void $("open-notes").offsetWidth;$("open-notes").classList.add("got");
  $("heard").textContent="";requestAnimationFrame(()=>{$("heard").textContent="ブックマークしました。"+notes.length+"件";});
}
const listed=()=>notes.filter(n=>!(isWork(n.doc)&&n.doc.work===doc().work));
const noteItems=()=>Promise.all(listed().map(async note=>{
  try{
    const d=isWork(note.doc)?{...note.doc,title:readWork(note.doc.work).workspace.title,colors:readWork(note.doc.work).colors}:note.doc;
    return {note,d,shape:await shapeFor(d)};
  }catch{return {note,d:note.doc,shape:null};}
}));
async function renderNotes(){
  const grid=$("note-grid"), items=await noteItems();
  function card(d,key,caption,open){
    const li=el("li","note-card"), b=el("button","note-open"), text=el("span","note-text");
    li.dataset.key=key;
    text.append(el("b","",titleOf(d)),el("span","",caption));
    b.append(el("span","note-picture"),text);b.onclick=open;
    b.setAttribute("aria-label",titleOf(d)+"、"+caption+"。"+materials(d).slice(0,4).map(m=>nameOf(m.color)+m.cords+"本").join("、"));
    li.append(b);
    return li;
  }
  const current=card(doc(),"now","いまの色",()=>closeNotes());
  current.classList.add("now");
  grid.replaceChildren(current,...items.map(({note,d,shape})=>{
    const li=card(d,note.id,shape?(colorsOf(d).length>7?"":numerals[colorsOf(d).length]+"本"):"開けません",()=>shape&&closeNotes({note,d,shape}));
    const remove=el("button","icon-button note-remove");
    remove.append(icon("close"));remove.setAttribute("aria-label",titleOf(d)+"をブックマークから外す");
    remove.onclick=()=>removeNote(note);
    li.append(remove);
    return li;
  }));
  if(!items.length)grid.append(el("li","notes-empty","「ブックマーク」を押した配色がここに並び、見比べられます。"));
  const place=key=>()=>grid.querySelector(`[data-key="${key}"] .note-picture`)??grid;
  return {anchor:place("now"),items:items.filter(i=>i.shape).map(({note,d,shape})=>({key:note.id,shape,colors:colorsOf(d),anchor:place(note.id)}))};
}
async function openNotes(){
  const {anchor,items}=await renderNotes(), dialog=$("notes");
  if(dialog.open)return;
  endToast();
  root.classList.add("showing-notes");
  dialog.showModal();dialog.scrollTop=0;
  stage.openNotes(anchor,items);
  syncTurn();
  dialog.querySelector(".note-open").focus({preventScroll:true});
}
function closeNotes(chosen=null){
  root.classList.remove("showing-notes");
  if($("notes").open)$("notes").close();
  if(chosen&&!sameDoc(chosen.d,doc())){
    const {note,d,shape}=chosen;
    selected=new Set([0]);entry=.5;shown=shape.key;
    stage.closeNotes(note.id,{size:sizeOf(d),bundles:bundlesOf(d)});
    commit(d);
    requestAnimationFrame(()=>showKnotName(false));
  }else stage.closeNotes();
  syncTurn();
}
async function removeNote(note){
  const at=notes.findIndex(n=>n.id===note.id);
  if(!save(known=>({notes:known.notes.filter(n=>n.id!==note.id)})))return;
  const refresh=async()=>{
    renderControls();
    if(!$("notes").open)return;
    const {anchor,items}=await renderNotes();
    stage.moveNow(anchor);stage.setNotes(items);
    $("notes").querySelector(".note-open").focus({preventScroll:true});
  };
  await refresh();
  say("ブックマークを外しました。",{action:"取り消す",
    run:()=>{save(known=>({notes:known.notes.toSpliced(at,0,note)}));refresh();},
    // An edited work's own data goes only once the chance to take it back has passed.
    // The draft of earlier versions is never deleted from here.
    done:()=>{
      const id=note.doc.work;
      if(!id||id===legacyWork||doc().work===id||readStudio(localStorage).notes.some(n=>n.doc.work===id))return;
      const {key,backup}=workKeys(id);
      localStorage.removeItem(key);localStorage.removeItem(backup);works.delete(id);
    }});
}

/* ---------- 編集・ファイル・画像 ---------- */
async function toWorkspace(d){
  if(isWork(d))return readWork(d.work).workspace;
  const response=await fetch(new URL("../../knots/traces/"+d.knot+".json",import.meta.url));
  if(!response.ok)throw new Error("結びの形を読み込めません。接続を確認してください。");
  const scene=await runWorker("standard",null,{trace:await response.json(),count:d.count,colors:colorsOf(d).map(baseOf)});
  const title=titleOf(d), workspace=makeWorkspace({format:"mizuhiki-design",version:1,scene},title);
  // The type and count let the editor generate the knot again with another number of cords.
  const [part]=workspace.design.scene.parts;
  part.provenance={...part.provenance,template:d.knot,count:d.count};
  workspace.names[workspace.design.scene.instances[0].id]=title;
  return workspace;
}
/** Store a workspace as a work of its own and list it in the bookmarks. */
function addWork(workspace,colors){
  const id=newId();
  saveDraft(workStorage(localStorage,id),workspace,[]);
  const made={work:id,title:workspace.title,colors};
  if(!addNote({id,doc:made})){const {key}=workKeys(id);localStorage.removeItem(key);return null;}
  return made;
}
const goToEditor=id=>{location.href="./edit/?work="+encodeURIComponent(id);};
function askEditor(){
  if(isWork(doc())){goToEditor(doc().work);return;}
  $("menu").close();$("editor-plain").hidden=colorsOf(doc()).every(isPlain);$("editor-intro").showModal();
}
async function enterEditor(){
  const b=$("enter-editor"), label=b.textContent;
  if(!hasRoom())return;
  b.disabled=true;b.textContent="用意しています…";
  try{
    const d=doc(), made=addWork(await toWorkspace(d),colorsOf(d).map(baseOf));
    if(made)goToEditor(made.work);
  }catch(error){$("editor-intro").close();fail(error);}
  finally{b.disabled=false;b.textContent=label;}
}
function download(blob,name){
  const a=el("a"), url=URL.createObjectURL(blob);
  a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
}
async function saveImage(){
  $("menu").close();
  try{
    const blob=await stage.picture(1600,(g,size)=>{
      const source=atmosphere.canvas;
      atmosphere.redraw();
      const side=Math.min(source.width,source.height);
      g.imageSmoothingQuality="high";
      g.drawImage(source,(source.width-side)/2,(source.height-side)/2,side,side,0,0,size,size);
    });
    const name=exportFilename(titleOf(doc()),".png"), file=new File([blob],name,{type:"image/png"});
    if(matchMedia("(pointer:coarse)").matches&&navigator.canShare?.({files:[file]})){
      try{await navigator.share({files:[file]});return;}catch(error){if(error.name==="AbortError")return;}
    }
    download(blob,name);say("画像を保存しました。");
  }catch(error){fail(error);}
}
async function exportFile(){
  $("menu").close();
  try{
    const d=doc();
    download(new Blob([serialize(await toWorkspace(d))],{type:"application/json"}),exportFilename(titleOf(d),".json"));
    say("作品ファイルを書き出しました。"+(colorsOf(d).every(isPlain)?"":"水引の種類は含まれず、一色になります。"),{time:5000});
  }catch(error){fail(error);}
}
async function importFile(){
  const [file]=$("file").files;
  if(!file)return;
  $("menu").close();
  try{
    if(!hasRoom())return;
    if(file.size>maxImportBytes)throw new Error("読み込めるファイルは12 MBまでです。");
    const workspace=readWorkspace(await file.text());
    say("作品ファイルを確かめています…",{time:25_000});
    // In the worker, so that a file too heavy to check is given up instead of freezing the screen.
    const compiled=await runWorker("inspect",workspace);
    if(!compiled.model.strands.length)throw new Error("この作品にはまだ水引がありません。");
    const made=addWork(workspace,compiled.model.strands.map(s=>s.color.toLowerCase()));
    if(!made)return;
    selected=new Set([0]);commit(made);say("「"+made.title+"」を開きました。");
  }catch(error){fail(error);}
  finally{$("file").value="";}
}
function showMaterials(){
  $("menu").close();
  $("material-list").replaceChildren(...materials(doc()).map(({color,cords})=>{
    const li=el("li"), i=el("i","thread"), name=el("span","",nameOf(color));dress(i,color);
    if(mine.some(m=>m.cord===color))name.append(el("small","","手持ち"));
    li.append(i,name,el("b","",cords+"本"));
    return li;
  }));
  $("materials").showModal();
}
async function copyMaterials(){
  const text=titleOf(doc())+"\n"+materials(doc()).map(m=>nameOf(m.color)+"（"+baseOf(m.color)+"） "+m.cords+"本").join("\n");
  try{await navigator.clipboard.writeText(text);$("materials").close();say("コピーしました。");}
  catch{say("コピーできませんでした。");}
}
function showAbout(){
  $("menu").close();
  const d=doc(), type=isWork(d)?null:knotTypes.find(t=>t.key===d.knot);
  $("about-title").textContent=titleOf(d);
  $("about").querySelector(".note").hidden=!type;
  $("about-aka").hidden=!type?.aka;$("about-aka").textContent=type?.aka?"別の呼び名："+type.aka:"";
  $("about-scope").textContent=type?type.note??"交差の上下は、資料の図や写真に合わせています。":"編集で作った作品です。構造の検査と制作の情報は、形の編集画面で確かめられます。";
  const how=type&&howTo(type.key);
  $("about-how").hidden=!how;
  if(how){$("about-how-link").href=how.url;$("about-how-words").textContent="結び方を見る："+how.by;$("about-how-near").hidden=!how.near;}
  if(type){$("about-source").textContent=type.by;$("about-source").href=type.source;}
  $("about").showModal();
}

/* ---------- 締めた姿 ---------- */
function setTight(next){
  tight=next;
  $("view-tight").setAttribute("aria-pressed",String(tight));
  $("heard").textContent=tight?"締めた姿を表示しています。":"ゆるめた形を表示しています。";
  save();present();
}

/* ---------- 起動 ---------- */
function setGround(next,at=null){
  ground=next;showGround(next);
  stage.setNight(next==="night");
  if(at)atmosphere.dye(colorsOf(doc()),next,at);
}
function syncTurn(){
  for(const b of [$("view-turn"),$("notes-turn"),reach[0]])b.setAttribute("aria-pressed",String(stage.turning));
}
/** With large text or a short window the tools may not fit under the work: let the page scroll. */
function fitPage(){
  const studio=$("studio");
  studio.classList.remove("tall");
  studio.classList.toggle("tall",studio.scrollHeight>studio.clientHeight+1);
  stage.wake();
}

applyIcons();setupTips();
const atmosphere=createAtmosphere($("atmosphere"),{still});
let gizmo=null;
const stage=createStage({canvas:$("knots"),element:$("stage"),still,
  onTap:hit=>{if(hit)select([hit.cord],{origin:hit.at});},
  onMove:()=>atmosphere.stir(),onFrame:box=>atmosphere.leave(box),onView:()=>gizmo?.update(),
  onFailure:error=>{$("fallback").hidden=false;$("fallback").textContent=error.message;}});

gizmo=createGizmo($("gizmo"),{angles:()=>[stage.camera.yaw,stage.camera.pitch],
  turn:(dx,dy)=>{stage.orbit(dx,dy);syncTurn();},
  snap:([yaw,pitch],name)=>{stage.look(yaw,pitch);syncTurn();$("heard").textContent=name+"から見ています。";}});

const holdings=createMine({list:()=>mine,say,fail,night:()=>ground==="night",
  store(change){const done=save(known=>({mine:change(known.mine)}));if(done)renderControls();return done;},
  preview:cord=>{preview(cord?paint(doc(),selected,cord):doc());readout(cord);},
  apply:(cord,from)=>{const at=[...$("mine").children].indexOf(from);commit(paint(doc(),selected,cord),{at:centreOf(from)});$("mine").children[at]?.focus({preventScroll:true});}});
function showMine(on){
  // The two fields share one place, so nothing else moves.
  $("mine").hidden=!on;$("tones").classList.toggle("away",on);$("tones").inert=on;
  $("show-mine").setAttribute("aria-pressed",String(on));
  renderControls();
}
let saved;
try{saved=readStudio(localStorage);}catch{saved={doc:null,notes:[],mine:[],ground:"mist",tight:false};}
notes=saved.notes;mine=saved.mine;tight=saved.tight;
$("view-tight").setAttribute("aria-pressed",String(tight));
let first=saved.doc??initialDoc(), notice="";
try{
  // A draft from before this screen existed is listed once, without being changed.
  if(!saved.adopted&&localStorage.getItem(storageKey)){
    const {workspace,colors}=readWork(legacyWork);
    notes=updateStudio(localStorage,known=>({adopted:true,
      notes:[...known.notes,{id:"earlier-draft",at:Date.now(),doc:{work:legacyWork,title:workspace.title,colors}}]})).notes;
    notice="これまでの下書きは「ブックマーク」に入っています。";
  }
}catch{/* An empty or unreadable old draft stays where it is; the editor can still open it. */}
const asked=new URLSearchParams(location.search).get("work");
const openWork=id=>{const {workspace,colors}=readWork(id);return {work:id,title:workspace.title,colors:[...colors]};};
if(asked){
  try{first=openWork(asked);}catch(error){notice=error.message;}
  window.history.replaceState(null,"","./");
}else if(isWork(first)){
  try{first=openWork(first.work);}catch{first=initialDoc();notice="前に開いていた作品を読み込めませんでした。";}
}
history=createHistory(first,60);
if(!isWork(first))lastStandard=first;
setGround(saved.ground);
renderPairings();setupTones();setupSkein();
save();present();
showKnotName(false);
if(notice)say(notice,{time:6000});

$("count-down").onclick=()=>setCount(-1);$("count-up").onclick=()=>setCount(1);
for(const id of ["view-turn","notes-turn"])$(id).onclick=()=>{stage.turn(!stage.turning);syncTurn();};
for(const id of ["view-flip","notes-flip"])$(id).onclick=()=>{stage.flip();syncTurn();};
$("view-zoom").onclick=()=>stage.zoom();
$("view-tight").onclick=()=>setTight(!tight);
$("show-mine").onclick=()=>showMine($("mine").hidden);
$("all-pairings").onclick=openPairings;
$("view-front").onclick=()=>{stage.front();syncTurn();};
// Touch screens keep these in the menu, for anyone who cannot drag or pinch.
for(const b of reach)b.onclick=()=>$(b.dataset.for).click();
$("select-all").onclick=()=>select(widen(doc()));
$("move-left").onclick=()=>moveSelected(-1);$("move-right").onclick=()=>moveSelected(1);
$("grade").onclick=()=>commit(grade(doc(),selected.size===1?[...selected][0]:null),{origin:0});
$("undo").onclick=()=>travel("undo");$("redo").onclick=()=>travel("redo");
$("keep").onclick=keep;
$("open-notes").onclick=openNotes;$("close-notes").onclick=()=>closeNotes();
$("notes").addEventListener("cancel",e=>{e.preventDefault();closeNotes();});
$("notes").addEventListener("scroll",()=>stage.wake(),{passive:true});
$("studio").addEventListener("scroll",()=>stage.wake(),{passive:true});
$("open-menu").onclick=()=>{document.querySelector(`[name=ground][value=${ground}]`).checked=true;$("menu").showModal();};
for(const input of document.querySelectorAll("[name=ground]"))input.onchange=()=>{setGround(input.value,centreOf(input.nextElementSibling));save();};
$("open-editor").onclick=$("menu-editor").onclick=askEditor;
$("enter-editor").onclick=enterEditor;
$("save-image").onclick=saveImage;$("export-file").onclick=exportFile;
$("import-file").onclick=()=>$("file").click();$("file").onchange=importFile;
$("show-materials").onclick=showMaterials;$("copy-materials").onclick=copyMaterials;$("show-about").onclick=showAbout;
$("all-knots").onclick=openKnots;$("close-knots").onclick=()=>$("knot-list").close();
// The screen behind is hidden while the list is open, so focus is handed back once it shows again.
$("knot-list").onclose=()=>{root.classList.remove("showing-knots");$("all-knots").focus({preventScroll:true});};
$("show-kasane").onclick=()=>{$("menu").close();$("kasane").showModal();};
for(const dialog of document.querySelectorAll("dialog.sheet")){
  dialog.querySelector("[data-close]").onclick=()=>dialog.close();
  // A press on the scrim closes the sheet, as Esc does.
  dialog.addEventListener("pointerdown",e=>{
    const b=dialog.getBoundingClientRect();
    if(e.target===dialog&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))dialog.close();
  });
}
$("stage").addEventListener("keydown",e=>{
  const turn={ArrowLeft:[-15,0],ArrowRight:[15,0],ArrowUp:[0,-15],ArrowDown:[0,15]}[e.key];
  if(turn){e.preventDefault();stage.nudge(...turn);syncTurn();}
  else if(e.ctrlKey||e.metaKey)return;
  else if(e.key==="0"){stage.front();syncTurn();}
  else if(["+",";","="].includes(e.key))stage.zoom(1);
  else if(e.key==="-")stage.zoom(-1);
  else if(e.key==="["||e.key==="]"){const n=colorsOf(doc()).length;select([([...selected][0]+(e.key==="]"?1:-1)+n)%n]);}
});
addEventListener("keydown",e=>{
  if(!(e.ctrlKey||e.metaKey)||document.querySelector("dialog[open]"))return;
  const key=e.key.toLowerCase();
  if(key==="z"){e.preventDefault();travel(e.shiftKey?"redo":"undo");}
  if(key==="y"){e.preventDefault();travel("redo");}
});
addEventListener("storage",e=>{
  if(e.key===studioKey||e.key===null){notes=readStudio(localStorage).notes;renderControls();}
  // The open work keeps what it has read, so saving over a change made elsewhere is refused.
  for(const id of [...works.keys()])if(id!==doc().work&&workKeys(id).key===e.key)works.delete(id);
});
// Coming back from the editor through the browser's page cache: read the work again.
addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
addEventListener("pagehide",endToast);
new ResizeObserver(fitPage).observe($("studio"));
document.fonts.ready.then(()=>{fitPage();showKnotName(false);});
quiet.addEventListener("change",()=>{if(still())stage.turn(false);syncTurn();stage.wake();});

setupPwa({install:$("app-install"),update:$("app-update"),menu:$("open-menu"),dialog:$("install-dialog"),beforeUpdate:()=>save(),message:text=>say(text,{time:6000})});
