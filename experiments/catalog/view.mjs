const labels = {
  trace:"資料から採点",partial:"範囲限定",generated:"計算モデル",
  reviewed:"採点待ち",obscured:"別視点の資料待ち",index:"名称・分類の確認"
};
const model = entry=>["trace","partial","generated"].includes(entry.status);
const normalize = value=>value.normalize("NFKC").toLocaleLowerCase("ja");
const byId = id=>document.getElementById(id);

function child(parent,tag,value,className) {
  const element = document.createElement(tag);
  element.textContent = value;
  if (className) element.className = className;
  parent.append(element);
  return element;
}

async function start() {
  const response = await fetch("./catalog.json");
  if (!response.ok) throw new Error("台帳を読み込めません");
  const {entries,sources} = await response.json();
  const query = byId("query"), filter = byId("filter"), results = byId("results");
  const searchable = entries.map(entry=>({
    entry,text:normalize([entry.name,entry.family,...entry.aliases,entry.locator,entry.note,
      ...entry.sources.map(id=>sources[id].author)].join(" "))
  }));

  function render() {
    const terms = normalize(query.value).trim().split(/\s+/u);
    const view = filter.value;
    const shown = searchable.filter(({entry,text})=>terms.every(term=>text.includes(term)) &&
      (view==="all" || view==="model"&&model(entry) || view==="pending"&&!model(entry) || view===entry.status));
    results.replaceChildren();
    byId("result-count").textContent = `${shown.length}件 / 台帳 ${entries.length}件 · 出典 ${Object.keys(sources).length}件`;
    for (const {entry} of shown) {
      const card = child(results,"article","");
      child(card,"h2",entry.name);
      if (entry.aliases.length) child(card,"p",entry.aliases.join("・"),"card-aliases");
      const counts = model(entry) ? ` · ${entry.cords}経路 / ${entry.crossings}交差` :
        entry.cords ? ` · 資料に ${entry.cords}本の例` : "";
      child(card,"p",entry.family+" · "+labels[entry.status]+counts,"card-meta");
      child(card,"p",entry.note);
      const refs = child(card,"p",entry.locator+" ","card-sources");
      entry.sources.forEach((id,i)=>{
        if (i) refs.append(" · ");
        const source = sources[id], link = child(refs,"a",source.author);
        link.href = source.url;
        link.title = source.title;
      });
      if (model(entry)) {
        const actions = child(card,"p","","card-actions");
        child(actions,"a","3Dで開く").href = "../scene/?knot="+entry.id;
        const json = child(actions,"a","JSON");
        json.href = "./models/"+entry.id+".json";
        json.download = entry.id+".json";
      }
    }
  }

  query.addEventListener("input",render);
  filter.addEventListener("change",render);
  render();
}

start().catch(error=>{ byId("result-count").textContent = error.message; });
