import test from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {readTrace} from "../knots/pack.mjs";
import {knotScene,knotTypes,families} from "../src/knots.mjs";
import {weave} from "../src/weave.mjs";
import {unpack} from "../src/studio/shapes.mjs";
import {makeWorkspace,validateWorkspace,addPath} from "../src/domain.mjs";
import {knotBundles} from "../src/strands.mjs";
import {saveDraft,loadDraft,storageKey} from "../src/storage.mjs";
import {tints,toHex,contrast,blend,grounds} from "../src/studio/color.mjs";
import {swatches,pairings,arrange,nameOf} from "../src/studio/swatches.mjs";
import {solarTerm} from "../src/studio/season.mjs";
import * as D from "../src/studio/doc.mjs";
import {readStudio,updateStudio,workStorage,studioKey,legacyWork} from "../src/studio/store.mjs";
import {sourceLane,pulling} from "../src/studio/stage.mjs";
import {pickCord} from "../src/studio/renderer.mjs";
import {fitView,zoomView,sampleSide,sampleColor} from "../src/studio/eyedropper.mjs";
import {tightLanes,snug} from "../src/tight.mjs";
import {solidLanes,lighten,budget} from "../src/solid.mjs";
import {measure,even} from "../knots/settle.mjs";
import {solids as solidPaths} from "../knots/solids.mjs";
import {sameWay} from "../knots/topology.mjs";
import {howTo} from "../src/how-to.mjs";
import {clearance} from "../knots/tighten.mjs";
import {loose} from "../src/studio/shapes.mjs";
import {projectedCrossings} from "../../experiments/awaji/geometry.mjs";
import {kinds,makeCord,parseCord,validCord,baseOf,nameOf as cordName,lookOf} from "../src/studio/thread.mjs";
import {tube} from "../src/studio/cord.mjs";

const memory=(seed={})=>{const m=new Map(Object.entries(seed));return {getItem:k=>m.get(k)??null,setItem:(k,v)=>{m.set(k,String(v));},removeItem:k=>{m.delete(k);},keys:()=>[...m.keys()]};};
const standard=knotTypes.map(type=>type.key);
const solids=knotTypes.filter(type=>type.solid).map(type=>type.key), flats=standard.filter(key=>!solids.includes(key));
const solidFile=async key=>{const file=await readFile(new URL("../knots/solid/"+key+".bin",import.meta.url));return file.buffer.slice(file.byteOffset,file.byteOffset+file.length);};
const shapes=new URL("../knots/shapes/",import.meta.url);

