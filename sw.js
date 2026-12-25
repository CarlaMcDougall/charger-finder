// Keeps the app opening with no signal: newest copy first, saved copy as backup.
const C='chargers-23';
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(['./','chargers.json','manifest.json','charger-192.png'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.method!='GET'||e.request.url.includes('tile.openstreetmap'))return;
e.respondWith(fetch(e.request).then(r=>{const k=r.clone();caches.open(C).then(c=>c.put(e.request,k)).catch(()=>{});return r}).catch(()=>caches.match(e.request)))});
