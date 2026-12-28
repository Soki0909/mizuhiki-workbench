// 立体の結びの通り道。資料の図・工程写真から読んだ通し方を、束の中心の点と、束の幅の向きで書く。
// 長さの単位は紐の直径、n は束の本数。z は手前、y は上。食い込みは settle.mjs が解く。
//   path   [x,y,z, 幅の向き x,y,z] の並び。幅の向きの長さは、折り目では1より大きくてよい
//   closed 端を裏や中で留めて一周する結び
import {spline} from "./settle.mjs";

const {cos,sin,PI,hypot}=Math, deg=PI/180;
/** Lay `n` cords side by side along a path. */
export function band(path,n,{closed=false,bundle=0,steps=12}={}){
  const line=spline(path,closed,steps);
  return Array.from({length:n},(_,i)=>({closed,bundle,points:line.map(p=>[0,1,2].map(k=>p[k]+p[3+k]*(i-(n-1)/2)))}));
}
const add=(p,s)=>[...p,...s];
const turnZ=a=>p=>{const c=cos(a*deg),s=sin(a*deg),r=([x,y,z])=>[c*x-s*y,s*x+c*y,z];return [...r(p),...r(p.slice(3))];};
export const rotate=(lanes,[x=0,y=0,z=0])=>{
  const spin=(p,i,j,a)=>{const c=cos(a*deg),s=sin(a*deg),q=[...p];q[i]=c*p[i]-s*p[j];q[j]=s*p[i]+c*p[j];return q;};
  return lanes.map(l=>({...l,points:l.points.map(p=>spin(spin(spin(p,0,1,z),2,0,y),1,2,x))}));
};

/* ---------- 一束が何周もして上下に組む帯（ターバン組み）を、球や筒の面に巻く ---------- */
/** `leads` 周して縁に `bights` 個の山を作る一筆の組み。交差は上下交互。`surface(角度, -1〜1)` が面の点と外向きを返す。 */
function turban(leads,bights,n,surface){
  const height=t=>sin(bights*t/leads), total=2*PI*leads, marks=[], fine=4000;
  for(let k=1;k<leads;k++){
    const f=t=>height(t)-height(t+2*PI*k);
    for(let i=0;i<fine;i++){const a=(i+.37)*total/fine,b=(i+1.37)*total/fine,x=f(a),y=f(b);if(x*y<0)marks.push((a+(b-a)*x/(x-y))%total);}
  }
  marks.sort((a,b)=>a-b);
  if(marks.length!==2*bights*(leads-1))throw new Error("組みの交差が "+marks.length+" 回です。");
  const level=t=>{let k=marks.findIndex(m=>m>t);if(k<0)k=marks.length;const a=marks[(k-1+marks.length)%marks.length]-(k===0?total:0),b=marks[k%marks.length]+(k===marks.length?total:0);return (k%2?1:-1)*cos(PI*(t-a)/(b-a));};
  const many=220*leads, step=total/many;
  const at=t=>surface(t,height(t));
  return Array.from({length:n},(_,i)=>({closed:true,bundle:0,points:Array.from({length:many},(_,m)=>{
    const t=m*step, {p,out}=at(t), a=at(t-step/2).p, b=at(t+step/2).p, d=b.map((v,k)=>v-a[k]), l=hypot(...d);
    const s=[out[1]*d[2]-out[2]*d[1],out[2]*d[0]-out[0]*d[2],out[0]*d[1]-out[1]*d[0]].map(v=>v/l*(i-(n-1)/2)), lift=.56*level(t);
    return surface.lay(p,s,lift,out);
  })}));
}
const ball=(R,reach)=>Object.assign((t,h)=>{const e=reach*deg*h,out=[cos(e)*cos(t),sin(e),cos(e)*sin(t)];return {out,p:out.map(v=>v*R)};},
  {lay:(p,s,lift)=>{const q=p.map((v,k)=>v+s[k]),l=hypot(...q);return q.map(v=>v/l*(R+lift));}});
const hoop=(R,wide)=>Object.assign((t,h)=>{const out=[cos(t),0,sin(t)];return {out,p:[R*out[0],wide*h,R*out[2]]};},
  {lay:(p,s,lift)=>{const q=p.map((v,k)=>v+s[k]),l=hypot(q[0],q[2]);return [q[0]/l*(R+lift),q[1],q[2]/l*(R+lift)];}});

