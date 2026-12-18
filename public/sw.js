// Never cache customer data or replay orders.
self.addEventListener('fetch', event => {
  if (event.request.mode !== 'navigate') return
  event.respondWith(fetch(event.request).catch(() => new Response(
    '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Me Gusta</title><body style="background:#111;color:white;text-align:center;padding:15vh 1rem;font-family:sans-serif"><h1>Sem conexão</h1><p>Verifique sua internet para continuar.</p><button onclick="location.reload()">Tentar novamente</button></body></html>',
    {headers: {'Content-Type': 'text/html; charset=utf-8'}}
  )))
})
