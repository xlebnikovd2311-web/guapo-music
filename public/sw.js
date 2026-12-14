const id='guapo-shell-v20',files=['./','./index.html','./manifest.webmanifest','./icon.svg']
self.addEventListener('install',e=>e.waitUntil(caches.open(id).then(c=>c.addAll(files))))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('guapo-shell-')&&k!==id).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{
 let u=new URL(e.request.url)
 if(u.origin!==location.origin||e.request.method!=='GET'||!files.some(f=>new URL(f,self.registration.scope).href===u.href))return
 e.respondWith(fetch(e.request).then(r=>{if(r.ok){let copy=r.clone();caches.open(id).then(c=>c.put(e.request,copy))}return r}).catch(()=>caches.match(e.request)))
})
