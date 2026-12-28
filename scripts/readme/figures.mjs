// READMEの図を描く。  node scripts/readme/figures.mjs [出力先] [図の名前...]
// 図の代替テキストは github-readme-svg.config.json にも書き出す。文章を変えるときは README-text.md と README.md も合わせて直す。
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {knot,bundle,dye,lines,path} from "./knots.mjs";
import {soaking} from "../../product/icons/draw.mjs";

const root=fileURLToPath(new URL("../../",import.meta.url)), glyphs=JSON.parse(await readFile(new URL("glyphs.json",import.meta.url)));
const f=v=>String(+v.toFixed(1));
const tiers={narrow:324,compact:460,mid:620,wide:838};
const themes={
  light:{fg:"#14161c",muted:"#41454f",rule:"#cfd5dd",paper:"#f7f5f1"},
  dark:{fg:"#f2f3f5",muted:"#b3b8c2",rule:"#454a55",paper:"#0b0a0b"}
};
const font=`svg{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans",Helvetica,Arial,sans-serif}`;
const sheet=(w,h,body,label)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><title>${label}</title><style>${font}</style><defs><filter id="soft" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="5"/></filter><filter id="near" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter></defs>\n${body}\n</svg>\n`;
/** Mincho lettering as outlines. */
function letters(text,x,y,size,fill,{vertical=false,gap=0}={}){
  let out="", at=0;
  for(const c of text){const [w,d]=glyphs[c];out+=`<path transform="translate(${f(vertical?x:x+at)} ${f(vertical?y+at+size*.88:y)}) scale(${size/1000})" d="${d}"/>`;at+=(vertical?size:w*size/1000*(/[ぁ-んァ-ン]/.test(c)?.93:1))+gap;}
  return {svg:`<g fill="${fill}">${out}</g>`,length:at-gap};
}
/** The app's own ground, photographed by grounds.mjs: dyed washi in light, lacquer with gold leaf in dark. */
const grounds=Object.fromEntries(await Promise.all(Object.keys(themes).map(async theme=>[theme,(await readFile(new URL("ground-"+theme+".jpg",import.meta.url))).toString("base64")])));
const ground=(w,h,theme)=>`<image width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" href="data:image/jpeg;base64,${grounds[theme]}"/>`;

