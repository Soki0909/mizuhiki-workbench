// Turns the app's first address into a redirect to the present one: node product/redirect-old-host.mjs
import {execFileSync} from "node:child_process";
import {mkdtemp,mkdir,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";

const old="mizuhiki-koubou-3a4f4129", now="https://yuizome.9me.dev";
const folder=await mkdtemp(join(tmpdir(),"yuizome-redirect-"));
try{
  await mkdir(join(folder,"product"));
  // An installed app answers from its own cache and never asks the server for the page, so the worker has to retire itself.
  await writeFile(join(folder,"product/sw.js"),`self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())await caches.delete(key);
  await self.registration.unregister();
  for(const client of await self.clients.matchAll({type:"window"}))await client.navigate(client.url).catch(()=>{});
})()));
`);
  // Temporary redirects, so that the old address can be brought back if someone's works are still there.
  await writeFile(join(folder,"_redirects"),["/","/index.html","/product","/product/","/product/index.html"].map(p=>`${p} ${now}/product/ 302`)
    .concat(["/product/edit","/product/edit/","/product/edit/index.html"].map(p=>`${p} ${now}/product/edit/ 302`)).join("\n")+"\n");
  await writeFile(join(folder,"_headers"),"/*\n  Cache-Control: no-cache\n  X-Robots-Tag: noindex\n");
  await writeFile(join(folder,"404.html"),`<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>ユイゾメ</title><p>ユイゾメは<a href="${now}/product/">新しいURL</a>に移りました。</p></html>\n`);
  execFileSync("npx",["--yes","wrangler@4.177.0","pages","deploy","--force",`"${folder}"`,"--project-name",old,"--branch","main","--commit-dirty=true"],{stdio:"inherit",shell:true});
}finally{await rm(folder,{recursive:true,force:true});}
