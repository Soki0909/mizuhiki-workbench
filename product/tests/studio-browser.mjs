// Browser regression of the colour screen: choosing, painting, keeping, editing and coming back.
//   node product/tests/studio-browser.mjs
import assert from "node:assert/strict";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {build} from "../build.mjs";
import {serve} from "../serve.mjs";
import {launch} from "./lib/cdp.mjs";
import {howTo} from "../src/how-to.mjs";
import {offered} from "../src/studio/doc.mjs";

await build();
const server=await serve(0), app="http://127.0.0.1:"+server.address().port+"/product/";
const out=process.env.MIZUHIKI_EVIDENCE_DIR??fileURLToPath(new URL("../evidence/",import.meta.url));
await mkdir(out,{recursive:true});
const page=await launch(), S=e=>page.eval(e);
const workerFile=new URL("../dist/product/sw.js",import.meta.url), worker=await readFile(workerFile,"utf8");
let count=0;
const ok=name=>{count++;console.log("✔",name);};
const ready=()=>page.until("document.documentElement?.dataset.ready==='true'",15000);
async function open(device="desktop",{clear=true,...extra}={}){
  await page.emulate(device,extra);
  await page.goto(app);await ready();
  if(clear){await S("onpagehide=null;localStorage.clear();true");await page.call("Page.reload");await page.wait(200);await ready();}
  await page.wait(300);
}
const state=()=>S("JSON.parse(localStorage.getItem('mizuhiki-studio-v1'))");
const dye=async(b=0)=>{const {doc}=await state();return doc.colors??doc.dye[b].slice(0,doc.count);};
const tone=hex=>`.tone[data-color="${hex}"]`;
const click=selector=>S(`document.querySelector(${JSON.stringify(selector)}).click()`);
const choose=async knot=>{await click("#all-knots");await click(`[data-choose="${knot}"]`);};
const at=async selector=>{const b=await page.box(selector);return [b.x,b.y];};

