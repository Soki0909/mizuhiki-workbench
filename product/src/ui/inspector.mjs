// Selection-driven property panels. The same renderers fill the desktop
// inspector and the compact bottom sheet (DRY). They read through `ctx`
// and change the work only through ctx.commit / ctx actions.
import {palette,changeMaterial,curveScopes,splitMembership,joinOpenRoutes,addFixation,groupParts,moveGroup,calibrateUnits,derivedBundleNotice} from "../domain.mjs";
import {inspection,materials} from "../inspection.mjs";
import {recordCrossing,recordPassage,removeRelation,reversePassage} from "../structure.mjs";
import {extractAsset,extractionPreview} from "../assets.mjs";
import {assignStock,procurement,stockExample} from "../stock.mjs";
import {el,button,field,input,select,section,row,swatch,numberField,stateBadge} from "./dom.mjs";
import {toneGrid} from "./tones.mjs";
import {strandState,maxStrands} from "../strands.mjs";
import {knotTypes,families} from "../knots.mjs";
import {loadShape} from "../studio/shapes.mjs";
import {drawKnot} from "../studio/picture.mjs";
import {icon} from "../icons.mjs";

const tones={"条件内":"ok","要確認":"warn","要調整":"warn","未確認":"none","不成立":"danger"};

function head(panel,title,{sub,mark}={}){
  const h=el("div","","panel-head");
  const t=el("h2");
  if(mark)t.append(...[mark].flat());
  t.append(document.createTextNode(title));
  h.append(t);
  if(sub)h.append(el("span",sub,"sub"));
  panel.append(h);
  return h;
}

export function cordLabel(ctx,id){
  const i=ctx.model().strands.findIndex(c=>c.id===id);
  return "水引 "+(i+1);
}

/* ---------------- 設計 ---------------- */
export function renderDesign(ctx,panel){
  if(ctx.state.mode==="compare")return renderCompare(ctx,panel);
  if(ctx.derived())panel.append(el("p",derivedBundleNotice,"hint"));
  const ids=ctx.selected();
  if(!ids.length)return renderWork(ctx,panel);
  const cords=ctx.model().strands.filter(c=>ids.includes(c.id));
  const part=ctx.activePart();
  head(panel,ids.length===1?cordLabel(ctx,ids[0]):ids.length+"本の水引",
    {sub:part?ctx.partName(part):ids.length>1?"複数の部品":"",mark:cords.slice(0,5).map(c=>swatch(c.color))});
  renderColor(ctx,panel,ids,cords);
  if(part)renderStrands(ctx,panel,part);
  if(part)renderPlacement(ctx,panel,part);
  if(!ctx.derived()){
    renderShape(ctx,panel,ids);
    renderMaterial(ctx,panel,ids);
    if(ids.length===2)renderPair(ctx,panel,ids);
    if(part)renderRelations(ctx,panel,part);
  }
}

function renderWork(ctx,panel){
  const work=ctx.current(), model=ctx.model();
  head(panel,"作品",{sub:work.title});
  const s=section(panel,"構成");
  const kv=el("dl","","kv");
  const report=ctx.compiled().report;
  for(const [k,v] of [["水引",model.strands.length+" 本"],["部品",work.design.scene.instances.length+" 点"],
    ["交差",model.crossings.length+" 箇所"],["通過",(report.passages?.length??0)+" 件"],["固定",(model.attachments?.length??0)+" 件"],
    ["単位",ctx.units()]])kv.append(el("dt",k),el("dd",v));
  s.append(kv);
  if(!model.strands.length){
    const hint=el("p","","hint");
    hint.append(icon("info"),document.createTextNode("下の「輪」「描く」、または「追加」から結びを置いて始めます。"));
    section(panel,"").append(hint);
    return;
  }
  const pick=section(panel,"水引を選ぶ");
  const pills=el("div","","cord-pills");
  model.strands.forEach(({id,color},i)=>{
    const b=button("水引 "+(i+1),e=>ctx.select([id],{additive:e.shiftKey||e.ctrlKey||e.metaKey}),{key:"cord-"+id});
    b.prepend(swatch(color));
    pills.append(b);
  });
  pick.append(pills);
  pick.append(el("p","作業面で押すと束ごと選びます。1本だけは「1本ずつ」、追加は Shift または「＋」。","note"));
}

