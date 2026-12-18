(() => {
  const url = new URL(location.href)
  const params = url.searchParams
  const path = url.pathname.toLowerCase().replace(/\/+$/, '')
  const staff = path === '/painel' || (path !== '/cardapio' &&
    !params.has('table') && !params.has('track') && (
      ['/admin', '/login', '/gestao'].includes(path) ||
      ['painel', 'admin', 'login'].some(key => params.has(key)) ||
      /^#\/(painel|admin|login)/i.test(url.hash)
    ))
  const area = staff ? 'painel' : 'cardapio'
  url.pathname = '/' + area + '/'
  if (location.pathname !== url.pathname) {
    location.replace(url)
    return
  }
  document.title = staff ? 'Me Gusta • Painel' : 'Me Gusta • Cardápio'
  const manifest = document.createElement('link')
  manifest.rel = 'manifest'
  manifest.href = '/' + area + '.webmanifest'
  document.head.appendChild(manifest)

  const button = document.getElementById('install')
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  if (ios && !navigator.standalone && !matchMedia("(display-mode: standalone)").matches) {
    button.hidden = false
    button.onclick = () => alert("No Safari, toque em Compartilhar, depois em Adicionar à Tela de Início e confirme em Adicionar.")
  }
  button.textContent = staff ? 'Instalar painel' : 'Instalar cardápio'
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    button.hidden = false
    button.onclick = () => {
      button.hidden = true
      event.prompt()
    }
  })
  window.addEventListener('appinstalled', () => { button.hidden = true })
  if (location.hostname !== 'appassets.androidplatform.net' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js', {scope: url.pathname}).catch(console.warn)
  }
})()