try{
  /* ---------- 選ぶ・塗る・戻す ---------- */
  await open();
  assert.equal((await state()).doc.knot,"awaji");
  await page.tap('.cord[data-cord="2"]');await page.tap(tone("#d7123f"));
  assert.equal((await dye())[2],"#d7123f");
  assert.equal(await S("document.getElementById('readout').textContent"),"3本目　紅");
  await page.key("z",{modifiers:2});assert.notEqual((await dye())[2],"#d7123f");
  await page.key("y",{modifiers:2});assert.equal((await dye())[2],"#d7123f");
  ok("paintUndoRedo");
  const before=await dye();
  await page.call("Input.dispatchMouseEvent",{type:"mouseMoved",...Object.fromEntries((await at(tone("#f8b500"))).map((v,i)=>["xy"[i],v]))});
  await page.wait(80);
  assert.equal(await S("document.querySelector('.cord[data-cord=\"2\"]').style.getPropertyValue('--c')"),"#f8b500");
  await page.call("Input.dispatchMouseEvent",{type:"mouseMoved",x:700,y:60});await page.wait(80);
  assert.deepEqual(await dye(),before);
  assert.equal(await S("document.querySelector('.cord[data-cord=\"2\"]').style.getPropertyValue('--c')"),"#d7123f");
  ok("hoverTriesWithoutKeeping");
  await page.drag(await at('.cord[data-cord="2"]'),await at('.cord[data-cord="0"]'));
  assert.equal((await dye())[0],"#d7123f");
  assert.equal(await S("document.querySelector('.cord[aria-pressed=true]').dataset.cord"),"0");
  await page.tap("#move-right");assert.equal((await dye())[1],"#d7123f");
  ok("reorderByDragAndButton");
  await page.tap("#select-all");await page.tap(tone("#223a70"));
  assert.deepEqual([...new Set(await dye())],["#223a70"]);
  await page.tap('.cord[data-cord="4"]');await page.tap(tone("#fbfaf6"));await page.tap("#grade");
  assert.equal(new Set(await dye()).size,5);
  ok("allAndGrade");

  /* ---------- 作品を直接押す・回す ---------- */
  const stage=await page.box("#stage"), pressed=()=>S("document.querySelector('.cord[aria-pressed=true]').dataset.cord");
  let hit=null;
  for(let y=-140;y<=140&&!hit;y+=9){await page.tap(stage.x,stage.y+y);if(await pressed()!=="4")hit=y;}
  assert.notEqual(hit,null);
  ok("pickOnTheWork");
  await S("document.getElementById('stage').focus()");
  await page.key("ArrowRight");await page.key("]");
  await page.tap("#view-turn");assert.equal(await S("document.getElementById('view-turn').getAttribute('aria-pressed')"),"true");
  await page.tap("#view-flip");assert.equal(await S("document.getElementById('view-turn').getAttribute('aria-pressed')"),"false");
  await page.tap("#view-zoom");await page.wait(400);assert.equal(await S("document.getElementById('knots').classList.contains('clipped')"),true);
  ok("viewControls");

  /* ---------- アイコンの名前 ---------- */
  const tip=()=>S("(()=>{const t=document.querySelector('.tip');return t.matches(':popover-open')?t.textContent:null})()");
  const [gx,gy]=await at("#grade");
  await page.call("Input.dispatchMouseEvent",{type:"mouseMoved",x:gx,y:gy});await page.wait(600);
  assert.equal(await tip(),"ぼかす");
  await page.key("Escape");await page.wait(50);assert.equal(await tip(),null);
  await page.call("Input.dispatchMouseEvent",{type:"mouseMoved",x:700,y:60});
  await S("document.getElementById('view-turn').focus()");await page.key("Tab");await page.wait(600);
  assert.equal(await tip(),"裏返す");
  await page.tap("#view-flip");assert.equal(await tip(),null);await page.tap("#view-flip");
  ok("iconNames");

  /* ---------- キーボードだけ ---------- */
  const steps=(await state(),await S("document.getElementById('undo').disabled"));
  assert.equal(steps,false);
  const start=await dye();
  await S("document.querySelector('.tone[tabindex=\"0\"]').focus()");
  await page.key("ArrowRight");await page.key("ArrowDown");await page.key("ArrowLeft");
  assert.notDeepEqual(await dye(),start);
  await page.key("z",{modifiers:2});assert.deepEqual(await dye(),start);
  ok("arrowKeysMakeOneStep");

  /* ---------- 結び一覧 ---------- */
  const dyed=await dye();
  await page.tap("#all-knots");await page.wait(900);
  assert.equal(await S("document.activeElement.dataset.choose"),"awaji");
  // The last picture is the sign that the whole list has been drawn.
  await page.until("(()=>{const c=[...document.querySelectorAll('[data-choose] canvas')].at(-1),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return d.some(v=>v>200)})()",20000);
  const drawn=await S(`[...document.querySelectorAll('[data-choose]')].map(b=>{const c=b.querySelector('canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)n+=d[i]>200;return [b.dataset.choose,n]})`);
  assert.equal(drawn.length,offered(null).length);
  assert.deepEqual(drawn.filter(([,n])=>n<1500),[],"どの結びも絵が出る");
  await page.shot(join(out,"studio-knots.png"));
  await page.key("Escape");await page.wait(100);
  assert.equal(await S("document.activeElement.id"),"all-knots");
  await page.tap("#all-knots");await S("document.querySelector('[data-choose=kesa6]').focus()");await page.key("Enter",{text:"\r"});await page.wait(900);
  assert.equal((await state()).doc.knot,"kesa6");assert.deepEqual(await dye(),dyed);
  assert.equal(await S("document.querySelector('#knot-names [aria-pressed=true]').textContent"),"袈裟結び");
  await click("#show-about");
  assert.match(await S("document.getElementById('about-scope').textContent"),/裏で留めます/);
  // 結び方のページ：いまの結びに合わせて変わり、別のタブで開く。一部しか見られないときは、そう伝える。
  assert.deepEqual(await S("['how-to','about-how-link'].map(id=>{const a=document.getElementById(id);return [a.href,a.target,a.rel]})"),Array(2).fill([howTo("kesa6").url,"_blank","noopener noreferrer"]));
  assert.equal(await S("document.getElementById('about-how-near').hidden"),false);
  assert.ok(await S("(()=>{const r=document.getElementById('how-to').getBoundingClientRect();return r.width>=44&&r.height>=44})()"));
  await page.key("Escape");await page.key("z",{modifiers:2});await page.wait(200);
  assert.equal((await state()).doc.knot,"awaji");
  assert.equal(await S("document.getElementById('how-to').href"),howTo("awaji").url);
  ok("knotList");

  /* ---------- 結び・本数・控え ---------- */
  const five=await dye();
  await page.tap("#count-down");await page.tap("#count-down");assert.equal((await dye()).length,3);
  await page.tap("#count-up");await page.tap("#count-up");assert.deepEqual(await dye(),five);
  await page.tap("#keep");await page.tap("#keep");
  assert.equal((await state()).notes.length,1);
  await choose("hugging");await page.wait(1200);
  assert.equal(await S("document.querySelectorAll('.cord').length"),10);
  await page.tap("#keep");await page.tap("#open-notes");await page.wait(700);
  assert.equal(await S("document.querySelectorAll('.note-card').length"),3);
  await page.shot(join(out,"studio-notes.png"));
  await page.tap(".note-card:nth-child(3) .note-remove");await page.wait(200);
  assert.equal((await state()).notes.length,1);
  await page.tap("#toast-action");await page.wait(200);
  assert.equal((await state()).notes.length,2);
  await page.tap(".note-card:nth-child(3) .note-open");await page.wait(900);
  assert.equal((await state()).doc.knot,"awaji");assert.deepEqual(await dye(),five);
  await page.key("z",{modifiers:2});await page.wait(300);
  assert.equal((await state()).doc.knot,"hugging");
  ok("notesKeepCompareRestore");

  /* ---------- 画像・材料 ---------- */
  await S("HTMLAnchorElement.prototype.click=function(){const i=new Image();i.onload=()=>{window.saved=[this.download,i.width,i.height]};i.src=this.href};true");
  await click("#save-image");await page.until("window.saved",8000);
  assert.deepEqual(await S("window.saved"),["抱きあわじ結び.png",1600,1600]);
  await click("#show-materials");
  assert.equal(await S("[...document.querySelectorAll('#material-list b')].reduce((n,b)=>n+parseInt(b.textContent),0)"),10);
  await page.key("Escape");
  ok("pictureAndMaterials");

  /* ---------- 編集（ベータ）との行き来 ---------- */
  const both=[...await dye(0),...await dye(1)];
  await page.tap("#open-editor");await page.tap("#enter-editor");
  await page.until("location.pathname.endsWith('/edit/')&&document.documentElement.dataset.ready==='true'",15000);
  const id=await S("new URLSearchParams(location.search).get('work')");
  assert.equal(await S("document.getElementById('title').textContent"),"抱きあわじ結び");
  assert.deepEqual(await S(`JSON.parse(JSON.parse(localStorage.getItem('mizuhiki-work:${id}')).draft).design.scene.cords.map(c=>c.color)`),both);
  assert.equal(await S("localStorage.getItem('mizuhiki-product-v1')"),null);
  await page.tap("#back-to-colour");
  await page.until("!location.pathname.includes('edit')&&document.documentElement.dataset.ready==='true'",15000);
  assert.equal((await state()).doc.work,id);
  await page.tap(tone("#d7123f"));
  assert.equal(await S(`JSON.parse(JSON.parse(localStorage.getItem('mizuhiki-work:${id}')).draft).design.scene.cords[0].color`),"#d7123f");
  await choose("ume");await page.wait(300);
  assert.equal((await state()).doc.knot,"ume");
  ok("editorRoundTrip");

  /* ---------- 立体の型 ---------- */
  await choose("yotsu-kaku");await page.wait(2600);
  assert.equal(await S("document.getElementById('view-tight').disabled"),true);
  await page.shot(join(out,"studio-solid.png"));
  const solidDye=[...await dye(0),...await dye(1)];
  await page.tap("#open-editor");await page.tap("#enter-editor");
  await page.until("location.pathname.endsWith('/edit/')&&document.documentElement.dataset.ready==='true'",15000);
  const solid=await S("JSON.parse(JSON.parse(localStorage.getItem('mizuhiki-work:'+new URLSearchParams(location.search).get('work'))).draft).design.scene");
  assert.deepEqual(solid.cords.map(c=>c.color),solidDye);
  const depths=solid.parts[0].paths.flatMap(p=>p.segments.map(s=>s.to[2]));
  assert.ok(Math.max(...depths)-Math.min(...depths)>5*solid.cords[0].radius,"奥行きのある形のまま渡る");
  await page.wait(600);await page.shot(join(out,"studio-solid-edit.png"));
  await page.tap("#back-to-colour");
  await page.until("!location.pathname.includes('edit')&&document.documentElement.dataset.ready==='true'",15000);
  await choose("tama");await page.wait(300);
  assert.equal((await state()).doc.knot,"tama");
  await choose("ume");await page.wait(300);
  ok("solidKnots");

  /* ---------- 以前の下書き ---------- */
  const old=await S(`localStorage.getItem('mizuhiki-work:${id}')`);
  await S(`const old=${JSON.stringify(old)};localStorage.clear();localStorage.setItem('mizuhiki-product-v1',old);true`);
  await page.goto(app);await ready();await page.wait(200);
  assert.equal(await S("localStorage.getItem('mizuhiki-product-v1')"),old);
  assert.equal((await state()).notes[0].doc.work,"draft");
  await page.goto(app+"?x");await ready();
  assert.equal((await state()).notes.length,1);
  ok("earlierDraftKept");

  /* ---------- スマホ：なぞって試し、離して決める ---------- */
  await open("phone");
  const [x,y]=await at(tone("#d7123f")), [x2]=await at(tone("#1e50a2"));
  const touch=(type,points)=>page.call("Input.dispatchTouchEvent",{type,touchPoints:points});
  const first=await dye();
  await touch("touchStart",[{x,y}]);
  for(let i=1;i<=8;i++){await touch("touchMove",[{x:x+(x2-x)*i/8,y}]);await page.wait(20);}
  assert.deepEqual(await dye(),first,"なぞる間は保存しない");
  await touch("touchEnd",[]);await page.wait(80);
  assert.equal((await dye())[0],"#1e50a2");
  await touch("touchStart",[{x,y}]);await touch("touchMove",[{x,y:y-260}]);await touch("touchEnd",[]);await page.wait(80);
  assert.equal((await dye())[0],"#1e50a2","外で離せば取りやめ");
  const box=await page.box("#stage");
  await page.drag([box.x-60,box.y],[box.x+60,box.y]);await page.pinch([box.x,box.y],80,200);
  assert.equal(await S("document.getElementById('knots').classList.contains('clipped')"),true);
  await page.shot(join(out,"studio-phone.png"));
  ok("touchStrokeAndPinch");
  // What a finger does on the work itself has no button beside it; the menu keeps one for those who cannot drag.
  const seen=id=>S(`document.getElementById('${id}').offsetWidth>0`);
  for(const id of ["view-turn","view-flip","view-zoom","move-left","move-right"])assert.equal(await seen(id),false,id);
  const order=await dye();
  await page.tap("#open-menu");await page.wait(400);assert.ok(await seen("menu"));
  assert.ok(await S("[...document.querySelectorAll('.reach button')].every(b=>b.offsetWidth>=44&&b.offsetHeight>=44)"));
  await page.tap("[data-for=move-right]");
  assert.deepEqual((await dye()).slice(0,2),[order[1],order[0]]);
  await page.tap("[data-for=view-turn]");
  assert.equal(await S("document.querySelector('[data-for=view-turn]').getAttribute('aria-pressed')"),"true");
  await page.tap("[data-for=view-turn]");await page.tap("#menu [data-close]");await page.wait(400);
  // Safari sizes a group from its cells' widths, not their flex-basis: both must be fixed.
  assert.ok(await S("[...document.querySelectorAll('.season')].every(s=>getComputedStyle(s).flexShrink==='0'&&s.scrollWidth<=s.clientWidth)&&getComputedStyle(document.querySelector('.pairing')).flexBasis==='auto'"));
  ok("touchNeedsNoButtons");
  // The Z end of the axes sits in the middle only when the work faces the viewer.
  const facing=()=>S("(()=>{const m=[...document.querySelectorAll('#gizmo .axis')].find(g=>g.textContent==='Z').transform.baseVal[0].matrix;return Math.hypot(m.e,m.f)<.5})()");
  await page.drag([box.x-40,box.y],[box.x+40,box.y+20]);await page.wait(700);assert.equal(await facing(),false);
  await page.tap("#view-front");await page.wait(900);assert.equal(await facing(),true);
  // Going back to the front also takes back the zoom.
  await page.until("!document.getElementById('knots').classList.contains('clipped')");
  const axis=name=>S(`(()=>{const r=[...document.querySelectorAll('#gizmo .axis')].find(g=>g.getAttribute('aria-label').startsWith('${name}')).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r.width]})()`);
  const [ax,ay,reach]=await axis("右側面");assert.ok(reach>=24);
  await page.tap(ax,ay);await page.wait(900);assert.equal(await facing(),false);
  const [fx,fy]=await axis("正面");await page.tap(fx,fy);await page.wait(900);assert.equal(await facing(),true);
  ok("frontAndAxes");
  const [kx,ky]=await at("#count-down"), cords=(await dye()).length;
  await touch("touchStart",[{x:kx,y:ky}]);await page.wait(650);
  assert.equal(await tip(),"1本減らす");
  await touch("touchEnd",[]);await page.wait(80);
  assert.equal((await dye()).length,cords,"長押しは名前を見るだけ");
  await page.tap("#count-down");assert.equal((await dye()).length,cords-1);
  // A quick tap still counts when the page is busy for longer than a long press.
  await S("setTimeout(()=>{const end=performance.now()+700;while(performance.now()<end);},20);true");await page.wait(40);
  await page.tap("#count-up");await page.wait(900);assert.equal((await dye()).length,cords,"描画が詰まっても軽いタップは効く");
  ok("longPressNames");

  /* ---------- 二束：取り合わせは片方ずつ ---------- */
  await page.tap("#all-knots");await page.wait(500);await page.tap("[data-choose=awaji]");await page.wait(600);
  assert.equal(await tip(),null,"一覧から戻っても、名前を出したままにしない");
  await choose("hugging");await page.wait(1600);
  const pairing=n=>S(`document.querySelectorAll('.pairing')[${n}].click()`), pair=async()=>{const {doc}=await state();return doc.dye.map(b=>b.slice(0,doc.count).join());};
  const [left]=await pair();
  await S("document.querySelectorAll('.cord')[document.querySelectorAll('.cord').length-1].click()");await pairing(9);
  const [still_,right]=await pair();assert.equal(still_,left);assert.notEqual(right,left);
  const wide=()=>S("[document.querySelectorAll('.cord[aria-pressed=true]').length,document.querySelectorAll('.cord.aimed').length]"), each=(await dye()).length;
  await page.tap("#select-all");assert.deepEqual(await wide(),[each,each]);
  await page.tap("#select-all");assert.deepEqual(await wide(),[2*each,2*each]);
  await pairing(1);assert.notEqual((await pair())[0],left);
  await page.tap("#select-all");assert.deepEqual(await wide(),[1,each]);
  ok("bundleByBundle");

  /* ---------- 取り合わせの一覧 ---------- */
  await choose("awaji");await page.wait(400);
  await page.tap("#all-pairings");await page.wait(500);
  const plain=await dye();
  assert.equal(await S("document.querySelectorAll('#pairing-list [data-pairing]').length"),22);
  // The sheet leaves the work in sight, and trying one keeps the sheet open.
  assert.ok(await S("document.getElementById('pairing-sheet').getBoundingClientRect().top>document.getElementById('stage').getBoundingClientRect().bottom-60"));
  assert.ok(await S("(()=>{const s=document.getElementById('pairing-sheet');return s.scrollHeight>s.clientHeight&&s.scrollWidth<=s.clientWidth})()"),"縦にだけ送れる");
  await page.tap('[data-pairing="菖蒲"]');await page.wait(100);
  assert.notDeepEqual(await dye(),plain);
  assert.equal(await S("document.querySelector('#pairing-list [aria-pressed=true]').dataset.pairing"),"菖蒲");
  assert.equal(await S("document.getElementById('pairing-sheet').open"),true);
  await page.shot(join(out,"studio-pairings.png"));
  await click("#pairing-sheet [data-close]");await click("#undo");assert.deepEqual(await dye(),plain);
  ok("pairingSheet");

  /* ---------- 締めた姿 ---------- */
  await page.tap("#view-tight");await page.wait(1200);
  assert.equal((await state()).tight,true);assert.deepEqual(await dye(),plain,"色は変わらない");
  await page.shot(join(out,"studio-tight.png"));
  await choose("chou");assert.equal(await S("document.getElementById('view-tight').disabled"),true);
  await choose("aioi-open");await page.wait(2600);assert.equal(await S("document.getElementById('view-tight').disabled"),false);
  await page.shot(join(out,"studio-tight-aioi.png"));
  await page.tap("#view-tight");assert.equal((await state()).tight,false);
  ok("tightView");

  /* ---------- 手持ちの水引 ---------- */
  await choose("awaji");await page.wait(200);
  const place=()=>S("['skein','pairings','keep'].map(id=>Math.round(document.getElementById(id).getBoundingClientRect().top)).join()"), was=await place();
  await page.tap("#show-mine");assert.equal(await place(),was,"切り替えても周りは動かない");
  await page.tap("#mine .add");await page.wait(400);
  // On a short screen the swatches fill the lower part of the sheet: a finger on them still scrolls, and the way out stays in sight.
  await page.emulate({width:384,height:645,scale:2,mobile:true,touch:true});await page.wait(300);
  const sheetTop=()=>S("document.getElementById('mine-sheet').scrollTop"), swatches=await page.box("#mine-tones"), colour=await S("document.getElementById('mine-color').value");
  await page.drag([swatches.x,swatches.y],[swatches.x,swatches.y-240]);await page.wait(400);
  assert.ok(await sheetTop()>60,"色見本の上から縦に送れる");assert.equal(await S("document.getElementById('mine-color').value"),colour);
  assert.ok(await S("(()=>{const b=document.querySelector('#mine-sheet [data-close]').getBoundingClientRect();return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.closest('[data-close]')!==null})()"),"閉じるボタンが見えている");
  await page.emulate({width:390,height:844,scale:2,mobile:true,touch:true});await page.wait(300);
  await click('#mine-kinds input[value=wound]');await click('#mine-tones [data-color="#d7123f"]');
  await click("#mine-slots button:nth-child(2)");await click('#mine-tones [data-color="#c9a24a"]');
  await S("document.getElementById('mine-name').value='曙 赤金';true");await click("#mine-save");
  assert.deepEqual((await state()).mine.map(m=>[m.cord,m.name]),[["#d7123f-wound-c9a24a","曙 赤金"]]);
  // A colour taken from a picture: the patch pressed is green.
  await S(`(async()=>{const c=document.createElement('canvas');c.width=200;c.height=100;const g=c.getContext('2d');g.fillStyle='#ffffff';g.fillRect(0,0,200,100);g.fillStyle='#207040';g.fillRect(100,0,100,100);
    const blob=await new Promise(r=>c.toBlob(r)),d=new DataTransfer();d.items.add(new File([blob],'a.png',{type:'image/png'}));const f=document.getElementById('mine-file');f.files=d.files;f.dispatchEvent(new Event('change'));return true})()`);
  await page.until("!document.getElementById('mine-photo-view').hidden");await click('#mine-kinds input[value=lame]');
  await S("document.getElementById('mine-picture').scrollIntoView({block:'center'});true");
  const shot=await page.box("#mine-picture");await page.tap(shot.x+shot.width/4,shot.y);
  assert.equal(await S("document.getElementById('mine-color').value"),"#207040");
  await click("#mine-save");assert.equal((await state()).mine[1].cord,"#207040-lame");
  // An upright photograph on a short screen: all of it and the register button are in sight, with no scrolling over the picture.
  await page.emulate({width:384,height:645,scale:2,mobile:true,touch:true});await page.wait(300);
  await S(`(async()=>{const c=document.createElement('canvas');c.width=600;c.height=800;c.getContext('2d').fillRect(0,0,600,800);
    const blob=await new Promise(r=>c.toBlob(r)),d=new DataTransfer();d.items.add(new File([blob],'b.png',{type:'image/png'}));const f=document.getElementById('mine-file');f.files=d.files;f.dispatchEvent(new Event('change'));return true})()`);
  await page.until("!document.getElementById('mine-photo-view').hidden");await page.wait(400);
  const inSight=await S("(()=>{const r=id=>document.getElementById(id).getBoundingClientRect(),head=document.querySelector('#mine-sheet header').getBoundingClientRect();return [r('mine-picture').top-head.bottom,innerHeight-r('mine-save').bottom]})()");
  assert.ok(inSight.every(v=>v>=-1),"写真の全体と「登録」が見える "+inSight);
  await page.shot(join(out,"studio-mine-photo.png"));
  // A cord 8 px wide in a photograph 3000 px wide, less than one px on the screen: two fingers bring it close, one finger takes it.
  await S(`(async()=>{const c=document.createElement('canvas');c.width=3000;c.height=2000;const g=c.getContext('2d');g.fillStyle='#e8e0d0';g.fillRect(0,0,3000,2000);g.fillStyle='#c01030';g.fillRect(1500,0,8,2000);g.fillStyle='#103070';g.fillRect(1508,0,8,2000);
    const blob=await new Promise(r=>c.toBlob(r)),d=new DataTransfer();d.items.add(new File([blob],'c.png',{type:'image/png'}));const f=document.getElementById('mine-file');f.files=d.files;f.dispatchEvent(new Event('change'));return true})()`);
  await page.until("document.getElementById('mine-picture').style.aspectRatio.startsWith('3000')");await page.wait(300);
  const taken=()=>S("document.getElementById('mine-color').value"), untouched=await taken(), photo=await page.box("#mine-picture");
  const fingersOn=(type,...points)=>page.call("Input.dispatchTouchEvent",{type,touchPoints:points.map(([x,y],id)=>({x,y,id}))});
  const mid=[photo.x+photo.width*(1504/3000-.5),photo.y];
  await fingersOn("touchStart",[mid[0]-10,mid[1]]);await fingersOn("touchStart",[mid[0]-10,mid[1]],[mid[0]+10,mid[1]]);
  for(let i=1;i<=8;i++)await fingersOn("touchMove",[mid[0]-10-i*15,mid[1]],[mid[0]+10+i*15,mid[1]]);
  await fingersOn("touchEnd");await page.wait(200);
  assert.equal(await taken(),untouched,"二本指では色を取らない");
  await click("#mine-zoom-in");await click("#mine-zoom-in");await page.wait(200);
  const colours=new Set();
  for(let x=-150;x<=150;x+=6){await fingersOn("touchStart",[photo.x+x,mid[1]]);await fingersOn("touchEnd");await page.wait(20);colours.add(await taken());}
  assert.ok(colours.has("#c01030")&&colours.has("#103070"),"隣り合う細い水引を取り分ける "+[...colours]);
  await fingersOn("touchStart",[photo.x,mid[1]+40]);await page.wait(150);
  assert.equal(await S("document.getElementById('mine-lens').hidden"),false,"狙う間は拡大鏡が出る");
  await page.shot(join(out,"studio-mine-lens.png"));await fingersOn("touchEnd");await page.wait(100);
  assert.equal(await S("document.getElementById('mine-lens').hidden"),true);
  await click("#mine-whole");await page.wait(100);assert.equal(await S("document.getElementById('mine-zoom-out').disabled"),true);
  // By keyboard alone.
  await S("document.getElementById('mine-picture').focus();true");const held=await taken();
  const strike=async key=>{await S(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(key)},bubbles:true,cancelable:true}));true`);await page.wait(30);};
  for(let i=0;i<4;i++)await strike("ArrowRight");await strike("Enter");
  assert.equal(await taken(),"#e8e0d0","キーボードで色を取る（前は "+held+"）");
  ok("photoEyedropper");
  await click("#mine-photo-close");
  await page.emulate({width:390,height:844,scale:2,mobile:true,touch:true});await page.wait(300);
  await click("#mine-sheet [data-close]");await page.wait(400);
  await page.tap('.cord[data-cord="1"]');await page.tap('#mine [data-cord="#d7123f-wound-c9a24a"]');
  assert.equal((await dye())[1],"#d7123f-wound-c9a24a");
  assert.match(await S("document.getElementById('readout').textContent"),/曙 赤金/);
  await page.shot(join(out,"studio-mine.png"));
  // Removing one from the list leaves the work as it is, and can be taken back.
  await page.tap("#mine .add");await page.wait(400);await click("#mine-list button");await click("#mine-remove");
  assert.equal((await state()).mine.length,1);assert.equal((await dye())[1],"#d7123f-wound-c9a24a");
  await click("#toast-action");assert.equal((await state()).mine.length,2);
  await click("#mine-sheet [data-close]");await page.wait(300);
  await page.call("Page.reload");await page.wait(200);await ready();
  assert.equal((await dye())[1],"#d7123f-wound-c9a24a");
  // The editor receives the plain colour.
  await click("#show-materials");assert.equal(await S("document.querySelectorAll('#material-list small').length"),1);await click("#materials [data-close]");
  await click("#menu-editor");assert.equal(await S("document.getElementById('editor-plain').hidden"),false);await click("#enter-editor");
  await page.until("location.pathname.endsWith('/edit/')&&document.documentElement.dataset.ready==='true'",15000);
  assert.ok((await state()).notes[0].doc.colors.includes("#d7123f"));
  ok("cordsAtHand");

  /* ---------- 文字とボタンが重ならない（Android実機のChromeと同じ広さ） ---------- */
  await open({width:384,height:645,scale:2,mobile:true,touch:true},{});
  const overlaps=selectors=>S(`(()=>{const b=${JSON.stringify(selectors)}.map(s=>[s,document.querySelector(s).getBoundingClientRect()]),hit=[];
    b.forEach(([s,p],i)=>b.slice(i+1).forEach(([t,q])=>{if(p.left<q.right-1&&q.left<p.right-1&&p.top<q.bottom-1&&q.top<p.bottom-1)hit.push(s+" × "+t);}));return hit})()`);
  for(const {key} of offered(null)){
    await choose(key);await page.wait(40);
    assert.deepEqual(await overlaps([".brand",".top-actions","#all-knots","#knot-names [aria-pressed=true]","#stage",".bar",".instrument"]),[],key);
  }
  await page.tap("#keep");await page.tap("#open-notes");await page.wait(500);
  assert.deepEqual(await overlaps([".note-card:nth-child(2) .note-text b",".note-card:nth-child(2) .note-remove",".note-card:nth-child(2) .note-picture"]),[]);
  assert.deepEqual(await overlaps(["#open-notes .icon :first-child","#note-count"]),[]);
  await page.shot(join(out,"studio-android.png"));
  ok("nothingOverlapsOnAndroid");

  /* ---------- 収まり・押せる大きさ・名前 ---------- */
  for(const [device,extra] of [["desktop",{}],["laptop",{}],["phone",{}],["small",{}],["landscape",{}],[{width:768,height:1024,scale:1,mobile:true,touch:true},{}]]){
    await open(device,extra);
    for(const knot of ["awaji","hugging","aioi-open","matsu-awaji","kame3"]){
      await choose(knot);await page.wait(250);
      const bad=await S(`(()=>{const out=[];const root=document.getElementById('studio');
        for(const b of root.querySelectorAll('button,input')){const r=b.getBoundingClientRect();if(!r.width)continue;
          const name=b.id||b.dataset.knot||b.dataset.color||b.textContent;
          if(r.width<24||r.height<24)out.push(name+' '+r.width.toFixed(0)+'x'+r.height.toFixed(0));
          if(!b.closest('.pairings,.knot-names')&&(r.left<-1||r.right>innerWidth+1))out.push(name+' 横にはみ出す');
          if(!root.classList.contains('tall')&&(r.bottom>innerHeight+1||r.top<0))out.push(name+' 縦にはみ出す');
          if(!(b.getAttribute('aria-label')||b.textContent.trim()||b.labels?.[0]?.textContent.trim()))out.push(name+' 名前なし');}
        if(document.documentElement.scrollWidth>innerWidth)out.push('横スクロール');
        const s=document.getElementById('stage').getBoundingClientRect();if(s.height<110)out.push('作品が小さい '+s.height);return out})()`);
      assert.deepEqual(bad,[],JSON.stringify(device)+" "+knot);
    }
  }
  ok("fitsEveryScreen");
  await open("phone");
  await S("document.documentElement.style.fontSize='200%';true");await page.wait(400);
  assert.equal(await S("document.getElementById('studio').classList.contains('tall')"),true);
  await S("document.getElementById('keep').scrollIntoView();true");await page.wait(100);
  assert.ok(await S("(()=>{const r=document.getElementById('keep').getBoundingClientRect();return r.bottom<=innerHeight+1&&r.right<=innerWidth+1})()"));
  ok("textAt200Percent");

  /* ---------- 検査しきれないファイル ---------- */
  await open();
  const kept=await state();
  // Within every stated limit, but far too heavy to check: the screen must go on answering meanwhile.
  await S(`(()=>{
    const parts=Array.from({length:8},(_,c)=>({id:"p"+c,crossings:[],paths:[{id:"route",start:[0,0,c*5],segments:Array.from({length:1000},(_,i)=>{
      const x=i*2, to=[x+2,i%2*3,c*5], from=i?(i-1)%2*3:0;
      return {id:"s"+i,kind:"cubic",to,controls:[[x+.5,from+1,c*5],[x+1.5,to[1]+1,c*5]]};})}]}));
    const work={format:"mizuhiki-workspace",version:2,title:"重い作品",names:{},groups:{},allowance:{},assets:[],stock:{},design:{format:"mizuhiki-design",version:1,
      scene:{format:"mizuhiki-scene",version:1,units:"design",parts,crossings:[],
        instances:parts.map(({id})=>({id,part:id,translation:[0,0,0],rotation:[0,0,0,1],scale:1})),
        cords:parts.map(({id},i)=>({id:"cord"+i,radius:.45,color:"#aa3344",closed:false,route:[{instance:id,path:"route"}]}))}}};
    const data=new DataTransfer();data.items.add(new File([JSON.stringify(work)],"heavy.json"));
    const input=document.getElementById("file");input.files=data.files;input.dispatchEvent(new Event("change"));return true;})()`);
  await page.wait(1500);
  await page.tap('.cord[data-cord="1"]');
  assert.equal(await S("document.querySelector('.cord[data-cord=\"1\"]').getAttribute('aria-pressed')"),"true");
  await page.until("document.getElementById('status').textContent.includes('時間内に終わりませんでした')",30000);
  assert.deepEqual(await state(),kept);
  ok("heavyFileIsGivenUp");

  /* ---------- 動きを減らす設定・強制配色 ---------- */
  await open("desktop",{reducedMotion:true});
  await page.tap("#view-turn");assert.equal(await S("document.getElementById('view-turn').getAttribute('aria-pressed')"),"false");
  await choose("koma");await page.wait(200);
  await S("window.frames_=0;const raf=requestAnimationFrame;window.requestAnimationFrame=f=>{window.frames_++;return raf(f)};true");
  await page.wait(500);
  assert.ok(await S("window.frames_")<3,"止まっている間は描かない");
  ok("reducedMotion");
  await page.call("Emulation.setEmulatedMedia",{features:[{name:"forced-colors",value:"active"}]});await page.wait(100);
  await page.shot(join(out,"studio-forced.png"));
  await page.call("Emulation.setEmulatedMedia",{features:[]});
  await open("desktop");await page.wait(7000);
  await S("window.frames_=0;const raf=requestAnimationFrame;window.requestAnimationFrame=f=>{window.frames_++;return raf(f)};true");
  await page.wait(500);
  assert.ok(await S("window.frames_")<3,"触らなければ描画が止まる");
  ok("idleStopsDrawing");

  /* ---------- 描く前の黒い背景を見せない ---------- */
  // After every painted frame, count it when the opaque background canvas is in sight without having been drawn.
  const {identifier}=await page.call("Page.addScriptToEvaluateOnNewDocument",{source:`(()=>{
    window.black_=0;window.sized_=0;let drawn=true;
    const back=c=>c.id==="atmosphere", get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...a){const gl=get.apply(this,a);
      if(back(this)&&gl&&!this.seen_){this.seen_=true;drawn=false;const draw=gl.drawArrays;
        gl.drawArrays=function(...b){if(!gl.getParameter(gl.FRAMEBUFFER_BINDING))drawn=true;return draw.apply(gl,b);};}
      return gl;};
    const width=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,"width");
    Object.defineProperty(HTMLCanvasElement.prototype,"width",{...width,set(v){if(back(this)){drawn=false;window.sized_++;}width.set.call(this,v);}});
    const after=new MessageChannel();
    after.port1.onmessage=()=>{const c=document.getElementById("atmosphere");if(c&&!drawn&&getComputedStyle(c).visibility==="visible")window.black_++;};
    const watch=()=>{after.port2.postMessage(0);requestAnimationFrame(watch);};requestAnimationFrame(watch);
  })()`});
  await open("phone");
  assert.equal(await S("window.black_"),0,"読み込み中に黒い背景を見せない");
  const sized=await S("window.sized_");
  for(const height of [700,780,844]){await page.emulate("phone",{height});await page.wait(150);}
  assert.ok(await S("window.sized_")>sized);
  assert.equal(await S("window.black_"),0,"大きさが変わっても黒い背景を見せない");
  await S("window.lose_=document.getElementById('atmosphere').getContext('webgl2').getExtension('WEBGL_lose_context');lose_.loseContext();true");
  await page.until("document.getElementById('atmosphere').style.visibility==='hidden'",3000);
  await S("lose_.restoreContext();true");
  await page.until("document.getElementById('atmosphere').style.visibility===''",3000);
  await page.call("Page.removeScriptToEvaluateOnNewDocument",{identifier});
  // Pulling a list down past its top must not reload the page; Chrome reads this from the root element only.
  assert.equal(await S("getComputedStyle(document.documentElement).overscrollBehaviorY"),"none");
  ok("noBlackBackground");
  await open("desktop");

  await page.until("Boolean(navigator.serviceWorker.controller)",15000);
  /* ---------- 新しい版の知らせ ---------- */
  const menuName=()=>S("document.getElementById('open-menu').getAttribute('aria-label')");
  assert.equal(await menuName(),"メニュー");
  await writeFile(workerFile,worker.replace(/"id":"([a-f0-9]+)"/u,(_,id)=>'"id":"'+id+'-updated"'));
  await S("navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>true)");
  await page.until("document.getElementById('open-menu').classList.contains('menu-badge')",15000);
  assert.equal(await menuName(),"メニュー、更新あり");await page.shot(join(out,"studio-update.png"));
  await page.tap("#open-menu");await page.wait(300);await click("#app-update");
  await page.until("document.documentElement?.dataset.ready==='true'&&document.getElementById('open-menu').getAttribute('aria-label')==='メニュー'",20000);
  ok("updateIsAnnounced");

  /* ---------- オフライン ---------- */
  await page.call("Network.enable");
  await page.call("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await page.goto(app);await ready();
  await choose("eight");await page.wait(1200);
  assert.equal((await state()).doc.knot,"eight");
  assert.ok(await S("document.fonts.check('16px \"Mizuhiki Display\"')"));
  await page.tap("#open-editor");await page.tap("#enter-editor");
  await page.until("location.pathname.endsWith('/edit/')&&document.documentElement.dataset.ready==='true'",15000);
  ok("offlineColourAndEdit");
  assert.deepEqual(page.errors,[]);
  console.log(count+"項目が通過");
}catch(error){await page.shot(join(out,"studio-failure.png")).catch(()=>{});console.error(error,page.errors);process.exitCode=1;}
finally{await writeFile(workerFile,worker);await page.close();server.close();}
