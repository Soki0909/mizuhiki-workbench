// 立体の結びの紐を、互いに食い込まないように落ち着かせ、締める計算。長さの単位は紐の直径。
// 紐はつぶれない丸い棒で、摩擦と重さは扱わない。少しずつしか動かさないので、紐が紐をすり抜けない。
export const spacing=.42;

/** Evenly spaced points along a line; a closed line is given without repeating its first point. */
export function even(line,closed,gap=spacing){
  const full=closed?[...line,line[0]]:line, at=[0];
  for(let i=1;i<full.length;i++)at.push(at[i-1]+Math.hypot(...full[i].map((v,k)=>v-full[i-1][k])));
  const n=Math.max(8,Math.round(at.at(-1)/gap)), out=[];
  for(let j=0,i=0;j<(closed?n:n+1);j++){
    const s=at.at(-1)*j/n;
    while(i<full.length-2&&at[i+1]<s)i++;
    const t=(s-at[i])/(at[i+1]-at[i]||1);
    out.push(full[i].map((v,k)=>v+(full[i+1][k]-v)*t));
  }
  return out;
}
/** Smooth curve through sparse points. */
export function spline(points,closed,steps=12){
  const n=points.length, at=i=>closed?points[(i+n)%n]:points[Math.max(0,Math.min(n-1,i))], out=[];
  for(let i=0;i<(closed?n:n-1);i++){
    const p=[at(i-1),at(i),at(i+1),at(i+2)], gap=(a,b)=>Math.max(1e-3,Math.hypot(...a.map((v,k)=>v-b[k]))**.5), t0=0,t1=t0+gap(p[0],p[1]),t2=t1+gap(p[1],p[2]),t3=t2+gap(p[2],p[3]);
    for(let j=0;j<steps;j++){
      const t=t1+(t2-t1)*j/steps, mix=(a,b,s,e)=>a.map((v,k)=>(v*(e-t)+b[k]*(t-s))/(e-s));
      const a=mix(p[0],p[1],t0,t1), b=mix(p[1],p[2],t1,t2), c=mix(p[2],p[3],t2,t3), d=mix(a,b,t0,t2), e=mix(b,c,t1,t3);
      out.push(mix(d,e,t1,t2));
    }
  }
  if(!closed)out.push([...points.at(-1)]);
  return out;
}

/**
 * `lanes`: [{points,closed,bundle}] in the order of the cords. Neighbours of one bundle are kept side by side.
 * `keep(p)`: moves a point back to the surface the knot is tied on. `slip`: how fast slack runs out through the ends,
 * `pull`: how hard they are pulled. `cohesion`: how firmly a bundle stays side by side, `stiff`: how much a cord resists bending,
 * `least`: the smallest radius it is bent to.
 */
