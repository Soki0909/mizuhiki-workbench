// READMEに載せる実際の画面を、明るい地（light）と漆の地（dark）で撮る。ffmpeg が必要。
//   node scripts/readme/stills.mjs   → scripts/readme/shots/*.jpg（figures.mjs が枠と一緒にSVGへ入れる）
import {spawnSync} from "node:child_process";
import {mkdir} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {build} from "../../product/build.mjs";
import {serve} from "../../product/serve.mjs";
import {launch} from "../../product/tests/lib/cdp.mjs";

const root=fileURLToPath(new URL("../../",import.meta.url)), shots=root+"readme-shots/stills/", out=root+"scripts/readme/shots/";
await mkdir(shots,{recursive:true});await mkdir(out,{recursive:true});
await build();
const server=await serve(0), app="http://127.0.0.1:"+server.address().port+"/product/";
const page=await launch(), S=e=>page.eval(e);
const ready=()=>page.until("document.documentElement?.dataset.ready==='true'",20000);
// 背景の模様を毎回同じにする
await page.call("Page.addScriptToEvaluateOnNewDocument",{source:"{let s=1027407402;Math.random=()=>(s=s*16807%2147483647)/2147483647}"});
async function save(name,width){
  await page.shot(shots+name+".png");
  const r=spawnSync("ffmpeg",["-hide_banner","-loglevel","error","-y","-i",shots+name+".png","-vf","scale="+width+":-2:flags=lanczos","-q:v","4",out+name+".jpg"],{stdio:"inherit"});
  if(r.status)throw new Error("ffmpeg failed");
}
try{
  for(const [theme,ground] of [["light","mist"],["dark","night"]])
    for(const [name,device,width] of [["pc",{width:1440,height:900,scale:1.2,mobile:false,touch:false},1300],["phone",{width:390,height:844,scale:2,mobile:true,touch:true},500]]){
      await page.emulate(device);await page.goto(app);await ready();
      await S(`onpagehide=null;(()=>{const k="mizuhiki-studio-v1",v=JSON.parse(localStorage.getItem(k));v.ground="${ground}";localStorage.setItem(k,JSON.stringify(v));})()`);
      await page.call("Page.reload");await page.wait(300);await ready();await page.wait(6000);
      if(name==="phone")await save("color-phone-"+theme,width);
      await S("document.getElementById('all-knots').click()");
      await page.until("(()=>{const seen=[...document.querySelectorAll('[data-choose] canvas')].filter(c=>c.getBoundingClientRect().top<innerHeight);return seen.length&&seen.every(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(v=>v>200));})()",60000);
      await page.wait(800);await save("knots-"+name+"-"+theme,width);
    }
  if(page.errors.length)throw new Error(page.errors.join("\n"));
}finally{await page.close();server.close();}
