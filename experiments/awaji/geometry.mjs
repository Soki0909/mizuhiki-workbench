export const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
export const sub = (a, b) => a.map((v, i) => v - b[i]);
export const add = (a, b) => a.map((v, i) => v + b[i]);
export const mul = (a, factor) => a.map(v => v * factor);
export const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
export const unit = a => mul(a, 1 / Math.hypot(...a));
export const cross3 = ([x,y,z], [a,b,c]) => [y*c-z*b, z*a-x*c, x*b-y*a];
const cross2 = ([x,y], [a,b]) => x*b-y*a;

export function sampleTrace(points, steps = 8, {origin = [155,490], scale = 1} = {}) {
  const centered = points.map(([x,y]) => [(x-origin[0])*scale, (origin[1]-y)*scale]);
  const samples = [];
  for (let i = 0; i < centered.length - 1; i++) {
    const a = centered[Math.max(0,i-1)];
    const b = centered[i];
    const c = centered[i+1];
    const d = centered[Math.min(centered.length-1,i+2)];
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      samples.push(b.map((v, k) =>
        v + 0.5 * t * ((c[k]-a[k]) + t * ((2*a[k]-5*v+4*c[k]-d[k]) +
          t * (-a[k]+3*v-3*c[k]+d[k])))));
    }
  }
  samples.push(centered.at(-1));
  return samples;
}

export function projectedCrossings(paths) {
  const hits = [];
  for (let a = 0; a < paths.length; a++) {
    for (let b = a; b < paths.length; b++) {
      const p = paths[a], q = paths[b];
      for (let i = 0; i < p.length-1; i++) {
        for (let j = a === b ? i+2 : 0; j < q.length-1; j++) {
          const pa = p[i], pb = p[i+1], qa = q[j], qb = q[j+1];
          if (Math.max(pa[0],pb[0]) < Math.min(qa[0],qb[0]) ||
              Math.max(qa[0],qb[0]) < Math.min(pa[0],pb[0]) ||
              Math.max(pa[1],pb[1]) < Math.min(qa[1],qb[1]) ||
              Math.max(qa[1],qb[1]) < Math.min(pa[1],pb[1])) continue;
          const r = sub(pb,pa), s = sub(qb,qa), delta = sub(qa,pa);
          const divider = cross2(r,s);
          if (Math.abs(divider) < 1e-9) continue;
          const t = cross2(delta,s)/divider, u = cross2(delta,r)/divider;
          if (t < 0 || t >= 1 || u < 0 || u >= 1) continue;
          hits.push({a, b, i: i+t, j: j+u, xy: add(pa.slice(0,2),mul(r.slice(0,2),t))});
        }
      }
    }
  }
  return hits;
}

export function arcLengths(points) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths.at(-1)+distance(points[i-1],points[i]));
  }
  return lengths;
}

export function interpolate(values, i) {
  const k = Math.floor(i);
  return Number.isInteger(i) ? values[k] : values[k]+(values[k+1]-values[k])*(i-k);
}
const clamp = value => Math.max(0,Math.min(1,value));

export function closestSegments(a,b,c,d) {
  const u = sub(b,a), v = sub(d,c), w = sub(a,c);
  const uu = dot(u,u), uv = dot(u,v), vv = dot(v,v), uw = dot(u,w), vw = dot(v,w);
  const onU = value => uu === 0 ? 0 : clamp(value/uu);
  const onV = value => vv === 0 ? 0 : clamp(value/vv);
  let best = {distance:Infinity,s:0,t:0};
  function consider(s,t) {
    const gap = Math.hypot(...sub(add(w,mul(u,s)),mul(v,t)));
    if (gap < best.distance) best = {distance:gap,s,t};
  }
  const normal = cross3(u,v);
  const determinant = dot(normal,normal);
  if (determinant > 0) {
    // Cross products avoid subtracting nearly equal dot-product squares.
    const s = dot(cross3(v,w),normal)/determinant;
    const t = dot(cross3(u,w),normal)/determinant;
    if (s >= 0 && s <= 1 && t >= 0 && t <= 1) consider(s,t);
  }
  consider(0,onV(vw));
  consider(1,onV(vw+uv));
  consider(onU(-uw),0);
  consider(onU(uv-uw),1);
  return best;
}

