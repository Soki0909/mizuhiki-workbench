export function setupPwa({install,update,dialog,beforeUpdate,message}){
  if(!window.isSecureContext||!("serviceWorker" in navigator))return;
  const standalone=matchMedia("(display-mode: standalone)");
  const ios=/iP(hone|ad|od)/.test(navigator.userAgent)||
    (navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  let prompt, registration, applying=false;
  const sync=()=>{install.hidden=standalone.matches||navigator.standalone||(!prompt&&!ios);};
  standalone.addEventListener("change",sync);
  addEventListener("beforeinstallprompt",event=>{event.preventDefault();prompt=event;sync();});
  addEventListener("appinstalled",()=>{prompt=null;install.hidden=true;});
  install.addEventListener("click",async()=>{
    if(!prompt){dialog.showModal();return;}
    const request=prompt;
    prompt=null;
    try{await request.prompt();}finally{sync();}
  });
  update.addEventListener("click",()=>{
    if(!registration?.waiting||!beforeUpdate())return;
    applying=true;
    update.disabled=true;
    registration.waiting.postMessage("apply-update");
  });
  navigator.serviceWorker.addEventListener("message",event=>{
    if(event.data!=="close-other-windows")return;
    applying=false;
    update.disabled=false;
    message("開いている水引工房の別タブやウィンドウを閉じてから更新してください。");
  });
  navigator.serviceWorker.addEventListener("controllerchange",()=>{if(applying)location.reload();});
  navigator.serviceWorker.register(new URL("../sw.js",import.meta.url),{updateViaCache:"none"}).then(worker=>{
    registration=worker;
    const show=()=>{update.hidden=!registration.waiting;};
    show();
    registration.addEventListener("updatefound",()=>{
      registration.installing?.addEventListener("statechange",show);
    });
    document.addEventListener("visibilitychange",()=>{
      if(document.visibilityState==="visible")registration.update().catch(()=>{});
    });
  }).catch(()=>message("オフライン用の準備ができませんでした。接続後に再読込してください。"));
  sync();
}
