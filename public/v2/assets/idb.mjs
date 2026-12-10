const DB_NAME="simrah-v2-offline",VERSION=1;
let connection;
export function openOffline(){
  if(connection)return connection;
  connection=new Promise((resolve,reject)=>{
    const req=indexedDB.open(DB_NAME,VERSION);
    req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains("outbox")){const s=db.createObjectStore("outbox",{keyPath:"id"});s.createIndex("owner","ownerId");}if(!db.objectStoreNames.contains("settings"))db.createObjectStore("settings",{keyPath:"key"});};
    req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();connection=undefined;};resolve(db);};
    req.onerror=()=>{connection=undefined;reject(req.error);};
  });return connection;
}
export async function transaction(store,mode,fn){
  const db=await openOffline();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(store,mode),object=tx.objectStore(store);let value;
    const result=fn(object,v=>{value=v;});
    if(result?.then){tx.abort();reject(new Error("Use IDB request callbacks inside transactions."));return;}
    tx.oncomplete=()=>resolve(value);tx.onabort=tx.onerror=()=>reject(tx.error||new Error("Offline transaction aborted."));
  });
}
export const getSetting=key=>transaction("settings","readonly",(s,set)=>{s.get(key).onsuccess=e=>set(e.target.result?.value);});
export const setSetting=(key,value)=>transaction("settings","readwrite",s=>{s.put({key,value});});
export const entries=ownerId=>transaction("outbox","readonly",(s,set)=>{s.index("owner").getAll(ownerId).onsuccess=e=>set(e.target.result);});
export async function purgeOwner(ownerId){await transaction("outbox","readwrite",s=>{const req=s.index("owner").openCursor(ownerId);req.onsuccess=()=>{const cursor=req.result;if(cursor){cursor.delete();cursor.continue();}};});}