/* ---------- 四つの端を順に折り重ねる組み（四つ畳み・叶の「口」） ---------- */
/** 一段ぶんの折り：入る側では隣の上、出る側では隣の下を通る。`from` は入る向き（0=下から上へ、1=右から左へ …）。 */
function fold(from,z,h,Y,way=1){
  const turn=turnZ(90*from), s=from%2?[0,1,0]:[1,0,0], x=way*h;
  return [[x,-Y,z+.45],[x,-h,z+.55],[x,-.7,z+.55],[x,.7,z-.55],[x,h,z-.55],[x,Y,z-.45]].map(p=>[...turn([...p,0,0,0]).slice(0,3),...s]);
}
function stacked(n,rows,ways){
  // 隣の束は中央の近くまで幅がある。その間で上から下へ移れるだけ、中央を空ける。
  const h=n/2+.7, Y=n+1.6, rise=2.15, lanes=[];
  for(const own of [0,1]){
    // どちらの束も中央から始まり、両端が一段ごとに向かいの辺へ折り返す。
    const s=own?[0,1,0]:[1,0,0], half=first=>{
      const path=[];let from=first;
      for(let k=0;k<rows;k++){
        const z=rise*k, now=fold(from,z,h,Y,ways(k));
        const side=turnZ(90*from)([0,-Y-.75,0,0,0,0]).slice(0,3), before=path.length?path.at(-1):null;
        path.push(add([side[0]+(before?(before[0]-side[0])*(own?0:.5):0),side[1]+(before?(before[1]-side[1])*(own?.5:0):0),z-rise/2],s));
        path.push(...now);from=(from+2)%4;
      }
      const out=path.at(-1), away=turnZ(90*from)([0,-1,0,0,0,0]);
      path.push(add([out[0]*.95+away[0]*.9,out[1]*.95+away[1]*.9,out[2]+1.4],s),add([out[0]*.8+away[0]*.8,out[1]*.8+away[1]*.8,out[2]+5+n*.6],s),add([out[0]*.85+away[0]*1.4,out[1]*.85+away[1]*1.4,out[2]+11+n*2],s));
      return path;
    };
    const a=half(own?1:0), b=half(own?3:2), base=add([0,0,own?-2.9:-1.8],s);
    lanes.push(...band([...a.reverse(),base,...b],n,{bundle:own}));
  }
  return rotate(lanes,[90,0,0]);
}

