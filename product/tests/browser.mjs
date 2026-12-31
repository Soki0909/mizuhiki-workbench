// Browser regression for the UX-2 shell. Drives headless Chrome over CDP on
// desktop, phone, 320px and landscape, and keeps the storage, conflict,
// offline, update and cache guarantees of the previous suite.
// Evidence (screenshots + result.json) goes to MIZUHIKI_EVIDENCE_DIR or ../evidence/.
import assert from "node:assert/strict";
import {mkdir,readFile,writeFile,mkdtemp,rm} from "node:fs/promises";
import {existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL,fileURLToPath} from "node:url";
import {setTimeout as delay} from "node:timers/promises";
import {build} from "../build.mjs";
import {swatches} from "../src/studio/swatches.mjs";
import {serve} from "../serve.mjs";
import {launch} from "./lib/cdp.mjs";

await build();
const server=await serve(0), app="http://127.0.0.1:"+server.address().port+"/product/edit/";
const out=process.env.MIZUHIKI_EVIDENCE_DIR?pathToFileURL(join(process.env.MIZUHIKI_EVIDENCE_DIR,".")+"/"):new URL("../evidence/",import.meta.url);
await mkdir(out,{recursive:true});
const downloads=await mkdtemp(join(tmpdir(),"mizuhiki-dl-"));
const workerFile=new URL("../dist/product/sw.js",import.meta.url);
const originalWorker=await readFile(workerFile,"utf8");
const key="mizuhiki-product-v1";
const result={app,checks:{}};
const page=await launch();
const S=expression=>page.eval(expression);
const ok=(name,value=true)=>{result.checks[name]=value;console.log("✔",name);};