function renderCompare(ctx,panel){
  const saved=ctx.variants()[ctx.state.variant];
  head(panel,"現在案と保存案",{sub:saved?.title});
  const s=section(panel,"構成の差");
  const kv=el("dl","","kv");
  const second=ctx.secondary();
  kv.append(el("dt","水引"),el("dd","現在 "+ctx.model().strands.length+" 本／保存 "+(second?.strands.length??0)+" 本"),
    el("dt","部品"),el("dd","現在 "+ctx.current().design.scene.instances.length+" 点／保存 "+(saved?.design.scene.instances.length??0)+" 点"));
  s.append(kv);
  s.append(el("p","同じ角度・倍率で表示します。作業面のドラッグで両方を回します。","note"));
}

function renderColor(ctx,panel,ids,cords){
  const s=section(panel,"色");
  const now=new Set(cords.map(c=>c.color.toLowerCase()));
  s.append(toneGrid(now,color=>ctx.applyColor(ids,color)));
  const custom=el("label","","free"), picker=input("color",cords[0]?.color??palette[0][1]);
  picker.setAttribute("aria-label","自由な色を選ぶ");
  picker.addEventListener("change",()=>ctx.applyColor(ids,picker.value));
  custom.dataset.tip="自由な色";custom.append(picker);
  s.append(custom);
}

/** − n + stepper. Buttons, not a slider: each press is one physical cord, and it works by keyboard. */
export function stepper({value,min=1,max=maxStrands,label,unit="本",disabled=false,onChange,describe}){
  const box=el("div","","stepper");
  box.setAttribute("role","group");
  box.setAttribute("aria-label",label);
  const out=el("output",String(value),"stepper-value");
  const minus=button("",()=>onChange(value-1),{icon:"dash",className:"icon-button",name:label+"を1減らす",disabled:disabled||value<=min});
  const plus=button("",()=>onChange(value+1),{icon:"plus",className:"icon-button",name:label+"を1増やす",disabled:disabled||value>=max});
  out.append(el("span",unit,"unit"));
  box.append(minus,out,plus);
  if(describe)box.append(el("span",describe,"stepper-note"));
  return box;
}

function renderStrands(ctx,panel,part){
  const state=strandState(ctx.current(),part);
  if(!state)return;
  const s=section(panel,"本数");
  const total=state.groups>1?"各束 "+state.count+" 本・計 "+state.count*state.groups+" 本":"";
  s.append(stepper({value:state.count,label:"本数",disabled:Boolean(state.reason)||ctx.state.busy,
    describe:total,onChange:n=>ctx.setStrands(part,n)}));
  s.append(el("p",state.reason??(state.kind==="knot"?
    "型から作り直します。引いて変えた形は元に戻り、残る水引のIDと色は保ちます。":
    "中心の線に沿って平行に並べます。残る水引のIDと色は保ちます。"),"note"));
}

function renderPlacement(ctx,panel,part){
  const s=section(panel,"配置");
  const place=ctx.placement(part);
  const movable=ctx.isMovable(part)&&!ctx.derived();
  const u=ctx.units()==="mm"?"mm":"";
  const axes=el("div","","grid3");
  ["X","Y","Z"].forEach((axis,i)=>axes.append(numberField({axis,value:place.translation[i],unit:u,step:1,disabled:!movable,
    name:axis+" 位置",onCommit:v=>{const d=[0,0,0];d[i]=v-place.translation[i];ctx.moveActive(d);}})));
  s.append(axes);
  const second=el("div","","grid2");
  second.append(numberField({label:"角度",axis:"∠",value:place.angle,unit:"°",step:5,min:-180,max:180,disabled:!movable,
    name:"Z軸の角度",onCommit:v=>ctx.rotateActive(((v-place.angle+180)%360+360)%360-180)}));
  if(ctx.isResizable(part))second.append(numberField({label:"倍率",axis:"×",value:1,step:.05,min:.25,max:4,digits:2,
    name:"大きさの倍率（1で現在の大きさ）",onCommit:v=>ctx.scaleActive(v)}));
  s.append(second);
  row(s,button("複製",()=>ctx.duplicateActive(),{icon:"copy",disabled:!movable}),
    button("削除",()=>ctx.removeActive(),{icon:"trash",className:"danger",disabled:!movable,title:"部品を削除（Delete）"}));
  if(!movable&&!ctx.derived())s.append(el("p","同じ水引が別の部品へ続くため、この部品だけを動かすことはできません。","note"));
}

