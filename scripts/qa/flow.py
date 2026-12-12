import json, re
from playwright.sync_api import sync_playwright
import qa

def go(role, url, steps, vw={'width': 390, 'height': 844}):
    state = {'posts': [], 'seen': []}
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = b.new_context(viewport=vw)
        if role: ctx.add_init_script("localStorage.setItem('ellas_token','x')")
        base = qa.handler(role, state)
        def h(route):
            r = route.request
            if r.method in ('POST', 'PATCH') and '/quote/estimate' not in r.url:
                state['seen'].append((r.method, re.sub(r'^https?://[^/]+/api', '', r.url), json.loads(r.post_data or '{}')))
            base(route)
        ctx.route(re.compile(r'.*/api/.*'), h)
        pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.set_default_timeout(5000)
        pg.goto('http://127.0.0.1:4173' + url); pg.wait_for_timeout(1000)
        try: steps(pg)
        except Exception as e: errs.append('STEP FAILED: ' + str(e)[:200])
        pg.wait_for_timeout(600)
        body = pg.inner_text('body')
        b.close()
    return [x for x in state['seen'] if not (x[1] == '/me' or x[1].startswith('/me/'))], errs, body

def wizard(pg):
    pg.click('button:text-is("Bridal")'); pg.click('button:text-is("Mermaid")'); pg.click('button:text-is("Lace")')
    pg.click('button:text-is("Long")'); pg.click('button:text-is("Train")')
    pg.click('button:text-is("Continue")'); pg.wait_for_timeout(300)
    pg.fill('input[type=date]', '2027-03-20'); pg.click('button:text-is("Continue")'); pg.wait_for_timeout(300)
    pg.locator('label:has-text("Your name") input').fill('Ngozi Eze')
    pg.locator('label:has-text("Phone") input').fill('08031112222')
    pg.click('button:text-is("Continue")'); pg.wait_for_timeout(500)
    pg.fill('textarea', 'Fitted at the hips'); pg.click('button:text-is("Continue")'); pg.wait_for_timeout(300)
    pg.click('button:text-is("Send my request")'); pg.wait_for_timeout(600)

if __name__=='__main__':
    posts, errs, body = go(None, '/quote', wizard)
    print('WIZARD errors:', errs)
    for m, u, b in posts:
        print(' ', m, u, {k: b[k] for k in b if k in ('step', 'name', 'phone', 'submit', 'token')}, 'addons=', b.get('inputs', {}).get('addons'), 'event=', b.get('inputs', {}).get('event_date'))
    i = body.find('Request sent'); print('  ends on:', body[i:i + 150].replace('\n', ' | ') if i >= 0 else body[:150].replace('\n', ' | '))
    
    def sign(pg):
        pg.click('input[type=checkbox]')
        pg.locator('input').nth(1).fill('amaka okonkwo') if pg.locator('input').count() > 1 else None
        pg.click('button:has-text("Accept this quote")'); pg.wait_for_timeout(600)
    
    posts, errs, body = go('client', '/dashboard/agreements/a1', sign)
    print('SIGN errors:', errs)
    for m, u, b in posts: print(' ', m, u, {k: (v if k != 'signature_image' else '…') for k, v in b.items()})
    