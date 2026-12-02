import {compileScene, recolorScene, transformPoint, valueAt} from "./format.mjs";
import {makeAssembly, makeMorningGlory, makeOriginal} from "./examples.mjs";
import {createRenderer, projectPoint} from "../awaji/renderer.mjs";
import {placeBeside} from "../catalog/models.mjs";
import {compileDesign, designFormat, recolorDesign} from "./design.mjs";
import {guardDesignEdit} from "./design-edit.mjs";
import {detourTranslation} from "./design-detour.mjs";
import {sculptDesignPoint, sculptDesignPoints} from "./design-sculpt.mjs";

const studies = new Map([
  ["layered-ume", {name: "梅結びを重ねる配置試験", file: "layered-ume-study.json", view: [-15, 15]}],
  ["rasen-study", {name: "抱き淡路の立体反復試験", file: "rasen-study.json", view: [38, 12]}],
  ["tassel-visible", {name: "タッセルの可視経路", file: "tassel-visible.json", view: [0, 0]}],
  ["tamago-support", {name: "Tamagoの断面配置と接地試験", file: "tamago-support.json", view: [25, -38]}],
  ["leaf-passage", {name: "葉っぱ結びの輪くぐり試験", file: "leaf-passage.json", view: [36, 22]}],
  ["leaf-passage-miss", {name: "葉っぱ結びの輪を外れる試験", file: "leaf-passage-miss.json", view: [36, 22]}],
  ["spatial-design", {name: "自由設計の試験 · 空間経路と束", file: "spatial-design.json", directory: "./", view: [25, 18]}],
  ["spatial-crossing", {name: "自由設計の試験 · 交差と固定点", file: "spatial-crossing.json", directory: "./", view: [22, 26]}],
  ["derived-design", {name: "自由設計の試験 · 交差と接続の自動計算", file: "derived-design.json", directory: "./", view: [20, 30]}],
  ["guarded-design", {name: "自由設計の試験 · 交差を追跡する変形", file: "guarded-design.json", directory: "./", view: [15, 28]}],
  ["swept-design", {name: "自由設計の試験 · 移動中の衝突と迂回", file: "swept-design.json", directory: "./", view: [19, 16]}],
  ["local-bundles-design", {name: "自由設計の試験 · 束の分離と再合流", file: "local-bundles-design.json", directory: "./", view: [23, 47]}]
]);
const byId = id => document.getElementById(id);
const canvas = byId("scene-view"), status = byId("scene-status"), example = byId("example");
const selection = byId("cord"), color = byId("cord-color"), swap = byId("swap"), editor = byId("scene-json");
const ranges = ["scene-azimuth","scene-elevation","scene-zoom"].map(byId);
const translationInstance = byId("translation-instance");
const translationInputs = ["translation-x","translation-y","translation-z"].map(byId);
const sculptStudy = byId("sculpt-study"), sculptSpan = byId("sculpt-span"), sculptPosition = byId("sculpt-position");
const sculptMarker = byId("sculpt-marker"), sculptStatus = byId("sculpt-status");
const bundleStudy = byId("local-bundle-study"), bundleChoice = byId("local-bundle");
const bundleMembers = byId("local-bundle-members"), bundleLift = byId("local-bundle-lift");
const bundleUndo = byId("local-bundle-undo"), bundleStatus = byId("local-bundle-status");
const cordLabels = {
  continuous:"連続する紐",rim:"花の縁",collar:"花筒の根元",crown:"花の中心",
  gray:"図の灰線",white:"図の白線","left-arc":"左から入る経路","right-arc":"右から入る経路",cord:"紐",
  stem:"茎","leaf-left":"左の葉","leaf-right":"右の葉","vein-left":"左の葉脈","vein-right":"右の葉脈"
};

