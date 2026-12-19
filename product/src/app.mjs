import {palette,serialize,readWorkspace,validateWorkspace,maxImportBytes,recolor,changeMaterial,movePart,movable,
  addPath,addTemplate,duplicatePart,curveScopes,addFixation,splitMembership,groupParts,moveGroup,calibrateUnits,joinOpenRoutes,
  derivedBundleNotice,hasDerivedBundles} from "./domain.mjs";
import {createHistory} from "./history.mjs";
import {loadDraft,saveDraft} from "./storage.mjs";
import {inspection,materials} from "./inspection.mjs";
import {createView,createCamera,turn,zoomBy,combinedBounds} from "./view.mjs";
import {recordCrossing,recordPassage,removeRelation,reversePassage} from "./structure.mjs";
import {extractAsset,extractionPreview,placeAsset} from "./assets.mjs";
import {createModelWorker} from "./worker-client.mjs";
import {assignStock,procurement,stockExample} from "./stock.mjs";

const $=id=>document.getElementById(id);
const stage=$("canvas"), secondStage=$("comparison-canvas"), panel=$("panel");
const pressed=(node,active)=>node.setAttribute("aria-pressed",String(active));
const camera=createCamera();
const checkModel=createModelWorker();
const state={panel:"cord",mode:"edit",selected:new Set(),part:null,variant:0,busy:false,points:null,comparison:"pair"};
let library, history, view, secondView, variants=[], secondary=null, bounds, pendingFrame=0;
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
function persist(){
  try {
    saveDraft(localStorage,current(),variants);
    $("save-state").textContent="下書きを端末に保存";
    return true;
  } catch {
    $("save-state").textContent="未保存";
    say("下書きを保存できません。作品を書き出して保管してください。",true);
    return false;
  }
}
function reconcile(){
  const {scene}=current().design;
  const ids=new Set(model().strands.map(c=>c.id));
  state.selected=new Set(selected().filter(id=>ids.has(id)));
  if(!scene.instances.some(i=>i.id===state.part))state.part=scene.instances[0]?.id;
}
const nextPaint=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
async function commit(build,message,{allowDerived=false}={}){
  if(state.busy||state.mode==="compare")return false;
  if(!allowDerived&&derived()){say(derivedBundleNotice,true);return false;}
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
    state.structurePoint=null;
    reconcile();
    const rendering=performance.now();
    refreshGeometry();
    performance.measure("mizuhiki:geometry",{start:rendering,end:performance.now()});
    say(message);
    persist();
    return true;
  }catch(error){
    say(error?.message??"変更を適用できません。",true);
    return false;
  }finally{
    state.busy=false;
    render();
  }
}
function applyColor(ids,color){
  if(state.busy||state.mode==="compare"||!ids.length)return;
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
function restore(direction){
  if(state.busy||state.mode==="compare")return;
  if(direction==="undo"&&!history.canUndo||direction==="redo"&&!history.canRedo)return;
  history[direction]();
  state.structurePoint=null;
  reconcile();
  refreshGeometry();
  say(direction==="undo"?"変更を取り消しました。":"変更をやり直しました。");
  persist();render();
}
function toggleId(id){
  if(state.selected.has(id))state.selected.delete(id);
  else state.selected.add(id);
  renderPanel(true);drawSoon();
}
function renderCord(){
  const cords=model().strands;
  const selection=selected();
  panel.append(el("h2","水引を選ぶ"));
  const list=section(panel,"物理的に連続する水引");
  const chosen=el("p",selection.length+" 本を選択");
  list.append(chosen);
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
  row(list,button("全選択",()=>{state.selected=new Set(cords.map(c=>c.id));renderPanel(true);drawSoon();},{key:"all"}),
    button("選択解除",()=>{state.selected.clear();renderPanel(true);drawSoon();},{key:"none",disabled:selection.length===0}));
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
  membership.append(el("p","「局所の形」で指定した区間に適用します。束は局所関係です。形を離すには曲げを指定します。"));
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
    "ライブラリを保持して、新しい下書きを開きました。元に戻すと前の作品へ戻れます。",{allowDerived:true})){
    cancelPath();render();
    camera.angles=key==="local"?[12,38]:[0,14];
    camera.zoom=1;
    drawSoon();
  }
}
function renderParts(){
  panel.append(el("h2","部品と構成"));
  const libraryPanel=section(panel,"結びと作例");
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
  }else assets.append(el("p","使い回したい区間を、下の部品欄から登録できます。"));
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
  extraction.append(range,el("p","割合は区間の並びに沿った指定です。実寸の長さは制作欄で確認できます。"));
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
  groups.append(el("p","一緒に移動するための指定です。実物の固定関係はその下で登録します。"));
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
  if(!derived())renderRelationControls();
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
    const reverse=kind==="crossings"?button("上下を反転",()=>commit(()=>checkModel("flip",current(),id),
      "局所の形を変更し、上下を反転しました。"),{name:label+" の上下を反転"}):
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
    scale.append(field("設計単位1に相当するmm",mm),el("p","計測や設計意図をもとに換算値を入力します。物理検証の結果は変わりません。"));
    row(scale,button("尺度を適用",()=>commit(()=>calibrateUnits(current(),Number(mm.value)),"作品をmmで表示します。")));
  }else if(current().calibration)panel.append(el("p","入力尺度　1設計単位 = "+fmt(current().calibration)+" mm"));
  const list=section(panel,"水引と経路長");
  list.append(el("p","長さは "+units()+"。完成後の中心線の長さと、手で入力する余長を分けて表示します。"));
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
  order.append(el("p","選択中の水引 "+chosen.length+"本へ指定。別の水引は水引欄で選びます。"),field("購入する材料名",name),lengths);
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
    panel.append(el("h2","現在案と保存案"),el("p","作品の編集は「編集」で再開できます。比較中は視点と倍率を揃えて表示します。"));
    const summary=section(panel,"構成の差");
    summary.append(el("p","水引　現在 "+model().strands.length+" 本／保存 "+secondary.strands.length+" 本"),
      el("p","部品　現在 "+current().design.scene.instances.length+" 点／保存 "+saved.design.scene.instances.length+" 点"));
    return;
  }
  if(derived())panel.append(el("p",derivedBundleNotice));
  ({cord:renderCord,parts:renderParts,check:renderInspection,make:renderMaking})[state.panel]();
  if(key) [...panel.querySelectorAll("button")].find(b=>!b.disabled&&keyFor(b)===key)?.focus({preventScroll:true});
}
function drawSoon(){
  if(pendingFrame)return;
  pendingFrame=requestAnimationFrame(()=>{
    pendingFrame=0;
    const editing=state.mode==="edit"&&state.panel!=="make";
    view.draw(camera,{selected:selected(),observe:!editing});
    const marker=$("structure-marker");
    marker.hidden=!state.structurePoint||state.panel!=="check"||state.mode==="compare";
    if(!marker.hidden){
      const [x,y]=view.screen(state.structurePoint);
      marker.style.left=x+"px";marker.style.top=y+"px";
    }
    if(secondary)secondView.draw(camera,{observe:true});
    $("view-angle").textContent=Math.round((camera.angles[0]+360)%360)+"° / "+Math.round(camera.angles[1])+"°";
    $("zoom").textContent=Math.round(camera.zoom*100)+"%";
  });
}
function refreshGeometry(){
  secondary=state.mode==="compare"&&variants[state.variant]?validateWorkspace(variants[state.variant]).model:null;
  bounds=combinedBounds(model(),secondary);
  view.setGeometry(model(),bounds);
  if(secondary)secondView.setGeometry(secondary,bounds);
  drawSoon();
}
function renderChrome(){
  $("title").textContent=current().title;
  for(const mode of ["edit","orbit","compare"])pressed($(mode),state.mode===mode);
  for(const b of $("tabs").querySelectorAll("button"))pressed(b,b.dataset.panel===state.panel);
  $("undo").disabled=state.busy||!history.canUndo||state.mode==="compare";
  $("redo").disabled=state.busy||!history.canRedo||state.mode==="compare";
  $("compare").disabled=state.busy||!variants.length;
  $("rename").disabled=state.busy||state.mode==="compare";
  $("save-variant").disabled=state.busy||state.mode==="compare";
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
        "水引を押すと選択。視点の変更は「観察」。";
  stage.tabIndex=state.mode==="orbit"?0:-1;
}
function render(){renderChrome();renderPanel(true);drawSoon();}
function setMode(mode){
  if(state.busy||mode===state.mode)return;
  state.mode=mode;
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
function exportMaking(rows,estimate){
  const purchase=estimate.groups.map(g=>g.profile.label+"／"+g.color+" "+g.stockPieces+"本・"+g.packs+"包装（試算）");
  const text=[current().title,"単位 "+units(),"水引, 経路長, 入力した余長, 切り出し長, 端の数",
    ...rows.map((m,i)=>[i+1,fmt(m.path),m.extra??"未入力",m.cut===null?"未計算":fmt(m.cut),m.ends].join(" / ")),
    "購入量",...purchase,estimate.scaleMissing?"尺度が未設定。":"未入力 "+estimate.missing+"本、販売長に納まらない "+estimate.tooLong+"本。",
    "購入量は入力値で試算。固定強度は未確認。"].join("\n");
  download("mizuhiki-making.txt",text,"text/plain;charset=utf-8");
}
function startPath(){
  if(state.mode!=="edit")setMode("edit");
  state.points=[];
  camera.angles=[0,0];camera.zoom=1;render();
}
function cancelPath(){state.points=null;$("path-preview").replaceChildren();}
function drawPathMarker(x,y) {
  const marker=el("span");marker.style.left=x+"px";marker.style.top=y+"px";$("path-preview").append(marker);
}
function appendPoint(point){
  if(state.points.length===128){say("この経路に置ける点は128個までです。",true);return;}
  state.points.push(point);
  drawPathMarker(...view.screen(point));
  $("point-count").textContent=state.points.length+" 点";
  renderChrome();
}
function setupSurface(canvas, renderer, comparison){
  let gesture;
  const xy=e=>{const rect=canvas.getBoundingClientRect();return [e.clientX-rect.left,e.clientY-rect.top];};
  canvas.addEventListener("pointerdown",e=>{
    if(state.busy||gesture||!e.isPrimary||e.button!==0)return;
    gesture={id:e.pointerId,origin:xy(e),last:xy(e),moved:false};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove",e=>{
    if(!gesture||gesture.id!==e.pointerId)return;
    const p=xy(e);
    if(!gesture.moved&&Math.hypot(p[0]-gesture.origin[0],p[1]-gesture.origin[1])<4)return;
    gesture.moved=true;
    if(comparison||state.mode!=="edit"||state.panel==="make"){turn(camera,p[0]-gesture.last[0],p[1]-gesture.last[1]);drawSoon();}
    gesture.last=p;
  });
  canvas.addEventListener("pointerup",e=>{
    if(!gesture||gesture.id!==e.pointerId)return;
    const {moved}=gesture;gesture=null;
    if(moved||comparison||state.mode!=="edit"||state.panel==="make")return;
    const [x,y]=xy(e);
    if(state.points){
      const point=renderer.onViewPlane(x,y);
      if(point)appendPoint(point);
      return;
    }
    const id=renderer.pick(x,y,e.pointerType==="touch"?24:15);
    if(id){state.panel="cord";renderChrome();toggleId(id);}
  });
  canvas.addEventListener("pointercancel",()=>{gesture=null;});
  canvas.addEventListener("keydown",e=>{
    const delta={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];
    if(delta&&state.mode==="orbit"){e.preventDefault();turn(camera,...delta);drawSoon();}
  });
}

async function start(){
  library=await fetch("./library.json").then(r=>{if(!r.ok)throw new Error("作例の読み込みに失敗しました。");return r.json();});
  let restored;
  try{restored=loadDraft(localStorage);}catch{say("保存データを読み込めませんでした。作例を表示します。",true);}
  history=createHistory(restored?.draft??{workspace:library.awaji,compiled:validateWorkspace(library.awaji)});
  variants=restored?.variants??[];
  reconcile();
  view=createView(stage);secondView=createView(secondStage);
  refreshGeometry();setupSurface(stage,view,false);setupSurface(secondStage,secondView,true);
  new ResizeObserver(drawSoon).observe($("surfaces"));
  for(const mode of ["edit","orbit","compare"])$(mode).onclick=()=>setMode(mode);
  for(const panelButton of $("tabs").querySelectorAll("button"))panelButton.onclick=()=>{
    if(state.busy)return;
    state.panel=panelButton.dataset.panel;
    if(state.panel!=="check")state.structurePoint=null;
    if(state.panel==="make")setMode("orbit");
    if(state.panel!=="parts")cancelPath();
    render();
  };
  $("undo").onclick=()=>restore("undo");$("redo").onclick=()=>restore("redo");
  for(const [id,angle] of [["front",0],["side",90],["back",180]])$(id).onclick=()=>{
    if(state.points)cancelPath();
    camera.angles=[angle,0];renderChrome();drawSoon();
  };
  $("zoom-in").onclick=()=>{if(state.points){cancelPath();renderChrome();}zoomBy(camera,1.2);drawSoon();};
  $("zoom-out").onclick=()=>{if(state.points){cancelPath();renderChrome();}zoomBy(camera,1/1.2);drawSoon();};
  $("open").onclick=()=>$("import-file").click();
  $("import-file").onchange=async()=>{
    const [file]=$("import-file").files;$("import-file").value="";
    if(!file)return;
    if(file.size>maxImportBytes){say("読み込めるファイルは12 MBまでです。",true);return;}
    try{
      const text=await file.text();
      if(state.mode==="compare")setMode("edit");
      if(await commit(()=>readWorkspace(text),"作品を読み込みました。",{allowDerived:true})){cancelPath();render();}
    }catch{say("作品ファイルを読み取れません。",true);}
  };
  $("export").onclick=()=>download("mizuhiki-workspace.json",serialize(current()));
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
    if(points&&await commit(()=>addPath(current(),points).workspace,"独立した水引の経路を追加しました。")){cancelPath();render();}
  };
  $("cancel-path").onclick=()=>{cancelPath();render();};
  window.addEventListener("keydown",e=>{
    if(e.target.closest?.("input,textarea,select,dialog"))return;
    if(e.key==="Escape"&&state.points){cancelPath();render();return;}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"){e.preventDefault();restore(e.shiftKey?"redo":"undo");}
  });
  for(const canvas of [stage,secondStage]) canvas.addEventListener("webglcontextlost",e=>{
    e.preventDefault();say("3D描画が停止しました。作品を書き出してからページを開き直してください。",true);
  });
  if($("status").textContent==="作品を開いています。")say(restored?.recovered?"破損前の下書きを復元しました。バージョンを確認してください。":
    restored?"下書きを復元しました。":"あわじ結びを開きました。");
  render();
  document.documentElement.dataset.ready="true";
}
start().catch(error=>say(error.message,true));
