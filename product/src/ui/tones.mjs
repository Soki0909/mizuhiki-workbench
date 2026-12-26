// The sixty colours of the colour screen, for the panels of the shape editor.
import {swatches,isMetal} from "../studio/swatches.mjs";
import {button,el} from "./dom.mjs";

const columns=12;
/** One tab stop; arrow keys move over the grid. `colors`: what the selected cords have now. */
export function toneGrid(colors,onPick){
  const grid=el("div","","tones");
  grid.setAttribute("role","group");
  grid.setAttribute("aria-label","色見本");
  const only=colors.size===1?[...colors][0]:null;
  const cells=swatches.map(({name,reading,hex})=>{
    const cell=button("",()=>onPick(hex),{name:name+"を適用",title:name+"（"+reading+"）",active:hex===only,key:"tone-"+hex.slice(1),
      className:"tone"+(isMetal(hex)?" metal":"")});
    cell.style.setProperty("--c",hex);
    cell.tabIndex=-1;
    return cell;
  });
  (cells.find(cell=>cell.getAttribute("aria-pressed")==="true")??cells[0]).tabIndex=0;
  grid.append(...cells);
  grid.addEventListener("keydown",e=>{
    const i=cells.indexOf(e.target), step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns}[e.key];
    if(i<0||!step)return;
    e.preventDefault();e.stopPropagation();
    const next=cells[i+step];
    if(!next)return;
    cells[i].tabIndex=-1;next.tabIndex=0;next.focus();
  });
  return grid;
}
