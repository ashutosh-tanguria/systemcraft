const scene = new URLSearchParams(location.search).get('workshop') === '1' ? import('./main.ts') : import('./voxel/main.ts')

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const showReady = () => {
    const badge = document.getElementById('sc-offline')
    if (badge && navigator.serviceWorker.controller) badge.hidden = false
  }
  void scene.then(()=>{
    navigator.serviceWorker.addEventListener('controllerchange',showReady)
    showReady()
    return navigator.serviceWorker.register('./sw.js')
  }).catch(()=>{})
}