const kohaku=["紅","白","紅"].map(dye);
/** 題：アプリのアイコンと同じ、白い水引に紅が染みていく結び。 */
function title(w,theme){
  const phone=w<400, h=phone?380:w<500?340:w<700?370:420, t=themes[theme];
  const size=phone?46:w<500?54:w<700?62:76, tall=phone?172:w<500?232:w<700?272:320, k=knot("awaji",kohaku,tall,{shadow:theme==="dark"?.6:.28,soak:soaking(dye("紅"))});
  const x=phone?14+k.wide/2:w*.4, y=h*.51;
  const name=letters("ユイゾメ",w-size-(phone?20:w<700?34:70),(h-size*4-8*3)/2,size,t.fg,{vertical:true,gap:8});
  return sheet(w,h,`<clipPath id="cut"><rect width="${w}" height="${h}" rx="2"/></clipPath><g clip-path="url(#cut)">${ground(w,h,theme)}<g transform="translate(${f(x)} ${f(y)})">${k.svg}</g>${name.svg}</g>`,"ユイゾメ");
}
/** 節の見出し：束が段を横切り、右端で節ごとに違う結びになる。 */
const sections={
  background:{text:"背景",knot:"awaji",colors:["紅","白","紅"]},
  features:{text:"できること",knot:"ume",colors:["瑠璃","藤色","白"]},
  how:{text:"しくみ",knot:"nanohana",colors:["山吹","若草","常磐"]},
  stack:{text:"技術構成",knot:"kame",colors:["常磐","白","若竹"]},
  beta:{text:"ベータ版",knot:"matsu-awaji",colors:["杏色","紅","蘇芳"]},
  license:{text:"ライセンス",knot:"hitotsu",colors:["金","白","金"]}
};
function heading(id,w,theme){
  const s=sections[id], colors=s.colors.map(dye), phone=w<400, full=phone?78:88, tall=full*Math.min(1,(phone?104:140)/lines(s.knot,colors.length,full).wide), k=knot(s.knot,colors,tall,{shadow:theme==="dark"?.5:.22});
  const size=phone?30:36, line=26+full/2, x=w-k.wide/2-(phone?14:26), base=line+k.width*1.5+size*1.45, h=base+size*.32;
  return sheet(w,Math.ceil(h),`${bundle(colors,0,w,line,k.width)}<g transform="translate(${f(x)} ${f(line)})">${k.svg}</g>${letters(s.text,0,base,size,themes[theme].fg).svg}`,s.text);
}
/** しくみ：点の並び → 平行な線 → 立体。形には色がなく、最後に染める。 */
function how(w,theme){
  const t=themes[theme], phone=w<400, colors=kohaku, cols=w>=600?3:1, tall=phone?112:cols===1?130:Math.min(170,w*.2);
  const one=lines("awaji",1,tall), three=lines("awaji",3,tall), cell=w/cols;
  const centre=one.lanes[0].points, every=Math.round(centre.length/26);
  const dots=centre.filter((_,i)=>i%every===0||i===centre.length-1);
  const pics=[
    `<path d="${path(centre)}" fill="none" stroke="${t.rule}" stroke-width="1.5"/>${dots.map(p=>`<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${phone?2.6:3.2}" fill="${t.fg}"/>`).join("")}`,
    three.lanes.map(l=>`<path d="${path(l.points)}" fill="none" stroke="${t.fg}" stroke-width="1.3"/>`).join(""),
    knot("awaji",colors,tall,{shadow:theme==="dark"?.5:.22}).svg];
  const words=[["紐の束の","中心が通る点"],["平行な","1本ずつの線"],["チューブ状の","メッシュ"]];
  let out="";const row=tall+34, wide=three.wide;
  pics.forEach((p,i)=>{
    const cx=cols===3?cell*i+cell/2:wide/2+4, cy=cols===3?tall/2+10:row*i+tall/2+10;
    out+=`<g transform="translate(${f(cx)} ${f(cy)})">${p}</g>`;
    if(cols===3){out+=`<text x="${f(cx)}" y="${f(tall+48)}" font-size="16" text-anchor="middle" fill="${t.fg}">${words[i].join("")}</text>`;
      if(i<2)out+=arrow(cell*(i+1)-12,cy,0,t);}
    else{words[i].forEach((line,n)=>{out+=`<text x="${f(wide+28)}" y="${f(cy-4+n*24)}" font-size="16" fill="${t.fg}">${line}</text>`;});
      if(i<2)out+=arrow(cx,cy+tall/2+5,90,t);}
  });
  return sheet(w,Math.ceil(cols===3?tall+66:row*3-10),out,"しくみ");
}
const arrow=(x,y,turn,t)=>`<path transform="translate(${f(x)} ${f(y)}) rotate(${turn})" d="M0 0H22M16 -5L22 0L16 5" fill="none" stroke="${t.muted}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;


/* ---------- 文章の入る図 ---------- */
/** Width of a line in the reader's own font, taken wide: Japanese is up to a tenth wider on some systems. */
const measure=(s,size)=>[...s].reduce((n,c)=>n+(/[\x20-\x7e]/.test(c)?.6:1.04),0)*size;
/** Fill lines phrase by phrase; "|" marks where a line may break. */
function wrap(text,size,room){
  const out=[""];
  for(const part of text.split("|"))if(out.at(-1)&&measure(out.at(-1)+part,size)>room)out.push(part);else out[out.length-1]+=part;
  return out;
}
const plain=text=>text.replaceAll("|","");
const words=(rows,x,y,size,lead,fill)=>rows.map((r,i)=>`<text x="${f(x)}" y="${f(y+i*lead)}" font-size="${size}" fill="${fill}">${r}</text>`).join("");
const mono='font-family="ui-monospace,SFMono-Regular,SF Mono,Menlo,Consolas,Liberation Mono,monospace"';

/** Rows of a picture, a name and its text. On a phone the name stands beside the picture and the text runs below. */
function rows(items,w,theme,label){
  const t=themes[theme], phone=w<400, side=phone?120:w<500?136:w<700?160:190, size=16, lead=size*1.65, big=phone?22:23;
  let y=4, out="";
  for(const {name,text,code,picture} of items){
    const body=wrap(text,size,phone?w-4:w-side-6), title=(x,at)=>code?`<text x="${x}" y="${f(at)}" font-size="19" font-weight="600" ${mono} fill="${t.fg}">${name}</text>`:letters(name,x,at,big,t.fg).svg;
    const pic=(cx,cy)=>`<g transform="translate(${f(cx)} ${f(cy)})">${picture(theme)}</g>`;
    if(phone){out+=pic(58,y+40)+title(126,y+48)+words(body,0,y+108,size,lead,t.fg);y+=108+(body.length-1)*lead+38;}
    else{const block=30+body.length*lead, h=Math.max(96,block+8), top=y+(h-block)/2;
      out+=pic(Math.max(56,(side-34)/2),y+h/2)+title(side,top+22)+words(body,side,top+30+size*1.25,size,lead,t.fg);y+=h+22;}
  }
  return sheet(w,Math.ceil(y-(phone?22:18)),out,label);
}
const shade=theme=>({shadow:theme==="dark"?.5:.2});
const set=(...names)=>names.map(dye);
const put=(x,y,s)=>`<g transform="translate(${x} ${y})">${s}</g>`;
const arc=(d,theme)=>`<path d="${d}" fill="none" stroke="${themes[theme].muted}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;
/** A cord wound on a spool, as the app shows each cord's colour. */
function spool(x,color,glitter){
  const w=22,h=58;let wound="";
  for(let y=-h/2+3;y<h/2;y+=3)wound+=`M${x} ${f(y)}h${w}`;
  const id="s"+color.slice(1);
  return `<linearGradient id="${id}"><stop stop-color="#000" stop-opacity=".32"/><stop offset=".38" stop-color="#fff" stop-opacity=".34"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient><rect x="${x}" y="${-h/2}" width="${w}" height="${h}" fill="${color}"/><path d="${wound}" stroke="#000" stroke-opacity=".14" stroke-width="1"/>${glitter?`<path fill="#fff" fill-opacity=".9" d="${Array.from({length:22},(_,i)=>`M${f(x+2+(i*7.3)%18)} ${f(-h/2+3+(i*13.7)%52)}h1.6v1.6h-1.6z`).join("")}"/>`:""}<rect x="${x}" y="${-h/2}" width="${w}" height="${h}" fill="url(#${id})"/>`;
}
const features=[
  {name:"色を変える",text:"水引を|1本ずつ|選び、|色見本や|自由な|色で|染められます。|季節の|配色など、|19種類の|プリセットから|まとめて|選ぶことも|できます。",
    picture:theme=>knot("awaji",set("白","白","紅","白","白"),80,shade(theme)).svg},
  {name:"結びと本数を変える",text:"あわじ結びや|梅結びなど|37種類の|結びから|選び、|水引の|本数を|1〜7本に|変えられます。",
    picture:theme=>put(-34,-14,knot("kame",set("常磐"),46,shade(theme)).svg)+put(20,-16,knot("ume",set("瑠璃","藤色","白"),50,shade(theme)).svg)+put(-6,24,knot("nanohana",set("紅","杏色","山吹","杏色","紅"),46,shade(theme)).svg)},
  {name:"立体で見る",text:"回す、|裏返す、|拡大する|操作で、|結びを|いろいろな|向きから|確かめられます。",
    picture:theme=>put(0,-8,knot("ume",set("藤紫","白","藤紫"),68,{...shade(theme),turn:.85}).svg)+arc("M-38 24C-24 42 24 42 38 24M37 34L38 24L28 25",theme)},
  {name:"配色を見比べる",text:"気に入った|配色を|ブックマークに|残し、|並べて|比べられます。",
    picture:theme=>put(-26,0,knot("nanohana",set("紅","白","紅"),52,shade(theme)).svg)+put(32,0,knot("nanohana",set("瑠璃","白","瑠璃"),52,shade(theme)).svg)},
  {name:"自分の色を追加する",text:"絹巻や|ラメ入りと|いった|水引の|種類と|色を|組み合わせて、|自分用の|パレットに|登録できます。|色は|写真からも|取れます。",
    picture:theme=>["紅","金","若竹","瑠璃"].map((n,i)=>spool(-47+i*23.5,dye(n),i===1)).join("")}
];
const fields=[
  {name:"points",code:true,text:"紐の束の|中心が|通る点。|点と|点の間は|曲線で|補間します。",
    picture:theme=>{const {lanes}=lines("awaji",1,76),p=lanes[0].points,n=Math.round(p.length/26);return `<path d="${path(p)}" fill="none" stroke="${themes[theme].rule}" stroke-width="1.5"/>${p.filter((_,i)=>i%n===0).map(q=>`<circle cx="${f(q[0])}" cy="${f(q[1])}" r="2.4" fill="${themes[theme].fg}"/>`).join("")}`;}},
  {name:"visits",code:true,text:"交差を|通る|順番と、|そこで|上（+）と|下（-）の|どちらを|通るか。",
    picture:theme=>{const c=set("紅","白","紅"),b=turn=>`<g transform="rotate(${turn})">${bundle(c,-46,46,0,7)}</g>`, t=themes[theme];
      return `<g>${b(38)}<g transform="rotate(-38)"><rect x="-22" y="-13" width="44" height="26" fill="#000" fill-opacity=".22" filter="url(#near)"/></g>${b(-38)}</g><text x="44" y="-32" font-size="20" font-weight="600" ${mono} fill="${t.fg}">+</text><text x="44" y="44" font-size="20" font-weight="600" ${mono} fill="${t.fg}">-</text>`;}}
];
const making=[
  {name:"",text:"輪や|曲線を|引いて、|紐の|形を|自由に|変える",
    picture:theme=>{const t=themes[theme], d="M-44 22C-10 40 34 18 26 -12C20 -36 -22 -34 -22 -6C-22 22 20 34 46 14";
      return bundlePath(d,set("杏色","紅"),6)+`<path d="M-2 -52L36 -8" stroke="${t.muted}" stroke-width="1.4"/><circle cx="-2" cy="-52" r="4" fill="${t.muted}"/><circle cx="36" cy="-8" r="4" fill="${t.muted}"/><rect x="11" y="-36" width="11" height="11" fill="${theme==="dark"?"#14161c":"#fff"}" stroke="${t.fg}" stroke-width="2"/>`;}},
  {name:"",text:"複数の|部品を|組み合わせて、|1つの|作品に|する",
    picture:theme=>put(-24,8,knot("ume",set("紅","白","紅"),58,shade(theme)).svg)+put(28,-16,knot("ume",set("鴇色","白","鴇色"),42,shade(theme)).svg)+put(32,26,knot("ha",set("常磐","若竹"),40,shade(theme)).svg)}
];
const bundlePath=(d,colors,width)=>`<g fill="none">${colors.map((c,i)=>`<path d="${d}" transform="translate(0 ${(i-(colors.length-1)/2)*0})" stroke="${c}" stroke-width="${width*(colors.length-i)*1.25}" stroke-linecap="butt"/>`).join("")}</g>`;
/** Two statements: beside each other when there is room. */
function beta(w,theme){
  const t=themes[theme], phone=w<600, cell=phone?w:w/2, size=16, side=128;
  let out="";
  making.forEach(({text,picture},i)=>{
    const x=phone?0:cell*i, y=phone?i*124:0, body=wrap(text,size,cell-side-(phone?4:22));
    out+=put(f(x+54),y+62,picture(theme))+words(body,x+side,y+62-(body.length-1)*12.5+5,size,25,t.fg);
  });
  return sheet(w,phone?242:124,out,"形を編集");
}
/** 技術構成：左に領域、右に使っているもの。 */
const stack=[["領域","使っているもの"],["言語","JavaScript|（ES Modules）、|HTML、|CSS、|GLSL"],["3D描画","WebGL2"],["並列処理","Web Worker"],["PWA","Service Worker、|Web App Manifest"],["保存","localStorage"],
  ["テスト","Node.jsの|標準テスト|ランナー、|Chrome |DevTools |Protocolに|よる|ブラウザー|回帰テスト"],["CI","GitHub Actions"],["配信","Cloudflare Pages"]];
