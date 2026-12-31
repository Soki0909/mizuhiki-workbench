import {swatches} from "./studio/swatches.mjs";
import {compileDesign, recolorDesign} from "../../experiments/scene/design.mjs";
import {sculptDesignPoints} from "../../experiments/scene/design-sculpt.mjs";
import {axisRotation, compileScene, transformPoint, valueAt} from "../../experiments/scene/format.mjs";
import {validStock} from "./stock.mjs";

/** Colours given to new cords, in order; the same swatches as the colour screen. */
export const palette = ["紅","生成り","山吹","縹","常磐","墨"].map(name=>[name,swatches.find(s=>s.name===name).hex]);
export const format = "mizuhiki-workspace";
export const workspaceVersion = 2;
export const maxWorkspaceBytes = 3_000_000;
export const maxImportBytes = 12_000_000;
export const utf8Length = value => new TextEncoder().encode(value).byteLength;
const copy = structuredClone;
const pose = [0, 0, 0, 1];
const number = (value, limit = 10000) => Number.isFinite(value) && Math.abs(value) <= limit;
const refId = /^[a-z0-9][a-z0-9_.-]*$/i;
const failure = message => { throw new Error(message); };

export function makeWorkspace(seed, title = "名称未設定") {
  return {format, version:workspaceVersion, title, design:copy(seed), names:{}, groups:{}, allowance:{}, assets:[], stock:{}};
}
export function emptyWorkspace(title="無題の作品"){
  return makeWorkspace({format:"mizuhiki-design",version:1,
    scene:{format:"mizuhiki-scene",version:1,units:"design",parts:[],instances:[],cords:[],crossings:[]}},title);
}

export function validateWorkspace(value) {
  if (value?.format !== format || value.version !== workspaceVersion || typeof value.title !== "string" ||
      !value.title.trim() || value.title.length > 80 || !value.design?.scene) failure("この作品ファイルの形式を読み込めません。");
  serialize(value);
  const {scene} = value.design;
  if (!Array.isArray(scene.cords) || scene.cords.length > 42 ||
      !Array.isArray(scene.parts) || scene.parts.length > 64 || !Array.isArray(scene.instances) ||
      scene.instances.length > 64 || !scene.parts.every(p=>Array.isArray(p.paths) &&
      p.paths.every(p=>Array.isArray(p.segments) && p.segments.length <= 1024))) failure("この版で扱える作品の規模を超えています。");
  for (const field of ["names","groups","allowance"]) {
    const map = value[field];
    if (!map || typeof map !== "object" || Array.isArray(map)) failure("作品情報の形式を確認してください。");
  }
  const segments=scene.parts.reduce((n,p)=>n+p.paths.reduce((sum,path)=>sum+path.segments.length,0),0);
  if (segments>8000) failure("作品の経路がこの版の上限を超えています。");
  const cords = new Set(scene.cords.map(c=>c.id)), parts = new Set(scene.instances.map(i=>i.id));
  // An ID such as "constructor" would read a built-in property where a name or an allowance is looked up.
  if ([...cords,...parts].some(id=>id in {})) failure("部品か水引のIDに使えない名前があります。");
  if (Object.entries(value.names).some(([k,v])=>!parts.has(k)||typeof v!=="string"||v.length>80) ||
      Object.entries(value.allowance).some(([k,v])=>!cords.has(k)||!number(v)||v<0) ||
      Object.entries(value.groups).some(([k,v])=>!refId.test(k)||!Array.isArray(v)||!v.length||
      v.some(i=>!parts.has(i))||new Set(v).size!==v.length)) failure("部品・余長の参照が壊れています。");
  if(!value.stock||typeof value.stock!=="object"||Array.isArray(value.stock)||
    Object.entries(value.stock).some(([id,profile])=>!cords.has(id)||!validStock(profile))) failure("購入量の材料情報を読み込めません。");
  if (!Array.isArray(value.assets)||value.assets.length>12||new Set(value.assets.map(a=>a?.id)).size!==value.assets.length||
      !value.assets.every(asset=>typeof asset?.id==="string"&&refId.test(asset.id)&&typeof asset.title==="string"&&
        asset.title.trim()!==""&&asset.title.length<=60&&asset.provenance&&asset.seed?.scene?.parts?.length===1&&
        asset.seed.scene.instances?.length===1&&Array.isArray(asset.seed.scene.cords)&&asset.seed.scene.cords.length>0&&
        asset.seed.scene.cords.length<=42)) failure("ライブラリ資産の形式を読み込めません。");
  for(const asset of value.assets){
    try{compileScene(asset.seed.scene,{subdivisions:4});}
    catch{failure("ライブラリ資産「"+asset.title+"」の経路や参照が壊れています。");}
  }
  if(!scene.cords.length){
    const clean=emptyWorkspace().design;
    if(Object.keys(value.design).length!==Object.keys(clean).length||value.design.format!==clean.format||
      value.design.version!==clean.version||Object.keys(scene).length!==Object.keys(clean.scene).length||
      scene.format!==clean.scene.format||scene.version!==clean.scene.version||!["design","mm"].includes(scene.units)||
      scene.parts.length||scene.instances.length||!Array.isArray(scene.crossings)||scene.crossings.length)
      failure("白紙の作品に未接続の部品や構造情報があります。");
    return {scene,model:{strands:[],crossings:[],attachments:[]},sources:new Map(),
      report:{geometryStatus:"empty",minSelf:null,minBetween:null,crossingIssues:[],passages:[],bends:[]}};
  }
  return compileDesign(value.design, {subdivisions:16});
}

