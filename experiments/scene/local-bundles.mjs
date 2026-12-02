const idPattern = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;
const keyOf = ({instance,path}) => instance+"/"+path;
const validRef = ref => ref && Object.keys(ref).length === 2 &&
  typeof ref.instance === "string" && idPattern.test(ref.instance) &&
  typeof ref.path === "string" && idPattern.test(ref.path);

// Local membership is a relation between existing physical routes. Intervals
// include both named route pieces and the joins between them.
export function resolveLocalBundles(rules,authored,scene,expandedRoots) {
  if (!Array.isArray(rules)) throw new Error("Invalid local bundles");
  const ids = new Set(), byCord = new Map(), used = new Map();
  const authoredPaths = new Map(authored.cords.map(({id,route})=>[id,new Set(route.map(keyOf))]));
  for (const {id,route,closed} of scene.cords) {
    byCord.set(id,{route,closed,indices:new Map(route.map((ref,i)=>[keyOf(ref),i]))});
  }
  return rules.map(rule=>{
    const {id,members} = rule ?? {};
    if (Object.keys(rule ?? {}).length !== 2 || typeof id !== "string" || !idPattern.test(id) ||
        ids.has(id) || !Array.isArray(members) || members.length < 2) throw new Error("Invalid local bundle: "+id);
    ids.add(id);
    const memberIds = new Set();
    return {id,members:members.map(member=>{
      const {cord,from,to} = member ?? {};
      const record = byCord.get(cord);
      if (Object.keys(member ?? {}).length !== 3 || !record || expandedRoots.has(cord) || memberIds.has(cord) ||
          !validRef(from) || !validRef(to)) throw new Error("Invalid physical member in local bundle: "+id+"/"+cord);
      const start = record.indices.get(keyOf(from)), end = record.indices.get(keyOf(to));
      if (!authoredPaths.get(cord).has(keyOf(from)) || !authoredPaths.get(cord).has(keyOf(to)) ||
          start === undefined || end === undefined || (end < start && !record.closed)) {
        throw new Error("Invalid local bundle route interval: "+id+"/"+cord);
      }
      const route = end < start ? [...record.route.slice(start),...record.route.slice(0,end+1)] :
        record.route.slice(start,end+1);
      const occupied = used.get(cord) ?? new Set();
      for (const ref of route) {
        const key = keyOf(ref);
        if (occupied.has(key)) throw new Error("Overlapping local bundle membership: "+id+"/"+cord);
        occupied.add(key);
      }
      used.set(cord,occupied);
      memberIds.add(cord);
      return {cord,route};
    })};
  });
}
