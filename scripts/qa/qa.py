import json, re, sys, subprocess, time, os
from playwright.sync_api import sync_playwright

TODAY = '2026-12-11'
def addd(n): 
    import datetime; return (datetime.date(2026,12,11)+datetime.timedelta(days=n)).isoformat()
ORDER = {'id':'o1','order_no':3,'status':'quoted','stage':'Consultation','type':'custom','total_ngn':600000,'paid_ngn':0,'due_date':None,'created_at':'2026-12-01T10:00:00Z','items':[{'name':'Mermaid bridal gown','qty':1,'price':600000,'fabric':'Lace'}],'details':{'occasion':'Bridal','silhouette':'Mermaid','fabric':'Lace'},'event_date':'2027-03-20','event_name':'My wedding','share_token':'tok','products':None,'priority':'normal'}
TL = {'milestones':[
 {'key':'measurements_by','label':'Measurements in','note':'Your measurements are needed so the pattern can be drafted','date':'2027-01-15','daysLeft':35,'state':'upcoming'},
 {'key':'start_by','label':'Book and pay your deposit','note':'Production starts once your deposit is paid','date':'2027-01-18','daysLeft':38,'state':'upcoming'},
 {'key':'first_fitting','label':'First fitting','note':'We check fit and shape on you','date':'2027-02-24','daysLeft':75,'state':'upcoming'},
 {'key':'final_fitting','label':'Final fitting','note':'Last adjustments before finishing','date':'2027-03-07','daysLeft':86,'state':'upcoming'},
 {'key':'ready','label':'Ready for collection','note':'Finished, pressed and waiting for you','date':'2027-03-11','daysLeft':90,'state':'upcoming'},
 {'key':'event','label':'Your event','note':'','date':'2027-03-20','daysLeft':99,'state':'upcoming'}],
 'status':'on_track','headline':'99 days to go. Book by 18 Jan to stay comfortably on schedule.','action':'book','daysToEvent':99}
ORDER['timeline']=TL
QUOTE = {'id':'a1','kind':'quote','order_id':'o1','order_code':'ORD-0003','status':'pending','version':1,'title':'Quote ORD-0003','sent_at':'2026-12-10T10:00:00Z','expires_at':'2026-12-24T10:00:00Z','snapshot':{'kind':'quote','items':[{'name':'Mermaid bridal gown','qty':1,'price':600000,'fabric':'Lace'}],'total_ngn':600000,'deposit_pct':50,'deposit_ngn':300000,'event_date':'2027-03-20','valid_until':'2026-12-24'},'verified':True,'fingerprint':'9f2c1ab07d3e','order':{'id':'o1','total_ngn':600000,'paid_ngn':0,'status':'quoted'},'consent_prompt':'I accept this quote and the price shown, and I understand that production starts once my deposit is paid.','needs_name':True,'name_on_account':'Amaka Okonkwo','summary':{'total_ngn':600000,'deposit_ngn':300000}}
CONTRACT = {**QUOTE,'id':'a2','kind':'contract','title':'Contract','snapshot':{'kind':'contract','title':'Bridal & couture agreement','text':'COUTURE AGREEMENT\n\nBetween Ella’s Couture ("the Studio") and Amaka Okonkwo ("the Client"), for order ORD-0003.\n\n1. THE PIECE\nThe Studio will design and make the following for the Client: Mermaid bridal gown (Lace).\n\n2. PRICE AND PAYMENT\nThe agreed price is ₦600,000. A deposit of ₦300,000 (50%) is due on signing.\n\n4. DEPOSIT AND CANCELLATION\nA deposit of 50% of the agreed price is due to secure your booking. The deposit is non-refundable once the cooling-off period has ended.','total_ngn':600000},'consent_prompt':'I have read this agreement and I agree to it. I understand that typing my name below is my electronic signature.'}
ESTIMATE = {'ok':True,'low':495000,'high':620000,'rush':False,'tooSoon':False,'startBy':'2027-01-18','depositPct':50,'validDays':14}
QR = [
 {'id':'q1','name':'Ngozi Eze','phone':'08031112222','email':None,'status':'submitted','inputs':{'occasion':'Bridal','silhouette':'Mermaid','fabric':'Lace','pieces':1,'event_name':'My wedding','notes':'Fitted at the hips, flared at the knee'},'inspiration_urls':[],'estimate_low':495000,'estimate_high':620000,'event_date':'2027-03-20','source':'instagram.com','submitted_at':'2026-12-10T08:00:00Z','created_at':'2026-12-10T07:00:00Z','updated_at':'2026-12-10T08:00:00Z','order':None},
 {'id':'q2','name':'Chioma Obi','phone':'08055550000','email':'c@x.com','status':'draft','inputs':{'occasion':'Wedding guest','silhouette':'A-line'},'inspiration_urls':[],'estimate_low':None,'event_date':None,'source':'direct','updated_at':'2026-12-09T12:00:00Z','created_at':'2026-12-09T11:00:00Z','order':None}]
