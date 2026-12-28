// アプリアイコンを作る。結びの線と交差の上下は、画面と同じデータ（knots/shapes）から取る。
//   node product/icons/draw.mjs    icon.svg（元の絵）と各PNGを書き出す（PNG化にChromeを使う）
// タブの大きさでは束の1本ずつが見分けられないため、favicon は束を1本の帯にまとめた簡略版にする。
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {unpack} from "../src/studio/shapes.mjs";
import {mix,luminance} from "../src/studio/color.mjs";
import {swatches} from "../src/studio/swatches.mjs";
import {launch} from "../tests/lib/cdp.mjs";

const here=new URL("./",import.meta.url), size=512, ink="#14161c";
const read=path=>readFile(new URL("../knots/shapes/"+path,here));
const dye=name=>swatches.find(s=>s.name===name).hex;
const f=v=>String(+v.toFixed(1));

/** 漆黒の地に金砂子。3本とも、白い水引に紅が染みていく途中。色は紐に沿って決まり、向かって左の端が白、右の端が紅になる。 */
const undyed="#fbfaf6", strands=3, lacquer=["#1b191b","#060506"];
/** Colour at `t` (0 at the left tip, 1 at the right) of a cord that `color` is soaking into. Each cord of a bundle takes it a little further than the last. */
export const soaking=(color,from=.3,to=.62)=>(t,cord=1)=>{
  const u=Math.max(0,Math.min(1,(t+(cord-1)*.03-from)/(to-from)));
  return mix(undyed,color,Math.round(u*u*(3-2*u)*72)/72);
};
/** Cut a stretch of cord where its colour changes. Pieces run on a little, so that no gap shows between them. */
export function dyed(points,from,length,paint){
  const pieces=[];let run=from;
  points.forEach((p,i)=>{
    if(i===points.length-1)return;
    const next=run+Math.hypot(points[i+1][0]-p[0],points[i+1][1]-p[1]), color=paint((run+next)/2/length), last=pieces.at(-1);
    if(last?.color===color)last.end=i+1;else pieces.push({color,start:i,end:i+1,from:run});
    run=next;
  });
  return pieces.map(({color,start,end,from})=>({color,from,points:points.slice(start,Math.min(points.length,end+2))}));
}

/** Drop points that lie on a straight line between their neighbours. */
function thin(points,tolerance){
  if(points.length<3)return points;
  const [a,b]=[points[0],points.at(-1)], dx=b[0]-a[0], dy=b[1]-a[1], l=Math.hypot(dx,dy)||1;
  let far=0, at=0;
  points.forEach((p,i)=>{const d=Math.abs((p[0]-a[0])*dy-(p[1]-a[1])*dx)/l;if(d>far){far=d;at=i;}});
  return far<=tolerance?[a,b]:[...thin(points.slice(0,at+1),tolerance).slice(0,-1),...thin(points.slice(at),tolerance)];
}
const path=points=>"M"+thin(points,.12).map(p=>f(p[0])+" "+f(p[1])).join("L");

