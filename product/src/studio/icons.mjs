// Line icons of the colour screen. Decorative: every control also has a text or accessible name.
const paths={
  more:"M5 12h.01M12 12h.01M19 12h.01", close:"M6 6l12 12M18 6 6 18", plus:"M12 6v12M6 12h12", minus:"M6 12h12",
  notes:"M4 4.500h6.500v6.500H4zM13.500 4.500H20v6.500h-6.500zM4 14h6.500v5.500H4zM13.500 14H20v5.500h-6.500z",
  turn:"M9 16.700C6 16.200 4 14.800 4 13c0-2.200 3.600-4 8-4s8 1.800 8 4c0 1.900-2.600 3.400-6 3.900M11.500 14 9 16.700l2.800 2.500",
  flip:"M12 4v16M8.500 7.500 4 17h4.500zM15.500 7.500 20 17h-4.500z", zoom:"M10.500 5a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11zM15 15l4.500 4.500M10.500 8v5M8 10.500h5",
  all:"M6 4v16M10 4v16M14 4v16M18 4v16", left:"m10 7-5 5 5 5M5 12h14", right:"m14 7 5 5-5 5M19 12H5",
  grade:"M4.500 5v14M8.300 7v10M12 9v6M15.700 10.500v3M19.500 11.700v.6", undo:"M9 7 4 12l5 5M4 12h11a4 4 0 0 1 0 8h-2", redo:"m15 7 5 5-5 5M20 12H9a4 4 0 0 0 0 8h2",
  layers:"M4 7.500 12 4l8 3.500-8 3.500zM4 12l8 3.500 8-3.500M4 16.500 12 20l8-3.500",
  shape:"M4 17C5 9 9 6 12 6s7 3 8 11M10.500 4.500h3v3h-3zM2.500 17h3v3h-3zM18.500 17h3v3h-3z",
  image:"M4 5h16v14H4zM4 16l4.500-4.500L13 16l2.500-2.500L20 18M15.500 9.500h.01", list:"M4 7h4M4 12h4M4 17h4M12 7h8M12 12h8M12 17h8",
  download:"M12 4v11M7.500 10.500 12 15l4.500-4.500M5 19.500h14", folder:"M3.500 18.500V6h6l2 2.500h9v10z", info:"M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM12 11v5.500M12 7.500h.01",
  install:"M7 3.500h10v17H7zM12 8v6M9.500 11.500 12 14l2.500-2.500", refresh:"M20 6v5h-5M4 18v-5h5M5.500 9a7 7 0 0 1 13-1.500L20 11M4 13l1.500 3.500a7 7 0 0 0 13-1.500"
};
export function icon(name){
  const space="http://www.w3.org/2000/svg", svg=document.createElementNS(space,"svg"), line=document.createElementNS(space,"path");
  svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");svg.classList.add("icon");
  line.setAttribute("d",paths[name]);svg.append(line);
  return svg;
}
export const applyIcons=()=>{for(const node of document.querySelectorAll("[data-icon]"))node.replaceChildren(icon(node.dataset.icon));};