AG = [{'id':'a1','kind':'quote','order_code':'ORD-0003','client_name':'Amaka Okonkwo','status':'pending','sent_at':'2026-12-10T10:00:00Z'},{'id':'a2','kind':'contract','order_code':'ORD-0001','client_name':'Ada Eze','status':'agreed','sent_at':'2026-12-02T10:00:00Z','responded_at':'2026-12-03T10:00:00Z','signer_name':'Ada Eze'}]
PROFILE = {'id':'u1','full_name':'Amaka Okonkwo','email':'a@x.com','phone':'0805','role':'client','perms':[]}
ADMIN = {'id':'s1','full_name':'Ella','email':'e@x.com','role':'admin','staff_role':'owner','perms':['dashboard','orders','customers','quotes','agreements','contracts.manage','settings','followups','inbox','reviews','invoices','finance','inventory.view','products.view','purchasing','team.manage','audit','library.view','library.edit','backup','analytics','tasks.view','schedule','measurements']}
OPTS = {'enabled':True,'available':True,'silhouettes':['A-line','Mermaid','Ball gown','Sheath','Not sure yet'],'fabrics':['Lace','Satin','Silk','Crepe','Tulle','Not sure yet'],'occasions':['Bridal','Traditional / engagement','Wedding guest','Corporate','Prom','Other'],'sleeves':['Long','Three-quarter','Short','Sleeveless','Not sure yet'],'addons':[{'key':'train','label':'Train'},{'key':'beading','label':'Hand beading'},{'key':'lining','label':'Premium lining'}],'deposit_pct':50}
SETTINGS = {'estimator':{'enabled':True,'reviewed':False,'silhouettes':{'A-line':180000,'Mermaid':220000},'fabrics':{'Lace':1.25,'Satin':1},'occasions':{'Bridal':1.5,'Other':1},'sleeves':{'Long':15000,'Sleeveless':0},'addons':[{'key':'train','label':'Train','price':40000}],'spread_pct':12,'rush_pct':25,'extra_piece_pct':80,'round_to':5000,'valid_days':14},'policy':{'deposit_pct':50,'deposit_refundable':False,'cooling_off_hours':48,'balance_due_days_before_event':7,'by_stage':{'Consultation':90,'Fabric sourcing':50,'Pattern drafting':25,'Sewing':0,'Fitting phase':0,'Finishing':0,'Ready':0}},'timeline':{'lead_days':{'standard':28,'Bridal':56},'buffer_days':{'standard':3,'Bridal':7},'alteration_days':4,'fitting_gap_days':14,'measure_days_before_start':3,'rush_min_days':14},'business':{'name':'Ella’s Couture'},'invoice':{},'measure':{},'followups':{'types':{}},'messages':{},'tax':{},'site':{'gallery':[]}}
TPLS = [{'id':'t1','name':'Bridal & couture agreement','body':'COUTURE AGREEMENT','version':1,'active':True,'is_default':True}]