async function open({clear=true}={}){
  await page.goto(app);
  if(clear){await S("localStorage.clear();sessionStorage.clear();true");await page.call("Page.reload");await delay(150);}
  await page.until("document.documentElement.dataset.ready==='true'",15000);
  await delay(150);
}
const saved=async()=>{
  await page.until("document.getElementById('save-state').textContent!=='保存中…'");
  return S(`(()=>{const s=localStorage.getItem('${key}');return s&&JSON.parse(JSON.parse(s).draft)})()`);
};
const draftExpr=`JSON.parse(JSON.parse(localStorage.getItem('${key}')).draft)`;
const status=()=>S("document.getElementById('status').textContent");
const visible=selector=>S(`(()=>{const n=document.querySelector(${JSON.stringify(selector)});return !!n&&!n.closest('[hidden]')&&n.getClientRects().length>0})()`);
const shot=name=>page.shot(fileURLToPath(new URL(name+".png",out)));
async function press(selector){
  await page.until(`(()=>{const n=document.querySelector(${JSON.stringify(selector)});return !!n&&!n.disabled&&n.getClientRects().length>0})()`);
  // The bar rides on the closing sheet: aim once it has come to rest.
  for(let last="",still=0;still<2;){
    const {x,y}=await page.box(selector), now=x+","+y;
    still=now===last?still+1:0;last=now;await delay(40);
  }
  await page.tap(selector);
  await delay(80);
}
/** Screen point on the first selectable cord, found through the app's own picking. */
async function cordPoint(){
  const c=await page.box("#canvas");
  for(let fy=.2;fy<=.8;fy+=.04)for(let fx=.15;fx<=.85;fx+=.04){
    const x=c.left+c.width*fx,y=c.top+c.height*fy;
    const hit=await S(`(()=>{const e=document.elementFromPoint(${x},${y});return e&&e.id==='canvas'})()`);
    if(!hit)continue;
    // Probe without changing state: tap, check, undo the selection if needed.
    await page.tap(x,y);
    if(await visible("#selection-chip")&&await S("/水引|\\d本/.test(document.getElementById('selection-label').textContent)"))return [x,y];
  }
  throw new Error("No cord found on canvas");
}
/** A still press that outlasts the long-press delay. */
async function longPress(x,y,ms=700){
  await page.call("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
  await delay(ms);
  await page.call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  await delay(80);
}
async function rightClick(x,y){
  await page.call("Input.dispatchMouseEvent",{type:"mouseMoved",x,y});
  await page.call("Input.dispatchMouseEvent",{type:"mousePressed",x,y,button:"right",buttons:2,clickCount:1});
  await page.call("Input.dispatchMouseEvent",{type:"mouseReleased",x,y,button:"right",buttons:0,clickCount:1});
  await delay(80);
}
const menuOpen=()=>S("document.getElementById('item-menu').matches(':popover-open')");
/** A fixed wait is too short on a busy machine: ask whether the sheet still moves. */
const sheetStill=()=>page.until("document.getElementById('inspector').getAnimations().length===0");
async function emptyPoint(){
  const c=await page.box("#canvas");
  return [c.left+c.width*.5,c.top+c.height*.25];
}

try{
  /* ---------- desktop: core creation flow ---------- */
  await page.emulate("desktop");
  await open();
  assert.match(await status(),/あわじ結び/);
  await shot("desktop-open");
  const [cx,cy]=await cordPoint();
  // A tap selects the whole bundle: the awaji example is one bundle of three cords.
  assert.match(await S("document.getElementById('selection-label').textContent"),/^3本/);
  ok("tapSelectsBundle",await S("document.getElementById('selection-label').textContent"));
  assert.equal(await S("document.querySelectorAll('#panel .tones button').length>0"),true);
  // The selection does not darken colours: inspector shows the cord's colour.
  await page.tap(...await emptyPoint());
  assert.equal(await visible("#selection-chip"),false);
  ok("emptyTapClearsSelection");
  await page.tap(cx,cy);
  // 「1本ずつ」 narrows the bundle to the tapped cord; ] then steps cord by cord.
  await press("#single-select");
  assert.match(await S("document.getElementById('selection-label').textContent"),/水引 \d/);
  await page.eval("document.getElementById('canvas').focus()");
  await page.key("]");
  const one=await S("document.getElementById('selection-label').textContent");
  assert.match(one,/水引 \d/);
  ok("bracketCyclesCords",one);
  await press("#single-select");
  assert.match(await S("document.getElementById('selection-label').textContent"),/^3本/);
  ok("singleToggleReturnsToBundle");
  // Colour from the quick palette changes every segment of the selected cord.
  await press("#tool-color");
  assert.equal(await S("document.getElementById('quick-palette').matches(':popover-open')"),true);
  const before=await saved();
  await page.eval("document.querySelector('#quick-palette .tones button:nth-child(4)').click()");
  await page.until("document.getElementById('status').textContent.includes('色を適用')");
  const afterColor=await saved();
  assert.notDeepEqual(afterColor,before);
  ok("quickPaletteRecolorsAndSaves");
  // Numeric placement: X moves the part and persists.
  await page.eval("document.querySelector('[data-panel=design]').click()");
  const xInput=`[...document.querySelectorAll('#panel input')].find(i=>i.getAttribute('aria-label')==='X 位置')`;
  await S(`(()=>{const i=${xInput};i.value='12';i.dispatchEvent(new Event('change'));return true})()`);
  await page.until(`JSON.parse(JSON.parse(localStorage.getItem('${key}')).draft).design.scene.instances[0].translation[0]===12`);
  ok("numericPlacementPersists");
  await page.key("z",{modifiers:2});
  await page.until(`JSON.parse(JSON.parse(localStorage.getItem('${key}')).draft).design.scene.instances[0].translation[0]===0`);
  ok("undoRestoresPlacement");
  // Character keys and Delete act only on the focused canvas.
  await page.tap(cx,cy);
  await S("[...document.querySelectorAll('#panel button')].find(b=>b.textContent.includes('複製')).focus();true");
  await page.key("Delete");await page.key("Backspace");await page.key("o");await delay(200);
  assert.equal((await saved())?.design.scene.instances.length??1,1);
  ok("shortcutsScopedToCanvas");
  // Delete then undo restores the part.
  await page.eval("document.getElementById('canvas').focus()");
  await page.tap(cx,cy);
  await page.key("Delete");
  await page.until("document.getElementById('status').textContent.includes('削除しました')");
  assert.equal((await saved()).design.scene.instances.length,0);
  assert.equal(await visible("#empty-stage"),true);
  await page.key("z",{modifiers:2});
  await page.until(`JSON.parse(JSON.parse(localStorage.getItem('${key}')).draft).design.scene.instances.length===1`);
  ok("deleteAndUndo");
  // Blank work → loop → pull a rim grip → scale handle.
  await press("#menu-trigger");
  assert.equal(await S("document.getElementById('file-menu').matches(':popover-open')"),true);
  await page.key("ArrowDown");
  assert.equal(await S("document.activeElement.closest('#file-menu')!==null"),true);
  ok("fileMenuKeyboard");
  await press("#new-work");
  await page.until("!document.getElementById('empty-stage').hidden");
  await shot("desktop-blank");
  await press("#start-loop");
  await page.until("document.getElementById('status').textContent.includes('3本の輪を置きました')");
  const loopBefore=(await saved()).design;
  const loopIds=loopBefore.scene.cords.map(c=>c.id);
  assert.equal(loopIds.length,3);
  await page.until("[...document.querySelectorAll('#loop-grips circle')].some(n=>!n.hasAttribute('hidden'))&&!document.getElementById('scale-handle').hidden");
  await delay(100);
  const grip=await S(`(()=>{const g=[...document.querySelectorAll('#loop-grips circle')].find(n=>!n.hasAttribute('hidden'));const r=g.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  await page.drag(grip,[grip[0]+40,grip[1]-50],{steps:14});
  await page.until("document.getElementById('status').textContent.includes('形を調整')");
  // Pulling the rim of a bundle reshapes every lane, not just one.
  const pulled=(await saved()).design;
  for(const [i,path] of pulled.scene.parts[0].paths.entries())assert.notDeepEqual(path,loopBefore.scene.parts[0].paths[i]);
  ok("pullBundleLoopRim");
  await page.until("!document.getElementById('scale-handle').hidden");
  await delay(100);
  const handle=await page.box("#scale-handle");
  await page.drag([handle.x,handle.y],[handle.x+40,handle.y],{steps:10});
  await page.until("document.getElementById('status').textContent.includes('大きさを変えました')");
  ok("scaleHandle");
  await shot("desktop-loop");
  // Draw a free path with points.
  await page.key("p");
  const c=await page.box("#canvas");
  for(const [fx,fy] of [[.25,.3],[.4,.22],[.55,.3]])await page.tap(c.left+c.width*fx,c.top+c.height*fy);
  assert.equal(await S("document.getElementById('point-count').textContent"),"3点");
  const lockedAngle=await S("document.getElementById('view-angle').textContent");
  await page.key("3");await delay(100);
  assert.equal(await S("document.getElementById('view-angle').textContent"),lockedAngle);
  ok("viewLockedWhileDrawing");
  await page.key("z",{modifiers:2});
  assert.equal(await S("document.getElementById('point-count').textContent"),"2点");
  await press("#finish-path");
  await page.until("document.getElementById('status').textContent.includes('3本の経路を追加')");
  ok("drawPathWithPointUndo");
  // The toolbar count sets how many cords new parts get.
  await page.tap(...await emptyPoint());
  await press("#tool-count");
  await page.until("document.getElementById('count-popover').matches(':popover-open')");
  await S("document.querySelector('#count-popover [aria-label=\"置く本数を1増やす\"]').click()");
  await page.until("document.querySelector('#tool-count .icon-label').textContent==='4本'");
  await S("document.querySelector('#count-popover [aria-label=\"置く本数を1減らす\"]').click()");
  await page.until("document.querySelector('#tool-count .icon-label').textContent==='3本'");
  await page.key("Escape");
  ok("toolbarCount");
  // Add the awaji template from the add panel; view refits when it leaves the canvas.
  await press("#outline-add");
  await S("document.querySelector('#outline-body [data-key=\"add-awaji\"]').click()");
  await page.until("document.getElementById('selection-label').textContent.includes('あわじ結び')",15000);
  assert.equal((await saved()).design.scene.instances.length,3);
  ok("addTemplate");
  // 本数: the placed knot (3 strands) becomes 4, keeping the middle cords' IDs; Undo returns to 3.
  const knotPart=async()=>{await saved();return S(`(()=>{const s=${draftExpr}.design.scene;const i=s.instances.at(-1).id;return s.cords.filter(c=>c.route[0].instance===i).map(c=>c.id);})()`);};
  const three=await knotPart();
  assert.equal(three.length,3);
  await page.until("!!document.querySelector('#panel [aria-label=\"本数を1増やす\"]:not(:disabled)')");
  await S("document.querySelector('#panel [aria-label=\"本数を1増やす\"]').focus()");
  await page.key("Enter",{text:"\r"});
  // The larger knot may bring the view along, and that message replaces the one about the count.
  await page.until(`(()=>{const s=${draftExpr}.design.scene,i=s.instances.at(-1).id;return s.cords.filter(c=>c.route[0].instance===i).length===4})()`,15000);
  // Keyboard users stay on the control they pressed after the panel re-renders.
  assert.equal(await S("document.activeElement.getAttribute('aria-label')"),"本数を1増やす");
  const four=await knotPart();
  assert.equal(four.length,4);
  // Lanes stay symmetric: going 3→4 keeps the old cords as lanes 1–3 and adds one at the edge.
  assert.deepEqual(four.slice(0,3),three);
  await press("#undo");
  await page.until("document.getElementById('status').textContent.includes('取り消しました')");
  assert.deepEqual(await knotPart(),three);
  ok("knotStrandCount");
  // Views: keys and gizmo.
  await page.eval("document.getElementById('canvas').focus()");
  await page.key("7");
  await page.until("/ 88°$/.test(document.getElementById('view-angle').textContent)");
  await page.key("1");
  const axis=await S(`(()=>{const g=[...document.querySelectorAll('#gizmo .axis')].find(n=>n.textContent==='X');const r=g.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  await page.tap(...axis);
  await page.until("document.getElementById('status').textContent.includes('右側面')");
  ok("viewKeysAndGizmo");
  await S("document.querySelectorAll('#gizmo .axis')[1].focus();true");
  await page.key("Enter");await delay(150);
  assert.equal(await S("document.activeElement.classList.contains('axis')"),true);
  // Assistive technology activates role=button with a bare click (no pointer events).
  await S("[...document.querySelectorAll('#gizmo .axis')].find(n=>n.getAttribute('aria-label').startsWith('上面')).dispatchEvent(new MouseEvent('click',{bubbles:true}))");
  await page.until("document.getElementById('status').textContent.includes('上面')");
  ok("gizmoKeepsFocus");
  // Check and make views.
  await S("document.querySelector('[data-panel=check]').click()");
  assert.equal(await S("document.querySelectorAll('#panel .status-list li').length"),5);
  await S("document.querySelector('[data-panel=make]').click()");
  assert.equal(await visible("#toolbar"),false);
  await shot("desktop-make");
  await S("document.querySelector('[data-panel=design]').click()");
  ok("checkAndMakeViews");
  // Variants: save and compare, Esc returns to editing.
  await press("#variants-trigger");
  await press("#save-variant");
  await page.until("document.getElementById('status').textContent.includes('案 1')");
  await press("#variants-trigger");
  await S("[...document.querySelectorAll('#variant-menu button')].find(b=>b.textContent==='比較').click()");
  await page.until("!document.getElementById('compare-bar').hidden");
  await shot("desktop-compare");
  await page.key("Escape");
  await page.until("document.getElementById('compare-bar').hidden");
  ok("variantCompare");
  // Removing a variant while comparing refreshes the choices.
  await press("#variants-trigger");await press("#save-variant");
  await press("#variants-trigger");
  await S("[...document.querySelectorAll('#variant-menu button')].filter(b=>b.textContent==='比較')[1].click()");
  await page.until("!document.getElementById('compare-bar').hidden&&document.querySelectorAll('#variant option').length===2");
  await press("#variants-trigger");
  await S("document.querySelector('#variant-menu [aria-label=\"案 1 を外す\"]').click()");
  await page.until("document.querySelectorAll('#variant option').length===1");
  assert.equal(await S("document.getElementById('comparison-caption').textContent"),"保存案 1");
  await page.key("Escape");await page.key("Escape");
  await page.until("document.getElementById('compare-bar').hidden");
  ok("removeVariantWhileComparing");
  // Export equals the stored draft.
  await page.call("Browser.setDownloadBehavior",{behavior:"allow",downloadPath:downloads});
  const title=(await saved()).title;
  await press("#menu-trigger");await press("#export");
  const exported=join(downloads,title+".json");
  for(let i=0;i<80&&!existsSync(exported);i++)await delay(50);
  assert.deepEqual(JSON.parse(await readFile(exported,"utf8")),await saved());
  ok("exportMatchesDraft");
  // Accessible names on every visible control.
  const unnamed=await S(`[...document.querySelectorAll('button,input,select,[role=button]')].filter(n=>n.getClientRects().length&&!n.closest('[hidden]'))
    .filter(n=>!(n.getAttribute('aria-label')||n.textContent.trim()||n.labels?.[0]?.textContent.trim()||n.title)).map(n=>n.outerHTML.slice(0,80))`);
  assert.deepEqual(unnamed,[]);
  ok("allControlsNamed");

  /* ---------- storage failure, conflict, reload-draft ---------- */
  await S(`globalThis.originalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='${key}')throw new DOMException('test quota','QuotaExceededError');return originalSet.call(this,k,v)};true`);
  await page.eval("document.getElementById('canvas').focus()");
  await page.key("o");
  await page.until("document.getElementById('save-state').textContent==='未保存'");
  assert.equal(await visible("#export-unsaved"),true);
  await S("Storage.prototype.setItem=originalSet;true");
  await page.key("z",{modifiers:2});
  await page.until("document.getElementById('export-unsaved').hidden");
  ok("quotaFailureOffersExport");
  await S(`(()=>{const s=JSON.parse(localStorage.getItem('${key}')),d=JSON.parse(s.draft);d.title='別画面で保存';s.draft=JSON.stringify(d);localStorage.setItem('${key}',JSON.stringify(s));return true})()`);
  await page.key("o");
  await page.until("document.getElementById('save-state').textContent==='未保存'&&document.getElementById('status').textContent.includes('別の画面')");
  assert.equal((await saved()).title,"別画面で保存");
  ok("staleEditorCannotOverwrite");
  await open({clear:false});
  assert.equal(await S("document.getElementById('title').textContent"),"別画面で保存");
  await S(`(()=>{const s=JSON.parse(localStorage.getItem('${key}')),d=JSON.parse(s.draft);d.title='もう一方の画面';s.draft=JSON.stringify(d);localStorage.setItem('${key}',JSON.stringify(s));dispatchEvent(new StorageEvent('storage',{key:'${key}'}));return true})()`);
  await page.until("!document.getElementById('reload-draft').hidden");
  await press("#reload-draft");
  await page.until("document.documentElement.dataset.ready==='true'&&document.getElementById('title').textContent==='もう一方の画面'");
  ok("reloadNewerDraft");

  /* ---------- PWA: install, offline, update, cache ---------- */
  await page.until("Boolean(navigator.serviceWorker.controller)",15000);
  const manifest=await page.call("Page.getAppManifest");
  assert.equal(JSON.parse(manifest.data).display,"standalone");
  assert.deepEqual((await page.call("Page.getInstallabilityErrors")).installabilityErrors,[]);
  ok("installable");
  await page.call("Network.enable");
  await page.call("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  const offlineWork=await saved();
  await page.call("Page.reload");await delay(150);
  await page.until("document.documentElement.dataset.ready==='true'",15000);
  assert.deepEqual(await saved(),offlineWork);
  await press("#menu-trigger");
  await S("document.querySelector('[data-example=structure]').click()");
  await page.until("document.getElementById('title').textContent==='交差と通過'");
  assert.equal((await saved()).title,"交差と通過");
  await page.call("Network.emulateNetworkConditions",{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  ok("offlineReloadAndEdit");
  const draftBeforeUpdate=await saved();
  const updated=originalWorker.replace(/"id":"([a-f0-9]+)"/u,(_,id)=>'"id":"'+id+'-updated"');
  assert.notEqual(updated,originalWorker);
  await writeFile(workerFile,updated);
  await S("navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>true)");
  await page.until("!document.getElementById('app-update').hidden",15000);
  assert.equal(await S("document.getElementById('menu-trigger').classList.contains('menu-badge')"),true);
  await press("#menu-trigger");
  await press("#app-update");
  await page.until("document.documentElement.dataset.ready==='true'&&document.getElementById('app-update').hidden",20000);
  assert.deepEqual(await saved(),draftBeforeUpdate);
  const shells=(await S("caches.keys()")).filter(name=>name.startsWith("mizuhiki-shell:"));
  assert.equal(shells.length,1);
  assert.ok(shells[0].endsWith("-updated"));
  ok("safeUpdateKeepsDraft");
  const styleFile=new URL("../dist/product/style.css",import.meta.url), approved=await readFile(styleFile,"utf8");
  try{
    await S("caches.keys().then(k=>caches.open(k.find(x=>x.startsWith('mizuhiki-shell:')))).then(c=>c.delete(new URL('../style.css',location.href).href))");
    await writeFile(styleFile,approved+"\n/* different build */\n");
    assert.equal(await S("fetch('../style.css').then(r=>r.status)"),503);
  }finally{await writeFile(styleFile,approved);}
  assert.equal(await S("fetch('../style.css').then(r=>r.status)"),200);
  ok("rejectsMixedReleaseAssets");

  /* ---------- desktop: right click opens the item's menu ---------- */
  await page.emulate("desktop");
  await open();
  await rightClick(...await cordPoint());
  await page.until("document.getElementById('item-menu').matches(':popover-open')");
  assert.equal(await S(`!!document.querySelector('#item-menu [data-key="duplicate"]')`),true);
  assert.equal(await S("document.activeElement.closest('#item-menu')!==null"),true,"右クリックでは先頭の操作にフォーカス");
  await page.key("Escape");
  await page.until("!document.getElementById('item-menu').matches(':popover-open')");
  ok("rightClickItemMenu");

  /* ---------- phone: sheet, touch targets, flow ---------- */
  await page.emulate("phone");
  await open();
  await cordPoint();
  await press("#tool-props");
  await page.until("document.getElementById('inspector').dataset.detent==='half'");
  await shot("phone-sheet-half");
  await page.eval("document.getElementById('sheet-handle').focus()");
  await page.key("ArrowUp");
  assert.equal(await S("document.getElementById('inspector').dataset.detent"),"full");
  await page.key("ArrowDown");await page.key("ArrowDown");
  assert.equal(await S("document.getElementById('inspector').dataset.detent"),"closed");
  // Enter (and a screen reader's double-tap, which sends only a click) cycles the detent.
  await page.key("Enter",{text:"\r"});
  await page.until("document.getElementById('inspector').dataset.detent==='half'");
  await S("document.getElementById('sheet-handle').click()");
  await page.until("document.getElementById('inspector').dataset.detent==='full'");
  // A pointer press cycles once, not twice (pointerup and the click that follows).
  await sheetStill(); // so that the tap lands on the grip
  await page.tap("#sheet-handle");
  await page.until("document.getElementById('inspector').dataset.detent==='half'");await delay(200);
  assert.equal(await S("document.getElementById('inspector').dataset.detent"),"half");
  await page.key("ArrowDown");
  ok("sheetDetentsByKeyboard");
  const small=await S(`[...document.querySelectorAll('#toolbar button,#selection-chip button,.topbar button,.navigator button')]
    .filter(n=>n.getClientRects().length&&!n.closest('[hidden]')).map(n=>{const r=n.getBoundingClientRect();return [n.id||n.textContent,Math.round(r.width),Math.round(r.height)]}).filter(([,w,h])=>w<44||h<44)`);
  assert.deepEqual(small,[]);
  ok("touchTargetsAtLeast44");
  await sheetStill();
  await page.tap(...await emptyPoint());
  await press("#tool-add");
  await page.until("!!document.querySelector('#panel button[aria-label^=\"輪を\"]')");
  await S("document.querySelector('#panel button[aria-label^=\"輪を\"]').click()");
  await page.until("document.getElementById('inspector').dataset.detent==='closed'&&document.getElementById('status').textContent.includes('輪を置きました')");
  ok("phoneAddClosesSheet");
  await shot("phone-loop");
  // A blank work starts from the most common knot in one tap, as a bundle of three.
  await press("#menu-trigger");await press("#new-work");
  await page.until("!document.getElementById('empty-stage').hidden");
  await press("#start-knot");
  await page.until("document.getElementById('status').textContent.includes('あわじ結びを3本で置きました')",15000);
  assert.match(await S("document.getElementById('selection-label').textContent"),/^3本/);
  await shot("phone-knot");
  ok("blankStartsWithKnot");
  // 曲がり: a pull spreads with how far it goes, and the last pull can be re-shaped without a new undo step.
  const knotBefore=(await saved()).design.scene.parts[0].paths;
  await page.until("[...document.querySelectorAll('#free-end-grips circle')].some(n=>!n.hasAttribute('hidden'))");
  const knotEnd=await S(`(()=>{const g=[...document.querySelectorAll('#free-end-grips circle')].filter(n=>!n.hasAttribute('hidden')).at(-1);const r=g.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  await page.drag(knotEnd,[knotEnd[0]-20,knotEnd[1]-110],{steps:16});
  await page.until("document.getElementById('status').textContent.includes('形を調整')");
  assert.equal(await visible("#bend-chip"),true);
  const standardPull=(await saved()).design.scene.parts[0].paths;
  await press('#bend-shape [data-shape="smooth"]');
  await page.until("document.getElementById('status').textContent.includes('曲がりを「なめらか」')");
  assert.notDeepEqual((await saved()).design.scene.parts[0].paths,standardPull);
  assert.equal(await S(`document.querySelector('#bend-shape [data-shape="smooth"]').getAttribute('aria-pressed')`),"true");
  await shot("phone-bend-smooth");
  await press("#undo");
  await page.until("document.getElementById('status').textContent.includes('取り消しました')");
  assert.deepEqual((await saved()).design.scene.parts[0].paths,knotBefore);
  ok("bendShapeReshapesLastPull");
  // 長押し: the item's own menu holds colour, count and actions, and a tap elsewhere closes it.
  const knotAt=await cordPoint();
  await page.tap(...await emptyPoint());
  await longPress(...knotAt);
  await page.until("document.getElementById('item-menu').matches(':popover-open')");
  assert.match(await S("document.querySelector('#item-menu h2').textContent"),/^3本/);
  assert.equal(await S(`!!document.querySelector('#item-menu [aria-label="本数を1増やす"]')`),true);
  await shot("phone-item-menu");
  await press('#item-menu .tones button[aria-label="縹を適用"]');
  await page.until("document.getElementById('status').textContent.includes('色を適用')");
  assert.deepEqual([...new Set((await saved()).design.scene.cords.map(c=>c.color))],[swatches.find(s=>s.name==="縹").hex]);
  assert.equal(await menuOpen(),true,"色を変えてもメニューは開いたまま");
  // A point on the canvas away from the menu.
  const outside=await S(`(()=>{const m=document.getElementById('item-menu').getBoundingClientRect(),c=document.getElementById('canvas').getBoundingClientRect();
    const points=[];for(let y=c.top+16;y<c.bottom;y+=24)for(let x=c.left+16;x<c.right;x+=24)points.push([x,y]);
    return points.find(([x,y])=>(x<m.left-8||x>m.right+8||y<m.top-8||y>m.bottom+8)&&document.elementFromPoint(x,y)?.id==='canvas')})()`);
  await page.tap(...outside);
  await page.until("!document.getElementById('item-menu').matches(':popover-open')");
  assert.match(await S("document.getElementById('selection-label').textContent"),/^3本/,"外を押すと閉じるだけ");
  assert.equal((await saved()).design.scene.instances.length,1,"メニューの外を押しても部品は増えない");
  await press("#tool-clear");
  ok("longPressItemMenu");
  // くっつける: a loop is drawn to the knot and tied there; then the two move as one.
  await press("#tool-loop");
  await page.until("document.getElementById('status').textContent.includes('3本の輪を置きました')");
  await page.key("ContextMenu");
  await page.until("document.getElementById('item-menu').matches(':popover-open')");
  await press('#item-menu [data-key="attach"]');
  await page.until("!document.getElementById('attach-chip').hidden");
  await shot("phone-attach-pick");
  let tied=false;
  const area=await page.box("#canvas");
  for(let fy=.15;fy<=.85&&!tied;fy+=.04)for(let fx=.1;fx<=.9&&!tied;fx+=.04){
    const x=area.left+area.width*fx,y=area.top+area.height*fy;
    if(!await S(`(()=>{const e=document.elementFromPoint(${x},${y});return e&&e.id==='canvas'})()`))continue;
    await page.tap(x,y);
    await page.until("!document.documentElement.dataset.busy",15000);
    if(await S("document.getElementById('status').textContent.includes('くっつけました')"))tied=true;
    else assert.equal(await visible("#attach-chip"),true,"相手を押すまで続く: "+await status());
  }
  assert.equal(tied,true,"輪を結びにくっつけられる");
  const tiedWork=await saved();
  assert.equal(tiedWork.design.scene.attachments.length,1);
  // くっつけ方 can be changed right after, without another undo step.
  assert.equal(await visible('#attach-style [data-style="along"]'),true);
  await press('#attach-style [data-style="along"]');
  await page.until("document.getElementById('status').textContent.includes('くっつけ方を「沿わせる」')");
  assert.equal((await saved()).design.scene.attachments.length,1);
  assert.notDeepEqual((await saved()).design.scene.instances,tiedWork.design.scene.instances,"沿わせると置き方が変わる");
  const spots=()=>saved().then(w=>w.design.scene.instances.map(i=>i.translation));
  const beforeMove=await spots();
  await S("document.getElementById('canvas').focus()");
  await page.key("ArrowRight",{modifiers:8});
  await page.until("document.getElementById('status').textContent.includes('移動しました')");
  const afterMove=await spots();
  for(const [i,p] of afterMove.entries())assert.ok(Math.abs(p[0]-beforeMove[i][0]-10)<1e-6,"くっついた部品も一緒に動く");
  await page.key("ContextMenu");
  await press('#item-menu [data-key="detach"]');
  await page.until("document.getElementById('status').textContent.includes('外しました')");
  assert.equal((await saved()).design.scene.attachments.length,0);
  ok("attachMovesTogether");
  // 角の丸み: a drawn corner starts rounded and its menu slider takes it back to sharp, in one undo step.
  await press("#tool-clear");
  await press("#tool-path");
  const pad=await page.box("#canvas");
  for(const [fx,fy] of [[.2,.35],[.5,.2],[.8,.35]])await page.tap(pad.left+pad.width*fx,pad.top+pad.height*fy);
  await press("#finish-path");
  await page.until("document.getElementById('status').textContent.includes('角の丸みは長押しで変えられます')");
  const drawnPart=(await saved()).design.scene.parts.at(-1);
  assert.equal(drawnPart.provenance.corners.amount,.5);
  await page.key("ContextMenu");
  await page.until("document.getElementById('item-menu').matches(':popover-open')");
  assert.equal(await S("document.getElementById('corner-amount').value"),"50");
  await shot("phone-corner");
  await S("(()=>{const r=document.getElementById('corner-amount');r.value='0';r.dispatchEvent(new Event('input',{bubbles:true}))})()");
  await page.until("document.getElementById('status').textContent.includes('角の丸みを0%')");
  await S("(()=>{const r=document.getElementById('corner-amount');r.value='100';r.dispatchEvent(new Event('input',{bubbles:true}))})()");
  await page.until("document.getElementById('status').textContent.includes('角の丸みを100%')");
  assert.equal((await saved()).design.scene.parts.at(-1).provenance.corners.amount,1);
  await page.key("Escape");
  await press("#undo");
  await page.until("document.getElementById('status').textContent.includes('取り消しました')");
  assert.equal((await saved()).design.scene.parts.at(-1).provenance.corners.amount,.5,"スライダーの一連の変更は1回で戻る");
  ok("cornerRoundingSlider");
  // 点を編集: the drawn path's points and Bézier handles, edited on the canvas.
  await page.key("ContextMenu");
  await page.until("document.getElementById('item-menu').matches(':popover-open')");
  await press('#item-menu [data-key="nodes"]');
  await page.until("!document.getElementById('node-chip').hidden");
  assert.equal(await visible("#toolbar"),false,"点の編集中は道具バーを隠す");
  const anchors=async()=>{
    const frame=await page.box("#canvas");
    return S(`[...document.querySelectorAll('#node-guide .node-anchor')].map(n=>n.tagName==='rect'?[+n.getAttribute('x')+6.5,+n.getAttribute('y')+6.5]:[+n.getAttribute('cx'),+n.getAttribute('cy')])`)
      .then(list=>list.map(([x,y])=>[frame.left+x,frame.top+y]));
  };
  const nodePoints=await anchors();
  assert.equal(nodePoints.length,4,"始点・丸みの両端・終点");
  await page.tap(...nodePoints[1]);
  await page.until("document.getElementById('node-label').textContent==='点 2/4'");
  assert.equal(await S(`document.querySelector('#node-kind [data-kind="smooth"]').getAttribute('aria-pressed')`),"true");
  const arm=await S(`(()=>{const h=document.querySelector('#node-guide .node-handle');return h&&[+h.getAttribute('cx'),+h.getAttribute('cy')]})()`);
  assert.ok(arm,"選んだ点の取っ手が出る");
  const frame=await page.box("#canvas");
  const nodesBefore=JSON.stringify((await saved()).design.scene.parts.at(-1).paths);
  await page.drag([frame.left+arm[0],frame.top+arm[1]],[frame.left+arm[0]+30,frame.top+arm[1]+40],{steps:12});
  await page.until("document.getElementById('status').textContent.includes('取っ手を動かしました')");
  const edited=(await saved()).design.scene.parts.at(-1);
  assert.notEqual(JSON.stringify(edited.paths),nodesBefore);
  assert.equal(edited.provenance.curve.nodes.length,4);
  assert.equal(edited.paths.length,3,"3本とも形が変わる");
  await shot("phone-nodes");
  // A tap on the line between points adds one there.
  const [p2,p3]=(await anchors()).slice(2);
  await page.tap((p2[0]+(p3[0]-p2[0])*.5),(p2[1]+(p3[1]-p2[1])*.5));
  await page.until("document.getElementById('status').textContent.includes('点を追加しました')");
  assert.equal((await saved()).design.scene.parts.at(-1).provenance.curve.nodes.length,5);
  await press("#node-remove");
  await page.until("document.getElementById('status').textContent.includes('点を削除しました')");
  assert.equal((await saved()).design.scene.parts.at(-1).provenance.curve.nodes.length,4);
  // Keyboard: [ ] choose a point, arrows move it, Delete removes it, Escape ends.
  await S("document.getElementById('canvas').focus()");
  await page.key("]");
  await page.until("document.getElementById('node-label').textContent.startsWith('点 ')&&document.getElementById('node-label').textContent.endsWith('/4')");
  await page.key("ArrowUp");
  await page.until("document.getElementById('status').textContent.includes('点を動かしました')");
  await press('#node-kind [data-kind="corner"]');
  await page.until("document.getElementById('status').textContent.includes('点を角にしました')");
  await page.key("Escape");
  await page.until("document.getElementById('node-chip').hidden");
  assert.equal(await visible("#toolbar"),true);
  ok("nodeEditBezier");

  /* ---------- reflow, landscape, preferences ---------- */
  for(const name of ["small","landscape"]){
    await page.emulate(name);
    await open({clear:false});
    const overflow=await S("document.documentElement.scrollWidth>innerWidth||document.documentElement.scrollHeight>innerHeight");
    assert.equal(overflow,false);
    await shot(name);
  }
  ok("reflow320AndLandscape");
  await page.emulate("desktop",{forcedColors:true,reducedMotion:true});
  await open({clear:false});
  assert.equal(await S("matchMedia('(forced-colors: active)').matches&&matchMedia('(prefers-reduced-motion: reduce)').matches"),true);
  await shot("desktop-forced-colors");
  ok("forcedColorsAndReducedMotionRender");
  await page.emulate("desktop");
  await open({clear:false});
  await S("document.documentElement.style.fontSize='200%';true");
  await delay(200);
  const clipped=await S(`[...document.querySelectorAll('.topbar button,.tool')].filter(n=>n.getClientRects().length&&!n.closest('[hidden]')&&n.scrollWidth>n.clientWidth+1).map(n=>n.id)`);
  await shot("desktop-text-200");
  result.checks.textZoom200Clipped=clipped;
  console.log(clipped.length?"△ 文字200%で切れる要素: "+clipped.join(","):"✔ textZoom200");

  assert.deepEqual(page.errors,[]);
  ok("noRuntimeErrors");
}finally{
  await writeFile(workerFile,originalWorker);
  result.errors=page.errors;
  await writeFile(new URL("result.json",out),JSON.stringify(result,null,2));
  await page.close();
  server.close();
  await rm(downloads,{recursive:true,force:true}).catch(()=>{});
}
console.log(JSON.stringify(result.checks,null,2));
