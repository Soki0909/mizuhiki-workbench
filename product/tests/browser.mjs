import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {existsSync} from "node:fs";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {build} from "../build.mjs";
import {serve} from "../serve.mjs";

await build();
const chrome=process.env.CHROME_PATH??["C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome","/usr/bin/chromium","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(existsSync);
assert.ok(chrome,"Set CHROME_PATH to Chromium");
const profile=await mkdtemp(join(tmpdir(),"mizuhiki-product-"));
const server=await serve(0), app="http://127.0.0.1:"+server.address().port+"/product/";
const browser=spawn(chrome,["--headless","--no-first-run","--no-proxy-server","--disable-background-networking",
  "--use-angle=swiftshader","--enable-unsafe-swiftshader","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],
  {stdio:"ignore",windowsHide:true});
const stop=Promise.race([once(browser,"exit"),once(browser,"error")]).catch(()=>{});
const out=new URL("../evidence/",import.meta.url);
await mkdir(out,{recursive:true});
let socket;
try{
  let port;
  for(let i=0;i<100&&!port;i++){
    try {port=(await readFile(join(profile,"DevToolsActivePort"),"utf8")).split("\n")[0];}
    catch(error){if(!["ENOENT","EBUSY"].includes(error.code))throw error;await delay(75);}
  }
  assert.ok(port);
  const endpoint="http://127.0.0.1:"+port;
  const {Browser:version}=await (await fetch(endpoint+"/json/version")).json();
  const [target]=await (await fetch(endpoint+"/json/list")).json();
  socket=new WebSocket(target.webSocketDebuggerUrl);
  await once(socket,"open");
  let seq=0;
  const pending=new Map(), errors=[];
  socket.addEventListener("message",e=>{
    const msg=JSON.parse(e.data);
    if(msg.method==="Runtime.exceptionThrown")errors.push(msg.params.exceptionDetails.exception?.description);
    pending.get(msg.id)?.(msg);
  });
  const call=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++seq;
    const timer=setTimeout(()=>{pending.delete(id);reject(new Error("CDP: "+method));},10000);
    pending.set(id,msg=>{clearTimeout(timer);pending.delete(id);msg.error?reject(new Error(msg.error.message)):resolve(msg.result);});
    socket.send(JSON.stringify({id,method,params}));
  });
  const value=async expression=>{
    const r=await call("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description);
    return r.result.value;
  };
  const until=async (expression,label=expression)=>{
    for(let n=0;n<80;n++){if(await value(expression))return;await delay(60);}
    throw new Error(label+" · "+await value("document.getElementById('status')?.textContent"));
  };
  await call("Page.enable");await call("Runtime.enable");
  const rows=[];
  const accessibility={};
  let touch=false, count=0;
  async function input(x,y,dx=0,dy=0){
    count++;
    if(touch){
      await call("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
      if(dx||dy)for(const f of [.4,.7,1]){
        await delay(35);await call("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x+dx*f,y:y+dy*f}]});
      }
      await delay(30);await call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    } else {
      await call("Input.dispatchMouseEvent",{type:"mouseMoved",x,y,buttons:0});
      await call("Input.dispatchMouseEvent",{type:"mousePressed",x,y,button:"left",buttons:1,clickCount:1});
      if(dx||dy)await call("Input.dispatchMouseEvent",{type:"mouseMoved",x:x+dx,y:y+dy,button:"left",buttons:1});
      await call("Input.dispatchMouseEvent",{type:"mouseReleased",x:x+dx,y:y+dy,button:"left",clickCount:1});
    }
    await delay(touch?70:18);
  }
  async function click(label){
    const q=JSON.stringify(label);
    const coord=await value("(()=>{const q="+q+";const n=[...document.querySelectorAll('button')].find(el=>el.id===q||el.textContent===q);if(!n||n.disabled||!n.getClientRects().length)throw Error('Unavailable: '+q);n.scrollIntoView({block:'center'});const r=n.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()");
    await delay(55);await input(...coord);
  }
  const saved=()=>value("JSON.parse(JSON.parse(localStorage.getItem('mizuhiki-product-v1')).draft)");
  async function drawGesture(){
    const origin=await value("(()=>{const c=document.querySelector('#canvas');c.scrollIntoView({block:'center'});const r=c.getBoundingClientRect();return [r.x+r.width*.45,r.y+r.height*.5]})()");
    await delay(55);await input(...origin,35,10);
  }
  async function screenshot(name, width,height){
    await value("window.scrollTo(0,0)");
    await delay(100);
    const s=await call("Page.captureScreenshot",{format:"png",captureBeyondViewport:true,
      clip:{x:0,y:0,width,height,scale:1}});
    await writeFile(new URL(name+".png",out),Buffer.from(s.data,"base64"));
  }
  const pairs=[["#252925","#f8f8f4"],["#50574f","#ebece6"],["#ffffff","#35594c"],["#824339","#f8f8f4"],["#215b82","#ebece6"]];
  function luminance(hex){
    const rgb=hex.slice(1).match(/.{2}/g).map(x=>parseInt(x,16)/255).map(x=>x<.04045?x/12.92:((x+.055)/1.055)**2.4);
    return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
  }
  const contrast=pairs.map(([fg,bg])=>{const a=luminance(fg),b=luminance(bg);return {fg,bg,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};});
  assert(contrast.every(c=>c.ratio>=4.5));
  for(const [width,height,isMobile] of [[1440,960,false],[390,844,true],[320,740,true]]){
    touch=isMobile;count=0;
    await call("Emulation.setDeviceMetricsOverride",{width,height,mobile:touch,deviceScaleFactor:1});
    await call("Emulation.setTouchEmulationEnabled",{enabled:touch,maxTouchPoints:touch?1:undefined});
    await call("Page.navigate",{url:app});
    await until("document.documentElement.dataset.ready==='true'");
    await value("localStorage.clear()");
    await call("Page.reload");await delay(90);await until("document.documentElement.dataset.ready==='true'");
    const start=await value("performance.now()");
    assert.equal(await value("document.documentElement.scrollWidth <= innerWidth"),true);
    await click("水引 2");
    await click("藍");
    await until("document.querySelector('#save-state').textContent.includes('保存')");
    const colored=await saved();
    assert.equal(colored.design.scene.cords[1].color,"#355467");
    await click("save-variant");
    await click("構成");
    await click("葉を追加");
    await until("document.querySelector('#status').textContent.includes('葉の経路')");
    assert.equal((await saved()).design.scene.instances.length,2);
    await click("右へ");
    await until("document.querySelector('#status').textContent.includes('移動しました')");
    const placed=await saved();
    await click("orbit");await drawGesture();
    assert.notEqual(await value("document.querySelector('#view-angle').textContent"),"0° / 14°");
    assert.deepEqual(await saved(),placed);
    await click("back");
    assert.equal(await value("document.querySelector('#view-angle').textContent"),"180° / 0°");
    await click("compare");
    assert.equal(await value("document.querySelector('#comparison-stage').hidden"),false);
    assert.equal(await value("document.querySelector('#undo').disabled"),true);
    if(width===1440) await screenshot("desktop-compare",width,height);
    if(touch){
      await click("compare-saved");
      assert.equal(await value("document.querySelector('#primary-stage').hidden"),true);
      assert.equal(await value("document.querySelector('#comparison-stage').hidden"),false);
      await click("compare-current");
      assert.equal(await value("document.querySelector('#primary-stage').hidden"),false);
      assert.equal(await value("document.querySelector('#comparison-stage').hidden"),true);
      await click("compare-pair");
    }
    await click("edit");
    await click("undo");
    assert.notDeepEqual(await saved(),placed);
    await click("redo");
    assert.deepEqual(await saved(),placed);
    await click("分離・再合流を開く");
    await until("document.querySelector('h1').textContent==='分離と再合流'");
    await click("水引");
    await click("水引 2");
    await click("水引 4");
    const before=await saved();
    await click("奥へ曲げる");
    await until("document.querySelector('#status').textContent.includes('局所形状')");
    const bent=await saved();
    assert.deepEqual(bent.design.scene.cords,before.design.scene.cords);
    const changed=bent.design.scene.parts.find(p=>p.id==="split").paths.filter((p,i)=>JSON.stringify(p)!==JSON.stringify(before.design.scene.parts.find(p=>p.id==="split").paths[i])).map(p=>p.id);
    assert.deepEqual(changed,["c2","c4"]);
    await click("検査");
    assert.equal(await value("document.querySelectorAll('.evidence').length"),5);
    assert.equal(await value("[...document.querySelectorAll('.state')].filter(e=>e.textContent==='未確認').length"),3);
    await click("制作");
    assert.equal(await value("document.querySelector('#panel').textContent.includes('購入量')"),true);
    assert.equal(await value("document.documentElement.scrollWidth <= innerWidth"),true);
    if(width===390) await screenshot("mobile-making",width,height);
    const historyCount=count;
    const timing=await value("({taskMs:performance.now(),validation:performance.getEntriesByName('mizuhiki:validate').map(x=>x.duration),geometry:performance.getEntriesByName('mizuhiki:geometry').map(x=>x.duration)})");
    await call("Page.reload");await delay(80);await until("document.documentElement.dataset.ready==='true'");
    assert.deepEqual(await saved(),bent);
    rows.push({width,height,input:touch?"touch emulation":"mouse",taskActions:historyCount,
      taskWallMs:Math.round(timing.taskMs-start),validationMs:timing.validation.map(Math.round),
      geometryUploadMs:timing.geometry.map(Math.round),paneScrollWidth:await value("document.documentElement.scrollWidth")});
    if(width===1440){
      await click("rename");
      assert.equal(await value("document.activeElement.id"),"name-input");
      await call("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
      await call("Input.dispatchKeyEvent",{type:"keyUp",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
      assert.equal(await value("document.querySelector('dialog').open"),false);
      assert.equal(await value("document.activeElement.id"),"rename");
      const item=join(profile,"invalid.json");await writeFile(item,"{damaged");
      await call("DOM.enable");const {root}=await call("DOM.getDocument");
      const {nodeId}=await call("DOM.querySelector",{nodeId:root.nodeId,selector:"#import-file"});
      await call("DOM.setFileInputFiles",{nodeId,files:[item]});
      await until("document.querySelector('#status').textContent.includes('JSON')");
      assert.deepEqual(await saved(),bent);
      await value("document.querySelector('#open').focus()");
      await call("Input.dispatchKeyEvent",{type:"keyDown",key:"Tab",code:"Tab",windowsVirtualKeyCode:9});
      await call("Input.dispatchKeyEvent",{type:"keyUp",key:"Tab",code:"Tab",windowsVirtualKeyCode:9});
      assert.equal(await value("document.activeElement.id"),"export");
      assert.equal(await value("getComputedStyle(document.activeElement).outlineStyle"),"solid");
      await value("let originalWrite=Storage.prototype.setItem; Storage.prototype.setItem=function(){throw Error('active quota limit')}");
      await click("save-variant");
      assert.equal(await value("document.querySelector('#save-state').textContent"),"未保存");
      assert.equal(await value("document.querySelector('#status').textContent.includes('書き出して')"),true);
      await value("Storage.prototype.setItem=originalWrite");
      accessibility.keyboardFocus=true;
      accessibility.quotaError=true;
      await click("構成");
      await click("点から描く");
      await value("[...document.querySelectorAll('#panel .field input')].find(i=>i.parentElement.textContent.startsWith('X（')).value='-25'");
      await click("座標の点を置く");
      await value("[...document.querySelectorAll('#panel .field input')].find(i=>i.parentElement.textContent.startsWith('X（')).value='-10'");
      await click("座標の点を置く");
      await click("finish-path");
      await until("document.querySelector('#status').textContent.includes('独立した水引の経路')");
      assert.equal((await saved()).design.scene.cords.length,bent.design.scene.cords.length+1);
      accessibility.coordinateEntryAlternative=true;
    }
    if(width===390){
      const sizes=await value("[...document.querySelectorAll('.camera-tools button, #tabs button, .cord-list button')].filter(n=>n.getClientRects().length).map(n=>[n.getBoundingClientRect().width,n.getBoundingClientRect().height])");
      assert(sizes.every(([w,h])=>w>=44&&h>=44));
      await click("制作");
      const activeColors=await value("(()=>{const s=getComputedStyle(document.querySelector('#tabs [aria-pressed=true]'));return [s.color,s.backgroundColor]})()");
      assert.deepEqual(activeColors,["rgb(37, 41, 37)","rgb(233, 237, 229)"]);
      accessibility.touchMinCssPx=Math.min(...sizes.flat());
      accessibility.selectedMobileColors=activeColors;
      await call("Emulation.setPageScaleFactor",{pageScaleFactor:2});
      const scale=await value("visualViewport.scale");
      assert.equal(scale,2);
      await call("Emulation.setPageScaleFactor",{pageScaleFactor:1});
      accessibility.mobilePinchScale=scale;
    }
  }
  assert.deepEqual(errors,[]);
  const result={browser:version,node:process.version,scenarios:rows,contrast,accessibility,runtimeErrors:errors.length,
    scope:"Chrome/SwiftShader, same task, virtual viewports, synthetic input"};
  await writeFile(new URL("browser.json",out),JSON.stringify(result,null,2)+"\n");
  console.log(JSON.stringify(result,null,2));
}finally{
  socket?.close();
  browser.kill();
  await stop;
  await new Promise(resolve=>server.close(resolve));
  await rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:200});
}