/* ---------- 叶と総角 ---------- */
/** 二本の指でつまむように外へ膨らむ輪。始まりと終わりの点と向きの間を結ぶ。幅は面に寝かせる。 */
function loop(a,da,b,db,out,size,s0,s1,lean=0){
  const mid=[(a[0]+b[0])/2+out[0]*size,(a[1]+b[1])/2+out[1]*size,lean], side=[-out[1],out[0]], way=Math.sign((b[0]-a[0])*side[0]+(b[1]-a[1])*side[1])||1, wide=size*.36;
  const mix=(t,f=1)=>s0.map((v,k)=>f*(v*(1-t)+s1[k]*t));
  // 幅の向きは、輪の外側・内側を保って回す。
  const inner=(p,q)=>{const d=[q[0]-p[0],q[1]-p[1]],l=hypot(...d),r=[d[1]/l,-d[0]/l,0];return r;};
  const sign=Math.sign(s0[0]*da[1]-s0[1]*da[0])||1;
  const pts=[[a[0]+da[0]*size*.28,a[1]+da[1]*size*.28,lean*.4+a[2]*.5],
    [mid[0]-out[0]*size*.36-side[0]*way*wide,mid[1]-out[1]*size*.36-side[1]*way*wide,lean],
    [mid[0]-side[0]*way*wide*.62,mid[1]-side[1]*way*wide*.62,lean],[mid[0]+out[0]*size*.12,mid[1]+out[1]*size*.12,lean],[mid[0]+side[0]*way*wide*.62,mid[1]+side[1]*way*wide*.62,lean],
    [mid[0]-out[0]*size*.36+side[0]*way*wide,mid[1]-out[1]*size*.36+side[1]*way*wide,lean],
    [b[0]+db[0]*size*.28,b[1]+db[1]*size*.28,lean*.4+b[2]*.5]];
  const all=[a,...pts,b];
  return pts.map((p,i)=>add(p,i===0?mix(0):i===pts.length-1?mix(1):inner(all[i],all[i+2]).map(v=>v*sign)));
}
const unit=a=>[cos(a*deg),sin(a*deg),0];
/** 叶：表の四本と裏の二本。`inner` があれば、中を通る二本（三つ輪の輪の付け根）を挟む。 */
function kanou(n,loops){
  const h=n/2+.12, Y=n+1.15+(loops===3?n*.16:0), front=loops===3?2.15:1.1, back=loops===3?-2.1:-1.1, size=n*1.9+11, long=n*1.4+8;
  const X=[1,0,0], V=[0,1,0], turn=turnZ(loops===3?-45:45);
  const side=(x,y,s)=>add([x,y,0],s);
  if(loops===1){
    // 左上の端 … 表を下から上へ、裏で返して、もう一度表を下から上へ。横の束も同じ。
    const down=[add([-h*1.5,-Y-long,0],X),add([-h,-Y,front-.45],X),add([-h,-h,front-.55],X),add([-h,h,front+.55],X),side(-h*.6,Y+1,X),add([-h*.3,h,back+.1],X),add([h*.3,-h,back+.1],X),side(h*.6,-Y-1,X),add([h,-h,front+.55],X),add([h,h,front-.55],X),add([h,Y,front-.6],X)];
    const across=[add([Y,-h,front-.6],V),add([h,-h,front-.55],V),add([-h,-h,front+.55],V),side(-Y-1,-h*.6,V),add([-h,-h*.3,back-1],V),add([h,h*.3,back-1],V),side(Y+1,h*.6,V),add([h,h,front+.55],V),add([-h,h,front-.55],V),add([-Y,h,front-.45],V),add([-Y-long,h*1.5,0],V)];
    const ring=loop([h,Y,front-.6],[0,1],[Y,-h,front-.6],[1,0],unit(45),size*1.2,X,V);
    return rotate(band([...down,...ring,...across],n),[0,0,45]);
  }
  // 三つ輪：左の端→表の上段→裏→表の下段は「口」と「十」。輪の付け根の二本はその間を通る。
  const low=-.55, top=.55, g=h*.9;   // 輪の付け根は、折り返しを避けて反対側へ寄る
  const M=[-1,0,0], D=[0,-1,0];
  const leg1=[add([-h*1.4,-Y-long,0],M),add([-h,-Y,front-.45],M),add([-h,-h,front-.55],M),add([-h,h,front+.55],M),side(-h*1.05,Y+1.5,M),add([-h*.3,h,back+.1],M),add([h*.3,-h,back+.1],M),side(h*1.05,-Y-1.5,M),add([h,-h,front+.55],M),add([h,h,front-.55],M),add([h,Y,front-.5],M)];
  // 右の輪 → 中を右から左へ → 上の輪 → 中を上から下へ → 左の輪。
  const mid1=[add([Y+.6,-g,top],D),add([0,0,top],D),add([-Y-.6,g,top],D)];
  const mid2=[add([g,Y+.6,low],X),add([0,0,low],X),add([-g,-Y-.6,low],X)];
  const leg2=[add([-Y,h,front-.5],V),add([-h,h,front-.55],V),add([h,h,front+.55],V),side(Y+1.5,h*1.05,V),add([h,h*.3,back-.9],V),add([-h,-h*.3,back-.9],V),side(-Y-1.5,-h*1.05,V),add([-h,-h,front+.55],V),add([h,-h,front-.55],V),add([Y,-h,front-.45],V),add([Y+long,-h*1.4,0],V)];
  const right=loop([h,Y,front-.5],[0,1],[Y+.6,-g,top],[1,0],unit(45),size,M,D), up=loop([-Y-.6,g,top],[-1,0],[g,Y+.6,low],[0,1],unit(135),size,D,X), left=loop([-g,-Y-.6,low],[0,-1],[-Y,h,front-.5],[-1,0],unit(225),size,X,V);
  return rotate(band([...leg1,...right,...mid1,...up,...mid2,...left,...leg2],n),[0,0,-45]);
}
/** 総角：表も裏も四本の組み。左右の輪は、向かいの束の結び目から引き出したもの。 */
function agemaki(n){
  const h=n/2+.12, Y=n+1.1, f=1.1, b=-1.1, size=n*1.8+10, long=n*1.4+9, e=.55, c=h+n*.95+.35;
  const R=[1,0,0],L=[-1,0,0],U=[0,1,0],D=[0,-1,0];
  const path=[
    add([-h*1.2,-Y-long,-.5],R),add([-h,-Y,b+e],R),add([-h,-h,b+e],R),add([-h,h,b-e],R),              // 左の足が裏を上へ
    add([-c,c,0],[1.05,1.05,0]),                                                        // 左上の角で表へ折る
    add([-h,h,f+e],U),add([h,h,f-e],U),add([Y,h,f-e],U),                                             // 表の上段を右へ
    ...loop([Y,h,f-e],[1,0],[Y,-h,b+e],[1,0],[1,0],size,U,D),
    add([Y,-h,b+e],D),add([h,-h,b+e],D),add([-h,-h,b-e],D),                                          // 裏の下段を左へ
    add([-c,-c,0],[1.05,-1.05,0]),
    add([-h,-h,f+e],R),add([-h,h,f-e],R),add([-h,Y,f-e],R),                                          // 表の左を上へ
    ...loop([-h,Y,f-e],[0,1],[h,Y,b+e],[0,1],[0,1],size,R,L),
    add([h,Y,b+e],L),add([h,h,b+e],L),add([h,-h,b-e],L),                                             // 裏の右を下へ
    add([c,-c,0],[-1.05,-1.05,0]),
    add([h,-h,f+e],D),add([-h,-h,f-e],D),add([-Y,-h,f-e],D),                                         // 表の下段を左へ
    ...loop([-Y,-h,f-e],[-1,0],[-Y,h,b+e],[-1,0],[-1,0],size,D,U),
    add([-Y,h,b+e],U),add([-h,h,b+e],U),add([h,h,b-e],U),                                            // 裏の上段を右へ
    add([c,c,0],[-1.05,1.05,0]),
    add([h,h,f+e],L),add([h,-h,f-e],L),add([h,-Y,f-e],L),add([h*1.2,-Y-long,.5],L)];
  return band(path,n);
}

