import {createServer} from "node:http";
import {createServer as createHttpsServer} from "node:https";
import {readFile} from "node:fs/promises";
import {extname} from "node:path";
import {pathToFileURL} from "node:url";
import {networkInterfaces} from "node:os";
const root=new URL("dist/",import.meta.url);
// The same headers as the published site, so that the browser checks run under its policy.
const headers=Object.fromEntries((await readFile(new URL("_headers",import.meta.url),"utf8")).split(/\r?\n/)
  .filter(line=>/^\s+\S/.test(line)).map(line=>{const at=line.indexOf(":");return [line.slice(0,at).trim(),line.slice(at+1).trim()];}));
const types={".html":"text/html",".css":"text/css",".mjs":"text/javascript",".js":"text/javascript",
  ".json":"application/json",".webmanifest":"application/manifest+json",".png":"image/png",
  ".woff2":"font/woff2",".bin":"application/octet-stream"};
export async function serve(port=4180,{tls,host="127.0.0.1"}={}){
  const handler=async (req,res)=>{
    if(!["GET","HEAD"].includes(req.method)){res.writeHead(405).end();return;}
    let url;
    try{url=new URL(req.url,"http://localhost");}catch{res.writeHead(400).end();return;}
    let path=url.pathname;
    if(path==="/"||path==="/product"){
      res.writeHead(307,{Location:"/product/"+url.search,"Cache-Control":"no-cache"}).end();
      return;
    }
    if(path==="/product/edit"){
      res.writeHead(307,{Location:"/product/edit/"+url.search,"Cache-Control":"no-cache"}).end();
      return;
    }
    if(path.endsWith("/"))path+="index.html";
    const type=types[extname(path)];
    if(!type||!/^\/(product|experiments)\/[a-zA-Z0-9_./-]+$/.test(path)||path.includes("..")){
      res.writeHead(404).end();return;
    }
    try{
      const data=await readFile(new URL("."+path,root));
      res.writeHead(200,{"Content-Type":type+(/^(image|font)|octet/.test(type)?"":"; charset=utf-8"),...headers,"Content-Length":data.length}).end(req.method==="HEAD"?undefined:data);
    }catch(error){res.writeHead(error.code==="ENOENT"?404:500).end();}
  };
  const server=tls?createHttpsServer(tls,handler):createServer(handler);
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(port,host,resolve);});
  return server;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  // --lan listens on every interface so phones on the same network can open it.
  const args=process.argv.slice(2), lan=args.includes("--lan");
  const [port, certPath, keyPath]=args.filter(a=>a!=="--lan");
  if(Boolean(certPath)!==Boolean(keyPath))throw new Error("HTTPSには証明書と秘密鍵の両方を指定してください。");
  const tls=certPath?{cert:await readFile(certPath),key:await readFile(keyPath)}:undefined;
  const server=await serve(Number(port??4180),{tls,host:lan?"0.0.0.0":"127.0.0.1"});
  const scheme=tls?"https":"http", at=server.address().port;
  console.log(scheme+"://127.0.0.1:"+at+"/product/");
  if(lan){
    for(const addresses of Object.values(networkInterfaces()))for(const a of addresses??[])
      if(a.family==="IPv4"&&!a.internal)console.log("LAN: "+scheme+"://"+a.address+":"+at+"/product/");
    if(!tls)console.log("LANのHTTPは表示確認用です。ホーム画面への追加・オフラインには端末が信頼するHTTPSが必要です。");
  }
}
