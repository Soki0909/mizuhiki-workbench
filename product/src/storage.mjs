import {parseWorkspace} from "./domain.mjs";
export const storageKey = "mizuhiki-product-v1";
export function loadDraft(storage) {
  const raw = storage.getItem(storageKey);
  if (raw === null) return null;
  const data = JSON.parse(raw);
  if (data?.version!==1||typeof data.draft!=="string"||!Array.isArray(data.variants)||data.variants.length>4)
    throw new Error("保存した下書きの形式を読み込めません。");
  return {draft:parseWorkspace(data.draft),variants:data.variants.map(text=>parseWorkspace(text).workspace)};
}
export function saveDraft(storage, workspace, variants) {
  const value=JSON.stringify({version:1,draft:JSON.stringify(workspace),variants:variants.map(item=>JSON.stringify(item))});
  if(value.length>4_500_000) throw new Error("保存できる容量を超えました。作品をファイルに書き出してください。");
  storage.setItem(storageKey,value);
}
