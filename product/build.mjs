import {cp,mkdir,readFile,readdir,writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {buildBundle} from "../experiments/tokyo/bundle.mjs";
import {knotTypes} from "./src/knots.mjs";
import {loose} from "./src/studio/shapes.mjs";
import {makeWorkspace,validateWorkspace,palette,addPath} from "./src/domain.mjs";
const root=new URL("./",import.meta.url), out=new URL("dist/",root);
const read=(path)=>readFile(new URL(path,root),"utf8").then(JSON.parse);
export async function build(){
  const trace=await read("../experiments/awaji/trace.json");
  const colors=palette.map(p=>p[1]);
  const bundle=buildBundle(trace,{format:"mizuhiki-bundle",version:1,template:trace.id,count:3,diameter:.8,gap:.25,fit:"grow",colors});
  const awaji=makeWorkspace({format:"mizuhiki-design",version:1,scene:bundle.scene},"あわじ結び");
  // The opening knot records its type and count so 本数 can regenerate it.
  awaji.design.scene.parts[0].provenance={...awaji.design.scene.parts[0].provenance,template:"awaji",count:3};
  // Traces for 結びの型 (generated per count in the worker; see src/knots.mjs). "reef" serves works made earlier.
  const standard=knotTypes.map(type=>type.key);
  const knots={reef:await read("../experiments/catalog/traces/reef.json")};
  for(const key of standard)knots[key]=await read("knots/traces/"+key+".json");
  awaji.names.main="あわじ結び";
  const local=makeWorkspace(await read("../experiments/scene/local-bundles-design.json"),"分離と再合流");
  local.names={entry:"合流前",split:"分岐の区間",return:"再合流",exchange:"並び替えの区間",exit:"終端側"};
  const ringInput=await read("../tests/fixtures/guarded-aperture.json");
  delete ringInput.passages;
  const ring=makeWorkspace(ringInput,"交差と通過");
  ring.names={ring:"閉じた輪",route:"通す経路"};
  const first=addPath(ring,[[29,-9,5],[62,9,5]],"上を通る経路",palette[0][1]);
  const structure=addPath(first.workspace,[[29,9,1],[62,-9,1]],"下を通る経路",palette[3][1]).workspace;
  validateWorkspace(awaji);
  validateWorkspace(local);
  validateWorkspace(structure);
  const app=new URL("product/",out);
  await mkdir(app,{recursive:true});
  await cp(new URL("src/",root),new URL("src/",app),{recursive:true});
  const shell=["index.html","theme.css","studio.css","edit/index.html","style.css","manifest.webmanifest",
    "icons/app-192.png","icons/app-512.png","icons/maskable-512.png","icons/apple-180.png","icons/favicon-16.png","icons/favicon-32.png",
    "fonts/display.woff2","fonts/text-500.woff2","fonts/text-700.woff2","knots/shapes/index.json","knots/shapes/knots.bin",
    ...standard.filter(key=>!loose.has(key)).map(key=>"knots/tight/"+key+".bin"),
    ...knotTypes.filter(type=>type.solid).map(({key})=>"knots/solid/"+key+".bin"),
    ...standard.map(key=>"knots/traces/"+key+".json")];
  for(const folder of ["icons/","edit/","fonts/","knots/shapes/","knots/solid/","knots/tight/","knots/traces/"])await mkdir(new URL(folder,app),{recursive:true});
  for(const f of shell) await cp(new URL(f,root),new URL(f,app));
  const libs={
    "awaji":["geometry.mjs","renderer.mjs","model.mjs"],
    "catalog":["observations.mjs"],
    "tokyo":["bundle.mjs"],
    "scene":["design.mjs","design-sculpt.mjs","design-constraints.mjs","format.mjs","local-bundles.mjs","loop-passage.mjs"]
  };
  for(const [group,files] of Object.entries(libs)){
    const target=new URL("experiments/"+group+"/",out);
    await mkdir(target,{recursive:true});
    for(const f of files) await cp(new URL("../experiments/"+group+"/"+f,root),new URL(f,target));
  }
  // The bare address of a static host leads to the app.
  await writeFile(new URL("index.html",out),'<!doctype html><html lang="ja"><meta charset="utf-8"><title>ユイゾメ｜水引の色を変えられるWebアプリ</title><meta http-equiv="refresh" content="0;url=./product/"><a href="./product/">ユイゾメを開く</a></html>\n');
  await writeFile(new URL("library.json",app),JSON.stringify({awaji,local,structure,knots}));
  const modules=(await readdir(new URL("src/",root),{recursive:true})).map(file=>file.replaceAll("\\","/")).filter(file=>file.endsWith(".mjs")).sort();
  // Pages are cached under their folder: some hosts redirect index.html there, and a redirected copy cannot open a page.
  const assets=[...shell.map(file=>file.replace(/index\.html$/,"")||"./"),"library.json",...modules.map(file=>"src/"+file),
    ...Object.entries(libs).flatMap(([group,files])=>files.map(file=>"../experiments/"+group+"/"+file))];
  const serviceWorker=await readFile(new URL("sw.js",root),"utf8");
  const hash=createHash("sha256").update(serviceWorker);
  const verifiedAssets=[];
  for(const url of assets){
    const bytes=await readFile(new URL(url.endsWith("/")?url+"index.html":url,app));
    const integrity="sha256-"+createHash("sha256").update(bytes).digest("base64");
    hash.update(url+"\0").update(integrity);
    verifiedAssets.push([url,integrity]);
  }
  await writeFile(new URL("sw.js",app),
    "const release="+JSON.stringify({id:hash.digest("hex").slice(0,20),assets:verifiedAssets})+";\n"+serviceWorker);
  const entries=await readdir(out,{recursive:true,withFileTypes:true});
  const stats={templates:3,modules:entries.filter(e=>e.isFile()&&e.name.endsWith(".mjs")).length};
  console.log(JSON.stringify(stats));
  return out;
}
if(process.argv[1]&&new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].replaceAll("\\","/").split("/").at(-1))) await build();
