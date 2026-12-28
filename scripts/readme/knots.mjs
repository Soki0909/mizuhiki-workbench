// READMEの図に使う水引。結びの線と交差の上下は、アプリと同じデータ（product/knots/shapes）から取る。
import {readFile} from "node:fs/promises";
import {unpack} from "../../product/src/studio/shapes.mjs";
import {mix,luminance} from "../../product/src/studio/color.mjs";
import {swatches} from "../../product/src/studio/swatches.mjs";
import {dyed} from "../../product/icons/draw.mjs";

const at=name=>new URL("../../product/knots/shapes/"+name,import.meta.url);
const table=JSON.parse(await readFile(at("index.json"))), file=await readFile(at("knots.bin"));
const data=file.buffer.slice(file.byteOffset,file.byteOffset+file.length);
export const dye=name=>{const s=swatches.find(s=>s.name===name);if(!s)throw new Error("No colour "+name);return s.hex;};
const f=v=>String(+v.toFixed(1));
function thin(points,tolerance){
  if(points.length<3)return points;
  const [a,b]=[points[0],points.at(-1)], dx=b[0]-a[0], dy=b[1]-a[1], l=Math.hypot(dx,dy);
  let far=0, k=0;
  points.forEach((p,i)=>{const d=l?Math.abs((p[0]-a[0])*dy-(p[1]-a[1])*dx)/l:Math.hypot(p[0]-a[0],p[1]-a[1]);if(d>far){far=d;k=i;}});
  return far<=tolerance?[a,b]:[...thin(points.slice(0,k+1),tolerance).slice(0,-1),...thin(points.slice(k),tolerance)];
}
export const path=(points,tolerance=.12)=>"M"+thin(points,tolerance).map(p=>f(p[0])+" "+f(p[1])).join("L");

/** A knot fitted in a height: centre lines with depth, in figure pixels round (0,0). */
export function lines(name,count,height,turn=0){
  const shape=unpack(table[name],data,count), k=height/2/(shape.half[1]+shape.radius);
  return {k,width:2*shape.radius*k,wide:2*(shape.half[0]+shape.radius)*k,
    lanes:shape.lanes.map((l,cord)=>({cord,closed:shape.closed[cord],points:Array.from({length:l.length/3},(_,i)=>[(l[3*i]*Math.cos(turn)+l[3*i+2]*Math.sin(turn))*k,-l[3*i+1]*k,l[3*i+2]])}))};
}
/** One stretch of cord: a deep edge in its own colour and a broad soft sheen, as in the app. */
export function cord(d,color,width){
  const pale=luminance(color)>.8, deep=mix(color,mix("#14161c",color,.35),pale?.28:.5);
  return [[deep,1.02,1],[mix(color,deep,.25),.82,1],[color,.6,1],[mix(color,"#ffffff",.5),.3,.3]]
    .map(([stroke,part,alpha])=>`<path d="${d}" stroke="${stroke}" stroke-width="${f(width*part)}"${alpha<1?` stroke-opacity="${alpha}"`:""}/>`).join("");
}
/** Pieces of one cord in changing colours, drawn layer by layer so that they join. */
function layers(pieces,width){
  const looks=pieces.map(({points,color})=>{const deep=mix(color,mix("#14161c",color,.35),luminance(color)>.8?.28:.5);return {d:path(points),strokes:[[deep,1.02],[mix(color,deep,.25),.82],[color,.6],[mix(color,"#ffffff",.15),.3]]};});
  return [0,1,2,3].map(n=>looks.map(({d,strokes:s})=>`<path d="${d}" stroke="${s[n][0]}" stroke-width="${f(width*s[n][1])}"/>`).join("")).join("");
}
let masks=0;
/** The knot, with the upper stretches over the lower ones. `colors` go from one edge of the bundle to the other; `soak(t,cord)` instead gives each cord a colour that changes along it. */
export function knot(name,colors,height,{shadow=0,turn=0,soak}={}){
  const {lanes,width,wide}=lines(name,colors.length,height,turn), under=[], over=[], crossing=[], length=[];
  const top=Math.max(...lanes.flatMap(l=>l.points.map(p=>p[2])));
  for(const lane of lanes){
    const pts=lane.closed?[...lane.points,lane.points[0]]:lane.points;
    const run=[0];for(let i=1;i<pts.length;i++)run[i]=run[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
    length[lane.cord]=run.at(-1);
    const cut=(test,add)=>{for(let i=0;i<pts.length-1;){let j=i+1;const now=test(pts[i]);while(j<pts.length&&test(pts[j])===now)j++;add(now,i,Math.min(j,pts.length-1));i=j;}};
    cut(p=>p[2]>0,(up,i,j)=>(up?over:under).push({cord:lane.cord,from:run[Math.max(0,i-(up?1:3))],points:pts.slice(Math.max(0,i-(up?1:3)),Math.min(pts.length,j+(up?1:3)))}));
    cut(p=>p[2]>top*.9,(up,i,j)=>{if(up)crossing.push(pts.slice(i,j+1));});
  }
  const id="m"+masks++, limb=`<mask id="${id}" maskUnits="userSpaceOnUse" x="${f(-wide)}" y="${f(-height)}" width="${f(wide*2)}" height="${f(height*2)}"><g stroke="#fff" stroke-width="${f(width)}">${under.map(p=>`<path d="${path(p.points,.3)}"/>`).join("")}</g></mask>`;
  const lay=list=>list.map(p=>soak?layers(dyed(p.points,p.from,length[p.cord],t=>soak(t,p.cord)),width):cord(path(p.points),colors[p.cord%colors.length],width)).join("");
  const dark=(list,wider,alpha)=>`<g stroke="#000" stroke-opacity="${alpha}" stroke-width="${f(width*wider)}">${list.map(p=>`<path d="${path(p,.3)}"/>`).join("")}</g>`;
  return {width,wide,height,svg:`<g fill="none" stroke-linejoin="round">${shadow?`<g transform="translate(0 ${f(height*.025)})" filter="url(#soft)">${dark(lanes.map(l=>l.closed?[...l.points,l.points[0]]:l.points),1,shadow)}</g>`:""}${lay(under)}${limb}<g mask="url(#${id})">${soak?`<g filter="url(#near)">${dark(crossing,1.3,.5)}</g>`:dark(crossing,1.35,.3)}</g>${lay(over)}</g>`};
}
/** A straight bundle from x1 to x2 at height y, as thick as the knot tied on it. */
export function bundle(colors,x1,x2,y,width){
  const pitch=width*.97;
  return `<g fill="none">${colors.map((c,i)=>cord(`M${f(x1)} ${f(y+(i-(colors.length-1)/2)*pitch)}H${f(x2)}`,c,width)).join("")}</g>`;
}
