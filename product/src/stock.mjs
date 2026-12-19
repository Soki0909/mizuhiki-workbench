export const stockExample = {
  label:"イナズマ 絹巻水引 SG-MIZUHIKIK（例）", length:900, pack:50, kerf:0,
  source:"https://www.inazuma.biz/view/item/000000005077?category_page_id=all_items"
};
export function validStock(value){
  return typeof value?.label==="string"&&value.label.trim().length>0&&value.label.length<=100&&
    Number.isFinite(value.length)&&value.length>=1&&value.length<=10000&&
    Number.isInteger(value.pack)&&value.pack>=1&&value.pack<=10000&&
    Number.isFinite(value.kerf)&&value.kerf>=0&&value.kerf<value.length&&
    (value.source===undefined||value.source===stockExample.source);
}
export function assignStock(workspace,ids,value){
  if(value!==null&&!validStock(value))throw new Error("材料名・販売長・包装本数・切りしろを確認してください。");
  if(!ids.length)throw new Error("水引を選んでください。");
  const stock={...workspace.stock};
  for(const {id} of workspace.design.scene.cords){
    if(!ids.includes(id))continue;
    if(value===null)delete stock[id];
    else stock[id]={...value,label:value.label.trim()};
  }
  return {...workspace,stock};
}
export function procurement(workspace,rows){
  if(workspace.design.scene.units!=="mm")return {scaleMissing:true,groups:[],missing:0,tooLong:0};
  const groups=new Map();
  let missing=0,tooLong=0;
  for(const row of rows){
    const profile=workspace.stock?.[row.id];
    if(!profile||row.cut===null){missing++;continue;}
    if(row.cut+profile.kerf>profile.length+1e-8){tooLong++;continue;}
    const key=JSON.stringify([profile.label,profile.length,profile.pack,profile.kerf,profile.source??"",row.color]);
    const entry=groups.get(key)??{profile,color:row.color,cuts:[]};
    entry.cuts.push(row.cut+profile.kerf);
    groups.set(key,entry);
  }
  const estimates=[];
  for(const {profile,color,cuts} of groups.values()){
    const remaining=[];
    for(const cut of cuts.sort((a,b)=>b-a)){
      const location=remaining.findIndex(left=>left+1e-8>=cut);
      if(location<0)remaining.push(profile.length-cut);
      else remaining[location]-=cut;
    }
    estimates.push({profile,color,stockPieces:remaining.length,packs:Math.ceil(remaining.length/profile.pack),cuts:cuts.length});
  }
  return {scaleMissing:false,groups:estimates,missing,tooLong};
}
