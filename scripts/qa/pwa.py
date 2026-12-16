import json, re
from playwright.sync_api import sync_playwright
BASE='http://127.0.0.1:4173'
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}); errs=[]
    ctx.route(re.compile(r'.*/api/.*'), lambda r: r.fulfill(status=200, content_type='application/json', body='{}'))
    pg=ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE+'/'); pg.wait_for_timeout(2500)
    print('manifest link:', pg.eval_on_selector('link[rel=manifest]','e=>e.getAttribute("href")'))
    for u in ['/manifest.webmanifest','/sw.js','/offline.html','/icons/icon-192.png','/icons/icon-512.png','/icons/icon-maskable-512.png','/icons/apple-touch-icon.png']:
        r=pg.request.get(BASE+u); print(f'  {u}: {r.status} {r.headers.get("content-type","")[:28]}')
    m=json.loads(pg.request.get(BASE+'/manifest.webmanifest').text()); print('manifest ok:', m['display'], m['start_url'], len(m['icons']),'icons')
    pg.evaluate("navigator.serviceWorker.ready.then(()=>1)"); pg.wait_for_timeout(500)
    st=pg.evaluate("navigator.serviceWorker.getRegistration().then(r=>r?{scope:r.scope,active:!!r.active}:null)"); print('service worker:', st)
    pg.reload(); pg.wait_for_timeout(1500)
    print('page controlled by SW after reload:', pg.evaluate("!!navigator.serviceWorker.controller"))
    ctx.set_offline(True)
    pg.goto(BASE+'/shop', wait_until='domcontentloaded'); pg.wait_for_timeout(800)
    txt=pg.inner_text('body'); print('OFFLINE page shows:', repr(txt[:60]))
    pg.screenshot(path='shots/pwa_offline.png')
    ctx.set_offline(False)
    # the service worker must never answer /api requests
    hit=pg.evaluate("""fetch('/api/anything').then(r=>r.status).catch(e=>'network-error')"""); print('/api passes through (not cached):', hit)
    cached=pg.evaluate("caches.keys().then(async ks=>{const out={};for(const k of ks){const c=await caches.open(k);out[k]=(await c.keys()).map(r=>new URL(r.url).pathname)}return out})")
    print('cache contents:', json.dumps(cached)[:300]); print('any /api in cache:', any('/api' in u for v in cached.values() for u in v))
    print('page errors:', errs); b.close()