SVG = "data:image/svg+xml;utf8," + "<svg xmlns='http://www.w3.org/2000/svg' width='300' height='400'><rect width='300' height='400' fill='%23e7d9c3'/><path d='M150 60 L210 380 L90 380Z' fill='%23b8924a' opacity='.7'/></svg>"
DONE = {**ORDER,'id':'o2','status':'completed','stage':'Ready','paid_ngn':600000,'event_date':None,'timeline':None,'agreements':[],'events':[],'media':[],'payments':[]}
FIELDS = [{'key':k,'label':l,'group':g,'guide':t} for k,l,g,t in [('Bust','Bust','Upper body','Around the fullest part of your chest, tape level across your back. Snug, not tight.'),('Waist','Waist','Torso','Around your natural waist, the narrowest part of your middle.'),('Hips','Full hip','Torso','Around the fullest part of your hips and seat, feet together.'),('Height','Height','Lengths','Standing against a wall without shoes, from the floor to the top of your head.')]]
LIB = {'items':[{'id':'l1','title':'Mermaid bridal bodice','kind':'pattern','tags':['mermaid','lace','bridal'],'fabric':'Lace','notes':'Boning at side seams','images':[SVG],'created_by_name':'Ella'},{'id':'l2','title':'Ivory silk swatch','kind':'swatch','tags':['silk','ivory'],'fabric':'Silk','notes':'Supplier: Lagos Island','images':[]},{'id':'l3','title':'A-line skirt block','kind':'pattern','tags':['a-line'],'fabric':'Satin','notes':'','images':[SVG]}],'allTags':['a-line','bridal','ivory','lace','mermaid','silk']}
CLIENT = {'id':'c1','full_name':'Amaka Okonkwo','phone':'0805','email':'a@x.com','tags':[],'orders':[],'measurements':[{'id':'m2','name':'Self','values':{'Bust':86.4,'Waist':68.6,'Hips':94,'Height':165.1},'created_at':'2026-12-10T10:00:00Z','source':'client','verified':False,'taken_by':'Amaka Okonkwo (self)','note':'Check at fitting: Waist is close to hips'},{'id':'m1','name':'Fit','values':{'Bust':85,'Waist':66,'Hips':93,'Height':165},'created_at':'2026-06-10T10:00:00Z','source':'studio','verified':True,'taken_by':'Ella'}],'fittings':[],'media':[],'notes':[]}


ANALYTICS = {'range':{'days':90},'enquiries':23,'quotes':14,'bookings':6,'messages':3,'orders':11,'booked':7,'revenue':2450000,'aov':410000,'conversion':35.7,'funnel':{'started':20,'submitted':14,'quoted':9,'booked':5},
 'change':{'enquiries':27.8,'orders':-8.3,'revenue':41.2},'ready':{'sources':True,'quotes':True,'repeat':True},
 'sources':[{'source':'instagram','label':'Instagram','quotes':8,'bookings':2,'messages':1,'enquiries':11,'booked':4,'orders':5,'revenue':1500000,'conversion':50},{'source':'search','label':'Search engines','quotes':3,'bookings':2,'messages':1,'enquiries':6,'booked':1,'orders':2,'revenue':400000,'conversion':33.3},{'source':'whatsapp','label':'WhatsApp','quotes':2,'bookings':1,'messages':0,'enquiries':3,'booked':0,'orders':1,'revenue':0,'conversion':0},{'source':'unknown','label':'Not recorded','quotes':1,'bookings':1,'messages':1,'enquiries':3,'booked':0,'orders':3,'revenue':550000,'conversion':0}],
 'products':[{'name':'Custom orders','orders':8,'revenue':2100000,'booked':5,'share':85.7,'conversion':62.5},{'name':'Ankara Shirt','orders':3,'revenue':350000,'booked':2,'share':14.3,'conversion':66.7}],
 'demand':{'silhouette':[{'name':'Mermaid','count':6},{'name':'A-line','count':4}],'fabric':[{'name':'Lace','count':7}],'occasion':[{'name':'Bridal','count':8},{'name':'Wedding guest','count':3}]},
 'sold':{'silhouette':[{'name':'Mermaid','count':4}],'fabric':[{'name':'Lace','count':3}],'occasion':[{'name':'Bridal','count':5}]},
 'trend':[{'month':'2026-07','enquiries':3,'booked':1,'revenue':1},{'month':'2026-08','enquiries':5,'booked':2,'revenue':1},{'month':'2026-09','enquiries':8,'booked':3,'revenue':1},{'month':'2026-10','enquiries':6,'booked':2,'revenue':1},{'month':'2026-11','enquiries':12,'booked':4,'revenue':1},{'month':'2026-12','enquiries':23,'booked':7,'revenue':1}]}
