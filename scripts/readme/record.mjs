// READMEに載せる録画を、実際のアプリを操作して撮る。
//   node scripts/readme/record.mjs [pc|phone] [light|dark]
// アプリの時計（performance.now・requestAnimationFrame・CSSの動き）を1コマずつ進めるので、描画が遅い環境でも滑らかになる。
// 明るい地を light、漆の地を dark に使う。ポインターの絵だけは、操作が分かるように重ねている。
// 圧縮は animate.py。Python（Pillow・numpy）が必要。撮った画像は readme-shots/ に置き、gitには入れない。
import {spawnSync} from "node:child_process";
import {mkdir,rm} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {build} from "../../product/build.mjs";
import {serve} from "../../product/serve.mjs";
import {launch} from "../../product/tests/lib/cdp.mjs";

const root=fileURLToPath(new URL("../../",import.meta.url)), args=process.argv.slice(2);
const fps=12, substeps=1, quality=Number(process.env.QUALITY??40);
const clips={
  pc:{device:{width:1280,height:800,scale:1,mobile:false,touch:false},width:928},
  phone:{device:{width:390,height:760,scale:2,mobile:true,touch:true},width:592}
};
const grounds={light:"mist",dark:"night"}, icon=JSON.stringify(["#d7123f","#fbfaf6","#d7123f","#d7123f","#d7123f","#d7123f","#d7123f"]);

const clock=`(()=>{
  // 背景の模様を毎回同じにする。
  let seed=${Number(process.env.SEED??1027407402)};Math.random=()=>{seed=seed*16807%2147483647;return seed/2147483647;};
  let now=performance.now(), id=0;const due=new Map(), real=requestAnimationFrame.bind(window);
  let held=false;const clockNow=performance.now.bind(performance);
  performance.now=()=>held?now:clockNow();
  window.requestAnimationFrame=f=>{if(!held)return real(f);due.set(++id,f);return -id;};
  const cancel=cancelAnimationFrame.bind(window);window.cancelAnimationFrame=i=>i<0?due.delete(-i):cancel(i);
  window.film={
    hold(){now=clockNow();held=true;},
    step(ms){return new Promise(done=>real(()=>{
      now+=ms;
      for(const a of document.getAnimations()){if(a.playState==="running"||a.held){if(!a.held){a.pause();a.held=true;}
        const end=a.effect.getComputedTiming().endTime, t=(a.currentTime??0)+ms;if(t>=end)a.finish();else a.currentTime=t;}}
      const run=[...due.values()];due.clear();for(const f of run)f(now);
      real(()=>done(true));}));},
    pointer(x,y,down,touch){let p=document.getElementById("film-pointer");
      if(!p){p=document.createElement("div");p.id="film-pointer";p.setAttribute("popover","manual");
        p.style.cssText="position:fixed;inset:auto;margin:0;border:0;padding:0;background:none;overflow:visible;pointer-events:none;z-index:9999;width:0;height:0";
        p.innerHTML=touch?'<i style="position:absolute;left:-22px;top:-22px;width:44px;height:44px;border-radius:50%;background:rgba(20,22,28,.28);box-shadow:0 0 0 2px rgba(255,255,255,.75)"></i>'
          :'<svg width="26" height="30" viewBox="0 0 26 30" style="position:absolute;left:-3px;top:-2px"><path d="M3 2v21l5.4-4.8 3.6 8.2 4-1.8-3.6-8H20z" fill="#14161c" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>';
        document.body.append(p);p.showPopover();}
      p.style.left=x+"px";p.style.top=y+"px";p.firstChild.style.opacity=touch&&!down?0:1;p.firstChild.style.scale=!touch&&down?.88:1;}
  };
})()`;
const ease=t=>t<.5?2*t*t:1-(2-2*t)**2/2;

