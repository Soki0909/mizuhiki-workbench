// The document of the colour screen, as plain values: which knot, how many cords, which colours.
// 規定の結び {knot,count,dye:[束a,束b]} keeps seven colours per bundle whatever is shown, so
// changing the count or the knot and back never loses a colour.
// 編集した作品 {work,title,colors} lists the cords of a workspace made in the editor.
import {blend} from "./color.mjs";
import {arrange,pairingNamed} from "./swatches.mjs";
import {openingPairing} from "./season.mjs";
import {knotTypes} from "../knots.mjs";

export const maxCount=7;
export const standardKnots=knotTypes.filter(type=>type.standard).map(({key,label,bundles=1})=>({key,label,bundles}));
export const knotInfo=key=>standardKnots.find(k=>k.key===key);
const hex=/^#[0-9a-f]{6}$/;
const fill=colors=>Array.from({length:maxCount},(_,i)=>colors[i]??colors.at(-1));

export function initialDoc(date=new Date()){
  const first=pairingNamed(openingPairing(date)), second=pairingNamed("紅梅の匂");
  return {knot:"awaji",count:5,dye:[fill(arrange(first,5)),fill(arrange(second,5))]};
}
export function validDoc(doc){
  if(doc?.work!==undefined)return typeof doc.work==="string"&&typeof doc.title==="string"&&Array.isArray(doc.colors)&&doc.colors.every(c=>hex.test(c));
  return Boolean(knotInfo(doc?.knot))&&Number.isInteger(doc.count)&&doc.count>=1&&doc.count<=maxCount&&
    Array.isArray(doc.dye)&&doc.dye.length===2&&doc.dye.every(b=>Array.isArray(b)&&b.length===maxCount&&b.every(c=>hex.test(c)));
}
export const isWork=doc=>doc.work!==undefined;
export const bundlesOf=doc=>isWork(doc)?1:knotInfo(doc.knot).bundles;
/** Colours in the order the cords are drawn: all of bundle a, then bundle b. */
export const colorsOf=doc=>isWork(doc)?doc.colors:doc.dye.slice(0,bundlesOf(doc)).flatMap(b=>b.slice(0,doc.count));
export const titleOf=doc=>isWork(doc)?doc.title:knotInfo(doc.knot).label;
export const sizeOf=doc=>isWork(doc)?doc.colors.length:doc.count;

export function withColors(doc,colors){
  if(isWork(doc))return {...doc,colors:[...colors]};
  return {...doc,dye:doc.dye.map((bundle,b)=>bundle.map((c,i)=>i<doc.count&&b<bundlesOf(doc)?colors[b*doc.count+i]:c))};
}
export function paint(doc,indices,color){
  const chosen=new Set(indices);
  return withColors(doc,colorsOf(doc).map((c,i)=>chosen.has(i)?color:c));
}
/** Index range of the bundle that holds a cord. */
export function bundleRange(doc,index){
  const size=sizeOf(doc), start=Math.floor(index/size)*size;
  return [start,start+size];
}
/** Move a cord's colour to another place in its bundle; the ones between shift over. */
export function moveCord(doc,from,to){
  const [start,end]=bundleRange(doc,from), target=Math.max(start,Math.min(end-1,to));
  if(target===from)return doc;
  const colors=[...colorsOf(doc)], [picked]=colors.splice(from,1);
  colors.splice(target,0,picked);
  return withColors(doc,colors);
}
/** ぼかす: keep the two edge cords of each bundle and grade the ones between. */
export function grade(doc,index=null){
  const colors=[...colorsOf(doc)], size=sizeOf(doc);
  const starts=index===null?Array.from({length:bundlesOf(doc)},(_,b)=>b*size):[bundleRange(doc,index)[0]];
  for(const start of starts)colors.splice(start,size,...blend([colors[start],colors[start+size-1]],size));
  return withColors(doc,colors);
}
/** The second bundle takes the same pairing turned round, so the two read apart where they cross. */
export function applyPairing(doc,pairing){
  const size=sizeOf(doc), set=arrange(pairing,size);
  return withColors(doc,Array.from({length:bundlesOf(doc)},(_,b)=>b?[...set].reverse():set).flat());
}
export function changeCount(doc,count){
  if(isWork(doc)||count<1||count>maxCount||count===doc.count)return doc;
  return {...doc,count};
}
export const changeKnot=(doc,knot)=>({...doc,knot});
/** 材料: colour → how many physical cords. */
export function materials(doc){
  const counts=new Map();
  for(const c of colorsOf(doc))counts.set(c,(counts.get(c)??0)+1);
  return [...counts].map(([color,cords])=>({color,cords}));
}
