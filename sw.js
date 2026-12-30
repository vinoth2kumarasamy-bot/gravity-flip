/* Keeps the whole game on the phone, so the installed game opens without internet.
   With internet it takes the newest version and refreshes the saved copy. */
const C='gravity-flip-2',FILES=['./','manifest.json','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('gravity-flip-')&&n!==C).map(n=>caches.delete(n)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.includes('/api/')||u.pathname.endsWith('/admin'))return;
  const key=/\/(index\.html)?$/.test(u.pathname)?'./':e.request;
  /* on a very slow network the saved copy opens after 4 seconds */
  const net=fetch(e.request).then(r=>{if(r.ok){const k=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(key,k)))}return r});
  const saved=()=>caches.match(key);
  e.respondWith(Promise.race([net,new Promise(ok=>setTimeout(ok,4000)).then(saved).then(r=>r||net)]).catch(()=>saved().then(r=>r||Response.error())))});
