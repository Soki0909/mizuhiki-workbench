export function createModelWorker() {
  let worker;
  let sequence=0;
  const pending=new Map();
  function abort(message) {
    worker?.terminate();
    worker=undefined;
    for(const [id,task] of pending){clearTimeout(task.timer);task.reject(new Error(message));pending.delete(id);}
  }
  function open(){
    const client=new Worker(new URL("./worker.mjs",import.meta.url),{type:"module"});
    client.addEventListener("error",()=>abort("検査処理を起動できません。ページを開き直してください。"));
    client.addEventListener("messageerror",()=>abort("検査結果を読み取れません。変更は保存されていません。"));
    client.addEventListener("message",({data})=>{
      const task=pending.get(data.id);
      if(!task)return;
      clearTimeout(task.timer);
      pending.delete(data.id);
      if(data.error)task.reject(new Error(data.error));
      else task.resolve(data.value);
    });
    return client;
  }
  return (kind,workspace,...args)=>new Promise((resolve,reject)=>{
    worker??=open();
    const id=++sequence;
    const timer=setTimeout(()=>abort("検査が時間内に終わりませんでした。変更範囲を小さくしてください。"),25_000);
    pending.set(id,{resolve,reject,timer});
    try{worker.postMessage({id,kind,workspace,args});}
    catch(error){clearTimeout(timer);pending.delete(id);reject(error);}
  });
}