// Tests nonlocal self pairs and all inter-strand pairs against circular centerline envelopes.
export function measureGeometry(strands,{selfSkipDiameters = 2} = {}) {
  const arcs = strands.map(({points})=>arcLengths(points));
  let selfWitness = null, betweenWitness = null;
  for (let a = 0; a < strands.length; a++) {
    for (let b = a; b < strands.length; b++) {
      const p = strands[a].points, q = strands[b].points;
      const diameter = strands[a].radius+strands[b].radius;
      let best = Infinity, witness = null;
      for (let i = 0; i < p.length-1; i++) {
        for (let j = a === b ? i+2 : 0; j < q.length-1; j++) {
          if (a === b) {
            const forward = arcs[a][j]-arcs[a][i+1];
            const aroundSeam = strands[a].closed ? arcs[a].at(-1)-arcs[a][j+1]+arcs[a][i] : Infinity;
            if (Math.min(forward,aroundSeam) < selfSkipDiameters*diameter) continue;
          }
          const separated = p[i].some((value,k) => Math.max(value,p[i+1][k])+best < Math.min(q[j][k],q[j+1][k]) ||
            Math.max(q[j][k],q[j+1][k])+best < Math.min(value,p[i+1][k]));
          if (separated) continue;
          const {distance:separation,s,t} = closestSegments(p[i],p[i+1],q[j],q[j+1]);
          if (separation < best) {
            best = separation;
            witness = {strands:[strands[a].id,strands[b].id],indices:[i+s,j+t],gap:best-diameter,
              points:[add(p[i],mul(sub(p[i+1],p[i]),s)),add(q[j],mul(sub(q[j+1],q[j]),t))]};
          }
        }
      }
      if (!witness) continue;
      if (a === b && witness.gap < (selfWitness?.gap ?? Infinity)) selfWitness = witness;
      if (a !== b && witness.gap < (betweenWitness?.gap ?? Infinity)) betweenWitness = witness;
    }
  }
  return {minSelf:selfWitness?.gap ?? Infinity,minBetween:betweenWitness?.gap ?? null,selfWitness,betweenWitness};
}

// Circumcircle through each consecutive triple. This estimates local bend at the sampling scale.
export function measureBends(strands) {
  return strands.map(({id,points,radius,closed = false})=>{
    let maxRatio = 0, index = null;
    const count = points.length-Number(closed);
    for (let i = closed ? 0 : 1; i < count-Number(!closed); i++) {
      const prev = points[(i-1+count)%count], next = points[(i+1)%count];
      const a = sub(prev,points[i]), b = sub(next,points[i]);
      const area = Math.hypot(...cross3(a,b));
      const ratio = area === 0 && dot(a,b) > 0 ? Infinity :
        2*radius*area/(Math.hypot(...a)*Math.hypot(...b)*distance(prev,next));
      if (ratio > maxRatio) {
        maxRatio = ratio;
        index = i;
      }
    }
    return {strand:id,maxRatio,index,point:index === null ? null : points[index]};
  });
}
export function transportNormal(lateral,from,to) {
  const axis = cross3(from,to), cos = dot(from,to);
  if (cos < -1+1e-8) return unit(sub(lateral,mul(to,dot(lateral,to))));
  const turned = cross3(axis,lateral);
  return unit(add(add(lateral,turned),mul(cross3(axis,turned),1/(1+cos))));
}
export function tubeMesh(points, radius, sides = 16, {closed = false} = {}) {
  const count = points.length - Number(closed);
  const tangents = points.slice(0,count).map((p,i)=>{
    const before = points[closed ? (i-1+count)%count : Math.max(i-1,0)];
    const after = points[closed ? (i+1)%count : Math.min(i+1,count-1)];
    const tangent = sub(after,before);
    return unit(Math.hypot(...tangent)>1e-12 ? tangent : sub(after,p));
  });
  const first = tangents[0];
  const basis = Math.abs(first[2]) < 0.9 ? [0,0,1] : [1,0,0];
  const laterals = [unit(cross3(basis,first))];

  for (let i = 1; i < count; i++) laterals.push(transportNormal(laterals[i-1],tangents[i-1],tangents[i]));
  let correction = 0;
  if (closed) {
    const atSeam = transportNormal(laterals.at(-1),tangents.at(-1),first);
    correction = Math.atan2(dot(cross3(atSeam,laterals[0]),first),dot(atSeam,laterals[0]));
  }
  const ring = tangents.map((tangent,i) => {
    const p = points[i], lateral = laterals[i], binormal = cross3(tangent,lateral);
    return Array.from({length:sides},(_,k) => {
      const angle = 2*Math.PI*k/sides+correction*i/count;
      const normal = add(mul(lateral,Math.cos(angle)),mul(binormal,Math.sin(angle)));
      return [...add(p,mul(normal,radius)),...normal];
    });
  });
  if (closed) ring.push(ring[0]);
  const vertices = [];
  for (let i = 0; i < ring.length-1; i++) {
    for (let k = 0; k < sides; k++) {
      const next = (k+1)%sides;
      vertices.push(...ring[i][k],...ring[i][next],...ring[i+1][k],
        ...ring[i][next],...ring[i+1][next],...ring[i+1][k]);
    }
  }
  const ends = closed ? [] : [[0,1],[points.length-1,points.length-2]];
  for (const [index,neighbor] of ends) {
    const normal = unit(sub(points[index],points[neighbor]));
    for (let k = 0; k < sides; k++) {
      vertices.push(...points[index],...normal,...ring[index][k].slice(0,3),...normal,
        ...ring[index][(k+1)%sides].slice(0,3),...normal);
    }
  }
  return new Float32Array(vertices);
}




