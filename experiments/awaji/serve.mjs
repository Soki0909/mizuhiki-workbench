import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";

const types = {
  "/index.html":"text/html",
  "/style.css":"text/css",
  "/demo.mjs":"text/javascript",
  "/model.mjs":"text/javascript",
  "/renderer.mjs":"text/javascript",
  "/geometry.mjs":"text/javascript",
  "/trace.json":"application/json",
  "/trace-awaji-photo.json":"application/json",
  "/trace-eight.json":"application/json"
};

const sceneFiles = {
  "/scene/index.html":"text/html",
  "/scene/scene.css":"text/css",
  "/scene/format.mjs":"text/javascript",
  "/scene/design.mjs":"text/javascript",
  "/scene/local-bundles.mjs":"text/javascript",
  "/scene/local-bundles-design.json":"application/json",
  "/scene/design-constraints.mjs":"text/javascript",
  "/scene/design-edit.mjs":"text/javascript",
  "/scene/design-sculpt.mjs":"text/javascript",
  "/scene/design-detour.mjs":"text/javascript",
  "/scene/swept-design.json":"application/json",
  "/scene/swept-clearance.mjs":"text/javascript",
  "/scene/loop-passage.mjs":"text/javascript",
  "/scene/guarded-design.json":"application/json",
  "/scene/design.schema.json":"application/json",
  "/scene/spatial-design.json":"application/json",
  "/scene/spatial-crossing.json":"application/json",
  "/scene/derived-design.json":"application/json",
  "/scene/examples.mjs":"text/javascript",
  "/scene/viewer.mjs":"text/javascript",
  "/scene/scene.schema.json":"application/json",
  "/catalog/index.html":"text/html",
  "/catalog/catalog.css":"text/css",
  "/catalog/view.mjs":"text/javascript",
  "/catalog/catalog.json":"application/json",
  "/catalog/models.mjs":"text/javascript",
  "/catalog/observations.mjs":"text/javascript",
  "/catalog/traces/hugging-awaji.json":"application/json",
  "/tokyo/index.html":"text/html",
  "/tokyo/tokyo.css":"text/css",
  "/tokyo/ui.mjs":"text/javascript",
  "/tokyo/candidates.mjs":"text/javascript",
  "/tokyo/hiraume-front.json":"application/json",
  "/tokyo/ume-walker.json":"application/json",
  "/tokyo/clef-upper.json":"application/json",
  "/tokyo/wave-cross.json":"application/json",
  "/tokyo/tamago-band.json":"application/json",
  "/tokyo/leaf-outer-arc.json":"application/json",
  "/tokyo/leaf-repeat.mjs":"text/javascript",
  "/tokyo/leaf-passage.json":"application/json",
  "/tokyo/leaf-passage-miss.json":"application/json",
  "/tokyo/tamago-support.json":"application/json",
  "/tokyo/layered-ume-study.json":"application/json",
  "/tokyo/rasen-study.json":"application/json",
  "/tokyo/rasen.mjs":"text/javascript",
  "/tokyo/connector.mjs":"text/javascript",
  "/tokyo/bundle.mjs":"text/javascript",
  "/tokyo/repeat.mjs":"text/javascript",
  "/tokyo/inventory.json":"application/json",
  "/tokyo/product-photos.json":"application/json",
  "/tokyo/tassel-visible.json":"application/json",
  "/tokyo/cases.json":"application/json",
  "/awaji/geometry.mjs":"text/javascript",
  "/awaji/model.mjs":"text/javascript",
  "/awaji/renderer.mjs":"text/javascript"
};

export async function startServer(port = 4173) {
  const server = createServer(async (request,response)=>{
    const path = new URL(request.url,"http://localhost").pathname;
    if (["/scene","/catalog","/tokyo"].includes(path)) {
      response.writeHead(302,{Location:path+"/"}).end();
      return;
    }
    const file = path === "/" ? "/index.html" :
      ["/scene/","/catalog/","/tokyo/"].includes(path) ? path+"index.html" : path;
    const isModel = /^\/catalog\/models\/[a-z0-9-]+\.json$/.test(file);
    const isScene = Object.hasOwn(sceneFiles,file) || isModel;
    if (!isScene && !Object.hasOwn(types,file)) {
      response.writeHead(404).end();
      return;
    }
    try {
      const bytes = await readFile(new URL((isScene ? ".." : ".")+file,import.meta.url));
      response.writeHead(200,{"Content-Type":(isModel ? "application/json" : isScene ? sceneFiles[file] : types[file])+"; charset=utf-8"}).end(bytes);
    } catch (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500).end();
    }
  });
  await new Promise((resolve,reject)=>{
    server.once("error",reject);
    server.listen(port,"127.0.0.1",resolve);
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = await startServer(Number(process.argv[2] ?? 4173));
  console.log("http://127.0.0.1:"+server.address().port);
}









