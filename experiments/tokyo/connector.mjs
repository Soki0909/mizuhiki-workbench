import {add, cross3, dot, mul, sub, transportNormal, unit} from "../awaji/geometry.mjs";
import {attachPath, tangentAt, transformPoint, valueAt} from "../scene/format.mjs";

const mean = points => mul(points.reduce(add), 1 / points.length);
const normal = (offset, tangent) => unit(sub(offset, mul(tangent, dot(offset, tangent))));

// Approximate a swept flat bundle. Keep the input lane endpoints exactly.
export function attachBundle(paths, from, to, {handle, suffix, samples = 64}) {
  if (paths.length === 1) {
    const [path] = paths;
    return [attachPath({path, instance: from}, {path, instance: to}, {id: path.id + suffix, handle})];
  }
  const referencePath = (atEnd) => {
    const endpoints = paths.map(path => atEnd
      ? [path.segments.at(-2)?.to ?? path.start, path.segments.at(-1).to]
      : [path.start, path.segments[0].to]);
    return {start: mean(endpoints.map(pair => pair[0])),
      segments: [{kind: "line", to: mean(endpoints.map(pair => pair[1]))}]};
  };
  const spine = attachPath({path: referencePath(true), instance: from},
    {path: referencePath(false), instance: to}, {handle});
  const [span] = spine.segments;
  const ends = paths.map(path => [
    transformPoint(path.segments.at(-1).to, from), transformPoint(path.start, to)
  ]);
  const widths = ends[0].map((point, side) => sub(ends.at(-1)[side], point));
  const frame = Array.from({length: samples + 1}, (_, i) => {
    const t = i / samples;
    return {t, point: valueAt(spine.start, span, t), tangent: unit(tangentAt(spine.start, span, t))};
  });
  const first = frame[0], last = frame.at(-1);
  first.normal = normal(widths[0], first.tangent);
  for (let i = 1; i < frame.length; i++) {
    frame[i].normal = transportNormal(frame[i - 1].normal, frame[i - 1].tangent, frame[i].tangent);
  }
  const target = normal(widths[1], last.tangent);
  const correction = Math.atan2(dot(cross3(last.normal, target), last.tangent), dot(last.normal, target));
  return paths.map(({id}, lane) => {
    const [start, end] = ends[lane];
    const a = sub(start, first.point), b = sub(end, last.point);
    const offsets = [[dot(a, first.normal), dot(a, first.tangent)], [dot(b, target), dot(b, last.tangent)]];
    const points = frame.slice(1, -1).map(({t, point, normal, tangent}) => {
      const eased = t * t * (3 - 2 * t), angle = correction * eased;
      const width = add(mul(normal, Math.cos(angle)), mul(cross3(tangent, normal), Math.sin(angle)));
      const [lateral, longitudinal] = add(mul(offsets[0], 1 - eased), mul(offsets[1], eased));
      return add(point, add(mul(width, lateral), mul(tangent, longitudinal)));
    });
    return {id: id + suffix, start, segments: [...points, end].map((to, i) => ({id: "p" + i, kind: "line", to}))};
  });
}
