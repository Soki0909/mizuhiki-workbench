import {palette,serialize,readWorkspace,validateWorkspace,maxImportBytes,recolor,changeMaterial,movePart,movable,resizePart,resizable,
  addPath,addLoop,addTemplate,duplicatePart,curveScopes,curvePaths,bendAnchors,nearbyBendLock,addFixation,splitMembership,groupParts,moveGroup,calibrateUnits,joinOpenRoutes,
  derivedBundleNotice,hasDerivedBundles,emptyWorkspace} from "./domain.mjs";
import {createHistory} from "./history.mjs";
import {loadDraft,saveDraft,storageKey} from "./storage.mjs";
import {inspection,materials} from "./inspection.mjs";
import {createView,createCamera,turn,zoomBy,combinedBounds,moveViewport,keepVisibleOffset,groupCrossingPoints,pickCurve} from "./view.mjs";
import {registeredCrossing,recordCrossing,recordPassage,removeRelation,reversePassage} from "./structure.mjs";
import {extractAsset,extractionPreview,placeAsset} from "./assets.mjs";
import {createModelWorker} from "./worker-client.mjs";
import {assignStock,procurement,stockExample} from "./stock.mjs";
import {setupPwa} from "./pwa.mjs";
import {captureSurface,dragTransform} from "./gestures.mjs";
import {applyIcons} from "./icons.mjs";
import {readViewport,rememberViewport} from "./viewport-storage.mjs";
import {exportFilename} from "./export-name.mjs";
import {freeEnds,loopGrips,planPulls,pullPreview,applyPulls} from "./shape-pull.mjs";

const $=id=>document.getElementById(id);
const stage=$("canvas"), secondStage=$("comparison-canvas"), panel=$("panel");
const pressed=(node,active)=>node.setAttribute("aria-pressed",String(active));
const camera=createCamera();
const checkModel=createModelWorker();
const state={panel:"cord",mode:"edit",selected:new Set(),part:null,variant:0,busy:false,points:null,comparison:"pair",
  inspector:false,tool:null,preview:null,crossing:null,outline:"parts",unsaved:false,focused:false,pickCandidates:[],redoPoints:[]};
let library, history, view, secondView, variants=[], secondary=null, bounds, editBounds, pendingFrame=0;
const workspaceFrames=new WeakMap();
let storageSnapshot, draftChange=null, saveQueue=Promise.resolve(), saveGeneration=0, viewportRevision, viewportTimer=0;
const selected=()=>[...state.selected];
const current=()=>history.current.workspace;
const model=()=>history.current.compiled.model;
const derived=()=>hasDerivedBundles(current());
const units=()=>current().design.scene.units==="mm"?"mm":"設計単位";
const formatNumber=new Intl.NumberFormat("ja",{maximumFractionDigits:1});
const fmt=n=>formatNumber.format(n);
const partName=id=>current().names[id]??id;
const idPart=()=>state.part??current().design.scene.instances[0]?.id;
const partChoices=()=>current().design.scene.instances.map(x=>[x.id,partName(x.id)]);
const targetsFor=id=>current().design.scene.cords.filter(c=>c.route.some(ref=>ref.instance===id)).map(c=>c.id);
const editablePart=()=>!derived()&&selected().some(id=>targetsFor(idPart()).includes(id))&&movable(current(),idPart());
const shapeTools=["move","scale","rotate","bend"];
const canEditCanvas=()=>state.mode==="edit"&&state.panel!=="make"&&!state.points;
const finishDrawingMessage="経路を追加するか、描画を中止してください。";
let gestureGeneration=0;
function moveHandlePart(){
  if(editablePart())return idPart();
  const instances=current().design.scene.instances;
  return !derived()&&instances.length===1&&movable(current(),instances[0].id)?instances[0].id:null;
}

