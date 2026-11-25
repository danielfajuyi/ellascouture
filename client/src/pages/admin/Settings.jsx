import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import { Area, Btn, Card, Chip, Field, Loading, Msg, Page, Seg, Select, Switch, TabBar } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'
import { useConfig } from '../../context/ConfigContext'
import { useTheme } from '../../context/ThemeContext'
import { useToast } from '../../context/ToastContext'
import { api, uploadImage } from '../../lib/api'
import { MEASURE_FIELDS } from '../../lib/constants'
import { setSound, soundEnabled, chime } from '../../lib/sound'

const TABS = [['business', 'Business'], ['invoice', 'Invoices'], ['measure', 'Measurements'], ['notify', 'Reminders'], ['website', 'Website'], ['look', 'Appearance'], ['account', 'Account']]
const CATS = ['Runway', 'Bridal', 'Evening', 'Casual', 'Behind the scenes']

export default function Settings() {
  const toast = useToast(), cfg = useConfig(), { theme, setTheme } = useTheme(), { profile, refreshProfile, signOut } = useAuth()
  const [sp, setSp] = useSearchParams(), tab = TABS.some(([k]) => k === sp.get('tab')) ? sp.get('tab') : 'business'
  const [s, setS] = useState(null), [busy, setBusy] = useState(''), [err, setErr] = useState(''), [me, setMe] = useState({ full_name: profile?.full_name || '', phone: profile?.phone || '' }), [snd, setSnd] = useState(soundEnabled()), [newField, setNewField] = useState('')
  useEffect(() => { api('/admin/settings').then(setS).catch((e) => setErr(e.message)) }, [])
  const set = (sec, k, v) => setS((x) => ({ ...x, [sec]: { ...x[sec], [k]: v } }))
  const save = async (sec, msg = 'Saved') => { setBusy(sec); setErr(''); try { const r = await api(`/admin/settings/${sec}`, { method: 'PUT', body: s[sec] }); setS((x) => ({ ...x, [sec]: r })); cfg.reload?.(); toast(msg) } catch (e) { setErr(e.message) } setBusy('') }
  const up = (sec, k) => async (e) => { const f = e.target.files[0]; if (!f) return; try { set(sec, k, await uploadImage(f)) } catch (er) { setErr(er.message) } }
  if (!s) return <Page kicker="Make it yours" title="Settings">{err ? <Msg>{err}</Msg> : <Loading rows={3} h={140} />}</Page>
  const b = s.business, inv = s.invoice, ms = s.measure, nt = s.notify, site = s.site
  const SaveBtn = ({ sec }) => <Btn variant="gold" busy={busy === sec} onClick={() => save(sec)}>Save changes</Btn>
  const customFields = (ms.fields || []).filter((f) => f?.key)

  return (
    <Page kicker="Make it yours" title="Settings">
      <TabBar id="st" value={tab} onChange={(k) => setSp({ tab: k }, { replace: true })} items={TABS} />
      {err && <div style={{ marginBottom: 14 }}><Msg>{err}</Msg></div>}
      <div style={{ maxWidth: 760 }} className="vs">

        {tab === 'business' && <Card title="Business details" big action={<SaveBtn sec="business" />}><p className="mute" style={{ marginBottom: 16, fontSize: 14 }}>Shown on invoices, the website footer and the contact page.</p><div className="vs" style={{ '--g': '14px' }}>
          <Field label="Business / brand name" value={b.name} onChange={(e) => set('business', 'name', e.target.value)} />
          <Field label="Tagline" value={b.tagline} onChange={(e) => set('business', 'tagline', e.target.value)} />
          <div className="hs wrapx"><div className="av xl" style={{ borderRadius: 22 }}>{b.logo ? <img src={b.logo} alt="" style={{ objectFit: 'contain' }} /> : <Icon n="image" size={30} />}</div><div className="vs" style={{ '--g': '6px' }}><b>Brand logo</b><span className="mute" style={{ fontSize: 13 }}>PNG or WEBP with a transparent background works best.</span><label className="bt sm" style={{ width: 'fit-content' }}><Icon n="upload" />Upload logo<input hidden type="file" accept="image/*" onChange={up('business', 'logo')} /></label></div></div>
          <div className="fgrid c2"><Field label="Business phone" value={b.phone} onChange={(e) => set('business', 'phone', e.target.value)} /><Field label="WhatsApp number" value={b.whatsapp} onChange={(e) => set('business', 'whatsapp', e.target.value)} hint="Shows a WhatsApp button on the website." /></div>
          <div className="fgrid c2"><Field label="Business email" value={b.email} onChange={(e) => set('business', 'email', e.target.value)} /><Field label="Instagram handle" value={b.instagram} onChange={(e) => set('business', 'instagram', e.target.value)} /></div>
          <Area label="Studio address" value={b.address} onChange={(e) => set('business', 'address', e.target.value)} />
          <div className="fgrid c2"><Field label="Opening hours" value={b.hours} onChange={(e) => set('business', 'hours', e.target.value)} hint="e.g. Mon–Sat, 10am–6pm" /><Field label="Tax ID / CAC (optional)" value={b.tax_id} onChange={(e) => set('business', 'tax_id', e.target.value)} /></div>
        </div></Card>}

        {tab === 'invoice' && <Card title="Invoice setup" big action={<SaveBtn sec="invoice" />}><div className="vs" style={{ '--g': '14px' }}>
          <div className="fgrid c2"><Field label="Invoice prefix" maxLength={6} value={inv.prefix} onChange={(e) => set('invoice', 'prefix', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} hint={`Preview: ${inv.prefix || 'EC'}-0001`} /><Select label="Currency" value="NGN" onChange={() => {}} disabled hint="Locked after financial records exist."><option>NGN (₦) · Nigerian Naira</option></Select></div>
          <Field label="Payment terms" value={inv.terms} onChange={(e) => set('invoice', 'terms', e.target.value)} hint="e.g. Payment due within 7 days" />
          <div className="stitch" />
          <div className="card-t">Bank details on invoices</div>
          <div className="fgrid c2"><Field label="Bank name" value={inv.bank_name} onChange={(e) => set('invoice', 'bank_name', e.target.value)} /><Field label="Account number" inputMode="numeric" maxLength={10} value={inv.account_number} onChange={(e) => set('invoice', 'account_number', e.target.value.replace(/\D/g, ''))} /></div>
          <Field label="Account name" value={inv.account_name} onChange={(e) => set('invoice', 'account_name', e.target.value)} />
          <Field label="Footer note" value={inv.footer_note} onChange={(e) => set('invoice', 'footer_note', e.target.value)} />
          <p className="mute" style={{ fontSize: 13 }}>VAT is switched on in the server settings (<code>VAT_ENABLED</code>) and applies to every invoice.</p>
        </div></Card>}

        {tab === 'measure' && <><Card title="Measurement units" big action={<SaveBtn sec="measure" />}><div className="opt"><span className="ic"><Icon n="ruler" /></span><span className="sp"><b>Default unit</b><span>Customers and staff can still switch on their own screen. Values are always stored in cm, so nothing is lost.</span></span><Seg id="mu2" value={ms.unit} onChange={(v) => set('measure', 'unit', v)} items={[['in', 'Inches'], ['cm', 'cm']]} /></div></Card>
          <Card title="Measurement setup" big><p className="mute" style={{ fontSize: 14, marginBottom: 14 }}>Built-in points appear on the body map. Add your own, like “Bridal train length”.</p>
            <div className="mchips" style={{ marginBottom: 14 }}>{MEASURE_FIELDS.map((f) => <span className="mchip" key={f.key}><span>{f.label || f.key}</span></span>)}{customFields.map((f) => <span className="mchip" key={f.key} style={{ borderColor: 'var(--gold)' }}><b>{f.key}</b><button className="link" style={{ marginLeft: 6 }} onClick={() => set('measure', 'fields', customFields.filter((x) => x.key !== f.key))} aria-label="Remove"><Icon n="x" size={13} /></button></span>)}</div>
            <div className="hs" style={{ alignItems: 'flex-start' }}><div className="sp"><Field label="New measurement name" value={newField} onChange={(e) => setNewField(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && newField.trim()) { set('measure', 'fields', [...customFields, { key: newField.trim(), group: 'Custom' }]); setNewField('') } }} /></div><Btn variant="soft" style={{ height: 54 }} disabled={!newField.trim()} icon="plus" onClick={() => { set('measure', 'fields', [...customFields, { key: newField.trim(), group: 'Custom' }]); setNewField('') }}>Add</Btn></div>
            <div style={{ marginTop: 14 }}><SaveBtn sec="measure" /></div></Card></>}

        {tab === 'notify' && <Card title="Order due reminders" big action={<SaveBtn sec="notify" />}><p className="mute" style={{ fontSize: 14, marginBottom: 6 }}>Automatic messages go out through the cron job described in the README.</p>
          <div className="opt"><span className="ic"><Icon n="bell" /></span><span className="sp"><b>Order due reminders</b><span>Remind you and customers before delivery dates</span></span><Switch on={nt.due_reminders} onChange={(v) => set('notify', 'due_reminders', v)} /></div>
          <div style={{ padding: '10px 0' }}><Field label="Reminder time" type="time" value={nt.reminder_time} onChange={(e) => set('notify', 'reminder_time', e.target.value)} /></div>
          <div className="card-t" style={{ margin: '10px 0 0' }}>Channels</div>
          {[['whatsapp', 'WhatsApp', 'whatsapp', 'Needs an approved template'], ['sms', 'SMS', 'msg', 'Text messages'], ['email', 'Email', 'mail', 'Coming soon']].map(([k, l, ic, d]) => <div className="opt" key={k}><span className="ic"><Icon n={ic} /></span><span className="sp"><b>{l}</b><span>{d}</span></span><Switch on={nt[k]} onChange={(v) => set('notify', k, v)} /></div>)}
          <div className="opt"><span className="ic"><Icon n="trend" /></span><span className="sp"><b>Weekly summary</b><span>Income, outstanding and what’s due next</span></span><Switch on={nt.weekly_summary} onChange={(v) => set('notify', 'weekly_summary', v)} /></div></Card>}

        {tab === 'website' && <Card title="Website content" big action={<SaveBtn sec="site" />}><p className="mute" style={{ fontSize: 14, marginBottom: 14 }}>Fill these in and your public website updates, no code needed.</p><div className="vs" style={{ '--g': '16px' }}>
          <Field label="Announcement bar (optional)" value={site.announcement} onChange={(e) => set('site', 'announcement', e.target.value)} hint="e.g. Now booking Detty December consultations" />
          <Area label="Our story (About page)" value={site.story} onChange={(e) => set('site', 'story', e.target.value)} />
          <div className="fgrid c2">{[['hero_image', 'Home hero image'], ['about_image', 'About page image']].map(([k, l]) => <div key={k}><div className="card-t" style={{ marginBottom: 8 }}>{l}</div><label className="drop2" style={{ aspectRatio: '4/3', padding: 0, overflow: 'hidden' }}>{site[k] ? <img src={site[k]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <><Icon n="upload" /><span>Upload</span></>}<input hidden type="file" accept="image/*" onChange={up('site', k)} /></label></div>)}</div>
          <div><div className="card-t" style={{ marginBottom: 8 }}>Gallery</div><div className="mood">{site.gallery.map((g, i) => <div key={g.src + i}><img src={g.src} alt="" /><button className="bt ic sm" style={{ position: 'absolute', top: 4, right: 4, width: 26, height: 26, background: 'rgba(0,0,0,.6)', color: '#fff', border: 0 }} onClick={() => set('site', 'gallery', site.gallery.filter((_, j) => j !== i))}><Icon n="x" size={13} /></button><select value={g.cat} onChange={(e) => set('site', 'gallery', site.gallery.map((x, j) => (j === i ? { ...x, cat: e.target.value } : x)))} style={{ position: 'absolute', left: 4, right: 4, bottom: 4, background: 'rgba(0,0,0,.65)', color: '#fff', borderRadius: 8, fontSize: 11, padding: 3, width: 'auto' }}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></div>)}
            <label className="drop2" style={{ aspectRatio: '3/4', padding: 8 }}><Icon n="plus" /><span>Add</span><input hidden multiple type="file" accept="image/*" onChange={async (e) => { try { const urls = []; for (const f of e.target.files) urls.push(await uploadImage(f)); set('site', 'gallery', [...site.gallery, ...urls.map((src) => ({ src, cat: 'Runway' }))]) } catch (er) { setErr(er.message) } }} /></label></div></div>
        </div></Card>}

        {tab === 'look' && <Card title="Appearance & feedback" big><div className="opt"><span className="ic"><Icon n={theme === 'dark' ? 'moon' : 'sun'} /></span><span className="sp"><b>Theme</b><span>Dark suits the studio at night; light is crisp in daylight.</span></span><Seg id="th" value={theme} onChange={setTheme} items={[['light', 'Light', 'sun'], ['dark', 'Dark', 'moon']]} /></div>
          <div className="opt"><span className="ic"><Icon n="sparkle" /></span><span className="sp"><b>Sound feedback</b><span>A soft chime when payments and actions complete.</span></span><Switch on={snd} onChange={(v) => { setSnd(v); setSound(v); if (v) chime('win') }} /></div>
          <div className="opt"><span className="ic"><Icon n="orders" /></span><span className="sp"><b>Orders view</b><span>How the Orders page opens on this device.</span></span><Seg id="ov" value={localStorage.getItem('ellas-orders-view') || 'cards'} onChange={(v) => { localStorage.setItem('ellas-orders-view', v); toast('Saved'); setS({ ...s }) }} items={[['cards', 'Cards'], ['board', 'Board'], ['table', 'Table']]} /></div>
          <div className="opt"><span className="ic"><Icon n="search" /></span><span className="sp"><b>Quick search</b><span>Press <span className="kbd">⌘ K</span> or <span className="kbd">Ctrl K</span> anywhere to jump to a customer, order or page.</span></span></div></Card>}

        {tab === 'account' && <Card title="Your account" big action={<Btn variant="gold" busy={busy === 'me'} onClick={async () => { setBusy('me'); try { await api('/me', { method: 'PATCH', body: me }); await refreshProfile(); toast('Profile updated') } catch (e) { setErr(e.message) } setBusy('') }}>Save</Btn>}><div className="vs" style={{ '--g': '14px' }}><Field label="Full name" value={me.full_name} onChange={(e) => setMe({ ...me, full_name: e.target.value })} /><Field label="Phone" value={me.phone} onChange={(e) => setMe({ ...me, phone: e.target.value })} /><div className="stitch" /><Btn variant="dng" icon="logout" onClick={signOut} style={{ width: 'fit-content' }}>Sign out</Btn></div></Card>}
      </div>
    </Page>
  )
}
