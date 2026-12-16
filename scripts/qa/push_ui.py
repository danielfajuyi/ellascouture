import re, json
from playwright.sync_api import sync_playwright
import qa
STUB = """
(() => {
  let perm = 'default', sub = null;
  Object.defineProperty(Notification, 'permission', { get: () => perm });
  Notification.requestPermission = async () => { perm = 'granted'; return 'granted' };
  const fake = () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/FAKE123', toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' } } }, async unsubscribe() { sub = null; return true } });
  PushManager.prototype.getSubscription = async () => sub;
  PushManager.prototype.subscribe = async (o) => { window.__appKeyLen = o.applicationServerKey.length; sub = fake(); return sub };
})()
"""
def go(push_enabled, steps):
    seen=[]
    with sync_playwright() as p:
        b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}); ctx.add_init_script("localStorage.setItem('ellas_token','x')"); ctx.add_init_script(STUB)
        h=qa.handler('client',{'posts':[],'push':push_enabled})
        def hh(route):
            r=route.request
            if r.method=='POST' and '/push/' in r.url: seen.append((r.url.split('/api')[1], json.loads(r.post_data or '{}')))
            h(route)
        ctx.route(re.compile(r'.*/api/.*'), hh)
        pg=ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:4173/dashboard/profile'); pg.wait_for_timeout(2500); out=steps(pg); b.close()
    return seen, errs, out
sw='button[role=switch][aria-label="Notifications on this device"]'
def steps(pg):
    res={'visible': pg.locator(sw).count()==1, 'off_at_start': pg.locator(sw).get_attribute('aria-checked')=='false'}
    pg.locator(sw).click(); pg.wait_for_timeout(1500)
    res['on_after_click']=pg.locator(sw).get_attribute('aria-checked')=='true'; res['test_button']=pg.locator('button:has-text("Send a test")').count()==1
    res['app_key_bytes']=pg.evaluate('window.__appKeyLen')
    pg.screenshot(path='shots/client_profile_push2.png', clip={'x':0,'y':540,'width':390,'height':220})
    pg.locator(sw).click(); pg.wait_for_timeout(1200); res['off_after_second_click']=pg.locator(sw).get_attribute('aria-checked')=='false'
    return res
seen,errs,res=go(True,steps); print('RESULT', res); print('requests:'); [print('  ',u, json.dumps(b)[:150]) for u,b in seen]; print('errors:',errs)
seen,errs,res=go(False,lambda pg: pg.locator(sw).count()); print('server push disabled -> toggle count:', res, errs)