export function serialize(workspace){
  const file=JSON.stringify(workspace);
  if(utf8Length(file)>maxWorkspaceBytes)failure("作品ファイルが3 MBを超えます。資産や経路を減らしてください。");
  return file;
}
export function readWorkspace(text) {
  if(text.length>maxImportBytes||utf8Length(text)>maxImportBytes)failure("読み込めるファイルは12 MBまでです。");
  let workspace;
  try { workspace = JSON.parse(text); } catch { failure("作品ファイルのJSONを読み取れません。"); }
  if(workspace?.format===format&&workspace.version===1)workspace={...workspace,version:workspaceVersion,assets:[],stock:{}};
  if(workspace?.format===format&&workspace.version===workspaceVersion&&!Object.hasOwn(workspace,"stock"))workspace={...workspace,stock:{}};
  return workspace;
}
export function parseWorkspace(text) {
  const workspace=readWorkspace(text);
  return {workspace, compiled:validateWorkspace(workspace)};
}

export function freshId(scene, stem) {
  const used = new Set([...scene.parts,...scene.instances,...scene.cords,...(scene.attachments??[])].map(x=>x.id));
  for(let n=1;;n++){
    const id=stem+"-"+n;
    if(!used.has(id)) return id;
  }
}

export const selectedCords = (workspace, ids) => workspace.design.scene.cords.filter(c=>ids.includes(c.id));
export const hasDerivedBundles = workspace => (workspace.design.bundles??[]).some(bundle=>bundle.count>1);
export const derivedBundleNotice = "この旧形式の生成束は、観察・配色・比較・書き出しができます。生成された水引ごとの経路編集、部分抽出、制作条件の入力には独立した経路が必要です。";
export function requireExplicitRoutes(workspace) {
  if(hasDerivedBundles(workspace))failure(derivedBundleNotice);
}
export function recolor(workspace, ids, color, sources) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) failure("色は6桁のRGBで指定してください。");
  let design = workspace.design;
  const roots=sources??(hasDerivedBundles(workspace)?compileDesign(design).sources:new Map(design.scene.cords.map(c=>[c.id,c.id])));
  for(const id of ids){
    const root=roots.get(id);
    if(root)design=recolorDesign(design,id,root,color);
  }
  return {...workspace,design};
}

export function changeMaterial(workspace, ids, {diameter,minBend}) {
  if (!number(diameter,30)||diameter<=0 || (minBend!==null && (!number(minBend)||minBend<=0)))
    failure("径は0より大きく、最小曲げ半径は正の数か空欄にしてください。");
  const next=copy(workspace), design=next.design;
  if(minBend!==null&&design.scene.units!=="mm") failure("最小曲げ半径を使うには、制作欄で作品の尺度をmmに設定してください。");
  design.materials ??= [];
  design.materialByCord ??= [];
  if (!ids.length) return next;
  const material = "user-" + String(minBend).replace(".", "_");
  if (minBend!==null && !design.materials.some(m=>m.id===material))
    design.materials.push({id:material,minBendRadius:minBend,basis:"assumed"});
  const active = new Set(selectedCords(next,ids).map(c=>c.id));
  for(const cord of design.scene.cords) if(active.has(cord.id)) cord.radius=diameter/2;
  design.materialByCord=design.materialByCord.filter(x=>!active.has(x.cord));
  if(minBend!==null) for(const cord of active) design.materialByCord.push({cord,material});
  return next;
}

