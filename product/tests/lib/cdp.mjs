// Minimal Chrome DevTools Protocol driver for walkthroughs and E2E checks.
// It launches an isolated headless Chrome, emulates a device and exposes
// touch, mouse and keyboard input plus screenshots. No runtime dependency.
import {spawn} from "node:child_process";
import {once} from "node:events";
import {existsSync} from "node:fs";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";

export const chromePath=()=>process.env.CHROME_PATH??["C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome","/usr/bin/chromium","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(existsSync);

export const devices={
  desktop:{width:1440,height:900,scale:1,mobile:false,touch:false},
  laptop:{width:1280,height:760,scale:1,mobile:false,touch:false},
  phone:{width:390,height:844,scale:2,mobile:true,touch:true},
  small:{width:320,height:640,scale:2,mobile:true,touch:true},
  landscape:{width:844,height:390,scale:2,mobile:true,touch:true}
};

export async function launch({headless=true,gl=["--use-angle=swiftshader","--enable-unsafe-swiftshader"]}={}){
  const chrome=chromePath();
  if(!chrome)throw new Error("Set CHROME_PATH to Chromium");
  const profile=await mkdtemp(join(tmpdir(),"mizuhiki-cdp-"));
  const proc=spawn(chrome,[...(headless?["--headless"]:[]),"--no-first-run","--no-proxy-server","--disable-background-networking",
    ...gl,"--hide-scrollbars","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],
    {stdio:"ignore",windowsHide:true});
  let port;
  for(let i=0;i<150&&!port;i++){
    try{port=(await readFile(join(profile,"DevToolsActivePort"),"utf8")).split("\n")[0];}
    catch(error){if(!["ENOENT","EBUSY"].includes(error.code))throw error;await delay(60);}
  }
  if(!port)throw new Error("Chrome did not start");
  const endpoint="http://127.0.0.1:"+port;
  const targets=await (await fetch(endpoint+"/json/list")).json();
  const target=targets.find(t=>t.type==="page");
  const socket=new WebSocket(target.webSocketDebuggerUrl);
  await once(socket,"open");
  let seq=0;
  const pending=new Map(), errors=[], logs=[];
  socket.addEventListener("message",e=>{
    const msg=JSON.parse(e.data);
    if(msg.method==="Runtime.exceptionThrown")errors.push(msg.params.exceptionDetails.exception?.description??msg.params.exceptionDetails.text);
    // What the Content-Security-Policy stops is reported here and nowhere else.
    if(msg.method==="Log.entryAdded"&&msg.params.entry.source==="security")errors.push(msg.params.entry.text);
    if(msg.method==="Runtime.consoleAPICalled")logs.push(msg.params.type+": "+msg.params.args.map(a=>a.value??a.description).join(" "));
    pending.get(msg.id)?.(msg);
  });
  const call=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++seq;
    const timer=setTimeout(()=>{pending.delete(id);reject(new Error("CDP timeout: "+method));},20000);
    pending.set(id,msg=>{clearTimeout(timer);pending.delete(id);msg.error?reject(new Error(method+": "+msg.error.message)):resolve(msg.result);});
    socket.send(JSON.stringify({id,method,params}));
  });
  await call("Page.enable");await call("Runtime.enable");await call("Log.enable");
  let device=devices.desktop;
  const page={
    call,errors,logs,
    async emulate(name,extra={}){
      device={...devices[name]??name,...extra};
      await call("Emulation.setDeviceMetricsOverride",{width:device.width,height:device.height,deviceScaleFactor:device.scale,mobile:device.mobile});
      await call("Emulation.setTouchEmulationEnabled",device.touch?{enabled:true,maxTouchPoints:5}:{enabled:false});
      if(extra.reducedMotion||extra.forcedColors)await call("Emulation.setEmulatedMedia",{features:[
        ...(extra.reducedMotion?[{name:"prefers-reduced-motion",value:"reduce"}]:[]),
        ...(extra.forcedColors?[{name:"forced-colors",value:"active"}]:[])]});
    },
    async goto(url){await call("Page.navigate",{url});await page.until("document.readyState==='complete'");},
    async eval(expression){
      const r=await call("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
      if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);
      return r.result.value;
    },
    async until(expression,timeout=8000){
      const end=Date.now()+timeout;
      while(Date.now()<end){if(await page.eval(expression).catch(()=>false))return;await delay(50);}
      throw new Error("Timed out: "+expression);
    },
    async box(selector){
      return page.eval(`(()=>{const n=document.querySelector(${JSON.stringify(selector)});if(!n)return null;const r=n.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,width:r.width,height:r.height,left:r.left,top:r.top}})()`);
    },
    async tap(x,y){
      if(typeof x==="string"){const b=await page.box(x);if(!b)throw new Error("No element "+x);({x,y}=b);}
      if(device.touch){
        // A finger does not wait for the page to answer before it lifts.
        await Promise.all([call("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]}),
          call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]})]);
      }else{
        await call("Input.dispatchMouseEvent",{type:"mouseMoved",x,y});
        await call("Input.dispatchMouseEvent",{type:"mousePressed",x,y,button:"left",clickCount:1});
        await call("Input.dispatchMouseEvent",{type:"mouseReleased",x,y,button:"left",clickCount:1});
      }
      await delay(60);
    },
    async drag(from,to,{steps=12,hold=0,button="left",modifiers=0}={}){
      const at=t=>[from[0]+(to[0]-from[0])*t,from[1]+(to[1]-from[1])*t];
      if(device.touch){
        await call("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:from[0],y:from[1]}]});
        if(hold)await delay(hold);
        for(let i=1;i<=steps;i++){const [x,y]=at(i/steps);await call("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y}]});await delay(16);}
        await call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      }else{
        await call("Input.dispatchMouseEvent",{type:"mouseMoved",x:from[0],y:from[1]});
        await call("Input.dispatchMouseEvent",{type:"mousePressed",x:from[0],y:from[1],button,clickCount:1,modifiers});
        if(hold)await delay(hold);
        for(let i=1;i<=steps;i++){const [x,y]=at(i/steps);await call("Input.dispatchMouseEvent",{type:"mouseMoved",x,y,button,buttons:button==="left"?1:button==="middle"?4:2,modifiers});await delay(16);}
        await call("Input.dispatchMouseEvent",{type:"mouseReleased",x:to[0],y:to[1],button,clickCount:1,modifiers});
      }
      await delay(80);
    },
    async pinch(center,from,to,steps=10){
      const pts=d=>[{x:center[0]-d/2,y:center[1],id:1},{x:center[0]+d/2,y:center[1],id:2}];
      await call("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:pts(from)});
      for(let i=1;i<=steps;i++)await call("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:pts(from+(to-from)*i/steps)});
      await call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      await delay(80);
    },
    async wheel(x,y,deltaY,modifiers=0){await call("Input.dispatchMouseEvent",{type:"mouseWheel",x,y,deltaX:0,deltaY,modifiers});await delay(60);},
    async key(key,{code=key,modifiers=0,text}={}){
      const vk={Escape:27,Enter:13,Tab:9,Delete:46,Backspace:8,ArrowLeft:37,ArrowRight:39,ArrowUp:38,ArrowDown:40," ":32}[key]??key.toUpperCase().charCodeAt(0);
      await call("Input.dispatchKeyEvent",{type:"rawKeyDown",key,code,modifiers,windowsVirtualKeyCode:vk});
      if(text??(key.length===1?key:undefined))await call("Input.dispatchKeyEvent",{type:"char",key,text:text??key,modifiers});
      await call("Input.dispatchKeyEvent",{type:"keyUp",key,code,modifiers,windowsVirtualKeyCode:vk});
      await delay(40);
    },
    async type(text){await call("Input.insertText",{text});},
    async shot(file){
      const {data}=await call("Page.captureScreenshot",{format:"png"});
      await writeFile(file,Buffer.from(data,"base64"));
      return file;
    },
    wait:ms=>delay(ms),
    async close(){
      try{socket.close();}catch{}
      proc.kill();
      await Promise.race([once(proc,"exit"),delay(2000)]);
      await rm(profile,{recursive:true,force:true}).catch(()=>{});
    }
  };
  return page;
}
