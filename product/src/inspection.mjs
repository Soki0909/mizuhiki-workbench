/** @typedef {{id:string, color:string, points:number[][], closed:boolean}} Strand */
/** @typedef {{geometryStatus:string, crossingIssues:unknown[], passages:{status:string}[], bends:{materialStatus:string}[]}} CheckReport */
/** @typedef {{model:{strands:Strand[], attachments?:{status:string}[]}, report:CheckReport}} Compiled */
/** @param {number[][]} points */
const sum = points => points.slice(1).reduce((length,p,i)=>length+Math.hypot(...p.map((x,j)=>x-points[i][j])),0);
/** @param {Compiled} compiled */
export function inspection(compiled) {
  const r=compiled.report;
  const constraints=(compiled.model.attachments??[]).filter(a=>a.status!=="within-range");
  const low=r.bends.filter(b=>b.materialStatus==="below-limit");
  const missing=r.bends.filter(b=>b.materialStatus==="unknown");
  const topology=r.crossingIssues.length+constraints.length+r.passages.filter(p=>p.status!=="pass").length;
  return [
    {title:"幾何", state:r.geometryStatus==="pass"?"条件内":"要調整",
      detail:r.geometryStatus==="pass"?"標本化した中心線・管の間隔と曲率は検査条件内。":"間隔・曲率・交差・固定のいずれかが検査条件外。"},
    {title:"構造",state:topology?"要調整":"条件内",
      detail:topology?topology+"件の交差・通過・固定の条件外。":"経路の連続性と、登録した交差・束・固定の参照を確認。"},
    {title:"材料",state:low.length?"要調整":missing.length?"未確認":"条件内",
      detail:low.length?"曲げ半径の入力条件を超える水引が"+low.length+"本。":
        missing.length?"曲げ下限が未入力の水引が"+missing.length+"本。":"入力された曲げ半径の条件内。"},
    {title:"制作工程",state:"未確認",detail:"手で通す順序、作業余長、締め込みは実物で確認が必要。"},
    {title:"完成後",state:"未確認",detail:"固定強度、形の保持、用途に応じた動きは実物で確認が必要。"}
  ];
}
/** @param {{allowance:Record<string,number>}} workspace @param {Compiled} compiled */
export function materials(workspace, compiled) {
  return compiled.model.strands.map(c=>{
    const path=sum(c.points), extra=workspace.allowance[c.id]??null;
    return {id:c.id,color:c.color,path,extra,cut:extra===null?null:path+extra,ends:c.closed?0:2};
  });
}