function renderShape(ctx,panel,ids){
  const candidates=curveScopes(ctx.current(),ids);
  if(!candidates.length)return;
  const s=section(panel,"形を数値で曲げる",{collapsible:true,open:false,key:"shape"});
  const scopes=select(candidates.map(x=>[x.id,ctx.partName(x.id)]),[ctx.state.scope,"split"].find(id=>candidates.some(x=>x.id===id)));
  scopes.addEventListener("change",()=>{ctx.state.scope=scopes.value;});
  s.append(field("区間",scopes));
  const position=input("number",ctx.state.position??48,{min:10,max:90,step:1});
  const magnitude=input("number",ctx.state.amount??1,{min:.05,max:40,step:.05});
  position.addEventListener("change",()=>{ctx.state.position=position.value;});
  magnitude.addEventListener("change",()=>{ctx.state.amount=magnitude.value;});
  const g=el("div","","grid2");
  g.append(field("区間内の位置（%）",position),field("変位（"+ctx.units()+"）",magnitude));
  s.append(g);
  row(s,...[["上へ",[0,1,0]],["下へ",[0,-1,0]],["奥へ",[0,0,-1]]].map(([label,axis])=>
    button(label,()=>ctx.commit(()=>ctx.checkModel("sculpt",ctx.current(),ids,scopes.value,axis.map(x=>x*Number(magnitude.value)),
      Number(position.value)/100),"選んだ水引の局所形状を変更しました。"),{name:label+"曲げる"})));
  s.append(el("p","作業面では「引く」で縁や端を直接動かせます。","note"));
  const bundle=section(panel,"区間の束",{collapsible:true,open:false,key:"bundle"});
  bundle.append(el("p","選んだ水引だけを、この区間で残りの束から分けたり、戻したりします。","note"));
  const bundled=(ctx.current().design.localBundles??[]).some(rule=>rule.members.some(m=>ids.includes(m.cord)));
  if(!bundled)bundle.append(el("p","選んだ水引は束になっていません。2本以上を選んで「再合流」で束にできます。","note"));
  row(bundle,button("分離",()=>ctx.commit(()=>splitMembership(ctx.current(),ids,scopes.value),"指定区間の束を分離しました。"),{name:"選んだ本を分離",disabled:!bundled}),
    button("再合流",()=>ctx.commit(()=>splitMembership(ctx.current(),ids,scopes.value,true),"指定区間で水引を再合流させました。"),
      {disabled:ids.length<2,name:"選んだ本を再合流"}));
}

function renderMaterial(ctx,panel,ids){
  const cords=ctx.model().strands;
  const s=section(panel,"材料",{collapsible:true,open:false,key:"material"});
  const lead=cords.find(c=>c.id===ids[0]);
  const work=ctx.current();
  const binding=work.design.materialByCord?.find(m=>m.cord===lead?.id);
  const previous=work.design.materials?.find(m=>m.id===binding?.material);
  const dia=input("number",String(lead?lead.radius*2:.8),{min:.05,step:.05});
  const rad=input("number",previous?.minBendRadius??"",{min:.1,step:.1,placeholder:"未入力"});
  const g=el("div","","grid2");
  g.append(field("径（"+ctx.units()+"）",dia),field("最小曲げ半径",rad));
  s.append(g);
  if(ctx.units()!=="mm")s.append(el("p","曲げ半径を検査するには、制作でmm尺度を設定します。","note"));
  row(s,button("材料条件を適用",()=>ctx.commit(()=>changeMaterial(ctx.current(),ids,
    {diameter:Number(dia.value),minBend:rad.value===""?null:Number(rad.value)}),"材料条件を更新し、再検査しました。")));
}

function renderPair(ctx,panel,ids){
  const s=section(panel,"2本の関係",{collapsible:true,open:true,key:"pair"});
  row(s,button("交差を作品上で選ぶ",()=>ctx.startCrossingPick(),{icon:"crossing"}));
  s.append(el("p","別々の部品の経路を一本につなげます。先に選んだ水引のIDと色を引き継ぎます。","note"));
  row(s,button("終端→始端でつなぐ",()=>ctx.commit(()=>joinOpenRoutes(ctx.current(),...ids),"一本の連続経路を作成し、形状を検査しました。"),{name:"終端から始端へつなぐ"}),
    button("終端どうしをつなぐ",()=>ctx.commit(()=>joinOpenRoutes(ctx.current(),...ids,true),"経路の向きを反転し、一本に連結しました。")));
}

