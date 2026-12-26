// Publishes a fresh build to Cloudflare Pages: node product/deploy.mjs <project>
import {execFileSync} from "node:child_process";
import {cp,rm,writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {build} from "./build.mjs";

const [project]=process.argv.slice(2);
if(!/^[a-z0-9-]+$/.test(project??""))throw new Error("Cloudflare Pagesのプロジェクト名を指定してください。");
const dist=new URL("dist/",import.meta.url);
// Files left from earlier builds must not be published.
await rm(dist,{recursive:true,force:true});
await build();
await cp(new URL("_headers",import.meta.url),new URL("_headers",dist));
// Without this page the host would answer any unknown address with the entry page.
await writeFile(new URL("404.html",dist),'<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>水引工房</title><p>このページはありません。<a href="/product/">水引工房を開く</a></p></html>\n');
// --force keeps to Pages itself. Without it wrangler moves to Workers and writes a config that would publish all of product/.
execFileSync("npx",["--yes","wrangler@4","pages","deploy","--force",`"${fileURLToPath(dist)}."`,"--project-name",project,"--branch","main","--commit-dirty=true"],{stdio:"inherit",shell:true});