function table(w,theme){
  const t=themes[theme], phone=w<400, side=phone?92:w<500?120:180, size=16;
  let y=0,out="";
  stack.forEach(([name,text],i)=>{
    const body=wrap(text,size,w-side-4), h=body.length*24+22, head=i===0;
    out+=(head?words([name],0,y+26,w<500?16:14,24,t.muted)+words(body,side,y+26,w<500?16:14,24,t.muted)
      :`<text x="0" y="${y+28}" font-size="${size}" font-weight="600" fill="${t.fg}">${name}</text>`+words(body,side,y+28,size,24,t.fg))
      +`<path d="M0 ${y+h-.5}H${w}" stroke="${head?t.muted:t.rule}"/>`;
    y+=h;
  });
  return sheet(w,y+2,out,"技術構成");
}
/* ---------- 実際の画面 ---------- */
const photo=async name=>"data:image/jpeg;base64,"+(await readFile(new URL("shots/"+name+".jpg",import.meta.url))).toString("base64");
const shots={};
for(const name of ["knots-pc","knots-phone","color-phone"])for(const theme of Object.keys(themes))shots[name+"-"+theme]=await photo(name+"-"+theme);
function screens(w,theme){
  const t=themes[theme], phone=w<600, gap=phone?14:24, top=54;
  const a=phone?(w-gap)/2:(w-gap)*.776, b=w-gap-a, ha=phone?a*2.164:a*.625, hb=b*2.164, h=Math.min(ha,hb);
  const one=(x,wide,name,text,n)=>`<text x="${f(x)}" y="38" font-size="16" font-weight="600" fill="${t.fg}">${text}</text><clipPath id="c${n}"><rect x="${f(x)}" y="${top}" width="${f(wide)}" height="${f(h)}" rx="${name==="knots-pc"?2:12}"/></clipPath><image clip-path="url(#c${n})" x="${f(x)}" y="${top}" width="${f(wide)}" height="${f(h)}" preserveAspectRatio="xMidYMin slice" href="${shots[name+"-"+theme]}"/><rect x="${f(x+.5)}" y="${top+.5}" width="${f(wide-1)}" height="${f(h-1)}" rx="${name==="knots-pc"?2:12}" fill="none" stroke="${t.rule}"/>`;
  return sheet(w,Math.ceil(top+h+1),one(0,a,phone?"knots-phone":"knots-pc","結び一覧",0)+one(a+gap,b,"color-phone","スマホの画面",1),"画面");
}
/** 録画の上に付けるアドレス欄。幅に合わせて伸び、字は縮まない。 */
function bar(w,theme){
  const t=themes[theme], ground=theme==="dark"?"#22252c":"#e6e8eb";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="38"><title>アドレス欄</title><style>${font}</style><rect width="100%" height="42" rx="2" fill="${ground}"/><text x="14" y="24" font-size="13" fill="${t.fg}">mizuhiki-koubou-3a4f4129.pages.dev</text></svg>\n`;
}
/* ---------- 小見出しとボタン ---------- */
const subs={data:"結びをデータで持つ",light:"データを軽くする",color:"色を形から切り離す",draw:"3Dで描く",offline:"保存とオフライン"};
function sub(text,theme){const l=letters(text,0,42,25,themes[theme].fg);return sheet(Math.ceil(l.length)+4,52,l.svg,text);}
const buttons={open:{text:"ユイゾメを開く",href:"https://mizuhiki-koubou-3a4f4129.pages.dev/product/",strong:true},license:{text:"MIT License",href:"LICENSE"},fonts:{text:"product/fonts/",href:"product/fonts/"}};
function button({text,strong},w,theme){
  const t=themes[theme], h=strong?56:46, dark=theme==="dark", fill=strong?(dark?"#fbfcfd":"#14161c"):"none", ink=strong?(dark?"#14161c":"#ffffff"):t.fg, size=strong?21:16;
  const label=strong?letters(text,0,0,size,ink):null, long=strong?label.length:measure(text,size)*.93, wide=w??Math.ceil(long+(strong?96:76)), x=(wide-long-26)/2;
  return sheet(wide+(strong?0:10),h+(strong?0:10),`<rect x=".75" y=".75" width="${wide-1.5}" height="${h-1.5}" rx="2" fill="${fill}" stroke="${strong?fill:t.muted}" stroke-width="1.5"/>${strong?put(f(x),h/2+7.5,label.svg):`<text x="${f(x)}" y="${h/2+5.5}" font-size="${size}" font-weight="600" fill="${ink}">${text}</text>`}<path transform="translate(${f(x+long+13)} ${h/2-6})" d="M1 11L11 1M3 1H11V9" fill="none" stroke="${ink}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`,text);
}

