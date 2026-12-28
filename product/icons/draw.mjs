// アプリアイコンを作る。結びの線と交差の上下は、画面と同じデータ（knots/shapes）から取る。
//   node product/icons/draw.mjs    icon.svg（元の絵）と各PNGを書き出す（PNG化にChromeを使う）
// タブの大きさでは束の1本ずつが見分けられないため、favicon は束を1本の帯にまとめた簡略版にする。
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {unpack} from "../src/studio/shapes.mjs";
import {mix,luminance} from "../src/studio/color.mjs";
import {swatches,isMetal} from "../src/studio/swatches.mjs";
import {launch} from "../tests/lib/cdp.mjs";

const here=new URL("./",import.meta.url), size=512, ink="#14161c";
const read=path=>readFile(new URL("../knots/shapes/"+path,here));
const dye=name=>swatches.find(s=>s.name===name).hex;
const f=v=>String(+v.toFixed(1));

/** 色は祝いの水引の組み合わせ（紅白・金銀・金赤）から取る。`cords` は束の外側から内側への色、`second` は染め分けの右半分、`ground` は上から下への染めと、墨流しの帯の色。 */
export const designs={
  // 雪の下の、葉の緑を地に、雪の白と紅を結びに。
  yukinoshita:{cords:["白","白","鴇色"],ground:["#0a5236","#1b8c5a"],band:"#04301f",shadow:"#02180f",tie:"#fbfaf6"},
  // 紅の地に、白と金。祝いの紅白・金赤を一つに。
  kohaku:{cords:["白","白","金"],ground:["#8f0a2c","#d7183f"],band:"#5a0319",shadow:"#36000f",tie:"#fbfaf6"},
  // 左が白、右が紅の染め分けを、金の地に。
  somewake:{cords:["白","白","白"],second:"紅",ground:["#b98a2e","#ecd08a"],band:"#8f6416",shadow:"#4a2f06",tie:"#c3123a"},
  // 白い和紙に、紅と金。
  kinaka:{cords:["紅","紅","金"],ground:["#f0dfc4","#fdf9f0"],band:"#dcb98a",shadow:"#6b3a24",tie:"#c3123a"},
  // 紅の地に、金と銀。
  kingin:{cords:["金","金","銀"],ground:["#8f0a2c","#d7183f"],band:"#5a0319",shadow:"#36000f",tie:"#f0d890"}
};
export const chosen="kohaku";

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
export async function knot(count,reach,halves=false){
  const table=JSON.parse(await read("index.json")), file=await read("knots.bin");
  const shape=unpack(table.awaji,file.buffer.slice(file.byteOffset,file.byteOffset+file.length),count);
  const lines=shape.lanes.map(l=>Array.from({length:l.length/3},(_,i)=>[l[3*i],-l[3*i+1],l[3*i+2]]));
  const k=reach/(Math.max(...lines.flat().map(p=>Math.hypot(p[0],p[1])))+shape.radius), top=Math.max(...lines.flat().map(p=>p[2]));
  const under=[], over=[], crossing=[], parting=[];
  const lay=(list,piece,from,middle)=>{const i=halves?piece.points.findIndex((_,n)=>from+n>=middle):-1;if(i<=0||i>=piece.points.length-1){list.push({...piece,half:from+piece.points.length/2>middle?1:0});return;}
    list.push({...piece,points:piece.points.slice(0,i+1),half:0},{...piece,points:piece.points.slice(i),from:piece.run[from+i],half:1});};
  lines.forEach((line,cord)=>{
    const points=line.map(p=>[p[0]*k+size/2,p[1]*k+size/2]), run=[0];
    for(let i=1;i<points.length;i++)run[i]=run[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);
    const cut=(test,add)=>{for(let i=0;i<line.length-1;){let j=i+1;const now=test(line[i]);while(j<line.length&&test(line[j])===now)j++;add(now,i,Math.min(j,line.length-1));i=j;}};
    // Lower stretches run on a little beneath the upper ones, so that no gap shows where they meet.
    cut(p=>p[2]>0,(up,i,j)=>{const from=Math.max(0,i-(up?1:3)), to=Math.min(line.length-1,j+(up?0:2));lay(up?over:under,{cord,points:points.slice(from,to+1),from:run[from],run},from,(line.length-1)/2);});
    for(const [level,list] of [[.93,crossing],[.15,parting]])cut(p=>p[2]>top*level,(up,i,j)=>{if(up)list.push({cord,points:points.slice(i,j+1)});});
  });
  return {under,over,crossing,parting,width:2*shape.radius*k};
}

