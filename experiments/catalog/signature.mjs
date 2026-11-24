function variants(paths) {
  if (paths.length===0) return [[]];
  return paths.flatMap((path,index)=>variants(paths.filter((_,i)=>i!==index)).flatMap(tail=>
    [[path,...tail],[[...path].reverse(),...tail]]));
}

// Invariant to open-cord traversal directions, cord order, and the names of IDs.
// This compares declared diagram visits. It does not remove or transform crossings.
export function crossingSignature(asset) {
  const [definition] = asset.parts;
  if (asset.parts.length!==1 || asset.instances.length!==1 || asset.crossings.length ||
      asset.cords.length<1 || asset.cords.length>4 || definition.paths.length!==asset.cords.length ||
      asset.cords.some(cord=>cord.closed || cord.route.length!==1)) {
    throw new Error("Signature expects one catalog placement with up to four open cords");
  }
  const visits = new Map(definition.paths.map(path=>[path.id,[]]));
  const indices = new Map(definition.paths.map(path=>[path.id,new Map(path.segments.map((span,i)=>[span.id,i]))]));
  for (const {id,over,under} of definition.crossings) {
    for (const [anchor,sign] of [[over,"+"],[under,"-"]]) {
      visits.get(anchor.path).push({at:indices.get(anchor.path).get(anchor.segment)+anchor.t,id,sign});
    }
  }
  const ordered = definition.paths.map(path=>{
    const sorted = visits.get(path.id).sort((a,b)=>a.at-b.at);
    if (sorted.some((item,i)=>i>0 && Math.abs(item.at-sorted[i-1].at)<1e-7)) {
      throw new Error("Ambiguous coincident crossing visits");
    }
    return sorted;
  });
  let least;
  for (const scheme of variants(ordered)) {
    const aliases = new Map();
    const key = scheme.map(path=>path.map(({id,sign})=>{
      if (!aliases.has(id)) aliases.set(id,aliases.size+1);
      return aliases.get(id)+sign;
    }).join(" ")).join(" | ");
    if (least===undefined || key<least) least=key;
  }
  return least;
}