export function calibrateUnits(workspace, millimetresPerUnit){
  if(workspace.design.scene.units!=="design"||!number(millimetresPerUnit,100)||millimetresPerUnit<.01)
    failure("尺度には0.01〜100 mmの値を指定してください。");
  const next=copy(workspace), {scene}=next.design;
  const factor=millimetresPerUnit;
  scene.units="mm";
  next.calibration=factor;
  for(const item of scene.instances){
    item.translation=item.translation.map(x=>x*factor);
    item.scale*=factor;
  }
  for(const c of scene.cords)c.radius*=factor;
  for(const attachment of scene.attachments??[])attachment.gap=attachment.gap.map(x=>x*factor);
  for(const id of Object.keys(next.allowance))next.allowance[id]*=factor;
  for(const join of next.design.joins??[])if(join.handle!==undefined)join.handle*=factor;
  for(const group of next.design.bundles??[])group.pitch*=factor;
  for(const window of next.design.crossingWindows??[])window.radius*=factor;
  return next;
}

export function movable(workspace, instance) {
  const {scene} = workspace.design;
  return scene.instances.some(i=>i.id===instance) &&
    scene.cords.every(c=>!c.route.some(r=>r.instance===instance)||c.route.every(r=>r.instance===instance));
}
export function movePart(workspace, instance, offset, rotation=0) {
  if(!movable(workspace,instance)) failure("同じ水引が別の部品へ続いています。この部品だけは移動できません。");
  if(offset.length!==3||!offset.every(x=>number(x))||!number(rotation,360)) failure("位置・角度を確認してください。");
  const next=copy(workspace);
  const target=next.design.scene.instances.find(i=>i.id===instance);
  target.translation=target.translation.map((v,i)=>v+offset[i]);
  if(rotation!==0){
    const [x,y,z,w]=target.rotation;
    const [,,s,c]=axisRotation([0,0,1],rotation*Math.PI/180);
    target.rotation=[c*x-s*y,c*y+s*x,c*z+s*w,c*w-s*z];
  }
  return next;
}

export function resizable(workspace,instance){
  const {scene}=workspace.design;
  return movable(workspace,instance)&&!(scene.attachments??[])
    .some(({a,b})=>(a.instance===instance)!==(b.instance===instance));
}

export function resizePart(workspace,instance,pivot,factor){
  if(!resizable(workspace,instance))failure("つながっている部品は、単独で大きさを変えられません。");
  if(!number(factor,4)||factor<.25||pivot.length!==3||!pivot.every(v=>number(v)))failure("大きさを確認してください。");
  const next=copy(workspace), part=next.design.scene.instances.find(i=>i.id===instance);
  part.translation=part.translation.map((v,i)=>pivot[i]+(v-pivot[i])*factor);
  part.scale*=factor;
  return next;
}

export function groupParts(workspace, ids) {
  const next=copy(workspace), parts=new Set(next.design.scene.instances.map(p=>p.id));
  const distinct=[...new Set(ids)];
  if(distinct.length<2||distinct.some(id=>!parts.has(id))) failure("グループに含める部品を2つ以上選んでください。");
  const taken=new Set(Object.keys(next.groups));
  let count=1;
  while(taken.has("group-"+count)) count++;
  next.groups["group-"+count]=distinct;
  return next;
}

export function moveGroup(workspace, ids, offset) {
  if(!ids?.length) failure("グループを選んでください。");
  const group=new Set(ids), next=copy(workspace);
  if(offset.length!==3||!offset.every(x=>number(x))) failure("移動量を確認してください。");
  const crossesBorder=next.design.scene.cords.some(c=>
    c.route.some(r=>group.has(r.instance))&&c.route.some(r=>!group.has(r.instance)));
  if(crossesBorder) failure("グループの境界をまたぐ水引があります。連続する部品をすべて含めてください。");
  for(const instance of next.design.scene.instances) if(group.has(instance.id))
    instance.translation=instance.translation.map((p,i)=>p+offset[i]);
  return next;
}

export function addPath(workspace, points, name="自由経路", color=palette[4][1], closed=false) {
  if(!Array.isArray(points)||points.length<(closed?3:2)||points.length>128||
      !points.every(p=>Array.isArray(p)&&p.length===3&&p.every(x=>number(x)))) failure("経路の点を2つ以上指定してください。");
  const next=copy(workspace), {scene}=next.design;
  const id=freshId(scene,"part"), cord=freshId(scene,"cord"), path="route";
  const route=closed?[...points,points[0]]:points;
  const segments=route.slice(1).map((to,i)=>({id:"s"+i,kind:"line",to}));
  scene.parts.push({id,provenance:{kind:"authored",note:"制作者が配置した経路"},paths:[{id:path,start:route[0],segments}],crossings:[]});
  scene.instances.push({id,part:id,translation:[0,0,0],rotation:pose,scale:1});
  scene.cords.push({id:cord,radius:.45,color,closed,route:[{instance:id,path}]});
  next.names[id]=name;
  return {workspace:next,instance:id,cord};
}