/* ---------- 折りたたむ花 ---------- */
/** 五角に組んだ五本の間を、一枚ずつの花びらでつなぐ。`stand`：帯を立てる／寝かせて同心の輪に開く。 */
function petals(n,stand){
  const w=(n-1)/2, a=w+.5+.35+.12*n, path=[], out=a*1.24+n*(stand?.95:.5)+1.2, size=stand?8+n*1.5:7+n*2.3;
  for(let j=0;j<5;j++){
    const k=j*2%5, d=72*k, T=unit(d), right=[T[1],-T[0],0], from=right.map(v=>v*a);
    const at=(s,z)=>add([from[0]+T[0]*s,from[1]+T[1]*s,z],right), cross=a*Math.tan(36*deg);
    path.push(at(-cross,.56),at(cross,-.56));
    // 花びらの軸は、この辺と二つ先の辺がのびて出会う向き。
    const axis=d-90+72, o=unit(axis), l=[-o[1],o[0],0], put=(r,x,z,s)=>add([o[0]*r+l[0]*x,o[1]*r+l[1]*x,z],s), up=[0,0,1], g=stand?.75:w+.7;
    const lean=(s,t)=>{const v=s.map((v,i)=>v*(1-t)+up[i]*t),l=hypot(...v);return v.map(x=>x/l);}, inner=(x,y)=>[l[0]*x+o[0]*y,l[1]*x+o[1]*y,0];
    if(stand)path.push(put(out,-g-w*.75,-.1,lean(inner(-1,0),.45)),put(out+size*.3,-size*.24-n*.12,.3,lean(inner(-1,0),.85)),put(out+size*.66,-size*.42,.3,up),put(out+size,-size*.2,.3,up),put(out+size,size*.2,.3,up),put(out+size*.66,size*.42,.3,up),put(out+size*.3,size*.24+n*.12,.3,lean(inner(1,0),.85)),put(out,g+w*.75,.1,lean(inner(1,0),.45)));
    else path.push(put(out,-g,-.2,inner(-1,0)),put(out+size*.34,-size*.27,0,inner(-.97,.24)),put(out+size*.7,-size*.36,0,inner(-1,.05)),put(out+size,-size*.19,0,inner(-.6,.8)),put(out+size,size*.19,0,inner(.6,.8)),put(out+size*.7,size*.36,0,inner(1,.05)),put(out+size*.34,size*.27,0,inner(.97,.24)),put(out,g,.2,inner(1,0)));
  }
  return rotate(band(path,n,{closed:true}),[0,0,-54+72]);
}

