export function closestOnSegment(a,b,x,y){
  const dx=b[0]-a[0],dy=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));
  return {t,distance:Math.hypot(a[0]+dx*t-x,a[1]+dy*t-y)};
}

export function pickStrands(strands, project, depth, x, y, tolerance, preferred=[]){
  const selected=new Set(preferred);
  const hits=[];
  for(const {id,points} of strands){
    let best, a=project(points[0]), near=depth(points[0]);
    for(let i=1;i<points.length;i++){
      const point=points[i];
      const b=project(point), far=depth(point);
      const {t,distance}=closestOnSegment(a,b,x,y);
      const atDepth=near+(far-near)*t;
      if(distance<tolerance&&(!best||distance<best.distance||(distance===best.distance&&atDepth>best.depth)))
        best={id,distance,depth:atDepth};
      a=b;near=far;
    }
    if(best)hits.push(best);
  }
  if(!hits.length)return [];
  const nearest=Math.min(...hits.map(hit=>hit.distance));
  const visible=hits.filter(hit=>hit.distance<=nearest+1.5);
  visible.sort((a,b)=>Number(selected.has(b.id))-Number(selected.has(a.id))||b.depth-a.depth||a.distance-b.distance);
  return visible.map(hit=>hit.id);
}
