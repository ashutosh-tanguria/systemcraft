const cacheName = `systemcraft-${buildId}`
const scope = self.registration.scope
const shell = new URL('index.html',scope).href
const urls = buildFiles.map(file => new URL(file,scope).href)
const assets = new Set(urls)

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})))))
})
self.addEventListener('activate', event => {
  event.waitUntil((async()=>{
    const keys = await caches.keys()
    await Promise.all(keys.filter(key=>key.startsWith('systemcraft-')&&key!==cacheName).map(key=>caches.delete(key)))
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method!=='GET'||!request.url.startsWith(scope)) return
  const path = new URL(request.url).pathname
  const isShell = request.mode==='navigate'&&(path===new URL(scope).pathname||path===new URL(shell).pathname)
  if (!isShell&&!assets.has(request.url)) return
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(isShell?shell:request,{ignoreVary:true})) ?? fetch(request)))
})
