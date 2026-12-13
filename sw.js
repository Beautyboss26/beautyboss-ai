// Do not cache account data, billing, AI results, or any API request.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || request.mode !== 'navigate' || url.origin !== self.location.origin || (url.pathname !== '/' && url.pathname !== '/index.html')) return;
  event.respondWith(fetch(request).catch(() => new Response(
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BeautyBoss — Offline</title><body style="font-family:Arial,sans-serif;background:#fff7fb;color:#310b2d;padding:32px"><h1>You are offline</h1><p>Connect to the internet to use BeautyBoss.</p><a href="/">Try again</a></body></html>',
    {status:503, headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}}
  )));
});