const strokes=(list,color,width,more="")=>`<g stroke="${color}" stroke-width="${f(width)}"${more}>${list.map(p=>`<path d="${path(p.points)}"/>`).join("")}</g>`;
/** Silk wound round a paper core: a deep edge, a broad soft sheen and fine turns of thread. */
function cord({points,from},color,width){
  const pale=luminance(color)>.8, deep=mix(color,mix(ink,color,.35),pale?.3:isMetal(color)?.38:.5), d=path(points), turn=width*.2;
  const shine=isMetal(color)?[[mix(color,ink,.12),.7,""],[mix(color,"#fff6d8",.55),.4,"" ],[mix(color,"#ffffff",.8),.16,' stroke-opacity=".7"']]:[[color,.62,""],[mix(color,"#ffffff",.5),.34,' stroke-opacity=".28"']];
  return [[deep,1.02,""],[mix(color,deep,.28),.84,""],...shine,
    [deep,.92,` stroke-opacity=".26" stroke-dasharray="${f(turn*.35)} ${f(turn*.65)}" stroke-dashoffset="${f(from%turn)}"`]]
    .map(([stroke,part,more])=>`<path d="${d}" stroke="${stroke}" stroke-width="${f(width*part)}"${more}/>`).join("");
}
/** Dyed paper: bokashi from top to bottom, and suminagashi bands with a hard upper edge that fade below. */
function ground([top,bottom],band){
  if(!band)return `<rect width="${size}" height="${size}" fill="${top}"/>`;
  const bands=[[.02,.8],[.3,2.3],[.6,3.9],[.86,5.3]].map(([y,phase],i)=>{
    const edge=Array.from({length:65},(_,j)=>{const x=j/64*1.2-.1;return [x*size,(y+.2*(x-.5)+.05*Math.sin(x*5+phase)+.02*Math.sin(x*11+phase*2.3))*size];});
    return `<clipPath id="e${i}"><path d="${path(edge)}V${size*2}H-60Z"/></clipPath><g clip-path="url(#e${i})"><path d="${path(edge)}" stroke="${band}" stroke-opacity="${f(.8-.13*i)}" stroke-width="44" filter="url(#bleed)"/></g>`;
  });
  return `<linearGradient id="dye" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient><rect width="${size}" height="${size}" fill="url(#dye)"/><g fill="none">${bands.join("")}</g>`;
}
const blur=(id,deviation)=>`<filter id="${id}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${deviation}"/></filter>`;
// Paper cut with a blade: 2px at 48px. Launchers cut their own shape, so those files run to the edge.
const sheet=(body,cut)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><title>水引工房</title>${cut?`<clipPath id="cut"><rect width="${size}" height="${size}" rx="${cut}"/></clipPath><g clip-path="url(#cut)">${body}</g>`:body}</svg>\n`;

export async function icon(name,{reach=size*.54,cut=0}={}){
  const {cords,second,ground:dyed,band,shadow}=designs[name], colors=cords.map(dye), {under,over,crossing,width}=await knot(cords.length,reach,Boolean(second));
  const lay=list=>list.map(p=>cord(p,p.half&&second?dye(second):colors[p.cord],width)).join("");
  const work=blur("far",12)+blur("near",4.5)+strokes([...under,...over],shadow,width,' stroke-opacity=".5" filter="url(#far)" transform="translate(3 14)"')
    +lay(under)+strokes(crossing,shadow,width*1.1,' stroke-opacity=".6" filter="url(#near)" transform="translate(1 3)"')+lay(over);
  return sheet(blur("bleed",15)+ground(dyed,band)+`<g fill="none" stroke-linejoin="round">${work}</g>`,cut);
}
/** Each bundle as one band, parted where it goes under. At 16px the partings only blur the knot, so they are left out. */
export async function favicon(name,parted=true){
  const {ground:dyed,tie}=designs[name], {under,over,parting,width}=await knot(3,size*.6), band=width*(parted?1.9:1.7), middle=list=>list.filter(p=>p.cord===1);
  const back=mix(...dyed,.35);
  return sheet(ground([back])+`<g fill="none" stroke-linejoin="round">${strokes(middle(under),tie,band)}${parted?strokes(middle(parting),back,width*3):""}${strokes(middle(over),tie,band)}</g>`,64);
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
export async function files(name){
  const any=await icon(name,{cut:21}), full=await icon(name), safe=await icon(name,{reach:size*.395});
  return {svg:any,
    png:[["app-192.png",any,192],["app-512.png",any,512],["maskable-512.png",safe,512],["apple-180.png",full,180],["favicon-16.png",await favicon(name,false),16],["favicon-32.png",await favicon(name),32]]};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const {svg,png}=await files(chosen);
  await writeFile(new URL("icon.svg",here),svg);
  await rasterize(png,here);
}
