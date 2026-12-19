import {addTemplate, requireExplicitRoutes, selectedCords} from "./domain.mjs";
import {tangentAt,valueAt} from "../../experiments/scene/format.mjs";
import {add,mul,sub} from "../../experiments/awaji/geometry.mjs";

function trimPath(path, reverse, from, to){
  const length=path.segments.length;
  const begin=(reverse?1-to:from)*length, end=(reverse?1-from:to)*length;
  let start;
  const bounds=new Map(),segments=[];
  for(const [i,item] of path.segments.entries()){
    const lo=Math.max(0,begin-i),hi=Math.min(1,end-i);
    if(hi-lo<1e-9)continue;
    const prior=path.segments[i-1]?.to??path.start;
    const a=valueAt(prior,item,lo),b=valueAt(prior,item,hi);
    start??=a;
    const segment={id:item.id,kind:item.kind,to:b};
    if(item.kind==="cubic"){
      segment.controls=[add(a,mul(tangentAt(prior,item,lo),hi-lo)),
        sub(b,mul(tangentAt(prior,item,hi),hi-lo))];
    }
    bounds.set(item.id,{lo,hi});
    segments.push(segment);
  }
  return {path:{id:path.id,start,segments},bounds};
}

export function extractionPreview(workspace, instanceId, ids=[], from=0, to=1){
  requireExplicitRoutes(workspace);
  if(!Number.isFinite(from)||!Number.isFinite(to)||from<0||to>1||to-from<.001)
    throw new Error("区間の始点・終点は0〜100%で、始点を終点より前に置いてください。");
  const {design}=workspace, {scene}=design;
  const instance=scene.instances.find(p=>p.id===instanceId);
  const part=scene.parts.find(p=>p.id===instance?.part);
  if(!part)throw new Error("抽出する部品を選んでください。");
  const chosen=ids.length?selectedCords(workspace,ids):scene.cords;
  const sources=chosen.flatMap(cord=>cord.route.filter(ref=>ref.instance===instanceId).map(ref=>({cord,ref})));
  if(!sources.length)throw new Error("選択した水引はその部品を通りません。");
  const pieces=new Map(sources.map(({ref})=>[ref.path,trimPath(part.paths.find(p=>p.id===ref.path),ref.reverse,from,to)]));
  function anchor(record){
    const range=pieces.get(record.path)?.bounds.get(record.segment);
    if(!range||record.t<range.lo||record.t>range.hi)return null;
    return {...record,t:(record.t-range.lo)/(range.hi-range.lo)};
  }
  const sourceIds=new Set(sources.map(x=>x.cord.id));
  const internal=(part.crossings??[]).flatMap(c=>{
    const over=anchor(c.over),under=anchor(c.under);
    return over&&under?[{...c,over,under}]:[];
  });
  const external=(scene.attachments??[]).filter(a=>[a.a,a.b].some(r=>r.instance===instanceId&&pieces.has(r.path))).map(x=>x.id);
  const isWhole=from===0&&to===1;
  return {sources,instance,part,internal,external,paths:[...pieces.values()].map(x=>x.path),
    isWhole,origin:workspace.title,partLabel:workspace.names[instanceId]??instanceId,
    omittedCrossings:(part.crossings??[]).length-internal.length+(scene.crossings??[])
      .filter(c=>[c.over,c.under].some(r=>r.instance===instanceId&&pieces.has(r.path))).length,
    omittedPassages:(design.passages??[]).filter(p=>sourceIds.has(p.rim)||sourceIds.has(p.traveler)).length,
    omittedBundles:(design.localBundles??[]).filter(r=>r.members.some(m=>sourceIds.has(m.cord))).length,
    omittedMaterials:(design.materialByCord??[]).filter(m=>sourceIds.has(m.cord)).length,
    omittedStock:[...sourceIds].filter(id=>Object.hasOwn(workspace.stock,id)).length,
    omittedAllowance:[...sourceIds].filter(id=>Object.hasOwn(workspace.allowance,id)).length,
    ends:sources.reduce((n,s)=>n+(isWhole&&s.cord.closed&&s.cord.route.length===1?0:2),0),
    introducedEnds:sources.reduce((n,{cord,ref})=>{
      const i=cord.route.indexOf(ref);
      if(isWhole&&cord.closed&&cord.route.length===1)return n;
      return n+Number(from>0||cord.closed||i>0)+Number(to<1||cord.closed||i<cord.route.length-1);
    },0)};
}

export function extractAsset(workspace, instanceId, ids, title, from=0, to=1) {
  if(typeof title!=="string"||!title.trim()||title.length>60)throw new Error("資産名を60文字以内で入力してください。");
  const preview=extractionPreview(workspace,instanceId,ids,from,to);
  const next=structuredClone(workspace);
  next.assets??=[];
  if(next.assets.length>=12)throw new Error("ライブラリは12資産までです。作品を書き出して保管してください。");
  const {instance,part,sources,internal}=preview;
  let n=1;
  while(next.assets.some(a=>a.id==="asset-"+n))n++;
  const asset={
    id:"asset-"+n,title:title.trim(),
    provenance:{title:preview.origin,part:instance.id,sourceCords:[...new Set(sources.map(s=>s.cord.id))],range:[from,to],
      introducedEnds:preview.introducedEnds,discardedAttachments:preview.external.length,discardedCrossings:preview.omittedCrossings,
      discardedPassages:preview.omittedPassages,discardedBundles:preview.omittedBundles,discardedMaterials:preview.omittedMaterials,
      discardedAllowance:preview.omittedAllowance,discardedStock:preview.omittedStock},
    seed:{scene:{
      format:"mizuhiki-scene",version:1,units:workspace.design.scene.units,crossings:[],
      parts:[{...structuredClone(part),paths:preview.paths,crossings:internal}],
      instances:[{...instance,translation:[0,0,0]}],
      cords:sources.map(({cord,ref},i)=>({id:"fragment-"+(i+1),
        color:workspace.design.bundles?.find(bundle=>bundle.cord===cord.id)?.colors?.[0]??cord.color,radius:cord.radius,
        closed:preview.isWhole&&cord.closed&&cord.route.length===1,route:[{...ref}]}))
    }}
  };
  next.assets.push(asset);
  return next;
}

export function placeAsset(workspace,id,position) {
  const asset=workspace.assets?.find(x=>x.id===id);
  if(!asset)throw new Error("ライブラリにその資産がありません。");
  return addTemplate(workspace,asset.seed,asset.title,position).workspace;
}