function renderRelations(ctx,panel,part){
  const work=ctx.current(), options=ctx.partChoices();
  const s=section(panel,"固定・グループ・抽出",{collapsible:true,open:false,key:"relations"});
  if(options.length>1){
    s.append(el("h3","物理的な固定"));
    const other=select(options.filter(x=>x[0]!==part));
    const gap=input("number",5,{min:.1,max:200,step:.1});
    const g=el("div","","grid2");
    g.append(field("固定先の部品",other),field("隙間の上限（"+ctx.units()+"）",gap));
    s.append(g);
    row(s,button("端を固定として登録",()=>ctx.commit(()=>addFixation(ctx.current(),part,other.value,Number(gap.value)),
      "両端の固定関係を登録し、隙間を再検査しました。")));
    const attached=ctx.model().attachments??[];
    if(attached.length){
      const ul=el("ul","","readout");
      for(const a of attached)ul.append(el("li",a.id+" · "+(a.status==="within-range"?"隙間は条件内":"隙間を要確認")+"（"+ctx.fmt(a.gap)+" "+ctx.units()+"）"));
      s.append(ul);
    }
    s.append(el("p","両端の位置と隙間を検査します。接着や結びの工程・保持力は未確認です。","note"));
    s.append(el("h3","編集用グループ"));
    const members=el("div","","grid2");
    const chosen=new Set();
    for(const [id,name] of options){
      const control=input("checkbox");
      control.checked=id===part;
      if(control.checked)chosen.add(id);
      control.addEventListener("change",()=>{if(control.checked)chosen.add(id);else chosen.delete(id);});
      const l=el("label","","row");l.append(control,el("span",name));members.append(l);
    }
    s.append(members);
    row(s,button("グループにする",()=>ctx.commit(()=>groupParts(ctx.current(),[...chosen]),"編集用グループを作りました。")));
    const groups=Object.entries(work.groups);
    if(groups.length){
      const pick=select(groups.map(([id,values])=>[id,values.map(ctx.partName).join("・")]));
      const step=input("number",5,{step:.1});
      const g2=el("div","","grid2");g2.append(field("グループ",pick),field("右へ（"+ctx.units()+"）",step));
      s.append(g2);
      row(s,button("グループを移動",()=>ctx.commit(()=>moveGroup(ctx.current(),ctx.current().groups[pick.value],[Number(step.value),0,0]),"グループを移動しました。")));
    }
  }
  s.append(el("h3","部分を資産に保存"));
  const name=input("text",ctx.partName(part)+"の区間",{maxLength:60});
  s.append(field("資産名",name));
  const startAt=input("number",0,{min:0,max:100,step:.1}),endAt=input("number",100,{min:0,max:100,step:.1});
  const g=el("div","","grid2");
  g.append(field("経路内の開始（%）",startAt),field("経路内の終了（%）",endAt));
  s.append(g);
  const info=el("div");
  s.append(info);
  function describe(){
    info.replaceChildren();
    try{
      if(startAt.value===""||endAt.value==="")throw new Error("開始と終了の割合を入力してください。");
      const from=Number(startAt.value)/100,to=Number(endAt.value)/100;
      const preview=extractionPreview(ctx.current(),part,ctx.selected(),from,to);
      info.append(el("p","対象 "+preview.sources.length+"経路片。端 "+preview.ends+"個（新しい境界 "+preview.introducedEnds+"個）。","note"));
      const omitted=[["固定",preview.external.length],["交差",preview.omittedCrossings],["通過",preview.omittedPassages],
        ["局所束",preview.omittedBundles],["曲げ条件",preview.omittedMaterials],["余長",preview.omittedAllowance],
        ["販売単位",preview.omittedStock]].filter(([,count])=>count>0);
      if(omitted.length)info.append(el("p","引き継がない記録："+omitted.map(([label,count])=>label+" "+count+"件").join("、")+"。","note"));
      row(info,button("対象区間を資産に保存",()=>ctx.commit(()=>extractAsset(ctx.current(),part,ctx.selected(),name.value,from,to),
        "元作品を保持し、選んだ区間をライブラリへ保存しました。")));
    }catch(error){info.append(el("p",error.message,"note"));}
  }
  startAt.addEventListener("input",describe);
  endAt.addEventListener("input",describe);
  describe();
}

/* ---------------- 検査 ---------------- */
export function renderCheck(ctx,panel){
  head(panel,"制作可能性",{sub:"検査した条件と未確認"});
  const s=section(panel,"五つの観点");
  const list=el("ul","","status-list");
  for(const check of inspection(ctx.compiled())){
    const item=el("li");
    item.append(el("strong",check.title),el("span"),stateBadge(check.state,tones[check.state]??"none"),el("p",check.detail));
    list.append(item);
  }
  s.append(list);
  s.append(el("p","検査の通過は、実物として作れることの保証ではありません。工程と完成後の保持は実物で確認します。","note"));
  const report=ctx.compiled().report, model=ctx.model();
  const info=section(panel,"構造");
  const kv=el("dl","","kv");
  kv.append(el("dt","水引"),el("dd",model.strands.length+" 本"),el("dt","交差"),el("dd",model.crossings.length+" 箇所"),
    el("dt","通過"),el("dd",report.passages.length+" 件"),el("dt","固定"),el("dd",(model.attachments?.length??0)+" 件"));
  info.append(kv);
  const local=report.localBundles??[];
  if(local.length){
    const byInstance=new Map();
    for(const bundle of local){
      const start=bundle.members[0].route[0].instance;
      byInstance.set(start,[...(byInstance.get(start)??[]),bundle.members.length+" 本"]);
    }
    const ul=el("ul","","readout");
    for(const [id,counts] of byInstance)ul.append(el("li",ctx.partName(id)+" · "+counts.join(" ＋ ")));
    info.append(ul);
  }
  if(!ctx.derived()&&model.strands.length)renderRelationControls(ctx,panel);
}