/** Stretches of each cord that run over and under, in icon units. `reach` is the radius of the circle round the whole knot, tips included. */
export async function knot(count,reach){
  const table=JSON.parse(await read("index.json")), file=await read("knots.bin");
  const shape=unpack(table.awaji,file.buffer.slice(file.byteOffset,file.byteOffset+file.length),count);
  const lines=shape.lanes.map(l=>Array.from({length:l.length/3},(_,i)=>[l[3*i],-l[3*i+1],l[3*i+2]]));
  const k=reach/(Math.max(...lines.flat().map(p=>Math.hypot(p[0],p[1])))+shape.radius), top=Math.max(...lines.flat().map(p=>p[2]));
  const under=[], over=[], crossing=[], parting=[], length=[];
  lines.forEach((line,cord)=>{
    const points=line.map(p=>[p[0]*k+size/2,p[1]*k+size/2]), run=[0];
    for(let i=1;i<points.length;i++)run[i]=run[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);
    length[cord]=run.at(-1);
    const cut=(test,add)=>{for(let i=0;i<line.length-1;){let j=i+1;const now=test(line[i]);while(j<line.length&&test(line[j])===now)j++;add(now,i,Math.min(j,line.length-1));i=j;}};
    // Lower stretches run on a little beneath the upper ones, so that no gap shows where they meet.
    cut(p=>p[2]>0,(up,i,j)=>{const from=Math.max(0,i-(up?1:3)), to=Math.min(line.length-1,j+(up?0:2));(up?over:under).push({cord,points:points.slice(from,to+1),from:run[from]});});
    for(const [level,list] of [[.93,crossing],[.15,parting]])cut(p=>p[2]>top*level,(up,i,j)=>{if(up)list.push({cord,points:points.slice(i,j+1)});});
  });
  return {under,over,crossing,parting,length,width:2*shape.radius*k};
}

