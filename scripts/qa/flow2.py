import json
import flow  # reuse go()
from flow import go
def repeat(pg):
    pg.click('button:has-text("Order this again")'); pg.wait_for_timeout(300)
    pg.fill('textarea','Make it in ivory'); pg.click('button:has-text("Send request")'); pg.wait_for_timeout(500)
posts, errs, body = go('client', '/dashboard/orders/o2', repeat)
print('REPEAT errors:', errs); [print(' ', m, u, b) for m, u, b in posts]
def alt(pg):
    pg.click('button:has-text("Request an alteration")'); pg.wait_for_timeout(300)
    dis = pg.locator('button:has-text("Send request")').is_disabled(); print('  alteration send disabled while empty:', dis)
    pg.fill('textarea','Take in the waist by 2cm'); print('  enabled after text:', not pg.locator('button:has-text("Send request")').is_disabled())
    pg.click('button:has-text("Send request")'); pg.wait_for_timeout(400)
posts, errs, body = go('client', '/dashboard/orders/o2', alt)
print('ALTERATION errors:', errs); [print(' ', m, u, b) for m, u, b in posts]
def mood(pg):
    pg.click('button.mood-pin >> nth=0'); pg.wait_for_timeout(300)
    print('  comment shown:', 'sweetheart cut' in pg.inner_text('body'))
    pg.fill('input.mood-in','Yes please!'); pg.click('button:has-text("Send")'); pg.wait_for_timeout(400)
posts, errs, body = go('client', '/dashboard/orders/o2', mood)
print('MOODBOARD errors:', errs); [print(' ', m, u, b) for m, u, b in posts]
def measure(pg):
    pg.wait_for_timeout(3500)
    print('  send disabled at start:', pg.locator('button:has-text("Send my measurements")').is_disabled())
    for label, val in [('Bust','34'),('Waist','27'),('Full hip','37'),('Height','65')]:
        pg.locator(f'label.field:has-text("{label}") input').fill(val)
    print('  send enabled when core filled:', not pg.locator('button:has-text("Send my measurements")').is_disabled())
    pg.click('button:has-text("Centimetres")'); pg.click('button:has-text("Inches")')
    pg.click('button:has-text("Send my measurements")'); pg.wait_for_timeout(500)
posts, errs, body = go('', '/measure/abc123abc123abc123abc123', measure)
print('MEASURE errors:', errs); [print(' ', m, u, b) for m, u, b in posts]