function renderRelationControls(ctx,panel){
  const cords=ctx.current().design.scene.cords;
  const labels=cords.map((c,i)=>[c.id,"水引 "+(i+1)+" · "+ctx.partName(c.route[0].instance)]);
  const choices=[["z","正面（＋Z）"],["-z","裏面（−Z）"],["x","側面（＋X）"],["-x","反対側面（−X）"],["y","上方（＋Y）"],["-y","下方（−Y）"]];
  const crossings=section(panel,"交差の登録",{collapsible:true,open:false,key:"crossings"});
  crossings.append(el("p","作業面で2本を選び、下の「交差」から選ぶこともできます。ここでは見る方向を指定して探せます。","note"));
  const prefer=ctx.selected();
  const first=select(labels,prefer[0]),second=select(labels,prefer[1]??labels[1]?.[0]),axis=select(choices);
  crossings.append(field("先に指定する水引",first),field("もう一方の水引",second),field("交差を見る方向",axis));
  const results=el("div");
  let generation=0;
  const parameters=()=>[first.value,second.value,axis.value].join("/");
  const search=button("交差候補を探す",async()=>{
    search.disabled=true;
    const version=++generation, query=parameters();
    results.replaceChildren(el("p","経路に沿って交差候補を確認しています…","note"));
    const original=ctx.current();
    try{
      const hits=await ctx.checkModel("crossings",original,first.value,second.value,axis.value);
      if(ctx.current()!==original||!results.isConnected||version!==generation||query!==parameters())return;
      results.replaceChildren();
      if(!hits.length){results.append(el("p","この方向では、上下を区別できる交差候補は見つかりませんでした。","note"));return;}
      const pick=select(hits.map((h,i)=>[i,"候補 "+(i+1)+" · "+(h.firstOver?"先の水引が上":"もう一方が上")+" · 高さ差 "+ctx.fmt(h.depth)]));
      results.append(field("登録する交差",pick));
      const point=el("p","","note");
      results.append(point);
      const preview=()=>{
        const hit=hits[Number(pick.value)];
        ctx.locate(hit.point);
        point.textContent="位置 "+hit.point.map(ctx.fmt).join(" / ")+" "+ctx.units();
      };
      pick.addEventListener("change",preview);
      preview();
      row(results,button("選んだ交差を登録",()=>{
        if(ctx.current()!==original||version!==generation||query!==parameters())return;
        return ctx.commit(()=>recordCrossing(ctx.current(),hits[Number(pick.value)]),"設計上の投影と上下関係を作品に記録しました。");
      },{primary:true}));
    }catch(error){if(version===generation)results.replaceChildren(el("p",error.message,"note"));}
    finally{if(version===generation)search.disabled=false;}
  });
  for(const control of [first,second,axis])control.addEventListener("change",()=>{
    generation++;search.disabled=false;results.replaceChildren();ctx.locate(null);
  });
  row(crossings,search);crossings.append(results);
  const passage=section(panel,"輪への通過",{collapsible:true,open:false,key:"passages"});
  const loop=select(labels.filter(([id])=>cords.find(c=>c.id===id).closed));
  const traveler=select(labels.filter(([id])=>!cords.find(c=>c.id===id).closed));
  const direction=select(choices);
  passage.append(field("閉じた輪",loop),field("通す水引",traveler),field("通す方向",direction));
  if(!loop.options.length)passage.append(el("p","閉じた輪が必要です。「輪」または「追加」の葉は閉じた経路です。","note"));
  row(passage,button("通過を指定して検査",()=>ctx.commit(()=>recordPassage(ctx.current(),loop.value,traveler.value,direction.value),
    "通過の意図を登録しました。検査に現在の条件を表示します。"),{disabled:!loop.options.length||!traveler.options.length}));
  const report=ctx.compiled().report;
  const existing=[...(ctx.current().design.scene.crossings??[]).map(c=>[c.id,"crossings","交差 "+c.id]),
    ...(report.passages??[]).map(c=>[c.id,"passages","通過 "+c.id+" · "+({pass:"条件内",issues:"要調整",indeterminate:"未確認"}[c.status]??c.status)])];
  if(existing.length){
    const reg=section(panel,"登録済みの関係");
    for(const [id,kind,label] of existing){
      const observed=kind==="crossings"?ctx.model().crossings.find(c=>c.id===id)?.over.point:
        report.passages.find(p=>p.id===id)?.hits?.find(h=>h.state==="through")?.point;
      const r=el("div","","relation");
      r.append(el("span",label),
        button("",()=>ctx.locate(observed),{icon:"fit",className:"icon-button",disabled:!observed,name:label+" の箇所を見る"}),
        kind==="crossings"?button("",()=>ctx.flipCrossing(id),{icon:"crossing",className:"icon-button",name:label+" の上下を反転"}):
          button("",()=>ctx.commit(()=>reversePassage(ctx.current(),id),"指定方向を反転し、通過を再検査しました。"),{icon:"refresh",className:"icon-button",name:label+" の方向を反転"}),
        button("",()=>ctx.commit(()=>removeRelation(ctx.current(),kind,id),"関係の登録を解除しました。"),{icon:"unlink",className:"icon-button",name:label+" を解除"}));
      reg.append(r);
    }
  }
}

