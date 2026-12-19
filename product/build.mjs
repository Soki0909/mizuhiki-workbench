import {cp,mkdir,readFile,readdir,writeFile} from "node:fs/promises";
import {buildBundle} from "../experiments/tokyo/bundle.mjs";
import {makeWorkspace,validateWorkspace,palette} from "./src/domain.mjs";
const root=new URL("./",import.meta.url), out=new URL("dist/",root);
const read=(path)=>readFile(new URL(path,root),"utf8").then(JSON.parse);
export async function build(){
  const trace=await read("../experiments/awaji/trace.json");
  const colors=palette.map(p=>p[1]);
  const bundle=buildBundle(trace,{format:"mizuhiki-bundle",version:1,template:trace.id,count:3,diameter:.8,gap:.25,fit:"grow",colors});
  const awaji=makeWorkspace({format:"mizuhiki-design",version:1,scene:bundle.scene},"あわじ結び");
  awaji.names.main="あわじ結び";
  const local=makeWorkspace(await read("../experiments/scene/local-bundles-design.json"),"分離と再合流");
  local.names={entry:"合流前",split:"分岐の区間",return:"再合流",exchange:"並び替えの区間",exit:"終端側"};
  validateWorkspace(awaji);
  validateWorkspace(local);
  const app=new URL("product/",out);
  await mkdir(app,{recursive:true});
  await cp(new URL("src/",root),new URL("src/",app),{recursive:true});
  for(const f of ["index.html","style.css"]) await cp(new URL(f,root),new URL(f,app));
  const libs={
    "awaji":["geometry.mjs","renderer.mjs"],
    "scene":["design.mjs","design-sculpt.mjs","design-constraints.mjs","format.mjs","local-bundles.mjs","loop-passage.mjs"]
  };
  for(const [group,files] of Object.entries(libs)){
    const target=new URL("experiments/"+group+"/",out);
    await mkdir(target,{recursive:true});
    for(const f of files) await cp(new URL("../experiments/"+group+"/"+f,root),new URL(f,target));
  }
  await writeFile(new URL("library.json",app),JSON.stringify({awaji,local}));
  const entries=await readdir(out,{recursive:true,withFileTypes:true});
  const stats={templates:2,modules:entries.filter(e=>e.isFile()&&e.name.endsWith(".mjs")).length};
  console.log(JSON.stringify(stats));
  return out;
}
if(process.argv[1]&&new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].replaceAll("\\","/").split("/").at(-1))) await build();
