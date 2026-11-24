import {add, mul, sub} from "../awaji/geometry.mjs";
import {buildModel} from "../awaji/model.mjs";
import {attachPath, axisRotation, format} from "./format.mjs";

const line = (id,to) => ({id,kind:"line",to});
const cubic = (id,left,right,to) => ({id,kind:"cubic",controls:[left,right],to});
const placement = (id,part,translation=[0,0,0],rotation=[0,0,0,1],scale=1) => ({id,part,translation,rotation,scale});
const site = (path,segment,t) => ({path,segment,t});
const crossing = (id,over,under) => ({id,axis:[0,0,1],over,under});
const ref = (instance,path,reverse=false) => ({instance,path,reverse});
const cord = (id,route,color,radius,closed=false) => ({id,route,color,radius,closed});
const scene = (parts,instances,cords) => ({format,version:1,units:"design",parts,instances,cords,crossings:[]});

function curve(id,points,{closed=false,tension=1}={}) {
  const pointAt = i => points[closed ? (i+points.length)%points.length : Math.max(0,Math.min(i,points.length-1))];
  const segments = [];
  for (let i = 0; i < points.length-Number(!closed); i++) {
    const from = pointAt(i), to = pointAt(i+1);
    const left = add(from,mul(sub(to,pointAt(i-1)),tension/6));
    const right = sub(to,mul(sub(pointAt(i+2),from),tension/6));
    segments.push(cubic("s"+i,left,right,to));
  }
  return {id,start:points[0],segments};
}

export function migrateAwaji(trace) {
  const original = buildModel(trace,{count:1});
  const {points} = original.strands[0];
  const spans = points.slice(1).map((point,i)=>line("s"+i,point));
  const indexRef = position => {
    const i = Math.min(Math.floor(position),spans.length-1);
    return site("weave",spans[i].id,position-i);
  };
  return {id:"awaji",provenance:{kind:"source-trace",source:trace.source},paths:[{id:"weave",start:points[0],segments:spans}],
    crossings:original.crossings.map(({group,over,under})=>crossing("c"+group,indexRef(over.index),indexRef(under.index)))};
}

export function originalPart() {
  return {id:"original",provenance:{kind:"authored",note:"3か所の交差を置いた研究用の創作形状"},paths:[{
    id:"weave",start:[-32,-24,3],segments:[
      line("diagonal-up",[20,15,3]),
      cubic("upper-right",[33,24,3],[30,33,0],[12,35,0]),
      cubic("upper-left",[-7,37,0],[-38,30,-3],[-20,15,-3]),
      line("diagonal-down",[20,-15,-3]),
      cubic("lower-right",[32,-24,-3],[25,-41,-6],[3,-43,-6]),
      cubic("lower-left",[-22,-46,-6],[-48,-8,-9],[-20,-8,-9]),
      line("lower-weave",[33,-8,-9])
    ]
  }],crossings:[
    crossing("center",site("weave","diagonal-up",32/52),site("weave","diagonal-down",0.5)),
    crossing("left",site("weave","diagonal-up",16/39),site("weave","lower-weave",(20-160/15)/53)),
    crossing("right",site("weave","diagonal-down",23/30),site("weave","lower-weave",(20+160/15)/53))
  ]};
}

export function makeOriginal() {
  const part = originalPart();
  return scene([part],[placement("motif",part.id,[0,0,0],axisRotation([1,0,0],0.38))],
    [cord("continuous",[ref("motif","weave")],"#8e395f",1.25)]);
}

export function makeAssembly(trace,{swapped=false,color="#903658"}={}) {
  const awaji = migrateAwaji(trace), original = originalPart();
  const left = swapped ? original : awaji, right = swapped ? awaji : original;
  const positionLeft = placement("left",left.id,[-79,8,0],axisRotation([0,1,0],-0.28),left.id==="awaji"?0.56:0.94);
  const positionRight = placement("right",right.id,[79,-3,11],axisRotation([0,1,0],0.4),right.id==="awaji"?0.56:0.94);
  const bridge = attachPath({path:left.paths[0],instance:positionLeft},
    {path:right.paths[0],instance:positionRight},{handle:18});
  return scene([awaji,original,{id:"connector",provenance:{kind:"generated"},paths:[bridge],crossings:[]}],
    [positionLeft,positionRight,placement("joined","connector")],
    [cord("continuous",[ref("left","weave"),ref("joined","bridge"),ref("right","weave")],color,1.14)]);
}

const circle = (count,fn) => Array.from({length:count},(_,i)=>fn(i*2*Math.PI/count));
const polar = (radius,angle,z) => [radius*Math.cos(angle),radius*Math.sin(angle),z];
const rimRadius = theta => 43+3.4*Math.cos(5*(theta-Math.PI/2));

export function makeMorningGlory() {
  const rim = curve("rim",circle(40,theta=>polar(rimRadius(theta),theta,6+2.5*Math.cos(5*(theta-Math.PI/2)))),{closed:true});
  const collar = curve("collar",circle(20,theta=>polar(8.6,theta,-28)),{closed:true});
  const crown = curve("crown",circle(20,theta=>polar(5.4,theta,-16+0.7*Math.sin(3*theta))),{closed:true});
  const paths = [rim,collar,crown];
  const colors = ["#6655b9","#9c83cf","#d9a65e"];
  const radii = [1.65,1.15,0.95];
  const closed = [true,true,true];
  for (let i = 0; i < 5; i++) {
    const theta = Math.PI/2+i*2*Math.PI/5;
    const petal = curve("petal-"+(i+1),circle(20,t=>{
      const f = (1-Math.cos(t))/2;
      return polar(13.5+27.5*f,theta+0.48*Math.sin(t),-23+38*f-10*f*f);
    }),{closed:true});
    paths.push(petal);
    colors.push(i%2 ? "#a294df" : "#8170ca");
    radii.push(1.08);
    closed.push(true);
  }
  const stem = curve("stem",[[0,-1,-29],[1,-12,-38],[-6,-29,-37],[-3,-47,-31],[-18,-66,-26],[-14,-86,-22]]);
  const leafLeft = curve("leaf-left",[[-9,-48,-33],[-22,-42,-33],[-39,-44,-25],[-59,-64,-18],
    [-42,-68,-22],[-27,-65,-29],[-16,-55,-36]],{closed:true});
  const leafRight = curve("leaf-right",[[1,-38,-33],[11,-34,-36],[23,-40,-31],[44,-55,-22],
    [28,-59,-25],[13,-54,-28],[4,-47,-34]],{closed:true});
  const leafVeins = [
    curve("vein-left",[[-12,-49,-33],[-25,-52,-28],[-42,-58,-23],[-55,-63,-18.5]]),
    curve("vein-right",[[3,-39,-33],[16,-44,-31],[29,-49,-26],[40,-54,-23]])
  ];
  const leaves = [stem,leafLeft,leafRight,...leafVeins];
  const parts = [
    {id:"flower",provenance:{kind:"generated",note:"朝顔の花筒を模した創作形状"},paths,crossings:[]},
    {id:"vine",provenance:{kind:"authored"},paths:leaves,crossings:[]}
  ];
  return scene(parts,[placement("bloom","flower"),placement("green","vine")],[
    ...paths.map(({id},i)=>cord(id,[ref("bloom",id)],colors[i],radii[i],closed[i])),
    ...leaves.map(({id},i)=>cord(id,[ref("green",id)],i===0?"#42614c":i<3?"#668867":"#8ba17a",
      i===0?1.55:i<3?1.08:0.8,i===1||i===2))
  ]);
}
