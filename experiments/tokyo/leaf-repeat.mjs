import {projectedCrossings, sampleTrace} from "../awaji/geometry.mjs";

const source = "https://mizuhiki-kaka.com/happa-knot/";
const crownWidths = [1, 1.13, 1.25, 1.04];
// A pair of editable bights makes three passages per row in this experimental projection.
const left = [[-36,0],[-38,17],[-14,41],[26,65],[65,84],[79,106],[71,127],
  [36,142],[-14,155],[-63,174],[-76,193],[-66,212],[-35,223],[18,240],[36,255],[36,272]];
const pitch = 272;

export function makeLeafRepeat(seed, {rows = 4, steps = 16} = {}) {
  if (seed.id !== "awaji-washilabo-01" || !Number.isInteger(rows) || rows < 1 || rows > crownWidths.length) {
    throw new Error("和紙ラボの淡路トレースと葉の段数1〜4が必要です。");
  }
  if (![8,16,32].includes(steps)) throw new Error("標本密度は8・16・32に対応します。");
  const frame = [530, -20], rowHeight = pitch * 0.75;
  const branch = side => {
    const points = [side === 1 ? [318,230] : [733,177], [530 - side * 109,105], [530 - side * 36,15]];
    for (let row = 0; row < rows; row++) {
      const sign = side * (-1) ** row;
      points.push(...left.map(([x,y]) => {
        const width = 1 + (crownWidths[row] - 1) * Math.sin(y / pitch * Math.PI);
        return [frame[0] + sign * width * x, frame[1] - row * rowHeight - y * 0.75];
      }).slice(Number(row > 0)));
    }
    const [x,y] = points.at(-1);
    return [...points, [x,y-36], [x,y-67]];
  };
  const first = branch(1), second = branch(-1);
  // Reverse both axes to put the Awaji at the tip and the loose ends below.
  const points = [...first.reverse(), ...seed.points, ...second].map(([x,y]) => [530-x,-y]);
  const params = {origin:[0,0],scale:0.14};
  const hits = projectedCrossings([sampleTrace(points, steps, params)]);
  const positive = new Map();
  const seedStart = first.length * steps;
  const seedEnd = (first.length + seed.points.length - 1) * steps;
  const seedHits = hits.filter(({i,j}) => i >= seedStart && j < seedEnd);
  const originalVisits = seedHits.flatMap(({i,j}, k) => [[i,k+1],[j,k+1]]).sort(([a],[b]) => a-b);
  if (originalVisits.length !== seed.visits.length || originalVisits.some(([,id], i) =>
    Number(seed.visits[i].slice(0,-1)) !== id)) throw new Error("淡路の交差順が変化しました。");
  const seedLandmarkErrors = seedHits.map(({xy:[x,y]}, i) => {
    const [observedX,observedY] = seed.landmarks[i];
    return Math.hypot(530-x/params.scale-observedX, y/params.scale-observedY);
  });
  if (seedLandmarkErrors.some(error => error > seed.landmarkTolerance)) {
    throw new Error("淡路の採点位置から外れました。");
  }
  originalVisits.forEach(([index], i) => positive.set(index, seed.visits[i].endsWith("+")));
  const stages = Array.from({length:rows}, (_, row) => {
    const top = -frame[1] + rowHeight * row;
    const rowHits = hits.filter(({xy}) => -xy[1]/params.scale > top && -xy[1]/params.scale < top+rowHeight);
    rowHits.sort((a,b) => b.xy[1]-a.xy[1]);
    if (rowHits.length !== 3 || rowHits.some(({i,j}) => i >= seedStart || j <= seedEnd)) {
      throw new Error("段の通過数または通過する区間が変化しました。");
    }
    const leftOver = [true,false,true];
    return rowHits.map(({i,j}, pass) => {
      const firstOver = leftOver[pass] === (row % 2 === 0);
      positive.set(i, firstOver);
      positive.set(j, !firstOver);
      return {pass:pass+1, overBranch:firstOver ? "first" : "second"};
    });
  });
  if (positive.size !== hits.length * 2) throw new Error("配置した段の外に余分な交点があります。");
  const visits = hits.flatMap(({i,j}, k) => [[i,k+1],[j,k+1]])
    .sort(([a],[b]) => a-b).map(([index,id]) => id + (positive.get(index) ? "+" : "-"));
  const trace = {id:"leaf-row-study-" + rows, name:`葉っぱ結びの段を増やす試験（${rows}段）`, source,
    scope:"淡路を元にした水引工房花果の段の追加を調べる試験。段の具体的な上下・折り返しは試作。東京水引の製品経路、裏面と金具は未照合。",
    ...params, points, visits};
  return {trace, stages, seedLandmarkErrors};
}
