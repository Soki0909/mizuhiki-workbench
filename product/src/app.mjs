// 水引工房 controller: one selection model, one commit pipeline, and the
// canvas interaction contract. Panels live in ui/inspector.mjs.
import {palette,serialize,readWorkspace,validateWorkspace,maxImportBytes,recolor,movable,resizePart,resizable,
  addPath,addLoop,duplicatePart,removePart,placementOf,curveScopes,curvePaths,bendAnchors,nearbyBendLock,
  derivedBundleNotice,hasDerivedBundles,emptyWorkspace,attachedParts,attachParts,attachStyles,detachPart,moveParts} from "./domain.mjs";
import {createHistory} from "./history.mjs";
import {loadDraft,saveDraft,storageKey} from "./storage.mjs";
import {legacyWork,workStorage,readStudio,updateStudio,studioKey} from "./studio/store.mjs";
import {createAtmosphere} from "./studio/atmosphere.mjs";
import {sealOf} from "./studio/color.mjs";
import {showGround} from "./studio/ground.mjs";
import {toneGrid} from "./ui/tones.mjs";
import {createView,createCamera,turn,zoomBy,combinedBounds,moveViewport,keepVisibleOffset,groupCrossingPoints,pickCurve} from "./view.mjs";
import {registeredCrossing,recordCrossing} from "./structure.mjs";
import {placeAsset} from "./assets.mjs";
import {createModelWorker} from "./worker-client.mjs";
import {strandState,offsetStrands,bundleOf,knotBundles,cornerState,roundCorners} from "./strands.mjs";
import {curveState,setCurve,setHandle,setSmooth,insertNode,removeNode,moveNode,toLocal,curveGuide,nearestOnCurve,previewLanes} from "./curve.mjs";
import {knotLabel} from "./knots.mjs";
import {setupPwa} from "./pwa.mjs";
import {captureSurface,dragTransform,nearestHandle} from "./gestures.mjs";
import {applyIcons} from "./icons.mjs";
import {setupTips} from "./ui/tips.mjs";
import {readViewport,rememberViewport} from "./viewport-storage.mjs";
import {exportFilename} from "./export-name.mjs";
import {freeEnds,loopGrips,planPulls,pullPreview,applyPulls,bendShapes,bendReach} from "./shape-pull.mjs";
import {$,el,button,pressed,swatch} from "./ui/dom.mjs";
import {renderDesign,renderCheck,renderMake,renderTree,renderAdd,cordLabel,stepper} from "./ui/inspector.mjs";
import {createGizmo} from "./ui/gizmo.mjs";
import {createSheet} from "./ui/sheet.mjs";
import {anchorPopover,place} from "./ui/menus.mjs";

// Opened from the colour screen, the address names one work; otherwise this is the original draft.
const workId=new URLSearchParams(location.search).get("work")??legacyWork, store=workStorage(localStorage,workId);
const stage=$("canvas"), secondStage=$("comparison-canvas"), panel=$("panel");
const camera=createCamera();
const checkModel=createModelWorker();
const state={panel:"design",mode:"edit",clean:false,selected:new Set(),variant:0,busy:false,points:null,redoPoints:[],comparison:"pair",
  tool:null,preview:null,crossing:null,unsaved:false,pickCandidates:[],multi:false,structurePoint:null,sheetView:null,outline:"tree",addCount:3,single:false,lastPick:null,
  bendShape:"standard",lastPull:null,attachFrom:null,lastRound:null,nodeEdit:null,attachStyle:"touch",lastAttach:null};
let library, history, view, secondView, variants=[], secondary=null, bounds, editBounds, pendingFrame=0, gizmo, sheet;
const workspaceFrames=new WeakMap();
let storageSnapshot, draftChange=null, saveQueue=Promise.resolve(), saveGeneration=0, viewportRevision, viewportTimer=0, toastTimer=0;
let gestureGeneration=0, sheetShift=null;
const selected=()=>[...state.selected];
const current=()=>history.current.workspace;
const compiled=()=>history.current.compiled;
const model=()=>compiled().model;
const derived=()=>hasDerivedBundles(current());
const units=()=>current().design.scene.units==="mm"?"mm":"設計単位";
const formatNumber=new Intl.NumberFormat("ja",{maximumFractionDigits:1});
const fmt=n=>formatNumber.format(n);
const partName=id=>current().names[id]??id;
const partChoices=()=>current().design.scene.instances.map(x=>[x.id,partName(x.id)]);
const targetsFor=id=>current().design.scene.cords.filter(c=>c.route.some(ref=>ref.instance===id)).map(c=>c.id);
/** Cords of a part and of every part fixed to it: they move and turn together. */
const carriedBy=id=>attachedParts(current(),id).flatMap(targetsFor);
const shapeTools=["scale","rotate","bend"];
const canEditCanvas=()=>state.mode==="edit"&&state.panel!=="make"&&!state.points;
const finishDrawingMessage="経路を追加するか、描画を中止してください。";
const compact=()=>sheet?.compact;

/** The placement that every selected cord runs through, or null. */
function activePart(){
  if(!state.selected.size)return null;
  const parts=new Set();
  for(const c of current().design.scene.cords)if(state.selected.has(c.id))for(const r of c.route)parts.add(r.instance);
  return parts.size===1?[...parts][0]:null;
}
function idPart(){
  const instances=current().design.scene.instances;
  return activePart()??(instances.length===1?instances[0].id:null);
}
const editablePart=()=>!derived()&&activePart()!==null&&movable(current(),activePart());
function moveHandlePart(){
  if(editablePart())return activePart();
  if(state.selected.size)return null;
  const instances=current().design.scene.instances;
  return !derived()&&instances.length===1&&movable(current(),instances[0].id)?instances[0].id:null;
}

/** Canvas area not covered by the compact sheet or the bottom dock. */
function visibleArea(){
  const {bottom,right}=sheet?.visible()??{bottom:0,right:0};
  // Measure the dock by size, not position: it may still be sliding with the sheet.
  const canvasBox=stage.getBoundingClientRect(), dock=document.querySelector(".dock");
  const dockSpace=dock.offsetHeight?dock.offsetHeight+24:0;
  return {width:canvasBox.width-right,height:Math.max(120,canvasBox.height-bottom-dockSpace)};
}

/* ---------------- feedback ---------------- */
function say(message,error=false){
  const toast=$("status");
  toast.textContent=message;
  toast.dataset.error=String(error);
  toast.dataset.faded="false";
  clearTimeout(toastTimer);
  if(message)toastTimer=setTimeout(()=>{toast.dataset.faded="true";},error?7000:3200);
}

/* ---------------- persistence ---------------- */
function flushViewport(){
  clearTimeout(viewportTimer);viewportTimer=0;
  if(state.mode==="compare"||state.unsaved||state.points||!viewportRevision)return;
  try{rememberViewport(sessionStorage,viewportRevision,camera,editBounds);}
  catch{/* An optional view may be unavailable even when the draft is saved. */}
}
function renderDraftAvailability(){
  $("reload-draft").hidden=state.unsaved||draftChange!=="updated";
  if(state.unsaved)return;
  const label=$("save-state");
  label.dataset.state=draftChange?"error":"ok";
  if(draftChange)label.textContent=draftChange==="updated"?"別画面で更新":"端末の下書きが削除されました";
  else label.textContent=storageSnapshot===null?"この端末の下書き":"保存済み";
}
function checkForNewerDraft(){
  if(storageSnapshot===undefined)return;
  let snapshot;
  try{snapshot=store.getItem(storageKey);}catch{return;}
  const change=snapshot===storageSnapshot?null:snapshot===null?"removed":"updated";
  if(change===draftChange)return;
  draftChange=change;
  renderDraftAvailability();
}
function persist(){
  const workspace=current(), alternatives=[...variants], generation=++saveGeneration;
  state.unsaved=true;
  $("save-state").textContent="保存中…";
  $("save-state").dataset.state="busy";
  renderDraftAvailability();
  const write=()=>{
    const revision=[...crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,"0")).join("");
    storageSnapshot=saveDraft(store,workspace,alternatives,{expected:storageSnapshot,viewportRevision:revision});
    viewportRevision=revision;
  };
  saveQueue=saveQueue.then(async()=>{
    try{
      if(navigator.locks)await navigator.locks.request(store.key,write);
      else write();
      if(generation!==saveGeneration)return;
      state.unsaved=false;
      draftChange=null;
      renderDraftAvailability();
      $("export-unsaved").hidden=true;
      flushViewport();
    }catch(error){
      if(generation!==saveGeneration)return;
      $("save-state").textContent="未保存";
      $("save-state").dataset.state="error";
      $("export-unsaved").hidden=false;
      say(error.message.includes("別の画面")?"別の画面で下書きが更新されました。この作品は書き出して保管できます。":"端末への保存に失敗しました。上の「書き出す」で作品を保管できます。",true);
    }
  });
  return saveQueue;
}