export function addLoop(workspace,center,radius){
  const rims=[[radius,0],[0,radius],[-radius,0],[0,-radius]];
  const corners=rims.map(([x,y])=>[center[0]+x,center[1]+y,center[2]]);
  const added=addPath(workspace,corners,"輪",undefined,true);
  const path=added.workspace.design.scene.parts.at(-1).paths[0];
  const tangents=rims.map(([x,y])=>[-y*.5522847498,x*.5522847498,0]);
  path.segments=path.segments.map(({id,to},i)=>{
    const j=(i+1)%corners.length;
    return {id,to,kind:"cubic",controls:[corners[i].map((v,k)=>v+tangents[i][k]),to.map((v,k)=>v-tangents[j][k])]};
  });
  return added;
}

export function addTemplate(workspace, seed, name, offset) {
  if(seed.scene.instances.length!==1 || seed.scene.cords.some(c=>c.route.length!==1)) failure("この資産は独立した配置単位ではありません。");
  const next=copy(workspace), scene=next.design.scene;
  const scale=scene.units===seed.scene.units?1:seed.scene.units==="design"&&scene.units==="mm"?workspace.calibration:null;
  if(!number(scale,100)||scale<=0)failure("ライブラリの資産に適用する尺度がありません。");
  const id=freshId(scene,"part"), original=seed.scene.instances[0];
  const part=copy(seed.scene.parts.find(p=>p.id===original.part));
  part.id=id;
  scene.parts.push(part);
  scene.instances.push({...original,id,part:id,translation:offset,scale:original.scale*scale});
  for(const cord of seed.scene.cords) {
    const id2=freshId(scene,"cord");
    scene.cords.push({...copy(cord),id:id2,radius:cord.radius*scale,route:[{...cord.route[0],instance:id}]});
  }
  next.names[id]=name;
  return {workspace:next,instance:id};
}

export function duplicatePart(workspace, instance, offset) {
  if(!movable(workspace,instance)) failure("水引が続く部品は、全経路を含めて扱う必要があります。");
  const scene=workspace.design.scene, placement=scene.instances.find(i=>i.id===instance);
  const relevant=scene.cords.filter(c=>c.route.some(r=>r.instance===instance));
  if(relevant.some(c=>c.route.length!==1)) failure("この部品の経路は複数区間を含むため複製に未対応です。");
  const seed={scene:{units:scene.units,parts:scene.parts,instances:[placement],cords:relevant}};
  const next=addTemplate(workspace,seed,(workspace.names[instance]??instance)+"の複製",placement.translation.map((x,i)=>x+offset[i]));
  const original=workspace.design;
  const added=next.workspace.design.scene.cords.slice(-relevant.length);
  for(const [i,cord] of relevant.entries()){
    const binding=original.materialByCord?.find(m=>m.cord===cord.id);
    if(binding) next.workspace.design.materialByCord.push({...binding,cord:added[i].id});
    if(Object.hasOwn(workspace.allowance,cord.id)) next.workspace.allowance[added[i].id]=workspace.allowance[cord.id];
    if(Object.hasOwn(workspace.stock,cord.id)) next.workspace.stock[added[i].id]=structuredClone(workspace.stock[cord.id]);
  }
  return next;
}

/**
 * Remove cords (and, when given, one placement) from a copied workspace together
 * with every record that refers to them. Mutates `next`.
 */
export function forgetCords(next, cords, instance=null) {
  const design=next.design, {scene}=design;
  const gone=id=>cords.has(id)||(instance!==null&&id===instance);
  const mentions=item=>[...cords,...(instance===null?[]:[instance])].some(id=>JSON.stringify(item).includes(JSON.stringify(id)));
  scene.cords=scene.cords.filter(c=>!cords.has(c.id));
  const keptCrossing=c=>!gone(c.over?.instance)&&!gone(c.under?.instance)&&!gone(c.over?.cord)&&!gone(c.under?.cord);
  const keptAttachment=a=>instance===null||(a.a.instance!==instance&&a.b.instance!==instance);
  // Windows and lanes name the crossing or attachment they widen, so they go with it.
  const removed=new Set([...(scene.crossings??[]).filter(c=>!keptCrossing(c)),...(scene.attachments??[]).filter(a=>!keptAttachment(a))].map(x=>x.id));
  scene.crossings=(scene.crossings??[]).filter(keptCrossing);
  if(scene.attachments)scene.attachments=scene.attachments.filter(keptAttachment);
  for(const key of ["joins","bundles","materialByCord"])if(design[key])design[key]=design[key].filter(x=>!gone(x.cord));
  if(design.passages)design.passages=design.passages.filter(p=>!gone(p.rim)&&!gone(p.traveler));
  if(design.localBundles)design.localBundles=design.localBundles
    .map(rule=>({...rule,members:rule.members.filter(m=>!gone(m.cord))})).filter(rule=>rule.members.length>=2);
  for(const key of ["crossingWindows","attachmentLanes"])if(design[key])design[key]=design[key].filter(x=>!removed.has(x.id)&&!mentions(x));
  for(const id of cords){delete next.allowance[id];delete next.stock[id];}
  return next;
}

