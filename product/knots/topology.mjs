// 立体の結びで、束の紐がみな同じ通り方をしているかを調べる。間隔と曲げだけでは、端の紐の上下の取り違えが見つからない。
//   結び目  紐1本ずつのアレクサンダー多項式の値。束の中で同じでなければならない。
//   絡み数  紐の組ごと。同じ束どうし、または同じ二束の間で、どの組も同じでなければならない。
// 端は外で閉じてから数える。端が投影の向きに重なると閉じ方が紐ごとに変わるので、向きを変えて試し、そろう向きを使う。
import {rotate} from "./solids.mjs";

/** 値は素数 P で割った余りで持つ。位数の小さい元を代入すると、多項式の ±t^k の違いを全部消せる。 */
const P=83140777, places=[[58154443,101],[16980435,103]];
const mod=x=>((x%P)+P)%P;
const inverse=x=>{let r=1,b=mod(x);for(let e=P-2;e;e=Math.floor(e/2)){if(e%2)r=r*b%P;b=b*b%P;}return r;};
/** 二本の線の交差。`self` なら同じ線の中の交差。 */
function crossings(A,B,self){
  const found=[], m=A.length, l=B.length, next=(line,i)=>line[(i+1)%line.length];
  for(let i=0;i<m;i++){
    const p=A[i], p2=next(A,i), x0=Math.min(p[0],p2[0]), x1=Math.max(p[0],p2[0]), y0=Math.min(p[1],p2[1]), y1=Math.max(p[1],p2[1]);
    for(let j=self?i+2:0;j<l;j++){
      if(self&&!i&&j===m-1)continue;
      const q=B[j], q2=next(B,j);
      if(q[0]>x1&&q2[0]>x1||q[0]<x0&&q2[0]<x0||q[1]>y1&&q2[1]>y1||q[1]<y0&&q2[1]<y0)continue;
      const dx=p2[0]-p[0], dy=p2[1]-p[1], ex=q2[0]-q[0], ey=q2[1]-q[1], w=dx*ey-dy*ex;
      if(!w)continue;
      const s=((q[0]-p[0])*ey-(q[1]-p[1])*ex)/w, u=((q[0]-p[0])*dy-(q[1]-p[1])*dx)/w;
      if(s<0||s>=1||u<0||u>=1)continue;
      const above=p[2]+s*(p2[2]-p[2])>q[2]+u*(q2[2]-q[2]);
      found.push({a:i+s,b:j+u,above,sign:above?Math.sign(w):-Math.sign(w)});
    }
  }
  return found;
}
/** 開いた紐は、両端を手前へ高く持ち上げてつなぐ。`order` は、つなぎどうしの高さの順。 */
const closeUp=({points,closed},order)=>{
  const line=points.map(([x,y,z])=>[x+.00615*z,y+.01085*z,z]), a=line[0], b=line.at(-1), high=1e4+order;
  return closed?line.slice(0,-1):[...line,[b[0]+.0013,b[1]+.0017,high],[a[0]+.0011,a[1]-.0019,high]];
};
function kind(line){
  const found=crossings(line,line,true), m=found.length;
  if(m<2)return "1/1";
  const unders=found.map(c=>c.above?c.b:c.a).sort((x,y)=>x-y), arc=x=>{const k=unders.findIndex(v=>v>=x);return k<0?0:k;};
  return places.map(([t,order])=>{
    const rows=found.map(c=>{
      const row=new Float64Array(m), into=unders.indexOf(c.above?c.b:c.a), out=(into+1)%m, over=arc(c.above?c.a:c.b), put=(i,v)=>{row[i]=mod(row[i]+v);};
      put(over,1-t);put(into,c.sign>0?t:-1);put(out,c.sign>0?-1:t);
      return row;
    });
    let det=1;const size=m-1;
    for(let i=0;i<size;i++){
      let at=i;while(at<size&&!rows[at][i])at++;
      if(at===size)return 0;
      if(at!==i){[rows[at],rows[i]]=[rows[i],rows[at]];det=P-det;}
      det=det*rows[i][i]%P;const by=inverse(rows[i][i]);
      for(let r=i+1;r<size;r++)if(rows[r][i]){const f=rows[r][i]*by%P;for(let c=i;c<size;c++)if(rows[i][c])rows[r][c]=mod(rows[r][c]-f*rows[i][c]);}
    }
    let least=P;for(let k=0,x=det;k<order;k++,x=x*t%P)least=Math.min(least,x,P-x);
    return least;
  }).join("/");
}
function survey(lanes,n,legs){
  const lines=lanes.map(closeUp), kinds=lines.map(kind), bundles=lanes.length/n, uneven=[];
  for(let a=0;a<bundles;a++){
    if(new Set(kinds.slice(a*n,a*n+n)).size>1)uneven.push("束"+(a+1)+"の結び目");
    for(let b=a;b<bundles&&!legs;b++){
      const links=new Set();
      for(let i=0;i<n;i++)for(let j=a===b?i+1:0;j<n;j++)links.add(crossings(lines[a*n+i],lines[b*n+j]).reduce((sum,c)=>sum+c.sign,0)/2);
      if(links.size>1)uneven.push("束"+(a+1)+"と束"+(b+1)+"の絡み "+[...links].join("・"));
    }
  }
  return {uneven,kinds:Array.from({length:bundles},(_,a)=>kinds[a*n])};
}
/** 隠れた端を、真裏へ抜いてから外へ逃がす。始めの端は下へ、終わりの端は右へ。 */
const drawOut=l=>{
  const go=(a,b)=>Array.from({length:12},(_,i)=>a.map((v,k)=>v+(b[k]-v)*(i+1)/12)), away=([x,y,z],dx,dy)=>[...go([x,y,z],[x,y,z-60]),...go([x,y,z-60],[x+dx,y+dy,z-60])];
  return {...l,points:[...away(l.points[0],0,-300).reverse(),...l.points,...away(l.points.at(-1),300,0)]};
};
/** `lanes`：束ごとに n 本ずつ、並び順。`uneven` が空なら、束の紐はみな同じ通り方をしている。 */
export function sameWay(lanes,n,{legs=false,hidden=false}={}){
  if(hidden)lanes=lanes.map(drawOut);
  let first;
  for(const turn of [[0,0,0],[70,0,0],[0,70,0],[90,45,0],[90,25,0],[0,45,0],[-70,20,0],[90,0,33],[25,10,0],[0,20,15],[-30,-15,40],[60,30,10]]){
    const result=survey(rotate(lanes,turn),n,legs);
    first??=result;
    if(!result.uneven.length)return result;
  }
  return first;
}
