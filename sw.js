// Newest copy first. If the signal is weak (over 3 seconds) or missing, the saved copy is used.
const C='chargers-33';
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(['./','chargers.json','manifest.json','nz3-192.png']).then(()=>c.addAll(['https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css', 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js']).catch(()=>{}))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!=C).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!='GET'||e.request.url.includes('tile.openstreetmap'))return;
const saved=()=>caches.open(C).then(c=>c.match(e.request,{ignoreSearch:e.request.url.startsWith(self.location.origin)}));
const net=fetch(e.request).then(r=>{if(r.ok||r.type=='opaque'){const k=r.clone();caches.open(C).then(c=>c.put(e.request,k)).catch(()=>{})}return r});
const slow=new Promise(r=>setTimeout(r,3000)).then(saved).then(m=>m||net);
e.respondWith(Promise.race([net,slow]).catch(()=>saved().then(m=>m||Response.error())))});
