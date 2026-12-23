const paths={
  mark:"M12 3 21 12 12 21 3 12zM12 8.5 15.5 12 12 15.5 8.5 12z",
  plus:"M12 5v14M5 12h14",
  folder:"M3 18V6h6l2 2.5h10V18zM3 10h18",
  download:"M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19h14",
  pencil:"m4 20 1-4.5L16 4.5 19.5 8 8.5 19zM13.5 7l3.5 3.5",
  undo:"M9 7 4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2",
  redo:"m15 7 5 5-5 5m5-5H10a5 5 0 0 0 0 10h2",
  more:"M5 12h.01M12 12h.01M19 12h.01",
  refresh:"M20 6v5h-5M4 18v-5h5M5.5 9a7 7 0 0 1 13-1.5L20 11M4 13l1.5 3.5a7 7 0 0 0 13-1.5",
  variants:"M4 5h7v7H4zM13 12h7v7h-7zM14 5h6M17 2v6M4 15h6",
  expand:"M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5",
  fit:"M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5M9 9h6v6H9z",
  eye:"M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  move:"M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3",
  crossing:"M5 5l14 14M5 19l5-5m4-4 5-5",
  rotate:"M19.5 12A7.5 7.5 0 1 1 17 6.4M19.5 3.5v4h-4",
  bend:"M4 19c0-8 4-14 12-14M12 3l4 2-2 4M4 19h4",
  loop:"M12 4.5a7.5 7.5 0 1 0 7.5 7.5",
  pen:"M4 20l3.5-1L19 7.5 16.5 5 5 16.5zM14.5 7 17 9.5",
  scale:"M4 20 20 4M13 4h7v7M4 13v7h7",
  lock:"M6 10.5h12V20H6zM8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3",
  color:"M12 3.5c3.5 4.4 6 7.7 6 10.5a6 6 0 0 1-12 0c0-2.8 2.5-6.1 6-10.5z",
  close:"M6.5 6.5l11 11M17.5 6.5l-11 11",
  prev:"M14.5 6 8.5 12l6 6",
  next:"M9.5 6l6 6-6 6",
  cords:"M5 4c10 3-1 13 9 16M10 4c10 3-1 13 9 16",
  layers:"M12 4 3 9l9 5 9-5zM3 13.5l9 5 9-5",
  sliders:"M4 7h9m4 0h3M4 17h3m4 0h9M15 4.5v5M9 14.5v5",
  check:"M5 12.5l4.5 4.5L19 7",
  ruler:"M3 16 16 3l5 5L8 21zM12 7l2 2M9 10l2 2M6 13l2 2",
  trash:"M4.5 7h15M10 7V4.5h4V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5",
  copy:"M8 8h11v11H8zM5 16V5h11",
  install:"M12 3v12m-4-4 4 4 4-4M5 21h14",
  keyboard:"M3 7h18v10H3zM7 10h.01M11 10h.01M15 10h.01M7 14h10",
  warn:"M12 4 21 20H3zM12 10v4.5M12 17.5h.01",
  dash:"M7 12h10",
  info:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5h.01",
  nodes:"M4 19c1-7 4-12 8-12s7 5 8 12M7.5 7h9M10.5 5.5h3v3h-3zM4.5 7a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M16.5 7a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0",
  link:"M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1",
  unlink:"M15.5 13.5l3-3a4 4 0 0 0-5.66-5.66l-1 1M8.5 10.5l-3 3a4 4 0 0 0 5.66 5.66l1-1M4 4l16 16"
};

export function icon(name){
  const namespace="http://www.w3.org/2000/svg";
  const svg=document.createElementNS(namespace,"svg");
  svg.setAttribute("viewBox","0 0 24 24");
  svg.setAttribute("aria-hidden","true");
  svg.setAttribute("focusable","false");
  svg.classList.add("icon");
  const line=document.createElementNS(namespace,"path");
  line.setAttribute("d",paths[name]??paths.dash);
  svg.append(line);
  return svg;
}

export function applyIcons(root=document){
  for(const node of root.querySelectorAll("[data-icon]")){
    if(node.querySelector(":scope > svg.icon"))continue;
    const label=document.createElement("span");
    label.className="icon-label";
    label.textContent=node.textContent.trim();
    node.replaceChildren(icon(node.dataset.icon),label);
  }
}