/* ---------- 棒になる組み ---------- */
/** 丸四つ編み：二束を十字に重ね、右回り二本と左回り二本を、上・下・上と交互に組む。 */
function round4(n,crossings=9){
  const R=.62*n+1.05, pitch=(n*1.12+.7)*1.414/2*1.05, lanes=[];
  const half=(start,way,first)=>{
    const path=[];
    // 右回りと左回りは、45度回るごとに交差する。
    const long=hypot(R*PI/2,pitch), flat=(n/2+.35)/long;
    for(let j=0;j<=crossings*8;j++){
      const u=j/8, k=Math.round(u), off=Math.abs(u-k), high=Math.min(1,Math.max(0,(.5-off)/(.5-flat)));
      const a=(start+way*(45+90*u))*deg, r=R+(k%2===first?.58:-.58)*high, t=[-sin(a)*way*.72,cos(a)*way*.72,-.7], o=[cos(a),sin(a),0];
      path.push([o[0]*r,o[1]*r,-pitch*(u+1),o[1]*t[2]-o[2]*t[1],o[2]*t[0]-o[0]*t[2],o[0]*t[1]-o[1]*t[0]]);
    }
    const l=path.at(-1);path.push(add([l[0]*1.1,l[1]*1.1,l[2]-pitch-1],l.slice(3)),add([l[0]*1.4,l[1]*1.4,l[2]-pitch*2-7-n],l.slice(3)));
    return path;
  };
  [[0,1,0],[90,-1,1]].forEach(([start,way,first],bundle)=>{
    const a=half(start,way,first), b=half(start+180,way,first).map(p=>[...p.slice(0,3),...p.slice(3).map(v=>-v)]), s=[-sin(start*deg),cos(start*deg),0];
    lanes.push(...band([...a.reverse(),[0,0,(bundle?-.2:1),...s.map(v=>v*way)],...b],n,{bundle}));
  });
  return rotate(lanes,[-90,0,0]);
}
/** 平四つ編み：左の端を、下・上・下と通して右へ送ることの繰り返し。どの端も同じ波を、四分の一ずつずれて描く。 */
function plait4(n,periods=2){
  const L=5.66*(n+.4), A=L/4, marks=[1,2,3,5,6,7].map(m=>m/8), from=1/16, steps=32*periods, lanes=[];
  const level=u=>{u=(u%1+1)%1;let k=marks.findIndex(m=>m>u);if(k<0)k=6;const a=k?marks[k-1]:marks[5]-1,b=k<6?marks[k]:marks[0]+1;return (k%2?-1:1)*cos(PI*(u-a)/(b-a));};
  const half=k=>{
    const line=Array.from({length:steps+1},(_,i)=>{const t=from+i/32,u=t-k/4;return [A*Math.asin(.93*cos(2*PI*u))/Math.asin(.93),-L*(t-from),.55*level(u)];});
    const l=line.at(-1);line.push([l[0]*1.02,l[1]-L*.25-2,0],[l[0]*1.05,l[1]-L*.4-6,0]);
    return line;
  };
  [[2,3],[1,0]].forEach(([p,q],bundle)=>{
    const a=half(p), b=half(q), side=bundle?1:-1, wide=n/2+1, middle=side*(n+1.3), y=n*.45+.8;
    lanes.push(...band(facing([...a.reverse(),[middle-wide,y,0],[middle,y+wide,0],[middle+wide,y,0],...b]),n,{bundle,steps:3}));
  });
  return lanes;
}
/** 面の上の線に、進む向きと直角の幅を付ける。 */
const facing=line=>line.map((p,i)=>{const q=line[Math.max(0,i-1)],r=line[Math.min(line.length-1,i+1)],x=r[0]-q[0],y=r[1]-q[1],l=hypot(x,y)||1;return [...p,y/l,-x/l,0];});
/** 平結びとねじり結び：芯の前を渡る端と、後ろを渡って輪から前へ出る端。`twist` は一段ごとの回転。 */
function flat(n,rows,twist){
  const w=(n-1)/2, P=n*1.5+1.1, e=.3*n+.15, X=w+1.1+n*.5, lanes=[], in_=w+.9;
  const rowsOf=start=>{
    // `start`：最初にいる側（-1 左、1 右）。平結びは同じ端がいつも前、ねじりは左にいる端がいつも前。
    const path=[];let s=start;
    for(let i=0;i<rows;i++){
      const y=-P*i, front=twist?s<0:start<0, z=front?1:-1;
      path.push([s*X,y-e*1.1,front?.62:.62*1],[s*in_*.55,y-e*.6,z*1.25],[-s*in_*.55,y+e*.6,z*1.25],[-s*X,y+e*1.1,front?-.62:.62]);
      // 入る端は、後ろを渡るものが前に重なり、前を渡るものは下にいる。
      path[path.length-4][2]=front?-.62:.62;
      path.push([-s*(X+P*.5),y-P*.5,front?-.3:.3]);
      s=-s;
    }
    const l=path.pop();path.push([l[0]*.92,l[1]-n*.3-1,l[2]],[l[0]*.8,l[1]-n*1.2-5,0]);
    return path;
  };
  const a=rowsOf(-1), b=rowsOf(1), out=X+P*.4, worker=[...a.reverse(),[-out,P*.4,-.6],[0,P*.75,-1.3],[out,P*.4,-.3],...b];
  const core=Array.from({length:rows*3+6},(_,k)=>[0,P*1.6+n*.4+3-(P*(rows+1.4)+n*1.6+9)*k/(rows*3+5),0,1,0,0]);
  lanes.push(...band(core,n,{bundle:0}),...band(facing(spline(worker,false,8)),n,{bundle:1,steps:2}));
  if(!twist)return lanes;
  return lanes.map(l=>({...l,points:l.points.map(([x,y,z])=>{const a=twist*deg*y/P,c=cos(a),s=sin(a);return [c*x+s*z,y,-s*x+c*z];})}));
}
/** 老いの波：棒に隙間なく巻いた、らせん。 */
function coil(n){
  const turns=Math.max(3.5,13/n+1.5), R=2.1+.12*n, m=Math.round(turns*36);
  // 斜めに巻くぶん、軸の向きの間隔は直径より広い。
  let wide=1.03;for(let k=0;k<20;k++)wide=1.03*hypot(1,n*wide/(2*PI*R));
  const pitch=n*wide;
  const path=Array.from({length:m+1},(_,i)=>{const a=2*PI*i/36, open=1+.55*Math.max(0,i/m-.75)**1.2;return [cos(a)*R*open,-pitch*i/36,sin(a)*R*open,0,wide,0];});
  return band(path,n,{steps:2});
}

