/* Offline cache only for same-origin static GitHub Pages assets; never user data or external APIs. */
const ROOT="/Make-Tour-Plan/",NAME="make-tour-plan-shell-v2",SHELL=ROOT+"index.html";
const ASSET=/\.(?:js|css|svg|png|jpe?g|webp|woff2?|ttf|webmanifest)$/i;
const BASIC=["manifest.webmanifest","app-icon.svg","favicon.svg","cloud-sync.js","cloud-sync.css","register-sw.js"].map(p=>ROOT+p);
self.addEventListener("install",e=>e.waitUntil((async()=>{
 const cache=await caches.open(NAME),html=await fetch(SHELL,{cache:"reload"});
 if(!html.ok)throw Error("App entry unavailable");
 await cache.put(SHELL,html.clone());
 const content=await html.text(),files=new Set(BASIC);
 for(const m of content.matchAll(/(?:src|href)=["'](\/Make-Tour-Plan\/[^"']+)["']/g))
  if(ASSET.test(new URL(m[1],self.location.origin).pathname))files.add(m[1]);
 const keep=async path=>{try{const r=await fetch(path,{cache:"reload"});if(!r.ok||r.type==="opaque")return;await cache.put(path,r.clone());
  // Fonts are only named inside the stylesheet, so an offline first visit needs them listed too.
  if(/\.css$/i.test(path))await Promise.all([...(await r.text()).matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)].map(m=>keep(new URL(m[1],new URL(path,self.location.origin)).pathname)))}catch{}};
 await Promise.all([...files].map(keep));
 await self.skipWaiting();
})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith("make-tour-plan-shell-")&&k!==NAME)await caches.delete(k);
 await self.clients.claim();
})()));
self.addEventListener("fetch",e=>{
 const req=e.request,u=new URL(req.url);
 if(req.method!=="GET"||u.origin!==self.location.origin||!u.pathname.startsWith(ROOT)||u.pathname.includes("/api/"))return;
 if(req.mode==="navigate"){
  e.respondWith((async()=>{try{const r=await fetch(req);if(r.ok)await(await caches.open(NAME)).put(SHELL,r.clone());return r}catch{return(await caches.match(SHELL,{ignoreVary:true}))||Response.error()}})());
 }else if(ASSET.test(u.pathname)){
  e.respondWith((async()=>{
   const c=await caches.open(NAME);
   if(u.pathname.includes("/assets/")){const hit=await c.match(req,{ignoreVary:true});if(hit)return hit}
   try{const r=await fetch(req);if(r.ok&&r.type!=="opaque")await c.put(req,r.clone());return r}
   catch{return(await c.match(req,{ignoreVary:true}))||Response.error()}
  })());
 }
});