async function start() {
  async function fetchData(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error("データを読み込めません");
    return response.json();
  }
  const [trace,catalog] = await Promise.all([fetchData("../trace.json"),fetchData("../catalog/catalog.json")]);
  const catalogModels = new Map(catalog.entries.filter(entry=>entry.crossings!==undefined).map(entry=>[entry.id,entry]));
  const group = document.createElement("optgroup");
  group.label = "結びの資料集";
  const addChoice = byId("add-knot-choice");
  for (const {id,name} of catalogModels.values()) {
    group.append(new Option(name,"knot-"+id));
    addChoice.append(new Option(name,id));
  }
  example.append(...[...studies].map(([id, {name}]) => new Option(name, "work-" + id)), group);
  const renderer = createRenderer(canvas);
  let current, model, sources, swapped = false, editableSpans = [];
  let localBundles = [], bundleBaseline;
  let request = 0;

  function draw() {
    const view = ranges.map(control=>control.valueAsNumber);
    const frame = renderer.draw(model,...view);
    const selected = editableSpans[sculptSpan.selectedIndex];
    const point = sculptStudy.open && !sculptStudy.hidden && selected && transformPoint(
      valueAt(selected.start,selected.span,sculptPosition.valueAsNumber/100),selected.placement);
    const position = point && projectPoint(point,view.slice(0,2),frame);
    sculptMarker.hidden = !position || position.some(value=>value <= 0 || value >= 1);
    if (!sculptMarker.hidden) {
      sculptMarker.style.left = 100*position[0]+"%";
      sculptMarker.style.top = 100*(1-position[1])+"%";
    }
    for (const control of ranges) {
      byId(control.id+"-value").textContent = control.value+(control.id === "scene-zoom" ? "×" : "°");
    }
  }

  function setView(azimuth,elevation) {
    ranges[0].value = ((((azimuth+180)%360)+360)%360)-180;
    ranges[1].value = elevation;
    draw();
  }

  function setColorControl() {
    color.value = model.strands.find(cord=>cord.id === selection.value).color;
  }

  function updateEditor() {
    editor.value = JSON.stringify(current,null,2);
    byId("scene-edit-status").textContent = "";
  }

  function updateTranslation() {
    const instance = current.scene.instances.find(item=>item.id === translationInstance.value);
    translationInputs.forEach((input,i)=>{ input.value = instance.translation[i]; });
  }

  function resetBundleTrial() {
    bundleBaseline = undefined;
    bundleUndo.disabled = true;
    bundleStatus.textContent = "";
  }

  function showBundleMembers(selected) {
    for (const label of bundleMembers.querySelectorAll("label")) label.remove();
    const group = localBundles[bundleChoice.selectedIndex];
    for (const {cord} of group?.members ?? []) {
      const label = document.createElement("label"), input = document.createElement("input");
      input.type = "checkbox";
      input.value = cord;
      input.checked = selected ? selected.has(cord) : true;
      label.append(input," "+cord);
      bundleMembers.append(label);
    }
  }

  function load(data,kind) {
    const design = data?.format === designFormat ? compileDesign(data) : null;
    const scene = design?.scene ?? data;
    const compiled = design?.model ?? compileScene(scene);
    renderer.setGeometry(compiled);
    current = data;
    resetBundleTrial();
    localBundles = design?.report.localBundles ?? [];
    bundleStudy.hidden = localBundles.length === 0;
    const groupId = bundleChoice.value;
    bundleChoice.replaceChildren(...localBundles.map(({id,members})=>new Option(id+" ("+members.length+"本)",id)));
    if (localBundles.some(({id})=>id === groupId)) bundleChoice.value = groupId;
    showBundleMembers();
    byId("scene-guard").hidden = !design;
    byId("translation-study").hidden = !design;
    byId("translation-status").textContent = "";
    sculptStudy.hidden = !design;
    sculptStatus.textContent = "";
    const spanSelection = sculptSpan.value;
    editableSpans = design ? data.scene.instances.flatMap(placement => {
      const part = data.scene.parts.find(item=>item.id === placement.part);
      return part.paths.flatMap(path=>path.segments.map((span,i)=>({placement,path,span,
        start:i === 0 ? path.start : path.segments[i-1].to, id:[placement.id,path.id,span.id].join(" / ")})));
    }) : [];
    sculptSpan.replaceChildren(...editableSpans.map(({id})=>new Option(id,id)));
    if (editableSpans.some(({id})=>id === spanSelection)) sculptSpan.value = spanSelection;
    if (design) {
      const previous = translationInstance.value;
      translationInstance.replaceChildren(...data.scene.instances.map(({id})=>new Option(id,id)));
      if (data.scene.instances.some(({id})=>id === previous)) translationInstance.value = previous;
      updateTranslation();
    }
    model = compiled;
    sources = design?.sources;
    example.value = kind;
    swap.hidden = kind !== "assembly";
    selection.replaceChildren(...model.strands.map(({id})=>{
      const label = Object.hasOwn(cordLabels,id) ? cordLabels[id] : id.startsWith("petal-") ? "花弁 "+id.slice(6) : id;
      return new Option(label,id);
    }));
    setColorControl();
    byId("scene-stats").textContent =
      `配置 ${scene.instances.length}個 · 紐 ${model.strands.length}本 · 指定交差 ${model.crossings.length}件`;
    const origin = byId("scene-origin"), entry = kind.startsWith("knot-") && catalogModels.get(kind.slice(5));
    const customNote = (studies.has(kind.slice(5)) || (kind === "custom" && scene.parts.length === 1)) && scene.parts[0].provenance?.note;
    origin.hidden = !entry && !customNote;
    origin.replaceChildren();
    if (entry) {
      const source = catalog.sources[entry.sources[0]];
      const link = document.createElement("a");
      link.href = source.url;
      link.textContent = source.author;
      origin.append(entry.note," 出典 ",link);
    } else if (customNote) {
      origin.textContent = customNote;
    }
    status.textContent = "構造チェック通過";
    if (design) {
      const bendIssues = design.report.bends.filter(item=>item.materialStatus === "below-limit").length;
      status.textContent += design.report.geometryStatus === "pass" ? " · 標本の幾何条件を通過" : " · 幾何条件に未成立箇所";
      if (design.report.crossingIssues.length) status.textContent += ` · 交差の未成立 ${design.report.crossingIssues.length}件`;
      const derived = design.report.crossingSearches.filter(search=>search.mode === "derived").length;
      const joins = design.report.joins.filter(join=>join.mode === "derived" && join.handle !== null).length;
      if (derived) status.textContent += ` · 交差の探索範囲を導出 ${derived}件`;
      if (joins) status.textContent += ` · 接続長を導出 ${joins}件`;
      if (design.report.passages.length) {
        const passed = design.report.passages.filter(passage=>passage.status === "pass").length;
        status.textContent += ` · 輪の通過 ${passed}/${design.report.passages.length}件`;
      }
      if (bendIssues) status.textContent += ` · 材料の曲げ条件に未成立 ${bendIssues}本`;
    }
    if (model.attachments?.length) {
      const valid = model.attachments.filter(item=>item.status==="within-range").length;
      status.textContent += ` · 固定候補 ${valid}/${model.attachments.length}件で指定間隔内`;
    }
    updateEditor();
    draw();
  }

  function loadSample(kind) {
    const data = kind === "flower" ? makeMorningGlory() :
      kind === "original" ? makeOriginal() : makeAssembly(trace);
    load(data,kind);
    swapped = false;
    ranges[2].value = 1;
    setView(kind === "flower" ? 20 : 0,kind === "flower" ? 10 : 0);
  }

  function read(text) {
    request++;
    load(JSON.parse(text.replace(/^\uFEFF/,"")),"custom");
  }

  async function selectSample(kind) {
    const selected = ++request;
    const id = kind.startsWith("knot-") && kind.slice(5);
    const study = kind.startsWith("work-") && studies.get(kind.slice(5));
    if (!id && !study) {
      loadSample(kind);
      return;
    }
    try {
      if (!study && !catalogModels.has(id)) throw new Error("資料集のモデルがありません");
      const data = await fetchData(study ? (study.directory ?? "../tokyo/") + study.file : "../catalog/models/"+id+".json");
      if (selected!==request) return;
      load(data,kind);
      ranges[2].value = 1;
      setView(...(study?.view ?? [0, 0]));
    } catch (error) {
      if (selected===request) status.textContent = "読込エラー · "+error.message;
    }
  }

  example.addEventListener("change",()=>selectSample(example.value));
  byId("add-knot").addEventListener("click",async()=>{
    const selected = ++request;
    try {
      const data = await fetchData("../catalog/models/"+addChoice.value+".json");
      if (selected!==request) return;
      const scene = placeBeside(sources ? current.scene : current,data,model);
      load(sources ? {...current,scene} : scene,"custom");
    } catch (error) {
      if (selected===request) status.textContent = "追加エラー · "+error.message;
    }
  });
  swap.addEventListener("click",()=>{
    const next = !swapped;
    load(makeAssembly(trace,{swapped:next,color:current.cords[0].color}),"assembly");
    swapped = next;
  });
  selection.addEventListener("change",setColorControl);
  color.addEventListener("input",()=>{
    resetBundleTrial();
    const id = selection.value;
    current = sources ? recolorDesign(current,id,sources.get(id),color.value) : recolorScene(current,id,color.value);
    model = {...model,strands:model.strands.map(strand=>strand.id === id ? {...strand,color:color.value} : strand)};
    updateEditor();
    draw();
  });
  for (const control of ranges) control.addEventListener("input",draw);
  for (const [id,angle] of [["scene-front",0],["scene-side",90],["scene-back",180]]) {
    byId(id).addEventListener("click",()=>setView(angle,0));
  }
  let drag;
  canvas.addEventListener("pointerdown",event=>{
    if (!event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    drag = {id:event.pointerId,x:event.clientX,y:event.clientY,a:ranges[0].valueAsNumber,e:ranges[1].valueAsNumber};
  });
  canvas.addEventListener("pointermove",event=>{
    if (drag?.id === event.pointerId) setView(drag.a+(drag.x-event.clientX)*0.7,drag.e+(event.clientY-drag.y)*0.7);
  });
  for (const type of ["pointerup","pointercancel"]) {
    canvas.addEventListener(type,event=>{if (event.pointerId === drag?.id) drag = undefined;});
  }
  byId("scene-apply").addEventListener("click",()=>{
    try { read(editor.value); }
    catch (error) { byId("scene-edit-status").textContent = "適用エラー · "+error.message; }
  });
  byId("scene-guard").addEventListener("click",()=>{
    try {
      request++;
      const result = guardDesignEdit(current,JSON.parse(editor.value));
      load(result.document,"custom");
      const quantity = (result.fraction*100).toFixed(1);
      const reasons = {"crossing-ambiguous":"交差候補が複数", "passage-constraint":"輪の通過条件",
        "attachment-constraint":"固定の間隔条件", "material-constraint":"材料の曲げ条件"};
      const reason = reasons[result.blocked?.reason] ?? "構造・幾何の条件";
      const message = result.blocked ? `変更量 ${quantity}%で停止 · ${reason}` : "変形の全標本を確認";
      byId("scene-edit-status").textContent = message;
      status.textContent += " · " + message;
    } catch (error) { byId("scene-edit-status").textContent = "変形エラー · "+error.message; }
  });
  translationInstance.addEventListener("change",updateTranslation);
  bundleChoice.addEventListener("change",()=>{
    resetBundleTrial();
    showBundleMembers();
  });
  bundleLift.addEventListener("input",()=>{
    byId("local-bundle-value").textContent = bundleLift.value;
  });
  bundleUndo.addEventListener("click",()=>{
    if (!bundleBaseline) return;
    request++;
    load(bundleBaseline,"custom");
    bundleStatus.textContent = "試す前の形に戻しました";
  });
  byId("local-bundle-form").addEventListener("submit",event=>{
    event.preventDefault();
    try {
      request++;
      const selected = new Set([...bundleMembers.querySelectorAll("input:checked")].map(input=>input.value));
      if (!selected.size) {
        bundleStatus.textContent = "動かす紐を選んでください";
        return;
      }
      const baseline = bundleBaseline ?? current;
      const group = localBundles[bundleChoice.selectedIndex];
      const authoredPlacements = new Set(baseline.scene.instances.map(({id})=>id));
      const commands = group.members.filter(({cord})=>selected.has(cord)).map(({route})=>{
        const authoredRoute = route.filter(({instance})=>authoredPlacements.has(instance));
        const {instance,path} = authoredRoute[Math.floor((authoredRoute.length-1)/2)];
        const placement = baseline.scene.instances.find(item=>item.id === instance);
        const authored = baseline.scene.parts.find(item=>item.id === placement?.part)?.paths.find(item=>item.id === path);
        if (!authored) throw new Error("編集できる区間がありません");
        return {instance,path,segment:authored.segments[Math.floor((authored.segments.length-1)/2)].id,
          t:0.5,offset:[0,0,bundleLift.valueAsNumber]};
      });
      const result = sculptDesignPoints(baseline,commands);
      if (result.status === "blocked") {
        bundleStatus.textContent = "変更を保留 · "+result.reason;
        return;
      }
      load(result.document ?? baseline,"custom");
      bundleBaseline = baseline;
      bundleUndo.disabled = false;
      showBundleMembers(selected);
      bundleStatus.textContent = result.status === "unchanged" ? "膨らみなし" : selected.size+"本の形を更新";
    } catch (error) { bundleStatus.textContent = "編集エラー · "+error.message; }
  });
  function selectSculptPoint() {
    sculptStatus.textContent = "";
    byId("sculpt-position-value").textContent = sculptPosition.value+"%";
    draw();
  }
  sculptSpan.addEventListener("change",selectSculptPoint);
  sculptPosition.addEventListener("input",selectSculptPoint);
  sculptStudy.addEventListener("toggle",()=>{ if (model) draw(); });
  byId("sculpt-form").addEventListener("submit",event=>{
    event.preventDefault();
    try {
      request++;
      const {placement,path,span} = editableSpans[sculptSpan.selectedIndex];
      const offset = ["sculpt-x","sculpt-y","sculpt-z"].map(id=>byId(id).valueAsNumber);
      const result = sculptDesignPoint(current,{instance:placement.id,path:path.id,segment:span.id,
        t:sculptPosition.valueAsNumber/100,offset});
      const reasons = {"locked-point":"固定された点に近すぎます", "invalid-structure":"構造条件",
        "geometry-constraint":"幾何条件", "material-constraint":"指定した曲げ条件",
        "crossing-witness-changed":"交差の向き・対応"};
      if (result.status === "applied") {
        load(result.document,"custom");
        sculptStatus.textContent = "指定位置に到達 · 変更後の幾何を確認";
        status.textContent += " · 曲線上の点を編集";
      } else {
        sculptStatus.textContent = result.status === "unchanged" ? "移動量が0です" :
          "変更を保留 · "+reasons[result.reason];
      }
    } catch (error) { sculptStatus.textContent = "編集エラー · "+error.message; }
  });
  byId("translation-form").addEventListener("submit",event=>{
    event.preventDefault();
    const resultNode = byId("translation-status");
    const instance = translationInstance.value, target = translationInputs.map(input=>input.valueAsNumber);
    let message;
    try {
      request++;
      if (event.submitter?.id === "try-detour") {
        const axis = [0,0,0];
        axis[Number(byId("detour-axis").value)] = 1;
        const result = detourTranslation(current,{instance,target,axis,maxOffset:byId("detour-limit").valueAsNumber});
        if (result.document) load(result.document,"custom");
        message = result.status === "detour" ? `迂回経路で到達 · 中間位置 ${JSON.stringify(result.path.slice(1,-1))}` :
          result.status === "direct" ? "直線で到達" : result.status === "unsupported-motion" ?
          "この変形は紐間の連続検査の対象外です" : "指定範囲で迂回経路を確認できません";
      } else {
        const proposed = structuredClone(current);
        proposed.scene.instances.find(item=>item.id === instance).translation = target;
        const result = guardDesignEdit(current,proposed);
        message = result.blocked ? `直線移動は ${(result.fraction*100).toFixed(1)}% で停止 · ${result.trigger.id ?? "幾何条件"}` :
          result.motionMode !== "sampled" ? "直線移動の紐間を連続検査で確認" : "直線移動の標本を確認";
        if (!result.blocked) load(result.document,"custom");
      }
      resultNode.textContent = message;
      status.textContent = message;
    } catch (error) { resultNode.textContent = "移動エラー · "+error.message; }
  });
  byId("scene-load").addEventListener("change",async event=>{
    const input = event.currentTarget, file = input.files[0];
    if (!file) return;
    try { read(await file.text()); }
    catch (error) { status.textContent = "読込エラー · "+error.message; }
    finally { input.value = ""; }
  });
  byId("scene-save").addEventListener("click",()=>{
    const url = URL.createObjectURL(new Blob([JSON.stringify(current,null,2)],{type:"application/json"}));
    const link = document.createElement("a");
    link.href = url;
    link.download = sources ? "mizuhiki-design.json" : "mizuhiki-scene.json";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  });

  loadSample("flower");
  const params = new URLSearchParams(location.search);
  const linked = params.get("knot");
  if (linked) await selectSample("knot-"+linked);
  else if (studies.has(params.get("work"))) await selectSample("work-" + params.get("work"));
  new ResizeObserver(draw).observe(canvas);
}

start().catch(error=>{ status.textContent = "起動エラー · "+error.message; });







