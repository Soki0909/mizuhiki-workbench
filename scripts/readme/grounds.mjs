// 題の背景に使う、アプリの背景（紅白に染まった和紙と、金砂子の漆）だけを撮る。ffmpeg が必要。
//   node scripts/readme/grounds.mjs   → scripts/readme/ground-{light,dark}.jpg
import {spawnSync} from "node:child_process";
import {mkdir} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {build} from "../../product/build.mjs";
import {serve} from "../../product/serve.mjs";
import {launch} from "../../product/tests/lib/cdp.mjs";

const root=fileURLToPath(new URL("../../",import.meta.url)), shots=root+"readme-shots/grounds/", key="mizuhiki-studio-v1";
await mkdir(shots,{recursive:true});await build();
const server=await serve(0), page=await launch();
try{
  await page.call("Page.addScriptToEvaluateOnNewDocument",{source:`{let s=${Number(process.env.SEED??1027407402)};Math.random=()=>(s=s*16807%2147483647)/2147483647}`});
  await page.emulate({width:1100,height:640,scale:1.5,mobile:false,touch:false});
  const ready=()=>page.until("document.documentElement?.dataset.ready==='true'",20000);
  await page.goto("http://127.0.0.1:"+server.address().port+"/product/");await ready();
  for(const [theme,ground] of [["light","mist"],["dark","night"]]){
    await page.eval(`onpagehide=null;(()=>{const v=JSON.parse(localStorage.getItem("${key}"));v.ground="${ground}";v.doc.count=3;v.doc.dye[0]=["#d7123f","#fbfaf6","#d7123f","#d7123f","#d7123f","#d7123f","#d7123f"];localStorage.setItem("${key}",JSON.stringify(v));})()`);
    await page.call("Page.reload");await page.wait(300);await ready();await page.wait(6000);
    await page.eval(`document.head.insertAdjacentHTML("beforeend","<style>body *{visibility:hidden!important}#atmosphere{visibility:visible!important}</style>")`);
    await page.wait(300);await page.shot(shots+theme+".png");
    const r=spawnSync("ffmpeg",["-hide_banner","-loglevel","error","-y","-i",shots+theme+".png","-q:v","4",root+"scripts/readme/ground-"+theme+".jpg"],{stdio:"inherit"});
    if(r.status)throw new Error("ffmpeg failed");
  }
}finally{await page.close();server.close();}