/* ---------------- 制作 ---------------- */
export function renderMake(ctx,panel){
  head(panel,"制作参照",{sub:"編集は止めています"});
  const units=ctx.units(), derived=ctx.derived(), work=ctx.current();
  if(units!=="mm"&&!derived){
    const scale=section(panel,"作品の尺度");
    const mm=input("number","",{min:.01,max:100,step:.01,placeholder:"未設定"});
    scale.append(field("設計単位1に相当するmm",mm));
    row(scale,button("尺度を適用",()=>ctx.commit(()=>calibrateUnits(ctx.current(),Number(mm.value)),"作品をmmで表示します。",{reframe:true})));
    scale.append(el("p","実物の長さと購入量の試算に使います。","note"));
  }else if(work.calibration)section(panel,"作品の尺度").append(el("p","1設計単位 = "+ctx.fmt(work.calibration)+" mm（入力値）","note"));
  const list=section(panel,"水引と経路長");
  const rows=materials(work,ctx.compiled());
  rows.forEach((m,i)=>{
    const card=el("div","","cord-card");
    const h=el("header");
    const color=ctx.model().strands.find(c=>c.id===m.id)?.color;
    h.append(...(color?[swatch(color)]:[]),el("strong","水引 "+(i+1)),el("span",ctx.fmt(m.path)+" "+units,"number"));
    card.append(h,el("p","端 "+m.ends+" · 切り出し "+(m.cut===null?"未計算":ctx.fmt(m.cut)+" "+units),"note"));
    if(!derived){
      const extra=input("number",m.extra??"",{min:0,step:.1,placeholder:"未入力"});
      extra.setAttribute("aria-label","水引 "+(i+1)+" の制作余長（"+units+"）");
      const r=el("div","","row");
      const f=field("制作余長（"+units+"）",extra);f.style.flex="1";
      r.append(f,button("反映",()=>ctx.commit(()=>{
        const w=structuredClone(ctx.current());
        if(extra.value==="")delete w.allowance[m.id];
        else w.allowance[m.id]=Number(extra.value);
        return w;
      },"余長を保存しました。"),{key:"allowance-"+m.id,name:"水引 "+(i+1)+" の余長を反映"}));
      r.lastChild.style.alignSelf="flex-end";r.lastChild.style.flex="0 0 auto";
      card.append(r);
    }
    list.append(card);
  });
  list.append(el("p","経路長は完成形の中心線の長さです。制作余長・購入量とは区別します。","note"));
  const order=section(panel,"購入量（試算）");
  const estimate=procurement(work,rows);
  if(derived){
    order.append(el("p","この作品の購入量は未計算です。","note"));
    row(order,button("制作メモを書き出す",()=>ctx.exportMaking(rows,estimate),{icon:"download"}));
    return;
  }
  order.append(el("p",estimate.scaleMissing?"未計算。mm尺度・余長・材料の販売単位を入力してください。":
    "入力値による試算です。実際の販売色、切りしろと余長は制作前に確認してください。","note"));
  if(estimate.groups.length){
    const ul=el("ul","","readout");
    for(const g of estimate.groups)ul.append(el("li",g.profile.label+"／"+g.color+"　"+g.stockPieces+"本分・"+g.packs+"包装（"+g.cuts+"本切出し）"));
    order.append(ul);
  }
  if(estimate.missing>0)order.append(el("p","余長や販売情報が未入力の水引 "+estimate.missing+"本は試算外。","note"));
  if(estimate.tooLong>0)order.append(el("p","販売長に納まらない水引 "+estimate.tooLong+"本は要調整。","note"));
  const chosen=ctx.selected();
  const stock=section(panel,"販売単位",{collapsible:true,open:false,key:"stock"});
  if(!chosen.length)stock.append(el("p","作業面で水引を選ぶと、その水引に販売単位を割り当てられます。","note"));
  const profile=work.stock[chosen[0]];
  const name=input("text",profile?.label??"",{maxLength:100,placeholder:"材料名"});
  const sale=input("number",profile?.length??"",{min:1,max:10000,step:.1});
  const pack=input("number",profile?.pack??1,{min:1,max:10000,step:1});
  const kerf=input("number",profile?.kerf??0,{min:0,step:.1});
  const g=el("div","","grid3");
  g.append(field("販売長（mm）",sale),field("1包装の本数",pack),field("切りしろ（mm）",kerf));
  stock.append(field("購入する材料名",name),g);
  row(stock,button("販売単位を適用",()=>ctx.commit(()=>assignStock(ctx.current(),chosen,{label:name.value,length:Number(sale.value),
    pack:Number(pack.value),kerf:Number(kerf.value)}),"販売条件を反映しました。"),{disabled:!chosen.length}),
    button("90cm×50本の例",()=>ctx.commit(()=>assignStock(ctx.current(),chosen,stockExample),"製品例の販売長と包装本数を割り当てました。"),{disabled:!chosen.length,name:"90cm×50本の例を適用"}),
    button("割当を解除",()=>ctx.commit(()=>assignStock(ctx.current(),chosen,null),"販売条件の割当を解除しました。"),{disabled:!profile}));
  const cite=el("a","販売例の出典");cite.href=stockExample.source;cite.target="_blank";cite.rel="noreferrer";stock.append(cite);
  row(section(panel,""),button("制作メモを書き出す",()=>ctx.exportMaking(rows,estimate),{icon:"download"}));
}

