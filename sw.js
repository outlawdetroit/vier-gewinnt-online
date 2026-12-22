// Version bei jeder Änderung hochzählen -> alte Caches werden gelöscht
const CACHE="vier-gewinnt-v10";
const FILES=["./","./index.html","./engine.js","./account-config.js","./account.js","./game.js","./online.js","./style.css","./manifest.webmanifest","./icon.svg","./icon-180.png"];

self.addEventListener("install",e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener("activate",e=>{
  e.waitUntil(
    caches.keys()
      .then(keys=>Promise.all(keys.filter(k=>/^vier-gewinnt-v\d+$/.test(k)&&k!==CACHE).map(k=>caches.delete(k))))
      .then(()=>self.clients.claim())
  );
});

// Network-first: immer die neueste Version laden, Cache nur als Offline-Fallback
self.addEventListener("fetch",e=>{
  const req=e.request;
  if(req.method!=="GET") return;
  const url=new URL(req.url);
  if(!url.href.startsWith(self.registration.scope)) return; // PeerJS (unpkg) etc. nicht anfassen
  e.respondWith(
    fetch(req).then(res=>{
      if(!res.ok||url.searchParams.has("code")||url.searchParams.has("error")) return res;
      const copy=res.clone();
      caches.open(CACHE).then(c=>c.put(req,copy)).catch(()=>{});
      return res;
    }).catch(()=>caches.open(CACHE).then(async cache=>{
      const hit=await cache.match(req);
      if(hit) return hit;
      if(req.mode==="navigate") return (await cache.match("./index.html"))||Response.error();
      return Response.error();
    }))
  );
});
