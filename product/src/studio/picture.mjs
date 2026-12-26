// A small flat picture of a knot in the chosen colours, for the list of knots.
/** Draw the cords of a shape (see shapes.mjs) from the lowest stretch up, so that crossings read. */
export function drawKnot(canvas,shape,colors){
  const g=canvas.getContext("2d"), {width,height}=canvas, pieces=[];
  const scale=Math.min(width/(2*(shape.half[0]+shape.radius)),height/(2*(shape.half[1]+shape.radius)))*.94;
  shape.lanes.forEach((line,lane)=>{
    const n=line.length/3, at=k=>[width/2+line[3*k]*scale,height/2-line[3*k+1]*scale];
    const trace=(from,to)=>{const path=new Path2D();for(let k=from;k<=to;k++)path[k===from?"moveTo":"lineTo"](...at(k));return path;};
    // A stretch lasts while its height stays level, so each side of a crossing is a stretch of its own.
    for(let i=0,end;i<n-1;i=end){
      let low=line[3*i+2], high=low;
      for(end=i+1;end<n-1;end++){
        const z=line[3*end+5];
        if(Math.max(high,z)-Math.min(low,z)>shape.radius*.6)break;
        low=Math.min(low,z);high=Math.max(high,z);
      }
      // The colour runs a little past the edge line on both ends, so no seam shows between stretches.
      pieces.push({edge:trace(i,end),path:trace(Math.max(0,i-1),Math.min(n-1,end+1)),z:(low+high)/2,color:colors[lane]});
    }
  });
  g.clearRect(0,0,width,height);
  const thick=2*shape.radius*scale;
  for(const {edge,path,color} of pieces.sort((a,b)=>a.z-b.z)){
    g.lineWidth=thick+Math.max(1,thick*.22);g.strokeStyle="rgb(20 22 28 / .55)";g.stroke(edge);
    g.lineWidth=thick;g.strokeStyle=color;g.stroke(path);
  }
}
