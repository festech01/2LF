const cacheName='2lf-shell-20261207-glass-1';
const assets=['/','/portal.js','/production.js','/farm-app.js','/farm-brand.js','/pricing.js','/workbook.js','/farm-style.css','/brand.jpg','/farm.webmanifest','/farm-icon-192.png','/farm-icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(assets)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('2lf-shell-')&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const url=new URL(e.request.url);if(e.request.method!=='GET'||url.origin!==location.origin||!assets.includes(url.pathname))return;e.respondWith(fetch(e.request).catch(()=>caches.match(url.pathname)))});