export function removePart(workspace, instance) {
  if(!movable(workspace,instance)) failure("同じ水引が別の部品へ続いています。続く部品と一緒に扱ってください。");
  const next=copy(workspace), {scene}=next.design;
  const placement=scene.instances.find(i=>i.id===instance);
  const cords=new Set(scene.cords.filter(c=>c.route.some(r=>r.instance===instance)).map(c=>c.id));
  scene.instances=scene.instances.filter(i=>i.id!==instance);
  if(!scene.instances.some(i=>i.part===placement.part)) scene.parts=scene.parts.filter(p=>p.id!==placement.part);
  forgetCords(next,cords,instance);
  delete next.names[instance];
  for(const [id,members] of Object.entries(next.groups)){
    const kept=members.filter(m=>m!==instance);
    if(kept.length>=2) next.groups[id]=kept; else delete next.groups[id];
  }
  if(!scene.cords.length){
    // An empty work keeps its title, library and scale but no dangling structure.
    const clean=emptyWorkspace(next.title);
    clean.design.scene.units=scene.units;
    return {...clean,assets:next.assets,...(next.calibration&&{calibration:next.calibration})};
  }
  return next;
}

export function placementOf(workspace, instance) {
  const found=workspace.design.scene.instances.find(i=>i.id===instance);
  if(!found) return null;
  const [,,z,w]=found.rotation;
  // Report the angle in (−180, 180] so a typed angle never needs a turn beyond ±360.
  let angle=2*Math.atan2(z,w)*180/Math.PI;
  angle=((angle+180)%360+360)%360-180;
  if(angle===-180)angle=180;
  return {translation:[...found.translation],scale:found.scale,angle:Math.round(angle*10)/10};
}

export function curveScopes(workspace, ids) {
  const cords=selectedCords(workspace,ids);
  if(!cords.length) return [];
  return workspace.design.scene.instances.filter(i=>cords.every(c=>c.route.some(r=>r.instance===i.id)));
}

function pathForCord(part,cord,instance) {
  const route=cord.route.find(r=>r.instance===instance);
  return part.paths.find(p=>p.id===route?.path);
}

export function curvePaths(workspace,ids,cordId) {
  if(!ids.includes(cordId))return [];
  const {scene}=workspace.design;
  const cord=scene.cords.find(c=>c.id===cordId);
  return curveScopes(workspace,ids).flatMap(placement=>{
    const part=scene.parts.find(p=>p.id===placement.part);
    const path=pathForCord(part,cord,placement.id);
    return path?[{placement,path}]:[];
  });
}

function bendTargets(workspace,ids,instance,position) {
  const {scene}=workspace.design;
  const placement=scene.instances.find(i=>i.id===instance);
  const part=scene.parts.find(p=>p.id===placement?.part);
  const cords=selectedCords(workspace,ids);
  if(!cords.length||!part||!(position>0&&position<1))failure("水引と変更区間を選んでください。");
  return cords.map(cord=>{
    const path=pathForCord(part,cord,instance);
    if(!path)failure("選択した水引に該当区間がありません。");
    const index=Math.min(path.segments.length-1,Math.floor(path.segments.length*position));
    return {cord:cord.id,placement,path:path.id,segment:path.segments[index],start:path.segments[index-1]?.to??path.start};
  });
}

export function bendAnchors(workspace,ids,{instance,position,parameter},grabbed) {
  return bendTargets(workspace,ids,instance,position).filter(target=>target.cord!==grabbed)
    .map(({cord,placement,start,segment})=>({cord,point:transformPoint(valueAt(start,segment,parameter),placement)}));
}

export function nearbyBendLock(model,targets,tolerance) {
  const points=new Map(targets.map(({cord,point})=>[cord,point]));
  let nearest, distance=tolerance;
  function consider(cord,point,kind) {
    const target=points.get(cord);
    if(!target)return;
    const gap=Math.hypot(...point.map((v,i)=>v-target[i]));
    if(gap>=distance)return;
    nearest={point,kind};
    distance=gap;
  }
  for(const crossing of model.crossings)for(const {cord,point} of [crossing.over,crossing.under])
    consider(cord,point,"交差点");
  for(const attachment of model.attachments??[])attachment.cords.forEach((cord,i)=>
    consider(cord,attachment.points[i],"固定点"));
  return nearest;
}

