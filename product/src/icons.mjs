// One family of line icons for both screens: a 24 grid, one weight, round ends like a cord's.
// A part is a path, or [path, {o: opacity, w: weight, f: filled, cut: square ends}]. A line that passes under another
// is broken, as in a knot diagram; a faint part is what the action leaves alone.
const faint=d=>[d,{o:.34}], dot=(x,y,r=1.15)=>[`M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0`,{f:true}];
const node=(x,y,r=1.75)=>`M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0`;
const bar=(x,h,o)=>[`M${x} ${12-h}v${2*h}`,{w:2.5,o,cut:true}];
const paths={
  /* 水引 */
  knot:[["M3 4.6C3.2 4.9 3.8 5.9 4.2 6.5C4.6 7.1 5.1 7.6 5.6 8.2C6.1 8.8 6.9 9.5 7.1 9.8M10 12.6C10.2 12.9 10.9 13.8 11.4 14.3C12 14.8 12.6 15.4 13.2 15.6C13.8 15.9 14.6 15.9 14.9 16M18.9 14.5C19.1 13.9 20.2 11.9 20 10.8C19.9 9.6 19 8.1 18.1 7.4C17.1 6.7 15 6.6 14.3 6.5C13.6 6.3 13.9 6.6 13.9 6.6M10.8 9C10.6 9.2 9.9 9.9 9.5 10.3C9.1 10.7 8.7 11.1 8.4 11.6C8 12.1 7.7 12.9 7.5 13.2C7.4 13.5 7.4 13.5 7.4 13.6M8 17.7C8.5 18 10 19.2 11.1 19.3C12.2 19.5 13.6 19.3 14.6 18.8C15.5 18.3 16.6 17.2 16.9 16.2C17.2 15.3 16.5 13.7 16.5 13.2M13.8 9.7C13.5 9.3 12.7 8.2 12 7.7C11.4 7.1 10.5 6.6 9.7 6.5C8.9 6.3 7.5 6.7 7.1 6.8M4.3 9.5C4.3 10 3.9 11.9 4.2 13C4.6 14 5.5 15.1 6.4 15.6C7.4 16.1 9.4 15.8 10 15.9M13.4 13.3C13.6 13.1 14.2 12.4 14.6 12C15 11.6 15.5 11.2 15.9 10.7C16.3 10.3 17 9.7 17.2 9.5M19.8 6.5C19.9 6.3 20.1 6 20.3 5.7C20.5 5.4 20.7 5.1 20.8 4.9C20.9 4.7 21 4.6 21 4.6",{w:1.35}]],
  all:["M6 4v12.500M10 4v12.500M14 4v12.500M18 4v12.500M5 20h14"],
  single:[faint("M6 4v12.500M14 4v12.500M18 4v12.500"),"M10 4v12.500M8.500 20h3"],
  cords:["M4.500 4.500c8 1.500 2.500 13.500 10.500 15M9 4.500c8 1.500 2.500 13.500 10.500 15"],
  loop:[node(12,12,7.5)],
  leaf:["M12 3.500c5.500 5 5.500 12 0 17c-5.500-5-5.500-12 0-17z"],
  /* 色 */
  color:["M12 3.500c3.500 4.400 6 7.500 6 10.400a6 6 0 0 1-12 0c0-2.900 2.500-6 6-10.400z","M9 14.200a3 3 0 0 0 2.700 2.900"],
  left:["M18.500 5v14M14.500 12H4.500M8.500 8l-4 4 4 4"], right:["M5.500 5v14M9.500 12h10M15.500 8l4 4-4 4"],
  grade:[bar(4.5,6.5,1),bar(8.25,6.5,.74),bar(12,6.5,.5),bar(15.75,6.5,.3),bar(19.5,6.5,.16)],
  swatches:["M4 5h4.500v4.500H4zM4 14.500h4.500V19H4zM12 7.250h8M12 16.750h8"],
  layers:["M4 8.500 12 4.500l8 4-8 4z",faint("M4 12.250l8 4 8-4"),faint("M4 16l8 4 8-4")],
  /* 見る */
  turn:["M8.500 17.100C5.700 16.400 4 14.900 4 13.200c0-2.500 3.600-4.500 8-4.500s8 2 8 4.500-3.400 4.400-7.700 4.500","M15 15l-3 2.700 3 2.700",faint("M12 3v3.500")],
  flip:["M12 3.500v17","M8.500 7.500v9.500H3.800z",["M15.500 7.500v9.500h4.700z",{o:.34}]],
  zoom:[node(10.75,10.75,6.25),"M15.400 15.400l4.600 4.600M10.750 8.250v5M8.250 10.750h5"],
  tight:["M4 9.500c4.500 0 6.500 5 16 5M4 14.500c9.500 0 11.500-5 16-5","M12 3v3.500M10 5l2 2 2-2M12 21v-3.500M10 19l2-2 2 2"],
  camera:["M4 8h3.500l1.500-2.500h6L16.500 8H20v10.500H4z",node(12,13,3)],
  fit:["M4 8.500V4h4.500M15.500 4H20v4.500M20 15.500V20h-4.500M8.500 20H4v-4.500",[node(12,12,2.75)]],
  eye:["M2.750 12C5 8 8.200 6 12 6s7 2 9.250 6C19 16 15.800 18 12 18s-7-2-9.250-6z",node(12,12,2.75)],
  /* 形 */
  shape:["M6 17.500C6 10 10 8.500 18 6.500",faint("M6 17.500V8M18 6.500h-8"),node(6,19.25),node(18.25,5),dot(6,7),dot(9,6.5)],
  bend:["M3.500 19C8 19 8.500 9 12 9s4 10 8.500 10",dot(12,9,1.9),"M12 5.500v-3M10 4l2-2 2 2"],
  nodes:["M4.500 17.500C6 9.500 18 9.500 19.500 17.500",faint("M5 7.500h14"),[ "M10 5.500h4v4h-4z"],dot(4.5,7.5),dot(19.5,7.5)],
  pen:["M4.500 19.500l1.200-4.700L16.200 4.300l3.500 3.500L9.200 18.300z","M13.700 6.800l3.500 3.500"],
  rotate:["M19.500 12.500A7.500 7.500 0 1 1 16.500 6","M17.500 2.500l-.500 4-4-.500"],
  scale:["M4 11v9h9M20 13V4h-9","M4.500 19.500l6-6M19.500 4.500l-6 6"],
  move:["M12 3.500v17M3.500 12h17M9.500 6 12 3.500 14.500 6M9.500 18l2.500 2.500 2.500-2.500M6 9.500 3.500 12 6 14.500M18 9.500l2.500 2.500-2.500 2.500"],
  crossing:["M4.500 19.500l15-15","M4.500 4.500l5 5M14.500 14.500l5 5"],
  sharp:["M4 18.500 12 5.500l8 13"], standard:["M4 18.500c4.500-1 5-12 8-12s3.500 11 8 12"], smooth:["M4 18.500c1-14 15-14 16 0"],
  corner:["M4 18.500 12 7l8 11.500",dot(12,7,2)], round:["M4 18.500C6.500 3.300 17.500 3.300 20 18.500",dot(12,7,2)],
  touch:[node(7.75,12,4.25),node(16.25,12,4.25)], along:["M3.500 9.500c5-6 12 5 17-1","M3.500 14.500c5-6 12 5 17-1"],
  link:["M10 13.800a4 4 0 0 0 5.700.200l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10.200a4 4 0 0 0-5.700-.200l-3 3a4 4 0 0 0 5.700 5.700l1-1"],
  unlink:["M15.500 14l3.200-3a4 4 0 0 0-5.700-5.700l-1 1M8.500 10l-3.200 3a4 4 0 0 0 5.700 5.700l1-1M4 4l16 16"],
  lock:["M6 10.500h12V20H6zM8.500 10.500V7.500a3.500 3.500 0 0 1 7 0v3"],
  /* 作品 */
  notes:["M6.500 4h11v16L12 16l-5.500 4z"], variants:["M4 6h7v12H4z",faint("M14 6h6v12h-6z"),"M7.500 10.500v3M6 12h3"],
  pair:["M4 6h7v12H4zM13 6h7v12h-7z"], first:["M4 6h7v12H4z",faint("M13 6h7v12h-7z")], second:[faint("M4 6h7v12H4z"),"M13 6h7v12h-7z"],
  undo:["M8.500 6 4 10.500 8.500 15M4.500 10.500H15a4.500 4.500 0 0 1 0 9h-3"], redo:["M15.500 6l4.500 4.500-4.500 4.500M19.500 10.500H9a4.500 4.500 0 0 0 0 9h3"],
  image:["M4 5h16v14H4zM4 16l4.500-4.500 4.500 4.500 2.500-2.500L20 18",dot(15.5,9)], folder:["M3.500 18.500V6h6l2 2.500h9v10z"],
  download:["M12 4v11M7.500 10.500 12 15l4.500-4.500M4.500 19.500h15"], pencil:["M4.500 19.500l1.200-4.700L16.200 4.300l3.500 3.500L9.200 18.300z"],
  copy:["M8.500 8.500h11v11h-11zM5.500 15.500h-1v-11h11v1"], trash:["M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13M10.500 11v5M13.500 11v5"],
  /* 道具 */
  more:[dot(5.5,12,1.35),dot(12,12,1.35),dot(18.5,12,1.35)], close:["M6.500 6.500l11 11M17.500 6.500l-11 11"],
  plus:["M12 5.500v13M5.500 12h13"], dash:["M5.500 12h13"], check:["M5 12.500l4.500 4.500L19 7"], prev:["M14.500 6l-6 6 6 6"], next:["M9.500 6l6 6-6 6"],
  sliders:["M4 7.500h8.500M17 7.500h3M4 16.500h3M11.500 16.500H20",node(14.75,7.5,2.1),node(9.25,16.5,2.1)],
  refresh:["M19.500 5v5h-5M4.500 19v-5h5","M18.800 10A7.300 7.300 0 0 0 5.500 8.700M5.200 14a7.300 7.300 0 0 0 13.300 1.300"],
  install:["M7 3.500h10v17H7zM12 7.500v6.500M9.500 11.500 12 14l2.500-2.500"], keyboard:["M3 7h18v10.500H3zM8 14.500h8",dot(7,10.500,.8),dot(10.3,10.500,.8),dot(13.6,10.500,.8),dot(17,10.500,.8)],
  guide:["M12 7C10 5.500 7 5 3.500 5v13.500c3.500 0 6.500.500 8.500 2 2-1.500 5-2 8.500-2V5C17 5 14 5.500 12 7zM12 7v13.500"],
  info:[node(12,12,8.5),"M12 11.250v5",dot(12,8,1)], warn:["M12 4.500 20.500 19.500h-17zM12 10.500v4",dot(12,17,.9)]
};
const space="http://www.w3.org/2000/svg";
/** @param {string} name */
export function icon(name){
  const svg=document.createElementNS(space,"svg");
  svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");svg.setAttribute("focusable","false");
  svg.classList.add("icon","icon-"+name);
  for(const part of paths[name]??paths.dash){
    const [d,{o,w,f,cut}={}]=Array.isArray(part)?part:[part], line=document.createElementNS(space,"path");
    line.setAttribute("d",d);
    if(o)line.setAttribute("opacity",o);
    if(w)line.style.strokeWidth=w;
    if(cut)line.style.strokeLinecap="butt";
    if(f){line.style.fill="currentColor";line.style.stroke="none";}
    svg.append(line);
  }
  return svg;
}
/** Puts the drawing in front of the words of every [data-icon]. The words stay as the accessible name. */
export function applyIcons(root=document){
  for(const holder of root.querySelectorAll("[data-icon]")){
    if(holder.querySelector(":scope > svg.icon"))continue;
    const words=holder.textContent.trim();
    holder.replaceChildren(icon(holder.dataset.icon));
    if(words){
      const label=document.createElement("span");
      label.className="icon-label";label.textContent=words;
      holder.append(label);
    }
  }
}
export const iconNames=Object.keys(paths);
