const paths={
  folder:"M3 17V6h6l2 3h10v8M3 17l2-6h16l-2 6H3",
  download:"M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4",
  pencil:"m4 20 1-5L16 4l4 4L9 19l-5 1m9-13 4 4",
  undo:"m9 6-5 5 5 5M4 11h10a5 5 0 0 1 5 5",
  redo:"m15 6 5 5-5 5m5-5H10a5 5 0 0 0-5 5",
  more:"M5 12h.1m6.85 0h.1m6.85 0h.1",
  refresh:"M20 7v5h-5M4 17v-5h5m-5 0a8 8 0 0 1 14-5l2 5M4 12l2 5a8 8 0 0 0 14-5",
  bookmark:"M6 20V4h12v16l-6-4z",
  expand:"M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5",
  move:"M12 3v18M3 12h18m-12-6 3-3 3 3m-6 12 3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3",
  crossing:"M4 4l16 16M4 20l5-5m6-6 5-5",
  rotate:"M20 11a8 8 0 1 0-2 6m2-11v5h-5",
  bend:"M4 18V9a5 5 0 0 1 5-5h2m-3 3 3-3-3-3M4 18h15",
  loop:"M11 4a8 8 0 1 0 8 8m0-10v6m-3-3h6",
  pen:"m4 20 4-8 8-8 4 4-8 8-8 4m4-8 4 4m0-8 4 4",
  scale:"M4 20l16-16m-8 0h8v8M4 12v8h8",
  lock:"M6 10h12v10H6zM9 10V7a3 3 0 0 1 6 0v3m-3 4v2",
  color:"M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-4 1 1 0 0 1 1-2h3a3 3 0 0 0 3-3 9 9 0 0 0-9-9m-5 9h.1M9 7h.1m5 0h.1m3 4h.1",
  close:"m6 6 12 12M18 6 6 18",
  cords:"M5 4c10 3-1 13 9 16M10 4c10 3-1 13 9 16",
  layers:"m3 9 9-5 9 5-9 5zm0 4 9 5 9-5m-18 4 9 5 9-5",
  check:"M8 12l3 3 5-6m-10-4h12v15H6z",
  ruler:"m3 16 13-13 5 5L8 21zm10-10 2 2m-5 1 2 2m-5 1 2 2m-5 1 2 2"
};

export function applyIcons(){
  for(const node of document.querySelectorAll("[data-icon]")){
    const namespace="http://www.w3.org/2000/svg";
    const icon=document.createElementNS(namespace,"svg");
    icon.setAttribute("viewBox","0 0 24 24");
    icon.setAttribute("aria-hidden","true");
    icon.setAttribute("focusable","false");
    const line=document.createElementNS(namespace,"path");
    line.setAttribute("d",paths[node.dataset.icon]);
    const label=document.createElement("span");
    label.className="icon-label";
    label.textContent=node.textContent;
    icon.append(line);
    node.replaceChildren(icon,label);
  }
}