/* ---------------- 構成（一覧） ---------------- */
export function renderTree(ctx,container){
  const filter=input("search","",{placeholder:"絞り込み"});
  filter.setAttribute("aria-label","一覧を絞り込む");
  filter.value=ctx.state.outlineQuery??"";
  const list=el("ul","","tree");
  const draw=()=>{
    const q=filter.value.trim().normalize("NFKC").toLowerCase();
    ctx.state.outlineQuery=filter.value;
    list.replaceChildren();
    const scene=ctx.current().design.scene, strands=ctx.model().strands, chosen=new Set(ctx.selected());
    // A scene cord may yield several strands (legacy generated bundles: id, id.1, id.2 …).
    const strandsOf=cord=>strands.map((s,index)=>({s,index})).filter(({s})=>s.id===cord.id||s.id.startsWith(cord.id+"."));
    for(const placement of scene.instances){
      const name=ctx.partName(placement.id);
      const rows=scene.cords.filter(c=>c.route.some(r=>r.instance===placement.id))
        .flatMap(c=>strandsOf(c).map(item=>({...item,cord:c})));
      const visible=rows.filter(({index})=>(name+" 水引 "+(index+1)).normalize("NFKC").toLowerCase().includes(q));
      if(q&&!visible.length)continue;
      const li=el("li");
      const all=rows.length&&rows.every(({s})=>chosen.has(s.id));
      const b=button(name,e=>ctx.selectPart(placement.id,{additive:e.shiftKey||e.ctrlKey||e.metaKey}),
        {active:all,key:"outline-"+placement.id,className:"part-row",name:"部品 "+name});
      b.prepend(icon("layers"));
      b.append(el("span",rows.length+"本","meta"));
      li.append(b);
      const sub=el("ul");
      for(const {s:strand,index,cord} of visible){
        const item=el("li");
        const cb=button("水引 "+(index+1),e=>ctx.select([strand.id],{additive:e.shiftKey||e.ctrlKey||e.metaKey}),
          {active:chosen.has(strand.id),key:"outline-"+strand.id,name:"水引 "+(index+1)+"（"+name+"）"});
        cb.prepend(swatch(strand.color));
        if(cord.route.length>1)cb.append(el("span","→ "+new Set(cord.route.map(r=>r.instance)).size+"部品","meta"));
        item.append(cb);sub.append(item);
      }
      li.append(sub);
      list.append(li);
    }
    if(!list.childElementCount)list.append(el("li",q?"一致する項目がありません。":"部品を追加すると、ここに表示されます。","note"));
  };
  filter.addEventListener("input",draw);
  draw();
  container.append(filter,list);
}

