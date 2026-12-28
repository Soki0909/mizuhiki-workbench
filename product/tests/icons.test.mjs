import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chosen,icon,knot} from "../icons/draw.mjs";

const read=path=>readFile(new URL("../"+path,import.meta.url));
const sizeOf=async path=>{const png=await read(path);assert.equal(png.toString("latin1",1,4),"PNG",path);return png.readUInt32BE(16)+"x"+png.readUInt32BE(20);};
test("アイコンの参照先が実在し、宣言した大きさで、オフライン用の一覧に入っている",async()=>{
  const build=await read("build.mjs").then(String), {icons}=JSON.parse(await read("manifest.webmanifest"));
  const listed=icons.map(i=>[i.src.slice(2),i.sizes]);
  for(const [page,up] of [["index.html","./"],["edit/index.html","../"]]){
    const links=[...String(await read(page)).matchAll(/<link rel="(?:icon|apple-touch-icon)" href="([^"]+)"(?: sizes="([^"]+)")?/g)];
    assert.equal(links.length,3,page);
    for(const [,href,sizes="180x180"] of links){assert(href.startsWith(up));listed.push([href.slice(up.length),sizes]);}
  }
  for(const [path,sizes] of listed){assert.equal(await sizeOf(path),sizes,path);assert(build.includes('"'+path+'"'),path);}
});
test("元の絵は生成スクリプトと一致し、maskableの結びは安全領域に収まる",async()=>{
  assert.equal(await icon(chosen,{cut:21}),String(await read("icons/icon.svg")).replaceAll("\r\n","\n"));
  const {under,over,width}=await knot(3,512*.395);
  const far=Math.max(...[...under,...over].flatMap(p=>p.points.map(([x,y])=>Math.hypot(x-256,y-256))))+width/2;
  assert(far<=512*.4,String(far));
});
