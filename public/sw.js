const files=/*BUILD*/[]
const cacheName='mg-panel-'+/*VERSION*/"dev"
const panel=new URL(self.registration.scope).pathname==='/painel/' && files.length>0
self.addEventListener('install',event=>{
  if(panel) event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(files)))
})
self.addEventListener('activate',event=>{
  if(panel) event.waitUntil((async()=>{
    for(const name of await caches.keys()) if(name.startsWith('mg-panel-') && name!==cacheName) await caches.delete(name)
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event=>{
  const request=event.request
  const url=new URL(request.url)
  if(request.method!=='GET'||url.origin!==location.origin) return
  if(panel && files.includes(url.pathname)){
    event.respondWith((async()=>{
      const cache=await caches.open(cacheName)
      const saved=await cache.match(url.pathname)
      if(request.mode!=='navigate' && saved) return saved
      try {return await fetch(request)}
      catch {return saved || Response.error()}
    })())
    return
  }
  if(request.mode==='navigate') event.respondWith(fetch(request).catch(()=>new Response(
    '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Me Gusta</title><body style="background:#111;color:white;text-align:center;padding:15vh 1rem;font-family:sans-serif"><h1>Sem conexão</h1><p>Verifique sua internet para continuar.</p><button onclick="location.reload()">Tentar novamente</button></body></html>',
    {headers:{'Content-Type':'text/html; charset=utf-8'}}
  )))
})
