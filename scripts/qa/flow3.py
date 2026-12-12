from flow import go
def measure(pg):
    pg.wait_for_timeout(3500)
    for label, val in [('Bust','34'),('Waist','27'),('Full hip','37'),('Height','65')]:
        pg.locator(f'label.field:has-text("{label}") input').fill(val)
    pg.click('button:has-text("Centimetres")'); pg.click('button:has-text("Inches")')
    pg.click('button:has-text("Send my measurements")'); pg.wait_for_timeout(600)
posts, errs, body = go('', '/measure/abc123abc123abc123abc123', measure)
print('MEASURE errors:', errs); [print(' ', m, u, b) for m, u, b in posts]
i=body.lower().find('thank you'); print(' ends on:', body[i:i+110].replace(chr(10),' | '))