export function rope(lanes,{keep=null,cohesion=.25,stiff=.8,least=.62,slip=0,pull=0}={}){
  const lines=lanes.map(l=>even(l.points,l.closed)), start=[0];
  for(const l of lines)start.push(start.at(-1)+l.length);
  const N=start.at(-1), P=new Float64Array(N*3), lane=new Int16Array(N), rest=new Float64Array(N), side=new Int32Array(N).fill(-1);
  lines.forEach((l,a)=>l.forEach((p,i)=>{P.set(p,(start[a]+i)*3);lane[start[a]+i]=a;}));
  const next=i=>{const a=lane[i];return i+1<start[a+1]?i+1:lanes[a].closed?start[a]:-1;}, prev=i=>{const a=lane[i];return i>start[a]?i-1:lanes[a].closed?start[a+1]-1:-1;};
  const after=Int32Array.from({length:N},(_,i)=>next(i)), before=Int32Array.from({length:N},(_,i)=>prev(i));
  const gap=(i,j)=>Math.hypot(P[3*i]-P[3*j],P[3*i+1]-P[3*j+1],P[3*i+2]-P[3*j+2]);
  for(let i=0;i<N;i++)rest[i]=after[i]<0?0:gap(i,after[i]);
  const mate=lanes.map((l,a)=>lanes[a+1]&&lanes[a+1].bundle===l.bundle?a+1:-1);
  const apart=(i,j)=>{if(lane[i]!==lane[j])return Infinity;const n=start[lane[i]+1]-start[lane[i]], d=Math.abs(i-j);return (lanes[lane[i]].closed?Math.min(d,n-d):d)*spacing;};
  /** Nearest point of the next cord in the bundle: found once, then followed along. */
  function follow(first){
    for(let a=0;a<lanes.length;a++){
      if(mate[a]<0)continue;
      const s=start[mate[a]], n=start[mate[a]+1]-s, m=start[a+1]-start[a], ring=lanes[a].closed;
      for(let i=start[a];i<start[a+1];i++){
        const guess=first?s+Math.min(n-1,Math.round((i-start[a])/m*n)):side[i], reach=first?Math.ceil(n*.05)+4:2;
        let best=guess, near=Infinity;
        for(let k=-reach;k<=reach;k++){let j=guess-s+k;if(ring)j=(j%n+n)%n;else if(j<0||j>=n)continue;const d=gap(i,s+j);if(d<near){near=d;best=s+j;}}
        side[i]=best;
      }
    }
  }
  follow(true);
  let pairs=[];
  function neighbours(reach=1.6){
    const size=reach, grid=new Map(), key=(x,y,z)=>((x+512)*1048576)+((y+512)*1024)+(z+512);
    pairs=[];
    for(let i=0;i<N;i++){
      if(after[i]<0)continue;
      const x=Math.floor(P[3*i]/size),y=Math.floor(P[3*i+1]/size),z=Math.floor(P[3*i+2]/size);
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++){
        const list=grid.get(key(x+a,y+b,z+c));
        if(list)for(const j of list)if(gap(i,j)<reach&&apart(i,j)>1.9)pairs.push(i,j);
      }
      const own=key(x,y,z), list=grid.get(own);
      if(list)list.push(i);else grid.set(own,[i]);
    }
  }
  const push=(i,dx,dy,dz)=>{P[3*i]+=dx;P[3*i+1]+=dy;P[3*i+2]+=dz;};
  /** Bring two points to the distance `want`, taking `share` of the difference. */
  function reach(i,j,want,share){
    const dx=P[3*j]-P[3*i],dy=P[3*j+1]-P[3*i+1],dz=P[3*j+2]-P[3*i+2],d=Math.hypot(dx,dy,dz)||1e-9, f=Math.max(-.06,Math.min(.06,(d-want)*share*.5))/d;
    push(i,dx*f,dy*f,dz*f);push(j,-dx*f,-dy*f,-dz*f);
  }
  /** Push two pieces of cord (each from its point to the next) apart until their centre lines are one diameter away. */
  function part(i,j,firm){
    const i2=after[i],j2=after[j];
    const ux=P[3*i2]-P[3*i],uy=P[3*i2+1]-P[3*i+1],uz=P[3*i2+2]-P[3*i+2],vx=P[3*j2]-P[3*j],vy=P[3*j2+1]-P[3*j+1],vz=P[3*j2+2]-P[3*j+2],rx=P[3*i]-P[3*j],ry=P[3*i+1]-P[3*j+1],rz=P[3*i+2]-P[3*j+2];
    const a=ux*ux+uy*uy+uz*uz||1e-12,e=vx*vx+vy*vy+vz*vz||1e-12,b=ux*vx+uy*vy+uz*vz,c=ux*rx+uy*ry+uz*rz,f=vx*rx+vy*ry+vz*rz,den=a*e-b*b;
    let s=den>1e-3*a*e?Math.max(0,Math.min(1,(b*f-c*e)/den)):.5,t=(b*s+f)/e;
    if(t<0){t=0;s=Math.max(0,Math.min(1,-c/a));}else if(t>1){t=1;s=Math.max(0,Math.min(1,(b-c)/a));}
    const dx=rx+ux*s-vx*t,dy=ry+uy*s-vy*t,dz=rz+uz*s-vz*t,d=Math.hypot(dx,dy,dz)||1e-9;
    if(d>=1.004)return;
    const w=(1-s)**2+s*s+(1-t)**2+t*t, g=Math.min(.06,(1.004-d)*firm)/d/w;
    push(i,dx*g*(1-s),dy*g*(1-s),dz*g*(1-s));push(i2,dx*g*s,dy*g*s,dz*g*s);
    push(j,-dx*g*(1-t),-dy*g*(1-t),-dz*g*(1-t));push(j2,-dx*g*t,-dy*g*t,-dz*g*t);
  }
  function relax(rounds,{firm=1,close=cohesion}={}){
    for(let r=0;r<rounds;r++){
      if(r%4===0){neighbours();follow(false);}
      // Bending: an elastic rod spreads its curvature evenly; where it turns too sharply it is also pulled straight.
      for(let i=0;i<N;i++){
        const a=before[i],b=after[i];if(a<0||b<0)continue;
        const c=before[a],e=after[b], ends=c<0||e<0, d=[0,0,0];let sag=0;
        for(let k=0;k<3;k++){const v=(P[3*a+k]+P[3*b+k])/2-P[3*i+k];sag+=v*v;d[k]=ends?v*.5:(4*(P[3*a+k]+P[3*b+k])-P[3*c+k]-P[3*e+k]-6*P[3*i+k])/16*stiff;}
        const wide=gap(a,b)/2, bent=2*Math.sqrt(sag)/(wide*wide+sag||1);
        if(bent>1/least)for(let k=0;k<3;k++)d[k]+=((P[3*a+k]+P[3*b+k])/2-P[3*i+k])*.3;
        push(i,d[0],d[1],d[2]);
      }
      for(let i=0;i<N;i++)if(after[i]>=0)reach(i,after[i],rest[i],.9);
      // Slack runs out through the ends: a cord takes the length its place asks for, and points stay evenly spread along it.
      if(slip)for(let i=0;i<N;i++)if(after[i]>=0){
        const a=before[i]<0?i:before[i], b=after[after[i]]<0?i:after[i], own=rest[i]+(gap(i,after[i])*(1-pull)-rest[i])*slip;
        rest[i]=Math.max(.2,Math.min(.5,own+(rest[a]+rest[b]-2*own)*.2));
      }
      if(close)for(let i=0;i<N;i++){
        const j=side[i];if(j<0)continue;
        if(gap(i,j)>1.01)reach(i,j,1,close);
        const k=side[j];
        if(k>=0){const x=(P[3*i]+P[3*k])/2-P[3*j],y=(P[3*i+1]+P[3*k+1])/2-P[3*j+1],z=(P[3*i+2]+P[3*k+2])/2-P[3*j+2],s=close*.35;push(j,x*s,y*s,z*s);push(i,-x*s/2,-y*s/2,-z*s/2);push(k,-x*s/2,-y*s/2,-z*s/2);}
      }
      if(keep)for(let i=0;i<N;i++){const p=[P[3*i],P[3*i+1],P[3*i+2]], q=keep(p);push(i,(q[0]-p[0])*.5,(q[1]-p[1])*.5,(q[2]-p[2])*.5);}
      for(let t=0;t<2;t++)for(let m=0;m<pairs.length;m+=2)part(pairs[m],pairs[m+1],firm);
    }
  }
  /** Smallest distance between cords that are not neighbours along the same cord. */
  function clear(){neighbours(1.6);let least=Infinity;for(let m=0;m<pairs.length;m+=2)least=Math.min(least,segments(pairs[m],pairs[m+1]));return least;}
  const point=i=>[P[3*i],P[3*i+1],P[3*i+2]];
  function segments(i,j){
    return between(point(i),point(after[i]),point(j),point(after[j]));
  }
  return {relax,clear,
    save:()=>[Float64Array.from(P),Float64Array.from(rest)],load:([p,r])=>{P.set(p);rest.set(r);},
    scale(f){for(let i=0;i<3*N;i++)P[i]*=f;for(let i=0;i<N;i++)if(after[i]>=0)rest[i]=gap(i,after[i]);},
    lines:()=>lanes.map((l,a)=>({...l,points:Array.from({length:start[a+1]-start[a]},(_,i)=>point(start[a]+i))}))};
}
/** Distance between two line segments. */
export function between(p1,q1,p2,q2){
  const d1=q1.map((v,k)=>v-p1[k]),d2=q2.map((v,k)=>v-p2[k]),r=p1.map((v,k)=>v-p2[k]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],c1=v=>Math.max(0,Math.min(1,v));
  const a=dot(d1,d1),e=dot(d2,d2),f=dot(d2,r),c=dot(d1,r),b=dot(d1,d2),den=a*e-b*b;
  let s=den>1e-12?c1((b*f-c*e)/den):0,t=(b*s+f)/e;
  if(t<0){t=0;s=c1(-c/a);}else if(t>1){t=1;s=c1((b-c)/a);}
  return Math.hypot(...r.map((v,k)=>v+d1[k]*s-d2[k]*t));
}
/** Closest approach and sharpest bend (radians per diameter) of finished cords; a closed one repeats its first point. */
export function measure(lanes){
  let least=Infinity, sharpest=0;
  const size=1.6, grid=new Map(), key=p=>p.map(v=>Math.floor(v/size)).join(), arcs=lanes.map(({points})=>{const at=[0];for(let i=1;i<points.length;i++)at.push(at[i-1]+Math.hypot(...points[i].map((v,k)=>v-points[i-1][k])));return at;});
  lanes.forEach(({points},a)=>points.forEach((p,i)=>{if(i<points.length-1){const k=key(p);grid.has(k)?grid.get(k).push([a,i]):grid.set(k,[[a,i]]);}}));
  lanes.forEach(({points,closed},a)=>{
    for(let i=0;i<points.length-1;i++){
      const c=points[i].map(v=>Math.floor(v/size));
      for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)for(const [b,j] of grid.get([c[0]+x,c[1]+y,c[2]+z].join())??[]){
        if(b<a||b===a&&j<=i)continue;
        if(a===b){const d=Math.abs(arcs[a][i]-arcs[a][j]);if(Math.min(d,closed?arcs[a].at(-1)-d:d)<2)continue;}
        least=Math.min(least,between(points[i],points[i+1],lanes[b].points[j],lanes[b].points[j+1]));
      }
    }
    const m=points.length, at=i=>closed?points[(i+m-1)%(m-1)]:points[i];
    for(let i=closed?0:2;i<(closed?m-1:m-2);i++){
      const p=at(i-2),q=at(i),r=at(i+2),u=q.map((v,k)=>v-p[k]),v=r.map((w,k)=>w-q[k]),lu=Math.hypot(...u),lv=Math.hypot(...v);
      sharpest=Math.max(sharpest,Math.acos(Math.max(-1,Math.min(1,(u[0]*v[0]+u[1]*v[1]+u[2]*v[2])/(lu*lv))))/((lu+lv)/2));
    }
  });
  return {least,sharpest};
}