function el(tag,text="",className=""){
  const node=document.createElement(tag);
  if(text) node.textContent=text;
  if(className) node.className=className;
  return node;
}
function button(text,action,options={}){
  const b=el("button",text,options.primary?"primary":"");
  b.type="button";
  if(options.name)b.setAttribute("aria-label",options.name);
  if(options.key)b.dataset.key=options.key;
  if(options.active!==undefined)pressed(b,options.active);
  b.disabled=Boolean(options.disabled||state.busy||state.mode==="compare");
  b.addEventListener("click",action);
  return b;
}
function field(label,input) {
  const l=el("label","","field");
  l.append(el("span",label),input);
  return l;
}
function input(type,value="",options={}){
  const n=el("input");
  n.type=type;
  n.value=value;
  Object.assign(n,options);
  return n;
}
function select(items,value){
  const s=el("select");
  for(const [id,label] of items){const option=el("option",label);option.value=id;s.append(option);}
  if(value!=null&&items.some(([id])=>String(id)===String(value))) s.value=value;
  return s;
}
function section(parent,title){
  const block=el("section","","section");
  block.append(el("h3",title));
  parent.append(block);
  return block;
}
function row(parent,...children){
  const r=el("div","","button-row");
  r.append(...children);parent.append(r);
  return r;
}
function say(message,error=false){
  $("status").textContent=message;
  $("status").parentElement.dataset.error=String(error);
}
function flushViewport(){
  clearTimeout(viewportTimer);viewportTimer=0;
  if(state.mode==="compare"||state.unsaved||state.points||!viewportRevision)return;
  try{rememberViewport(sessionStorage,viewportRevision,camera,editBounds);}
  catch{/* An optional view may be unavailable even when the draft is saved. */}
}
function renderDraftAvailability(){
  $("reload-draft").hidden=state.unsaved||draftChange!=="updated";
  if(state.unsaved)return;
  if(draftChange)$("save-state").textContent=draftChange==="updated"?"別画面で更新":"端末の下書きが削除されました";
  else $("save-state").textContent=storageSnapshot===null?"この端末の下書き":"下書きを端末に保存";
}
function checkForNewerDraft(){
  if(storageSnapshot===undefined)return;
  let currentSnapshot;
  try{currentSnapshot=localStorage.getItem(storageKey);}
  catch{return;}
  const change=currentSnapshot===storageSnapshot?null:currentSnapshot===null?"removed":"updated";
  if(change===draftChange)return;
  draftChange=change;
  renderDraftAvailability();
}
function persist(){
  const workspace=current(), alternatives=[...variants], generation=++saveGeneration;
  state.unsaved=true;
  $("save-state").textContent="保存中…";
  renderDraftAvailability();
  const write=()=>{
    const revision=[...crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,"0")).join("");
    storageSnapshot=saveDraft(localStorage,workspace,alternatives,{expected:storageSnapshot,viewportRevision:revision});
    viewportRevision=revision;
  };
  saveQueue=saveQueue.then(async()=>{
    try {
      if(navigator.locks)await navigator.locks.request(storageKey,write);
      else write();
      if(generation!==saveGeneration)return;
      state.unsaved=false;
      draftChange=null;
      renderDraftAvailability();
      $("export-unsaved").hidden=true;
      flushViewport();
    } catch(error) {
      if(generation!==saveGeneration)return;
      $("save-state").textContent="未保存";
      $("export-unsaved").hidden=false;
      say(error.message.includes("別の画面")?"別の画面で下書きが更新されました。":"端末への保存に失敗しました。",true);
    }
  });
  return saveQueue;
}
function reconcile(){
  const {scene}=current().design;
  const ids=new Set(model().strands.map(c=>c.id));
  state.selected=new Set(selected().filter(id=>ids.has(id)));
  state.pickCandidates=[];
  if(!scene.instances.some(i=>i.id===state.part))state.part=scene.instances[0]?.id;
}
const nextPaint=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
async function commit(build,message,{allowDerived=false,reframe=false,allowDrawing=false,openingFile=false}={}){
  if(state.busy||(state.mode==="compare"&&!openingFile))return false;
  if(state.points&&!allowDrawing){say(finishDrawingMessage,true);return false;}
  if(!allowDerived&&!openingFile&&derived()){say(derivedBundleNotice,true);return false;}
  state.busy=true;
  say("作品を検査しています…");
  renderChrome();
  await nextPaint();
  try{
    const workspace=await build();
    const started=performance.now();
    const compiled=await checkModel("inspect",workspace);
    performance.measure("mizuhiki:validate",{start:started,end:performance.now()});
    history.commit({workspace,compiled});
    if(openingFile){
      state.mode="edit";
      if(state.panel==="make")state.panel="cord";
      camera.angles=[0,14];
      resetSelection();
    }
    state.preview=null;
    state.crossing=null;
    state.structurePoint=null;
    reconcile();
    const rendering=performance.now();
    refreshGeometry(reframe||openingFile);
    performance.measure("mizuhiki:geometry",{start:rendering,end:performance.now()});
    await persist();
    if(!state.unsaved)say(message);
    return true;
  }catch(error){
    state.preview=null;
    say(error?.message??"変更を適用できません。",true);
    return false;
  }finally{
    state.busy=false;
    render();
  }
}
function applyColor(ids,color){
  if(state.busy||state.mode==="compare"||!ids.length)return;
  if(state.points){say(finishDrawingMessage,true);return;}
  try{
    const compiled=history.current.compiled;
    const workspace=recolor(current(),ids,color,compiled.sources);
    serialize(workspace);
    // Palette changes keep all geometry, anchors, and material measurements.
    const active=new Set(ids);
    history.commit({workspace,compiled:{...compiled,model:{...compiled.model,
      strands:compiled.model.strands.map(c=>active.has(c.id)?{...c,color}:c)}}});
    refreshGeometry();
    say("水引の全経路に色を適用しました。");
    persist();render();
  }catch(error){say(error.message,true);}
}
function openCanvasPopover(popover,trigger,fill){
  clearTool();
  renderChrome();drawSoon();
  if(typeof popover.showPopover!=="function"){openPanel("cord");return;}
  if(popover.matches(":popover-open")){popover.hidePopover();return;}
  const focus=fill();
  const box=trigger.getBoundingClientRect();
  popover.style.setProperty("--popover-left",Math.max(8,Math.min(box.left,innerWidth-260))+"px");
  popover.style.setProperty("--popover-bottom",(innerHeight-box.top+6)+"px");
  popover.showPopover();
  focus.focus();
}
function setupCompactProject(){
  const menu=$("project-menu"), trigger=$("project-menu-trigger");
  if(typeof menu.showPopover!=="function")return;
  menu.hidden=false;
  const narrow=matchMedia("(max-width: 600px)");
  const slots=["open","export","rename","save-variant","app-install","app-update"].map(id=>{
    const action=$(id), slot=document.createComment(id);
    action.before(slot);
    return {action,slot};
  });
  function sync(){
    if(narrow.matches===!trigger.hidden)return;
    if(menu.matches(":popover-open"))menu.hidePopover();
    document.body.classList.toggle("compact-project",narrow.matches);
    trigger.hidden=!narrow.matches;
    for(const {action,slot} of slots){
      if(narrow.matches)menu.append(action);
      else slot.after(action);
    }
  }
  menu.addEventListener("beforetoggle",event=>{
    if(event.newState==="open"){
      const top=Math.max(8,trigger.getBoundingClientRect().bottom+4);
      menu.style.setProperty("--project-menu-top",top+"px");
    }
  });
  menu.addEventListener("click",event=>{
    if(event.target.closest("button")&&menu.matches(":popover-open"))menu.hidePopover();
  });
  const update=$("app-update");
  const nameTrigger=()=>trigger.setAttribute("aria-label",update.hidden?"作品メニュー":"作品メニュー、更新あり");
  new MutationObserver(nameTrigger).observe(update,{attributeFilter:["hidden"]});
  nameTrigger();
  narrow.addEventListener("change",sync);
  sync();
}
function openQuickPalette(){
  const popover=$("quick-palette"), trigger=$("tool-color");
  openCanvasPopover(popover,trigger,()=>{
    const items=palette.map(([name,color])=>{
      const entry=button(name,()=>{
        popover.hidePopover();
        applyColor(selected(),color);
        trigger.focus();
      },{name:name+"を適用"});
      const mark=el("span","","swatch");mark.style.backgroundColor=color;
      entry.prepend(mark);
      return entry;
    });
    const grid=el("div","","palette-grid");grid.append(...items);
    popover.replaceChildren(el("h2","配色"),grid,
      button("詳細配色",()=>{popover.hidePopover();openPanel("cord");panel.querySelector("button")?.focus();}));
    return items[0];
  });
}
function openPickList(){
  if(state.pickCandidates.length<2)return;
  const popover=$("quick-picks"), trigger=$("tool-picks");
  openCanvasPopover(popover,trigger,()=>{
    const ids=state.pickCandidates;
    const list=el("div");list.id="pick-list";
    for(const id of ids){
      const index=model().strands.findIndex(c=>c.id===id);
      const cord=model().strands[index];
      const root=history.current.compiled.sources.get(id);
      const part=current().design.scene.cords.find(c=>c.id===root)?.route[0]?.instance;
      const title="水引 "+(index+1)+(part?" · "+partName(part):"");
      const entry=button(title,()=>{
        for(const alternate of ids)state.selected.delete(alternate);
        selectId(id);
        popover.hidePopover();render();trigger.focus();
      },{name:"候補 "+title,active:state.selected.has(id)});
      const mark=el("span","","swatch");mark.style.backgroundColor=cord.color;
      entry.prepend(mark);list.append(entry);
    }
    popover.replaceChildren(list);
    return list.querySelector("[aria-pressed=true]")??list.firstElementChild;
  });
}
function restore(direction){
  if(state.busy||state.mode==="compare")return;
  if(state.points){
    const [from,to]=direction==="undo"?[state.points,state.redoPoints]:[state.redoPoints,state.points];
    if(from.length){to.push(from.pop());updateDrawing();}
    return;
  }
  if(direction==="undo"&&!history.canUndo||direction==="redo"&&!history.canRedo)return;
  clearTool();
  history[direction]();
  state.structurePoint=null;
  reconcile();
  editBounds=workspaceFrames.get(current())??editBounds;
  refreshGeometry();
  say(direction==="undo"?"変更を取り消しました。":"変更をやり直しました。");
  persist();render();
}
function selectId(id){
  state.selected.add(id);
  const route=current().design.scene.cords.find(c=>c.id===id)?.route;
  if(route?.length&&!route.some(ref=>ref.instance===state.part))state.part=route[0].instance;
}
function toggleId(id,pickCandidates=[]){
  state.pickCandidates=pickCandidates;
  if(state.selected.has(id))state.selected.delete(id);
  else selectId(id);
  clearTool();
  render();
}
function clearTool(){
  gestureGeneration++;
  state.tool=null;
  state.preview=null;
  state.bendLock=null;
  state.crossing=null;
}
function resetSelection(){
  clearTool();
  state.pickCandidates=[];
  state.selected.clear();
  state.part=current().design.scene.instances[0]?.id;
  state.scope=null;
}
function chooseTool(tool){
  if(state.busy)return;
  if(tool===state.tool){clearTool();render();return;}
  clearTool();
  state.tool=tool;
  if(tool==="rotate")camera.angles=[0,0];
  renderChrome();drawSoon();
}
async function insertLoop(){
  if(!canEditCanvas()||state.busy||derived())return;
  const width=stage.clientWidth,height=stage.clientHeight;
  const diameter=Math.min(width,height)*.34;
  let x=width*.5,y=height*.5;
  if(model().strands.length){
    let top=height,bottom=0;
    for(const cord of model().strands)for(const point of cord.points){
      const [,at]=view.screen(point);
      top=Math.min(top,at);bottom=Math.max(bottom,at);
    }
    const lowerRoom=height-bottom;
    x=width*.66;
    if(Math.max(top,lowerRoom)>diameter+24)y=top>lowerRoom+8?top/2:height-lowerRoom/2;
    else y=height*.67;
  }
  const center=view.onViewPlane(x,y), edge=view.onViewPlane(x+diameter/2,y);
  if(!center||!edge||!diameter)return;
  const radius=Math.hypot(...edge.map((v,i)=>v-center[i]));
  let created;
  if(await commit(()=>{created=addLoop(current(),center,radius);return created.workspace;},"輪を追加しました。")){
    state.selected=new Set([created.cord]);state.part=created.instance;state.inspector=false;
    clearTool();render();
  }
}
function openPanel(name){
  if(state.busy)return;
  state.crossing=null;
  const changed=state.panel!==name||!state.inspector;
  state.inspector=true;
  state.focused=false;
  state.panel=name;
  if(name==="make")clearTool();
  if(name!=="check")state.structurePoint=null;
  render();
  if(changed)panel.scrollTop=0;
}
const flippedCrossingMessage="局所の形を変更し、上下を反転しました。";
function flipCrossing(id){
  return commit(()=>checkModel("flip",current(),id),flippedCrossingMessage);
}
async function startCrossingPick(keepId){
  if(state.busy||!canEditCanvas()||derived()||state.selected.size!==2)return;
  const ids=selected(), workspace=current();
  clearTool();
  const selection={workspace,index:-1};
  state.crossing=selection;
  state.inspector=false;
  state.structurePoint=null;
  camera.angles=[0,0];
  if(!keepId)say("交差を探しています…");
  render();
  const sceneIds=new Set((workspace.design.scene.crossings??[]).map(crossing=>crossing.id));
  const entries=model().crossings.filter(crossing=>sceneIds.has(crossing.id)&&crossing.axis[2]===1&&
    crossing.over.cord!==crossing.under.cord&&ids.includes(crossing.over.cord)&&ids.includes(crossing.under.cord))
    .map(crossing=>({id:crossing.id,point:crossing.over.point,overCord:crossing.over.cord}));
  let problem;
  try{
    const hits=await checkModel("crossings",workspace,...ids,"z");
    for(const hit of hits){
      if(!registeredCrossing(workspace,hit))entries.push({hit,point:hit.point,overCord:ids[hit.firstOver?0:1]});
    }
  }catch(error){
    problem=error.message;
  }
  if(state.crossing!==selection||current()!==workspace)return;
  if(!entries.length){
    closeCrossingPick();
    say(problem??"正面から登録できる交差が見つかりません。",Boolean(problem));
    return;
  }
  selection.hits=entries;
  if(keepId)selection.index=entries.findIndex(entry=>entry.id===keepId);
  const layer=$("crossing-grips");
  layer.replaceChildren(...entries.map((entry,index)=>{
    const grip=button("",event=>{
      if(state.busy||state.crossing!==selection)return;
      const group=selection.groups?.get(index);
      if(group?.length>1)showNearbyCrossings(selection,group,event.detail===0);
      else selectCrossing(selection,index);
    },{name:crossingName(entry,index),active:false});
    grip.toggleAttribute("data-registered",Boolean(entry.id));
    return grip;
  }));
  if(problem)say(problem,true);
  else if(!keepId)say("作品上の交差を選んでください。");
  renderChrome();drawSoon();
}
function crossingName(entry,index){
  return (entry.id?"登録済みの交差 ":"交差候補 ")+(index+1)+"、"+crossingOverName(entry);
}
function selectCrossing(selection,index,focus=false){
  if(state.busy||state.crossing!==selection)return;
  selection.index=index;
  selection.nearby=null;
  say("");
  renderChrome();drawSoon();
  if(focus)requestAnimationFrame(()=>$("crossing-grips").children[index]?.focus({preventScroll:true}));
}
function showNearbyCrossings(selection,group,focus){
  const options=$("nearby-crossings");
  selection.nearby=group[0];
  const projected=group.map(index=>({index,point:view.screen(selection.hits[index].point)}));
  const spreads=[0,1].map(axis=>{
    const axisValues=projected.map(({point})=>point[axis]);
    return Math.max(...axisValues)-Math.min(...axisValues);
  });
  const axis=Number(spreads[1]>spreads[0]);
  projected.sort((a,b)=>a.point[axis]-b.point[axis]);
  options.replaceChildren(...projected.map(({index},order)=>{
    const entry=selection.hits[index];
    const position=spreads[axis]<1?"候補 "+(index+1):
      projected.length===2?[["左","右"],["上","下"]][axis][order]:
        ["左","上"][axis]+"から"+(order+1)+"番目";
    return button(position+" · "+crossingOverName(entry),event=>selectCrossing(selection,index,event.detail===0),
      {name:crossingName(entry,index)+"、"+position,active:selection.index===index});
  }));
  renderChrome();
  if(focus)options.firstElementChild?.focus({preventScroll:true});
}
function drawCrossingGrips(selection){
  const layer=$("crossing-grips");
  layer.hidden=!selection?.hits;
  if(!selection?.hits)return;
  const width=stage.clientWidth,height=stage.clientHeight;
  const points=selection.hits.map(entry=>{
    const [x,y]=view.screen(entry.point);
    return x>=0&&x<=width&&y>=0&&y<=height?[x,y]:null;
  });
  const groups=groupCrossingPoints(points,selection.index,44);
  selection.groups=new Map(groups.map(group=>[group[0],group]));
  for(const [index,grip] of [...layer.children].entries()){
    const group=selection.groups.get(index);
    grip.hidden=!group;
    if(!group)continue;
    const [x,y]=points[index];
    grip.style.left=x+"px";grip.style.top=y+"px";
    if(group.length>1)grip.dataset.count=group.length;
    else delete grip.dataset.count;
    grip.setAttribute("aria-label",group.length>1?"交差 "+group.length+"箇所":crossingName(selection.hits[index],index));
    pressed(grip,selection.index===index);
  }
}
function crossingOverName(entry){
  return "水引 "+(model().strands.findIndex(cord=>cord.id===entry.overCord)+1)+" が上";
}
function closeCrossingPick(){
  clearTool();
  say("");
  renderChrome();drawSoon();
  $("pick-crossing").focus({preventScroll:true});
}
function renderCord(){
  const cords=model().strands;
  const selection=selected();
  panel.append(el("h2","水引を選ぶ"));
  if(!cords.length)return;
  const list=section(panel,"物理的に連続する水引");
  const buttons=el("div","","cord-list");
  cords.forEach(({id,color},i)=>{
    const b=button("水引 "+(i+1),()=>toggleId(id),{active:state.selected.has(id),key:"cord-"+id});
    const mark=el("span","","swatch");
    mark.style.backgroundColor=color;
    mark.setAttribute("aria-hidden","true");
    b.prepend(mark);
    buttons.append(b);
  });
  list.append(buttons);
  row(list,button("全選択",()=>{state.selected=new Set(cords.map(c=>c.id));render();},{key:"all"}),
    button("選択解除",()=>{state.selected.clear();render();},{key:"none",disabled:selection.length===0}));
  const materialsPanel=section(panel,"配色");
  const colors=el("div","","button-row");
  for(const [name,color] of palette){
    const b=button(name,()=>applyColor(selection,color),{disabled:!selection.length});
    const mark=el("span","","swatch");
    mark.style.backgroundColor=color;
    mark.setAttribute("aria-hidden","true");b.prepend(mark);colors.append(b);
  }
  materialsPanel.append(colors);
  const custom=input("color",cords.find(c=>c.id===selection[0])?.color??palette[0][1]);
  custom.setAttribute("aria-label","任意の色");
  row(materialsPanel,custom,button("指定色を適用",()=>applyColor(selection,custom.value),{disabled:!selection.length}));
  if(derived())return;
  const bend=section(panel,"局所の形");
  const candidates=curveScopes(current(),selection);
  const scopes=select(candidates.map(x=>[x.id,partName(x.id)]),[state.scope,"split"].find(id=>candidates.some(x=>x.id===id)));
  scopes.disabled=!candidates.length;
  scopes.addEventListener("change",()=>{state.scope=scopes.value;});
  const position=input("number",state.position??48,{min:10,max:90,step:1});
  const magnitude=input("number",state.amount??1,{min:.05,max:40,step:.05});
  position.addEventListener("change",()=>{state.position=position.value;});
  magnitude.addEventListener("change",()=>{state.amount=magnitude.value;});
  bend.append(field("変更区間",scopes));
  const form=el("div","","field-set");
  form.append(field("区間内の位置（%）",position),field("変位（"+units()+"）",magnitude));
  bend.append(form);
  row(bend,...[["上へ曲げる",[0,1,0]],["下へ曲げる",[0,-1,0]],["奥へ曲げる",[0,0,-1]]].map(([label,axis])=>
    button(label,()=>commit(()=>checkModel("sculpt",current(),selection,scopes.value,axis.map(x=>x*Number(magnitude.value)),
      Number(position.value)/100),"選んだ水引の局所形状を変更しました。"),{disabled:!candidates.length})));
  if(!candidates.length) bend.append(el("p","同じ区間を通る水引を選ぶと曲げを指定できます。"));
  const membership=section(panel,"区間の束");
  row(membership,button("選んだ本を分離",()=>commit(()=>splitMembership(current(),selection,scopes.value),"指定区間の束を分離しました。"),
    {disabled:!candidates.length}),button("選んだ本を再合流",()=>commit(()=>splitMembership(current(),selection,scopes.value,true),"指定区間で水引を再合流させました。"),{disabled:selection.length<2||!candidates.length}));
  const m=section(panel,"材料条件");
  const lead=cords.find(c=>c.id===selection[0]);
  const binding=current().design.materialByCord?.find(m=>m.cord===lead?.id);
  const previous=current().design.materials?.find(m=>m.id===binding?.material);
  const dia=input("number",String(lead?lead.radius*2:.8),{min:.05,step:.05});
  const rad=input("number",previous?.minBendRadius??"",{min:.1,step:.1,placeholder:"未入力"});
  const fields=el("div","","field-set");
  fields.append(field("径（"+units()+"）",dia),field("最小曲げ半径",rad));
  m.append(fields);
  if(units()!=="mm")m.append(el("p","曲げ半径を検査する場合は、制作欄でmm尺度を設定してください。"));
  row(m,button("材料条件を適用",()=>commit(()=>changeMaterial(current(),selection,
    {diameter:Number(dia.value),minBend:rad.value===""?null:Number(rad.value)}),"材料条件を更新し、再検査しました。"),{disabled:!selection.length}));
  if(selection.length===2){
    const join=section(panel,"部品をまたぐ連続経路");
    join.append(el("p","選んだ順に、先の水引の終端から次の水引へつなぎます。結果は先の水引のIDと配色を引き継ぎます。"));
    row(join,button("終端から始端へつなぐ",()=>commit(()=>joinOpenRoutes(current(),...selection),"一本の連続経路を作成し、形状を検査しました。")),
      button("終端どうしをつなぐ",()=>commit(()=>joinOpenRoutes(current(),...selection,true),"経路の向きを反転し、一本に連結しました。")));
  }
}
async function newFromLibrary(key){
  if(await commit(()=>({...structuredClone(library[key]),assets:structuredClone(current().assets)}),
    key==="empty"?"白紙を開きました。":"作例を開きました。",{allowDerived:true,reframe:true})){
    resetSelection();
    if(key==="empty")state.inspector=false;
    cancelPath();render();
    camera.angles=key==="local"?[12,38]:[0,14];
    camera.zoom=1;
    drawSoon();
  }
}
function renderParts(){
  panel.append(el("h2","部品と構成"));
  const libraryPanel=section(panel,"結びと作例");
  row(libraryPanel,button("白紙から始める",()=>newFromLibrary("empty")));
  row(libraryPanel,button("あわじ結びを開く",()=>newFromLibrary("awaji")),button("分離・再合流を開く",()=>newFromLibrary("local")));
  row(libraryPanel,button("交差・通過の作例を開く",()=>newFromLibrary("structure")));
  if(derived())return;
  row(libraryPanel,button("あわじ結びを追加",()=>commit(()=>{
    const distance=Math.min(170,Math.max(20,bounds.halfExtents[0]*.72));
    return addTemplate(current(),library.awaji.design,"あわじ結び",[bounds.origin[0]+distance,bounds.origin[1]-38,5]).workspace;
  },"既存の結びを独立した部品として追加しました。")));
  const a=el("a","あわじ結びの参照資料");a.href="https://mizuhiki.jp/mizuhikiasobi/";a.target="_blank";a.rel="noreferrer";
  libraryPanel.append(a);
  const assets=section(panel,"マイライブラリ");
  const made=current().assets;
  if(made.length){
    const saved=select(made.map(a=>[a.id,a.title]),state.asset);
    saved.addEventListener("change",()=>{state.asset=saved.value;renderPanel();});
    const asset=made.find(a=>a.id===saved.value);
    assets.append(field("保存した部分資産",saved),el("p","由来："+asset.provenance.title+"／新しく露出する端 "+asset.provenance.introducedEnds+"箇所"));
    row(assets,button("資産を作品に置く",()=>commit(()=>placeAsset(current(),saved.value,
      [bounds.origin[0]+Math.max(15,bounds.halfExtents[0]*.85),bounds.origin[1]-16,bounds.origin[2]]),"資産を新しい独立経路として追加しました。")));
  }else assets.hidden=true;
  const f=section(panel,"自由経路");
  row(f,button("点から描く",startPath,{active:state.points!==null}),button("葉を追加",()=>commit(()=>{
    const [x,y,z]=bounds.origin;const pts=Array.from({length:24},(_,i)=>{
      const angle=i*Math.PI/12;
      return [x+28+18*Math.cos(angle),y-24+7*Math.sin(angle)+8*Math.cos(angle),z+9+3*Math.sin(angle)];
    });
    return addPath(current(),pts,"葉",palette[4][1],true).workspace;
  },"独立した葉の経路を追加しました。")));
  if(state.points){
    const pointFields=el("div","","field-set");
    const axes=bounds.origin.map((v,i)=>{
      const n=input("number",v.toFixed(1),{step:.1});
      pointFields.append(field(["X","Y","Z"][i]+"（"+units()+"）",n));
      return n;
    });
    f.append(pointFields);
    row(f,button("座標の点を置く",()=>{
      if(axes.some(n=>n.value===""||!Number.isFinite(Number(n.value))||Math.abs(Number(n.value))>10000)){
        say("各軸に−10,000〜10,000の数値を入力してください。",true);return;
      }
      appendPoint(axes.map(n=>Number(n.value)));
    }));
    const pointCount=el("output",state.points.length+" 点");
    pointCount.id="point-count";
    f.append(pointCount);
  }
  if(!partChoices().length)return;
  const b=section(panel,"配置");
  const options=partChoices(), part=select(options,idPart());
  part.addEventListener("change",()=>{state.part=part.value;renderPanel(true);});
  b.append(field("編集する部品",part));
  const extraction=section(panel,"部品の部分抽出");
  const chosenName=input("text",partName(part.value)+"の区間",{maxLength:60});
  extraction.append(field("資産名",chosenName));
  const startAt=input("number",0,{min:0,max:100,step:.1}),endAt=input("number",100,{min:0,max:100,step:.1});
  const range=el("div","","field-set");
  range.append(field("経路内の開始（%）",startAt),field("経路内の終了（%）",endAt));
  extraction.append(range);
  const cutInfo=el("div","","stack");
  extraction.append(cutInfo);
  function describeCut(){
    cutInfo.replaceChildren();
    try{
      if(startAt.value===""||endAt.value==="")throw new Error("開始と終了の割合を入力してください。");
      const from=Number(startAt.value)/100,to=Number(endAt.value)/100;
      const preview=extractionPreview(current(),part.value,selected(),from,to);
      cutInfo.append(el("p","対象 "+preview.sources.length+"経路片。端 "+preview.ends+"個（新しい境界 "+preview.introducedEnds+"個）。"));
      const omitted=[["固定",preview.external.length],["交差",preview.omittedCrossings],["通過",preview.omittedPassages],
        ["局所束",preview.omittedBundles],["曲げ条件",preview.omittedMaterials],["余長",preview.omittedAllowance],
        ["販売単位",preview.omittedStock]].filter(([,count])=>count>0);
      if(omitted.length)cutInfo.append(el("p","引き継がない記録："+omitted.map(([label,count])=>label+" "+count+"件").join("、")+"。"));
      row(cutInfo,button("対象区間を資産に保存",()=>commit(()=>extractAsset(current(),part.value,selected(),chosenName.value,from,to),
        "元作品を保持し、選んだ区間をライブラリへ保存しました。")));
    }catch(error){cutInfo.append(el("p",error.message));}
  }
  startAt.addEventListener("input",describeCut);
  endAt.addEventListener("input",describeCut);
  describeCut();
  const on=movable(current(),part.value);
  const step=input("number",5,{min:.1,step:.1,max:100});
  b.append(field("移動量（"+units()+"）",step));
  row(b,...[["左へ",[-1,0,0]],["右へ",[1,0,0]],["上へ",[0,1,0]],["下へ",[0,-1,0]],["手前へ",[0,0,1]]].map(([label,axis])=>
    button(label,()=>commit(()=>movePart(current(),part.value,axis.map(x=>x*Number(step.value))),"部品を移動しました。"),{disabled:!on})));
  row(b,button("30°回転",()=>commit(()=>movePart(current(),part.value,[0,0,0],30),"部品を回転しました。"),{disabled:!on}),
    button("部品を複製",()=>commit(()=>duplicatePart(current(),part.value,[18,-14,4]).workspace,"別の水引IDで部品を複製しました。"),{disabled:!on}));
  if(resizable(current(),part.value)){
    const factor=input("number",1,{min:.25,max:4,step:.05});
    b.append(field("大きさの倍率",factor));
    row(b,button("大きさを適用",()=>commit(()=>resizePart(current(),part.value,toolCenter(part.value),Number(factor.value)),
      "輪・部品の大きさを変更しました。")));
  }
  if(!on)b.append(el("p","同じ水引が別の部品へ続くため、単独での配置変更は無効です。"));
  const groups=section(panel,"編集用グループ");
  const members=el("div","","cord-list");
  const chosen=new Set();
  for(const [id,name] of options) {
    const control=input("checkbox");
    control.addEventListener("change",()=>{if(control.checked)chosen.add(id);else chosen.delete(id);});
    members.append(field(name,control));
  }
  groups.append(members);
  const groupChoices=select(Object.entries(current().groups).map(([id,values])=>[id,values.map(partName).join("・")]));
  row(groups,button("グループにする",()=>commit(()=>groupParts(current(),[...chosen]),"編集用グループを作りました。"),{disabled:options.length<2}));
  if(groupChoices.options.length) {
    groups.append(field("編集用グループ",groupChoices));
    row(groups,button("グループを右へ",()=>commit(()=>moveGroup(current(),current().groups[groupChoices.value],[Number(step.value),0,0]),"グループを移動しました。")));
  }
  const c=section(panel,"物理的な固定");
  const other=select(options.filter(x=>x[0]!==part.value));
  const gap=input("number",5,{min:.1,max:200,step:.1});
  c.append(field("固定先の部品",other),field("隙間の上限（"+units()+"）",gap));
  row(c,button("端を固定として登録",()=>commit(()=>addFixation(current(),part.value,other.value,Number(gap.value)),
    "両端の固定関係を登録し、隙間を再検査しました。"),{disabled:!other.options.length}));
  const attached=model().attachments??[];
  if(attached.length){
    const ul=el("ul","","readout");
    for(const a of attached)ul.append(el("li",a.id+" · "+(a.status==="within-range"?"隙間は条件内":"隙間を要確認")+"（"+fmt(a.gap)+" "+units()+"）"));
    c.append(ul);
  }
  c.append(el("p","登録は両端の位置と隙間を検査します。接着や結びの工程・保持力は未確認です。"));
}
function renderInspection(){
  panel.append(el("h2","制作可能性の検査"));
  const list=el("ul","","readout");
  for(const check of inspection(history.current.compiled)){
    const item=el("li","","evidence");const head=el("header");
    const status=el("span",check.state,"state");status.dataset.state=check.state;
    head.append(el("strong",check.title),status);item.append(head,el("p",check.detail));list.append(item);
  }
  panel.append(list);
  const report=history.current.compiled.report;
  const relations=section(panel,"構造情報");
  const local=report.localBundles??[];
  relations.append(el("p","水引 "+model().strands.length+" 本 · 交差 "+model().crossings.length+
    " 箇所 · 通過 "+report.passages.length+" 件 · 固定 "+(model().attachments?.length??0)+" 件"));
  if(local.length){
    const byInstance=new Map();
    for(const bundle of local){
      const start=bundle.members[0].route[0].instance;
      byInstance.set(start,[...(byInstance.get(start)??[]),bundle.members.length+" 本"]);
    }
    const list=el("ul","","readout");
    for(const [id,counts] of byInstance)list.append(el("li",partName(id)+" · "+counts.join(" ＋ ")));
    relations.append(list);
  }
  if(!derived()&&model().strands.length)renderRelationControls();
}
function renderRelationControls(){
  const cords=current().design.scene.cords;
  const labels=cords.map((c,i)=>[c.id,"水引 "+(i+1)+" · "+partName(c.route[0].instance)]);
  const choices=[["z","正面（＋Z）"],["-z","裏面（−Z）"],["x","側面（＋X）"],["-x","反対側面（−X）"],
    ["y","上方（＋Y）"],["-y","下方（−Y）"]];
  const crossings=section(panel,"交差を登録");
  const prefer=selected();
  const first=select(labels,prefer[0]),second=select(labels,prefer[1]??labels[1]?.[0]),axis=select(choices);
  crossings.append(field("先に指定する水引",first),field("もう一方の水引",second),field("交差を見る方向",axis));
  const results=el("div","","stack");
  let generation=0;
  const parameters=()=>[first.value,second.value,axis.value].join("/");
  const search=button("交差候補を探す",async()=>{
    search.disabled=true;
    const version=++generation, query=parameters();
    results.replaceChildren(el("p","経路に沿って交差候補を確認しています…"));
    const original=current();
    try{
      const hits=await checkModel("crossings",original,first.value,second.value,axis.value);
      if(current()!==original||!results.isConnected||version!==generation||query!==parameters())return;
      results.replaceChildren();
      if(!hits.length){results.append(el("p","この方向の探索では、上下を区別できる交差候補は見つかりませんでした。"));return;}
      const selectHit=select(hits.map((h,i)=>[i,"候補 "+(i+1)+" · "+(h.firstOver?"先に指定した水引が上":"もう一方の水引が上")+" · 高さ差 "+fmt(h.depth)]));
      results.append(field("登録する交差",selectHit));
      const point=el("p");
      results.append(point);
      function preview(){
        const hit=hits[Number(selectHit.value)];
        state.structurePoint=hit.point;
        point.textContent="位置 "+hit.point.map(fmt).join(" / ")+" "+units();
        drawSoon();
      }
      selectHit.addEventListener("change",preview);
      preview();
      row(results,button("選んだ交差を登録",()=>{
        if(current()!==original||version!==generation||query!==parameters())return;
        return commit(()=>recordCrossing(current(),hits[Number(selectHit.value)]),"設計上の投影と上下関係を作品に記録しました。");
      }));
    }catch(error){if(version===generation)results.replaceChildren(el("p",error.message));}
    finally{if(version===generation)search.disabled=false;}
  });
  for(const control of [first,second,axis])control.addEventListener("change",()=>{
    generation++;
    search.disabled=false;
    results.replaceChildren();
    state.structurePoint=null;
    drawSoon();
  });
  row(crossings,search);crossings.append(results);
  const passage=section(panel,"輪への通過");
  const loop=select(labels.filter(([id])=>cords.find(c=>c.id===id).closed));
  const traveler=select(labels.filter(([id])=>!cords.find(c=>c.id===id).closed));
  const direction=select(choices);
  passage.append(field("閉じた輪",loop),field("通す水引",traveler),field("通す方向",direction));
  if(!loop.options.length)passage.append(el("p","閉じた輪が必要です。構成欄の葉は閉じた経路です。"));
  row(passage,button("通過を指定して検査",()=>commit(()=>recordPassage(current(),loop.value,traveler.value,direction.value),
    "通過の意図を登録しました。検査欄に現在の条件を表示します。"),{disabled:!loop.options.length||!traveler.options.length}));
  const existing=[...(current().design.scene.crossings??[]).map(c=>[c.id,"crossings","交差 "+c.id]),
    ...(history.current.compiled.report.passages??[]).map(c=>[c.id,"passages","通過 "+c.id+" · "+({pass:"条件内",issues:"要調整",indeterminate:"未確認"}[c.status]??c.status)])];
  for(const [id,kind,label] of existing){
    const r=kind==="crossings"?crossings:passage;
    const observed=kind==="crossings"?model().crossings.find(c=>c.id===id)?.over.point:
      history.current.compiled.report.passages.find(p=>p.id===id)?.hits?.find(h=>h.state==="through")?.point;
    const reverse=kind==="crossings"?button("上下を反転",()=>flipCrossing(id),{name:label+" の上下を反転"}):
      button("方向を反転",()=>commit(()=>reversePassage(current(),id),"指定方向を反転し、通過を再検査しました。"),{name:label+" の方向を反転"});
    const locate=button("箇所を見る",()=>{
      state.structurePoint=observed;
      drawSoon();
      stage.scrollIntoView({block:"nearest"});
    },{disabled:!observed,name:label+" の箇所を見る"});
    row(r,el("span",label),locate,reverse,button("解除",()=>commit(()=>removeRelation(current(),kind,id),"関係の登録を解除しました。"),{name:label+" を解除"}));
  }
}
function renderMaking(){
  panel.append(el("h2","制作参照"));
  if(units()!=="mm"&&!derived()){
    const scale=section(panel,"作品の尺度");
    const mm=input("number","",{min:.01,max:100,step:.01,placeholder:"未設定"});
    scale.append(field("設計単位1に相当するmm",mm));
    row(scale,button("尺度を適用",()=>commit(()=>calibrateUnits(current(),Number(mm.value)),"作品をmmで表示します。",{reframe:true})));
  }else if(current().calibration)panel.append(el("p","入力尺度　1設計単位 = "+fmt(current().calibration)+" mm"));
  const list=section(panel,"水引と経路長");
  const ul=el("ul","","readout");
  const rows=materials(current(),history.current.compiled);
  rows.forEach((m,i)=>{
    const li=el("li","","evidence");
    const h=el("header");
    h.append(el("strong","水引 "+(i+1)),el("span",fmt(m.path)+" "+units(),"number"));
    li.append(h,el("p","端 "+m.ends+" · 切り出し "+(m.cut===null?"未計算":fmt(m.cut)+" "+units())));
    if(!derived()){
      const extra=input("number",m.extra??"",{min:0,step:.1,placeholder:"未入力"});
      li.append(field("制作余長（"+units()+"）",extra));
      row(li,button("余長を反映",()=>commit(()=>{
        const w=structuredClone(current());
        if(extra.value==="") delete w.allowance[m.id];
        else w.allowance[m.id]=Number(extra.value);
        return w;
      },"余長を保存しました。"),{key:"allowance-"+m.id,name:"水引 "+(i+1)+" の余長を反映"}));
    }
    ul.append(li);
  });
  list.append(ul);
  const order=section(panel,"購入量");
  const estimate=procurement(current(),rows);
  if(derived()){
    order.append(el("p","この作品の購入量は未計算です。"));
    row(order,button("制作メモを書き出す",()=>exportMaking(rows,estimate)));
    return;
  }
  order.append(el("p",estimate.scaleMissing?"未計算。mm尺度・余長・材料の販売単位を入力してください。":
    "入力値による試算です。実際の販売色、切りしろと余長は制作前に確認してください。"));
  if(estimate.groups.length){
    const list=el("ul","","readout");
    for(const g of estimate.groups)list.append(el("li",g.profile.label+"／"+g.color+"　"+g.stockPieces+"本分・"+g.packs+"包装（"+g.cuts+"本切出し）"));
    order.append(list);
  }
  if(estimate.missing>0)order.append(el("p","余長や販売情報が未入力の水引 "+estimate.missing+"本は試算外。"));
  if(estimate.tooLong>0)order.append(el("p","販売長に納まらない水引 "+estimate.tooLong+"本は要調整。"));
  const chosen=selected();
  const profile=current().stock[chosen[0]];
  const name=input("text",profile?.label??"",{maxLength:100,placeholder:"材料名"});
  const lengths=el("div","","field-set");
  const sale=input("number",profile?.length??"",{min:1,max:10000,step:.1});
  const pack=input("number",profile?.pack??1,{min:1,max:10000,step:1});
  const kerf=input("number",profile?.kerf??0,{min:0,step:.1});
  lengths.append(field("販売長（mm）",sale),field("1包装の本数",pack),field("切りしろ（mm）",kerf));
  order.append(field("購入する材料名",name),lengths);
  row(order,button("販売単位を適用",()=>commit(()=>assignStock(current(),chosen,{label:name.value,length:Number(sale.value),
    pack:Number(pack.value),kerf:Number(kerf.value)}),"販売条件を反映しました。"),{disabled:!chosen.length}),
    button("90cm×50本の例を適用",()=>commit(()=>assignStock(current(),chosen,stockExample),"製品例の販売長と包装本数を割り当てました。"),{disabled:!chosen.length}),
    button("割当を解除",()=>commit(()=>assignStock(current(),chosen,null),"販売条件の割当を解除しました。"),{disabled:!profile}));
  const cite=el("a","販売例の出典");cite.href=stockExample.source;cite.target="_blank";cite.rel="noreferrer";order.append(cite);
  row(order,button("制作メモを書き出す",()=>exportMaking(rows,estimate)));
}

