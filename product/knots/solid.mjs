// 立体の結びを締めて product/knots/solid/<key>.bin と traces/<key>.json に書く。通し方は solids.mjs、計算は settle.mjs。
//   node product/knots/solid.mjs [key ...]
//   KEEP=<フォルダー> で本数ごとの結果を残して続きから、JOBS=<数> で並列数を指定できる。全種で30分ほどかかる。
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {availableParallelism} from "node:os";
import {pathToFileURL} from "node:url";
import {Worker,isMainThread,parentPort,workerData} from "node:worker_threads";
import {knotTypes} from "../src/knots.mjs";
import {encodeSolid} from "../src/solid.mjs";
import {measure,rope} from "./settle.mjs";
import {rotate,solids} from "./solids.mjs";
import {sameWay} from "./topology.mjs";

const out=new URL("solid/",import.meta.url);
/** 紐どうしの間隔（直径が1）の下限。描くときの太さは tight.mjs の snug（.955）で、残りは保存の丸めに充てる。 */
export const apart=.966;
/** 締まってきたら、曲げがここまで来た所で止める（1直径あたりのラジアン）。 */
const bent=1.6;
export function settle({make,press,to=.3,room=()=>1,exact,closed,turn=[0,0,0]},n){
  const least=typeof to==="function"?to(n):to, start=room(n), {lanes,R,surface}=make(n);
  let radius=R*start, size=start;
  const keep=surface&&(p=>{
    const flat=surface==="hoop", l=flat?Math.hypot(p[0],p[2]):Math.hypot(...p), want=Math.max(radius-.62,Math.min(radius+.62,l)), f=want/l;
    return [p[0]*f,flat?p[1]:p[1]*f,p[2]*f];
  });
  const r=rope(lanes.map(l=>({...l,points:l.points.map(p=>p.map(v=>v*start))})),{keep,...!closed&&{slip:.12,pull:.004}});
  if(!exact){
    r.relax(500);
    // 解けきらなければ、束の並びを少し崩してよいことにする。
    const poor=()=>r.clear()<apart||measure(r.lines()).sharpest>1.8;
    for(let k=0;k<20&&poor();k++)r.relax(250,k<4?{}:{close:.06});
    if(press&&r.clear()>=apart){
      let good=r.save(), was=size;
      while(size*press>=least){
        radius*=press;size*=press;r.scale(press);r.relax(90);
        if(r.clear()<apart){r.relax(260);if(r.clear()<apart)break;}
        if(measure(r.lines()).sharpest>bent)break;
        good=r.save();was=size;
      }
      r.load(good);size=was;
    }
  }
  const done=r.lines().map(l=>({...l,points:l.closed?[...l.points,l.points[0]]:l.points}));
  const turned=rotate(done,turn), all=turned.flatMap(l=>l.points), middle=[0,1,2].map(k=>(Math.min(...all.map(p=>p[k]))+Math.max(...all.map(p=>p[k])))/2);
  return {lanes:turned.map(l=>({...l,points:l.points.map(p=>p.map((v,k)=>v-middle[k]))})),size,...measure(done)};
}

if(!isMainThread){
  const {key,n}=workerData;
  parentPort.postMessage(settle(solids.find(s=>s.key===key),n));
}else if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const only=process.argv.slice(2), keep=process.env.KEEP, chosen=solids.filter(s=>!only.length||only.includes(s.key)), made={};
  await mkdir(out,{recursive:true});
  if(keep)await mkdir(keep,{recursive:true});
  // 本数の多いものほど時間がかかるので先に始める。
  const jobs=[7,6,5,4,3,2,1].flatMap(n=>chosen.map(({key})=>({key,n})));
  let failed=0;
  await Promise.all(Array.from({length:Number(process.env.JOBS)||Math.max(1,availableParallelism()-2)},async()=>{
    for(let job;job=jobs.shift();){
      const {key,n}=job, file=keep&&keep+"/"+key+"-"+n+".json", t=Date.now();
      let result=file&&JSON.parse(await readFile(file,"utf8").catch(()=>"null"));
      if(!result){
        result=await new Promise((done,fail)=>{const w=new Worker(new URL(import.meta.url),{workerData:job});w.once("message",done);w.once("error",fail);});
        if(file)await writeFile(file,JSON.stringify(result));
      }
      const {lanes,least,sharpest,size}=result, {uneven}=sameWay(lanes,n,solids.find(s=>s.key===key)), poor=least<apart-.005||sharpest>1.9||uneven.length>0;
      if(poor)failed++;
      console.log(key,n+"本","間隔",least.toFixed(3),"曲げ",sharpest.toFixed(2),"大きさ",size.toFixed(2),Math.round((Date.now()-t)/1000)+"秒",poor?"← 成立していない "+uneven.join("、"):"");
      (made[key]??={})[n]=lanes;
      if(Object.keys(made[key]).length===7){
        const {source,note=""}=knotTypes.find(t=>t.key===key);
        await writeFile(new URL(key+".bin",out),encodeSolid(made[key]));
        await writeFile(new URL("traces/"+key+".json",import.meta.url),JSON.stringify({format:"mizuhiki-knot",version:3,id:"standard-"+key,knot:key,source,scope:note,
          strands:made[key][1].map(({closed},i)=>({id:"ab"[i],...(closed&&{closed})}))})+"\n");
      }
    }
  }));
  if(failed)process.exitCode=1;
}