export function splitMembership(workspace, ids, instance, unite=false) {
  const next=copy(workspace), design=next.design, active=new Set(ids);
  const bounds=rule=>rule.members.every(m=>m.from.instance===instance&&m.to.instance===instance&&m.from.path===m.to.path);
  const local=(design.localBundles??[]).filter(bounds);
  const touched=local.filter(rule=>rule.members.some(m=>active.has(m.cord)));
  const filtered=touched.flatMap(r=>r.members);
  const unique=[...new Map(filtered.map(m=>[m.cord,m])).values()];
  if(!unite&&(touched.length!==1||active.size<1||active.size>=unique.length||
    [...active].some(id=>!unique.some(m=>m.cord===id)))) failure("同じ束の一部を選択してください。");
  if(unite){
    if(active.size<2||unique.some(m=>!active.has(m.cord))) failure("再合流する束の全水引を選んでください。");
    for(const cord of selectedCords(next,ids)){
      if(unique.some(m=>m.cord===cord.id))continue;
      const route=cord.route.find(r=>r.instance===instance);
      if(!route)failure("選んだ区間を通る水引だけを選択してください。");
      const ref={instance,path:route.path};
      unique.push({cord:cord.id,from:ref,to:ref});
    }
  }
  const kept=(design.localBundles??[]).filter(x=>!touched.includes(x));
  const groups=unite?[unique]:[unique.filter(m=>active.has(m.cord)),unique.filter(m=>!active.has(m.cord))];
  const used=new Set(kept.map(r=>r.id));
  for(const members of groups) if(members.length>=2){
    let i=1;while(used.has("scope-"+i))i++;
    const id="scope-"+i;used.add(id);kept.push({id,members});
  }
  design.localBundles=kept;
  return next;
}

export function sculpt(workspace, ids, instance, offset, position=.48, parameter=.47) {
  const commands=bendTargets(workspace,ids,instance,position).map(({path,segment})=>
    ({instance,path,segment:segment.id,t:parameter,offset}));
  const report=sculptDesignPoints(workspace.design,commands);
  if(report.status!=="applied") failure(({ "locked-point":"交差または固定点に重なります。",
    "geometry-constraint":"干渉または急な曲げが発生します。変位を小さくするか範囲を移動してください。",
    "material-constraint":"入力された材料の曲げ条件を超えます。",
    "crossing-witness-changed":"交差の関係が変わるため、形の操作を保留しました。" })[report.reason]??"経路を変更できませんでした。");
  return {...workspace,design:report.document};
}

export function firstAnchor(workspace,id,end=false){
  const {scene}=workspace.design;
  const placement=scene.instances.find(x=>x.id===id);
  const path=scene.parts.find(x=>x.id===placement?.part)?.paths[0];
  if(!path) failure("固定する部品を選んでください。");
  const segment=end?path.segments.at(-1):path.segments[0];
  const start=end&&path.segments.length>1?path.segments.at(-2).to:path.start;
  const t=end?1:0;
  return {anchor:{instance:id,path:path.id,segment:segment.id,t},world:transformPoint(valueAt(start,segment,t),placement)};
}

export function addFixation(workspace,a,b,gap) {
  if(a===b||!number(gap)||gap<=0) failure("別々の部品と、許容する最大の隙間を指定してください。");
  const next=copy(workspace), scene=next.design.scene;
  scene.attachments??=[];
  scene.attachments.push({id:freshId(scene,"tie"),kind:"tie",a:firstAnchor(workspace,a,true).anchor,
    b:firstAnchor(workspace,b).anchor,gap:[0,gap]});
  return next;
}

/** Parts held together by physical fixings with `instance`, itself included (they move as one). */
export function attachedParts(workspace, instance) {
  const links=workspace.design.scene.attachments??[];
  const found=new Set([instance]);
  for(let grew=true;grew;){
    grew=false;
    for(const {a,b} of links){
      const [x,y]=[a.instance,b.instance];
      if(found.has(x)!==found.has(y)){found.add(found.has(x)?y:x);grew=true;}
    }
  }
  return [...found];
}

