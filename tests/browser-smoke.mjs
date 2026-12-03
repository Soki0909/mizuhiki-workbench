import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {existsSync} from "node:fs";
import {mkdir, mkdtemp, readFile, rm, writeFile} from "node:fs/promises";
import {basename, dirname, join, resolve} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {fileURLToPath} from "node:url";
import {startServer} from "../experiments/awaji/serve.mjs";

const root = fileURLToPath(new URL("../",import.meta.url));
const output = join(root,"evidence");
const chrome = process.env.CHROME_PATH ?? [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
].find(existsSync);
if (!chrome) throw new Error("Set CHROME_PATH to a Chromium executable");
const profile = await mkdtemp(join(root,".smoke-chrome-"));
let browser, stopped, server, socket;

try {
  server = await startServer(0);
  browser = spawn(chrome,["--headless","--no-first-run","--no-default-browser-check",
    "--disable-background-networking","--no-proxy-server","--use-angle=swiftshader","--enable-unsafe-swiftshader",
    "--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:"ignore",windowsHide:true});
  stopped = Promise.race([once(browser,"exit"),once(browser,"error")]).catch(()=>{});
  let port;
  for (let attempt = 0; attempt < 100 && !port; attempt++) {
    try {
      port = (await readFile(join(profile,"DevToolsActivePort"),"utf8")).split("\n")[0].trim();
    } catch(error) {
      if (error.code !== "ENOENT" && error.code !== "EBUSY") throw error;
      if (browser.exitCode !== null) throw new Error("Chromium exited during startup");
      await delay(100);
    }
  }
  assert.ok(port,"Chromium DevTools started");
  const base = "http://127.0.0.1:"+port;
  const details = await (await fetch(base+"/json/version")).json();
  const pages = await (await fetch(base+"/json/list")).json();
  socket = new WebSocket(pages.find(page=>page.type === "page").webSocketDebuggerUrl);
  await once(socket,"open");
  const pending = new Map(), problems = [];
  let id = 0;
  socket.addEventListener("message",event=>{
    const message = JSON.parse(event.data);
    if (message.method === "Runtime.exceptionThrown") problems.push(message.params.exceptionDetails.text);
    pending.get(message.id)?.(message);
  });
  function call(method,params={}) {
    const key = ++id;
    return new Promise((resolve,reject)=>{
      const timeout = setTimeout(()=>{
        pending.delete(key);
        reject(new Error("DevTools timeout: "+method+(params.url ? " "+params.url : "")));
      },15000);
      pending.set(key,message=>{
        clearTimeout(timeout);
        pending.delete(key);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      });
      socket.send(JSON.stringify({id:key,method,params}));
    });
  }
  async function evaluate(expression) {
    const result = await call("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  }
  async function ready() {
    for (let i = 0; i < 80; i++) {
      const status = await evaluate('document.getElementById("status")?.textContent');
      if (status?.includes("通過")) return;
      if (status?.includes("エラー")) throw new Error(status);
      await delay(100);
    }
    throw new Error("Demo did not reach ready status");
  }
  await call("Page.enable");
  await call("Runtime.enable");
  await call("Emulation.setDeviceMetricsOverride",{width:1200,height:880,deviceScaleFactor:1,mobile:false});
  await call("Page.navigate",{url:"http://127.0.0.1:"+server.address().port});
  await ready();
  await mkdir(output,{recursive:true});
  async function capture(name) {
    const {data} = await call("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});
    await writeFile(join(output,name+".png"),Buffer.from(data,"base64"));
  }

  const canvasPixels = "document.querySelector('canvas').toDataURL()";
  const canvasHash = async () => createHash("sha256").update(await evaluate(canvasPixels)).digest("hex");
  const front = await canvasHash();
  await capture("awaji-two-front");
  await evaluate("document.querySelector('#back').click()");
  assert.notEqual(await canvasHash(),front);
  await capture("awaji-two-back");
  await evaluate("document.querySelector('#side').click()");
  assert.notEqual(await canvasHash(),front);
  await capture("awaji-two-side");
  await evaluate(`
    window.setRange = (id,value) => {
      const field = document.getElementById(id);
      field.value = value;
      field.dispatchEvent(new Event("input"));
    };
    setRange("azimuth",-180);
  `);
  const half = await canvasHash();
  await evaluate('setRange("azimuth",180)');
  assert.equal(await canvasHash(),half);
  const crossingPixels = await evaluate(`(async()=>{
    const {buildModel} = await import("./model.mjs");
    const {interpolate} = await import("./geometry.mjs");
    const {modelBounds,projectPoint,viewFrame} = await import("./renderer.mjs");
    const data = buildModel(await (await fetch("./trace.json")).json());
    const mutual = data.crossings.filter(({over,under})=>over.strand !== under.strand);
    const canvas = document.querySelector("canvas");
    const gl = canvas.getContext("webgl");
    const frame = viewFrame(modelBounds(data),canvas.width,canvas.height,1);
    const samples = mutual.map(({group,over,under})=>({group,over:over.strand,under:under.strand}));
    for (const [button,angle] of [["front",0],["back",180]]) {
      document.getElementById(button).click();
      mutual.forEach(({over},index)=>{
        const points = data.strands.find(strand=>strand.id === over.strand).points;
        const point = [0,1,2].map(axis=>interpolate(points.map(p=>p[axis]),over.index));
        const [x,y] = projectPoint(point,[angle,0],frame);
        const pixel = new Uint8Array(4);
        gl.readPixels(Math.floor(x*canvas.width),Math.floor(y*canvas.height),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        samples[index][button] = [...pixel];
      });
    }
    return samples;
  })()`);
  const strandAt = ([r,g,b]) => r-g > 50 ? "M1" : g-b > 25 ? "M2" : "unknown";
  assert.equal(crossingPixels.length,16);
  for (const {group,over,under,front,back} of crossingPixels) {
    assert.equal(strandAt(front),over,"front pixel group "+group+" "+front);
    assert.equal(strandAt(back),under,"back pixel group "+group+" "+back);
  }

  await evaluate(`
    document.querySelector("#front").click();
    const swatch = document.querySelector('input[type=color]');
    swatch.value = "#187756";
    swatch.dispatchEvent(new Event("input"));

  `);
  assert.notEqual(await canvasHash(),front,"M1 recolor updates the front view");
  await evaluate('setRange("zoom",2);setRange("elevation",24)');
  await capture("awaji-two-recolored-detail");
  const colored = await canvasHash();
  await evaluate(`
    const saveURL = URL.createObjectURL;
    URL.createObjectURL = blob => {
      window.saved = blob.text();
      return saveURL(blob);
    };
    document.addEventListener("click",event=>{
      if (event.target instanceof HTMLAnchorElement && event.target.download) event.preventDefault();
    },true);
    document.querySelector("#save").click();
  `);
  const saved = await evaluate("window.saved");
  assert.deepEqual(JSON.parse(saved).strands.map(s=>s.color),["#187756","#a5803e"]);
  await evaluate('document.querySelector(\'[name=count][value="1"]\').click()');
  assert.equal(await evaluate("document.querySelectorAll('#palette input').length"),1);
  await evaluate('document.querySelector("#front").click();setRange("zoom",1)');
  await capture("awaji-one-front");
  await evaluate(`
    const input = document.querySelector("#load");
    window.importFile = text => {
      const data = new DataTransfer();
      data.items.add(new File([text],"awaji-2.json",{type:"application/json"}));
      input.files = data.files;
      input.dispatchEvent(new Event("change"));
    };
    importFile(${JSON.stringify(saved)});
  `);
  for (let i = 0; i < 50 && !(await evaluate('document.querySelector("#status").textContent.includes("読み込みました")')); i++) {
    await delay(50);
  }
  assert.equal(await evaluate("document.querySelector('#status').textContent"),"構造と配色を読み込みました");
  await evaluate('setRange("zoom",2);setRange("elevation",24)');
  assert.equal(await canvasHash(),colored);
  await evaluate('importFile("{")');
  for (let i = 0; i < 50 && !(await evaluate('document.querySelector("#status").textContent.includes("読込エラー")')); i++) {
    await delay(50);
  }
  assert.match(await evaluate("document.querySelector('#status').textContent"),/読込エラー/);
  assert.equal(await canvasHash(),colored);
  const mouse = (type,x,y,buttons) => call("Input.dispatchMouseEvent",{type,x,y,button:type==="mouseMoved"?"none":"left",buttons,clickCount:1});
  await mouse("mouseMoved",240,250,0);
  await mouse("mousePressed",240,250,1);
  await mouse("mouseMoved",320,290,1);
  await mouse("mouseReleased",320,290,0);

  assert.notEqual(await canvasHash(),colored);
  await call("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:false});
  await evaluate('document.querySelector("#front").click();setRange("zoom",1)');
  assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth"));
  await capture("awaji-mobile-front");
  await call("Emulation.setDeviceMetricsOverride",{width:1200,height:930,deviceScaleFactor:1,mobile:false});
  await evaluate(`
    window.selectTrace = id => {
      const select = document.querySelector("#sample");
      select.value = id;
      select.dispatchEvent(new Event("change"));
    };
    selectTrace("awaji-washilabo-01");
    document.querySelector("#mark").click();
  `);
  assert.match(await evaluate("document.querySelector('#stats').textContent"),/交差 8件/);
  assert.equal(await evaluate("document.querySelectorAll('#landmarks span').length"),8);
  await capture("awaji-photo-numbered");
  await evaluate('selectTrace("eight-washilabo-01")');
  assert.match(await evaluate("document.querySelector('#stats').textContent"),/交差 4件/);
  assert.equal(await evaluate("document.querySelectorAll('#landmarks span').length"),4);
  await capture("eight-front");
  await evaluate('setRange("zoom",1.8)');
  assert.ok(await evaluate(`[...document.querySelectorAll("#landmarks span")].every(el=>{
    const mark = el.getBoundingClientRect(), frame = el.parentElement.getBoundingClientRect();
    return mark.top > frame.top && mark.bottom < frame.bottom &&
      mark.left > frame.left && mark.right < frame.right;
  })`),"all four crossing markers fit in the close-up");
  await capture("eight-numbered-detail");
  await evaluate('document.querySelector("#back").click()');
  assert.ok(await evaluate("document.querySelector('#landmarks').hidden"));
  await evaluate('setRange("zoom",1)');
  await capture("eight-back");
  await evaluate('document.querySelector("#save").click()');
  const eightSaved = await evaluate("window.saved");
  await evaluate(`selectTrace("awaji-tsuda-01");importFile(${JSON.stringify(eightSaved)})`);
  for (let i = 0; i < 50 && !(await evaluate('document.querySelector("#status").textContent.includes("読み込みました")')); i++) {
    await delay(50);
  }
  assert.equal(await evaluate("document.querySelector('#sample').value"),"eight-washilabo-01");
  assert.match(await evaluate("document.querySelector('#stats').textContent"),/交差 4件/);
  await call("Page.navigate",{url:"http://127.0.0.1:"+server.address().port+"/scene/"});
  for (let i = 0; i < 60; i++) {
    const state = await evaluate("document.querySelector('#scene-status')?.textContent");
    if (state?.includes("通過")) break;
    if (state?.includes("エラー")) throw new Error(state);
    await delay(100);
  }
  assert.equal(await evaluate("document.querySelector('#scene-status')?.textContent"),"構造チェック通過");
  const sceneHash = async () => createHash("sha256").update(await evaluate("document.querySelector('#scene-view').toDataURL()")).digest("hex");
  assert.match(await evaluate("document.querySelector('#scene-stats').textContent"),/紐 13本/);
  await capture("scene-morning-glory-oblique");
  await evaluate("document.querySelector('#scene-front').click()");
  const flowerFront = await sceneHash();
  await capture("scene-morning-glory-front");
  await evaluate("document.querySelector('#scene-side').click()");
  assert.notEqual(await sceneHash(),flowerFront);
  await capture("scene-morning-glory-side");
  await evaluate(`
    window.chooseExample = kind=>{
      const select = document.querySelector("#example");
      select.value = kind;
      select.dispatchEvent(new Event("change"));
    };
    chooseExample("original");
  `);
  assert.match(await evaluate("document.querySelector('#scene-stats').textContent"),/指定交差 3件/);
  await capture("scene-original");
  await evaluate('chooseExample("assembly")');
  assert.match(await evaluate("document.querySelector('#scene-stats').textContent"),/紐 1本 · 指定交差 11件/);
  await capture("scene-assembly");
  const assembly = await sceneHash();
  await evaluate(`
    const swatch = document.querySelector("#cord-color");
    swatch.value = "#18684f";
    swatch.dispatchEvent(new Event("input"));
    document.querySelector("#swap").click();
  `);
  assert.notEqual(await sceneHash(),assembly);
  assert.match(await evaluate("document.querySelector('#scene-stats').textContent"),/紐 1本 · 指定交差 11件/);
  await capture("scene-assembly-swapped");
  const swapped = await sceneHash();
  const assembled = await evaluate(`JSON.parse(document.querySelector("#scene-json").value)`);
  assert.equal(assembled.instances[0].part,"original");
  assert.equal(assembled.cords[0].color,"#18684f");
  assert.equal(assembled.cords[0].route.length,3);
  await evaluate(`
    const createURL = URL.createObjectURL;
    URL.createObjectURL = blob=>{
      window.sceneSave = blob.text();
      return createURL(blob);
    };
    document.addEventListener("click",event=>{
      if (event.target instanceof HTMLAnchorElement && event.target.download) event.preventDefault();
    },true);
    document.querySelector("#scene-save").click();
  `);
  const sceneSave = await evaluate("window.sceneSave");
  assert.deepEqual(JSON.parse(sceneSave),assembled);
  await evaluate(`
    const field = document.querySelector("#scene-json");
    const invalid = JSON.parse(field.value);
    invalid.instances[0].translation[0] -= 12;
    field.value = JSON.stringify(invalid);
    document.querySelector("#scene-apply").click();
  `);
  assert.match(await evaluate("document.querySelector('#scene-edit-status').textContent"),/Disconnected route/);
  assert.equal(await sceneHash(),swapped);
  await evaluate(`
    chooseExample("flower");
    const editor = document.querySelector("#scene-json");
    const custom = JSON.parse(editor.value);
    custom.instances[0].translation[2] += 12;
    editor.value = JSON.stringify(custom);
    document.querySelector("#scene-apply").click();
  `);
  assert.equal(await evaluate("document.querySelector('#example').value"),"custom");
  assert.equal(await evaluate("JSON.parse(document.querySelector('#scene-json').value).instances[0].translation[2]"),12);
  await evaluate(`
    document.querySelector("#scene-front").click();
    const input = document.querySelector("#scene-load");
    const transfer = new DataTransfer();
    transfer.items.add(new File([${JSON.stringify(sceneSave)}],"scene.json",{type:"application/json"}));
    input.files = transfer.files;
    input.dispatchEvent(new Event("change"));
  `);
  for (let i = 0; i < 30 && !(await evaluate("document.querySelector('#scene-stats').textContent.includes('11件')")); i++) {
    await delay(50);
  }
  assert.equal(await sceneHash(),swapped);
  await call("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:false});
  await evaluate('chooseExample("flower")');
  assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth"));
  await call("Emulation.setDeviceMetricsOverride",{width:1200,height:930,deviceScaleFactor:1,mobile:false});
  const origin = "http://127.0.0.1:"+server.address().port;
  await call("Page.navigate",{url:origin+"/catalog/"});
  for (let i = 0; i < 50 && !(await evaluate("document.querySelector('#results article')!==null")); i++) await delay(50);
  assert.equal(await evaluate("document.querySelectorAll('#results article').length"),51);
  await evaluate(`
    window.setCatalog = (view,term)=>{
      const filter = document.querySelector("#filter"), query = document.querySelector("#query");
      filter.value = view;
      query.value = term;
      filter.dispatchEvent(new Event("change"));
      query.dispatchEvent(new Event("input"));
    };
    setCatalog("all","こま結び");
  `);
  const names = await evaluate("[...document.querySelectorAll('#results article h2')].map(h=>h.textContent)");
  assert.ok(names.includes("こま結び（包みの表側）") && names.includes("連続亀の子結び"));
  await evaluate('setCatalog("model","")');
  assert.equal(await evaluate("document.querySelectorAll('#results article').length"),14);
  await capture("catalog-models");
  await evaluate(`document.querySelector('a[href="../scene/?knot=koma-front"]').click()`);
  for (let i = 0; i < 50 && !(await evaluate("document.querySelector('#scene-origin')?.textContent.includes('裏面')")); i++) await delay(60);
  assert.match(await evaluate("document.querySelector('#scene-stats').textContent"),/紐 2本 · 指定交差 6件/);
  await capture("catalog-koma-front");
  const displayKnot = async (id,note)=>{
    await evaluate(`(()=>{ const select = document.querySelector("#example");
      select.value = "knot-"+${JSON.stringify(id)};
      select.dispatchEvent(new Event("change"));
    })()`);
    for (let i = 0; i < 50 && !(await evaluate("document.querySelector('#scene-origin').textContent.includes("+JSON.stringify(note)+")")); i++) await delay(60);
    assert.ok(await evaluate("document.querySelector('#scene-origin').textContent.includes("+JSON.stringify(note)+")"));
    await capture("catalog-"+id);
  };
  await displayKnot("reverse-awaji-tora","紙筒");
  await displayKnot("awaji-two-tsuda","紐間6件");
  await displayKnot("eight-narrow","0.65");
  await displayKnot("half-knot","途中形");
  await displayKnot("reef","独立2本");
  await displayKnot("plait-three","左右1組");
  await displayKnot("plait-four-flat","反復2回");
  await evaluate(`
    const plaitChoice = document.querySelector("#add-knot-choice");
    plaitChoice.value = "reef";
    document.querySelector("#add-knot").click();
  `);
  for (let i = 0; i < 50 && !(await evaluate("document.querySelector('#scene-stats').textContent.includes('13件')")); i++) await delay(60);
  assert.match(await evaluate("document.querySelector('#scene-stats').textContent"),/配置 2個 · 紐 6本 · 指定交差 13件/);
  await capture("catalog-new-combination");
  await displayKnot("overhand","3交差");
  await evaluate(`
    const choice = document.querySelector("#add-knot-choice");
    choice.parentElement.open = true;
    choice.value = "awaji-two-tsuda";
    document.querySelector("#add-knot").click();
  `);
  for (let i = 0; i < 50 && !(await evaluate("document.querySelector('#scene-stats').textContent.includes('11件')")); i++) await delay(60);
  assert.match(await evaluate("document.querySelector('#scene-stats').textContent"),/配置 2個 · 紐 3本 · 指定交差 11件/);
  await capture("catalog-reused");
  await call("Page.navigate",{url:origin+"/tokyo/"});
  for (let i = 0; i < 80 && !(await evaluate("document.querySelector('#bundle-stats')?.textContent.includes('72件')")); i++) await delay(100);
  assert.match(await evaluate("document.querySelector('#bundle-stats').textContent"),/紐 3本 · 交差 72件/);
  await evaluate(`
    window.setBundle = (id, count, fit) => {
      document.querySelector("#template").value = id;
      document.querySelector("#count").value = count;
      document.querySelector("#fit").value = fit;
      document.querySelector("#bundle-form").requestSubmit();
    };
    window.bundleRender = () => document.querySelector("#bundle-view").toDataURL();
    document.querySelector("#lane").value = "1";
    document.querySelector("#lane-color").value = "#5145a0";
    document.querySelector("#lane-color").dispatchEvent(new Event("input"));
    setBundle("awaji-tsuda-01", 5, "grow");
    window.savedBundleView = bundleRender();
  `);
  assert.match(await evaluate("document.querySelector('#bundle-stats').textContent"),/紐 5本 · 交差 200件/);
  await capture("tokyo-five-awaji");
  await evaluate('setBundle("eight-washilabo-01", 5, "fixed")');
  assert.match(await evaluate("document.querySelector('#bundle-status').textContent"),/指定条件/);
  assert.ok(await evaluate("bundleRender() === savedBundleView"));
  await evaluate('setBundle("eight-washilabo-01", 5, "grow")');
  assert.match(await evaluate("document.querySelector('#bundle-stats').textContent"),/交差 100件 · 中心線 5.06倍/);
  const recipeSave = await evaluate(`
    (async () => {
      const create = URL.createObjectURL, click = HTMLAnchorElement.prototype.click;
      let blob;
      try {
        URL.createObjectURL = value => { blob = value; return create(value); };
        HTMLAnchorElement.prototype.click = () => {};
        document.querySelector("#save-recipe").click();
        return blob.text();
      } finally {
        URL.createObjectURL = create;
        HTMLAnchorElement.prototype.click = click;
      }
    })()
  `);
  assert.equal(JSON.parse(recipeSave).colors[1], "#5145a0");
  await evaluate(`
    window.loadBundle = text => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([text], "bundle.json", {type: "application/json"}));
      const input = document.querySelector("#load-recipe");
      input.files = transfer.files;
      input.dispatchEvent(new Event("change"));
    };
    setBundle("awaji-tsuda-01", 1, "grow");
    loadBundle(${JSON.stringify(recipeSave)});
  `);
  for (let i = 0; i < 50 && !(await evaluate("document.querySelector('#bundle-stats').textContent.includes('100件')")); i++) await delay(60);
  assert.match(await evaluate("document.querySelector('#bundle-stats').textContent"),/紐 5本 · 交差 100件/);
  assert.equal(await evaluate(`
    document.querySelector("#lane").value = "1";
    document.querySelector("#lane").dispatchEvent(new Event("change"));
    document.querySelector("#lane-color").value;
  `), "#5145a0");
  assert.ok(await evaluate(`
    const before = bundleRender(), rotation = document.querySelector("#elevation");
    rotation.value = 55;
    rotation.dispatchEvent(new Event("input"));
    before !== bundleRender();
  `));
  await capture("tokyo-five-eight-oblique");
  assert.equal(await evaluate(`
    document.querySelector("#filter").value = "all";
    document.querySelector("#filter").dispatchEvent(new Event("change"));
    document.querySelectorAll("#results li").length;
  `), 175);
  assert.equal(await evaluate(`
    document.querySelector("#query").value = "rasen";
    document.querySelector("#query").dispatchEvent(new Event("input"));
    document.querySelectorAll("#results li").length;
  `), 2);
  await call("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:false});
  assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth"));
  await capture("tokyo-bundle-mobile");
  await call("Emulation.setDeviceMetricsOverride",{width:1200,height:930,deviceScaleFactor:1,mobile:false});
  await evaluate('setBundle("hiraume-tsuda-front-01", 5, "fixed")');
  assert.match(await evaluate("document.querySelector('#bundle-stats').textContent"),/紐 5本 · 交差 275件/);
  assert.match(await evaluate("document.querySelector('#bundle-source').textContent"),/裏面経路と固定は未検証/);
  await capture("tokyo-five-plum-front");
  await evaluate(`
    const template = document.querySelector("#template");
    template.value = "hugging-awaji";
    template.dispatchEvent(new Event("change"));
    document.querySelector("#count").value = 3;
    document.querySelector("#diameter").value = 1.2;
    document.querySelector('[data-group="magenta"] input[name="count"]').value = 2;
    document.querySelector("#bundle-form").requestSubmit();
  `);
  assert.match(await evaluate("document.querySelector('#bundle-stats').textContent"),/紐 5本 · 交差 49件/);
  assert.match(await evaluate(`document.querySelector('[data-group="magenta"] legend').textContent`),/赤紫側/);
  const pairedSave = await evaluate(`
    (async () => {
      const create = URL.createObjectURL, click = HTMLAnchorElement.prototype.click;
      let blob;
      try {
        URL.createObjectURL = value => { blob = value; return create(value); };
        HTMLAnchorElement.prototype.click = () => {};
        document.querySelector("#lane").value = "4";
        document.querySelector("#lane-color").value = "#155070";
        document.querySelector("#lane-color").dispatchEvent(new Event("input"));
        document.querySelector("#save-recipe").click();
        return blob.text();
      } finally {
        URL.createObjectURL = create;
        HTMLAnchorElement.prototype.click = click;
      }
    })()
  `);
  const paired = JSON.parse(pairedSave);
  assert.equal(paired.version, 2);
  assert.equal(paired.groups[0].diameter, 1.2);
  assert.equal(paired.groups[1].colors[1], "#155070");
  await evaluate(`
    setBundle("awaji-tsuda-01", 1, "grow");
    loadBundle(${JSON.stringify(pairedSave)});
  `);
  for (let i = 0; i < 50 && !(await evaluate("document.querySelector('#bundle-stats').textContent.includes('49件')")); i++) await delay(60);
  assert.match(await evaluate("document.querySelector('#bundle-stats').textContent"),/紐 5本 · 交差 49件/);
  assert.equal(await evaluate(`
    const lane = document.querySelector("#lane");
    lane.value = "4";
    lane.dispatchEvent(new Event("change"));
    document.querySelector("#lane-color").value;
  `), "#155070");
  await capture("tokyo-hugging-awaji-unequal");
  const repeatDownload = await evaluate(`
    (async () => {
      const create = URL.createObjectURL, click = HTMLAnchorElement.prototype.click;
      let blob;
      try {
        URL.createObjectURL = value => { blob = value; return create(value); };
        HTMLAnchorElement.prototype.click = () => {};
        document.querySelector("#save-repeat").click();
        const scene = JSON.parse(await blob.text());
        return [scene.units, scene.instances.length, scene.cords.length,
          scene.cords.find(cord => cord.id === "magenta.M2").color];
      } finally {
        URL.createObjectURL = create;
        HTMLAnchorElement.prototype.click = click;
      }
    })()
  `);
  assert.deepEqual(repeatDownload, ["mm", 5, 5, "#155070"]);
  await evaluate(`
    const results = document.querySelector("#results");
    results.querySelector('a[href="../scene/?knot=hugging-awaji"]').click();
  `);
  for (let i = 0; i < 50 && !(await evaluate("document.querySelector('#scene-stats')?.textContent.includes('8件')")); i++) await delay(60);
  assert.match(await evaluate("document.querySelector('#scene-stats').textContent"),/紐 2本 · 指定交差 8件/);
  await capture("tokyo-hugging-awaji-reference");
  await call("Page.navigate",{url:origin+"/tokyo/?template=ume-walker-01"});
  for (let i = 0; i < 80 && !(await evaluate("document.querySelector('#bundle-stats')?.textContent.includes('153件')")); i++) await delay(100);
  assert.match(await evaluate("document.querySelector('#bundle-stats').textContent"),/紐 3本 · 交差 153件/);
  assert.match(await evaluate("document.querySelector('#bundle-source').textContent"),/両端を含む工程図/);
  await capture("tokyo-ume-complete");
  await evaluate(`
    const query = document.querySelector("#query");
    query.value = "hanagasane";
    query.dispatchEvent(new Event("input"));
    document.querySelector('#results a[href="../scene/?work=layered-ume"]').click();
  `);
  for (let i = 0; i < 100 && !(await evaluate("document.querySelector('#scene-stats')?.textContent.includes('825件')")); i++) await delay(60);
  assert.match(await evaluate("document.querySelector('#scene-stats').textContent"),/配置 3個 · 紐 15本 · 指定交差 825件/);
  assert.match(await evaluate("document.querySelector('#scene-origin').textContent"),/裏留め、金具と中央の飾りは未採点/);
  await capture("tokyo-layered-ume");
  await evaluate("document.querySelector('#scene-side').click()");
  await capture("tokyo-layered-ume-side");
  await call("Page.navigate",{url:origin+"/tokyo/"});
  for (let i = 0; i < 80 && !(await evaluate("document.querySelector('#bundle-stats')?.textContent.includes('72件')")); i++) await delay(100);
  await evaluate(`
    const query = document.querySelector("#query");
    query.value = "rasen";
    query.dispatchEvent(new Event("input"));
    document.querySelector('#results a[href="../scene/?work=rasen-study"]').click();
  `);
  for (let i = 0; i < 100 && !(await evaluate("document.querySelector('#scene-stats')?.textContent.includes('196件')")); i++) await delay(60);
  assert.match(await evaluate("document.querySelector('#scene-stats').textContent"),/配置 5個 · 紐 5本 · 指定交差 196件/);
  assert.match(await evaluate("document.querySelector('#scene-origin').textContent"),/実作品の反復数/);
  await capture("tokyo-rasen-repeat");
  await evaluate("document.querySelector('#scene-side').click()");
  await capture("tokyo-rasen-repeat-side");
  await call("Page.navigate",{url:origin+"/tokyo/"});
  for (let i = 0; i < 80 && !(await evaluate("document.querySelector('#bundle-stats')?.textContent.includes('72件')")); i++) await delay(100);
  assert.equal(await evaluate(`
    const filter = document.querySelector("#filter");
    filter.value = "photo";
    filter.dispatchEvent(new Event("change"));
    document.querySelectorAll("#results li").length;
  `), 94);
  await evaluate(`
    const query = document.querySelector("#query");
    query.value = "タッセル";
    query.dispatchEvent(new Event("input"));
    document.querySelector('#results a[href="../scene/?work=tassel-visible"]').click();
  `);
  for (let i = 0; i < 100 && !(await evaluate("document.querySelector('#scene-stats')?.textContent.includes('紐 5本')")); i++) await delay(60);
  assert.match(await evaluate("document.querySelector('#scene-stats').textContent"),/配置 1個 · 紐 5本 · 指定交差 0件/);
  assert.match(await evaluate("document.querySelector('#scene-origin').textContent"),/左側、実寸と奥行きは未採点/);
  await capture("tokyo-tassel-visible");
  await call("Page.navigate",{url:origin+"/tokyo/?template=clef-upper-01"});
  for (let i = 0; i < 80 && !(await evaluate("document.querySelector('#bundle-stats')?.textContent.includes('9件')")); i++) await delay(100);
  assert.match(await evaluate("document.querySelector('#bundle-stats').textContent"),/紐 3本 · 交差 9件/);
  assert.match(await evaluate("document.querySelector('#bundle-source').textContent"),/下の玉/);
  await evaluate(`
    const count = document.querySelector("#count");
    count.value = 5;
    document.querySelector("#bundle-form").requestSubmit();
  `);
  assert.match(await evaluate("document.querySelector('#bundle-stats').textContent"),/紐 5本 · 交差 25件/);
  await capture("tokyo-clef-upper");
  await evaluate(`
    const query = document.querySelector("#query");
    query.value = "青海波";
    query.dispatchEvent(new Event("input"));
    document.querySelector("#results li button").click();
  `);
  assert.match(await evaluate("document.querySelector('#bundle-stats').textContent"),/紐 4本 · 交差 4件/);
  assert.match(await evaluate("document.querySelector('#bundle-source').textContent"),/奥の反復・鎖は未採点/);
  await capture("tokyo-wave-cross");
  await evaluate(`(() => {
    const query = document.querySelector("#query");
    query.value = "Sushi / Tamago";
    query.dispatchEvent(new Event("input"));
    document.querySelector("#results li button").click();
  })()`);
  assert.match(await evaluate("document.querySelector('#bundle-stats').textContent"),/紐 4本 · 交差 4件/);
  assert.match(await evaluate("document.querySelector('#bundle-source').textContent"),/白い台、土台への固定/);
  await capture("tokyo-tamago-band");
  await evaluate(`document.querySelector('#results a[href="../scene/?work=tamago-support"]').click()`);
  for (let i = 0; i < 100 && !(await evaluate("document.querySelector('#scene-stats')?.textContent.includes('紐 6本')")); i++) await delay(60);
  assert.match(await evaluate("document.querySelector('#scene-stats').textContent"),/配置 2個 · 紐 6本 · 指定交差 1件/);
  assert.match(await evaluate("document.querySelector('#scene-origin').textContent"),/白い支持輪の形・本数・配置は試験値/);
  assert.equal(await evaluate("document.querySelector('#scene-elevation').value"),"-38");
  await capture("tokyo-tamago-support");
  await call("Page.navigate", {url:origin+"/tokyo/?template=leaf-outer-arc"});
  for (let i = 0; i < 100 && !(await evaluate("document.querySelector('#bundle-stats')?.textContent.includes('交差 8件')")); i++) await delay(60);
  assert.match(await evaluate("document.querySelector('#bundle-stats').textContent"),/紐 6本 · 交差 8件/);
  const leafSave = await evaluate(`(async () => {
    document.querySelector("#count").value = 3;
    document.querySelector('[data-group="stem"] input[name="diameter"]').value = 1;
    document.querySelector('[data-group="stem"] input[name="gap"]').value = 0.3;
    document.querySelector('[data-group="return"] input[name="count"]').value = 4;
    document.querySelector('[data-group="return"] input[name="diameter"]').value = 0.65;
    document.querySelector('[data-group="return"] input[name="gap"]').value = 0.2;
    document.querySelector("#bundle-form").requestSubmit();
    const create = URL.createObjectURL, click = HTMLAnchorElement.prototype.click;
    let blob;
    try {
      URL.createObjectURL = value => { blob = value; return create(value); };
      HTMLAnchorElement.prototype.click = () => {};
      const select = document.querySelector("#lane");
      select.value = [...select.options].find(option => option.dataset.id === "return.M4").value;
      select.dispatchEvent(new Event("change"));
      const color = document.querySelector("#lane-color");
      color.value = "#a55276";
      color.dispatchEvent(new Event("input"));
      document.querySelector("#save-recipe").click();
      return blob.text();
    } finally {
      URL.createObjectURL = create;
      HTMLAnchorElement.prototype.click = click;
    }
  })()`);
  const leafGroups = JSON.parse(leafSave).groups;
  assert.deepEqual(leafGroups.map(group => [group.id,group.count,group.diameter,group.gap]),
    [["outer",3,0.8,0.25],["stem",2,1,0.3],["return",4,0.65,0.2]]);
  assert.equal(leafGroups[2].colors[3], "#a55276");
  await evaluate(`(() => {
    const select = document.querySelector("#template");
    select.value = "awaji-tsuda-01";
    select.dispatchEvent(new Event("change"));
    document.querySelector("#bundle-form").requestSubmit();
  })()`);
  assert.equal(await evaluate("document.querySelector('#additional-groups').childElementCount"), 0);
  await evaluate(`(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([${JSON.stringify(leafSave)}], "leaf.json", {type:"application/json"}));
    const input = document.querySelector("#load-recipe");
    input.files = transfer.files;
    input.dispatchEvent(new Event("change"));
  })()`);
  for (let i = 0; i < 50 && !(await evaluate("document.querySelector('#bundle-stats').textContent.includes('18件')")); i++) await delay(60);
  assert.match(await evaluate("document.querySelector('#bundle-stats').textContent"),/紐 9本 · 交差 18件/);
  assert.equal(await evaluate(`document.querySelector('[data-group="return"] input[name="count"]').value`), "4");
  assert.match(await evaluate("document.querySelector('#bundle-source').textContent"),/3区間の端の連続性/);
  await capture("tokyo-leaf-three-groups");
  await call("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:false});
  assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth"));
  await call("Emulation.setDeviceMetricsOverride",{width:1200,height:930,deviceScaleFactor:1,mobile:false});
  await evaluate(`
    window.setLeafRows = (rows,count,fit) => {
      const select = document.querySelector("#template");
      select.value = "leaf-row-study-" + rows;
      select.dispatchEvent(new Event("change"));
      document.querySelector("#count").value = count;
      document.querySelector("#fit").value = fit;
      document.querySelector("#bundle-form").requestSubmit();
    };
    setLeafRows(1,1,"fixed");
  `);
  assert.match(await evaluate("document.querySelector('#bundle-stats').textContent"),/紐 1本 · 交差 11件/);
  await evaluate('setLeafRows(4,2,"fixed")');
  assert.match(await evaluate("document.querySelector('#bundle-status').textContent"),/基準の交差に対応しない交点/);
  assert.match(await evaluate("document.querySelector('#bundle-stats').textContent"),/紐 1本 · 交差 11件/);
  await evaluate('setLeafRows(4,2,"grow")');
  assert.match(await evaluate("document.querySelector('#bundle-stats').textContent"),/紐 2本 · 交差 80件/);
  assert.match(await evaluate("document.querySelector('#bundle-source').textContent"),/具体的な上下・折り返しは試作/);
  await capture("tokyo-leaf-four-rows");
  await call("Page.navigate", {url:origin+"/scene/?work=leaf-passage"});
  for (let i = 0; i < 100 && !(await evaluate("document.querySelector('#scene-origin')?.textContent.includes('各段の通過')")); i++) await delay(60);
  assert.match(await evaluate("document.querySelector('#scene-origin').textContent"),/各段の通過と紐の非接触を確認済み/);
  assert.match(await evaluate("document.querySelector('#scene-stats').textContent"),/配置 1個 · 紐 1本/);
  const leafPassageImage = await canvasHash();
  await capture("tokyo-leaf-passage");
  await evaluate(`(() => {
    const select = document.querySelector("#example");
    select.value = "work-leaf-passage-miss";
    select.dispatchEvent(new Event("change"));
  })()`);
  for (let i = 0; i < 100 && !(await evaluate("document.querySelector('#scene-origin').textContent.includes('一部が未成立')")); i++) await delay(60);
  assert.match(await evaluate("document.querySelector('#scene-origin').textContent"),/通過・隙間・曲げ条件の一部が未成立/);
  assert.notEqual(await canvasHash(),leafPassageImage);
  await capture("tokyo-leaf-passage-miss");
  await call("Page.navigate", {url:origin+"/scene/?work=spatial-design"});
  for (let i = 0; i < 100 && !(await evaluate("document.querySelector('#scene-stats')?.textContent.includes('紐 3本')")); i++) await delay(60);
  assert.match(await evaluate("document.querySelector('#scene-status').textContent"),/標本の幾何条件を通過/);
  const designText = await evaluate(`(async () => {
    const selection = document.querySelector("#cord");
    selection.value = "ribbon.2";
    selection.dispatchEvent(new Event("change"));
    const color = document.querySelector("#cord-color");
    color.value = "#18684f";
    color.dispatchEvent(new Event("input"));
    const create = URL.createObjectURL, click = HTMLAnchorElement.prototype.click;
    let blob, filename;
    try {
      URL.createObjectURL = value => { blob = value; return create(value); };
      HTMLAnchorElement.prototype.click = function() { filename = this.download; };
      document.querySelector("#scene-save").click();
      return {filename, text:await blob.text()};
    } finally {
      URL.createObjectURL = create;
      HTMLAnchorElement.prototype.click = click;
    }
  })()`);
  const design = JSON.parse(designText.text);
  assert.equal(designText.filename,"mizuhiki-design.json");
  assert.equal(design.bundles[0].colors[1],"#18684f");
  assert.equal(design.joins.length,1);
  design.scene.instances[1].translation = [88,50,10];
  design.bundles[0].count = 5;
  await evaluate(`(() => {
    document.querySelector("#scene-json").value = ${JSON.stringify(JSON.stringify(design))};
    document.querySelector("#scene-apply").click();
  })()`);
  assert.match(await evaluate("document.querySelector('#scene-stats').textContent"),/配置 3個 · 紐 5本/);
  assert.match(await evaluate("document.querySelector('#scene-status').textContent"),/標本の幾何条件を通過/);
  await capture("design-spatial-five");
  const holdout = await readFile(new URL("./fixtures/orbit-and-riser.json",import.meta.url),"utf8");
  await evaluate(`(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([${JSON.stringify(holdout)}], "holdout.json", {type:"application/json"}));
    const input = document.querySelector("#scene-load");
    input.files = transfer.files;
    input.dispatchEvent(new Event("change"));
  })()`);
  for (let i = 0; i < 100 && !(await evaluate("document.querySelector('#cord option')?.value === 'rim-loop'")); i++) await delay(60);
  assert.match(await evaluate("document.querySelector('#scene-stats').textContent"),/配置 2個 · 紐 3本/);
  assert.match(await evaluate("document.querySelector('#scene-status').textContent"),/標本の幾何条件を通過/);
  await capture("design-holdout");
  await call("Page.navigate", {url:origin+"/scene/?work=spatial-crossing"});
  for (let i = 0; i < 100 && !(await evaluate("document.querySelector('#scene-stats')?.textContent.includes('指定交差 8件')")); i++) await delay(60);
  assert.match(await evaluate("document.querySelector('#scene-status').textContent"),/固定候補 1\/1件/);
  await capture("design-crossing-lanes");
  await evaluate(`(() => {
    const editor = document.querySelector("#scene-json"), design = JSON.parse(editor.value);
    design.crossingWindows[0].radius = 0.25;
    editor.value = JSON.stringify(design);
    document.querySelector("#scene-apply").click();
  })()`);
  assert.match(await evaluate("document.querySelector('#scene-status').textContent"),/交差の未成立 6件/);
  const seamAsset = await readFile(new URL("./fixtures/seam-and-crossing.json",import.meta.url),"utf8");
  await evaluate(`(() => {
    document.querySelector("#scene-json").value = ${JSON.stringify(seamAsset)};
    document.querySelector("#scene-apply").click();
  })()`);
  assert.match(await evaluate("document.querySelector('#scene-stats').textContent"),/紐 5本 · 指定交差 6件/);
  assert.match(await evaluate("document.querySelector('#scene-status').textContent"),/標本の幾何条件を通過/);
  await capture("design-closed-bundle");
  await call("Page.navigate", {url:origin+"/scene/?work=derived-design"});
  for (let i = 0; i < 100 && !(await evaluate("document.querySelector('#scene-stats')?.textContent.includes('指定交差 12件')")); i++) await delay(60);
  assert.match(await evaluate("document.querySelector('#scene-status').textContent"),/交差の探索範囲を導出 2件 · 接続長を導出 1件/);
  await evaluate(`(() => {
    const editor = document.querySelector("#scene-json"), design = JSON.parse(editor.value);
    design.scene.instances[1].translation = [49,12,20];
    design.bundles[0].count = 4;
    editor.value = JSON.stringify(design);
    document.querySelector("#scene-apply").click();
  })()`);
  assert.match(await evaluate("document.querySelector('#scene-stats').textContent"),/紐 8本 · 指定交差 16件/);
  assert.match(await evaluate("document.querySelector('#scene-status').textContent"),/標本の幾何条件を通過/);
  assert.equal(await evaluate(`(() => {
    const design = JSON.parse(document.querySelector("#scene-json").value);
    return !("crossingWindows" in design) && !("handle" in design.joins[0]);
  })()`),true);
  await capture("design-derived-edited");
  await call("Page.navigate", {url:origin+"/scene/?work=guarded-design"});
  for (let i = 0; i < 100 && !(await evaluate("document.querySelector('#scene-stats')?.textContent.includes('指定交差 2件')")); i++) await delay(60);
  await evaluate(`(() => {
    const editor = document.querySelector("#scene-json"), design = JSON.parse(editor.value);
    const spans = design.scene.parts[0].paths[1].segments;
    spans[2].to[1] = 0.65;
    spans[3].to[1] = 0.4;
    editor.value = JSON.stringify(design);
    document.querySelector("#scene-guard").click();
  })()`);
  assert.match(await evaluate("document.querySelector('#scene-status').textContent"),/変更量 40\.0%で停止 · 交差候補が複数/);
  assert.match(await evaluate("document.querySelector('#scene-stats').textContent"),/紐 3本 · 指定交差 2件/);
  await capture("design-guarded-crossing");
  await call("Page.navigate", {url:origin+"/scene/?work=swept-design"});
  for (let i = 0; i < 100 && !(await evaluate("document.querySelector('#translation-instance option')?.value === 'moving'")); i++) await delay(60);
  await evaluate(`(() => {
    document.querySelector("#translation-study").open = true;
    document.querySelector("#translation-x").value = 16;
    document.querySelector("#translation-form").requestSubmit();
  })()`);
  assert.match(await evaluate("document.querySelector('#translation-status').textContent"),/直線移動は 1\.3% で停止 · moving\/obstacle/);
  assert.equal(await evaluate("JSON.parse(document.querySelector('#scene-json').value).scene.instances[0].translation[0]"),0);
  await evaluate("document.querySelector('#try-detour').click()");
  assert.match(await evaluate("document.querySelector('#translation-status').textContent"),/迂回経路で到達/);
  assert.equal(await evaluate("JSON.parse(document.querySelector('#scene-json').value).scene.instances[0].translation[0]"),16);
  await capture("design-swept-detour");
  await call("Page.navigate",{url:origin+"/scene/?work=spatial-design"});
  for (let i = 0; i < 100 && !(await evaluate("document.querySelector('#sculpt-span option')?.value === 'near / curve / s1'")); i++) await delay(60);
  const beforeSculpt = await sceneHash();
  await evaluate(`(() => {
    const study = document.querySelector("#sculpt-study"), span = document.querySelector("#sculpt-span");
    study.open = true;
    span.value = "far / curve / s1";
    span.dispatchEvent(new Event("change"));
    document.querySelector("#sculpt-z").value = 4;
    document.querySelector("#sculpt-form").requestSubmit();
  })()`);
  assert.match(await evaluate("document.querySelector('#sculpt-status').textContent"),/変更を保留 · 指定した曲げ条件/);
  assert.equal(await sceneHash(),beforeSculpt);
  assert.equal(await evaluate("document.querySelector('#sculpt-marker').hidden"),false);
  await evaluate(`(() => {
    document.querySelector("#sculpt-z").value = 1;
    document.querySelector("#sculpt-form").requestSubmit();
  })()`);
  assert.match(await evaluate("document.querySelector('#sculpt-status').textContent"),/指定位置に到達/);
  assert.notEqual(await sceneHash(),beforeSculpt);
  assert.equal(await evaluate(`(() => {
    const {scene} = JSON.parse(document.querySelector("#scene-json").value);
    return scene.parts.find(part=>part.id === scene.instances[0].part).paths[0].segments.length === 1 &&
      scene.parts.find(part=>part.id === scene.instances[1].part).paths[0].segments.length === 2;
  })()`),true);
  await call("Emulation.setDeviceMetricsOverride",{width:1200,height:1120,deviceScaleFactor:1,mobile:false});
  await capture("design-sculpt-point");
  await call("Page.navigate",{url:origin+"/scene/?work=local-bundles-design"});
  for (let i = 0; i < 100 && !(await evaluate("document.querySelector('#local-bundle option')?.value === 'entry-five'")); i++) await delay(60);
  const beforeLocalDocument = await evaluate("document.querySelector('#scene-json').value");
  await evaluate("document.querySelector('#local-bundle-study').open = true");
  await delay(80);
  const beforeLocal = await sceneHash();
  await evaluate(`(() => {
    document.querySelector("#local-bundle-study").open = true;
    const group = document.querySelector("#local-bundle");
    group.value = "split-two";
    group.dispatchEvent(new Event("change"));
    document.querySelector('#local-bundle-members input[value="c1"]').click();
    document.querySelector("#local-bundle-form").requestSubmit();
  })()`);
  assert.match(await evaluate("document.querySelector('#local-bundle-status').textContent"),/1本の形を更新/);
  assert.notEqual(await sceneHash(),beforeLocal);
  await evaluate(`(() => {
    document.querySelector("#local-bundle-lift").value = 4;
    document.querySelector("#local-bundle-lift").dispatchEvent(new Event("input"));
    document.querySelector("#local-bundle-form").requestSubmit();
  })()`);
  assert.deepEqual(await evaluate(`JSON.parse(document.querySelector("#scene-json").value)
    .scene.parts.find(part=>part.id === "split").paths.slice(0,2).map(path=>path.segments.length)`),[1,2]);
  await capture("design-local-bundles");
  await evaluate("document.querySelector('#local-bundle-undo').click()");
  assert.equal(await evaluate("document.querySelector('#scene-json').value"),beforeLocalDocument);
  await evaluate(`(() => {
    document.querySelector('#add-knot-choice').value = "awaji-one";
    document.querySelector('#add-knot').click();
  })()`);
  for (let i = 0; i < 100 && !(await evaluate("document.querySelector('#scene-stats')?.textContent.includes('紐 7本')")); i++) await delay(60);
  assert.match(await evaluate("document.querySelector('#scene-stats').textContent"),/紐 7本/);
  assert.equal(await evaluate("document.querySelector('#local-bundle').options.length"),7);
  await call("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true,screenWidth:390,screenHeight:844});
  await call("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:1});
  assert.equal(await evaluate("matchMedia('(pointer: coarse)').matches"),true);
  const touchTarget = await evaluate(`(() => {
    const target = document.querySelector('#local-bundle-members input');
    target.scrollIntoView({block:"center"});
    const rect = target.getBoundingClientRect();
    return {x:rect.x+rect.width/2,y:rect.y+rect.height/2};
  })()`);
  await call("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[touchTarget]});
  await call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  for (let i = 0; i < 20 && await evaluate("document.querySelector('#local-bundle-members input').checked"); i++) await delay(50);
  assert.equal(await evaluate("document.querySelector('#local-bundle-members input').checked"),false);
  assert.deepEqual(problems,[]);
  const result = {browser:details.Browser,node:process.version,crossingPixels,
    bundleChecks:["3 to 5 cords","fixed-size rollback","automatic expansion","color and recipe round trip","rotation","175 URL inventory and search","390px layout","scoped plum bundle","Rasen source links to the verified knot component","independent 3+2 bundle controls and recipe roundtrip","plum with both ends","linked three-layer study front and side","parameterized hugging-Awaji repeat export","Rasen linked study front and side","94 product photo records and visible tassel","source-linked treble loop and wave crossing with adjustable cords","Tamago photo crossing and dimensioned support study"],
    leafChecks:["independent counts, radii, gaps and color", "three-group recipe round trip", "390px layout",
      "one-row source-backed Awaji seed extension", "four-row fixed rejection and parallel-cord expansion",
      "linked aperture and outside counterexample renders"],
    designChecks:["portable JSON saved with lane color and join", "five lanes after changing placement",
      "unknown closed orbit and vertical bundle imported from data", "multi-axis crossings and attachment lane",
      "narrow crossing window diagnostics", "data-only closed bundle crossing at seam",
      "derived crossing windows and join retained after a placement and count edit",
      "guarded editing stops before replacing a declared crossing",
      "coordinate form detects swept collision and applies a checked detour",
      "local curve control marks a point, preserves a shared part, and rejects a bend-limit violation",
      "local bundle subset edit, replay, undo, catalog combination and emulated touch selection"],
    catalogChecks:["51 records","filter 14 models","alias search preserves two Koma uses","four new models and mixed plait and reef placement",
      "source-backed deep link","source and computed specimens","place a catalog asset beside an existing knot"],
    sceneChecks:["morning glory front and side","original local crossings","single cord across reordered modules",
      "recolor retained after reorder","schema-compatible JSON export and re-open","valid placement edit",
      "disconnected edit rollback","390px layout"],
    checks:["rendered front/back/side","360 degree equality","front/back crossing occlusion",
      "strand recolor","single/two strand switch","JSON export and import","invalid JSON keeps current view","pointer drag","390px layout",
      "source and knot switch","numbered landmarks","figure-eight export and import"]};
  await writeFile(join(output,"awaji-two-recolored.json"),saved+"\n");
  await writeFile(join(output,"browser-smoke.json"),JSON.stringify(result,null,2)+"\n");
  console.log(JSON.stringify(result,null,2));
} finally {
  socket?.close();
  browser?.kill();
  if (stopped) await Promise.race([stopped,delay(2000)]);
  if (server) await new Promise(resolve=>server.close(resolve));
  if (resolve(dirname(profile)) === resolve(root) && basename(profile).startsWith(".smoke-chrome-")) {
    await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:100});
  }
}













