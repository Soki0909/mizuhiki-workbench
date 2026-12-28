// 全部の型を、色の画面ですぐ描ける一つの表にまとめる。
// 束の中心線と、本数（1〜7）ごとの高さだけを持ち、束の1本ずつは画面で中心線から作る（weave.mjs の lanesOf）。
// 高さは編集画面と同じ weave から取るので、色の画面で見た形がそのまま編集に渡る。
//   node product/knots/pack.mjs
import {readFile,writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {knotTypes} from "../src/knots.mjs";
import {weave} from "../src/weave.mjs";

const here=new URL("./",import.meta.url), lift=.025;
export const readTrace=key=>readFile(new URL("traces/"+key+".json",here),"utf8").then(JSON.parse);
export async function pack(){
  const table={}, chunks=[];
  let offset=0;
  const push=array=>{const bytes=Buffer.from(array.buffer);chunks.push(bytes);offset+=bytes.length;};
  for(const {key,solid} of knotTypes){
    if(solid){table[key]={solid:true};continue;}   // 紐1本ずつの形を knots/solid/<key>.bin に持つ（solid.mjs）
    const trace=await readTrace(key), made=Array.from({length:7},(_,i)=>weave(trace,i+1,{check:false}));
    const step=Math.max(...made[0].lines.flat(2).map(Math.abs))/32000, size=made[0].pitch/(1.125*trace.fill[1]);
    const entry={radius:made[0].radius,pitch:made[0].pitch,lift,step,scale:made.map(m=>Number((m.pitch/(1.125*trace.fill[made.indexOf(m)+1])/size).toFixed(6))),lines:[]};
    made[0].lines.forEach((line,k)=>{
      const pad=line.length%2;
      entry.lines.push({closed:Boolean(trace.strands[k].closed),points:line.length,offset});
      push(new Int16Array(line.flatMap(p=>p.map(v=>Math.round(v/step)))));
      push(new Int8Array([...made.flatMap(m=>m.depths[k].map(z=>Math.round(z/lift))),...(pad?[0]:[])]));
    });
    table[key]=entry;
  }
  return {table,data:Buffer.concat(chunks)};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const {table,data}=await pack();
  await writeFile(new URL("shapes/index.json",here),JSON.stringify(table)+"\n");
  await writeFile(new URL("shapes/knots.bin",here),data);
  console.log(Object.keys(table).length+" knots",Math.round(data.length/1024)+"KB");
}
