// 規定の結びの形を、色の画面ですぐ描ける大きさの表にまとめる（1〜7本、束ごと）。
// 形は編集画面と同じ knotScene から作るので、色の画面で見た形がそのまま編集に渡る。
//   node product/knots/pack.mjs
import {readFile,writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {knotScene,knotTypes} from "../src/knots.mjs";
import {compileScene} from "../../experiments/scene/format.mjs";

export const standard=knotTypes.filter(type=>type.standard).map(type=>type.key);
const here=new URL("./",import.meta.url);
export const readTrace=key=>readFile(new URL("traces/"+key+".json",here),"utf8").then(JSON.parse);

/** Lanes of one knot, centred, every second sample kept. */
export function shapeOf(trace,count){
  const {strands}=compileScene(knotScene(trace,count));
  const lanes=strands.map(({points})=>points.filter((_,i)=>i%2===0||i===points.length-1));
  const all=lanes.flat(), low=[0,1,2].map(k=>Math.min(...all.map(p=>p[k]))), high=[0,1,2].map(k=>Math.max(...all.map(p=>p[k])));
  const centre=low.map((v,k)=>(v+high[k])/2);
  return {radius:strands[0].radius,half:high.map((v,k)=>v-centre[k]),lanes:lanes.map(points=>points.map(p=>p.map((v,k)=>v-centre[k])))};
}
export function encode(shapes){
  const index={}, chunks=[];
  let offset=0;
  for(const [count,{radius,half,lanes}] of Object.entries(shapes)){
    const step=Math.max(...half)/32767, points=lanes[0].length;
    const data=new Int16Array(lanes.flatMap(lane=>lane.flatMap(p=>p.map(v=>Math.round(v/step)))));
    index[count]={radius,half:half.map(v=>Number(v.toFixed(4))),lanes:lanes.length,points,step,offset};
    offset+=data.length;
    chunks.push(Buffer.from(data.buffer));
  }
  return {index,data:Buffer.concat(chunks)};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const table={};
  for(const key of standard){
    const trace=await readTrace(key), shapes={};
    for(let count=1;count<=7;count++)shapes[count]=shapeOf(trace,count);
    const {index,data}=encode(shapes);
    table[key]={scope:trace.scope,source:trace.source,counts:index};
    await writeFile(new URL("shapes/"+key+".bin",here),data);
    console.log(key,Math.round(data.length/1024)+"KB",index[5].lanes+"×"+index[5].points);
  }
  await writeFile(new URL("shapes/index.json",here),JSON.stringify(table)+"\n");
}
