// A small flat picture of a knot in the chosen colours, for the list of knots.
/** Draw the cords of a shape (see shapes.mjs) from the lowest stretch up, so that crossings read. */
export function drawKnot(canvas,shape,colors){
  const g=canvas.getContext("2d"), {width,height}=canvas, pieces=[], step=4;
  const scale=Math.min(width/(2*(shape.half[0]+shape.radius)),height/(2*(shape.half[1]+shape.radius)))*.94;
  shape.lanes.forEach((line,lane)=>{
    // At this size a cord needs no more than about 160 points.
    const all=line.length/3, every=Math.max(1,Math.ceil(all/160)), n=Math.ceil((all-1)/every)+1, index=i=>3*Math.min(all-1,i*every);
    for(let i=0;i<n-1;i+=step){
      const end=Math.min(n-1,i+step), at=k=>[width/2+line[index(k)]*scale,height/2-line[index(k)+1]*scale];
      // The colour runs a little past the edge line on both ends, so no seam shows between stretches.
      const trace=(from,to)=>{const path=new Path2D();for(let k=from;k<=to;k++)path[k===from?"moveTo":"lineTo"](...at(k));return path;};
      let z=0;
      for(let k=i;k<=end;k++)z+=line[index(k)+2]/(end-i+1);
      pieces.push({edge:trace(i,end),path:trace(Math.max(0,i-1),Math.min(n-1,end+1)),z,color:colors[lane]});
    }
  });
  g.clearRect(0,0,width,height);
  const thick=2*shape.radius*scale;
  for(const {edge,path,color} of pieces.sort((a,b)=>a.z-b.z)){
    g.lineWidth=thick+Math.max(1,thick*.22);g.strokeStyle="rgb(20 22 28 / .55)";g.stroke(edge);
    g.lineWidth=thick;g.strokeStyle=color;g.stroke(path);
  }
}
