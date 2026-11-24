import {add, closestSegments, distance, mul, sub} from "../awaji/geometry.mjs";

const epsilon = 1e-7;

function sweptSegments(start,end) {
  return start.slice(0,-1).map((a,i) => {
    const b = start[i+1], c = end[i], d = end[i+1];
    const corners = [a,b,c,d];
    return {a,b,da:sub(c,a),db:sub(d,b),
      min:a.map((_,axis)=>Math.min(...corners.map(point=>point[axis]))),
      max:a.map((_,axis)=>Math.max(...corners.map(point=>point[axis])))};
  });
}

// A linearly moving segment and a second segment have a relative speed bounded
// by the four endpoint-pair speeds. The same bound applies to their distance.
function firstUnclear(a,b,diameter,start,end,depth,speed) {
  const t = (start+end)/2;
  const at = (point,velocity) => add(point,mul(velocity,t));
  const gap = closestSegments(at(a.a,a.da),at(a.b,a.db),at(b.a,b.da),at(b.b,b.db)).distance-diameter;
  if (gap > speed*(end-start)/2+epsilon) return null;
  if (gap <= 0 && speed <= epsilon) return {interval:[start,end],contactAt:t};
  if (depth === 0) return {interval:[start,end],contactAt:gap <= 0 ? t : null};
  return firstUnclear(a,b,diameter,start,t,depth-1,speed) ??
    firstUnclear(a,b,diameter,t,end,depth-1,speed);
}

// The caller establishes that these are corresponding samples under affine motion.
// Clearance here concerns different cords with circular segment envelopes.
export function sweptClearance(before,after,deviation = new Map(),depth = 14) {
  const ends = new Map(after.map(strand=>[strand.id,strand]));
  const motions = before.map(({id,radius,points}) => {
    const end = ends.get(id);
    if (!end || end.radius !== radius || end.points.length !== points.length) throw new Error("Mismatched motion samples: "+id);
    return {id,radius:radius+(deviation.get(id) ?? 0),segments:sweptSegments(points,end.points)};
  });
  let earliest = null;
  for (let i = 0; i < motions.length; i++) {
    for (let j = i+1; j < motions.length; j++) {
      const a = motions[i], b = motions[j], diameter = a.radius+b.radius;
      for (const [from,p] of a.segments.entries()) {
        for (const [to,q] of b.segments.entries()) {
          if (p.min.some((value,axis)=>value-q.max[axis]>diameter+epsilon || q.min[axis]-p.max[axis]>diameter+epsilon)) continue;
          const speed = Math.max(distance(p.da,q.da),distance(p.da,q.db),distance(p.db,q.da),distance(p.db,q.db));
          const result = firstUnclear(p,q,diameter,0,earliest?.interval[0] ?? 1,depth,speed);
          if (result && (!earliest || result.interval[0] < earliest.interval[0])) {
            earliest = {...result,cords:[a.id,b.id],segments:[from,to]};
          }
        }
      }
    }
  }
  return earliest;
}
