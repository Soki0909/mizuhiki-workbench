import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {extname} from "node:path";
import {pathToFileURL} from "node:url";
const root=new URL("dist/",import.meta.url);
const types={".html":"text/html",".css":"text/css",".mjs":"text/javascript",".json":"application/json"};
export async function serve(port=4180){
  const server=createServer(async (req,res)=>{
    if(!["GET","HEAD"].includes(req.method)){res.writeHead(405).end();return;}
    let path;
    try{path=new URL(req.url,"http://localhost").pathname;}catch{res.writeHead(400).end();return;}
    if(path==="/"||path==="/product")path="/product/";
    if(path.endsWith("/"))path+="index.html";
    const type=types[extname(path)];
    if(!type||!/^\/(product|experiments)\/[a-zA-Z0-9_./-]+$/.test(path)||path.includes("..")){
      res.writeHead(404).end();return;
    }
    try{
      const data=await readFile(new URL("."+path,root));
      res.writeHead(200,{"Content-Type":type+"; charset=utf-8","X-Content-Type-Options":"nosniff",
        "Content-Security-Policy":"default-src 'self'; connect-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
        "Cache-Control":"no-cache","Content-Length":data.length}).end(req.method==="HEAD"?undefined:data);
    }catch(error){res.writeHead(error.code==="ENOENT"?404:500).end();}
  });
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(port,"127.0.0.1",resolve);});
  return server;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const server=await serve(Number(process.argv[2]??4180));
  console.log("http://127.0.0.1:"+server.address().port+"/product/");
}