/** Translate several parts, and turn them about `pivot` by `rotation` degrees (z axis), as one rigid set. */
export function moveParts(workspace, ids, offset, rotation=0, pivot=[0,0,0]) {
  const set=new Set(ids), next=copy(workspace);
  if(!ids.length||ids.some(id=>!movable(workspace,id))) failure("同じ水引が別の部品へ続いています。この部品だけは移動できません。");
  if(offset.length!==3||!offset.every(x=>number(x))||!number(rotation,360)) failure("位置・角度を確認してください。");
  const angle=rotation*Math.PI/180, [,,s,c]=axisRotation([0,0,1],angle);
  for(const target of next.design.scene.instances){
    if(!set.has(target.id))continue;
    const [x,y]=[target.translation[0]-pivot[0],target.translation[1]-pivot[1]];
    const turned=[Math.cos(angle)*x-Math.sin(angle)*y-x,Math.sin(angle)*x+Math.cos(angle)*y-y,0];
    target.translation=target.translation.map((v,i)=>v+offset[i]+turned[i]);
    if(rotation!==0){
      const [qx,qy,qz,qw]=target.rotation;
      target.rotation=[c*qx-s*qy,c*qy+s*qx,c*qz+s*qw,c*qw-s*qz];
    }
  }
  return next;
}

/** World samples of every path of a placed part, with the anchor that names each one and its direction. */
function partSamples(scene, instance) {
  const placement=scene.instances.find(i=>i.id===instance);
  const part=scene.parts.find(p=>p.id===placement?.part);
  if(!part) failure("くっつける部品を選んでください。");
  const radius=new Map(scene.cords.flatMap(c=>c.route.filter(r=>r.instance===instance).map(r=>[r.path,c.radius])));
  const samples=[];
  for(const path of part.paths){
    const first=samples.length;
    let start=path.start;
    for(const segment of path.segments){
      const steps=segment.kind==="line"?4:12;
      for(let k=segment===path.segments[0]?0:1;k<=steps;k++){
        const t=k/steps;
        samples.push({anchor:{instance,path:path.id,segment:segment.id,t},radius:radius.get(path.id)??.4,
          world:transformPoint(valueAt(start,segment,t),placement)});
      }
      start=segment.to;
    }
    for(let i=first;i<samples.length;i++){
      const a=samples[Math.max(first,i-1)].world, b=samples[Math.min(samples.length-1,i+1)].world;
      samples[i].tangent=b.map((v,k)=>v-a[k]);
    }
  }
  return samples;
}

/** くっつけ方: 接する moves straight until the cords touch; 沿わせる also turns the part so they run side by side. */
export const attachStyles=[{key:"touch",label:"接する"},{key:"along",label:"沿わせる"}];
const distance=(a,b)=>Math.hypot(...a.map((v,k)=>v-b[k]));
const nearestTo=(samples,point)=>samples.reduce((best,s)=>!best||distance(s.world,point)<distance(best.world,point)?s:best,null);

/**
 * くっつける: move part `a` (with whatever is already fixed to it) until it touches part `b`, then
 * record a physical tie there. `at` is the point pressed on `b` (else the nearest pair is used).
 * Routes and shapes do not change.
 */
