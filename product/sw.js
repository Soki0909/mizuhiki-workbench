const base=new URL(self.registration.scope);
const prefix="mizuhiki-shell:"+base.pathname+":";
const cacheName=prefix+release.id;
// 色の画面と編集画面。?work= は端末の中の作品を指すだけなので、どの番地でも同じページを返す。
const pages=new Map(["","edit/"].flatMap(folder=>["","index.html"].map(file=>[base.pathname+folder+file,new URL(folder+"index.html",base).href])));
const resources=new Map(release.assets.map(([path,integrity])=>[new URL(path,base).href,integrity]));
let fetching;

function restoreCache(cache){
  fetching??=cache.addAll([...resources].map(([url,integrity])=>new Request(url,{cache:"reload",integrity})))
    .finally(()=>{fetching=null;});
  return fetching;
}

self.addEventListener("install",event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    await restoreCache(cache);
  })());
});
self.addEventListener("activate",event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys())
      if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET")return;
  const url=new URL(event.request.url);
  const navigation=event.request.mode==="navigate"&&url.origin===base.origin&&pages.has(url.pathname);
  const key=navigation?pages.get(url.pathname):url.href;
  if(!resources.has(key))return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    const cached=await cache.match(key);
    if(cached)return cached;
    try{
      await restoreCache(cache);
      const repaired=await cache.match(key);
      if(repaired)return repaired;
    }catch{
      if(navigation)await self.registration.update().catch(()=>{});
    }
    return new Response("アプリを復旧できません。接続を確認し、水引工房のすべてのタブやウィンドウを閉じてから開き直してください。",{status:503,
      headers:{"Content-Type":"text/plain; charset=utf-8"}});
  })());
});
self.addEventListener("message",event=>{
  if(event.data!=="apply-update"||!event.source?.url)return;
  event.waitUntil((async()=>{
    const clients=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    if(clients.some(client=>client.id!==event.source.id&&client.url.startsWith(base.href))){
      event.source.postMessage("close-other-windows");
      return;
    }
    await self.skipWaiting();
  })());
});