async function record(name,theme,app){
  const {device}=clips[name], dir=root+"readme-shots/film/"+name+"-"+theme+"/";
  await rm(dir,{recursive:true,force:true});await mkdir(dir,{recursive:true});
  const page=await launch({gl:process.env.SOFTWARE?undefined:["--use-angle=d3d11","--enable-gpu","--ignore-gpu-blocklist"]}), S=e=>page.eval(e);
  try{
    await page.emulate(device);
    await page.call("Page.addScriptToEvaluateOnNewDocument",{source:clock});
    const ready=()=>page.until("document.documentElement?.dataset.ready==='true'",20000);
    await page.goto(app);await ready();
    // いつ撮っても、アプリアイコンと同じ紅・白・紅の3本から始める
    await S(`onpagehide=null;(()=>{const k="mizuhiki-studio-v1",v=JSON.parse(localStorage.getItem(k));v.ground="${grounds[theme]}";v.doc.count=3;v.doc.dye[0]=${icon};localStorage.setItem(k,JSON.stringify(v));})()`);
    await page.call("Page.reload");await page.wait(300);await ready();await page.wait(1500);
    await S("film.hold()");
    let frame=0, at=device.touch?[device.width/2,device.height*.4]:[device.width*.56,device.height*.62], down=false;
    const show=()=>S(`film.pointer(${at[0]},${at[1]},${down},${device.touch})`);
    const shoot=async()=>{for(let i=0;i<substeps;i++)await S(`film.step(${1000/fps/substeps})`);
      await page.shot(dir+String(frame++).padStart(4,"0")+".png");};
    const rest=async s=>{for(let i=0;i<Math.round(s*fps);i++)await shoot();};
    const input=async type=>device.touch
      ?(type==="mouseMoved"&&!down?null:page.call("Input.dispatchTouchEvent",{type:{mousePressed:"touchStart",mouseMoved:"touchMove",mouseReleased:"touchEnd"}[type],touchPoints:type==="mouseReleased"?[]:[{x:at[0],y:at[1]}]}))
      :page.call("Input.dispatchMouseEvent",{type,x:at[0],y:at[1],button:type==="mouseMoved"&&!down?"none":"left",buttons:down?1:0,clickCount:type==="mouseMoved"?0:1});
    const move=async(to,s)=>{const from=at, n=Math.max(1,Math.round(s*fps));
      for(let i=1;i<=n;i++){const t=ease(i/n);at=[from[0]+(to[0]-from[0])*t,from[1]+(to[1]-from[1])*t];await input("mouseMoved");await show();await shoot();}};
    const press=async()=>{
      // 撮影は実際より遅いので、触れたまま撮ると長押しになる。指の絵だけを先に写し、触れて離すのは一度に送る。
      if(device.touch){down=true;await show();await rest(.2);await Promise.all([input("mousePressed"),input("mouseReleased")]);down=false;await show();return;}
      down=true;await show();await input("mousePressed");await rest(.1);await input("mouseReleased");down=false;await show();};
    const go=async(selector,s=.5)=>{const b=await page.box(selector);if(!b)throw new Error("No "+selector);
      if(device.touch){at=[b.x,b.y];await rest(s*.5);}else await move([b.x,b.y],s);await press();};
    await show();
    await story({page,S,go,move,rest,press,name,device,input,set:v=>{down=v;},place:p=>{at=p;},show});
    console.log(name,theme,frame,"frames");
    if(page.errors.length)throw new Error(page.errors.join("\n"));
  }finally{await page.close();}
}
function encode(name,theme){
  const {width}=clips[name], dir=root+"readme-shots/film/"+name+"-"+theme+"/", out=root+"assets/readme/", file=out+"demo"+(name==="phone"?"-narrow":"-compact")+"-"+theme;
  const r=spawnSync("python",[root+"scripts/readme/animate.py",dir,file+".webp",String(width),String(fps),String(quality),"2.4"],{stdio:"inherit"});
  if(r.status)throw new Error("animate.py failed");
}

/** 1本を染める → 取り合わせでまとめて染める → 結び一覧から梅結びに替える → 回す。 */
async function story({S,go,move,rest,device,input,set,show,page,place}){
  const pairing=n=>S(`(()=>{const b=[...document.querySelectorAll('#pairings button')].find(b=>b.textContent.includes("${n}"));document.querySelectorAll('[data-film="p"]').forEach(x=>delete x.dataset.film);b.dataset.film="p";b.scrollIntoView({block:"nearest",inline:"nearest"});return true})()`).then(()=>'[data-film="p"]');
  await rest(.7);
  await go('.cord[data-cord="1"]',.6);await rest(.7);
  await go('.tone[data-color="#c9a24a"]',.5);await rest(1.5);
  await go(await pairing("朝顔"),.6);await rest(1.5);
  await go("#all-knots",.7);await page.wait(1500);await rest(1);
  await S(`document.querySelector('[data-choose="ume"]').scrollIntoView({block:"nearest"})`);
  await go('[data-choose="ume"]',.6);await rest(3);
  const stage=await page.box("#stage"), wide=Math.min(stage.width*(device.touch?.36:.22),140);
  if(device.touch)place([stage.x-wide/2,stage.y]);else await move([stage.x-wide/2,stage.y+20],.5);
  set(true);await show();await input("mousePressed");
  await move([stage.x+wide/2,stage.y-30],.9);await rest(.2);await move([stage.x-wide*.35,stage.y+10],1);await rest(.2);
  await input("mouseReleased");set(false);await show();await rest(1.2);
}
await build();
const server=await serve(0), app="http://127.0.0.1:"+server.address().port+"/product/";
try{
  const wanted=Object.keys(clips).flatMap(name=>Object.keys(grounds).map(theme=>[name,theme])).filter(pair=>args.every(a=>pair.includes(a)));
  await mkdir(root+"assets/readme/",{recursive:true});
  await Promise.all(wanted.map(([name,theme])=>record(name,theme,app)));
  // 圧縮は撮り終えてから。途中で始めると、ほかの撮影が待たされて時間切れになる。
  for(const [name,theme] of wanted)encode(name,theme);
}finally{server.close();}
