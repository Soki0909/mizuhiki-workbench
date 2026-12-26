// Small pictures of knots for the lists, drawn by the same painter as the work itself,
// so a knot in the list looks as it will on the stage.
import {createRenderer} from "./renderer.mjs";

let renderer, source;
/** Draw a shape (see shapes.mjs) from the front in the given colours. */
export function drawKnot(canvas,shape,colors,{night=false}={}){
  const {width,height}=canvas;
  source??=document.createElement("canvas");
  renderer??=createRenderer(source);
  const scale=Math.min(width/(2*(shape.half[0]+shape.radius)),height/(2*(shape.half[1]+shape.radius)))*.88;
  renderer.draw([{shape,x:width/2,y:height/2,scale,yaw:0,pitch:0,cords:colors.map(color=>({after:color}))}],{night,width,height,ratio:1});
  const g=canvas.getContext("2d");
  g.clearRect(0,0,width,height);g.drawImage(source,0,0);
}