function renderPanel(restoreFocus=false){
  const active=document.activeElement;
  const keyFor=b=>b.dataset.key||b.getAttribute("aria-label")||b.textContent;
  const key=restoreFocus&&panel.contains(active)&&active.tagName==="BUTTON"?keyFor(active):null;
  panel.replaceChildren();
  if(state.mode==="compare"){
    const saved=variants[state.variant];
    panel.append(el("h2","現在案と保存案"));
    const summary=section(panel,"構成の差");
    summary.append(el("p","水引　現在 "+model().strands.length+" 本／保存 "+secondary.strands.length+" 本"),
      el("p","部品　現在 "+current().design.scene.instances.length+" 点／保存 "+saved.design.scene.instances.length+" 点"));
    return;
  }
  if(derived())panel.append(el("p",derivedBundleNotice));
  ({cord:renderCord,parts:renderParts,check:renderInspection,make:renderMaking})[state.panel]();
  if(key) [...panel.querySelectorAll("button")].find(b=>!b.disabled&&keyFor(b)===key)?.focus({preventScroll:true});
}
function renderOutline(){
  const list=$("outline-list"), active=document.activeElement?.dataset?.key;
  const query=$("outline-filter").value.trim().normalize("NFKC").toLowerCase();
  const parts=state.outline==="parts";
  const items=parts?partChoices():model().strands.map(({id},i)=>[id,"水引 "+(i+1)]);
  pressed($("outline-parts"),parts);pressed($("outline-cords"),!parts);
  list.replaceChildren(...items.filter(([id,label])=>(label+" "+id).normalize("NFKC").toLowerCase().includes(query))
    .map(([id,label])=>button(label,()=>{
      clearTool();
      if(parts){
        state.part=id;state.selected=new Set(targetsFor(id));openPanel("parts");
      }else toggleId(id);
    },{name:"一覧 "+label,key:"outline-"+id,active:parts?idPart()===id:state.selected.has(id)})));
  if(!list.childElementCount)list.append(el("p",query?"一致する項目がありません。":"追加した部品や水引が表示されます。"));
  if(active?.startsWith("outline-"))[...list.children].find(b=>b.dataset.key===active)?.focus({preventScroll:true});
}
function drawPull(pull,offset){
  const guides=$("pull-preview");
  guides.toggleAttribute("hidden",!pull);
  if(!pull)return;
  while(guides.childElementCount<pull.plans.length)guides.append(document.createElementNS("http://www.w3.org/2000/svg","polyline"));
  while(guides.childElementCount>pull.plans.length)guides.lastElementChild.remove();
  pull.plans.forEach((plan,i)=>{
    const strand=model().strands.find(cord=>cord.id===plan.cord), line=guides.children[i];
    const points=pullPreview(plan,offset,strand);
    line.setAttribute("points",points.map(point=>view.screen(point).join(",")).join(" "));
    line.setAttribute("stroke",strand.color);
    line.setAttribute("stroke-width",Math.max(1.5,strand.radius*2/pull.unitsPerPixel));
  });
}
function activePullGrips(renderer,scale){
  if(!canEditCanvas()||state.crossing||(state.tool&&state.tool!=="bend")||derived()||state.selected.size!==1)return [[],[]];
  const [id]=selected(), center=renderer.screen(toolCenter());
  const rim=loopGrips(current(),id).filter(grip=>{
    const [x,y]=renderer.screen(grip.world);
    return Math.hypot(x-center[0],y-center[1])>=30&&
      (!scale||Math.hypot(x-scale.position[0],y-scale.position[1])>=32);
  });
  return [freeEnds(current(),id),rim];
}
function drawPullGrips(id,grips){
  const guides=$(id), bend=state.preview?.bend;
  guides.toggleAttribute("hidden",!grips.length);
  for(const [i,marker] of [...guides.children].entries()){
    const grip=grips[i];
    marker.toggleAttribute("hidden",!grip);
    if(!grip)continue;
    const follows=bend?.endpoint===grip.endpoint&&bend?.loop===grip.loop&&bend?.segment===grip.segment&&
      bend.instance===grip.instance&&bend.path===grip.path;
    const point=follows?grip.world.map((v,k)=>v+state.preview.offset[k]):grip.world;
    const [x,y]=view.screen(point);
    marker.setAttribute("cx",x);marker.setAttribute("cy",y);
  }
}
function drawSoon(){
  if(pendingFrame)return;
  pendingFrame=requestAnimationFrame(()=>{
    pendingFrame=0;
    const editing=state.mode==="edit"&&state.panel!=="make";
    view.draw(camera,{selected:selected(),observe:!editing,preview:state.preview});
    if(state.points){
      const markers=$("path-points");
      while(markers.childElementCount<state.points.length)markers.append(el("span"));
      while(markers.childElementCount>state.points.length)markers.lastElementChild.remove();
      const guide=[];
      state.points.forEach((point,i)=>{
        const [x,y]=view.screen(point), marker=markers.children[i];
        marker.style.left=x+"px";marker.style.top=y+"px";
        guide.push(x+","+y);
      });
      $("path-guide").setAttribute("points",guide.join(" "));
    }
    const marker=$("structure-marker");
    marker.hidden=!state.structurePoint||state.panel!=="check"||state.mode==="compare";
    if(!marker.hidden){
      const [x,y]=view.screen(state.structurePoint);
      marker.style.left=x+"px";marker.style.top=y+"px";
    }
    const crossing=state.crossing;
    drawCrossingGrips(crossing);
    const transformMarker=$("transform-marker");
    const bendGuide=$("bend-guide"), bendTargets=$("bend-targets"), bend=state.preview?.bend, pull=state.preview?.pull;
    drawPull(pull,state.preview?.offset);
    const grip=editing?scaleGrip(view):null;
    const [ends,rim]=activePullGrips(view,grip);
    drawPullGrips("free-end-grips",ends);
    drawPullGrips("loop-grips",rim);
    const lockMarker=$("bend-lock-marker");
    lockMarker.hidden=state.tool!=="bend"||!state.bendLock;
    if(!lockMarker.hidden){
      const [x,y]=view.screen(state.bendLock.point);
      lockMarker.style.left=x+"px";lockMarker.style.top=y+"px";
    }
    bendGuide.toggleAttribute("hidden",!bend||Boolean(pull));
    bendTargets.toggleAttribute("hidden",!bend?.others.length||Boolean(pull));
    const count=state.selected.size;
    const activeCrossing=crossing?.hits?.[crossing.index];
    const label=crossing?(activeCrossing?crossingOverName(activeCrossing):""):state.tool?{move:partName(idPart()),scale:"外側のハンドルを引く",rotate:"中心の周囲をドラッグ",
      bend:count>1?count+"本 · "+(bend?partName(bend.instance):"縁を引く"):ends.length?"縁や端を引く":"水引をつかんで引く"}[state.tool]:
      count>1?count+"本":"";
    if($("selection-label").textContent!==label)$("selection-label").textContent=label;
    transformMarker.hidden=state.tool==="scale"||Boolean(state.preview?.scale)||Boolean(bend?.endpoint||bend?.loop)||
      (!state.preview?.cursor&&(!state.tool||state.tool==="bend"));
    if(!transformMarker.hidden){
      let anchor=state.preview?.cursor??view.screen(toolCenter());
      if(bend){
        const offset=state.preview.offset;
        const tips=[bend.world,...bend.others.map(target=>target.point)].map(point=>({from:view.screen(point),
          to:view.screen(point.map((v,i)=>v+offset[i]))}));
        anchor=tips[0].to;
        if(!pull)bendGuide.setAttribute("d",tips.map(({from,to})=>`M${from.join(",")} L${to.join(",")}`).join(" "));
        bendTargets.setAttribute("d",tips.slice(1).map(({to:[x,y]})=>`M${x},${y-5} l5,5 -5,5 -5,-5 Z`).join(" "));
      }
      transformMarker.style.left=anchor[0]+"px";
      transformMarker.style.top=anchor[1]+"px";
    }
    const handle=$("move-handle");
    const handlePart=editing?moveHandlePart():null;
    handle.hidden=!handlePart||Boolean(state.tool||state.preview||state.points||crossing);
    if(!handle.hidden){
      const [x,y]=view.screen(toolCenter(handlePart));
      handle.style.left=x+"px";
      handle.style.top=y+"px";
    }
    const scaleHandle=$("scale-handle");
    scaleHandle.hidden=!grip;
    if(grip){
      const factor=state.preview?.scale??1;
      const [x,y]=grip.position.map((v,i)=>grip.anchor[i]+(v-grip.anchor[i])*factor);
      scaleHandle.style.left=x+"px";scaleHandle.style.top=y+"px";
    }
    if(secondary)secondView.draw(camera,{observe:true});
    $("view-angle").textContent=Math.round((camera.angles[0]+360)%360)+"° / "+Math.round(camera.angles[1])+"°";
    $("zoom").textContent=Math.round(camera.zoom*100)+"%";
    clearTimeout(viewportTimer);
    viewportTimer=setTimeout(flushViewport,180);
  });
}
function refreshGeometry(reframe=false){
  secondary=state.mode==="compare"&&variants[state.variant]?validateWorkspace(variants[state.variant]).model:null;
  if(reframe){camera.zoom=1;camera.pan=[0,0];}
  if(!editBounds||reframe)editBounds=combinedBounds(model());
  workspaceFrames.set(current(),editBounds);
  bounds=secondary?combinedBounds(model(),secondary):editBounds;
  view.setGeometry(model(),bounds);
  if(secondary)secondView.setGeometry(secondary,bounds);
  drawSoon();
}
function renderChrome(){
  $("title").textContent=current().title;
  for(const mode of ["edit","orbit","compare"])pressed($(mode),state.mode===mode);
  for(const b of $("tabs").querySelectorAll("[data-panel]"))pressed(b,b.dataset.panel===state.panel);
  const checkTab=$("tabs").querySelector('[data-panel="check"]');
  const needsCheck=history.current.compiled.report.geometryStatus==="issues";
  checkTab.toggleAttribute("data-needs-check",needsCheck);
  checkTab.setAttribute("aria-label",needsCheck?"検査（要確認あり）":"検査");
  $("inspector").dataset.expanded=String(state.inspector||state.mode==="compare");
  document.body.classList.toggle("focus-workspace",state.focused);
  pressed($("focus-view"),state.focused);
  $("close-inspector").hidden=!state.inspector;
  $("canvas-actions").hidden=!canEditCanvas();
  $("empty-stage").hidden=Boolean(model().strands.length||state.points||state.mode!=="edit");
  for(const tool of shapeTools){
    const control=$("tool-"+tool);
    pressed(control,state.tool===tool);
    const applies=tool==="bend"?!derived()&&(state.selected.size?curveScopes(current(),selected()).length:model().strands.length):
      editablePart()&&(tool!=="scale"||resizable(current(),idPart()));
    control.hidden=!applies;
    control.disabled=state.busy||!applies;
  }
  $("tool-color").disabled=!selected().length||state.busy;
  $("tool-color").hidden=!selected().length;
  $("tool-clear").disabled=(!selected().length&&!state.tool)||state.busy;
  $("tool-clear").hidden=Boolean(state.crossing)||!selected().length&&!state.tool;
  $("pick-crossing").hidden=Boolean(state.crossing)||state.selected.size!==2||derived();
  $("pick-crossing").disabled=state.busy;
  const activeCrossing=state.crossing?.hits?.[state.crossing.index];
  $("nearby-crossings").hidden=state.crossing?.nearby==null;
  $("confirm-crossing").hidden=!activeCrossing||state.crossing.nearby!=null;
  $("confirm-crossing").textContent=activeCrossing?.id?"上下を反転":"交差を登録";
  $("confirm-crossing").disabled=state.busy;
  $("cancel-crossing").hidden=!state.crossing;
  $("cancel-crossing").disabled=state.busy;
  $("tool-loop").disabled=state.busy||derived();
  $("tool-path").disabled=state.busy||derived();
  const picks=$("tool-picks");
  picks.hidden=Boolean(state.crossing)||state.pickCandidates.length<2;
  picks.disabled=state.busy;
  picks.querySelector(".icon-label").textContent=state.pickCandidates.length+"候補";
  picks.setAttribute("aria-label","重なった水引を選ぶ（"+state.pickCandidates.length+"候補）");
  const canUndo=!state.busy&&state.mode!=="compare"&&(state.points?state.points.length>0:history.canUndo);
  const canRedo=!state.busy&&state.mode!=="compare"&&(state.points?state.redoPoints.length>0:history.canRedo);
  $("undo").disabled=!canUndo;
  $("redo").disabled=!canRedo;
  $("undo").setAttribute("aria-label",state.points?"直前の点を戻す":"元に戻す");
  $("redo").setAttribute("aria-label",state.points?"点を戻し直す":"やり直す");
  $("path-undo").disabled=!state.points||!canUndo;
  $("path-redo").disabled=!state.points||!canRedo;
  $("compare").disabled=state.busy||!variants.length;
  $("rename").disabled=state.busy||state.mode==="compare";
  $("save-variant").disabled=state.busy||state.mode==="compare"||Boolean(state.points);
  $("open").disabled=state.busy;
  const comparing=state.mode==="compare";
  $("surfaces").classList.toggle("comparing",comparing&&state.comparison==="pair");
  $("primary-stage").hidden=comparing&&state.comparison==="saved";
  $("comparison-stage").hidden=!comparing||state.comparison==="current";
  for(const layout of ["pair","current","saved"])pressed($("compare-"+layout),state.comparison===layout);
  $("tabs").hidden=state.mode==="compare";
  $("primary-stage").classList.toggle("observe",state.mode!=="edit"||state.panel==="make");
  $("comparison-stage").classList.add("observe");
  $("variant-bar").hidden=state.mode!=="compare";
  $("drawing-bar").hidden=state.points===null;
  $("finish-path").disabled=state.busy||!state.points||state.points.length<2;
  $("view-help").textContent=state.points?"表示面を押して点を置く。2点以上で追加できます。":
    state.mode==="compare"?"同じ角度・倍率で比較。ドラッグで両方を回転。":
      state.mode==="orbit"||state.panel==="make"?"ドラッグで回転。方向キーでも操作できます。":
        "水引をドラッグで移動。空白をドラッグで回転。";
  stage.tabIndex=0;
}
function render(){renderChrome();renderPanel(true);renderOutline();drawSoon();}
function setMode(mode){
  if(state.busy||mode===state.mode)return;
  if(state.points){say("描画中の経路を追加するか取り消してから、表示を切り替えてください。");return;}
  state.mode=mode;
  if(mode==="compare")state.focused=false;
  clearTool();
  cancelPath();
  if(mode==="compare") {
    const s=$("variant");
    s.replaceChildren(...variants.map((v,i)=>{const o=el("option","案 "+(i+1)+" · "+v.title);o.value=i;return o;}));
    s.value=String(state.variant);
    $("comparison-caption").textContent="保存案 "+(state.variant+1);
  }
  refreshGeometry();render();
}
function download(filename,data,type="application/json"){
  const url=URL.createObjectURL(new Blob([data],{type}));
  const a=el("a");a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportWorkspace(){
  const workspace=current();
  download(exportFilename(workspace.title,".json"),serialize(workspace));
}
function exportMaking(rows,estimate){
  const purchase=estimate.groups.map(g=>g.profile.label+"／"+g.color+" "+g.stockPieces+"本・"+g.packs+"包装（試算）");
  const text=[current().title,"単位 "+units(),"水引, 経路長, 入力した余長, 切り出し長, 端の数",
    ...rows.map((m,i)=>[i+1,fmt(m.path),m.extra??"未入力",m.cut===null?"未計算":fmt(m.cut),m.ends].join(" / ")),
    "購入量",...purchase,estimate.scaleMissing?"尺度が未設定。":"未入力 "+estimate.missing+"本、販売長に納まらない "+estimate.tooLong+"本。",
    "購入量は入力値で試算。固定強度は未確認。"].join("\n");
  download(exportFilename(current().title,"-制作メモ.txt"),text,"text/plain;charset=utf-8");
}
function startPath(){
  if(state.mode!=="edit")setMode("edit");
  if(state.points)return;
  clearTool();
  state.points=[];
  state.redoPoints=[];
  state.inspector=false;
  camera.angles=[0,0];camera.zoom=1;camera.pan=[0,0];render();
}
function cancelPath(){
  state.points=null;state.redoPoints=[];
  $("path-points").replaceChildren();$("path-guide").removeAttribute("points");
}
function discardDrawing(){
  cancelPath();say("");render();
}
function appendPoint(point){
  if(state.points.length===128){say("この経路に置ける点は128個までです。",true);return;}
  state.points.push(point);
  state.redoPoints=[];
  updateDrawing();
}
function updateDrawing(){
  if($("point-count"))$("point-count").textContent=state.points.length+" 点";
  renderChrome();drawSoon();
}
function toolCenter(part=idPart()){
  const ids=new Set(targetsFor(part));
  const target=model().strands.filter(cord=>ids.has(cord.id));
  return target.length?combinedBounds({strands:target}).origin:bounds.origin;
}
function scaleGrip(renderer){
  if(!canEditCanvas()||state.crossing||(state.tool&&state.tool!=="scale")||!editablePart()||!resizable(current(),idPart()))return null;
  const ids=new Set(targetsFor(idPart()));
  const strands=model().strands.filter(cord=>ids.has(cord.id));
  if(state.tool!=="scale"&&!strands.some(cord=>state.selected.has(cord.id)&&cord.closed))return null;
  const pivot=toolCenter(),anchor=renderer.screen(pivot);
  let position=anchor;
  for(const strand of strands)for(const point of strand.points){
    const projected=renderer.screen(point);
    if(projected[0]>position[0])position=projected;
  }
  if(position[0]-anchor[0]<16)return null;
  return {pivot,anchor,position};
}
function showBendLock(lock){
  if(state.bendLock===lock)return;
  state.bendLock=lock;
  say(lock.kind+"です。少しずらしてください。",true);
  drawSoon();
}
function setupSurface(canvas, getRenderer, comparison){
  const eligible=context=>!comparison&&canEditCanvas()&&context.workspace===current()&&
    context.generation===gestureGeneration&&(context.direct?!state.tool:context.tool===state.tool&&context.part===idPart());
  captureSurface(canvas,{
    available:()=>!state.busy,
    start(origin,type){
      const editing=!comparison&&canEditCanvas()&&!state.crossing;
      const tolerance=type==="touch"?24:15;
      const renderer=getRenderer();
      const grip=editing?scaleGrip(renderer):null;
      const scaleHit=grip&&Math.hypot(...grip.position.map((v,i)=>v-origin[i]))<22;
      function nearestGrip(grips){
        let nearest=null, distance=type==="touch"?22:11;
        for(const tip of grips){
          const gap=Math.hypot(...renderer.screen(tip.world).map((v,i)=>v-origin[i]));
          if(gap<distance){nearest=tip;distance=gap;}
        }
        return nearest;
      }
      let pullGrip=editing?nearestGrip(activePullGrips(renderer,grip).flat()):null;
      const picked=pullGrip?.cord??(editing?renderer.pick(...origin,tolerance,selected())[0]:null);
      const hit=current().design.scene.cords.find(cord=>cord.id===picked)?.route[0]?.instance;
      const handlePart=editing?moveHandlePart():null;
      const overHandle=handlePart&&Math.hypot(...getRenderer().screen(toolCenter(handlePart)).map((v,i)=>v-origin[i]))<23;
      const candidate=overHandle?handlePart:hit;
      const directPull=pullGrip&&!state.tool&&!scaleHit;
      const direct=editing&&!state.tool&&(directPull||scaleHit||(!derived()&&candidate&&movable(current(),candidate)));
      const blocked=editing&&!state.tool&&picked&&!direct;
      const tool=editing?(state.tool||(scaleHit?"scale":directPull?"bend":direct?"move":null)):null;
      const part=tool==="move"&&direct?candidate:idPart();
      const selectOnPull=tool==="bend"&&!state.selected.size&&picked;
      const bendIds=selectOnPull?[picked]:selected();
      if(selectOnPull)pullGrip=nearestGrip(freeEnds(current(),picked));
      const bend=tool==="bend"?pullGrip??pickCurve(curvePaths(current(),bendIds,picked),renderer.screen,origin,tolerance):null;
      let lock=null;
      let pull=null;
      if(bend){
        bend.others=pullGrip?[]:bendAnchors(current(),bendIds,bend,picked);
        const onPlane=getRenderer().onViewPlane;
        const a=onPlane(...origin), b=onPlane(origin[0]+(type==="touch"?10:6),origin[1]);
        const lockRange=Math.hypot(...b.map((v,i)=>v-a[i]));
        if(!pullGrip)lock=nearbyBendLock(model(),[{cord:picked,point:bend.world},...bend.others],lockRange);
        if(!lock){
          const unitsPerPixel=lockRange/(type==="touch"?10:6);
          const plans=planPulls(current(),bendIds,picked,bend,unitsPerPixel*76,history.current.compiled.report.subdivisions);
          if(plans)pull={plans,unitsPerPixel};
        }
      }
      const pivot=bend?.world??(tool&&tool!=="bend"?toolCenter(part):null);
      return {tool,bend,lock,pull,pivot,anchor:pivot?getRenderer().screen(pivot):null,workspace:current(),part,direct,picked,blocked,scaleHit,selectOnPull,
        generation:gestureGeneration};
    },
    drag({origin,last,context},at){
      const {tool,bend,lock,pull,pivot,anchor,part}=context;
      if(tool&&!eligible(context))return;
      if(lock){showBendLock(lock);return;}
      if(tool){
        if((tool==="bend"&&(!bend||((bend.endpoint||bend.loop)&&!pull)))||(tool==="scale"&&!context.scaleHit&&(!context.picked||!targetsFor(part).includes(context.picked))))return;
        const delta=dragTransform(tool,origin,at,getRenderer().onViewPlane,anchor);
        const ids=new Set(tool==="bend"?[]:targetsFor(part));
        if(delta){
          if(bend&&!state.preview){state.bendLock=null;say("");}
          state.preview={...delta,ids,pivot,cursor:at,bend,pull};
        }
      }else if(!state.points&&!context.blocked&&!state.crossing)turn(camera,at[0]-last[0],at[1]-last[1]);
      drawSoon();
    },
    end({moved,type,context},[x,y]){
      if((context.scaleHit||context.bend?.endpoint||context.bend?.loop)&&!moved&&!context.selectOnPull)return;
      if(context.lock&&eligible(context)){showBendLock(context.lock);return;}
      if(moved&&context.tool&&state.preview&&eligible(context)){
        const {tool,pivot,part,direct,picked}=context;
        if(direct&&tool==="move"){
          state.part=part;
          if(picked&&!state.selected.has(picked))state.selected=new Set([picked]);
        }
        if(context.selectOnPull)selectId(picked);
        finishTransform(tool,pivot);return;
      }
      if(moved&&context.tool==="bend"&&!context.bend&&eligible(context)){
        say(state.selected.size?"選んだ水引に触れてから引いてください。":"水引に触れてから引いてください。");
        return;
      }
      if(moved&&context.blocked&&eligible(context)){
        if(!state.selected.has(context.picked))toggleId(context.picked);
        say(derived()?"この生成束は移動できません。":"この水引は複数の部品に続くため、単独では移動できません。",true);
        return;
      }
      if(moved||comparison||state.mode!=="edit")return;
      if(state.points){
        const point=getRenderer().onViewPlane(x,y);
        if(point)appendPoint(point);
        return;
      }
      if(state.crossing?.nearby!=null){state.crossing.nearby=null;renderChrome();return;}
      if(state.panel==="make"||state.crossing)return;
      if(context.selectOnPull&&eligible(context)){selectId(context.picked);render();return;}
      const ids=getRenderer().pick(x,y,type==="touch"?24:15);
      const [id]=ids;
      if(id){
        if(state.panel!=="check")state.panel="cord";
        toggleId(id,ids);
      }else if(state.pickCandidates.length){
        state.pickCandidates=[];renderChrome();
      }
    },
    pinch(motion){moveViewport(camera,bounds,canvas.clientWidth,canvas.clientHeight,motion);drawSoon();},
    cancel(){state.preview=null;drawSoon();}
  });
  canvas.addEventListener("wheel",event=>{
    if(event.ctrlKey||event.metaKey||state.tool||state.points)return;
    event.preventDefault();
    const rect=canvas.getBoundingClientRect(), at=[event.clientX-rect.left,event.clientY-rect.top];
    moveViewport(camera,bounds,canvas.clientWidth,canvas.clientHeight,
      {from:at,to:at,factor:Math.exp(Math.max(-1,Math.min(1,-event.deltaY*.003)))});
    drawSoon();
  },{passive:false});
  canvas.addEventListener("keydown",e=>{
    const delta={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];
    if(delta&&!state.tool&&!state.points&&!state.crossing){e.preventDefault();turn(camera,...delta);drawSoon();}
  });
}
async function finishTransform(tool,pivot){
  const {offset,rotation,bend,scale,pull}=state.preview;
  const part=idPart();
  if(tool==="bend"){
    const build=pull?()=>applyPulls(current(),pull.plans,offset):
      ()=>checkModel("sculpt",current(),selected(),bend.instance,offset,bend.position,bend.parameter);
    const applied=await commit(build,pull?"形を調整しました。":"曲げを反映しました。");
    if(applied&&bend.loop)keepLoopInView(part);
    return;
  }
  state.tool=null;
  if(tool==="scale"){
    const applied=await commit(()=>resizePart(current(),part,pivot,scale),"輪・部品の大きさを変更しました。");
    if(applied)keepLoopInView(part);
    return;
  }
  const target=current().design.scene.instances.find(instance=>instance.id===part);
  const displacement=tool==="rotate"?rotateOffset(target.translation,pivot,rotation):offset;
  commit(()=>movePart(current(),part,displacement,rotation),tool==="rotate"?"部品を回転しました。":"部品を移動しました。");
}
function keepLoopInView(part){
  const ids=new Set(targetsFor(part));
  const loops=model().strands.filter(cord=>cord.closed&&ids.has(cord.id)&&state.selected.has(cord.id));
  const width=stage.clientWidth, height=stage.clientHeight;
  const offset=keepVisibleOffset(loops.flatMap(cord=>cord.points.map(view.screen)),width,height,28);
  if(offset.some(Boolean)){
    moveViewport(camera,bounds,width,height,{from:[0,0],to:offset,factor:1});
    drawSoon();
  }
}
function rotateOffset(origin,pivot,degrees){
  const angle=degrees*Math.PI/180, [x,y]=origin.map((v,i)=>v-pivot[i]);
  return [Math.cos(angle)*x-Math.sin(angle)*y-x,Math.sin(angle)*x+Math.cos(angle)*y-y,0];
}

async function start(){
  applyIcons();
  setupCompactProject();
  library=await fetch("./library.json").then(r=>{if(!r.ok)throw new Error("作例の読み込みに失敗しました。");return r.json();});
  library.empty=emptyWorkspace();
  let restored;
  try{
    storageSnapshot=localStorage.getItem(storageKey);
    restored=loadDraft(localStorage);
  }catch{say("保存データを読み込めませんでした。作例を表示します。",true);}
  history=createHistory(restored?.draft??{workspace:library.awaji,compiled:validateWorkspace(library.awaji)});
  variants=restored?.variants??[];
  viewportRevision=restored?.recovered?undefined:restored?.viewportRevision;
  try{
    const viewport=readViewport(sessionStorage,viewportRevision);
    if(viewport){Object.assign(camera,viewport.camera);editBounds=viewport.bounds;}
  }catch{/* The default view remains usable if session storage is disabled. */}
  addEventListener("pagehide",flushViewport);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)flushViewport();});
  reconcile();
  view=createView(stage);secondView=createView(secondStage);
  refreshGeometry();setupSurface(stage,()=>view,false);setupSurface(secondStage,()=>secondView,true);
  new ResizeObserver(drawSoon).observe($("surfaces"));
  for(const mode of ["edit","orbit","compare"])$(mode).onclick=()=>setMode(mode);
  for(const panelButton of $("tabs").querySelectorAll("[data-panel]"))panelButton.onclick=()=>openPanel(panelButton.dataset.panel);
  $("close-inspector").onclick=()=>{state.inspector=false;render();$("tabs").querySelector("[aria-pressed=true]")?.focus();};
  $("tool-color").onclick=openQuickPalette;
  $("tool-picks").onclick=openPickList;
  $("pick-crossing").onclick=()=>startCrossingPick();
  $("cancel-crossing").onclick=closeCrossingPick;
  $("confirm-crossing").onclick=async()=>{
    const choice=state.crossing, entry=choice?.hits?.[choice.index];
    if(!entry||choice.workspace!==current())return;
    if(entry.id){
      if(await flipCrossing(entry.id))await startCrossingPick(entry.id);
    }else await commit(()=>recordCrossing(current(),entry.hit),"交差を登録しました。");
  };
  $("quick-palette").hidden=typeof $("quick-palette").showPopover!=="function";
  $("quick-picks").hidden=typeof $("quick-picks").showPopover!=="function";
  $("outline-filter").oninput=renderOutline;
  for(const group of ["parts","cords"])$("outline-"+group).onclick=()=>{
    state.outline=group;$("outline-filter").value="";renderOutline();
  };
  $("start-empty").onclick=$("tool-path").onclick=()=>{openPanel("parts");startPath();};
  $("start-library").onclick=()=>openPanel("parts");
  $("tool-clear").onclick=()=>{clearTool();state.pickCandidates=[];state.selected.clear();render();};
  for(const tool of shapeTools)$("tool-"+tool).onclick=()=>chooseTool(tool);
  $("tool-loop").onclick=insertLoop;
  $("undo").onclick=()=>restore("undo");$("redo").onclick=()=>restore("redo");
  $("path-undo").onclick=()=>restore("undo");$("path-redo").onclick=()=>restore("redo");
  for(const [id,angle] of [["front",0],["side",90],["back",180]])$(id).onclick=()=>{
    if(state.crossing)closeCrossingPick();
    camera.angles=[angle,0];renderChrome();drawSoon();
  };
  $("zoom-in").onclick=()=>{zoomBy(camera,1.2);drawSoon();};
  $("zoom-out").onclick=()=>{zoomBy(camera,1/1.2);drawSoon();};
  $("zoom").onclick=()=>refreshGeometry(true);
  $("focus-view").onclick=()=>{state.focused=!state.focused;render();};
  $("open").onclick=()=>{
    if(state.points){say(finishDrawingMessage,true);return;}
    $("import-file").click();
  };
  $("import-file").onchange=()=>{
    const [file]=$("import-file").files;$("import-file").value="";
    if(!file)return;
    if(file.size>maxImportBytes){say("読み込めるファイルは12 MBまでです。",true);return;}
    commit(async()=>{
      const text=await file.text().catch(()=>{throw new Error("作品ファイルを読み取れません。");});
      return readWorkspace(text);
    },"作品を読み込みました。",{openingFile:true});
  };
  $("export").onclick=$("export-unsaved").onclick=exportWorkspace;
  $("reload-draft").onclick=()=>{
    checkForNewerDraft();
    if(draftChange!=="updated"||state.busy||state.unsaved)return;
    if(state.points){say(finishDrawingMessage,true);return;}
    location.reload();
  };
  addEventListener("storage",event=>{
    if(event.key===storageKey||event.key===null)checkForNewerDraft();
  });
  document.addEventListener("visibilitychange",()=>{
    if(document.visibilityState==="visible")checkForNewerDraft();
  });
  checkForNewerDraft();
  $("rename").onclick=()=>{$("name-input").value=current().title;$("name-dialog").returnValue="";$("name-dialog").showModal();};
  $("name-dialog").onclose=()=>{
    if($("name-dialog").returnValue==="apply")commit(()=>({...current(),title:$("name-input").value.trim()}),"作品名を変更しました。",{allowDerived:true});
  };
  $("save-variant").onclick=()=>{
    if(state.busy)return;
    if(variants.length>=4){say("比較案は4件まで。現在案は作品ファイルに書き出せます。",true);return;}
    variants.push(structuredClone(current()));state.variant=variants.length-1;
    say("現在の作品を比較案 "+variants.length+" に保存しました。");persist();render();
  };
  $("variant").onchange=()=>{
    state.variant=Number($("variant").value);$("comparison-caption").textContent="保存案 "+(state.variant+1);refreshGeometry();renderPanel();
  };
  for(const layout of ["pair","current","saved"])$("compare-"+layout).onclick=()=>{
    state.comparison=layout;renderChrome();drawSoon();
  };
  $("finish-path").onclick=async()=>{
    const points=state.points;
    if(points&&await commit(()=>addPath(current(),points).workspace,"独立した水引の経路を追加しました。",{allowDrawing:true})){cancelPath();render();}
  };
  $("cancel-path").onclick=discardDrawing;
  window.addEventListener("keydown",e=>{
    if(e.target.closest?.("input,textarea,select,dialog"))return;
    if(e.key==="Escape"&&!$("project-menu-trigger").hidden&&$("project-menu").matches(":popover-open"))return;
    if(e.key==="Escape"&&state.crossing){
      if(state.crossing.nearby!=null){
        const anchor=state.crossing.nearby;
        state.crossing.nearby=null;
        renderChrome();
        $("crossing-grips").children[anchor]?.focus({preventScroll:true});
      }else closeCrossingPick();
      return;
    }
    if(e.key==="Escape"&&state.points){discardDrawing();return;}
    if(e.key==="Escape"&&(state.tool||state.preview)){clearTool();render();return;}
    if(e.key==="Escape"&&state.focused){state.focused=false;render();$("focus-view").focus();return;}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"){e.preventDefault();restore(e.shiftKey?"redo":"undo");}
  });
  for(const canvas of [stage,secondStage]){
    canvas.addEventListener("webglcontextlost",e=>{
      e.preventDefault();clearTool();
      say("3D表示を復旧しています。作品は書き出せます。",true);
    });
    canvas.addEventListener("webglcontextrestored",()=>{
      try{
        if(canvas===stage)view=createView(canvas);
        else secondView=createView(canvas);
        refreshGeometry();render();say("3D表示が復旧しました。");
      }catch{say("3D表示を復旧できません。作品を書き出してから開き直してください。",true);}
    });
  }
  if($("status").textContent==="作品を開いています。")say(restored?.recovered?"破損前の下書きを復元しました。バージョンを確認してください。":
    restored?"下書きを復元しました。":"あわじ結びを開きました。");
  render();
  document.documentElement.dataset.ready="true";
}
start().catch(error=>say(error.message,true));
setupPwa({install:$("app-install"),update:$("app-update"),dialog:$("install-dialog"),
  beforeUpdate:()=>{
    if(!history||state.busy){say("検査が終わってから更新できます。");return false;}
    if(state.points||state.preview){say("現在の操作を確定するか取り消してから更新してください。");return false;}
    if(state.unsaved){say("未保存の変更があります。作品を書き出してから、アプリを閉じて開き直してください。",true);return false;}
    return true;
  },message:text=>say(text,true)});