BACKUPS = {'status':{'state':'ok','days':3},'runs':[{'id':'b1','kind':'scheduled','status':'ok','bytes':482113,'rows':3480,'tables':33,'created_at':'2026-12-12T02:00:00Z','created_by_name':'Scheduled backup'},{'id':'b2','kind':'manual','status':'ok','bytes':470000,'rows':3410,'tables':33,'created_at':'2026-12-05T10:00:00Z','created_by_name':'Ella'},{'id':'b3','kind':'manual','status':'failed','error':'Could not save the file: bucket not found','created_at':'2026-12-04T10:00:00Z','created_by_name':'Ella'}]}

def handler(role, state):
    def h(route):
        req = route.request; url = req.url; path = re.sub(r'^https?://[^/]+/api','',url).split('?')[0]; m = req.method
        def ok(j, s=200): route.fulfill(status=s, content_type='application/json', body=json.dumps(j))
        if path=='/me': return ok(ADMIN if role=='admin' else PROFILE)
        if path=='/quote/options': return ok(OPTS)
        if path=='/quote/estimate': return ok(ESTIMATE)
        if path=='/quote-requests' and m=='POST': state['posts'].append(json.loads(req.post_data or '{}')); return ok({'token':'a'*32,'status':'submitted' if (json.loads(req.post_data or '{}').get('submit')) else 'draft','estimate':ESTIMATE},201)
        if path=='/me/dashboard': return ok({'orders':[ORDER],'appointments':[],'media':[],'waiting':[{'id':'a1','kind':'quote','order_id':'o1','order_code':'ORD-0003'}],'notifications':[],'gift_cards':[]})
        if path=='/orders/o1': return ok({**ORDER,'events':[],'media':[],'payments':[],'agreements':[{'id':'a1','kind':'quote','status':'pending','title':'Quote ORD-0003','summary':{'total_ngn':600000,'deposit_ngn':300000}}]})
        if path=='/agreements/a1': return ok(QUOTE)
        if path=='/agreements/a2': return ok(CONTRACT)
        if path=='/admin/quote-requests': return ok(QR)
        if path=='/admin/agreements': return ok(AG)
        if path=='/admin/settings': return ok(SETTINGS)
        if path=='/admin/contract-templates': return ok(TPLS)
        if path.startswith('/admin/alerts') or path=='/admin/setup-check': return ok([] if 'alerts' in path else {'ok':True})
        if path=='/admin/security/status': return ok({'required':False,'enabled':True})
        if path=='/admin/clients': return ok([{'id':'c1','full_name':'Amaka Okonkwo','phone':'0805','role':'client'}])
        if path=='/admin/analytics': return ok(ANALYTICS)
        if path=='/admin/backups': return ok(BACKUPS)
        if path=='/admin/backups/b1/verify': return ok({'ok':True,'fileMatches':True,'problems':[],'summary':{'rows':3480,'tables':33}})
        if path=='/push/key': return ok({'enabled':state.get('push',True),'key':'BHdDfNv-6rHE1O8SdzQGuV8Nwx_ezWtp5d3ZcggU9rdXsSqZc45H1Ql_5Z0g1mD6w3c2xZ2yQ0kqkYkq0y0Y0y0'})
        if path.startswith('/measure/'): return ok({'name':'Amaka','status':'pending','unit':'in','note':'Please wear light clothing and ask a friend to help.','expires_at':'2027-01-10T00:00:00Z','studio':'Ella’s Couture','core':['Bust','Waist','Hips','Height'],'fields':FIELDS})
        if path=='/orders/o2': return ok(DONE)
        if path.endswith('/moodboard'): return ok([{'id':'p1','image_url':SVG,'note':'Love this neckline','author_name':'Amaka Okonkwo','author_role':'client','author_id':'u1','created_at':'2026-12-09T10:00:00Z','comments':[{'id':'c1','author_name':'Ella','author_role':'staff','body':'We can do this with a sweetheart cut.','created_at':'2026-12-10T10:00:00Z'}]},{'id':'p2','image_url':SVG,'note':None,'author_name':'Ella','author_role':'staff','author_id':'s1','created_at':'2026-12-10T10:00:00Z','comments':[]}])
        if path=='/admin/library': return ok(LIB)
        if path=='/admin/followups/history': return ok([])
        if path=='/admin/clients/c1': return ok(CLIENT)
        if path=='/admin/measurement-requests': return ok([{'id':'r1','token':'a'*24,'state':'pending','status':'pending','created_at':'2026-12-09T10:00:00Z','requested_by_name':'Ella'}])
        if path=='/config' or path.startswith('/site'): return ok({})
        if path.startswith('/admin/') and m=='GET': return ok([])
        return ok({})
    return h