const strokes=(list,color,width,more="")=>`<g stroke="${color}" stroke-width="${f(width)}"${more}>${list.map(p=>`<path d="${path(p.points)}"/>`).join("")}</g>`;
/** Silk wound round a paper core: a deep edge, a broad soft sheen and fine turns of thread. Drawn layer by layer, so that pieces of different colours join. */
function layers(pieces,width){
  const turn=width*.2, looks=pieces.map(({points,from,color})=>{
    const deep=mix(color,mix(ink,color,.35),luminance(color)>.8?.3:.5);
    return {d:path(points),from,deep,strokes:[[deep,1.02],[mix(color,deep,.28),.84],[color,.62],[mix(color,"#ffffff",.14),.34]]};
  });
  return [0,1,2,3].map(n=>looks.map(({d,strokes})=>`<path d="${d}" stroke="${strokes[n][0]}" stroke-width="${f(width*strokes[n][1])}"/>`).join("")).join("")
    +looks.map(({d,from,deep})=>`<path d="${d}" stroke="${deep}" stroke-width="${f(width*.92)}" stroke-opacity=".26" stroke-dasharray="${f(turn*.35)} ${f(turn*.65)}" stroke-dashoffset="${f(from%turn)}"/>`).join("");
}
/** Black lacquer with one soft reflection, and cut gold leaf sprinkled in a drift. The same seed gives the same picture. */
function ground(){
  let seed=20261228;
  const next=()=>{seed=seed+0x6d2b79f5|0;let v=Math.imul(seed^seed>>>15,1|seed);v=v+Math.imul(v^v>>>7,61|v)^v;return ((v^v>>>14)>>>0)/4294967296;};
  const drift=x=>size*(.93-.80*(x/size)+.09*Math.sin(x/size*6.5)), tones=["#fbe7a8","#e8c566","#c9a24a","#94702b","#6b4f1f"].map(color=>({color,d:""}));
  for(let i=0;i<3200;i++){
    const x=next()*size, away=(next()+next()+next()-1.5)*size*.62, y=drift(x)+away, near=Math.exp(-((away/(size*.2))**2));
    if(y<8||y>size-8||x<8||x>size-8||next()>.25+.75*near)continue;
    // Mostly powder, with a few larger squares where the drift is thickest.
    const big=next(), r=big>.985?4+3*next():big>.86?1.8+1.8*next():.5+.8*next(), a=next()*Math.PI, c=Math.cos(a)*r, s=Math.sin(a)*r, v=n=>String(+n.toFixed(1));
    tones[Math.min(4,Math.floor(next()*5*(1.25-.5*near)))].d+=`M${v(x+c)} ${v(y+s)}L${v(x-s)} ${v(y+c)}L${v(x-c)} ${v(y-s)}L${v(x+s)} ${v(y-c)}Z`;
  }
  const line=Array.from({length:33},(_,i)=>[i*16,drift(i*16)]);
  return `<radialGradient id="lacquer" cx=".3" cy=".12" r="1"><stop stop-color="${lacquer[0]}"/><stop offset="1" stop-color="${lacquer[1]}"/></radialGradient><rect width="${size}" height="${size}" fill="url(#lacquer)"/>`
    +`<path d="${path(line)}" fill="none" stroke="#b98a35" stroke-opacity=".2" stroke-width="90" filter="url(#mist)"/>${tones.map(({color,d})=>`<path d="${d}" fill="${color}"/>`).join("")}`;
}
const blur=(id,deviation)=>`<filter id="${id}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${deviation}"/></filter>`;
// Paper cut with a blade: 2px at 48px. Launchers cut their own shape, so those files run to the edge.
const sheet=(body,cut)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><title>ユイゾメ</title>${cut?`<clipPath id="cut"><rect width="${size}" height="${size}" rx="${cut}"/></clipPath><g clip-path="url(#cut)">${body}</g>`:body}</svg>\n`;

export async function icon(color,{reach=size*.54,cut=0}={}){
  const shadow="#000000", soak=soaking(dye(color)), {under,over,crossing,length,width}=await knot(strands,reach);
  const lay=list=>list.map(p=>layers(dyed(p.points,p.from,length[p.cord],t=>soak(t,p.cord)),width)).join("");
  const work=blur("far",12)+blur("near",4.5)+strokes([...under,...over],shadow,width,' stroke-opacity=".5" filter="url(#far)" transform="translate(3 14)"')
    +lay(under)+strokes(crossing,shadow,width*1.25,' stroke-opacity=".85" filter="url(#near)" transform="translate(1 3)"')+lay(over);
  return sheet(blur("mist",34)+ground()+`<g fill="none" stroke-linejoin="round">${work}</g>`,cut);
}
/** Each bundle as one band with a short soak, parted where it goes under. At 16px the partings only blur the knot, so they are left out. */
export async function favicon(color,parted=true){
  const soak=soaking(dye(color),.44,.56), {under,over,parting,length,width}=await knot(3,size*.6), band=width*(parted?1.9:1.7), middle=list=>list.filter(p=>p.cord===1);
  const lay=list=>middle(list).flatMap(p=>dyed(p.points,p.from,length[1],soak)).map(p=>`<path d="${path(p.points)}" stroke="${p.color}" stroke-width="${f(band)}"/>`).join("");
  return sheet(`<rect width="${size}" height="${size}" fill="${lacquer[1]}"/><g fill="none" stroke-linejoin="round">${lay(under)}${parted?strokes(middle(parting),lacquer[1],width*3):""}${lay(over)}</g>`,64);
}

/** PNG files from SVG text: [name, svg, pixels]. */
export async function rasterize(list,folder){
  await mkdir(folder,{recursive:true});
  const page=await launch();
  try{
    for(const [name,svg,pixels] of list){
      const data=await page.eval(`(async()=>{const image=new Image();image.src="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}";image.width=image.height=${pixels};await image.decode();
        const c=document.createElement("canvas");c.width=c.height=${pixels};c.getContext("2d").drawImage(image,0,0,${pixels},${pixels});return c.toDataURL("image/png").split(",")[1];})()`);
      await writeFile(new URL(name,folder),Buffer.from(data,"base64"));
    }
  }finally{await page.close();}
}
export async function files(color="紅"){
  const any=await icon(color,{cut:21}), full=await icon(color), safe=await icon(color,{reach:size*.395});
  return {svg:any,
    png:[["app-192.png",any,192],["app-512.png",any,512],["maskable-512.png",safe,512],["apple-180.png",full,180],["favicon-16.png",await favicon(color,false),16],["favicon-32.png",await favicon(color),32]]};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const {svg,png}=await files();
  await writeFile(new URL("icon.svg",here),svg);
  await rasterize(png,here);
}
