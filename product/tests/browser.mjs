import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {existsSync} from "node:fs";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {setTimeout as delay} from "node:timers/promises";
import {build} from "../build.mjs";
import {serve} from "../serve.mjs";

await build();
const chrome=process.env.CHROME_PATH??["C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome","/usr/bin/chromium","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(existsSync);
assert.ok(chrome,"Set CHROME_PATH to Chromium");
const profile=await mkdtemp(join(tmpdir(),"mizuhiki-product-"));
const {MIZUHIKI_HTTPS_CERT:cert,MIZUHIKI_HTTPS_KEY:key}=process.env;
const tls=cert&&key?{cert:await readFile(cert),key:await readFile(key)}:undefined;
const server=await serve(0,{tls}), app=(tls?"https":"http")+"://127.0.0.1:"+server.address().port+"/product/";
const edge=/msedge\.exe$/i.test(chrome);
const browser=spawn(chrome,["--headless","--no-first-run","--no-proxy-server","--disable-background-networking",
  ...(edge?["--edge-skip-compat-layer-relaunch","--disable-extensions","--disable-default-apps"]:[]),
  "--use-angle=swiftshader","--enable-unsafe-swiftshader","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],
  {stdio:"ignore",windowsHide:true});
const stop=Promise.race([once(browser,"exit"),once(browser,"error")]).catch(()=>{});
const out=process.env.MIZUHIKI_EVIDENCE_DIR?
  pathToFileURL(join(process.env.MIZUHIKI_EVIDENCE_DIR,"." )+"/"):new URL("../evidence/",import.meta.url);
await mkdir(out,{recursive:true});
let socket;
const workerFile=new URL("../dist/product/sw.js",import.meta.url);
const originalWorker=await readFile(workerFile,"utf8");
try{
  let port;
  for(let i=0;i<100&&!port;i++){
    try {port=(await readFile(join(profile,"DevToolsActivePort"),"utf8")).split("\n")[0];}
    catch(error){if(!["ENOENT","EBUSY"].includes(error.code))throw error;await delay(75);}
  }
  assert.ok(port);
  const endpoint="http://127.0.0.1:"+port;
  const {Browser:version}=await (await fetch(endpoint+"/json/version")).json();
  const targets=await (await fetch(endpoint+"/json/list")).json();
  const target=edge?await (await fetch(endpoint+"/json/new?about:blank",{method:"PUT"})).json():
    targets.find(candidate=>candidate.type==="page");
  assert.ok(target?.webSocketDebuggerUrl);
  socket=new WebSocket(target.webSocketDebuggerUrl);
  await once(socket,"open");
  let seq=0,fileChoosers=0;
  const pending=new Map(), errors=[];
  socket.addEventListener("message",e=>{
    const msg=JSON.parse(e.data);
    if(msg.method==="Runtime.exceptionThrown")errors.push(msg.params.exceptionDetails.exception?.description);
    if(msg.method==="Page.fileChooserOpened")fileChoosers++;
    pending.get(msg.id)?.(msg);
  });
  const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
    const id=++seq;
    const timer=setTimeout(()=>{pending.delete(id);reject(new Error("CDP: "+method));},10000);
    pending.set(id,msg=>{clearTimeout(timer);pending.delete(id);msg.error?reject(new Error(msg.error.message)):resolve(msg.result);});
    socket.send(JSON.stringify({id,method,params,sessionId}));
  });
  const value=async (expression,sessionId)=>{
    const r=await call("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true},sessionId);
    if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description);
    return r.result.value;
  };
  const until=async (expression,label=expression,sessionId)=>{
    for(let n=0;n<80;n++){if(await value(expression,sessionId))return;await delay(60);}
    throw new Error(label+" · "+await value("document.getElementById('status')?.textContent",sessionId));
  };
  await call("Page.enable");await call("Runtime.enable");
  const rows=[];
  const accessibility={};
  const comparison=[];
  let performanceSpike=null;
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
    if(["open","export","rename","save-variant","app-install","app-update"].includes(label)){
      await until("typeof document.querySelector('#project-menu').showPopover!=='function'||"+
        "document.body.classList.contains('compact-project')===matchMedia('(max-width: 600px)').matches");
      if(await value("(()=>{const menu=document.getElementById('project-menu');return menu.contains(document.getElementById("+q+"))&&!menu.matches(':popover-open')})()")){
        await click("project-menu-trigger");
        await until("document.querySelector('#project-menu').matches(':popover-open')");
      }
    }
    const target="(()=>{const q="+q+";return [...document.querySelectorAll('button')].find(el=>!el.disabled&&el.getClientRects().length&&(el.id===q||el.textContent===q||el.getAttribute('aria-label')===q));})()";
    await value("(()=>{const n="+target+";if(!n)throw Error('Unavailable: '+"+q+");if(!n.closest('#project-menu'))n.scrollIntoView({block:'center'});})()");
    await delay(55);
    const anchor="(()=>{const n="+target+";if(!n)return null;const r=n.getBoundingClientRect();const point=[r.x+r.width/2,r.y+r.height/2];return n.contains(document.elementFromPoint(...point))?point:null;})()";
    await until("Boolean("+anchor+")","Button can be tapped: "+label);
    await input(...await value(anchor));
    if(label==="rename")await until("document.querySelector('#name-dialog').open");
  }
  async function saved(){
    await until("document.getElementById('save-state').textContent!=='保存中…'");
    return value("JSON.parse(JSON.parse(localStorage.getItem('mizuhiki-product-v1')).draft)");
  }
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
    const navigation=await call("Page.navigate",{url:app});
    assert.equal(navigation.errorText,undefined);
    await until("document.documentElement.dataset.ready==='true'");
    await value("localStorage.clear()");
    await call("Page.reload");await delay(90);await until("document.documentElement.dataset.ready==='true'");
    if(touch){
      const target=await value(`(async()=>{
        const {validateWorkspace}=await import("./src/domain.mjs");
        const {modelBounds,viewFrame,projectPoint}=await import("../experiments/awaji/renderer.mjs");
        const w=(await fetch("./library.json").then(r=>r.json())).awaji;
        const {model}=validateWorkspace(w), r=document.querySelector("#canvas").getBoundingClientRect();
        const frame=viewFrame(modelBounds(model),r.width,r.height,1,[0,14]);
        const strand=model.strands[0];
        const point=strand.points.reduce((left,next)=>next[0]<left[0]?next:left);
        const [x,y]=projectPoint(point,[0,14],frame);
        return {x:r.left+x*r.width,y:r.top+(1-y)*r.height,origin:w.design.scene.instances[0].translation};
      })()`);
      const angle=await value("document.getElementById('view-angle').textContent");
      const handleX=()=>value("document.getElementById('move-handle').getBoundingClientRect().left");
      await until("!document.getElementById('move-handle').hidden");
      const firstX=await handleX();
      await input(target.x,target.y,34,-15);
      await until("document.querySelector('#status').textContent.includes('部品を移動しました')");
      assert.notDeepEqual((await saved()).design.scene.instances[0].translation,target.origin);
      assert.equal(await value("document.getElementById('view-angle').textContent"),angle);
      await until("!document.getElementById('move-handle').hidden");
      assert.ok(await handleX()>firstX+25,"作品に追従してカメラが中央へ戻らない");
      if(width===390)await screenshot("mobile-direct-touch",width,height);
      await click("undo");
      assert.deepEqual((await saved()).design.scene.instances[0].translation,target.origin);
      assert.ok(Math.abs(await handleX()-firstX)<1);
      if(width===320){
        const toolRows=await value(`[".camera-tools button",".tool-palette button"].map(selector=>{
          const boxes=[...document.querySelectorAll(selector)].filter(button=>button.getClientRects().length)
            .map(button=>button.getBoundingClientRect());
          return {rows:new Set(boxes.map(box=>Math.round(box.y+box.height/2))).size,
            minTarget:Math.min(...boxes.flatMap(box=>[box.width,box.height]))};
        })`);
        assert.ok(toolRows.every(group=>group.rows===1&&group.minTarget>=44));
        accessibility.narrowToolbarsKeepTheirTouchTargets=true;
        await click("project-menu-trigger");
        await until("document.querySelector('#project-menu').matches(':popover-open')");
        assert.equal(await value(`(()=>{const menu=document.querySelector('#project-menu');
          const targets=[...menu.querySelectorAll('button:not([hidden])')].map(b=>b.getBoundingClientRect());
          return targets.length>=4&&targets.every(r=>r.height>=44&&r.left>=0&&r.right<=innerWidth)&&
            document.querySelector('#undo').getBoundingClientRect().width>=44;})()`),true);
        await call("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
        await call("Input.dispatchKeyEvent",{type:"keyUp",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
        await until("!document.querySelector('#project-menu').matches(':popover-open')");
        const beforeUpdateNotice=await value(`(()=>{const top=document.querySelector('#canvas').getBoundingClientRect().top;
          const notice=document.querySelector('#app-update');globalThis.updateWasHidden=notice.hidden;notice.hidden=false;return top;})()`);
        await until("document.querySelector('#project-menu-trigger').getAttribute('aria-label').includes('更新あり')");
        assert.equal(await value("document.querySelector('#canvas').getBoundingClientRect().top"),beforeUpdateNotice);
        await value("document.querySelector('#app-update').hidden=updateWasHidden");
        accessibility.mobileProjectActionsKeepUndoVisible=true;
      }
      if(width===390){
        const handle=()=>value("(()=>{const r=document.getElementById('move-handle').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
        const [x,y]=await handle();
        const draft=await saved();
        const touchPair=(type,cx,cy,radius)=>call("Input.dispatchTouchEvent",{type,touchPoints:[
          {x:cx-radius,y:cy,id:0},{x:cx+radius,y:cy,id:1}]});
        await call("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:2});
        await touchPair("touchStart",x-35,y-35,24);
        await touchPair("touchMove",x-16,y-20,24);
        await call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
        await delay(80);
        const afterPan=await handle();
        assert.ok(Math.abs(afterPan[0]-x-19)<2);
        assert.ok(Math.abs(afterPan[1]-y-15)<2);
        assert.equal(await value("document.getElementById('zoom').textContent"),"100%");
        await touchPair("touchStart",x-16,y-20,24);
        await touchPair("touchMove",x-16,y-20,48);
        await call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
        await until("document.getElementById('zoom').textContent==='200%'");
        const afterPinch=await handle();
        assert.ok(Math.abs(afterPinch[0]-afterPan[0]-35)<2);
        assert.ok(Math.abs(afterPinch[1]-afterPan[1]-35)<2);
        assert.deepEqual(await saved(),draft);
        assert.equal(await value("visualViewport.scale"),1);
        await call("Page.reload");
        await until("document.documentElement.dataset.ready==='true' && document.getElementById('zoom').textContent==='200%'");
        const restored=await handle();
        assert.ok(restored.every((v,i)=>Math.abs(v-afterPinch[i])<2));
        assert.deepEqual(await saved(),draft);
        accessibility.mobileResumesViewportAfterReload=true;
        await click("zoom");
        await until("document.getElementById('zoom').textContent==='100%'");
        assert.ok(Math.abs(await handleX()-firstX)<1);
        const [sx,sy]=await handle();
        const fingers=(type,...touchPoints)=>call("Input.dispatchTouchEvent",{type,touchPoints});
        const a=(x,y)=>({x,y,id:0}),b=(x,y)=>({x,y,id:1});
        await fingers("touchStart",a(sx,sy));
        await fingers("touchMove",a(sx+20,sy+6));
        await until("!document.getElementById('transform-marker').hidden");
        await fingers("touchStart",a(sx+20,sy+6),b(sx+75,sy+6));
        await fingers("touchMove",a(sx+10,sy+6),b(sx+105,sy+6));
        await until("document.getElementById('transform-marker').hidden && parseInt(document.getElementById('zoom').textContent)>100");
        const beforeHandoff=await handle();
        const handoffScale=await value("document.getElementById('zoom').textContent");
        await fingers("touchEnd",a(sx+10,sy+6));
        await fingers("touchMove",b(sx+137,sy+23));
        await until(`document.getElementById('move-handle').getBoundingClientRect().left>${beforeHandoff[0]+8}`);
        const afterHandoff=await handle();
        assert.ok(Math.abs(afterHandoff[0]-beforeHandoff[0]-32)<1);
        assert.ok(Math.abs(afterHandoff[1]-beforeHandoff[1]-17)<1);
        await fingers("touchEnd");
        assert.equal(await value("document.getElementById('zoom').textContent"),handoffScale);
        assert.equal(await value("document.getElementById('view-angle').textContent"),angle);
        assert.deepEqual(await saved(),draft);
        await input(...afterHandoff,-20,10);
        await until("document.querySelector('#status').textContent.includes('部品を移動しました')");
        assert.notDeepEqual((await saved()).design.scene.instances[0].translation,target.origin);
        await click("undo");assert.deepEqual(await saved(),draft);
        await click("zoom");
        accessibility.pinchHandoffKeepsViewportControl=true;
        await call("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:1});
        accessibility.twoFingerNavigationKeepsAnchor=true;
        await click("構成");
        for(const distance of [100,200,300]){
          await value("[...document.querySelectorAll('#panel label')].find(l=>l.textContent.startsWith('移動量')).querySelector('input').value='100'");
          await click("右へ");
          await until("JSON.parse(JSON.parse(localStorage.getItem('mizuhiki-product-v1')).draft).design.scene.instances[0].translation[0]==="+distance);
        }
        await click("close-inspector");
        await click("side");
        await until("document.getElementById('view-angle').textContent==='90° / 0°'");
        const actualDepth=await value(`(()=>{const gl=document.querySelector("#canvas").getContext("webgl");
          const program=gl.getParameter(gl.CURRENT_PROGRAM);
          return gl.getUniform(program,gl.getUniformLocation(program,"depthRange"));})()`);
        assert.ok(actualDepth>300,"初期表示中心から外れた作品にも奥行きが足りる");
        await screenshot("mobile-moved-side",width,height);
        accessibility.mobileMovedPartStaysVisibleFromSide=true;
      }
      await value("localStorage.clear()");
      await call("Page.reload");await delay(90);await until("document.documentElement.dataset.ready==='true'");
      count=0;
      accessibility["firstTouchMovesShape"+width]=true;
    }
    const start=await value("performance.now()");
    assert.equal(await value("document.documentElement.scrollWidth <= innerWidth"),true);
    if(touch)await click("水引");
    await click("水引 2");
    await click("藍");
    await until("document.querySelector('#save-state').textContent==='下書きを端末に保存'");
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
    await until("document.querySelector('#view-angle').textContent==='180° / 0°'");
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
      const workBeforeContextLoss=await saved();
      assert.equal(await value("Boolean(document.querySelector('#canvas').getContext('webgl').getExtension('WEBGL_lose_context'))"),true);
      await value("let fixtureContext=document.querySelector('#canvas').getContext('webgl').getExtension('WEBGL_lose_context'); fixtureContext.loseContext()");
      await until("document.querySelector('#status').textContent.includes('復旧しています')");
      await value("fixtureContext.restoreContext()");
      await until("document.querySelector('#status').textContent.includes('復旧しました')");
      assert.deepEqual(await saved(),workBeforeContextLoss);
      accessibility.webglRecovery=true;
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
      await until("document.querySelector('#save-state').textContent==='未保存'");
      assert.equal(await value("document.querySelector('#save-state').textContent"),"未保存");
      assert.equal(await value("document.querySelector('#status').textContent.includes('保存に失敗')"),true);
      assert.equal(await value("document.querySelector('#export-unsaved').hidden"),false);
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
    if(width!==320){
      await click("focus-view");
      assert.equal(await value("getComputedStyle(document.getElementById('inspector')).display"),"none");
      await click("focus-view");
      assert.notEqual(await value("getComputedStyle(document.getElementById('inspector')).display"),"none");
      accessibility.expandedWorkspace=true;
      await click("構成");
      await click("交差・通過の作例を開く");
      await until("document.querySelector('h1').textContent==='交差と通過'");
      if(touch){
        await click("close-inspector");
        await click("front");
        const crossing=await value(`(async()=>{
          const domain=await import("./src/domain.mjs");
          const {modelBounds,viewFrame,projectPoint}=await import("../experiments/awaji/renderer.mjs");
          const workspace=JSON.parse(JSON.parse(localStorage.getItem("mizuhiki-product-v1")).draft);
          const {model}=domain.validateWorkspace(workspace), box=document.querySelector("#canvas").getBoundingClientRect();
          const angle=[0,0], frame=viewFrame(modelBounds(model),box.width,box.height,1,angle);
          const [x,y]=projectPoint([45.5,0,1],angle,frame);
          return [box.left+x*box.width,box.top+(1-y)*box.height];
        })()`);
        const draft=await saved();
        await input(...crossing);
        await until("!document.getElementById('tool-picks').hidden");
        await click("tool-picks");
        assert.equal(await value("document.querySelectorAll('#pick-list button').length"),2);
        await screenshot("mobile-overlap",width,height);
        await click("候補 水引 4 · 下を通る経路");
        assert.deepEqual(await saved(),draft);
        await click("水引");
        assert.equal(await value("document.querySelector('[data-key=cord-cord-2]').getAttribute('aria-pressed')"),"true");
        assert.equal(await value("document.querySelector('[data-key=cord-cord-1]').getAttribute('aria-pressed')"),"false");
        accessibility.mobileOverlapPicker=true;
        await click("水引 3");await click("pick-crossing");
        await until("!document.querySelector('#crossing-grips').hidden");
        await click("交差候補 1、水引 3 が上");
        assert.deepEqual(await saved(),draft);
        await click("cancel-crossing");
        await until("document.querySelector('#crossing-grips').hidden");
        await click("pick-crossing");
        await until("!document.querySelector('#crossing-grips').hidden");
        await click("交差候補 1、水引 3 が上");
        await screenshot("mobile-canvas-crossing",width,height);
        await click("confirm-crossing");
        await until("document.querySelector('#status').textContent==='交差を登録しました。'");
        const registered=await saved();
        assert.equal(registered.design.scene.crossings.length,1);
        assert.deepEqual(registered.design.scene.cords,draft.design.scene.cords);
        await click("pick-crossing");
        await until("!document.querySelector('#crossing-grips').hidden");
        await click("登録済みの交差 1、水引 3 が上");
        assert.deepEqual(await saved(),registered);
        await click("confirm-crossing");
        await until("document.querySelector('#selection-label').textContent==='水引 4 が上'");
        const flipped=await saved();
        assert.equal(flipped.design.scene.crossings.length,1);
        assert.equal(flipped.design.scene.crossings[0].id,registered.design.scene.crossings[0].id);
        assert.equal(flipped.design.scene.crossings[0].over.instance,registered.design.scene.crossings[0].under.instance);
        assert.deepEqual(flipped.design.scene.cords,registered.design.scene.cords);
        await screenshot("mobile-flip-crossing",width,height);
        await click("undo");assert.deepEqual(await saved(),registered);
        await click("undo");assert.deepEqual(await saved(),draft);
        accessibility.mobileSelectsAndRegistersCrossingOnCanvas=true;
        accessibility.mobileFlipsRegisteredCrossingOnCanvas=true;
      }
      await click("検査");
      await value("(()=>{const find=text=>[...document.querySelectorAll('label')].find(l=>l.textContent.startsWith(text)).querySelector('select');find('先に指定する水引').selectedIndex=2;find('もう一方の水引').selectedIndex=3})()");
      await click("交差候補を探す");
      await until("document.querySelector('#panel').textContent.includes('選んだ交差を登録')");
      await value("(()=>{const s=[...document.querySelectorAll('label')].find(l=>l.textContent.startsWith('交差を見る方向')).querySelector('select');s.selectedIndex=1;s.dispatchEvent(new Event('change'))})()");
      assert.equal(await value("document.querySelector('#panel').textContent.includes('選んだ交差を登録')"),false);
      await value("(()=>{const s=[...document.querySelectorAll('label')].find(l=>l.textContent.startsWith('交差を見る方向')).querySelector('select');s.selectedIndex=0;s.dispatchEvent(new Event('change'))})()");
      await click("交差候補を探す");
      await until("document.querySelector('#panel').textContent.includes('選んだ交差を登録')");
      await click("選んだ交差を登録");
      await until("document.querySelector('#status').textContent.includes('上下関係')");
      assert.equal((await saved()).design.scene.crossings.length,1);
      await click("通過を指定して検査");
      await until("document.querySelector('#status').textContent.includes('通過の意図')");
      assert.equal((await saved()).design.passages.length,1);
      assert.equal(await value("document.querySelector('#panel').textContent.includes('thread-1 · 条件内')"),true);
      await screenshot(touch?"mobile-structure":"desktop-structure",width,height);
      await click("方向を反転");
      await until("document.querySelector('#panel').textContent.includes('thread-1 · 要調整')");
      await click("方向を反転");
      await until("document.querySelector('#panel').textContent.includes('thread-1 · 条件内')");
      await click("水引");
      if(await value("!document.querySelector('[data-key=none]').disabled"))await click("選択解除");
      await click("水引 4");
      await click("制作");
      await value("[...document.querySelectorAll('#panel label')].filter(l=>l.textContent.startsWith('制作余長'))[3].querySelector('input').value='4'");
      await click("水引 4 の余長を反映");
      await until("document.querySelector('#status').textContent.includes('余長を保存')");
      await click("90cm×50本の例を適用");
      await until("document.querySelector('#status').textContent.includes('包装本数を割り当てました')");
      await until("document.querySelector('#panel').textContent.includes('1包装')");
      assert.equal((await saved()).stock["cord-2"].length,900);
      await click("構成");
      await click("edit");
      await click("分離・再合流を開く");
      await until("document.querySelector('h1').textContent==='分離と再合流'");
      await click("対象区間を資産に保存");
      await until("document.querySelector('#status').textContent.includes('ライブラリへ保存')");
      const assets=await saved();
      assert.equal(assets.assets.length,1);
      assert.equal(assets.assets[0].provenance.introducedEnds,6);
      await click("資産を作品に置く");
      await until("document.querySelector('#status').textContent.includes('独立経路として追加')");
      assert.equal((await saved()).design.scene.cords.length,12);
      accessibility[touch?"mobileStructureAssetAndStock":"desktopStructureAssetAndStock"]=true;
      await click("交差・通過の作例を開く");
      await until("document.querySelector('h1').textContent==='交差と通過'");
      const oldPlacement=(await saved()).design.scene.instances[0].translation;
      const panelStart=count;
      const panelScrollStart=await value("document.getElementById('panel').scrollTop");
      await click("右へ");
      await until("document.querySelector('#status').textContent.includes('部品を移動しました')");
      const numericPlacement=(await saved()).design.scene.instances[0].translation;
      const panelActions=count-panelStart;
      const panelArea=await value("document.querySelector('#canvas').clientHeight");
      const panelScroll=await value("document.getElementById('panel').scrollTop")-panelScrollStart;
      await click("undo");
      if(touch)await click("close-inspector");
      const directArea=await value("document.querySelector('#canvas').clientHeight");
      if(touch){
        assert.ok(directArea>panelArea,"通常のスマホ表示ではパネルと作業面の両方を表示する");
        assert.ok(panelArea>=144);
      }
      const geometry=await value(`(async()=>{
        const {validateWorkspace}=await import("./src/domain.mjs");
        const {modelBounds,viewFrame,projectPoint}=await import("../experiments/awaji/renderer.mjs");
        const {model}=validateWorkspace(JSON.parse(JSON.parse(localStorage.getItem("mizuhiki-product-v1")).draft));
        const r=document.querySelector("#canvas").getBoundingClientRect();
        const frame=viewFrame(modelBounds(model),r.width,r.height,1,[0,14]);
        const point=model.strands.find(c=>c.id==="loop").points.reduce((a,b)=>a[0]<b[0]?a:b);
        const [x,y]=projectPoint(point,[0,14],frame);
        return {x:r.left+x*r.width,y:r.top+(1-y)*r.height,step:r.width*5/(2*frame.halfWidth)};
      })()`);
      const directStart=count;
      await input(geometry.x,geometry.y);
      await click("tool-move");
      await input(geometry.x,geometry.y,geometry.step,0);
      await until("document.querySelector('#status').textContent.includes('部品を移動しました')");
      const moved=(await saved()).design.scene.instances[0].translation;
      assert.ok(Math.abs(moved[0]-numericPlacement[0])<1);
      assert.deepEqual(moved.slice(1),numericPlacement.slice(1));
      comparison.push({width,panelActions,directActions:count-directStart,panelScroll,panelCanvasHeight:panelArea,directCanvasHeight:directArea,
        panelDistance:numericPlacement[0]-oldPlacement[0],directDistance:moved[0]-oldPlacement[0]});
      await click("undo");
      assert.deepEqual((await saved()).design.scene.instances[0].translation,oldPlacement);
      accessibility[touch?"mobileDirectManipulation":"desktopDirectManipulation"]=true;
      if(!touch){
        await click("tool-rotate");
        const [x,y]=await value("(()=>{const r=document.getElementById('canvas').getBoundingClientRect();return [Math.round(r.left+r.width*.55),Math.round(r.top+r.height*.55)]})()");
        await call("Input.dispatchMouseEvent",{type:"mousePressed",x,y,button:"left",buttons:1,clickCount:1});
        await call("Input.dispatchMouseEvent",{type:"mouseMoved",x:x+40,y:y-35,button:"left",buttons:1});
        await until("!document.getElementById('transform-marker').hidden");
        await call("Input.dispatchKeyEvent",{type:"keyDown",key:"z",code:"KeyZ",modifiers:2,windowsVirtualKeyCode:90});
        await call("Input.dispatchKeyEvent",{type:"keyUp",key:"z",code:"KeyZ",modifiers:2,windowsVirtualKeyCode:90});
        const afterUndo=await saved();
        await call("Input.dispatchMouseEvent",{type:"mouseReleased",x:x+40,y:y-35,button:"left",clickCount:1});
        assert.deepEqual(await saved(),afterUndo);
        assert.equal(await value("document.getElementById('redo').disabled"),false);
        accessibility.undoCancelsActiveTransform=true;
      }
    }
    if(width===1440){
      performanceSpike=await value(`(async()=>{
        const domain=await import("./src/domain.mjs");
        const {createModelWorker}=await import("./src/worker-client.mjs");
        const samples=await fetch("./library.json").then(r=>r.json());
        let large=samples.awaji;
        const spans=samples.awaji.design.scene.parts[0].paths.reduce((total,path)=>total+path.segments.length,0);
        const repeats=Math.min(5,Math.floor(7600/spans)-1);
        for(let i=0;i<repeats;i++)large=domain.addTemplate(large,samples.awaji.design,"反復 "+i,[250*(i+1),0,0]).workspace;
        const syncStart=performance.now();
        const baseline=domain.validateWorkspace(large), syncMs=performance.now()-syncStart;
        const worker=createModelWorker(), workerStart=performance.now();
        let mainThreadFrames=0, running=true;
        function frame(){if(running){mainThreadFrames++;requestAnimationFrame(frame);}}
        requestAnimationFrame(frame);
        const result=await worker("inspect",large);
        running=false;
        return {cords:result.model.strands.length,parts:large.design.scene.instances.length,syncMs:Math.round(syncMs),
          workerRoundTripMs:Math.round(performance.now()-workerStart),mainThreadFrames,
          sameStatus:result.report.geometryStatus===baseline.report.geometryStatus,
          sameGeometry:JSON.stringify(result.model)===JSON.stringify(baseline.model)};
      })()`);
      assert.ok(performanceSpike.mainThreadFrames>0);
      assert.equal(performanceSpike.sameStatus,true);
      assert.equal(performanceSpike.sameGeometry,true);
      const research=JSON.parse(await readFile(new URL("../../experiments/scene/spatial-design.json",import.meta.url),"utf8"));
      const legacyWork={format:"mizuhiki-workspace",version:1,title:"旧形式の生成束",design:research,names:{},groups:{},allowance:{}};
      const item=join(profile,"legacy-bundle.json");await writeFile(item,JSON.stringify(legacyWork));
      const {root}=await call("DOM.getDocument");
      const {nodeId}=await call("DOM.querySelector",{nodeId:root.nodeId,selector:"#import-file"});
      await call("DOM.setFileInputFiles",{nodeId,files:[item]});
      await until("document.querySelector('h1').textContent==='旧形式の生成束'");
      await click("水引");
      const labels=await value("[...document.querySelectorAll('#panel .cord-list button')].map(b=>b.dataset.key)");
      assert.ok(labels.includes("cord-ribbon.2"));
      await click("水引 "+(labels.indexOf("cord-ribbon.2")+1));
      await click("錆朱");
      assert.equal((await saved()).design.bundles.find(b=>b.cord==="ribbon").colors[1],"#a1463b");
      await click("構成");
      assert.equal(await value("document.querySelector('#panel').textContent.includes('部分抽出')"),true);
      assert.equal(await value("document.querySelector('#panel').textContent.includes('対象区間を資産に保存')"),false);
      await click("save-variant");await click("compare");
      assert.equal(await value("document.querySelector('#panel h2').textContent"),"現在案と保存案");
      accessibility.legacyDerivedBundle=true;
      await click("edit");
      await until("Boolean(navigator.serviceWorker.controller)");
      const manifest=await call("Page.getAppManifest");
      assert.equal(JSON.parse(manifest.data).display,"standalone");
      const {installabilityErrors}=await call("Page.getInstallabilityErrors");
      assert.deepEqual(installabilityErrors,[]);
      accessibility.browserInstallability=true;
      const swBefore=await value("caches.keys()");
      assert.equal(swBefore.filter(name=>name.startsWith('mizuhiki-shell:')).length,1);
      await call("Network.enable");
      await call("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
      const offlineWork=await saved();
      await call("Page.reload");await delay(120);await until("document.documentElement.dataset.ready==='true'");
      assert.deepEqual(await saved(),offlineWork);
      await click("構成");await click("交差・通過の作例を開く");
      await until("document.querySelector('h1').textContent==='交差と通過'");
      assert.equal((await saved()).title,"交差と通過");
      await call("Browser.setDownloadBehavior",{behavior:"allow",downloadPath:profile});
      await click("export");
      const exported=join(profile,"交差と通過.json");
      for(let i=0;i<60&&!existsSync(exported);i++)await delay(50);
      assert.deepEqual(JSON.parse(await readFile(exported,"utf8")),await saved());
      await call("Network.emulateNetworkConditions",{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
      accessibility.offlineReloadAndWorkerEdit=true;
      accessibility.offlineExport=true;
      const secondTab=await call("Target.createTarget",{url:app,background:true});
      await until("document.querySelector('h1').textContent==='交差と通過'");
      const currentDraft=await saved();
      const updatedWorker=originalWorker.replace(/"id":"([a-f0-9]+)"/u,(_,id)=>'"id":"'+id+'-updated"');
      assert.notEqual(updatedWorker,originalWorker);
      await writeFile(workerFile,updatedWorker);
      await value("navigator.serviceWorker.getRegistration().then(registration=>registration.update()).then(()=>true)");
      await until("!document.getElementById('app-update').hidden");
      await click("app-update");
      await until("document.querySelector('#status').textContent.includes('別タブ')");
      assert.deepEqual(await saved(),currentDraft);
      const concurrentTitle="別のタブから保存した版";
      await value("(()=>{const key='mizuhiki-product-v1',stored=JSON.parse(localStorage.getItem(key)),draft=JSON.parse(stored.draft);draft.title="+
        JSON.stringify(concurrentTitle)+";stored.draft=JSON.stringify(draft);localStorage.setItem(key,JSON.stringify(stored));return true})()");
      assert.equal((await call("Target.closeTarget",{targetId:secondTab.targetId})).success,true);
      await call("Page.bringToFront");
      for(let attempt=0;attempt<12;attempt++){
        const {targetInfos}=await call("Target.getTargets");
        if(!targetInfos.some(target=>target.targetId===secondTab.targetId))break;
        await delay(100);
      }
      // Closing a CDP target can precede removal of its WindowClient.
      for(let attempt=0;attempt<3;attempt++){
        const retry=await value("(()=>{const b=document.getElementById('app-update');return !!b&&!b.hidden&&!b.disabled;})()");
        if(!retry)break;
        await value("document.getElementById('app-update').click()");
        await delay(300);
      }
      await until("document.documentElement.dataset.ready==='true' && document.getElementById('app-update').hidden");
      assert.deepEqual(await saved(),{...currentDraft,title:concurrentTitle});
      assert.equal(await value("document.querySelector('h1').textContent"),concurrentTitle);
      const swAfter=await value("caches.keys()");
      const cachesAfter=swAfter.filter(name=>name.startsWith("mizuhiki-shell:"));
      assert.equal(cachesAfter.length,1);
      assert.ok(cachesAfter[0].endsWith("-updated"));
      accessibility.safeUpdateAndDraftRetention=true;
      assert.equal(await value("caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('mizuhiki-shell:')).map(key=>caches.delete(key)))).then(results=>results.every(Boolean))"),true);
      await call("Page.reload");await delay(120);
      await until("document.documentElement.dataset.ready==='true'");
      assert.equal(await value("document.querySelector('h1').textContent"),concurrentTitle);
      assert.equal((await value("caches.keys()")).filter(name=>name.startsWith("mizuhiki-shell:")).length,1);
      accessibility.onlineRecoversEvictedCache=true;
      const styleFile=new URL("../dist/product/style.css",import.meta.url);
      const approvedStyle=await readFile(styleFile,"utf8");
      try{
        await value("caches.keys().then(keys=>caches.open(keys.find(key=>key.startsWith('mizuhiki-shell:')))).then(cache=>cache.delete(new URL('./style.css',location.href).href))");
        await writeFile(styleFile,approvedStyle+"\n/* different build fixture */\n");
        assert.equal(await value("fetch('./style.css').then(response=>response.status)"),503);
      }finally{
        await writeFile(styleFile,approvedStyle);
      }
      assert.equal(await value("fetch('./style.css').then(response=>response.status)"),200);
      accessibility.rejectsMixedReleaseAssets=true;
      await value("(()=>{const key='mizuhiki-product-v1',stored=JSON.parse(localStorage.getItem(key)),draft=JSON.parse(stored.draft);draft.title='編集中に別画面で保存';stored.draft=JSON.stringify(draft);localStorage.setItem(key,JSON.stringify(stored))})()");
      await click("save-variant");
      await until("document.querySelector('#save-state').textContent==='未保存' && document.querySelector('#status').textContent.includes('別の画面')");
      assert.equal((await saved()).title,"編集中に別画面で保存");
      accessibility.staleEditorCannotOverwriteDraft=true;
    }
    if(width===390){
      const sizes=await value("[...document.querySelectorAll('.camera-tools button, #tabs button, .cord-list button')].filter(n=>n.getClientRects().length).map(n=>[n.getBoundingClientRect().width,n.getBoundingClientRect().height])");
      assert(sizes.every(([w,h])=>w>=44&&h>=44));
      await click("制作");
      await until("getComputedStyle(document.querySelector('#tabs [aria-pressed=true]')).backgroundColor==='rgb(233, 237, 229)'");
      const activeColors=await value("(()=>{const s=getComputedStyle(document.querySelector('#tabs [aria-pressed=true]'));return [s.color,s.backgroundColor]})()");
      assert.deepEqual(activeColors,["rgb(37, 41, 37)","rgb(233, 237, 229)"]);
      accessibility.touchMinCssPx=Math.min(...sizes.flat());
      accessibility.selectedMobileColors=activeColors;
      await call("Emulation.setPageScaleFactor",{pageScaleFactor:2});
      const scale=await value("visualViewport.scale");
      assert.equal(scale,2);
      await call("Emulation.setPageScaleFactor",{pageScaleFactor:1});
      accessibility.mobilePinchScale=scale;
      await click("構成");await click("分離・再合流を開く");
      await until("document.querySelector('h1').textContent==='分離と再合流'");
      await click("close-inspector");
      const linked=await saved();
      const touchPoint=await value(`(async()=>{
        const {validateWorkspace}=await import("./src/domain.mjs");
        const {modelBounds,viewFrame,projectPoint}=await import("../experiments/awaji/renderer.mjs");
        const record=JSON.parse(JSON.parse(localStorage.getItem("mizuhiki-product-v1")).draft);
        const {model}=validateWorkspace(record), r=document.querySelector("#canvas").getBoundingClientRect();
        const angles=[12,38], frame=viewFrame(modelBounds(model),r.width,r.height,1,angles);
        const points=model.strands[0].points,[x,y]=projectPoint(points[Math.floor(points.length/2)],angles,frame);
        return [r.left+x*r.width,r.top+(1-y)*r.height];
      })()`);
      const beforeAngle=await value("document.getElementById('view-angle').textContent");
      await input(...touchPoint,40,8);
      await until("document.querySelector('#status').textContent.includes('複数の部品に続く')");
      assert.equal(await value("document.getElementById('view-angle').textContent"),beforeAngle);
      assert.deepEqual(await saved(),linked);
      accessibility.connectedDragExplainsWithoutRotation=true;
      await click("tool-clear");await click("水引");
      await click("水引 2");await click("水引 4");await click("close-inspector");
      await click("front");await click("zoom");await click("tool-bend");
      const [groupX,groupY]=await value(`(async()=>{
        const {validateWorkspace}=await import("./src/domain.mjs");
        const {projectPoint}=await import("../experiments/awaji/renderer.mjs");
        const {cameraFrame,combinedBounds}=await import("./src/view.mjs");
        const {valueAt}=await import("../experiments/scene/format.mjs");
        const draft=JSON.parse(JSON.parse(localStorage.getItem("mizuhiki-product-v1")).draft);
        const path=draft.design.scene.parts.find(p=>p.id==="split").paths.find(p=>p.id==="c2");
        const {model}=validateWorkspace(draft);
        const r=document.querySelector("#canvas").getBoundingClientRect(), angles=[0,0];
        const frame=cameraFrame({angles,zoom:1,pan:[0,0]},combinedBounds(model),r.width,r.height);
        const [x,y]=projectPoint(valueAt(path.start,path.segments[0],.5),angles,frame);
        return [r.x+r.width*x,r.y+r.height*(1-y)];
      })()`);
      await call("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:groupX,y:groupY}]});
      await call("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:groupX,y:groupY-5}]});
      await until("document.getElementById('selection-label').textContent==='2本 · 分岐の区間'");
      assert.equal(await value("document.getElementById('bend-guide').getAttribute('d').split('M').length-1"),2);
      assert.deepEqual(await saved(),linked);
      await screenshot("mobile-multi-bend-guide",width,height);
      await call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      await until("document.querySelector('#status').textContent.includes('曲げを反映しました')");
      const bentGroup=await saved(), previousScene=linked.design.scene, nextScene=bentGroup.design.scene;
      assert.deepEqual(nextScene.cords,previousScene.cords);
      assert.deepEqual(nextScene.attachments,previousScene.attachments);
      const changedParts=nextScene.parts.filter((part,i)=>JSON.stringify(part)!==JSON.stringify(previousScene.parts[i]));
      assert.deepEqual(changedParts.map(part=>part.id),["split"]);
      const previousSplit=previousScene.parts.find(part=>part.id==="split");
      const changedPaths=changedParts[0].paths.filter((path,i)=>JSON.stringify(path)!==JSON.stringify(previousSplit.paths[i]));
      assert.deepEqual(changedPaths.map(path=>path.id),["c2","c4"]);
      await click("undo");assert.deepEqual(await saved(),linked);
      accessibility.mobileSharedBendShowsBothTargets=true;
      await click("tool-clear");await click("水引");await click("水引 5");await click("close-inspector");
      await click("tool-bend");
      const {x:lockX,y:lockY,tie}=await value(`(async()=>{
        const {validateWorkspace}=await import("./src/domain.mjs");
        const {projectPoint}=await import("../experiments/awaji/renderer.mjs");
        const {cameraFrame,combinedBounds}=await import("./src/view.mjs");
        const draft=JSON.parse(JSON.parse(localStorage.getItem("mizuhiki-product-v1")).draft);
        const {model}=validateWorkspace(draft);
        const tie=model.attachments.find(item=>item.id==="tie");
        const r=document.querySelector("#canvas").getBoundingClientRect(), angles=[0,0];
        const frame=cameraFrame({angles,zoom:1,pan:[0,0]},combinedBounds(model),r.width,r.height);
        const [x,y]=projectPoint(tie.points[0],angles,frame);
        return {x:r.x+r.width*x,y:r.y+r.height*(1-y),tie};
      })()`);
      await input(lockX+4,lockY,0,-6);
      await until("document.querySelector('#status').textContent.includes('固定点です')");
      assert.equal(await value("document.getElementById('bend-lock-marker').hidden"),false);
      assert.equal(await value("document.getElementById('bend-guide').hasAttribute('hidden')"),true);
      assert.equal(await value("document.getElementById('tool-bend').getAttribute('aria-pressed')"),"true");
      assert.deepEqual(await saved(),linked);
      await screenshot("mobile-bend-lock",width,height);
      await input(lockX+16,lockY,-6,0);
      await until("document.querySelector('#status').textContent.includes('曲げを反映しました')");
      assert.equal(await value("document.getElementById('bend-lock-marker').hidden"),true);
      const tieAfterRetry=await value(`(async()=>{
        const {validateWorkspace}=await import("./src/domain.mjs");
        const draft=JSON.parse(JSON.parse(localStorage.getItem("mizuhiki-product-v1")).draft);
        return validateWorkspace(draft).model.attachments[0];
      })()`);
      assert.deepEqual(tieAfterRetry,tie);
      await click("undo");assert.deepEqual(await saved(),linked);
      accessibility.mobileBendLockAllowsRetry=true;
      await click("構成");await click("白紙から始める");
      await until("document.querySelector('h1').textContent==='無題の作品'");
      assert.equal((await saved()).design.scene.cords.length,0);
      await screenshot("mobile-empty",width,height);
      await click("start-empty");
      const initialArea=await value("(()=>{const r=document.querySelector('#canvas').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()");
      assert.ok(initialArea[3]>80);
      const [left,top,w,h]=initialArea;
      await input(left+w*.35,top+h*.45);
      await until("document.querySelector('#path-guide').points.numberOfItems===1");
      await call("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:2});
      const pointBeforePan=await value("document.querySelector('#path-guide').getAttribute('points')");
      const fingers=(type,...touchPoints)=>call("Input.dispatchTouchEvent",{type,touchPoints});
      const a={x:left+w*.4,y:top+h*.3,id:0},b={x:left+w*.6,y:top+h*.3,id:1};
      await fingers("touchStart",a,b);
      await fingers("touchEnd",a);
      await fingers("touchMove",{...b,x:b.x+22,y:b.y-13});
      await until(`document.querySelector('#path-guide').getAttribute('points')!==${JSON.stringify(pointBeforePan)}`);
      await fingers("touchEnd");
      assert.equal(await value("document.querySelector('#path-guide').points.numberOfItems"),1);
      assert.equal((await saved()).design.scene.cords.length,0);
      await click("zoom");
      await call("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:1});
      accessibility.pinchHandoffPreservesDrawing=true;
      await input(left+w*.50,top+h*.72);
      const blank=await saved();
      await until("document.querySelectorAll('#path-points span').length===2");
      await screenshot("mobile-drawing-preview",width,height);
      await click("path-undo");
      await until("document.querySelectorAll('#path-points span').length===1");
      assert.equal(await value("document.getElementById('finish-path').disabled"),true);
      assert.deepEqual(await saved(),blank);
      await click("path-redo");
      await until("document.querySelectorAll('#path-points span').length===2");
      await click("path-undo");
      await input(left+w*.65,top+h*.42);
      assert.equal(await value("document.getElementById('path-redo').disabled"),true);
      assert.deepEqual(await saved(),blank);
      await click("finish-path");
      await until("document.querySelector('#status').textContent.includes('独立した水引の経路')");
      const placed=await saved();
      assert.equal(placed.design.scene.cords.length,1);
      assert.equal(placed.design.scene.parts[0].paths[0].segments.length,1);
      await click("undo");
      assert.deepEqual(await saved(),blank);
      await click("redo");
      assert.deepEqual(await saved(),placed);
      accessibility.drawingHistoryIsSeparateFromWorkspace=true;
      await click("zoom");
      const [bendX,bendY]=await value(`(async()=>{
        const {validateWorkspace}=await import("./src/domain.mjs");
        const {projectPoint}=await import("../experiments/awaji/renderer.mjs");
        const {cameraFrame,combinedBounds}=await import("./src/view.mjs");
        const draft=JSON.parse(JSON.parse(localStorage.getItem("mizuhiki-product-v1")).draft);
        const {model}=validateWorkspace(draft);
        const path=model.strands[0].points;
        const grab=path[0].map((v,i)=>v+.25*(path.at(-1)[i]-v));
        const r=document.querySelector("#canvas").getBoundingClientRect(), angles=[0,0];
        const frame=cameraFrame({angles,zoom:1,pan:[0,0]},combinedBounds(model),r.width,r.height);
        const [x,y]=projectPoint(grab,angles,frame);
        return [r.x+r.width*x,r.y+r.height*(1-y)];
      })()`);
      await input(bendX,bendY);await click("tool-bend");
      await input(left+w*.1,top+h*.18,0,-12);
      await until("document.querySelector('#status').textContent.includes('選んだ水引に触れて')");
      assert.deepEqual(await saved(),placed);
      await call("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:bendX,y:bendY}]});
      await call("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:bendX,y:bendY-12}]});
      await until("!document.getElementById('bend-guide').hasAttribute('hidden')");
      assert.equal(await value("document.querySelector('#status').textContent"),"");
      assert.deepEqual(await saved(),placed);
      await screenshot("mobile-bend-guide",width,height);
      await call("Input.dispatchTouchEvent",{type:"touchCancel",touchPoints:[]});
      await until("document.getElementById('bend-guide').hasAttribute('hidden')");
      assert.deepEqual(await saved(),placed);
      await input(bendX,bendY,0,-12);
      await until("document.querySelector('#status').textContent.includes('曲げを反映しました')");
      const bent=await saved();
      const original=placed.design.scene.parts[0].paths[0], edited=bent.design.scene.parts[0].paths[0];
      const fraction=(edited.segments[0].to[0]-original.start[0])/(original.segments[0].to[0]-original.start[0]);
      assert.ok(Math.abs(fraction-.25)<.03,"曲げは触れた位置に反映する");
      await click("undo");assert.deepEqual(await saved(),placed);
      await click("redo");assert.deepEqual(await saved(),bent);
      await click("undo");assert.deepEqual(await saved(),placed);
      accessibility.mobileBendsAtTouch={fraction,cancelLeavesDraft:true};
      await click("水引");await click("tool-color");await click("錆朱を適用");
      assert.equal((await saved()).design.scene.cords[0].color,"#a1463b");
      accessibility.mobileStartsFromBlank=true;
    }
  }
  if(accessibility.mobileStartsFromBlank){
    await call("Emulation.setDeviceMetricsOverride",{width:844,height:390,mobile:true,deviceScaleFactor:1,
      screenOrientation:{type:"landscapePrimary",angle:90}});
    await until("innerWidth===844");
    assert.equal(await value("document.documentElement.scrollWidth<=innerWidth"),true);
    await screenshot("mobile-landscape",844,390);
    await call("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
    assert.equal(await value("getComputedStyle(document.getElementById('tool-move')).transitionDuration"),"0s");
    accessibility.landscapeAndReducedMotion=true;
    for(const [width,height,mobile,name] of [[1366,768,false,"notebook"],[430,932,true,"mobile-large"]]){
      await call("Emulation.setDeviceMetricsOverride",{width,height,mobile,deviceScaleFactor:1});
      await until("innerWidth==="+width);
      assert.equal(await value("document.documentElement.scrollWidth<=innerWidth"),true);
      assert.ok(await value("document.querySelector('#canvas').clientHeight")>120);
      await screenshot(name,width,height);
    }
    accessibility.additionalViewportSmoke=true;
    await call("Emulation.setDeviceMetricsOverride",{width:320,height:620,mobile:true,deviceScaleFactor:1,
      screenOrientation:{type:"portraitPrimary",angle:0}});
    await until("innerWidth===320");
    await value("globalThis.normalText=parseFloat(getComputedStyle(document.documentElement).fontSize); document.documentElement.style.fontSize=(normalText*2)+'px';");
    assert.equal(await value("parseFloat(getComputedStyle(document.getElementById('tool-move')).fontSize)===normalText*2"),true);
    await click("構成");
    const enlarged=await value(`(()=>{
      const controls=[...document.querySelectorAll('.canvas-actions button,#tabs button,.camera-tools button')].filter(b=>b.getClientRects().length);
      const bands=[".viewport-toolbar",".surfaces",".canvas-actions","#tabs","#panel",".status-bar"]
        .map(selector=>document.querySelector(selector).getBoundingClientRect());
      return {pageFits:document.documentElement.scrollWidth<=innerWidth,
        targetsFit:controls.every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+.5&&r.width>=44&&r.height>=44&&b.scrollWidth<=b.clientWidth+2}),
        bandsDoNotOverlap:bands.slice(1).every((band,i)=>band.top>=bands[i].bottom-.5),
        workArea:document.getElementById('canvas').clientHeight};
    })()`);
    assert.equal(enlarged.pageFits,true);
    assert.equal(enlarged.targetsFit,true);
    assert.equal(enlarged.bandsDoNotOverlap,true);
    assert.ok(enlarged.workArea>=144);
    await screenshot("mobile-large-text",320,620);
    await click("close-inspector");
    assert.equal(await value("getComputedStyle(document.getElementById('panel')).display"),"none");
    await value("document.documentElement.style.fontSize=''");
    accessibility.mobileLargeTextReflow=enlarged;
    await call("Emulation.setDeviceMetricsOverride",{width:390,height:844,mobile:true,deviceScaleFactor:1,
      screenOrientation:{type:"portraitPrimary",angle:0}});
    await until("innerWidth===390");
    await click("構成");await click("白紙から始める");
    await until("!document.querySelector('#empty-stage').hidden && !document.querySelector('#open').disabled");
    await click("start-empty");
    const portraitPoint=await value(`(()=>{const r=document.getElementById('canvas').getBoundingClientRect();
      return [r.x+r.width*.4,r.y+r.height*.45]})()`);
    await input(...portraitPoint);
    await until("document.querySelector('#path-guide').points.numberOfItems===1");
    await call("Emulation.setDeviceMetricsOverride",{width:740,height:320,mobile:true,deviceScaleFactor:1,
      screenOrientation:{type:"landscapePrimary",angle:90}});
    await until("innerWidth===740");
    await value("window.scrollTo(0,0)");
    const drawingLayout=await value(`(()=>{const canvas=document.getElementById('canvas').getBoundingClientRect();
      const controls=[...document.querySelectorAll('#drawing-bar button')];
      return {canvasWidth:canvas.width,canvasHeight:canvas.height,viewportWidth:innerWidth,
        controlsFit:controls.every(b=>{const r=b.getBoundingClientRect();
          return r.width>=44&&r.height>=44&&r.top>=canvas.bottom-.5&&r.bottom<=innerHeight+.5}),
        point:[canvas.x+canvas.width*.58,canvas.y+canvas.height*.68]};
    })()`);
    assert.equal(drawingLayout.controlsFit,true);
    assert.equal(drawingLayout.canvasWidth,drawingLayout.viewportWidth);
    assert.ok(drawingLayout.canvasHeight>=144);
    await input(...drawingLayout.point);
    await until("document.querySelector('#path-guide').points.numberOfItems===2");
    await screenshot("mobile-landscape-drawing",740,320);
    await call("Emulation.setDeviceMetricsOverride",{width:932,height:430,mobile:true,deviceScaleFactor:1,
      screenOrientation:{type:"landscapePrimary",angle:90}});
    await until("innerWidth===932");
    assert.equal(await value(`document.querySelector('#canvas').clientWidth===innerWidth&&
      document.getElementById('drawing-bar').getBoundingClientRect().bottom<=innerHeight`),true);
    assert.equal(await value("document.querySelector('#path-guide').points.numberOfItems"),2);
    await click("path-undo");await until("document.querySelector('#path-guide').points.numberOfItems===1");
    await click("path-redo");await until("document.querySelector('#path-guide').points.numberOfItems===2");
    await click("finish-path");
    await until("document.getElementById('inspector').getClientRects().length>0");
    assert.equal((await saved()).design.scene.cords.length,1);
    accessibility.mobileDrawsThroughRotation={canvasWidth:drawingLayout.canvasWidth,canvasHeight:drawingLayout.canvasHeight,wideLandscape:932};
    await call("Emulation.setDeviceMetricsOverride",{width:390,height:844,mobile:true,deviceScaleFactor:1,
      screenOrientation:{type:"portraitPrimary",angle:0}});
    await until("innerWidth===390");
    const transferDir=join(profile,"mobile-transfer");
    await mkdir(transferDir);
    await call("Browser.setDownloadBehavior",{behavior:"allow",downloadPath:transferDir});
    const exported=join(transferDir,"梅結び 赤.json"), invalid=join(transferDir,"invalid.json");
    await click("rename");await value("document.getElementById('name-input').value='梅結び / 赤'");await click("適用");
    await until("document.querySelector('h1').textContent==='梅結び / 赤'");
    const exportedWork=await saved();
    await click("export");
    for(let i=0;i<60&&!existsSync(exported);i++)await delay(50);
    assert.deepEqual(JSON.parse(await readFile(exported,"utf8")),exportedWork);
    await writeFile(invalid,"{damaged");
    await click("save-variant");
    await click("rename");await value("document.getElementById('name-input').value='作業中の作品'");await click("適用");
    await until("document.querySelector('h1').textContent==='作業中の作品'");
    const userWork=await saved();
    await click("export");
    const secondExport=join(transferDir,"作業中の作品.json");
    for(let i=0;i<60&&!existsSync(secondExport);i++)await delay(50);
    assert.deepEqual(JSON.parse(await readFile(secondExport,"utf8")),userWork);
    await click("制作");await click("制作メモを書き出す");
    const makingMemo=join(transferDir,"作業中の作品-制作メモ.txt");
    for(let i=0;i<60&&!existsSync(makingMemo);i++)await delay(50);
    assert.ok((await readFile(makingMemo,"utf8")).startsWith(userWork.title+"\n"));
    accessibility.mobileExportsUseWorkspaceTitle=true;
    await click("compare");await click("compare-saved");
    await call("Page.setInterceptFileChooserDialog",{enabled:true});
    await call("DOM.enable");const {root}=await call("DOM.getDocument");
    const {nodeId}=await call("DOM.querySelector",{nodeId:root.nodeId,selector:"#import-file"});
    const openFile=async file=>{
      const previous=fileChoosers;
      await click("open");
      assert.equal(fileChoosers,previous+1);
      await call("DOM.setFileInputFiles",{nodeId,files:[file]});
    };
    await openFile(invalid);
    await until("document.querySelector('#status').textContent.includes('JSON')");
    assert.equal(await value("document.querySelector('#compare').getAttribute('aria-pressed')"),"true");
    assert.equal(await value("document.querySelector('#primary-stage').hidden"),true);
    assert.deepEqual(await saved(),userWork);
    await screenshot("mobile-file-import-rejected",390,844);
    await openFile(exported);
    await until("document.querySelector('#status').textContent.includes('作品を読み込みました')");
    assert.equal(await value("document.querySelector('#edit').getAttribute('aria-pressed')"),"true");
    assert.deepEqual(await saved(),exportedWork);
    await click("undo");assert.deepEqual(await saved(),userWork);
    await click("redo");assert.deepEqual(await saved(),exportedWork);
    await click("構成");await click("白紙から始める");await click("start-empty");
    const point=await value(`(()=>{const r=document.querySelector('#canvas').getBoundingClientRect();
      return [r.x+r.width*.4,r.y+r.height*.5]})()`);
    await input(...point);
    await until("document.querySelector('#path-guide').points.numberOfItems===1");
    const previous=fileChoosers;
    await click("open");
    await until("document.querySelector('#status').textContent.includes('描画を中止')");
    assert.equal(fileChoosers,previous);
    assert.equal(await value("document.querySelector('#path-guide').points.numberOfItems"),1);
    assert.equal((await saved()).design.scene.cords.length,0);
    accessibility.mobileImportIsTransactional=true;
    await click("cancel-path");
    const lastSaved=await saved();
    await value(`globalThis.draftSetItem=Storage.prototype.setItem; Storage.prototype.setItem=function(key,value){
      if(key==='mizuhiki-product-v1')throw new DOMException('test quota','QuotaExceededError');
      return draftSetItem.call(this,key,value);
    };`);
    await click("rename");await value("document.getElementById('name-input').value='保存できていない編集'");await click("適用");
    await until("document.querySelector('#save-state').textContent==='未保存'");
    assert.deepEqual(await saved(),lastSaved);
    await click("orbit");
    assert.equal(await value(`(()=>{const r=document.querySelector('#export-unsaved').getBoundingClientRect();
      return r.width>=44&&r.height>=44&&r.bottom<=innerHeight+.5;
    })()`),true);
    await screenshot("mobile-unsaved-export",390,844);
    await click("export-unsaved");
    const recoveryFile=join(transferDir,"保存できていない編集.json");
    for(let i=0;i<60&&!existsSync(recoveryFile);i++)await delay(50);
    assert.deepEqual(JSON.parse(await readFile(recoveryFile,"utf8")),{...lastSaved,title:"保存できていない編集"});
    assert.equal(await value("document.querySelector('#save-state').textContent"),"未保存");
    assert.deepEqual(await saved(),lastSaved);
    await value("Storage.prototype.setItem=draftSetItem");
    await click("rename");await value("document.getElementById('name-input').value='保存を再開'");await click("適用");
    await until("document.querySelector('#save-state').textContent==='下書きを端末に保存'");
    assert.equal(await value("document.querySelector('#export-unsaved').hidden"),true);
    assert.equal((await saved()).title,"保存を再開");
    accessibility.mobileSaveFailureOffersCurrentExport=true;
    await click("edit");await click("start-empty");
    const draftPoint=await value(`(()=>{const r=document.getElementById('canvas').getBoundingClientRect();
      return [r.x+r.width*.4,r.y+r.height*.47]})()`);
    await input(...draftPoint);
    await until("document.querySelector('#path-points').childElementCount===1");
    const remoteTab=await call("Target.createTarget",{url:app,background:true});
    const {sessionId:remoteSession}=await call("Target.attachToTarget",{targetId:remoteTab.targetId,flatten:true});
    await call("Page.bringToFront",{},remoteSession);
    await until("document.documentElement?.dataset.ready==='true'","copied tab ready",remoteSession);
    await value(`(()=>{
      document.getElementById('rename').click();document.getElementById('name-input').value='別画面の新しい下書き';
      document.querySelector('#name-dialog button[value=apply]').click();
    })()`,remoteSession);
    await until("document.querySelector('#status').textContent.includes('作品名を変更しました')","copied tab saved",remoteSession);
    await call("Page.bringToFront");
    await until("!document.getElementById('reload-draft').hidden");
    assert.equal(await value("document.querySelector('h1').textContent"),"保存を再開");
    assert.equal(await value("document.querySelector('#save-state').textContent"),"別画面で更新");
    await click("reload-draft");
    await until("document.querySelector('#status').textContent.includes('描画を中止')");
    assert.equal(await value("document.querySelector('#path-points').childElementCount"),1);
    await click("cancel-path");
    await screenshot("mobile-newer-draft",390,844);
    await click("reload-draft");
    await until("document.documentElement.dataset.ready==='true' && document.querySelector('h1').textContent==='別画面の新しい下書き'");
    assert.equal(await value("document.getElementById('reload-draft').hidden"),true);
    assert.equal((await saved()).title,"別画面の新しい下書き");
    assert.equal((await call("Target.closeTarget",{targetId:remoteTab.targetId})).success,true);
    accessibility.mobileNoticesOtherTabDraft=true;
    await click("tool-loop");
    await until("document.querySelector('#status').textContent.includes('輪を追加しました')");
    const loopWork=await saved(), cord=loopWork.design.scene.cords[0];
    assert.equal(cord.closed,true);
    const zoomBeforeSize=await value("document.getElementById('zoom').textContent");
    const gripX=()=>value("(()=>{const r=document.getElementById('scale-handle').getBoundingClientRect();return r.left+r.width/2})()");
    await until("!document.getElementById('scale-handle').hidden");
    const x=await gripX(), y=await value("(()=>{const r=document.getElementById('scale-handle').getBoundingClientRect();return r.top+r.height/2})()");
    await call("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
    await call("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x+32,y}]});
    await until(`document.getElementById('scale-handle').getBoundingClientRect().right>${x+39}`);
    assert.deepEqual(await saved(),loopWork);
    await screenshot("mobile-loop-resize",390,844);
    await call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await until("document.querySelector('#status').textContent.includes('大きさを変更しました')");
    const resized=await saved();
    assert.ok(resized.design.scene.instances[0].scale>1.2);
    assert.equal(resized.design.scene.cords[0].radius,cord.radius);
    assert.equal(await value("document.getElementById('zoom').textContent"),zoomBeforeSize);
    await until("!document.getElementById('loop-grips').hasAttribute('hidden')");
    const [rimX,rimY]=await value(`(()=>{const r=document.querySelector('#loop-grips circle:not([hidden])').getBoundingClientRect();
      return [r.x+r.width/2,r.y+r.height/2];})()`);
    await call("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:rimX,y:rimY}]});
    await call("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:rimX-14,y:rimY-21}]});
    await until("!document.getElementById('pull-preview').hasAttribute('hidden')");
    assert.deepEqual(await saved(),resized);
    await screenshot("mobile-loop-rim-pull",390,844);
    await call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await until("document.querySelector('#status').textContent==='形を調整しました。'");
    const shaped=await saved();
    assert.notDeepEqual(shaped.design.scene.parts,resized.design.scene.parts);
    assert.deepEqual(shaped.design.scene.instances,resized.design.scene.instances);
    assert.deepEqual(shaped.design.scene.cords,resized.design.scene.cords);
    assert.equal(await value("document.getElementById('zoom').textContent"),zoomBeforeSize);
    await click("undo");assert.deepEqual(await saved(),resized);
    await click("undo");assert.deepEqual(await saved(),loopWork);
    accessibility.mobileLoopResizesOnCanvas=true;
    accessibility.mobileShapesLoopRimWithoutChangingScale=true;
    await value("localStorage.clear()");
    await call("Page.reload");
    await until("document.documentElement?.dataset.ready==='true' && document.querySelector('h1')?.textContent==='あわじ結び'");
    const originalKnot=await value(`(async()=>{
      const work=await fetch('./library.json').then(r=>r.json()).then(r=>r.awaji);
      return work;
    })()`);
    const [pullX,pullY]=await value(`(()=>{const r=document.getElementById('canvas').getBoundingClientRect();
      return [r.left+r.width*(136/390),r.top+r.height*.428];})()`);
    await input(pullX,pullY);await click("tool-bend");
    await call("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:pullX,y:pullY}]});
    await call("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:pullX-3,y:pullY-27}]});
    await until("!document.getElementById('pull-preview').hasAttribute('hidden')");
    assert.equal(await value("localStorage.getItem('mizuhiki-product-v1')"),null);
    await screenshot("mobile-knot-pull",390,844);
    await call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await until("document.querySelector('#status').textContent==='形を調整しました。'");
    const revisedKnot=await saved();
    assert.deepEqual(revisedKnot.design.scene.cords,originalKnot.design.scene.cords);
    assert.deepEqual(revisedKnot.design.scene.instances,originalKnot.design.scene.instances);
    assert.equal(await value("document.getElementById('tool-bend').getAttribute('aria-pressed')"),"true");
    await click("undo");assert.deepEqual(await saved(),originalKnot);
    accessibility.mobilePullsExistingKnotLocally=true;
    await click("tool-clear");await click("水引");await click("水引 1");await click("水引 2");
    await click("close-inspector");await click("tool-bend");
    await call("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:pullX,y:pullY}]});
    await call("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:pullX-3,y:pullY-27}]});
    await until("!document.getElementById('pull-preview').hasAttribute('hidden')&&document.querySelectorAll('#pull-preview polyline').length===2");
    assert.deepEqual(await saved(),originalKnot);
    await screenshot("mobile-knot-bundle-pull",390,844);
    await call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await until("document.querySelector('#status').textContent==='形を調整しました。'");
    const bundle=await saved(), originalPaths=originalKnot.design.scene.parts[0].paths;
    const changed=bundle.design.scene.parts[0].paths.map((path,i)=>
      path.segments.filter((span,j)=>JSON.stringify(span)!==JSON.stringify(originalPaths[i].segments[j])).length);
    assert.ok(changed[0]>10&&changed[1]>10);
    assert.equal(changed[2],0);
    assert.deepEqual(bundle.design.scene.cords,originalKnot.design.scene.cords);
    await until("document.getElementById('selection-label').textContent==='2本 · 縁を引く'");
    await click("undo");assert.deepEqual(await saved(),originalKnot);
    accessibility.mobilePullsTwoKnotStrandsTogether=true;
    await click("構成");await click("白紙から始める");await click("tool-path");
    const [ex,ey,ew]=await value(`(()=>{const r=document.getElementById('canvas').getBoundingClientRect();
      return [r.left,r.top+r.height*.48,r.width];})()`);
    await input(ex+ew*.27,ey);await input(ex+ew*.67,ey);await click("finish-path");
    await until("document.querySelector('#status').textContent.includes('独立した水引の経路')");
    await click("水引");await click("水引 1");await click("close-inspector");await click("tool-bend");
    const endBefore=await saved();
    await until("!document.getElementById('free-end-grips').hasAttribute('hidden')");
    const [tx,ty]=await value(`(()=>{const r=document.querySelector('#free-end-grips circle').getBoundingClientRect();
      return [r.x+r.width/2,r.y+r.height/2];})()`);
    await call("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:tx,y:ty}]});
    await call("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:tx-21,y:ty-14}]});
    await until("!document.getElementById('pull-preview').hasAttribute('hidden')");
    assert.deepEqual(await saved(),endBefore);
    await screenshot("mobile-free-end-pull",390,844);
    await call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await until("document.querySelector('#status').textContent==='形を調整しました。'");
    const endAfter=await saved();
    const oldPath=endBefore.design.scene.parts[0].paths[0], newPath=endAfter.design.scene.parts[0].paths[0];
    assert.notDeepEqual(newPath.start,oldPath.start);
    assert.deepEqual(newPath.segments,oldPath.segments);
    await click("undo");assert.deepEqual(await saved(),endBefore);
    accessibility.mobilePullsAFreeCordEnd=true;
    await click("tool-bend");
    await until("!document.getElementById('free-end-grips').hasAttribute('hidden')");
    const [mx,my]=await value(`(()=>{const grips=[...document.querySelectorAll('#free-end-grips circle')];
      const [a,b]=grips.map(node=>node.getBoundingClientRect());
      return [(a.x+a.width/2+b.x+b.width/2)/2,(a.y+a.height/2+b.y+b.height/2)/2];})()`);
    await input(mx,my,0,-35);
    await until("document.querySelector('#status').textContent==='曲げを反映しました。'");
    const curvedBefore=await saved();
    const curvedPath=curvedBefore.design.scene.parts[0].paths[0];
    assert.equal(curvedPath.segments[0].kind,"cubic");
    await click("tool-bend");
    assert.equal(await value("document.querySelector('#tool-bend').getAttribute('aria-pressed')"),"false");
    await until("!document.getElementById('free-end-grips').hasAttribute('hidden')");
    const [cx,cy]=await value(`(()=>{const r=document.querySelector('#free-end-grips circle').getBoundingClientRect();
      return [r.x+r.width/2,r.y+r.height/2];})()`);
    await call("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:cx,y:cy}]});
    await call("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:cx-23,y:cy+18}]});
    await until("!document.getElementById('pull-preview').hasAttribute('hidden')");
    assert.deepEqual(await saved(),curvedBefore);
    await screenshot("mobile-curved-end-pull",390,844);
    await call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await until("document.querySelector('#status').textContent==='形を調整しました。'");
    const changedCurve=(await saved()).design.scene.parts[0].paths[0];
    assert.notDeepEqual(changedCurve.start,curvedPath.start);
    assert.deepEqual(changedCurve.segments.slice(1),curvedPath.segments.slice(1));
    await click("undo");assert.deepEqual(await saved(),curvedBefore);
    accessibility.mobilePullsABentCordEnd=true;
    accessibility.mobilePullsAVisibleEndWithoutChoosingATool=true;
    await value("localStorage.clear()");
    await call("Page.reload");
    await until("document.documentElement.dataset.ready==='true' && document.querySelector('h1')?.textContent==='あわじ結び'");
    await click("tool-loop");
    await until("!document.querySelector('#scale-handle').hidden");
    const [edgeX,edgeY]=await value(`(()=>{const r=document.querySelector('#scale-handle').getBoundingClientRect();
      return [r.x+r.width/2,r.y+r.height/2];})()`);
    await input(edgeX,edgeY,28,0);
    await until("document.querySelector('#status').textContent.includes('大きさを変更しました')");
    await until(`(()=>{const bottom=document.querySelector('#canvas').getBoundingClientRect().bottom;
      const grips=[...document.querySelectorAll('#loop-grips circle:not([hidden])')].map(node=>node.getBoundingClientRect());
      return grips.length===3&&grips.every(r=>bottom-(r.y+r.height/2)>=27.5);})()`);
    assert.equal(await value("document.querySelector('#zoom').textContent"),"100%");
    accessibility.mobileResizeKeepsRimGripsReachable=true;
  }
  assert.deepEqual(errors,[]);
  const result={browser:version,node:process.version,origin:tls?"private loopback HTTPS":"trusted loopback HTTP",scenarios:rows,comparison,contrast,accessibility,performanceSpike,runtimeErrors:errors.length,
    scope:"Chromium/SwiftShader, same task, virtual viewports, synthetic input"};
  await writeFile(new URL("browser.json",out),JSON.stringify(result,null,2)+"\n");
  console.log(JSON.stringify(result,null,2));
}finally{
  await writeFile(workerFile,originalWorker);
  socket?.close();
  browser.kill();
  await stop;
  await new Promise(resolve=>server.close(resolve));
  await rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:200});
}