def run(name, role, url, vw, actions=None, full=True):
    state={'posts':[]}
    with sync_playwright() as p:
        b=p.chromium.launch(); ctx=b.new_context(viewport=vw, device_scale_factor=1)
        if role: ctx.add_init_script("localStorage.setItem('ellas_token','x')")
        ctx.route(re.compile(r'.*/api/.*'), handler(role, state))
        pg=ctx.new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type=='error' and 'api' not in m.text.lower() and 'Failed to load resource' not in m.text else None)
        pg.goto(f'http://127.0.0.1:4173{url}'); pg.wait_for_timeout(1200)
        if actions: actions(pg)
        pg.wait_for_timeout(500); pg.screenshot(path=f'shots/{name}.png', full_page=full)
        txt = pg.inner_text('body')[:200].replace('\n',' | ')
        b.close()
    print(f'{name}: errors={errs[:3]} posts={len(state["posts"])} text="{txt[:110]}"')
    return state

if __name__=='__main__':
    M={'width':390,'height':844}; D={'width':1280,'height':900}
    def quote_fill(pg):
        pg.click('text=Occasion >> xpath=../..//button[text()="Bridal"]'); pg.click('button:text-is("Mermaid")'); pg.click('button:text-is("Lace")'); pg.click('button:text-is("Long")'); pg.wait_for_timeout(700)
    run('quote_mobile', None, '/quote', M, quote_fill)
    run('quote_desktop', None, '/quote', D, quote_fill)
    run('agreement_quote_mobile', 'client', '/dashboard/agreements/a1', M)
    run('agreement_contract_desktop', 'client', '/dashboard/agreements/a2', D)
    run('order_event_mobile', 'client', '/dashboard/orders/o1', M)
    run('measure_mobile', None, '/measure/abc123abc123abc123abc123', M)
    run('order_done_mobile', 'client', '/dashboard/orders/o2', M)
    run('admin_library_desktop', 'admin', '/admin/library', D)
    run('admin_customer_measure', 'admin', '/admin/customers/c1', D, lambda pg: pg.click('button:has-text("Measurements")'))
    run('admin_quotes_desktop', 'admin', '/admin/quotes', D)
    run('admin_settings_quotes', 'admin', '/admin/settings?tab=quotes', D)
