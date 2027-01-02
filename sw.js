const C="money-tracker-v4",A=["./","index.html","manifest.webmanifest","icon-192.png","icon-512.png"],DB="money-tracker-share",STORE="backups";
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(A)));self.skipWaiting()});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener("fetch",e=>{
  const u=new URL(e.request.url);
  if(e.request.method==="POST"&&e.request.mode==="navigate"&&u.searchParams.has("share-target")){
    e.respondWith(receiveShare(e.request));return
  }
  if(e.request.method!=="GET")return;
  e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request).then(m=>m||caches.match("index.html"))))
});
function openShareDb(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function receiveShare(request){
  try{
    const form=await request.formData(),file=form.get("file");
    if(!(file instanceof Blob)||!file.size)throw new Error("Missing shared backup");
    const db=await openShareDb(),tx=db.transaction(STORE,"readwrite");
    tx.objectStore(STORE).put({name:file.name||"backup.json",blob:file},"pending");
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)});
    db.close();
    return Response.redirect(new URL("./?share-target=1",request.url),303)
  }catch(error){return Response.redirect(new URL("./?share-error=1",request.url),303)}
}
async function readSharedBackup(){
  const db=await openShareDb(),tx=db.transaction(STORE,"readonly"),r=tx.objectStore(STORE).get("pending");
  const value=await new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
  db.close();return value
}
async function clearSharedBackup(){
  const db=await openShareDb(),tx=db.transaction(STORE,"readwrite");
  tx.objectStore(STORE).delete("pending");
  await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)});
  db.close()
}
self.addEventListener("message",e=>{
  if(e.data&&e.data.type==="GET_SHARED_BACKUP"){
    const port=e.ports[0];
    e.waitUntil(readSharedBackup().then(async backup=>port.postMessage(backup?{found:true,name:backup.name,text:await backup.blob.text()}:{found:false})).catch(()=>port.postMessage({error:true})))
  }else if(e.data&&e.data.type==="ACK_SHARED_BACKUP"){
    e.waitUntil(clearSharedBackup())
  }
});