/**
 * `press`：一度に縮める割合。全体を少しずつ縮めては、食い込みを解く。なければ、縮めずに食い込みだけを解く。
 * `room`：始めに広げておく割合。本数が多いほど、広い所から始めないと解けない。
 * `to`：縮めるのをやめる大きさ（通り道の寸法を1とする）。
 * `exact`：式がそのまま食い込みのない形なので、締めない。
 * `turn`：正面の向き。`surface`：巻き付ける面。`closed`：端を留めて一周し、長さが変わらない。
 */
const wider=(from,by)=>n=>1+Math.max(0,n-from)*by;
export const solids=[
  {key:"tama",make:n=>{const R=1.62*n+2.4;return {lanes:turban(3,4,n,ball(R,61)),R,surface:"ball"};},press:.985,turn:[52,0,0],closed:true},
  {key:"wa",make:n=>{const q=n<4?13:11, R=(n*1.62+1.9)*q/6.28*.98;return {lanes:turban(3,q,n,hoop(R,n*1.42+1.4)),R,surface:"hoop"};},press:.985,turn:[34,0,0],closed:true},
  {key:"yotsu-maru",make:n=>({lanes:stacked(n,7,()=>1)}),press:.992,to:.77,turn:[14,24,0]},
  {key:"yotsu-kaku",make:n=>({lanes:stacked(n,7,k=>k%2?-1:1)}),press:.992,to:.77,turn:[14,24,0]},
  {key:"yotsuami-maru",make:n=>({lanes:round4(n)}),press:.992,to:.74,room:wider(5,.14),turn:[8,20,0]},
  {key:"yotsuami-hira",make:n=>({lanes:plait4(n)}),press:.992,to:.84,room:wider(3,.04)},
  {key:"hira",make:n=>({lanes:flat(n,6,0)}),press:.992,to:.75,room:wider(3,.1)},
  {key:"nejiri",make:n=>({lanes:flat(n,7,32)}),press:.992,to:.75,room:wider(3,.12)},
  {key:"kanou1",make:n=>({lanes:kanou(n,1)})},
  {key:"kanou3",make:n=>({lanes:kanou(n,3)}),room:n=>n===7?1.1:1},
  {key:"agemaki",make:n=>({lanes:agemaki(n)})},
  {key:"hana-ori",make:n=>({lanes:petals(n,true)}),turn:[-38,0,0],closed:true},
  {key:"hana-ori-hira",make:n=>({lanes:petals(n,false)}),closed:true},
  {key:"oinonami",make:n=>({lanes:coil(n)}),exact:true,turn:[18,0,0]}
];
