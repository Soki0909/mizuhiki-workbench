import {buildModel, inspectModel, recolor, restoreModel, serialize} from "./model.mjs";
import {interpolate, measureBends, measureGeometry} from "./geometry.mjs";
import {createRenderer, projectPoint} from "./renderer.mjs";

const byId = id => document.getElementById(id);
const canvas = byId("view");
const status = byId("status");
const controls = ["azimuth","elevation","zoom"].map(byId);
const variants = document.querySelectorAll('[name="count"]');

async function start() {
  const traces = await Promise.all(["trace","trace-awaji-photo","trace-eight"].map(async name=>{
    const response = await fetch("./"+name+".json");
    if (!response.ok) throw new Error("参照経路を読み込めません");
    return response.json();
  }));
  const selector = byId("sample");
  selector.replaceChildren(...traces.map(trace=>new Option(trace.name,trace.id)));
  selector.disabled = false;
  const selectedTrace = () => traces.find(trace=>trace.id === selector.value);
  const renderer = createRenderer(canvas);
  const marks = byId("landmarks"), showMarks = byId("mark");
  let model, markers;

  function draw() {
    const [azimuth,elevation,zoom] = controls.map(control=>control.valueAsNumber);
    const frame = renderer.draw(model,azimuth,elevation,zoom);
    for (const control of controls) {
      byId(control.id+"-value").textContent = control.value+(control.id === "zoom" ? "×" : "°");
    }
    marks.hidden = showMarks.disabled || !showMarks.checked || azimuth !== 0 || elevation !== 0;
    if (marks.hidden) return;
    for (const [point,element] of markers) {
      const [x,y] = projectPoint(point,[azimuth,elevation],frame);
      element.style.left = 100*x+"%";
      element.style.top = 100*(1-y)+"%";
    }
  }

  function useModel(next,{legacy = false} = {}) {
    const {crossings,minDepthGap} = inspectModel(next);
    const {minSelf,minBetween} = measureGeometry(next.strands);
    if (Math.min(minSelf,minBetween ?? Infinity) < 0) throw new Error("経路の検査で重なりを検出しました");
    const bend = Math.max(...measureBends(next.strands).map(item=>item.maxRatio));
    renderer.setGeometry(next);
    model = next;
    selector.value = model.template;
    const trace = selectedTrace();
    byId("source").href = trace.source;
    variants.forEach(input=>{
      input.checked = Number(input.value) === model.strands.length;
      input.disabled = Number(input.value) === 2 && trace.defaultCount === 1;
    });
    showMarks.disabled = model.strands.length !== 1;
    markers = model.strands.length === 1 ? model.crossings.map(({over,group})=>{
      const points = model.strands[0].points;
      const point = [0,1,2].map(axis=>interpolate(points.map(p=>p[axis]),over.index));
      const label = document.createElement("span");
      label.className = "crossing-number";
      label.textContent = group;
      return [point,label];
    }) : [];
    marks.replaceChildren(...markers.map(([,el])=>el));
    byId("palette").replaceChildren(...model.strands.map(({id,color})=>{
      const label = document.createElement("label");
      label.textContent = id;
      const input = document.createElement("input");
      input.type = "color";
      input.value = color;
      input.addEventListener("input",()=>{
        model = recolor(model,id,input.value);
        draw();
      });
      label.append(input);
      return label;
    }));
    byId("stats").textContent = `交差 ${crossings}件 · 最小深さ差 ${minDepthGap.toFixed(2)}（図単位）`;
    status.textContent = legacy ? "旧形状 · 高密度の曲げ検査は記録を参照" :
      "構造・幾何チェック通過 · 曲げ比 "+bend.toFixed(2);
    draw();
  }

  function setView(azimuth,elevation) {
    controls[0].value = ((((azimuth+180)%360)+360)%360)-180;
    controls[1].value = elevation;
    draw();
  }

  variants.forEach(input=>input.addEventListener("change",()=>{
    useModel(buildModel(selectedTrace(),{count:Number(input.value)}));
  }));
  selector.addEventListener("change",()=>{
    useModel(buildModel(selectedTrace()));
    controls[2].value = 1;
    setView(0,0);
  });
  showMarks.addEventListener("change",draw);
  controls.forEach(control=>control.addEventListener("input",draw));
  for (const [name,angle] of [["front",0],["back",180],["side",90]]) {
    byId(name).addEventListener("click",()=>setView(angle,0));
  }
  let drag;
  canvas.addEventListener("pointerdown",event=>{
    if (!event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    drag = {id:event.pointerId,x:event.clientX,y:event.clientY,azimuth:controls[0].valueAsNumber,elevation:controls[1].valueAsNumber};
  });
  canvas.addEventListener("pointermove",event=>{
    if (drag?.id !== event.pointerId) return;
    setView(drag.azimuth-(event.clientX-drag.x)*0.7,drag.elevation+(event.clientY-drag.y)*0.7);
  });
  for (const type of ["pointerup","pointercancel"]) {
    canvas.addEventListener(type,event=>{ if (drag?.id === event.pointerId) drag = undefined; });
  }
  byId("save").addEventListener("click",()=>{
    const url = URL.createObjectURL(new Blob([serialize(model)],{type:"application/json"}));
    const link = document.createElement("a");
    link.href = url;
    link.download = model.template+"-"+model.strands.length+".json";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  byId("load").addEventListener("change",async event=>{
    const input = event.currentTarget;
    const file = input.files[0];
    if (!file) return;
    try {
      const loaded = restoreModel((await file.text()).replace(/^\uFEFF/,""),traces);
      useModel(loaded.model,{legacy:loaded.legacy});
      if (!loaded.legacy) status.textContent = "構造と配色を読み込みました";
    } catch (error) {
      status.textContent = "読込エラー · "+error.message;
    } finally {
      input.value = "";
    }
  });
  useModel(buildModel(traces[0]));
  new ResizeObserver(draw).observe(canvas);
}
start().catch(error=>{ status.textContent = "起動エラー · "+error.message; });



