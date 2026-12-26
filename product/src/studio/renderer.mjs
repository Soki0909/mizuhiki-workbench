// Draws the knots of the colour screen.
// The page is one canvas; every knot on it is a "tile" given as a centre and a scale in CSS pixels.
import {createCordPainter} from "./cord.mjs";

export function axes(yaw,pitch){
  const a=yaw*Math.PI/180, e=pitch*Math.PI/180;
  const right=[Math.cos(a),0,-Math.sin(a)], eye=[Math.sin(a)*Math.cos(e),Math.sin(e),Math.cos(a)*Math.cos(e)];
  const up=[eye[1]*right[2]-eye[2]*right[1],eye[2]*right[0]-eye[0]*right[2],eye[0]*right[1]-eye[1]*right[0]];
  return {right,up,eye};
}

export function createRenderer(canvas){
  const gl=canvas.getContext("webgl2",{antialias:true,alpha:true,premultipliedAlpha:true});
  if(!gl)throw new Error("この環境では立体表示に必要なWebGL2を使えません。配色は下の束で確かめられます。");
  let painter, cache;
  const init=()=>{painter=createCordPainter(gl);cache=new Map();};
  init();
  /** GPU copy of a shape. A shape whose `version` changes (one being re-tied) is uploaded again. */
  function mesh(shape){
    let entry=cache.get(shape.key);
    const free=old=>old.lanes.forEach(painter.free);
    if(entry&&(entry.lanes.length!==shape.lanes.length||entry.points!==shape.lanes[0]?.length)){free(entry);cache.delete(shape.key);entry=null;}
    if(entry&&entry.version===shape.version){cache.delete(shape.key);cache.set(shape.key,entry);return entry;}
    entry??={lanes:[],points:shape.lanes[0]?.length};
    entry.lanes=shape.lanes.map((line,i)=>painter.upload(line,shape.radii?.[i]??shape.radius,shape.closed?.[i],
      shape.version===undefined?gl.STATIC_DRAW:gl.DYNAMIC_DRAW,entry.lanes[i]));
    entry.version=shape.version;
    cache.set(shape.key,entry);
    if(cache.size>18){const [key,old]=cache.entries().next().value;free(old);cache.delete(key);}
    return entry;
  }
  function drawTile({shape,x,y,scale,yaw,pitch,cords,pulse,opacity=1},width,height,night){
    if(!shape.lanes.length)return;
    const sx=2/width, sy=2/height;
    painter.paint(mesh(shape).lanes.map((lane,i)=>({...lane,...cords[i]})),{...axes(yaw,pitch),reach:Math.hypot(...shape.half)+shape.radius*2,
      at:[x*sx-1,1-y*sy],scale:[scale*sx,scale*sy],bias:shape.radius*.12,night,opacity,pulse});
  }
  function draw(tiles,{night=false,width=canvas.clientWidth,height=canvas.clientHeight,ratio=Math.min(devicePixelRatio,2.5)}={}){
    if(!width||!height||gl.isContextLost())return;
    const w=Math.round(width*ratio),h=Math.round(height*ratio);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    for(const tile of tiles)drawTile(tile,width,height,night);
  }
  return {draw,restore:init};
}

/** The cord nearest to a point on the page, frontmost first, and how far along it that point is. */
export function pickCord({shape,x,y,scale,yaw,pitch},px,py,tolerance){
  const {right,up,eye}=axes(yaw,pitch);
  let best=null;
  shape.lanes.forEach((line,cord)=>{
    const n=line.length/3;
    let near=null, ax=0, ay=0, az=0;
    for(let i=0;i<n;i++){
      const [p,q,r]=[line[i*3],line[i*3+1],line[i*3+2]];
      const bx=x+scale*(p*right[0]+q*right[1]+r*right[2]), by=y-scale*(p*up[0]+q*up[1]+r*up[2]), bz=p*eye[0]+q*eye[1]+r*eye[2];
      if(i){
        const dx=bx-ax, dy=by-ay, t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy||1)));
        const d=Math.hypot(ax+dx*t-px,ay+dy*t-py), depth=az+(bz-az)*t;
        // Within the cord's own thickness the frontmost pass wins; outside it, the nearest.
        const rank=Math.max(0,d-(shape.radii?.[cord]??shape.radius)*scale);
        if(!near||rank<near.rank-.25||(rank<near.rank+.25&&depth>near.depth))near={cord,rank,depth,at:(i-1+t)/(n-1)};
      }
      ax=bx;ay=by;az=bz;
    }
    if(near&&near.rank<=tolerance&&(!best||near.rank<best.rank-.25||(near.rank<best.rank+.25&&near.depth>best.depth)))best=near;
  });
  return best;
}