test("型の一覧と、線のデータと、同梱の形がそろっている",async()=>{
  const index=JSON.parse(await readFile(new URL("index.json",shapes),"utf8"));
  assert.deepEqual(Object.keys(index),standard);
  assert.equal(new Set(standard).size,standard.length);
  assert.equal(new Set(knotTypes.map(t=>t.label)).size,standard.length);
  assert.deepEqual((await readdir(new URL("../knots/traces/",import.meta.url))).sort(),standard.map(key=>key+".json").sort());
  for(const type of knotTypes){
    const trace=await readTrace(type.key);
    assert.ok(families.some(f=>f.key===type.family),type.key);
    assert.match(type.source,/^https?:/);assert.ok(type.by);
    assert.equal(trace.strands.length,type.bundles??1,type.key);
    assert.equal(trace.version===3,Boolean(type.solid),type.key);
    if(type.solid){assert.equal(trace.knot,type.key);assert.equal(trace.source,type.source);continue;}
    // Every crossing is met twice, once over and once under.
    const visits=trace.strands.flatMap(s=>s.visits).sort(), labels=new Set(visits.map(v=>v.slice(0,-1)));
    assert.deepEqual(visits,[...labels].flatMap(l=>[l+"+",l+"-"]).sort(),type.key);
  }
});
test("同梱の形は編集画面と同じ生成結果と一致する",async()=>{
  const index=JSON.parse(await readFile(new URL("index.json",shapes),"utf8")), file=await readFile(new URL("knots.bin",shapes));
  const data=file.buffer.slice(file.byteOffset,file.byteOffset+file.length);
  for(const key of flats)for(const count of [1,3]){
    const {strands}=weave(await readTrace(key),count,{check:false}), drawn=unpack(index[key],data,count);
    assert.equal(drawn.lanes.length,strands.length);
    assert.deepEqual(drawn.closed,strands.map(s=>s.closed));
    const lines=strands.map(s=>s.points), all=lines.flat();
    const middle=[0,1,2].map(k=>(Math.min(...all.map(p=>p[k]))+Math.max(...all.map(p=>p[k])))/2);
    lines.forEach((line,l)=>line.forEach((p,i)=>p.forEach((v,k)=>{
      if(Math.abs(v-middle[k]-drawn.lanes[l][3*i+k])>.05)assert.fail(key+" "+count+" "+l+"@"+i+" "+k+" "+(v-middle[k])+" "+drawn.lanes[l][3*i+k]);})));
  }
});
test("締める間は倍率を変えない：締まってから近づき、引いてからほどける",()=>{
  const open={half:[10,6,1]}, tight={half:[5,3,1],frame:[6,4,1],tight:true}, end=([at,length])=>at+length;
  const pull=pulling(open,tight), loosen=pulling(tight,open);
  assert.ok(pull.shape[0]===0&&pull.frame[0]>=end(pull.shape));
  assert.ok(loosen.frame[0]===0&&loosen.shape[0]>=end(loosen.frame));
  // Nothing to zoom: loosening starts at once.
  assert.ok(pulling({...tight,frame:[10,6,1]},open).shape[0]<=1);
});
test("締めた姿は、1〜7本のどれでも紐どうしが食い込まず、交差の上下と順が型と同じ",async()=>{
  assert.deepEqual([...loose].sort(),["awaji-heart","aioi-wa","chou","katawana","tsuyu",...solids].sort());
  for(const key of standard.filter(k=>!loose.has(k))){
    const {strands}=await readTrace(key), file=await readFile(new URL("../knots/tight/"+key+".bin",import.meta.url)), buffer=file.buffer.slice(file.byteOffset,file.byteOffset+file.length);
    for(let count=1;count<=7;count++){
      const lanes=tightLanes(buffer,count), name=key+" "+count+"本";
      assert.equal(lanes.length,count*strands.length,name);
      // Cords are drawn `snug` thick, so centres this far apart mean that no two overlap.
      const {least,sharpest}=clearance(lanes.map(l=>l.points),count,strands.map(s=>Boolean(s.closed)));
      assert.ok(least>=snug,name+" 間隔 "+least);
      // No cord is bent round less than about half its own diameter.
      assert.ok(sharpest<=1.9,name+" 曲げ "+sharpest);
      if(count%2===0)continue;
      const centres=lanes.filter((_,i)=>i%count===(count-1)/2).map(l=>l.points);
      const height=(line,i)=>{const k=Math.min(line.length-2,Math.floor(i));return line[k][2]+(line[k+1][2]-line[k][2])*(i-k);};
      const matches=seam=>{
        // A crossing on the seam of a closed cord would be counted at both ends: open the ring elsewhere.
        const middle=centres.map((line,k)=>strands[k].closed&&seam?[...line.slice(seam),...line.slice(1,seam+1)]:line), met=middle.map(()=>[]);
        for(const h of projectedCrossings(middle)){
          const over=height(middle[h.a],h.i)>height(middle[h.b],h.j);
          met[h.a].push([h.i,over?"+":"-",h]);met[h.b].push([h.j,over?"-":"+",h]);
        }
        return met.every((list,k)=>{
          list.sort((a,b)=>a[0]-b[0]);
          const pattern=strands[k].visits.map(v=>v.at(-1)).join(""), ends=strands[k].tuck?[0,1,2,3,4,5]:[0], signs=l=>l.map(v=>v[1]).join("");
          if(strands[k].closed)return list.length===pattern.length&&(pattern+pattern).includes(signs(list));
          // An end tucked away behind the knot meets cords that the pattern does not count, and lies under each of them.
          return ends.some(a=>ends.some(b=>{
            const tucked=[...list.slice(0,a),...list.slice(list.length-b)], behind=new Set(tucked.map(v=>v[2]));
            return tucked.every(v=>v[1]==="-"||tucked.some(w=>w!==v&&w[2]===v[2]))&&signs(list.filter(v=>!behind.has(v[2])))===pattern;
          }));
        });
      };
      assert.ok([0,4,9].some(matches),name+" 交差");
    }
  }
});
test("立体の型は、1〜7本のどれでも紐どうしが食い込まず、急に折れない",async()=>{
  assert.ok(solids.length>=14);
  for(const key of solids){
    const {strands}=await readTrace(key), buffer=await solidFile(key);
    for(let count=1;count<=7;count++){
      const lanes=solidLanes(buffer,count), name=key+" "+count+"本", {least,sharpest}=measure(lanes);
      assert.equal(lanes.length,count*strands.length,name);
      assert.deepEqual(lanes.map(l=>l.closed),strands.flatMap(s=>Array(count).fill(Boolean(s.closed))),name);
      assert.ok(least>=snug,name+" 間隔 "+least);
      assert.ok(sharpest<=1.9,name+" 曲げ "+sharpest);
      // Folded in space, not laid flat: it is at least two cords deep.
      const depth=[0,1,2].map(k=>Math.max(...lanes.flatMap(l=>l.points.map(p=>p[k])))-Math.min(...lanes.flatMap(l=>l.points.map(p=>p[k]))));
      assert.ok(Math.min(...depth)>=(key==="hana-ori-hira"?.9:1),name+" 厚み "+depth);
    }
  }
});
test("編集へ渡す立体の線は、上限の数に収まり、もとの紐から大きく離れない",async()=>{
  for(const key of solids)for(const count of [1,3,5,7]){
    const full=solidLanes(await solidFile(key),count), {lanes,within}=lighten(full), name=key+" "+count+"本";
    assert.ok(lanes.reduce((n,l)=>n+l.points.length,0)<=budget,name);
    assert.ok(within<=.2,name+" ずれ "+within);
    lanes.forEach((l,i)=>{assert.deepEqual(l.points[0],full[i].points[0]);assert.deepEqual(l.points.at(-1),full[i].points.at(-1));});
  }
});
test("どの型にも、結び方のページへのリンクがある",()=>{
  for(const {key} of knotTypes){
    const how=howTo(key);
    assert.ok(how?.by,key);assert.match(how.url,/^https?:\/\/[^\s]+$/,key);
  }
  assert.equal(howTo("ない型"),null);
});
test("立体の束の紐は、1〜7本のどれでもみな同じ通り方をし、結び目の種類は本数によらない",async()=>{
  for(const {key,legs,hidden} of solidPaths){
    const file=await solidFile(key), kinds=new Set();
    for(let count=1;count<=7;count++){
      const result=sameWay(solidLanes(file,count),count,{legs,hidden});
      assert.deepEqual(result.uneven,[],key+" "+count+"本");
      kinds.add(result.kinds.join("+"));
    }
    // 三つ編みの輪だけは、本数で山の数が変わる。
    assert.equal(kinds.size,key==="wa"?2:1,key);
  }
});
test("立体の紐の道は、締める前と後で絡み方が変わらない",async()=>{
  // The linking number of two closed cords cannot change unless one passes through the other.
  const linking=(a,b)=>{
    let sum=0;
    for(let i=0;i<a.length-1;i++)for(let j=0;j<b.length-1;j++){
      const u=a[i+1].map((v,k)=>v-a[i][k]),v=b[j+1].map((w,k)=>w-b[j][k]),r=a[i].map((w,k)=>w+u[k]/2-b[j][k]-v[k]/2),c=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      sum+=(c[0]*r[0]+c[1]*r[1]+c[2]*r[2])/Math.hypot(...r)**3;
    }
    return sum/(4*Math.PI);
  };
  for(const {key,make,closed} of solidPaths.filter(s=>s.closed))for(const count of [2,5]){
    const ring=l=>{const p=even(l.points,true,.4);return [...p,p[0]];};
    const before=make(count).lanes.map(ring), after=solidLanes(await solidFile(key),count).map(l=>l.points);
    const drawn=linking(before[0],before[1]), tight=linking(after[0],after[1]);
    assert.ok(Math.abs(drawn-Math.round(drawn))<.15&&Math.abs(tight-Math.round(tight))<.15,key+" "+drawn+" "+tight);
    assert.ok(Math.round(tight)===Math.round(drawn),key+" "+count+"本 "+drawn+" → "+tight);
  }
});
test("水引の種類は一つの文字列で表し、読み戻せる",()=>{
  for(const {key,two} of kinds){
    const cord=makeCord({base:"#d7123f",kind:key,second:"#c9a24a"});
    assert.ok(validCord(cord),cord);assert.equal(baseOf(cord),"#d7123f");
    assert.deepEqual(parseCord(cord),{base:"#d7123f",kind:key,second:two?"#c9a24a":null});
  }
  assert.equal(cordName("#d7123f-wound-c9a24a"),"紅×金（曙）");
  assert.equal(new Set(["#d7123f","#c9a24a",...kinds.slice(1).map(k=>makeCord({base:"#d7123f",kind:k.key}))].map(lookOf)).size,7);
  for(const bad of ["#d7123f-","#d7123f-wound","#d7123f-lame-c9a24a","#d7123f-gold","red",null])assert.equal(validCord(bad),false);
});
test("手持ちの水引と締めた姿の設定を保存し、前の版の保存も読める",()=>{
  const store=memory({[studioKey]:JSON.stringify({version:1,doc:D.initialDoc(),notes:[],ground:"night"})});
  const before=readStudio(store);
  assert.deepEqual([before.mine,before.tight,before.ground],[[],false,"night"]);
  const cord="#12824c-lame", doc=D.paint(D.initialDoc(),[0,1],cord);
  updateStudio(store,known=>({doc,mine:[...known.mine,{id:"a1",cord,name:"羽衣 緑"}]}));
  // Another tab that only changes the ground keeps them.
  updateStudio(store,()=>({ground:"mist",tight:true}));
  const after=readStudio(store);
  assert.deepEqual(after.doc,doc);assert.equal(after.mine[0].name,"羽衣 緑");assert.equal(after.tight,true);
  store.setItem(studioKey,JSON.stringify({version:1,doc,notes:[],mine:[{id:"a1",cord:"x",name:""},{id:"b2",cord,name:""},7]}));
  assert.deepEqual(readStudio(store).mine.map(m=>m.id),["b2"]);
  assert.deepEqual(D.materials(doc).find(m=>m.color===cord),{color:cord,cords:2});
  // The editor stores plain colours.
  assert.deepEqual(D.paint({work:"w",title:"t",colors:["#ffffff"]},[0],cord).colors,["#12824c"]);
});
test("見た目の同じ型は一覧に出さず、使っている作品は開ける",()=>{
  assert.ok(!D.offered(null).some(k=>k.key==="ume-odd"));
  assert.ok(D.offered("ume-odd").some(k=>k.key==="ume-odd"));
  assert.ok(D.validDoc({...D.initialDoc(),knot:"ume-odd"}));
  assert.equal(D.wearing(D.applyPairing(D.initialDoc(),pairings[2])),pairings[2].name);
  assert.equal(D.wearing(D.paint(D.initialDoc(),[0],"#000000")),null);
});
test("規定の結びは選んだ色のまま、1〜7本で編集用の作品になる",async()=>{
  for(const key of standard){
    const read=await readTrace(key), bundles=D.knotInfo(key).bundles;
    for(const count of [1,7]){
      const trace=read.version===3?{...read,lanes:solidLanes(await solidFile(key),count)}:read;
      const colors=Array.from({length:count*bundles},(_,i)=>swatches[i*3].hex);
      const {model}=validateWorkspace(makeWorkspace({format:"mizuhiki-design",version:1,scene:knotScene(trace,count,{colors})},key));
      assert.deepEqual(model.strands.map(s=>s.color),colors,key+" "+count);
    }
  }
});
test("背景がどの色で染まっても、文字は4.5:1以上で読める",()=>{
  const ink={mist:["#14161c","#41454f"],plain:["#14161c","#41454f"],night:["#f5f6f8","#c9ccd5"]};
  for(const ground of Object.keys(grounds))for(const {hex} of swatches)for(const lab of tints([hex,"#d7123f"],ground))
    // 紐の陰影・にじみの縁・粒で明るさが動く幅も見込む（atmosphere.mjs）。
    for(const shift of [-.07,.045])for(const text of ink[ground]){
      const ratio=contrast(text,toHex([lab[0]+shift,lab[1]*1.7,lab[2]*1.7]));
      assert.ok(ratio>=4.5,ground+" "+hex+" "+text+" "+ratio.toFixed(2));
    }
});
test("形の編集の入力欄の枠は3:1、失敗と削除の文字は4.5:1以上で見える",async()=>{
  const css=await readFile(new URL("../style.css",import.meta.url),"utf8");
  const read=name=>[...css.matchAll(new RegExp("--"+name+":(#[0-9a-f]{6})","g"))].map(m=>m[1]);
  const [field,deepField]=read("field"),[alert,deepAlert]=read("alert");
  for(const ground of Object.keys(grounds))for(const {hex} of swatches)for(const lab of tints([hex,"#d7123f"],ground))for(const shift of [-.07,.045]){
    const back=toHex([lab[0]+shift,lab[1]*1.7,lab[2]*1.7]), night=ground==="night";
    assert.ok(contrast(night?deepField:field,back)>=3,ground+" "+hex+" 枠 "+contrast(night?deepField:field,back).toFixed(2));
    assert.ok(contrast(night?deepAlert:alert,back)>=4.5,ground+" "+hex+" 警告 "+contrast(night?deepAlert:alert,back).toFixed(2));
  }
});
test("透ける面の上でも、文字は下の色によらず4.5:1以上で読める",async()=>{
  const css=await readFile(new URL("../theme.css",import.meta.url),"utf8"), [light,dark]=css.split(":root[data-ground=night]{");
  const film=(part,name)=>{const [r,g,b,a]=part.match(new RegExp("--"+name+":rgb\\((\\d+) (\\d+) (\\d+)/(\\.\\d+)\\)")).slice(1).map(Number);return {rgb:[r,g,b],a};};
  const over=({rgb,a},hex)=>"#"+rgb.map((v,k)=>Math.round(v*a+parseInt(hex.slice(1+2*k,3+2*k),16)*(1-a)).toString(16).padStart(2,"0")).join("");
  // 作品にも重なる面：水引は黒にも白にもなる。
  for(const [part,texts] of [[light,["#14161c","#41454f"]],[dark,["#f5f6f8","#c9ccd5"]]])for(const under of ["#000000","#ffffff",...swatches.map(s=>s.hex)])for(const text of texts){
    const ratio=contrast(text,over(film(part,"glass-work"),under));
    assert.ok(ratio>=4.5,under+" "+text+" "+ratio.toFixed(2));
  }
  // 背景だけに重なる面。
  for(const ground of Object.keys(grounds))for(const {hex} of swatches)for(const lab of tints([hex,"#d7123f"],ground))for(const shift of [-.07,.045]){
    const night=ground==="night", back=over(film(night?dark:light,"glass"),toHex([lab[0]+shift,lab[1]*1.7,lab[2]*1.7]));
    assert.ok(contrast(night?"#c9ccd5":"#41454f",back)>=4.5,ground+" "+hex);
  }
});
test("色の画面の文字の大きさと色は、決めた値だけを使う",async()=>{
  const css=(await readFile(new URL("../studio.css",import.meta.url),"utf8")).replace(/\/\*[^]*?\*\//g,"");
  const sizes=[...css.matchAll(/font(?:-size)?:([^;}]+)/g)].map(m=>m[1]).filter(v=>v!=="inherit"&&!v.includes("var(--size-"));
  assert.deepEqual(sizes,[]);
  // 色見本の枠・印の地・背景の見本だけは、どの地でも同じ色にする。
  const allowed=new Set(["#000","#fff","#14161c","#8a2a2a","#fafafa","#dfe8f5","#f1e3ea","#fbf7ee","#1c2740","#31203a","#16181f"]);
  assert.deepEqual([...css.matchAll(/#[0-9a-f]{3,8}\b/g)].map(m=>m[0]).filter(c=>!allowed.has(c)&&/[0-9]|^#(fff|000)$/.test(c)),[]);
});
test("画面が使うアイコンはすべて描いてある",async()=>{
  const {iconNames}=await import("../src/icons.mjs");
  const files=await Promise.all(["index.html","edit/index.html","src/app.mjs","src/ui/inspector.mjs","src/studio/main.mjs"].map(f=>readFile(new URL("../"+f,import.meta.url),"utf8")));
  const used=files.flatMap(text=>[...text.matchAll(/data-icon="([a-z]+)"|icon:"([a-z]+)"|\bicon\("([a-z]+)"\)/g)].map(m=>m[1]??m[2]??m[3]));
  assert.ok(used.length>50);
  assert.deepEqual([...new Set(used)].filter(name=>!iconNames.includes(name)),[]);
});
test("触れて描くのは、規定の結びの束にある水引だけ",async()=>{
  const make=async(count)=>makeWorkspace({format:"mizuhiki-design",version:1,scene:knotScene(await readTrace("awaji"),count)},"結び");
  const three=await make(3);
  // 型の記録がない部品は、束に見えても太さを変えない。
  assert.equal(knotBundles(three).size,0);
  three.design.scene.parts[0].provenance={...three.design.scene.parts[0].provenance,template:"awaji",count:3};
  assert.equal(knotBundles(three).size,3);
  const withPath=addPath(three,[[0,0,0],[30,0,0]],"経路").workspace;
  assert.equal(knotBundles(withPath).size,3);
  const one=await make(1);one.design.scene.parts[0].provenance={...one.design.scene.parts[0].provenance,template:"awaji",count:1};
  assert.equal(knotBundles(one).size,0);
});
test("ぼかしは両端の色を保ち、取り合わせは本数ぶんの色になる",()=>{
  assert.deepEqual(blend(["#ff0000","#0000ff"],2),["#ff0000","#0000ff"]);
  const five=blend(["#d7123f","#fbfaf6"],5);
  assert.equal(five[0],"#d7123f");assert.equal(five[4],"#fbfaf6");assert.equal(new Set(five).size,5);
  for(const p of pairings)for(let n=1;n<=7;n++){const c=arrange(p,n);assert.equal(c.length,n);assert.ok(c.every(x=>/^#[0-9a-f]{6}$/.test(x)),p.name);}
  assert.equal(new Set(swatches.map(s=>s.hex)).size,60);
  assert.equal(nameOf("#D7123F"),"紅");
  // 写真の飾りと同じ本数では、同じ並びになる。
  const worn=(name,n)=>arrange(pairings.find(p=>p.name===name),n).map(nameOf).join(" ");
  assert.equal(worn("松の雪",4),"常磐 銀 常磐 銀");
  assert.equal(worn("若葉",3),"常磐 萌黄 白緑");
  assert.equal(worn("若葉の露",5),"常磐 萌黄 白緑 白緑 銀");
});
test("四季の取り合わせは、表と単の色が両端に残る",()=>{
  for(const p of pairings.filter(p=>p.kind==="layers"))for(const n of [2,5,6,7]){
    const c=arrange(p,n);assert.equal(c[0],p.stops[0]);assert.equal(c.at(-1),p.stops.at(-1),p.name);
  }
  assert.ok(D.validDoc(D.initialDoc(new Date(2026,6,1))));
  for(const [day,name] of [["2026-12-26","冬至"],["2026-03-25","春分"],["2026-08-10","立秋"],["2027-02-06","立春"]])assert.equal(solarTerm(new Date(day+"T03:00:00Z")),name);
});
test("本数や結びを変えて戻しても色を失わない",()=>{
  let d=D.applyPairing(D.changeCount(D.initialDoc(),7),pairings[1]);
  const seven=D.colorsOf(d);
  d=D.changeCount(D.changeCount(d,2),7);
  assert.deepEqual(D.colorsOf(d),seven);
  const both=D.paint(D.changeKnot(d,"hugging"),[9],"#123456");
  assert.equal(D.colorsOf(both).length,14);
  assert.equal(D.colorsOf(D.changeKnot(D.changeKnot(both,"ume"),"koma"))[9],"#123456");
  assert.equal(D.changeCount(d,8),d);assert.equal(D.changeCount(d,0),d);
});
test("取り合わせは選んだ束だけに付き、本数を増やすと取り合わせの順に加わる",()=>{
  const [a,b]=[pairings[0],pairings[4]];
  let d=D.changeKnot({...D.initialDoc(),count:5},"hugging");
  const before=D.colorsOf(d);
  d=D.applyPairing(d,b,1);
  assert.deepEqual(D.colorsOf(d).slice(0,5),before.slice(0,5));assert.deepEqual(D.colorsOf(d).slice(5),arrange(b,5));
  d=D.applyPairing(d,a,0);
  assert.deepEqual(D.colorsOf(d),[...arrange(a,5),...arrange(b,5)]);
  const seven=D.changeCount(d,7);
  assert.deepEqual(D.colorsOf(seven),[...arrange(a,7),...arrange(b,7)]);
  assert.deepEqual(D.colorsOf(D.changeCount(D.changeCount(seven,2),7)),D.colorsOf(seven));
  // 1本でも塗り替えた束は、もう並べ直さない。
  const mine=D.changeCount(D.paint(d,[2],"#123456"),6);
  assert.deepEqual(D.colorsOf(mine).slice(0,5),D.colorsOf(D.paint(d,[2],"#123456")).slice(0,5));
  assert.deepEqual(D.colorsOf(D.applyPairing(d,a)),[...arrange(a,5),...arrange(a,5).reverse()]);
  // 前の版で保存した、取り合わせの記録がない配色も開ける。
  const {set,...old}=D.initialDoc();assert.ok(D.validDoc(old));assert.equal(D.colorsOf(D.changeCount(old,6)).length,6);
});
test("並べ替えとぼかしは同じ束の中だけに働く",()=>{
  let d=D.changeKnot({...D.initialDoc(),count:3},"hugging");
  d=D.withColors(d,["#000001","#000002","#000003","#000004","#000005","#000006"]);
  assert.deepEqual(D.colorsOf(D.moveCord(d,0,5)),["#000002","#000003","#000001","#000004","#000005","#000006"]);
  assert.deepEqual(D.colorsOf(D.grade(d,4)).slice(0,3),D.colorsOf(d).slice(0,3));
  assert.deepEqual(D.materials(D.paint(d,[0,1,3],"#ffffff"))[0],{color:"#ffffff",cords:3});
});
test("保存は別タブで増えた控えを消さず、読めないデータは退避する",()=>{
  const store=memory(), note=id=>({id,at:1,doc:D.initialDoc()});
  updateStudio(store,()=>({doc:D.initialDoc(),notes:[note("a")]}));
  updateStudio(store,k=>({notes:[note("b"),...k.notes]}));
  updateStudio(store,()=>({ground:"night"}));
  const back=readStudio(store);
  assert.deepEqual(back.notes.map(n=>n.id),["b","a"]);assert.equal(back.ground,"night");
  const broken=memory({[studioKey]:"{oops"});
  updateStudio(broken,()=>({}));
  assert.equal(broken.getItem(studioKey+"-unread"),"{oops");
});
test("以前の下書きは元の場所のまま開け、作品ごとの保存は互いに混ざらない",async()=>{
  const work=title=>makeWorkspace({format:"mizuhiki-design",version:1,scene:knotScene(trace,1)},title), trace=await readTrace("awaji");
  const store=memory();
  saveDraft(store,work("以前"),[]);
  const before=store.getItem(storageKey);
  assert.equal(loadDraft(workStorage(store,legacyWork)).draft.workspace.title,"以前");
  const own=workStorage(store,"abc-1");
  const first=saveDraft(own,work("新しい"),[]);
  assert.equal(store.getItem(storageKey),before);
  assert.equal(loadDraft(own).draft.workspace.title,"新しい");
  // 別の画面が先に保存していたら上書きしない。
  saveDraft(own,work("別画面"),[],{expected:first});
  assert.throws(()=>saveDraft(own,work("古い画面"),[],{expected:first}),/別の画面/);
  assert.throws(()=>workStorage(store,"../x"));
});
test("結び替えは束の中の位置を対応させる",()=>{
  assert.deepEqual([0,1,2].map(i=>sourceLane(i,3,1,5,1)),[0,2,4]);
  assert.deepEqual([0,1,2,3].map(i=>sourceLane(i,2,2,3,2)),[0,2,3,5]);
  assert.deepEqual([0,1].map(i=>sourceLane(i,1,2,5,1)),[2,2]);
});
test("押した場所では手前の水引を選ぶ",()=>{
  const line=(z,flip)=>Float32Array.from(flip?[0,-5,z,0,5,z]:[-5,0,z,5,0,z]);
  const shape={radius:.4,lanes:[line(-1,false),line(1,true)]}, at={shape,x:100,y:100,scale:10,pitch:0};
  assert.equal(pickCord({...at,yaw:0},100,100,8).cord,1);
  assert.equal(pickCord({...at,yaw:180},100,100,8).cord,0);
  assert.equal(pickCord({...at,yaw:0},140,101,8).cord,0);
  assert.equal(pickCord({...at,yaw:0},140,160,8),null);
  assert.ok(tube(line(0,false),.4).every(Number.isFinite));
});
test("画面の文字はすべて同梱の書体に入っている",async()=>{
  const glyphs=new Set(await readFile(new URL("../fonts/glyphs.txt",import.meta.url),"utf8"));
  const src=new URL("../src/",import.meta.url), files=(await readdir(src,{recursive:true})).filter(f=>f.endsWith(".mjs")).map(f=>new URL(f.replaceAll("\\","/"),src));
  const missing=new Set();
  for(const f of [new URL("../index.html",import.meta.url),new URL("../edit/index.html",import.meta.url),...files])
    for(const c of await readFile(f,"utf8"))if(c>" "&&!glyphs.has(c)&&!/\s/.test(c))missing.add(c);
  assert.deepEqual([...missing],[],"product/fonts/subset.py を実行し直してください");
});

test("写真のスポイトは、指の下の場所を保って拡大し、拡大するほど狭い範囲の色を取る",()=>{
  const picture={width:4000,height:3000}, frame={width:340,height:255}, fit=fitView(picture,frame), finger={x:100,y:80};
  const spot=v=>[(finger.x-v.x)/v.scale,(finger.y-v.y)/v.scale], near=zoomView(fit,10,finger,finger,picture,frame);
  spot(near).forEach((v,i)=>assert.ok(Math.abs(v-spot(fit)[i])<1e-6));
  // The frame stays covered, and zooming out ends at the whole picture.
  const pushed=zoomView(near,1,finger,{x:9999,y:-9999},picture,frame);
  assert.equal(pushed.x,0);assert.ok(Math.abs(pushed.y+picture.height*pushed.scale-frame.height)<1e-6);
  const back=zoomView(pushed,.001,finger,finger,picture,frame);
  for(const key of ["scale","x","y"])assert.ok(Math.abs(back[key]-fit[key])<1e-6);
  assert.ok(sampleSide(fit.scale)>sampleSide(near.scale));assert.equal(sampleSide(8),1);
  assert.equal(sampleColor([32,112,64,255]),"#207040");assert.equal(sampleColor([0,0,0,0]),null);
});
