// What the colour screen keeps on this device: the current document and the bookmarks (kept colourings).
// Works opened in the editor live under their own key in the editor's own draft format.
import {backupKey,storageKey} from "../storage.mjs";
import {validDoc} from "./doc.mjs";
import {validCord} from "./thread.mjs";

export const studioKey="mizuhiki-studio-v1";
export const maxNotes=60, maxMine=60, maxName=20;
const idPattern=/^[a-z0-9-]{1,40}$/;
export const legacyWork="draft";

/** Keys of a work. The draft of earlier versions keeps its original keys, so nothing has to be moved. */
export function workKeys(id){
  if(!id||id===legacyWork)return {key:storageKey,backup:backupKey};
  if(!idPattern.test(id))throw new Error("作品の番号を認識できません。");
  return {key:"mizuhiki-work:"+id,backup:"mizuhiki-work:"+id+"-backup"};
}
/** The editor's storage functions name fixed keys; this maps them to one work. */
export function workStorage(storage,id){
  const {key,backup}=workKeys(id), map={[storageKey]:key,[backupKey]:backup}, at=name=>map[name]??name;
  return {key,getItem:name=>storage.getItem(at(name)),setItem:(name,value)=>storage.setItem(at(name),value),removeItem:name=>storage.removeItem(at(name))};
}
export const validNote=note=>typeof note?.id==="string"&&idPattern.test(note.id)&&Number.isFinite(note.at)&&validDoc(note.doc);

/** A cord the maker has at hand: how it looks, and the name it goes by. */
export const validMine=item=>typeof item?.id==="string"&&idPattern.test(item.id)&&validCord(item.cord)&&typeof item.name==="string"&&[...item.name].length<=maxName;

export function readStudio(storage){
  const empty={doc:null,notes:[],mine:[],ground:"mist",tight:false};
  let value;
  try{value=JSON.parse(storage.getItem(studioKey));}catch{return {...empty,broken:true};}
  if(value===null)return empty;
  if(value?.version!==1)return {...empty,broken:true};
  return {doc:validDoc(value.doc)?value.doc:null,notes:(Array.isArray(value.notes)?value.notes:[]).filter(validNote),
    mine:(Array.isArray(value.mine)?value.mine:[]).filter(validMine),tight:value.tight===true,
    adopted:value.adopted===true,
    ground:["mist","plain","night"].includes(value.ground)?value.ground:"mist"};
}
/**
 * Read the latest saved state, change it, write it back. Another tab may have kept a colouring
 * meanwhile, so callers describe the change instead of handing over a whole list.
 */
export function updateStudio(storage,change){
  const raw=storage.getItem(studioKey), current=readStudio(storage);
  // Do not overwrite something this version cannot read: put it aside first.
  if(current.broken&&raw)storage.setItem(studioKey+"-unread",raw);
  const {broken,...known}=current;
  const next={...known,...change(known)};
  storage.setItem(studioKey,JSON.stringify({version:1,...next}));
  return next;
}
export const newId=()=>Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,7);
