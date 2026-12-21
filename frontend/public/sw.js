// Never cache invoices, credentials, API responses or authenticated pages.
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("fetch",event=>{
  const url=new URL(event.request.url);
  // Let browser-native attachment downloads bypass the service worker entirely.
  if(event.request.method!=="GET" || url.pathname.startsWith("/api/") || event.request.mode!=="navigate" || url.origin!==self.location.origin) return;
  event.respondWith(fetch(event.request).catch(()=>new Response("<!doctype html><html lang='sl'><meta charset='utf-8'><meta name='viewport' content='width=device-width'><title>Račun AI</title><body style='font:16px system-ui;padding:24px'><h1>Ni povezave</h1><p>Za varno uporabo računov je potreben internet. Ko se povezava vrne, osveži aplikacijo.</p><button onclick='location.reload()'>Poskusi znova</button></body></html>",{status:503,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}})));
});