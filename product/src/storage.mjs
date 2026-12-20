import {parseWorkspace,serialize,utf8Length} from "./domain.mjs";
import {validViewportRevision} from "./viewport-storage.mjs";
export const storageKey = "mizuhiki-product-v1";
export const backupKey = storageKey+"-backup";
const knownGood = new WeakMap();
function decode(raw) {
  const data = JSON.parse(raw);
  if (![1,2].includes(data?.version)||typeof data.draft!=="string"||!Array.isArray(data.variants)||data.variants.length>4)
    throw new Error("保存した下書きの形式を読み込めません。");
  return {draft:parseWorkspace(data.draft),variants:data.variants.map(text=>parseWorkspace(text).workspace),
    ...(validViewportRevision(data.viewportRevision)&&{viewportRevision:data.viewportRevision})};
}
export function loadDraft(storage) {
  const raw=storage.getItem(storageKey);
  if(raw===null&&!storage.getItem(backupKey))return null;
  try{
    const current=decode(raw);
    knownGood.set(storage,raw);
    return current;
  }catch(error){
    const backup=storage.getItem(backupKey);
    if(!backup)throw error;
    return {...decode(backup),recovered:true};
  }
}
export function saveDraft(storage, workspace, variants, {expected,viewportRevision}={}) {
  const value=JSON.stringify({version:2,draft:serialize(workspace),variants:variants.map(serialize),
    ...(validViewportRevision(viewportRevision)&&{viewportRevision})});
  if(utf8Length(value)>4_500_000) throw new Error("保存できる容量を超えました。作品をファイルに書き出してください。");
  const previous=storage.getItem?.(storageKey);
  if(expected!==undefined&&previous!==expected)
    throw new Error("別の画面で下書きが更新されました。この作品を書き出して保管してください。");
  const alreadyChecked=knownGood.get(storage)===previous;
  storage.setItem(storageKey,value);
  knownGood.set(storage,value);
  if(!previous||previous===value||utf8Length(previous)>600_000)return value;
  try{
    if(!alreadyChecked)decode(previous);
    storage.setItem(backupKey,previous);
  }catch{/* Preserve an existing backup when the previous primary is invalid or backup storage is full. */}
  return value;
}
