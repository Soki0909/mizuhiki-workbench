// 手持ちの水引：登録した色を並べる欄と、登録・編集のシート。写真から取る色もこの端末の中だけで計算する。
import {swatches} from "./swatches.mjs";
import {kinds,makeCord,parseCord,nameOf,dress} from "./thread.mjs";
import {newId,maxMine,maxName} from "./store.mjs";
import {loadShape} from "./shapes.mjs";
import {drawKnot} from "./picture.mjs";
import {icon} from "../icons.mjs";
import {isMetal} from "./swatches.mjs";

const $=id=>document.getElementById(id);
const el=(tag,className="",text="")=>{const n=document.createElement(tag);if(className)n.className=className;if(text)n.textContent=text;return n;};

/**
 * `list()`: the cords kept now. `store(change)`: change the kept list, returns whether it was saved.
 * `apply(cord,from)`: colour the chosen cords. `preview(cord|null)`: try it. `say`: a message. `night()`: dark ground.
 */
export function createMine({list,store,apply,preview,say,fail,night}){
  const panel=$("mine"), sheet=$("mine-sheet"), form=$("mine-form"), sample=$("mine-sample");
  let editing=null, draft={base:"#d7123f",kind:"silk",second:"#fbfaf6"}, slot="base", photo=null;

  /* ---------- 配色の欄 ---------- */
  function strip(cord){const i=el("i","thread");dress(i,cord);return i;}
  function render(current=null){
    const items=list();
    panel.replaceChildren(...items.map(item=>{
      const b=el("button","held"), name=item.name||nameOf(item.cord);
      b.append(strip(item.cord),el("span","",name));b.title=name;
      b.dataset.cord=item.cord;b.setAttribute("aria-pressed",String(item.cord===current));
      b.onclick=()=>apply(item.cord,b);
      b.onpointerenter=e=>{if(e.pointerType==="mouse")preview(item.cord);};
      b.onpointerleave=e=>{if(e.pointerType==="mouse")preview(null);};
      return b;
    }));
    const more=el("button","held add");
    more.append(icon(items.length?"pencil":"plus"),el("span","",items.length?"登録・編集":"登録する"));
    more.onclick=()=>open();
    panel.append(more);
    if(!items.length)panel.append(el("p","","持っている水引を登録すると、ここから選んで試せます。"));
  }

  /* ---------- 登録のシート ---------- */
  const cord=()=>makeCord(draft);
  async function drawSample(){
    const count=3, shape=await loadShape("awaji",count), chosen=cord();
    if(sheet.open)drawKnot(sample,shape,Array(count).fill(chosen),{night:night()});
  }
  function refresh(){
    const {two,note}=kinds.find(k=>k.key===draft.kind);
    if(!two)slot="base";
    for(const input of form.querySelectorAll("[name=mine-kind]"))input.checked=input.value===draft.kind;
    $("mine-note").textContent=note;
    $("mine-slots").hidden=!two;
    $("mine-slots").replaceChildren(...["base","second"].map((key,i)=>{
      const b=el("button","quiet"), dot=el("i");b.type="button";
      dot.style.setProperty("--c",draft[key]);b.append(dot,two?.[i]??"");
      b.setAttribute("aria-pressed",String(slot===key));
      b.onclick=()=>{slot=key;refresh();$("mine-slots").children[i].focus();};
      return b;
    }));
    let on=null;
    for(const b of $("mine-tones").children){const same=b.dataset.color===draft[slot];b.setAttribute("aria-checked",String(same));b.tabIndex=-1;if(same)on=b;}
    (on??$("mine-tones").firstElementChild).tabIndex=0;
    $("mine-color").value=draft[slot];
    $("mine-name").placeholder=nameOf(cord());
    const items=list();
    $("mine-list").hidden=!items.length;
    $("mine-list").replaceChildren(...items.map(item=>{
      const li=el("li"), b=el("button","held"), name=item.name||nameOf(item.cord);
      b.type="button";b.append(strip(item.cord),el("span","",name));
      b.setAttribute("aria-pressed",String(editing===item.id));b.setAttribute("aria-label",name+"を編集");
      b.onclick=()=>{edit(editing===item.id?null:item);$("mine-list").querySelectorAll("button")[items.indexOf(item)].focus();};
      li.append(b);return li;
    }));
    $("mine-remove").hidden=!editing;$("mine-save").textContent=editing?"保存":"登録";
    drawSample().catch(fail);
  }
  function edit(item){
    editing=item?.id??null;slot="base";
    if(item){const p=parseCord(item.cord);draft={...p,second:p.second??"#fbfaf6"};}
    $("mine-name").value=item?.name??"";
    closePhoto();refresh();
  }
  function open(){edit(null);sheet.showModal();refresh();}
  function setColor(color){draft[slot]=color;refresh();}

  form.addEventListener("submit",e=>{
    e.preventDefault();
    const name=[...$("mine-name").value.trim()].slice(0,maxName).join(""), made=cord(), id=editing;
    if(!id&&list().some(i=>i.cord===made&&i.name===name)){say("同じ水引をもう登録してあります。");return;}
    if(!id&&list().length>=maxMine){say("登録できるのは"+maxMine+"件までです。");return;}
    const saved=store(mine=>id?mine.map(i=>i.id===id?{...i,cord:made,name}:i):[...mine,{id:newId(),cord:made,name}]);
    if(!saved)return;
    say((name||nameOf(made))+(id?"を保存しました。":"を登録しました。"));
    edit(null);
  });
  $("mine-remove").onclick=()=>{
    const at=list().findIndex(i=>i.id===editing), item=list()[at];
    if(!item||!store(mine=>mine.filter(i=>i.id!==item.id)))return;
    edit(null);$("mine-name").focus({preventScroll:true});
    say((item.name||nameOf(item.cord))+"を外しました。",{action:"取り消す",run:()=>{store(mine=>mine.some(i=>i.id===item.id)?mine:mine.toSpliced(at,0,item));refresh();}});
  };
  $("mine-kinds").append(...kinds.map(({key,label})=>{
    const box=el("label"), input=el("input"), face=el("span","kind");
    input.type="radio";input.name="mine-kind";input.value=key;
    input.onchange=()=>{draft.kind=key;refresh();};
    const look=strip(makeCord({base:"#b5344f",kind:key,second:"#ddd0ab"}));
    face.append(look,label);box.append(input,face);
    return box;
  }));
  $("mine-tones").append(...swatches.map(({name,hex})=>{
    const b=el("button","tone"+(isMetal(hex)?" metal":""));
    b.type="button";b.dataset.color=hex;b.style.setProperty("--c",hex);b.title=name;
    b.setAttribute("role","radio");b.setAttribute("aria-label",name);
    b.onclick=()=>setColor(hex);
    return b;
  }));
  $("mine-tones").addEventListener("keydown",e=>{
    const cells=[...$("mine-tones").children], to=cells[cells.indexOf(e.target)+({ArrowLeft:-1,ArrowRight:1,ArrowUp:-12,ArrowDown:12}[e.key]??NaN)];
    if(!to)return;
    e.preventDefault();setColor(to.dataset.color);to.focus();
  });
  $("mine-color").oninput=e=>setColor(e.target.value.toLowerCase());

  /* ---------- 写真から色を取る ---------- */
  const picture=$("mine-picture");
  function closePhoto(){photo=null;$("mine-photo-view").hidden=true;$("mine-tones").hidden=false;$("mine-file").value="";}
  $("mine-photo").onclick=()=>$("mine-file").click();
  $("mine-file").onchange=async()=>{
    const [file]=$("mine-file").files;
    if(!file)return;
    try{
      const image=await createImageBitmap(file), scale=Math.min(1,900/Math.max(image.width,image.height));
      picture.width=Math.max(1,Math.round(image.width*scale));picture.height=Math.max(1,Math.round(image.height*scale));
      photo=picture.getContext("2d",{willReadFrequently:true});
      photo.drawImage(image,0,0,picture.width,picture.height);image.close();
      $("mine-tones").hidden=true;$("mine-photo-view").hidden=false;$("mine-mark").hidden=true;
      // A finger on the picture picks a colour, so nobody should have to scroll past it to register.
      $("mine-save").scrollIntoView({block:"end"});
    }catch{closePhoto();say("この写真を開けませんでした。");}
  };
  $("mine-photo-close").onclick=()=>{closePhoto();$("mine-photo").focus();};
  function pick(e){
    if(!photo)return;
    const box=picture.getBoundingClientRect(), x=(e.clientX-box.left)/box.width, y=(e.clientY-box.top)/box.height;
    if(x<0||x>=1||y<0||y>=1)return;
    // The middle of a small patch, sorted by lightness, passes over the gleam and the grooves between threads.
    const size=9, {data}=photo.getImageData(Math.round(x*picture.width)-4,Math.round(y*picture.height)-4,size,size), dots=[];
    for(let i=0;i<data.length;i+=4)if(data[i+3])dots.push([data[i],data[i+1],data[i+2]]);
    if(!dots.length)return;
    dots.sort((a,b)=>a[0]+a[1]+a[2]-b[0]-b[1]-b[2]);
    const part=dots.slice(Math.floor(dots.length*.3),Math.ceil(dots.length*.8)), mean=[0,1,2].map(k=>Math.round(part.reduce((s,d)=>s+d[k],0)/part.length));
    const color="#"+mean.map(v=>v.toString(16).padStart(2,"0")).join(""), mark=$("mine-mark");
    mark.hidden=false;mark.style.left=x*100+"%";mark.style.top=y*100+"%";mark.style.setProperty("--c",color);
    setColor(color);
  }
  picture.onpointerdown=e=>{picture.setPointerCapture(e.pointerId);pick(e);};
  picture.onpointermove=e=>{if(picture.hasPointerCapture(e.pointerId))pick(e);};
  return {render,open};
}