/* ---------------- commit pipeline ---------------- */
function reconcile(){
  const ids=new Set(model().strands.map(c=>c.id));
  state.selected=new Set(selected().filter(id=>ids.has(id)));
  state.pickCandidates=state.pickCandidates.filter(id=>ids.has(id));
  if(state.pickCandidates.length<2)state.pickCandidates=[];
}
const nextPaint=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
async function commit(build,message,{allowDerived=false,reframe=false,allowDrawing=false,openingFile=false,replace=false}={}){
  if(state.busy||(state.mode==="compare"&&!openingFile))return false;
  if(state.points&&!allowDrawing){say(finishDrawingMessage,true);return false;}
  if(!allowDerived&&!openingFile&&derived()){say(derivedBundleNotice,true);return false;}
  state.busy=true;
  document.documentElement.dataset.busy="true";
  renderChrome();
  await nextPaint();
  try{
    const workspace=await build();
    const started=performance.now();
    const result=await checkModel("inspect",workspace);
    performance.measure("mizuhiki:validate",{start:started,end:performance.now()});
    if(replace)history.replace({workspace,compiled:result});
    else history.commit({workspace,compiled:result});
    if(!replace){state.lastPull=null;state.lastAttach=null;}
    if(openingFile){
      state.mode="edit";
      if(state.panel==="make")state.panel="design";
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
    delete document.documentElement.dataset.busy;
    render();
  }
}
function applyColor(ids,color){
  if(state.busy||state.mode==="compare"||!ids.length)return;
  if(state.points){say(finishDrawingMessage,true);return;}
  try{
    const result=compiled();
    const workspace=recolor(current(),ids,color,result.sources);
    serialize(workspace);
    // Palette changes keep all geometry, anchors, and material measurements.
    const active=new Set(ids);
    history.commit({workspace,compiled:{...result,model:{...result.model,
      strands:result.model.strands.map(c=>active.has(c.id)?{...c,color}:c)}}});
    refreshGeometry();
    say("水引の全経路に色を適用しました。");
    persist();render();
  }catch(error){say(error.message,true);}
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

/* ---------------- selection ---------------- */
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
  state.scope=null;
  state.multi=false;
}
/** Replace the selection; with `additive` (Shift/Ctrl or the + toggle) a single id toggles. */
function select(ids,{additive=false,candidates=[],lead}={}){
  clearTool();
  state.structurePoint=null;
  const adding=additive||state.multi;
  if(!adding)state.selected=new Set(ids);
  else if(ids.every(id=>state.selected.has(id)))for(const id of ids)state.selected.delete(id);
  else for(const id of ids)state.selected.add(id);
  state.lastPick=(lead&&state.selected.has(lead)?lead:ids.find(id=>state.selected.has(id)))??state.lastPick;
  state.pickCandidates=candidates.length>1?candidates:[];
  if(!state.selected.size)state.multi=false;
  render();
}
/** What a tap on a cord selects: its whole bundle, or the one cord with 「1本ずつ」. */
function expand(id){return state.single?[id]:bundleOf(current(),id);}
/** Overlapping hits reduced to one entry per selectable unit, in pick order. */
function distinctPicks(ids){
  const seen=new Set();
  return ids.filter(id=>{const unit=expand(id);if(unit.some(x=>seen.has(x)))return false;unit.forEach(x=>seen.add(x));return true;});
}
/** The one cord whose handles stand for the selection: the cord itself, or the middle lane of one bundle. */
function selectionLead(){
  const ids=selected();
  if(ids.length===1)return ids[0];
  const bundle=bundleOf(current(),ids[0]);
  if(bundle.length!==ids.length||!bundle.every(id=>state.selected.has(id)))return null;
  return bundle[Math.floor((bundle.length-1)/2)];
}
function setSingle(single){
  state.single=single;
  const ids=selected();
  if(ids.length){
    const keep=single?(state.selected.has(state.lastPick)?state.lastPick:selectionLead()??ids[0]):null;
    select(single?[keep]:[...new Set(ids.flatMap(id=>bundleOf(current(),id)))]);
  }else render();
  say(single?"水引を1本ずつ選びます。":"水引を束ごと選びます。");
}
/** Strand ids drawn for a part (legacy generated bundles expand id → id.1, id.2 …). */
function strandsForPart(id){
  const ids=targetsFor(id);
  return model().strands.filter(s=>ids.some(c=>s.id===c||s.id.startsWith(c+"."))).map(s=>s.id);
}
function selectPart(id,options){select(strandsForPart(id),options);}
function clearSelection(){
  resetSelection();
  render();
}
function cyclePick(step){
  const list=state.pickCandidates;
  if(list.length<2)return;
  const at=list.findIndex(id=>state.selected.has(id));
  const next=list[((at<0?0:at)+step+list.length)%list.length];
  for(const id of list)for(const x of expand(id))state.selected.delete(x);
  for(const x of expand(next))state.selected.add(x);
  state.lastPick=next;
  clearTool();render();
}
function cycleCord(step){
  const strands=model().strands;
  if(!strands.length||!canEditCanvas())return;
  const at=strands.findIndex(c=>state.selected.has(c.id));
  // Step past the rest of the selected bundle to the next unit.
  let next=strands[(at+step+strands.length+(at<0&&step<0?1:0))%strands.length];
  for(let i=0;i<strands.length&&state.selected.has(next.id)&&state.selected.size<strands.length;i++)
    next=strands[(strands.indexOf(next)+step+strands.length)%strands.length];
  select(expand(next.id));
  say(cordLabel(ctx,next.id)+" · "+partName(current().design.scene.cords.find(c=>c.id===next.id)?.route[0]?.instance)+"を選択しました。");
}

/* ---------------- actions ---------------- */
function chooseTool(tool){
  if(state.busy)return;
  if(tool===state.tool){clearTool();render();return;}
  clearTool();
  state.tool=tool;
  if(tool==="rotate")camera.angles=[0,0];
  renderChrome();drawSoon();
}
async function insertLoop(count=state.addCount){
  if(!canEditCanvas()||state.busy||derived())return;
  const {width,height}=visibleArea();
  const diameter=Math.min(width,height)*.42;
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
  if(await commit(()=>{
    created=addLoop(current(),center,radius);
    return count>1?offsetStrands(created.workspace,created.instance,count):created.workspace;
  },count>1?count+"本の輪を置きました。四角で大きさ、白い丸で縁の形を変えられます。":"輪を置きました。四角で大きさ、白い丸で縁の形を変えられます。")){
    state.selected=new Set(count>1?strandsForPart(created.instance):[created.cord]);
    clearTool();render();
    if(compact()&&state.sheetView==="add")sheet.close();
  }
}
/** Refit only when the given cords leave the visible canvas. */
function revealCords(ids){
  if(compact()&&state.sheetView==="add")sheet.close();
  const set=new Set(ids);
  const {width,height}=visibleArea();
  const outside=model().strands.filter(c=>set.has(c.id)).some(c=>c.points.some((p,i)=>{
    if(i%3)return false;
    const [x,y]=view.screen(p);
    return x<8||y<8||x>width-8||y>height-8;
  }));
  if(outside){refreshGeometry(true);say("作品全体が入るように表示を合わせました。");}
}
async function addAndSelect(build,message,{reveal=true}={}){
  let created;
  if(await commit(async()=>{created=await build();return created.workspace;},message)){
    if(created.instance){state.selected=new Set(strandsForPart(created.instance));render();if(reveal)revealCords(selected());}
    return created;
  }
}
function addLeaf(count=1){
  return addAndSelect(()=>{
    const [x,y,z]=bounds.origin;
    const pts=Array.from({length:24},(_,i)=>{
      const angle=i*Math.PI/12;
      return [x+28+18*Math.cos(angle),y-24+7*Math.sin(angle)+8*Math.cos(angle),z+9+3*Math.sin(angle)];
    });
    const leaf=addPath(current(),pts,"葉",palette[4][1],true);
    return count>1?{...leaf,workspace:offsetStrands(leaf.workspace,leaf.instance,count)}:leaf;
  },count>1?count+"本の葉を追加しました。":"葉を追加しました。");
}
/** Place a knot type with `count` strands per bundle (generated in the worker). */
async function addKnot(key,count=state.addCount){
  if(!library.knots?.[key])return;
  const empty=!model().strands.length;
  // Right of the existing work with a clear gap, so nothing is hidden under the new knot.
  let beside=null;
  if(!empty){
    const points=model().strands.flatMap(strand=>strand.points);
    const xs=points.map(p=>p[0]), ys=points.map(p=>p[1]);
    const right=Math.max(...xs), width=right-Math.min(...xs);
    beside=[right+Math.max(8,width*.12),(Math.min(...ys)+Math.max(...ys))/2,0];
  }
  const label=knotLabel(key);
  const placed=await addAndSelect(()=>checkModel("knot",current(),{trace:library.knots[key],template:key,count,
    offset:[0,0,0],beside,name:label}),
    label+"を"+count+"本で置きました。",{reveal:!empty});
  // The first part of a blank work is framed without a second message.
  if(placed&&empty){if(compact()&&state.sheetView==="add")sheet.close();refreshGeometry(true);}
}
/** After a stepper re-renders, keep focus on the button that was pressed (or its partner at the limit). */
function refocusStepper(container,label,pressed){
  if(!pressed?.startsWith(label+"を1"))return;
  const more=pressed.endsWith("増やす");
  const pick=word=>document.querySelector(`#${container} [aria-label="${label}を1${word}"]:not(:disabled)`);
  (pick(more?"増やす":"減らす")??pick(more?"減らす":"増やす"))?.focus();
}
/** Change the number of strands of a placed part, keeping the cords that remain. */
async function setStrands(part,count){
  const info=strandState(current(),part);
  if(!info||info.reason||count===info.count)return;
  const build=info.kind==="knot"?
    ()=>checkModel("knot",current(),{trace:library.knots[info.template],template:info.template,count,instance:part}).then(r=>r.workspace):
    ()=>offsetStrands(current(),part,count);
  const total=info.groups>1?"各束"+count+"本（計"+count*info.groups+"本）":count+"本";
  if(await commit(build,"本数を"+total+"にしました。"+(info.kind==="knot"?"型から作り直しています。":""))){
    const pressed=document.activeElement?.getAttribute("aria-label");
    state.selected=new Set(strandsForPart(part));
    render();revealCords(selected());
    refocusStepper("panel","本数",pressed);
  }
}
function placeLibraryAsset(id){
  const before=new Set(model().strands.map(c=>c.id));
  return commit(()=>placeAsset(current(),id,[bounds.origin[0]+Math.max(15,bounds.halfExtents[0]*.85),bounds.origin[1]-16,bounds.origin[2]]),
    "資産を新しい独立経路として追加しました。").then(done=>{
    if(!done)return;
    state.selected=new Set(model().strands.filter(c=>!before.has(c.id)).map(c=>c.id));
    render();revealCords(selected());
  });
}
async function newFromLibrary(key){
  if(state.points){say(finishDrawingMessage,true);return;}
  if(state.mode==="compare")setMode("edit");
  const opened=await commit(()=>({...structuredClone(library[key]),assets:structuredClone(current().assets)}),
    key==="empty"?"新しい作品を開きました。元に戻すで前の作品に戻せます。":"作例を開きました。元に戻すで前の作品に戻せます。",{allowDerived:true,reframe:true});
  if(opened){
    resetSelection();
    cancelPath();
    camera.angles=key==="local"?[12,38]:[0,14];
    camera.zoom=1;
    render();
  }
}
function toolCenter(part=idPart()){
  const ids=new Set(part?carriedBy(part):[]);
  const target=model().strands.filter(cord=>ids.has(cord.id));
  return target.length?combinedBounds({strands:target}).origin:bounds.origin;
}
const partActions={
  move(delta){const part=activePart();if(part)return commit(()=>moveParts(current(),attachedParts(current(),part),delta),"部品を移動しました。");},
  rotate(degrees){
    const part=activePart();if(!part||!degrees)return;
    return commit(()=>moveParts(current(),attachedParts(current(),part),[0,0,0],degrees,toolCenter(part)),"部品を回しました。");
  },
  scale(factor){const part=activePart();if(part&&factor!==1)return commit(()=>resizePart(current(),part,toolCenter(part),factor),"部品の大きさを変えました。");},
  async duplicate(){
    const part=activePart();if(!part)return;
    let created;
    if(await commit(()=>{created=duplicatePart(current(),part,[18,-14,4]);return created.workspace;},"別の水引IDで部品を複製しました。")){
      state.selected=new Set(targetsFor(created.instance));render();revealCords(selected());
    }
  },
  async remove(){
    const part=activePart();if(!part)return;
    const name=partName(part);
    if(await commit(()=>removePart(current(),part),"「"+name+"」を削除しました。元に戻すで復元できます。",{reframe:false})){
      resetSelection();render();
    }
  }
};

/* ---------------- crossings on the canvas ---------------- */
const flippedCrossingMessage="局所の形を変更し、上下を反転しました。";
function flipCrossing(id){return commit(()=>checkModel("flip",current(),id),flippedCrossingMessage);}
async function startCrossingPick(keepId){
  if(state.busy||!canEditCanvas()||derived()||state.selected.size!==2)return;
  const ids=selected(), workspace=current();
  clearTool();
  const selection={workspace,index:-1};
  state.crossing=selection;
  state.structurePoint=null;
  sheet?.close();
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
    for(const hit of hits)if(!registeredCrossing(workspace,hit))entries.push({hit,point:hit.point,overCord:ids[hit.firstOver?0:1]});
  }catch(error){problem=error.message;}
  if(state.crossing!==selection||current()!==workspace)return;
  if(!entries.length){
    closeCrossingPick();
    say(problem??"正面から登録できる交差が見つかりません。",Boolean(problem));
    return;
  }
  selection.hits=entries;
  if(keepId)selection.index=entries.findIndex(entry=>entry.id===keepId);
  $("crossing-grips").replaceChildren(...entries.map((entry,index)=>{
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
  else if(!keepId)say("作品上のひし形から交差を選んでください。");
  renderChrome();drawSoon();
}
const crossingOverName=entry=>"水引 "+(model().strands.findIndex(cord=>cord.id===entry.overCord)+1)+" が上";
const crossingName=(entry,index)=>(entry.id?"登録済みの交差 ":"交差候補 ")+(index+1)+"、"+crossingOverName(entry);
function selectCrossing(selection,index,focus=false){
  if(state.busy||state.crossing!==selection)return;
  selection.index=index;
  selection.nearby=null;
  renderChrome();drawSoon();
  if(focus)requestAnimationFrame(()=>$("crossing-grips").children[index]?.focus({preventScroll:true}));
}
function showNearbyCrossings(selection,group,focus){
  const options=$("nearby-crossings");
  selection.nearby=group[0];
  const projected=group.map(index=>({index,point:view.screen(selection.hits[index].point)}));
  const spreads=[0,1].map(axis=>{const values=projected.map(({point})=>point[axis]);return Math.max(...values)-Math.min(...values);});
  const axis=Number(spreads[1]>spreads[0]);
  projected.sort((a,b)=>a.point[axis]-b.point[axis]);
  options.replaceChildren(...projected.map(({index},order)=>{
    const entry=selection.hits[index];
    const position=spreads[axis]<1?"候補 "+(index+1):projected.length===2?[["左","右"],["上","下"]][axis][order]:["左","上"][axis]+"から"+(order+1)+"番目";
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
function closeCrossingPick(){
  clearTool();
  renderChrome();drawSoon();
  $("pick-crossing").focus({preventScroll:true});
}

/* ---------------- drawing a free path ---------------- */
function startPath(){
  if(state.mode!=="edit")setMode("edit");
  if(state.panel==="make")openPanel("design");
  if(state.points)return;
  resetSelection();
  state.points=[];
  state.redoPoints=[];
  sheet?.close();
  camera.angles=[0,0];camera.zoom=1;camera.pan=[0,0];
  say("作業面を押して点を置きます。2点以上で「経路を追加」。");
  render();
}
function cancelPath(){
  state.points=null;state.redoPoints=[];
  $("path-points").replaceChildren();$("path-guide").removeAttribute("points");
}
function discardDrawing(){cancelPath();say("描画を中止しました。");render();}
function appendPoint(point){
  if(state.points.length===128){say("この経路に置ける点は128個までです。",true);return;}
  state.points.push(point);
  state.redoPoints=[];
  updateDrawing();
}
function updateDrawing(){renderChrome();drawSoon();}

/* ---------------- views & panels ---------------- */
function openPanel(name,{sheetDetent}={}){
  if(state.busy)return;
  state.crossing=null;
  state.sheetView=null;
  if(name!=="check")state.structurePoint=null;
  state.panel=name;
  if(name==="make")clearTool();
  if(compact())sheet.open(sheetDetent??"half");
  render();
  panel.scrollTop=0;
}
function openSheetView(name){
  state.sheetView=name;
  sheet.open("half");
  render();
  panel.scrollTop=0;
}
function setMode(mode){
  if(state.busy||mode===state.mode)return;
  if(state.points){say("描画中の経路を追加するか中止してから、表示を切り替えてください。");return;}
  state.mode=mode;
  clearTool();
  cancelPath();
  if(mode==="compare"){
    if(compact())sheet.close();
    fillVariantSelect();
  }
  refreshGeometry();render();
}
/** Views that drawing or the rotate tool rely on stay fixed until the operation ends. */
function viewLocked(){
  if(state.points){say("描画中は視点を固定しています。経路を追加するか中止してから回してください。");return true;}
  if(state.tool==="rotate"){say("「回す」の間は正面に固定しています。ツールを終えてから視点を変えてください。");return true;}
  return false;
}
function fillVariantSelect(){
  const s=$("variant");
  s.replaceChildren(...variants.map((v,i)=>{const o=el("option","案 "+(i+1)+" · "+v.title);o.value=i;return o;}));
  s.value=String(state.variant);
  $("comparison-caption").textContent="保存案 "+(state.variant+1);
}
function locate(point){
  state.structurePoint=point;
  if(point&&compact()&&sheet.detent==="full")sheet.set("half");
  drawSoon();
}

/* ---------------- rendering ---------------- */
const ctx={state,current,compiled,model,selected,derived,units,fmt,partName,partChoices,activePart,targetsFor,checkModel,
  isMovable:id=>movable(current(),id),isResizable:id=>resizable(current(),id),placement:id=>placementOf(current(),id),
  variants:()=>variants,secondary:()=>secondary,
  commit,applyColor,select,selectPart,startPath,insertLoop,addLeaf,addKnot,setStrands,placeAsset:placeLibraryAsset,
  setAddCount:count=>{
    const pressed=document.activeElement?.getAttribute("aria-label");
    state.addCount=count;
    renderChrome();renderOutline();if(compact()&&state.sheetView==="add")renderPanel(true);
    // Re-rendering replaces the stepper, so the new value is announced through the status line.
    say("置く本数を"+count+"本にしました。");
    refocusStepper(compact()?"panel":"outline-body","置く本数",pressed);
  },
  moveActive:partActions.move,rotateActive:partActions.rotate,scaleActive:partActions.scale,duplicateActive:partActions.duplicate,
  removeActive:partActions.remove,startCrossingPick:()=>startCrossingPick(),flipCrossing,locate,
  exportMaking};

function renderPanel(restoreFocus=false){
  const active=document.activeElement;
  const keyFor=b=>b.dataset.key||b.getAttribute("aria-label")||b.textContent;
  const key=restoreFocus&&panel.contains(active)&&active.tagName==="BUTTON"?keyFor(active):null;
  const scroll=panel.scrollTop;
  panel.replaceChildren();
  const view=compact()&&state.sheetView?state.sheetView:state.panel;
  if(view==="outline"){panelTitle("構成");const box=el("div","","section");renderTree(ctx,box);panel.append(box);}
  else if(view==="add"){panelTitle("追加");const box=el("div","","section");renderAdd(ctx,box);panel.append(box);}
  else ({design:renderDesign,check:renderCheck,make:renderMake})[view](ctx,panel);
  applyIcons(panel);
  panel.scrollTop=scroll;
  if(key)[...panel.querySelectorAll("button")].find(b=>!b.disabled&&keyFor(b)===key)?.focus({preventScroll:true});
}
function panelTitle(text){const h=el("div","","panel-head");h.append(el("h2",text));panel.append(h);}
function renderOutline(){
  if(compact())return;
  const body=$("outline-body"), focused=document.activeElement?.dataset?.key;
  pressed($("outline-tree"),state.outline==="tree");pressed($("outline-add"),state.outline==="add");
  body.replaceChildren();
  if(state.outline==="tree")renderTree(ctx,body);else renderAdd(ctx,body);
  if(focused)body.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus({preventScroll:true});
}
function render(){renderChrome();renderPanel(true);renderOutline();dyeGround();drawSoon();}

/* ---------------- 地 (the ground takes the colours of the work, as on the colour screen) ---------------- */
let ground="mist", atmosphere, lastPress=null, seenCamera="";
/** An empty work lies on undyed paper. */
function dyeGround(){
  const colors=model().strands.map(c=>c.color.toLowerCase());
  document.documentElement.style.setProperty("--seal",colors.length?sealOf(colors):"#41454f");
  atmosphere.dye(colors.length?colors:["#ffffff"],!colors.length&&ground==="mist"?"plain":ground,lastPress);
}
function setGround(next){
  ground=next;showGround(next);
  for(const b of document.querySelectorAll("[data-ground-choice]"))b.setAttribute("aria-checked",String(b.dataset.groundChoice===next));
}
/** The paper stirs while the view turns; gold dust stays clear of the panels. */
function stirGround(){
  const now=JSON.stringify([camera.angles,camera.pan,camera.zoom]);
  if(now!==seenCamera){seenCamera=now;atmosphere.stir();}
}

function selectionText(){
  const ids=selected();
  if(!ids.length)return "";
  const part=activePart();
  const at=state.pickCandidates.findIndex(id=>state.selected.has(id));
  const overlap=at>=0?"（重なり "+(at+1)+"/"+state.pickCandidates.length+"）":"";
  if(ids.length===1)return cordLabel(ctx,ids[0])+(part?" · "+partName(part):"")+overlap;
  return ids.length+"本"+(part?" · "+partName(part):"")+overlap;
}
function toolHint(ends){
  const count=state.selected.size, bend=state.preview?.bend;
  return {scale:"四角または部品を引いて大きさを変える",rotate:"中心の周りをドラッグして回す",
    bend:count>1?count+"本 · "+(bend?partName(bend.instance):"縁を引く"):ends?"白い丸で縁や端、線で形を引く":"水引をつかんで引く"}[state.tool];
}

function renderChrome(){
  const editing=canEditCanvas();
  $("title").textContent=current().title;
  document.title=current().title+" — 水引工房";
  $("app").dataset.view=state.panel==="make"?"make":"design";
  const sheetView=compact()?state.sheetView:null;
  for(const b of $("tabs").querySelectorAll("[data-panel]")){
    pressed(b,!sheetView&&b.dataset.panel===state.panel);
    b.disabled=state.mode==="compare"&&b.dataset.panel!=="design";
  }
  const checkTab=$("tabs").querySelector('[data-panel="check"]');
  const needsCheck=compiled().report.geometryStatus==="issues";
  checkTab.textContent=needsCheck?"検査 •":"検査";
  checkTab.setAttribute("aria-label",needsCheck?"検査（要確認あり）":"検査");
  pressed($("clean-view"),state.clean);
  $("empty-stage").hidden=Boolean(model().strands.length||state.points||state.mode!=="edit"||state.panel==="make");
  const hasSelection=state.selected.size>0;
  // toolbar
  if(state.nodeEdit&&!nodeInfo())state.nodeEdit=null;
  $("toolbar").hidden=!editing||Boolean(state.crossing||state.nodeEdit);
  const showCreate=!compact()||!hasSelection;
  for(const id of ["tool-loop","tool-path"]){$(id).hidden=!showCreate;$(id).disabled=state.busy||derived();}
  $("tool-add").hidden=!compact()||hasSelection;
  $("tool-outline").hidden=!compact()||hasSelection;
  $("tool-props").hidden=!compact()||!hasSelection;
  for(const tool of shapeTools){
    const control=$("tool-"+tool);
    pressed(control,state.tool===tool);
    const applies=tool==="bend"?!derived()&&(hasSelection?curveScopes(current(),selected()).length>0:model().strands.length>0):
      editablePart()&&(tool!=="scale"||resizable(current(),activePart()));
    control.hidden=!applies;
    control.disabled=state.busy||!applies;
  }
  const curveTarget=hasSelection&&!derived()&&activePart()?curveState(current(),activePart()):null;
  $("tool-nodes").hidden=!curveTarget;
  $("tool-nodes").disabled=state.busy;
  pressed($("tool-nodes"),Boolean(state.nodeEdit));
  renderCountTool(hasSelection);
  $("tool-color").hidden=!hasSelection;
  $("tool-color").disabled=state.busy;
  $("pick-crossing").hidden=state.selected.size!==2||derived();
  $("pick-crossing").disabled=state.busy;
  // A separator shows only between two visible groups.
  let seen=false, pendingSep=null;
  for(const node of $("toolbar").children){
    if(node.classList.contains("tool-sep")){node.hidden=true;if(seen)pendingSep=node;continue;}
    if(node.hidden)continue;
    if(pendingSep){pendingSep.hidden=false;pendingSep=null;}
    seen=true;
  }
  // 曲がり: while pulling, and right after a pull so that pull can be re-shaped
  $("bend-chip").hidden=!editing||Boolean(state.crossing||state.attachFrom||state.nodeEdit)||!(state.tool==="bend"||lastPullAdjustable());
  for(const b of $("bend-shape").querySelectorAll("[data-shape]")){pressed(b,b.dataset.shape===state.bendShape);b.disabled=state.busy;}
  const reattach=lastAttachAdjustable();
  $("attach-chip").hidden=!editing||!(state.attachFrom||reattach);
  $("attach-label").textContent=state.attachFrom?"相手を押す":"くっつけ方";
  for(const b of $("attach-style").querySelectorAll("[data-style]")){pressed(b,b.dataset.style===state.attachStyle);b.disabled=state.busy;}
  $("cancel-attach").title=state.attachFrom?"くっつけるのをやめる（Esc）":"閉じる";
  $("cancel-attach").setAttribute("aria-label",state.attachFrom?"くっつけるのをやめる":"くっつけ方を閉じる");
  renderNodeChip(editing);
  // selection chip
  const chip=$("selection-chip");
  chip.hidden=!editing||Boolean(state.crossing||state.attachFrom||state.nodeEdit)||(!hasSelection&&!state.tool);
  const ends=state.tool==="bend"&&state.selected.size===1&&freeEnds(current(),selected()[0]).length>0;
  const label=$("selection-label");
  const text=state.tool?toolHint(ends):selectionText();
  const marks=state.tool?[]:model().strands.filter(c=>state.selected.has(c.id)).slice(0,4).map(c=>c.color);
  if(label.dataset.text!==text+marks){
    label.dataset.text=text+marks;
    label.replaceChildren(...marks.map(swatch),document.createTextNode(text));
  }
  const cycling=state.pickCandidates.length>1&&!state.tool;
  $("pick-prev").hidden=$("pick-next").hidden=!cycling;
  $("pick-all").hidden=!cycling||!state.single||state.pickCandidates.every(id=>state.selected.has(id));
  const lead=hasSelection?selectionLead():null;
  $("single-select").hidden=!hasSelection||Boolean(state.tool)||(!state.single&&!(lead&&bundleOf(current(),lead).length>1));
  pressed($("single-select"),state.single);
  $("multi-select").hidden=!hasSelection||Boolean(state.tool);
  pressed($("multi-select"),state.multi);
  $("tool-clear").disabled=state.busy;
  $("tool-clear").title=state.tool?"ツールを終える（Esc）":"選択を解除（Esc）";
  $("tool-clear").setAttribute("aria-label",state.tool?"ツールを終える":"選択を解除");
  // crossing chip
  const activeCrossing=state.crossing?.hits?.[state.crossing.index];
  $("crossing-chip").hidden=!state.crossing;
  $("crossing-label").textContent=state.crossing?(activeCrossing?crossingOverName(activeCrossing):state.crossing.hits?"ひし形を選ぶ":"交差を探しています…"):"";
  $("nearby-crossings").hidden=state.crossing?.nearby==null;
  $("confirm-crossing").hidden=!activeCrossing||state.crossing.nearby!=null;
  $("confirm-crossing").textContent=activeCrossing?.id?"上下を反転":"交差を登録";
  $("confirm-crossing").disabled=state.busy;
  $("cancel-crossing").disabled=state.busy;
  // drawing
  $("drawing-bar").hidden=state.points===null;
  if(state.points)$("point-count").textContent=state.points.length+"点";
  $("finish-path").disabled=state.busy||!state.points||state.points.length<2;
  // history
  const canUndo=!state.busy&&state.mode!=="compare"&&(state.points?state.points.length>0:history.canUndo);
  const canRedo=!state.busy&&state.mode!=="compare"&&(state.points?state.redoPoints.length>0:history.canRedo);
  $("undo").disabled=!canUndo;
  $("redo").disabled=!canRedo;
  $("undo").setAttribute("aria-label",state.points?"直前の点を戻す":"元に戻す");
  $("redo").setAttribute("aria-label",state.points?"点を戻し直す":"やり直す");
  $("path-undo").disabled=!state.points||!canUndo;
  $("path-redo").disabled=!state.points||!canRedo;
  $("title").disabled=state.busy||state.mode==="compare";
  $("rename").disabled=state.busy||state.mode==="compare";
  $("open").disabled=state.busy;
  // compare
  const comparing=state.mode==="compare";
  $("surfaces").classList.toggle("comparing",comparing&&state.comparison==="pair");
  $("primary-stage").hidden=comparing&&state.comparison==="saved";
  $("comparison-stage").hidden=!comparing||state.comparison==="current";
  $("scene-caption").hidden=!comparing;
  for(const layout of ["pair","current","saved"])pressed($("compare-"+layout),state.comparison===layout);
  $("compare-bar").hidden=!comparing;
  $("primary-stage").classList.toggle("observe",!editing||state.clean);
  $("comparison-stage").classList.add("observe");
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
  const id=state.selected.size?selectionLead():null;
  if(!canEditCanvas()||state.clean||state.crossing||state.nodeEdit||(state.tool&&state.tool!=="bend")||derived()||!id)return [[],[]];
  const center=renderer.screen(toolCenter());
  const rim=loopGrips(current(),id).filter(grip=>{
    const [x,y]=renderer.screen(grip.world);
    return Math.hypot(x-center[0],y-center[1])>=30&&(!scale||Math.hypot(x-scale.position[0],y-scale.position[1])>=32);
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
function scaleGrip(renderer){
  if(!canEditCanvas()||state.clean||state.crossing||state.nodeEdit||(state.tool&&state.tool!=="scale")||!editablePart()||!resizable(current(),activePart()))return null;
  const part=activePart(), ids=new Set(targetsFor(part));
  const strands=model().strands.filter(cord=>ids.has(cord.id));
  if(state.tool!=="scale"&&!strands.some(cord=>state.selected.has(cord.id)&&cord.closed))return null;
  const pivot=toolCenter(part),anchor=renderer.screen(pivot);
  let position=anchor;
  for(const strand of strands)for(const point of strand.points){
    const projected=renderer.screen(point);
    if(projected[0]>position[0])position=projected;
  }
  if(position[0]-anchor[0]<16)return null;
  return {pivot,anchor,position};
}
function drawSoon(){
  if(pendingFrame)return;
  pendingFrame=requestAnimationFrame(()=>{
    pendingFrame=0;
    const editing=canEditCanvas()&&!state.clean;
    const dragging=state.nodeEdit?.draft?new Set(targetsFor(state.nodeEdit.part)):undefined;
    view.draw(camera,{selected:selected(),observe:!editing&&!state.points,preview:state.preview,hide:dragging,night:ground==="night"});
    stirGround();
    drawNodes();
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
    marker.hidden=!state.structurePoint||state.mode==="compare";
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
    handle.hidden=!handlePart||Boolean(state.tool||state.preview||state.points||crossing||state.nodeEdit);
    if(!handle.hidden){
      const [x,y]=view.screen(toolCenter(handlePart));
      handle.style.left=x+"px";handle.style.top=y+"px";
    }
    const scaleHandle=$("scale-handle");
    scaleHandle.hidden=!grip;
    if(grip){
      const factor=state.preview?.scale??1;
      const [x,y]=grip.position.map((v,i)=>grip.anchor[i]+(v-grip.anchor[i])*factor);
      scaleHandle.style.left=x+"px";scaleHandle.style.top=y+"px";
    }
    if(secondary)secondView.draw(camera,{observe:true,night:ground==="night"});
    gizmo?.update();
    $("view-angle").textContent=Math.round((camera.angles[0]+360)%360)+"° / "+Math.round(camera.angles[1])+"°";
    $("zoom").title="作品全体を表示（F） · 現在 "+Math.round(camera.zoom*100)+"%";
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
  view.setGeometry(model(),bounds,knotBundles(current()));
  if(secondary)secondView.setGeometry(secondary,bounds,knotBundles(variants[state.variant]));
  if(reframe){fitClearOfOverlays();keepClearOfSheet();}
  drawSoon();
}

/* A refit frames the whole work; keep it out from under the view controls (top right) and the dock. */
function fitClearOfOverlays(){
  if(!model().strands.length||!stage.clientWidth)return;
  view.draw(camera,{selected:selected()}); // screen() projects with the latest frame
  const points=model().strands.flatMap(c=>c.points.filter((_,i)=>i%4===0).map(view.screen));
  const box=stage.getBoundingClientRect(), nav=$("navigator").getBoundingClientRect();
  const {width,height}=visibleArea(), margin=12;
  const xs=points.map(p=>p[0]), ys=points.map(p=>p[1]);
  const [left,right,upper,lower]=[Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)];
  // Reserve the controls' band only when the work reaches under them (narrow screens).
  const top=right>nav.left-box.left-margin?Math.max(margin,nav.bottom-box.top+8):margin;
  const room=[width-2*margin,height-top-margin];
  if(room.some(v=>v<=0))return;
  const factor=Math.min(1,room[0]/Math.max(1,right-left),room[1]/Math.max(1,lower-upper));
  const from=[(left+right)/2,(upper+lower)/2], to=[width/2,top+room[1]/2];
  if(factor<1||Math.hypot(from[0]-to[0],from[1]-to[1])>1)
    moveViewport(camera,bounds,stage.clientWidth,stage.clientHeight,{from,to,factor});
}

/* Keep the selection (or the work) above the compact sheet. */
function keepClearOfSheet(){
  if(!compact())return;
  const {bottom,right}=sheet.visible();
  if(!bottom&&!right)return;
  const ids=new Set(selected().length?selected():model().strands.map(c=>c.id));
  const points=model().strands.filter(c=>ids.has(c.id)).flatMap(c=>c.points.filter((_,i)=>i%4===0).map(view.screen));
  if(!points.length)return;
  const {width,height}=visibleArea();
  // Fit what fits; centre what is larger than the uncovered area.
  const offset=keepVisibleOffset(points,width,height,24).map((v,axis)=>{
    const values=points.map(p=>p[axis]), low=Math.min(...values), high=Math.max(...values), size=axis?height:width;
    return high-low>size-48?size/2-(low+high)/2:v;
  });
  if(offset.some(Boolean)){
    const before=[...camera.pan];
    moveViewport(camera,bounds,stage.clientWidth,stage.clientHeight,{from:[0,0],to:offset,factor:1});
    // Remember the shift so closing the sheet can return the view, unless the user moves it.
    sheetShift??={pan:before};
    sheetShift.after=[...camera.pan];
    drawSoon();
  }
}

/* ---------------- 曲がり (how far a pull spreads) ---------------- */
const pullMinimumPx=40;
/** Only pulls along a polyline spread; a loop rim or a curve keeps its own shape. */
const adjustsSpread=pull=>pull.plans.some(plan=>plan.weights);
/** Re-plan a pull so it spreads in proportion to how far it is pulled (and to the chosen 曲がり). */
function spreadPull(workspace,pull,bend,offset,shape=state.bendShape){
  if(!adjustsSpread(pull))return null;
  const reach=bendReach(shape,Math.hypot(...offset),pull.minimum);
  // Re-plan only when the reach changes noticeably; planning walks every point of the bundle.
  if(Math.abs(Math.log(reach/pull.reach))<.06&&shape===pull.shape)return pull;
  const plans=planPulls(workspace,pull.ids,pull.picked,bend,reach,compiled().report.subdivisions,shape);
  return plans?{...pull,plans,reach,shape}:null;
}
function lastPullAdjustable(){
  return Boolean(state.lastPull&&state.lastPull.result===current()&&!state.busy&&canEditCanvas());
}
async function setBendShape(key){
  const label=bendShapes.find(item=>item.key===key)?.label;
  if(!label)return;
  state.bendShape=key;
  const last=lastPullAdjustable()?state.lastPull:null;
  if(!last){renderChrome();say("次に引くときの曲がりを「"+label+"」にしました。");return;}
  const pull={...last.pull,reach:0,shape:null};
  const next=spreadPull(last.base,pull,last.bend,last.offset,key);
  if(!next){say("この形では曲がりを変えられません。",true);return;}
  if(await commit(()=>applyPulls(last.base,next.plans,last.offset),"曲がりを「"+label+"」にしました。",{replace:true})){
    state.lastPull={...last,pull:next,result:current()};
    renderChrome();
  }
}

/* ---------------- canvas interaction ---------------- */
function showBendLock(lock){
  if(state.bendLock===lock)return;
  state.bendLock=lock;
  say(lock.kind+"の近くです。少しずらしてつかんでください。",true);
  drawSoon();
}
function setupSurface(canvas,getRenderer,comparison){
  const eligible=context=>!comparison&&canEditCanvas()&&context.workspace===current()&&
    context.generation===gestureGeneration&&(context.direct?!state.tool:context.tool===state.tool&&context.part===idPart());
  captureSurface(canvas,{
    available:()=>!state.busy,
    start(origin,type){
      if(state.nodeEdit&&!comparison)return nodeGestureStart(origin,type,getRenderer());
      const editing=!comparison&&canEditCanvas()&&!state.crossing&&!state.clean&&!state.attachFrom;
      const tolerance=type==="touch"?24:15;
      const renderer=getRenderer();
      const grip=editing?scaleGrip(renderer):null;
      const handlePart=editing&&!state.tool?moveHandlePart():null;
      const pullHandles=grips=>grips.map(tip=>({tool:"bend",tip,position:renderer.screen(tip.world),radius:type==="touch"?22:11}));
      const handles=editing?pullHandles(activePullGrips(renderer,grip).flat()):[];
      if(grip)handles.unshift({tool:"scale",position:grip.position,radius:22});
      if(handlePart)handles.unshift({tool:"move",position:renderer.screen(toolCenter(handlePart)),radius:23});
      const handle=nearestHandle(origin,handles);
      const scaleHit=handle?.tool==="scale";
      let pullGrip=handle?.tip;
      const picked=pullGrip?.cord??(editing?renderer.pick(...origin,tolerance,selected())[0]:null);
      const hit=current().design.scene.cords.find(cord=>cord.id===picked)?.route[0]?.instance;
      const candidate=handle?.tool==="move"?handlePart:hit;
      const direct=editing&&!state.tool&&(handle||(!derived()&&candidate&&movable(current(),candidate)));
      const blocked=editing&&!state.tool&&picked&&!direct;
      const tool=editing?(state.tool||handle?.tool||(direct?"move":null)):null;
      const part=tool==="move"&&direct?candidate:idPart();
      const selectOnPull=tool==="bend"&&!state.selected.size&&picked;
      const bendIds=selectOnPull?expand(picked):selected();
      if(selectOnPull)pullGrip=nearestHandle(origin,pullHandles(freeEnds(current(),picked)))?.tip;
      const bend=tool==="bend"?pullGrip??pickCurve(curvePaths(current(),bendIds,picked),renderer.screen,origin,tolerance):null;
      let lock=null, pull=null;
      if(bend){
        bend.others=pullGrip?[]:bendAnchors(current(),bendIds,bend,picked);
        const onPlane=getRenderer().onViewPlane;
        const a=onPlane(...origin), b=onPlane(origin[0]+(type==="touch"?10:6),origin[1]);
        const lockRange=Math.hypot(...b.map((v,i)=>v-a[i]));
        if(!pullGrip)lock=nearbyBendLock(model(),[{cord:picked,point:bend.world},...bend.others],lockRange);
        if(!lock){
          const unitsPerPixel=lockRange/(type==="touch"?10:6);
          const minimum=unitsPerPixel*pullMinimumPx, plans=planPulls(current(),bendIds,picked,bend,minimum,compiled().report.subdivisions,state.bendShape);
          if(plans)pull={plans,unitsPerPixel,ids:bendIds,picked,minimum,reach:minimum};
        }
      }
      const pivot=bend?.world??(tool&&tool!=="bend"?toolCenter(part):null);
      return {tool,bend,lock,pull,pivot,anchor:pivot?getRenderer().screen(pivot):null,workspace:current(),part,direct,picked,blocked,scaleHit,selectOnPull,
        generation:gestureGeneration};
    },
    drag({origin,last,context},at){
      if(context.nodeMode){
        if(!nodeGestureDrag(context,at,getRenderer()))turn(camera,at[0]-last[0],at[1]-last[1]);
        drawSoon();return;
      }
      const {tool,bend,lock,pull,pivot,anchor,part}=context;
      if(tool&&!eligible(context))return;
      if(lock){showBendLock(lock);return;}
      if(tool){
        if((tool==="bend"&&(!bend||((bend.endpoint||bend.loop)&&!pull)))||(tool==="scale"&&!context.scaleHit&&(!context.picked||!targetsFor(part).includes(context.picked))))return;
        const delta=dragTransform(tool,origin,at,getRenderer().onViewPlane,anchor);
        const ids=new Set(tool==="bend"?[]:tool==="scale"?targetsFor(part):carriedBy(part));
        if(delta&&pull)context.pull=spreadPull(context.workspace,context.pull,bend,delta.offset)??context.pull;
        if(delta){
          if(bend&&!state.preview)state.bendLock=null;
          state.preview={...delta,ids,pivot,cursor:at,bend,pull:context.pull};
        }
      }else if(!state.points&&!context.blocked&&!state.crossing)turn(camera,at[0]-last[0],at[1]-last[1]);
      drawSoon();
    },
    end({moved,type,context,additive},[x,y]){
      if(context.nodeMode){nodeGestureEnd(context,moved,[x,y],type,getRenderer());return;}
      if((context.scaleHit||context.bend?.endpoint||context.bend?.loop)&&!moved&&!context.selectOnPull)return;
      if(context.lock&&eligible(context)){showBendLock(context.lock);return;}
      if(moved&&context.tool&&state.preview&&eligible(context)){
        const {tool,pivot,part,direct,picked}=context;
        if(direct&&tool==="move"&&picked&&!state.selected.has(picked))state.selected=new Set(expand(picked));
        if(context.selectOnPull)state.selected=new Set(expand(picked));
        if(picked)state.lastPick=picked;
        finishTransform(tool,pivot,part);return;
      }
      if(moved&&context.tool==="bend"&&!context.bend&&eligible(context)){
        say(state.selected.size?"選んだ水引に触れてから引いてください。":"水引に触れてから引いてください。");
        return;
      }
      if(moved&&context.blocked&&eligible(context)){
        if(!state.selected.has(context.picked))select(expand(context.picked));
        say(derived()?"この生成束は移動できません。":"この水引は複数の部品に続くため、単独では移動できません。",true);
        return;
      }
      if(moved||comparison||state.mode!=="edit")return;
      if(state.points){
        const point=getRenderer().onViewPlane(x,y);
        if(point)appendPoint(point);
        return;
      }
      if(state.attachFrom){
        const hit=getRenderer().pick(x,y,type==="touch"?24:15)[0];
        const target=current().design.scene.cords.find(cord=>cord.id===hit)?.route[0]?.instance;
        if(target)attachTo(target,undefined,pressedPoint(target,[x,y],getRenderer()));
        else say("くっつける相手の水引を押してください。");
        return;
      }
      if(state.crossing?.nearby!=null){state.crossing.nearby=null;renderChrome();return;}
      if(state.panel==="make"||state.crossing||state.clean)return;
      if(context.selectOnPull&&eligible(context)){select(expand(context.picked));return;}
      const ids=getRenderer().pick(x,y,type==="touch"?24:15);
      if(ids.length)select(expand(ids[0]),{additive,candidates:distinctPicks(ids),lead:ids[0]});
      else if(state.selected.size&&!state.multi&&!additive&&!state.tool)clearSelection();
      else if(state.pickCandidates.length){state.pickCandidates=[];renderChrome();}
    },
    hold(origin,type){
      if(comparison||state.nodeEdit||!canEditCanvas()||state.crossing||state.attachFrom||state.busy)return false;
      const ids=getRenderer().pick(...origin,type==="touch"?24:15);
      if(!ids.length)return false;
      if(!state.selected.has(ids[0]))select(expand(ids[0]),{candidates:distinctPicks(ids),lead:ids[0]});
      navigator.vibrate?.(12);
      const box=canvas.getBoundingClientRect();
      openItemMenu([box.left+origin[0],box.top+origin[1]],type);
      return true;
    },
    pinch(motion){moveViewport(camera,bounds,canvas.clientWidth,canvas.clientHeight,motion);drawSoon();},
    pan(from,to){moveViewport(camera,bounds,canvas.clientWidth,canvas.clientHeight,{from,to,factor:1});drawSoon();},
    cancel(){state.preview=null;if(state.nodeEdit)state.nodeEdit.draft=null;drawSoon();}
  });
  canvas.addEventListener("wheel",event=>{
    if(state.tool||state.points)return;
    event.preventDefault();
    const rect=canvas.getBoundingClientRect(), at=[event.clientX-rect.left,event.clientY-rect.top];
    const factor=Math.exp(Math.max(-1,Math.min(1,-event.deltaY*(event.ctrlKey?.01:.003))));
    moveViewport(camera,bounds,canvas.clientWidth,canvas.clientHeight,{from:at,to:at,factor});
    drawSoon();
  },{passive:false});
  if(comparison)return;
  canvas.addEventListener("keydown",e=>{
    const arrows={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];
    if(!arrows||state.points||state.crossing||e.altKey||e.ctrlKey||e.metaKey)return;
    e.preventDefault();
    const step=e.shiftKey?10:1;
    if(state.nodeEdit?.active!=null){nudgeNode([arrows[0]*step,arrows[1]*step,0]);return;}
    if(editablePart()&&!state.tool&&canEditCanvas()&&!state.nodeEdit){
      partActions.move([arrows[0]*step,arrows[1]*step,0]);
    }else{turn(camera,arrows[0]*12,-arrows[1]*12);drawSoon();}
  });
}
async function finishTransform(tool,pivot,part){
  const {offset,rotation,bend,scale,pull}=state.preview;
  if(tool==="bend"){
    const base=current();
    const build=pull?()=>applyPulls(base,pull.plans,offset):
      ()=>checkModel("sculpt",base,selected(),bend.instance,offset,bend.position,bend.parameter);
    const applied=await commit(build,pull?"形を調整しました。"+(adjustsSpread(pull)?"曲がりは下で選び直せます。":""):"曲げを反映しました。");
    if(applied&&pull&&adjustsSpread(pull)){state.lastPull={base,pull,bend,offset,result:current()};renderChrome();}
    if(applied&&bend.loop)keepLoopInView(part);
    return;
  }
  state.tool=null;
  if(tool==="scale"){
    const applied=await commit(()=>resizePart(current(),part,pivot,scale),"大きさを変えました。");
    if(applied)keepLoopInView(part);
    return;
  }
  const group=attachedParts(current(),part), together=group.length>1?"（くっついた部品も一緒に）":"";
  commit(()=>tool==="rotate"?moveParts(current(),group,[0,0,0],rotation,pivot):moveParts(current(),group,offset),
    (tool==="rotate"?"部品を回しました。":"部品を移動しました。")+together);
}
function keepLoopInView(part){
  const ids=new Set(targetsFor(part));
  const loops=model().strands.filter(cord=>cord.closed&&ids.has(cord.id)&&state.selected.has(cord.id));
  const {width,height}=visibleArea();
  const offset=keepVisibleOffset(loops.flatMap(cord=>cord.points.map(view.screen)),width,height,28);
  if(offset.some(Boolean)){moveViewport(camera,bounds,stage.clientWidth,stage.clientHeight,{from:[0,0],to:offset,factor:1});drawSoon();}
}

/* ---------------- files ---------------- */
function download(filename,data,type="application/json"){
  const url=URL.createObjectURL(new Blob([data],{type}));
  const a=el("a");a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportWorkspace(){download(exportFilename(current().title,".json"),serialize(current()));say("作品を書き出しました。");}
function exportMaking(rows,estimate){
  const purchase=estimate.groups.map(g=>g.profile.label+"／"+g.color+" "+g.stockPieces+"本・"+g.packs+"包装（試算）");
  const text=[current().title,"単位 "+units(),"水引, 経路長, 入力した余長, 切り出し長, 端の数",
    ...rows.map((m,i)=>[i+1,fmt(m.path),m.extra??"未入力",m.cut===null?"未計算":fmt(m.cut),m.ends].join(" / ")),
    "購入量",...purchase,estimate.scaleMissing?"尺度が未設定。":"未入力 "+estimate.missing+"本、販売長に納まらない "+estimate.tooLong+"本。",
    "購入量は入力値で試算。固定強度は未確認。"].join("\n");
  download(exportFilename(current().title,"-制作メモ.txt"),text,"text/plain;charset=utf-8");
}
function renameWork(){
  if(state.busy||state.mode==="compare")return;
  $("name-input").value=current().title;
  $("name-dialog").returnValue="";
  $("name-dialog").showModal();
}

/* ---------------- variants menu ---------------- */
function renderVariantMenu(){
  const menu=$("variant-menu");
  menu.replaceChildren();
  const save=button("現在の作品を案として残す",()=>{
    if(state.busy)return;
    if(state.points){say(finishDrawingMessage,true);return;}
    if(variants.length>=4){say("案は4件までです。不要な案を外すか、作品を書き出してください。",true);return;}
    variants.push(structuredClone(current()));state.variant=variants.length-1;
    say("現在の作品を案 "+variants.length+" として残しました。");persist();render();
  },{icon:"variants",disabled:state.busy||state.mode==="compare"||Boolean(state.points)});
  save.id="save-variant";save.setAttribute("role","menuitem");
  menu.append(save);
  if(variants.length){
    menu.append(el("hr"),el("p","案（最大4件）","menu-label"));
    variants.forEach((v,i)=>{
      const r=el("div","","menu-row");
      r.append(el("span","案 "+(i+1)+" · "+v.title),
        button("比較",()=>{menu.hidePopover();state.variant=i;if(state.mode==="compare"){$("variant").value=String(i);refreshGeometry();render();}else setMode("compare");},
          {name:"案 "+(i+1)+" と比較",disabled:Boolean(state.points)}),
        button("",()=>{variants.splice(i,1);if(state.variant>=variants.length)state.variant=Math.max(0,variants.length-1);
          if(!variants.length&&state.mode==="compare")setMode("edit");
          else if(state.mode==="compare"){fillVariantSelect();refreshGeometry();}
          persist();renderVariantMenu();render();say("案 "+(i+1)+" を外しました。");},
          {icon:"close",className:"icon-button",name:"案 "+(i+1)+" を外す"}));
      menu.append(r);
    });
  }
  if(state.mode==="compare"){
    const close=button("比較を終える",()=>setMode("edit"),{icon:"close"});
    close.setAttribute("role","menuitem");
    menu.append(el("hr"),close);
  }
}

/* ---------------- keyboard ---------------- */
function onKey(e){
  if(e.target.closest?.("input,textarea,select,dialog,[contenteditable]"))return;
  if(itemMenuOpen()&&e.key==="Escape"){closeItemMenu(true);return;}
  if(document.querySelector(":popover-open")&&e.key==="Escape")return;
  const key=e.key, plain=!e.ctrlKey&&!e.metaKey&&!e.altKey;
  if(state.nodeEdit&&plain){
    if(key==="Escape"||(key==="Enter"&&e.target===stage)){e.preventDefault();finishNodeEdit();return;}
    if((key==="Delete"||key==="Backspace")&&e.target===stage&&state.nodeEdit.active!=null){e.preventDefault();removeActiveNode();return;}
    if((key==="["||key==="]")&&e.target===stage){cycleNode(key==="]"?1:-1);return;}
  }
  if(key==="ContextMenu"||(key==="F10"&&e.shiftKey)){
    if(state.selected.size&&canEditCanvas()){e.preventDefault();openItemMenu(null);}
    return;
  }
  if(key==="Escape"){
    if(state.attachFrom){cancelAttach();return;}
    if(state.crossing){
      if(state.crossing.nearby!=null){const anchor=state.crossing.nearby;state.crossing.nearby=null;renderChrome();$("crossing-grips").children[anchor]?.focus({preventScroll:true});}
      else closeCrossingPick();
      return;
    }
    if(state.points){discardDrawing();return;}
    if(state.tool||state.preview){clearTool();render();return;}
    if(state.mode==="compare"){setMode("edit");return;}
    if(state.selected.size){clearSelection();return;}
    if(compact()&&sheet.detent!=="closed"){sheet.close();return;}
    if(state.clean){state.clean=false;render();return;}
    return;
  }
  if((e.ctrlKey||e.metaKey)&&key.toLowerCase()==="z"){e.preventDefault();restore(e.shiftKey?"redo":"undo");return;}
  if((e.ctrlKey||e.metaKey)&&key.toLowerCase()==="y"){e.preventDefault();restore("redo");return;}
  if((e.ctrlKey||e.metaKey)&&key.toLowerCase()==="s"){e.preventDefault();exportWorkspace();return;}
  // Character-key shortcuts act only while the canvas has focus (WCAG 2.1.4).
  if(e.target!==stage)return;
  if(["1","3","7"].includes(key)&&!e.altKey&&!e.metaKey){
    if(viewLocked())return;
    // Ctrl+number is taken by the browser, so pressing the key again shows the opposite side.
    const views={"1":[[0,0],[180,0]],"3":[[90,0],[270,0]],"7":[[0,88],[0,-88]]}[key];
    const same=(a,b)=>Math.abs(((a[0]-b[0])%360+360)%360)<.5&&Math.abs(a[1]-b[1])<.5;
    const flip=e.ctrlKey||same(camera.angles,views[0]);
    camera.angles=[...views[flip?1:0]];
    if(state.crossing)closeCrossingPick();
    drawSoon();return;
  }
  if(!plain)return;
  const lower=key.toLowerCase();
  if(lower==="f"){refreshGeometry(true);return;}
  if(key==="?"){$("keys-dialog").showModal();return;}
  if(state.mode==="compare")return;
  if(key==="["||key==="]"){cycleCord(key==="]"?1:-1);return;}
  if(!canEditCanvas()&&!state.points)return;
  if(lower==="o"&&!state.points){insertLoop();return;}
  if(lower==="p"&&!state.points){startPath();return;}
  if(lower==="n"&&(state.nodeEdit||!$("tool-nodes").hidden)){state.nodeEdit?finishNodeEdit():startNodeEdit();return;}
  if(key==="Delete"&&editablePart()){e.preventDefault();partActions.remove();return;}
  const tool={b:"bend",r:"rotate",s:"scale"}[lower];
  if(tool&&!$("tool-"+tool).hidden)chooseTool(tool);
}

/* ---------------- start ---------------- */
async function start(){
  applyIcons();setupTips();
  $("back-to-colour").addEventListener("click",async event=>{
    event.preventDefault();
    await saveQueue;
    if(state.unsaved){say("まだ保存できていません。作品メニューから書き出して保管してください。",true);return;}
    location.href="../?work="+encodeURIComponent(workId);
  });
  library=await fetch(new URL("../library.json",import.meta.url)).then(r=>{if(!r.ok)throw new Error("作例の読み込みに失敗しました。");return r.json();});
  library.empty=emptyWorkspace();
  let restored;
  try{
    storageSnapshot=store.getItem(storageKey);
    restored=loadDraft(store);
  }catch{say("保存データを読み込めませんでした。作例を表示します。",true);}
  // A work that is no longer on this device must not come back as a sample under its name.
  if(!restored&&workId!==legacyWork&&storageSnapshot===null){location.replace("../?work="+encodeURIComponent(workId));return;}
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
  atmosphere=createAtmosphere($("atmosphere"),{still:()=>matchMedia("(prefers-reduced-motion:reduce)").matches});
  setGround(readStudio(localStorage).ground);
  addEventListener("pointerdown",e=>{lastPress=[e.clientX,e.clientY];},{capture:true,passive:true});
  for(const b of document.querySelectorAll("[data-ground-choice]"))b.onclick=()=>{
    setGround(b.dataset.groundChoice);render();
    try{updateStudio(localStorage,()=>({ground}));}catch{/* The choice still holds until the page closes. */}
  };
  addEventListener("storage",e=>{if(e.key===studioKey){const next=readStudio(localStorage).ground;if(next!==ground){setGround(next);render();}}});
  sheet=createSheet($("inspector"),$("sheet-handle"),{onChange(detent,{bottom,right}){
    $("workarea").style.setProperty("--dock-lift",bottom?bottom+"px":"0px");
    $("workarea").style.setProperty("--dock-shift",right?right/2+"px":"0px");
    if(detent==="closed"){
      state.sheetView=null;
      if(sheetShift&&sheetShift.after.every((v,i)=>Math.abs(v-camera.pan[i])<1e-6)){camera.pan=[...sheetShift.pan];drawSoon();}
      sheetShift=null;
    }
    renderChrome();
    keepClearOfSheet();
  }});
  gizmo=createGizmo($("gizmo"),{angles:()=>camera.angles,turn:(dx,dy)=>{if(state.points||state.tool==="rotate")return;turn(camera,dx,dy);drawSoon();},
    snap:(angles,name)=>{if(viewLocked())return;camera.angles=angles;if(state.crossing)closeCrossingPick();say(name+"から表示しています。");drawSoon();}});
  stage.addEventListener("pointerdown",()=>{if(document.activeElement!==stage)stage.focus({preventScroll:true});});
  refreshGeometry();setupSurface(stage,()=>view,false);setupSurface(secondStage,()=>secondView,true);
  new ResizeObserver(()=>{atmosphere.leave($("surfaces").getBoundingClientRect());drawSoon();}).observe($("surfaces"));
  matchMedia("(max-width:999px)").addEventListener("change",()=>{state.sheetView=null;render();});
  // top bar
  anchorPopover($("file-menu"),$("menu-trigger"),{align:"end"});
  anchorPopover($("variant-menu"),$("variants-trigger"),{align:"end"});
  $("variant-menu").addEventListener("beforetoggle",e=>{if(e.newState==="open")renderVariantMenu();});
  $("title").onclick=renameWork;
  $("rename").onclick=renameWork;
  $("new-work").onclick=()=>newFromLibrary("empty");
  for(const b of document.querySelectorAll("[data-example]"))b.onclick=()=>newFromLibrary(b.dataset.example);
  $("show-keys").onclick=()=>$("keys-dialog").showModal();
  $("undo").onclick=()=>restore("undo");$("redo").onclick=()=>restore("redo");
  // outline (desktop)
  $("outline-tree").onclick=()=>{state.outline="tree";renderOutline();};
  $("outline-add").onclick=()=>{state.outline="add";renderOutline();};
  // inspector
  for(const b of $("tabs").querySelectorAll("[data-panel]"))b.onclick=()=>openPanel(b.dataset.panel);
  $("close-inspector").onclick=()=>{sheet.close();};
  // canvas tools
  $("tool-color").onclick=openQuickPalette;
  $("tool-add").onclick=()=>openSheetView("add");
  $("tool-outline").onclick=()=>openSheetView("outline");
  $("tool-props").onclick=()=>openPanel("design");
  $("pick-crossing").onclick=()=>startCrossingPick();
  $("cancel-crossing").onclick=closeCrossingPick;
  $("confirm-crossing").onclick=async()=>{
    const choice=state.crossing, entry=choice?.hits?.[choice.index];
    if(!entry||choice.workspace!==current())return;
    if(entry.id){if(await flipCrossing(entry.id))await startCrossingPick(entry.id);}
    else await commit(()=>recordCrossing(current(),entry.hit),"交差を登録しました。");
  };
  $("tool-loop").onclick=$("start-loop").onclick=()=>insertLoop();
  $("tool-count").onclick=openCountPopover;
  $("start-knot").onclick=()=>addKnot("awaji");
  $("single-select").onclick=()=>setSingle(!state.single);
  for(const b of $("bend-shape").querySelectorAll("[data-shape]"))b.onclick=()=>setBendShape(b.dataset.shape);
  $("cancel-attach").onclick=()=>{if(state.attachFrom)cancelAttach();else{state.lastAttach=null;renderChrome();}};
  for(const b of $("attach-style").querySelectorAll("[data-style]"))b.onclick=()=>setAttachStyle(b.dataset.style);
  $("tool-nodes").onclick=()=>state.nodeEdit?finishNodeEdit():startNodeEdit();
  $("node-prev").onclick=()=>cycleNode(-1);
  $("node-next").onclick=()=>cycleNode(1);
  for(const b of $("node-kind").querySelectorAll("[data-kind]"))b.onclick=()=>setNodeKind(b.dataset.kind);
  $("node-remove").onclick=removeActiveNode;
  $("node-done").onclick=finishNodeEdit;
  // A press outside the item menu only closes it, as with any menu: it does not also act on the work.
  document.addEventListener("pointerdown",event=>{
    if(!itemMenuOpen()||$("item-menu").contains(event.target))return;
    closeItemMenu(false);
    if(event.target===stage){event.stopPropagation();event.preventDefault();}
  },true);
  $("tool-path").onclick=$("start-empty").onclick=startPath;
  $("start-library").onclick=()=>{if(compact())openSheetView("add");else{state.outline="add";renderOutline();$("outline-body").querySelector("button")?.focus();}};
  for(const tool of shapeTools)$("tool-"+tool).onclick=()=>chooseTool(tool);
  $("tool-clear").onclick=()=>{if(state.tool){clearTool();render();}else clearSelection();};
  $("pick-prev").onclick=()=>cyclePick(-1);
  $("pick-next").onclick=()=>cyclePick(1);
  $("pick-all").onclick=()=>{for(const id of state.pickCandidates)state.selected.add(id);render();};
  $("multi-select").onclick=()=>{state.multi=!state.multi;renderChrome();say(state.multi?"水引を押すと選択に加えます。":"押した水引だけを選びます。");};
  $("zoom").onclick=()=>{refreshGeometry(true);};
  $("clean-view").onclick=()=>{state.clean=!state.clean;if(state.clean)clearTool();render();};
  // drawing
  $("path-undo").onclick=()=>restore("undo");$("path-redo").onclick=()=>restore("redo");
  $("finish-path").onclick=async()=>{
    const points=state.points;
    let created;
    const count=state.addCount;
    if(points&&await commit(()=>{
      created=addPath(current(),points);
      const lanes=count>1?offsetStrands(created.workspace,created.instance,count):created.workspace;
      // A paper cord bends rather than folds: drawn corners start rounded, and can be set back to sharp.
      return points.length>2?roundCorners(lanes,created.instance,defaultCorner):lanes;
    },(count>1?count+"本の経路を追加しました。":"水引の経路を追加しました。")+(points.length>2?"角の丸みは長押しで変えられます。":""),{allowDrawing:true})){
      cancelPath();state.selected=new Set(count>1?strandsForPart(created.instance):[created.cord]);render();
    }
  };
  $("cancel-path").onclick=discardDrawing;
  // compare
  $("variant").onchange=()=>{state.variant=Number($("variant").value);$("comparison-caption").textContent="保存案 "+(state.variant+1);refreshGeometry();renderPanel();};
  for(const layout of ["pair","current","saved"])$("compare-"+layout).onclick=()=>{state.comparison=layout;renderChrome();drawSoon();};
  $("compare-close").onclick=()=>setMode("edit");
  // files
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
    },"作品を読み込みました。元に戻すで前の作品に戻せます。",{openingFile:true});
  };
  $("export").onclick=$("export-unsaved").onclick=exportWorkspace;
  $("reload-draft").onclick=()=>{
    checkForNewerDraft();
    if(draftChange!=="updated"||state.busy||state.unsaved)return;
    if(state.points){say(finishDrawingMessage,true);return;}
    location.reload();
  };
  addEventListener("storage",event=>{if(event.key===store.key||event.key===null)checkForNewerDraft();});
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")checkForNewerDraft();});
  checkForNewerDraft();
  $("name-dialog").onclose=()=>{
    if($("name-dialog").returnValue==="apply"&&$("name-input").value.trim())
      commit(()=>({...current(),title:$("name-input").value.trim()}),"作品名を変更しました。",{allowDerived:true});
  };
  window.addEventListener("keydown",onKey);
  for(const canvas of [stage,secondStage]){
    canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();clearTool();say("3D表示を復旧しています。作品は書き出せます。",true);});
    canvas.addEventListener("webglcontextrestored",()=>{
      try{
        if(canvas===stage)view=createView(canvas);else secondView=createView(canvas);
        refreshGeometry();render();say("3D表示が復旧しました。");
      }catch{say("3D表示を復旧できません。作品を書き出してから開き直してください。",true);}
    });
  }
  if($("status").textContent==="作品を開いています。")say(restored?.recovered?"破損前の下書きを復元しました。内容を確認してください。":
    restored?"下書きを復元しました。":"あわじ結びを開きました。水引を押して選べます。");
  render();
  // A view restored from another window size may leave the work off screen.
  const points=model().strands.flatMap(c=>c.points.filter((_,i)=>i%4===0));
  if(points.length){
    view.draw(camera,{selected:selected()});
    const {width,height}=visibleArea();
    const inside=points.filter(p=>{const [x,y]=view.screen(p);return x>=0&&y>=0&&x<=width&&y<=height;}).length;
    if(inside<points.length*.5)refreshGeometry(true);
  }
  document.documentElement.dataset.ready="true";
}

/* ---------------- 本数 on the toolbar ---------------- */
/** The part whose count the toolbar shows: the selected part, or null for the count of new parts. */
function countTarget(){return state.selected.size?activePart():null;}
function renderCountTool(hasSelection){
  const control=$("tool-count"), part=countTarget();
  const info=part?strandState(current(),part):null;
  control.hidden=hasSelection&&!info;
  control.disabled=state.busy||derived();
  const value=info?info.count:state.addCount;
  const label=control.querySelector(".icon-label");
  if(label)label.textContent=value+"本";
  control.setAttribute("aria-label",(info?"本数 ":"置く本数 ")+value+"本");
  control.title=info?"選んだ部品の本数":"これから置く本数";
}
function openCountPopover(){
  const popover=$("count-popover"), trigger=$("tool-count");
  if(typeof popover.showPopover!=="function"){if(state.selected.size)openPanel("design");else openSheetView("add");return;}
  if(popover.matches(":popover-open")){popover.hidePopover();return;}
  clearTool();renderChrome();drawSoon();
  fillCountPopover();
  popover.showPopover();
  place(popover,trigger,{align:"start",above:true,gap:10});
  popover.querySelector("button:not(:disabled)")?.focus();
}
function fillCountPopover(){
  const popover=$("count-popover"), part=countTarget();
  const info=part?strandState(current(),part):null;
  const label=info?"本数":"置く本数";
  const box=stepper({value:info?info.count:state.addCount,label,disabled:state.busy||Boolean(info?.reason),
    onChange:async n=>{
      const pressedLabel=document.activeElement?.getAttribute("aria-label");
      if(info)await setStrands(part,n);
      else ctx.setAddCount(n);
      if(!popover.matches(":popover-open"))return;
      fillCountPopover();
      refocusStepper("count-popover",label,pressedLabel);
    }});
  popover.replaceChildren(el("h2",info?partName(part):"これから置く本数"),box,
    el("p",info?.reason??(!info?"輪・描く・結びの型に使います。":info.kind==="knot"?"型から作り直します。引いた形は元に戻ります。":"束の本数を変えます。"),"note"));
  applyIcons(popover);
}

function openQuickPalette(){
  const popover=$("quick-palette"), trigger=$("tool-color");
  if(typeof popover.showPopover!=="function"){openPanel("design");return;}
  if(popover.matches(":popover-open")){popover.hidePopover();return;}
  clearTool();renderChrome();drawSoon();
  const ids=selected();
  const colors=new Set(model().strands.filter(c=>state.selected.has(c.id)).map(c=>c.color.toLowerCase()));
  const grid=toneGrid(colors,color=>{popover.hidePopover();applyColor(ids,color);trigger.focus();});
  popover.replaceChildren(el("h2","色 · "+ids.length+"本"),grid,
    button("詳しい配色",()=>{popover.hidePopover();openPanel("design");},{className:"text-button"}));
  popover.showPopover();
  place(popover,trigger,{align:"start",above:true,gap:10});
  grid.querySelector("[tabindex='0']").focus();
}

/* ---------------- 長押しメニュー (the selected part's own actions) ---------------- */
const itemMenuOpen=()=>$("item-menu").matches(":popover-open");
function closeItemMenu(refocus){
  if(!itemMenuOpen())return;
  $("item-menu").hidePopover();
  if(refocus)stage.focus({preventScroll:true});
}
/** Parts the selection runs through. */
function selectedParts(){
  const parts=new Set();
  for(const c of current().design.scene.cords)if(state.selected.has(c.id))for(const r of c.route)parts.add(r.instance);
  return [...parts];
}
/** Open at a screen point (long press, right click) or, from the keyboard, at the selection's centre. */
function openItemMenu(at,type="keyboard"){
  const menu=$("item-menu");
  if(!state.selected.size)return;
  clearTool();
  for(const open of document.querySelectorAll(".popover-panel:popover-open,.menu:popover-open"))if(open!==menu)open.hidePopover();
  fillItemMenu();
  if(!itemMenuOpen())menu.showPopover();
  const point=at??(()=>{const box=stage.getBoundingClientRect(),[x,y]=view.screen(toolCenter(activePart()));return [box.left+x,box.top+y];})();
  // Above the finger so the hand does not cover it (below a mouse pointer), always kept on screen.
  const width=menu.offsetWidth, height=menu.offsetHeight, [x,y]=point;
  let top=type==="touch"?y-36-height:y+8;
  if(top<8&&type==="touch")top=y+36;
  top=Math.max(8,Math.min(top,innerHeight-height-8));
  menu.style.setProperty("--menu-left",Math.max(8,Math.min(x-width/2,innerWidth-width-8))+"px");
  menu.style.setProperty("--menu-top",top+"px");
  if(type==="touch")menu.focus({preventScroll:true});
  else menu.querySelector("button:not(:disabled)")?.focus({preventScroll:true});
  render();
}
function fillItemMenu(){
  const menu=$("item-menu"), ids=selected(), part=activePart(), parts=selectedParts();
  if(!ids.length){closeItemMenu(false);return;}
  const after=action=>async()=>{closeItemMenu(false);await action();};
  const colors=new Set(model().strands.filter(c=>state.selected.has(c.id)).map(c=>c.color.toLowerCase()));
  const grid=toneGrid(colors,color=>{applyColor(selected(),color);fillItemMenu();});
  const blocks=[el("h2",selectionText()),grid];
  const info=part&&!derived()?strandState(current(),part):null;
  if(info){
    blocks.push(stepper({value:info.count,label:"本数",disabled:state.busy||Boolean(info.reason),
      onChange:async n=>{
        const pressedLabel=document.activeElement?.getAttribute("aria-label");
        await setStrands(part,n);
        if(!itemMenuOpen())return;
        fillItemMenu();
        refocusStepper("item-menu","本数",pressedLabel);
      }}));
    if(info.reason)blocks.push(el("p",info.reason,"note"));
  }
  const corners=part&&!derived()?cornerState(current(),part):null;
  if(corners)blocks.push(cornerControl(part,corners,info?.reason));
  const list=el("div","","menu-list");
  if(part&&!derived()&&curveState(current(),part))list.append(button("点を編集",after(()=>startNodeEdit(part)),{icon:"nodes",key:"nodes"}));
  const lead=selectionLead();
  if(state.single||(lead&&bundleOf(current(),lead).length>1))
    list.append(button(state.single?"束ごと選ぶ":"1本ずつ選ぶ",after(()=>setSingle(!state.single)),{icon:"cords",key:"single"}));
  const editable=editablePart();
  if(editable)list.append(button("複製",after(partActions.duplicate),{icon:"copy",key:"duplicate"}));
  const others=current().design.scene.instances.length>1;
  if(parts.length===2&&!derived())
    list.append(button("この2つをくっつける",after(()=>attachTo(parts[1],parts[0])),{icon:"link",key:"attach"}));
  else if(editable&&others)list.append(button("くっつける…",after(()=>startAttach(part)),{icon:"link",key:"attach"}));
  if(part&&attachedParts(current(),part).length>1)
    list.append(button("外す",after(()=>commit(()=>detachPart(current(),part),"「"+partName(part)+"」をほかの部品から外しました。")),{icon:"unlink",key:"detach"}));
  list.append(button("詳細",after(()=>openPanel("design",{sheetDetent:"half"})),{icon:"sliders",key:"details"}));
  if(editable)list.append(button("削除",after(partActions.remove),{icon:"trash",className:"danger",key:"remove"}));
  for(const b of list.children)b.disabled=b.disabled||state.busy;
  menu.replaceChildren(...blocks,list);
  menu.tabIndex=-1;
  applyIcons(menu);
}

/* ---------------- 角の丸み ---------------- */
const defaultCorner=.5;
let cornerTimer=0;
/** A slider that re-shapes the corners while it moves; one undo step per series of moves. */
function cornerControl(part,info,shown){
  const box=el("div","","corner-control");
  const id="corner-amount";
  const label=el("label","角の丸み");
  label.htmlFor=id;
  const value=el("output",Math.round(info.amount*100)+"%");
  const range=el("input");
  Object.assign(range,{type:"range",id,min:0,max:100,step:5,value:Math.round(info.amount*100),disabled:state.busy||Boolean(info.reason)});
  range.setAttribute("aria-valuetext",value.textContent);
  value.htmlFor=id;
  const apply=async()=>{
    cornerTimer=0;
    const amount=Number(range.value)/100;
    if(state.busy){cornerTimer=setTimeout(apply,80);return;}
    const replace=state.lastRound?.part===part&&state.lastRound.result===current();
    if(await commit(()=>roundCorners(current(),part,amount),"角の丸みを"+range.value+"%にしました。",{replace}))
      state.lastRound={part,result:current()};
  };
  // While the thumb is held, the rest of the menu steps aside so the corners can be watched.
  const peek=on=>$("item-menu").classList.toggle("peeking",on);
  range.addEventListener("pointerdown",()=>peek(true));
  for(const type of ["pointerup","pointercancel","blur"])range.addEventListener(type,()=>peek(false));
  range.addEventListener("input",()=>{
    value.textContent=range.value+"%";
    range.setAttribute("aria-valuetext",value.textContent);
    clearTimeout(cornerTimer);
    cornerTimer=setTimeout(apply,120);
  });
  const head=el("div","","corner-head");
  head.append(label,value);
  box.append(head,range);
  if(info.reason&&info.reason!==shown)box.append(el("p",info.reason,"note"));
  return box;
}

/* ---------------- くっつける ---------------- */
function startAttach(part){
  if(!part)return;
  state.attachFrom=part;
  clearTool();
  // Show the whole work so the other part is in view.
  refreshGeometry(true);
  say("くっつける相手の水引を押してください。");
  render();
}
function cancelAttach(){
  state.attachFrom=null;
  say("くっつけるのをやめました。");
  render();
}
async function attachTo(target,from=state.attachFrom,at){
  if(!from)return;
  // Pressing the part itself keeps the choice open: the person is still looking for the other one.
  if(target===from){say("「"+partName(from)+"」以外の部品を押してください。",true);return;}
  state.attachFrom=null;
  const base=current(), style=state.attachStyle;
  const label="「"+partName(from)+"」を「"+partName(target)+"」に"+(style==="along"?"沿わせて":"")+"くっつけました。一緒に動きます。";
  if(await commit(()=>attachParts(base,from,target,{at,style}),label)){
    state.lastAttach={base,from,target,at,result:current()};
    select(targetsFor(from));
  }else render();
}
const lastAttachAdjustable=()=>Boolean(state.lastAttach&&state.lastAttach.result===current());
/** くっつけ方: chosen before pressing the other part, or changed right after (one undo step). */
async function setAttachStyle(style){
  if(state.busy)return;
  state.attachStyle=style;
  const label=attachStyles.find(x=>x.key===style).label;
  if(state.attachFrom||!lastAttachAdjustable()){renderChrome();say("くっつけ方を「"+label+"」にしました。");return;}
  const {base,from,target,at}=state.lastAttach;
  if(await commit(()=>attachParts(base,from,target,{at,style}),"くっつけ方を「"+label+"」にしました。",{replace:true}))
    state.lastAttach={...state.lastAttach,result:current()};
  renderChrome();
}
/** Where on a part a press landed: the nearest point of its cords on screen. */
function pressedPoint(part,at,renderer){
  const ids=new Set(targetsFor(part));
  let best=null;
  for(const cord of model().strands)if(ids.has(cord.id))for(const point of cord.points){
    const [x,y]=renderer.screen(point), d=Math.hypot(x-at[0],y-at[1]);
    if(!best||d<best.d)best={d,point};
  }
  return best?.point;
}

/* ---------------- 点を編集 (Bézier points and handles) ---------------- */
const svgNS="http://www.w3.org/2000/svg";
function nodeInfo(){
  if(!state.nodeEdit)return null;
  const info=curveState(current(),state.nodeEdit.part);
  return info&&!info.reason?info:null;
}
const placementFor=part=>current().design.scene.instances.find(i=>i.id===part);
function startNodeEdit(part=activePart()){
  if(!part||state.busy)return;
  const info=curveState(current(),part);
  if(!info){say("点を編集できるのは、描いた経路や輪の部品です。",true);return;}
  if(info.reason){say(info.reason,true);return;}
  closeItemMenu(false);
  clearTool();
  state.lastPull=null;
  state.nodeEdit={part,active:null,draft:null,lastTap:null};
  state.selected=new Set(strandsForPart(part));
  say("点を押して選び、点や取っ手を引いて形を整えます。線の上を押すと点が増えます。");
  render();
  stage.focus({preventScroll:true});
}
function finishNodeEdit(){
  if(!state.nodeEdit)return;
  state.nodeEdit=null;
  say("点の編集を終えました。");
  render();
}
function nodeKindLabel(item){return item.smooth?"なめらか":"角";}
function renderNodeChip(editing){
  const chip=$("node-chip"), info=editing?nodeInfo():null;
  chip.hidden=!info;
  if(!info)return;
  const {active}=state.nodeEdit, n=info.nodes.length, item=active!=null?info.nodes[active]:null;
  $("node-label").textContent=item?"点 "+(active+1)+"/"+n:n+"点";
  for(const b of $("node-kind").querySelectorAll("[data-kind]")){
    pressed(b,Boolean(item)&&(b.dataset.kind==="smooth")===item.smooth);
    b.disabled=state.busy||!item;
  }
  $("node-remove").disabled=state.busy||!item||n<=(info.closed?3:2);
  for(const id of ["node-prev","node-next","node-done"])$(id).disabled=state.busy;
}
function drawNodes(){
  const guide=$("node-guide"), lanes=$("node-preview");
  const info=state.nodeEdit&&!state.clean?nodeInfo():null;
  const draft=info?state.nodeEdit.draft:null;
  guide.toggleAttribute("hidden",!info);
  lanes.toggleAttribute("hidden",!draft);
  if(!info)return;
  const placement=placementFor(state.nodeEdit.part), nodes=draft??info.nodes, active=state.nodeEdit.active;
  let shape;
  try{shape=curveGuide(placement,nodes,info.closed);}catch{return;}
  const at=point=>view.screen(point);
  const make=(tag,attrs)=>{const node=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);return node;};
  const parts=[make("polyline",{class:"node-line",points:shape.line.map(p=>at(p).join(",")).join(" ")})];
  if(active!=null&&shape.anchors[active]){
    const [x,y]=at(shape.anchors[active]);
    for(const side of ["in","out"]){
      const tip=shape.handles[active][side];
      if(!tip)continue;
      const [hx,hy]=at(tip);
      parts.push(make("line",{class:"node-arm",x1:x,y1:y,x2:hx,y2:hy}),make("circle",{class:"node-handle",cx:hx,cy:hy,r:6}));
    }
  }
  shape.anchors.forEach((point,i)=>{
    const [x,y]=at(point), cls="node-anchor"+(i===active?" active":"");
    // Smooth points are round, corner points square, as in drawing tools.
    parts.push(nodes[i].smooth?make("circle",{class:cls,cx:x,cy:y,r:7}):make("rect",{class:cls,x:x-6.5,y:y-6.5,width:13,height:13,rx:2}));
  });
  guide.replaceChildren(...parts);
  if(draft){
    let shapes=[];
    try{shapes=previewLanes(current(),state.nodeEdit.part,draft,info.closed);}catch{}
    const unitsPerPixel=(()=>{const a=view.onViewPlane(0,0),b=view.onViewPlane(10,0);return a&&b?Math.hypot(...b.map((v,i)=>v-a[i]))/10:1;})();
    lanes.replaceChildren(...shapes.map(lane=>make("polyline",{points:lane.points.map(p=>at(p).join(",")).join(" "),
      stroke:lane.color,"stroke-width":Math.max(1.5,lane.radius*2/unitsPerPixel)})));
  }
}
function nodeGestureStart(origin,type,renderer){
  const info=nodeInfo(), base={nodeMode:true,workspace:current(),generation:gestureGeneration};
  if(!info||state.busy)return base;
  const placement=placementFor(state.nodeEdit.part), radius=type==="touch"?22:10;
  const shape=curveGuide(placement,info.nodes,info.closed), {active}=state.nodeEdit, targets=[];
  // The handles of the chosen point come first: they sit close to it.
  if(active!=null)for(const side of ["in","out"]){
    const tip=shape.handles[active]?.[side];
    if(tip)targets.push({kind:"handle",index:active,side,position:renderer.screen(tip),radius});
  }
  shape.anchors.forEach((point,index)=>targets.push({kind:"anchor",index,position:renderer.screen(point),radius}));
  return {...base,info,placement,hit:nearestHandle(origin,targets),from:renderer.onViewPlane(...origin),tolerance:type==="touch"?24:12};
}
function nodeGestureDrag(context,at,renderer){
  const {hit,info,placement,from}=context;
  if(!hit||context.workspace!==current()||context.generation!==gestureGeneration)return false;
  const to=renderer.onViewPlane(...at);
  if(!to||!from)return true;
  const delta=toLocal(placement,to.map((v,i)=>v-from[i]));
  const nodes=info.nodes;
  state.nodeEdit.draft=hit.kind==="anchor"?moveNode(nodes,hit.index,delta):
    setHandle(nodes,hit.index,hit.side,nodes[hit.index][hit.side].map((v,i)=>v+delta[i]));
  if(hit.kind==="anchor")state.nodeEdit.active=hit.index;
  return true;
}
async function nodeGestureEnd(context,moved,at,type,renderer){
  const {hit,info,placement}=context;
  if(!info||!state.nodeEdit||context.workspace!==current())return;
  if(moved){
    const draft=state.nodeEdit.draft;
    if(hit&&draft)await commitNodes(draft,hit.kind==="anchor"?"点を動かしました。":"取っ手を動かしました。",hit.index);
    return;
  }
  if(hit?.kind==="anchor"){
    const now=performance.now(), last=state.nodeEdit.lastTap;
    state.nodeEdit.lastTap={index:hit.index,at:now};
    // A second tap on the same point switches it between 角 and なめらか.
    if(last?.index===hit.index&&now-last.at<400){
      state.nodeEdit.lastTap=null;
      setNodeKind(info.nodes[hit.index].smooth?"corner":"smooth");
      return;
    }
    state.nodeEdit.active=hit.index;
    say("点 "+(hit.index+1)+"/"+info.nodes.length+"（"+nodeKindLabel(info.nodes[hit.index])+"）。もう一度押すと角となめらかを切り替えます。");
    renderChrome();drawSoon();return;
  }
  if(hit)return;
  const near=nearestOnCurve(placement,info.nodes,info.closed,renderer.screen,at);
  if(near&&near.d<=context.tolerance){
    if(info.nodes.length>=64){say("点は64個までです。",true);return;}
    await commitNodes(insertNode(info.nodes,info.closed,near.segment,near.t),"点を追加しました。",near.segment+1);
    return;
  }
  if(state.nodeEdit.active!=null){state.nodeEdit.active=null;renderChrome();drawSoon();}
}
async function commitNodes(nodes,message,active){
  if(!state.nodeEdit)return false;
  const {part}=state.nodeEdit;
  const ok=await commit(()=>setCurve(current(),part,nodes),message);
  if(state.nodeEdit){
    state.nodeEdit.draft=null;
    if(ok&&active!==undefined)state.nodeEdit.active=active;
  }
  render();
  return ok;
}
function setNodeKind(kind){
  const info=nodeInfo(), i=state.nodeEdit?.active;
  if(!info||i==null)return;
  return commitNodes(setSmooth(info.nodes,info.closed,i,kind==="smooth"),kind==="smooth"?"点をなめらかにしました。取っ手で曲がり方を変えられます。":"点を角にしました。",i);
}
async function removeActiveNode(){
  const info=nodeInfo(), i=state.nodeEdit?.active;
  if(!info||i==null)return;
  let nodes;
  try{nodes=removeNode(info.nodes,info.closed,i);}catch(error){say(error.message,true);return;}
  await commitNodes(nodes,"点を削除しました。",Math.min(i,nodes.length-1));
}
function cycleNode(step){
  const info=nodeInfo();
  if(!info)return;
  const n=info.nodes.length, i=((state.nodeEdit.active??(step>0?-1:0))+step+n)%n;
  state.nodeEdit.active=i;
  say("点 "+(i+1)+"/"+n+"（"+nodeKindLabel(info.nodes[i])+"）");
  renderChrome();drawSoon();
}
function nudgeNode(offset){
  const info=nodeInfo(), i=state.nodeEdit?.active;
  if(!info||i==null||state.busy)return;
  commitNodes(moveNode(info.nodes,i,toLocal(placementFor(state.nodeEdit.part),offset)),"点を動かしました。",i);
}

start().catch(error=>say(error.message,true));
setupPwa({install:$("app-install"),update:$("app-update"),dialog:$("install-dialog"),
  beforeUpdate:()=>{
    if(!history||state.busy){say("検査が終わってから更新できます。");return false;}
    if(state.points||state.preview){say("現在の操作を確定するか取り消してから更新してください。");return false;}
    if(state.unsaved){say("未保存の変更があります。作品を書き出してから、アプリを閉じて開き直してください。",true);return false;}
    return true;
  },message:text=>say(text,true)});
new MutationObserver(()=>{
  const update=!$("app-update").hidden;
  $("menu-trigger").classList.toggle("menu-badge",update);
  $("menu-trigger").setAttribute("aria-label",update?"作品メニュー、更新あり":"作品メニュー");
}).observe($("app-update"),{attributeFilter:["hidden"]});