/* ---------- 書き出し ---------- */
const all=draw=>({widths:tiers,draw}), one=draw=>({widths:{wide:838},draw});
const list=items=>items.map(i=>(i.name?i.name+"："+plain(i.text):plain(i.text))).join(" ／ ");
const figures={
  title:{...all(title),alt:"ユイゾメ"},
  "b-open":{widths:{narrow:324,wide:null},draw:(w,theme)=>button(buttons.open,w,theme),alt:buttons.open.text,href:buttons.open.href},
  bar:{...one(bar),decorative:true},
  screens:{...all(screens),alt:"結び一覧：結びの型が、いまの配色で並ぶ一覧。スマホの画面：スマホで、上に結び、下に色見本を表示した画面"},
  features:{...all((w,theme)=>rows(features,w,theme,"できること")),alt:list(features)},
  how:{...all(how),alt:"紐の束の中心が通る点から、平行な1本ずつの線へ広げ、チューブ状のメッシュにするまでの3段階を、あわじ結びで示した図"},
  fields:{...all((w,theme)=>rows(fields,w,theme,"pointsとvisits")),alt:list(fields)},
  stack:{...all(table),alt:stack.slice(1).map(([a,b])=>a+"："+plain(b)).join(" ／ ")},
  beta:{...all(beta),alt:list(making)},
  "b-license":{...one((w,theme)=>button(buttons.license,null,theme)),alt:buttons.license.text,href:buttons.license.href},
  "b-fonts":{...one((w,theme)=>button(buttons.fonts,null,theme)),alt:buttons.fonts.text,href:buttons.fonts.href},
  ...Object.fromEntries(Object.entries(sections).map(([id,s])=>["h-"+id,{...all((w,theme)=>heading(id,w,theme)),alt:s.text}])),
  ...Object.fromEntries(Object.entries(subs).map(([id,text])=>["s-"+id,{...one((w,theme)=>sub(text,theme)),alt:text}]))
};
const [out="assets/readme",...only]=process.argv.slice(2);
await mkdir(root+out,{recursive:true});
for(const [name,{widths,draw}] of Object.entries(figures))if(!only.length||only.includes(name))
  for(const [tier,w] of Object.entries(widths))for(const theme of Object.keys(themes))
    await writeFile(`${root}${out}/${name}${tier==="wide"?"":"-"+tier}-${theme}.svg`,draw(w,theme));
// 図に入れた文が、文章だけの版（README-text.md）とずれていないかを確かめる
const source=(await readFile(root+"README-text.md","utf8")).replaceAll("`","");
for(const text of [...features,...fields,...making].map(i=>plain(i.text)).concat(stack.map(r=>plain(r[1])),Object.values(sections).map(s=>s.text),Object.values(subs)))
  if(!source.includes(text))throw new Error("README-text.md にない文です: "+text);
const config={minViewport:320,textLinks:false,figures:Object.fromEntries(Object.entries(figures).map(([name,{alt,href,decorative}])=>[name,{...(alt?{alt}:{}),...(href?{href}:{}),...(decorative?{decorative}:{})}]))};
config.figures.demo={alt:"ユイゾメの操作。紅・白・紅の3本のあわじ結びの真ん中を金に染め、プリセットの「朝顔」で全体を青に替え、結び一覧から梅結びを選び、回して見る",borrow:"stretch"};
if(!process.argv[2])await writeFile(root+"github-readme-svg.config.json",JSON.stringify(config,null,2)+"\n");