/* ---------------- 追加 ---------------- */
export function renderAdd(ctx,container){
  const disabled=ctx.derived()||ctx.state.mode==="compare";
  const count=ctx.state.addCount;
  const top=el("div","","add-count");
  top.append(el("span","置く本数","menu-label"),stepper({value:count,label:"置く本数",disabled,
    onChange:n=>ctx.setAddCount(n)}));
  container.append(top);
  const item=(grid,label,detail,glyph,action,opts={})=>{
    const b=button("",action,{disabled:disabled||opts.disabled,key:"add-"+(opts.key??label),name:opts.name});
    if(typeof glyph==="string"){glyph=icon(glyph);glyph.classList.add("glyph");}
    b.append(glyph,el("span",label));
    if(detail)b.append(el("small",detail));
    grid.append(b);
  };
  // Knots come first: placing a known knot is how most works begin.
  container.append(el("h3","結びの型","menu-label"));
  for(const family of families){
    const knots=el("div","","add-grid");
    for(const type of knotTypes.filter(t=>t.family===family.key&&!t.like))item(knots,type.label,type.aka??"",knotPicture(type,count),()=>ctx.addKnot(type.key,count),
      {key:type.key,name:type.label+"を"+count+"本"+(type.bundles?"ずつ"+type.bundles+"束":"")+"で置く"});
    container.append(el("h4",family.label,"menu-label"),knots);
  }
  container.append(el("h3","形","menu-label"));
  const basic=el("div","","add-grid");
  item(basic,"輪",count+"本の閉じた輪","loop",()=>ctx.insertLoop(count),{name:"輪を"+count+"本で置く"});
  item(basic,"葉",count+"本の閉じた葉","leaf",()=>ctx.addLeaf(count),{name:"葉を"+count+"本で置く"});
  item(basic,"経路",count+"本で描く","pen",()=>ctx.startPath(),{name:"経路を"+count+"本で描く"});
  container.append(basic);
  const assets=ctx.current().assets;
  if(assets.length){
    container.append(el("h3","マイライブラリ","menu-label"));
    const g=el("div","","add-grid");
    for(const asset of assets){
      const b=button("",()=>ctx.placeAsset(asset.id),{disabled,key:"asset-"+asset.id});
      const glyph=icon("layers");glyph.classList.add("glyph");
      b.append(glyph,el("span",asset.title),el("small","端 "+asset.provenance.introducedEnds+"箇所が新しい境界"));
      g.append(b);
    }
    container.append(g);
  }
  // Sources of the knot types: each shape follows the crossing order read from these figures.
  const sources=el("details","","sources");
  sources.append(el("summary","結びの型の出典"));
  const list=el("ul");
  for(const type of knotTypes){
    const a=el("a",type.label+" — "+type.by);a.href=type.source;a.target="_blank";a.rel="noreferrer";
    const li=el("li");li.append(a);list.append(li);
  }
  sources.append(list,el("p","図の交差順を写した形です。実際に結べるか、締めた形は制作で確かめてください。","note"));
  container.append(sources);
  if(disabled)container.append(el("p",derivedBundleNotice,"note"));
  drawPictures(container);
}
/** Pictures of the knots as they would be placed. Each is drawn once and kept, as this panel is rebuilt often. */
const pictures=new Map(), waiting=new Map();
function knotPicture(type,count){
  const key=type.key+"/"+count;
  if(!pictures.has(key)){
    const canvas=el("canvas");canvas.width=canvas.height=144;canvas.setAttribute("aria-hidden","true");
    pictures.set(key,canvas);waiting.set(canvas,[type,count]);
  }
  return pictures.get(key);
}
async function drawPictures(container){
  for(const canvas of container.querySelectorAll("canvas")){
    if(!waiting.has(canvas))continue;
    // One at a time, so a press never waits for the whole list.
    await new Promise(done=>setTimeout(done));
    if(!canvas.isConnected)return;
    const [type,count]=waiting.get(canvas)??[];
    if(!type)continue;
    try{
      const shape=await loadShape(type.key,count);
      drawKnot(canvas,shape,shape.lanes.map((_,i)=>palette[(Math.floor(i/count)*3+i%count)%palette.length][1]));
      waiting.delete(canvas);
    }catch{return;/* The names still work; the next time the panel opens it tries again. */}
  }
}