export function attachParts(workspace, a, b, {at, style="touch"}={}) {
  if(a===b) failure("別の部品を選んでください。");
  if(!attachStyles.some(x=>x.key===style)) failure("くっつけ方を選んでください。");
  const {scene}=workspace.design;
  const group=attachedParts(workspace,a);
  if(group.includes(b)) failure("この2つの部品はすでにくっついています。");
  const near=partSamples(scene,b), mine=group.flatMap(id=>partSamples(scene,id));
  let q, p;
  if(at){q=nearestTo(near,at);p=nearestTo(mine,q.world);}
  else{
    let best=null;
    for(const x of mine)for(const y of near){const d=distance(x.world,y.world);if(!best||d<best.d)best={x,y,d};}
    if(best)({x:p,y:q}=best);
  }
  if(!p||!q) failure("くっつける位置が見つかりません。");
  const contact=p.radius+q.radius;
  let rotation=0, pull;
  const heading=v=>Math.hypot(v[0],v[1])>1e-9?Math.atan2(v[1],v[0]):null;
  const qHeading=heading(q.tangent);
  if(style==="along"&&qHeading!==null){
    // Try the pressed-near point and the free ends, either way round and on either side; keep the
    // placement that lies clear of the target (then the smaller turn), so the parts meet neatly.
    const ends=group.flatMap(id=>{
      const list=mine.filter(x=>x.anchor.instance===id);
      const paths=[...new Set(list.map(x=>x.anchor.path))];
      return paths.flatMap(path=>{const own=list.filter(x=>x.anchor.path===path);return [own[0],own.at(-1)];});
    });
    const sources=[p,...ends.filter(x=>x!==p)];
    const target=near.filter((_,i)=>i%2===0), probe=mine.filter((_,i)=>i%2===0);
    let best=null;
    for(const source of sources){
      const own=heading(source.tangent);
      if(own===null)continue;
      for(const flip of [0,180]){
        let turn=(qHeading-own)*180/Math.PI+flip;
        turn=((turn%360)+540)%360-180;
        const angle=turn*Math.PI/180, [c,s]=[Math.cos(angle),Math.sin(angle)];
        const place=w=>{const r=w.map((v,k)=>v-source.world[k]);return [source.world[0]+c*r[0]-s*r[1],source.world[1]+s*r[0]+c*r[1],w[2]];};
        const t=Math.hypot(q.tangent[0],q.tangent[1]);
        for(const side of [1,-1]){
          const normal=[-q.tangent[1]/t*side,q.tangent[0]/t*side,0];
          const shift=q.world.map((v,k)=>v+normal[k]*contact-source.world[k]);
          let overlap=0;
          for(const x of probe){
            const w=place(x.world).map((v,k)=>v+shift[k]);
            let closest=Infinity;
            for(const y of target){const d=distance(w,y.world);if(d<closest)closest=d;}
            overlap+=Math.max(0,(x.radius+q.radius)*.95-closest);
          }
          const score=overlap+Math.abs(turn)/1800+(source===p?0:.01);
          if(!best||score<best.score)best={score,source,turn,shift};
        }
      }
    }
    if(best){p=best.source;rotation=best.turn;pull=best.shift;}
  }
  if(!pull){
    // Close the gap along the line between the two points; overlapping parts stay where they are.
    const d=distance(p.world,q.world);
    pull=d>contact?q.world.map((v,k)=>(v-p.world[k])*(1-contact/d)):[0,0,0];
  }
  const next=moveParts(workspace,group,pull,rotation,p.world);
  const tied=next.design.scene;
  tied.attachments??=[];
  tied.attachments.push({id:freshId(tied,"tie"),kind:"tie",a:p.anchor,b:q.anchor,gap:[-contact,contact]});
  return next;
}

/** 外す: remove every physical tie between `instance` and other parts. */
export function detachPart(workspace, instance) {
  const next=copy(workspace), design=next.design, {scene}=design;
  const leaving=(scene.attachments??[]).filter(({a,b})=>(a.instance===instance)!==(b.instance===instance));
  if(!leaving.length) failure("この部品はほかの部品にくっついていません。");
  const removed=new Set(leaving.map(x=>x.id));
  scene.attachments=scene.attachments.filter(x=>!removed.has(x.id));
  for(const key of ["crossingWindows","attachmentLanes"])if(design[key])
    design[key]=design[key].filter(x=>!removed.has(x.id)&&![...removed].some(id=>JSON.stringify(x).includes(JSON.stringify(id))));
  return next;
}

export function joinOpenRoutes(workspace, firstId, secondId, reverseSecond=false) {
  if(firstId===secondId)failure("別々の水引を選んでください。");
  const next=copy(workspace), design=next.design, {scene}=design;
  const first=scene.cords.find(c=>c.id===firstId), second=scene.cords.find(c=>c.id===secondId);
  if(!first||!second||first.closed||second.closed)failure("両端がある2本を選んでください。");
  const active=new Set([firstId,secondId]);
  if((design.joins??[]).some(j=>active.has(j.cord))||
      (design.localBundles??[]).some(bundle=>bundle.members.some(m=>active.has(m.cord)))||
      (design.bundles??[]).some(b=>active.has(b.cord))||
      (design.passages??[]).some(p=>active.has(p.rim)||active.has(p.traveler))||
      (design.materialByCord??[]).some(m=>active.has(m.cord))||
      [...active].some(id=>Object.hasOwn(next.allowance,id)||Object.hasOwn(next.stock,id)))
    failure("束・材料・工程・余長の記録を持つ水引は、この連結操作の対象外です。");
  if(first.radius!==second.radius)failure("径の異なる水引は、一本として連結できません。");
  if(first.route.at(-1).instance===second.route[reverseSecond?second.route.length-1:0].instance)
    failure("異なる部品にある経路を選んでください。");
  const after=first.route.length-1;
  const route=reverseSecond?[...second.route].reverse().map(ref=>({...ref,reverse:!ref.reverse})):second.route;
  first.route.push(...route);
  scene.cords=scene.cords.filter(c=>c.id!==secondId);
  design.joins??=[];
  const ids=new Set(design.joins.map(j=>j.id));
  let i=1;while(ids.has("bridge-"+i))i++;
  design.joins.push({id:"bridge-"+i,cord:firstId,after});
  return next;
}
