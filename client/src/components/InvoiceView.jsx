import { useEffect, useState } from 'react'
import InvoicePaper from './InvoicePaper'
import Icon from './ui/Icon'
import { Modal } from './ui/Sheet'
import { Btn, Field, Msg, Select } from './ui/kit'
import { useToast } from '../context/ToastContext'
import { api } from '../lib/api'
import { waLink } from '../lib/format'
import { CURRENCIES, LANGS } from '../lib/invoiceI18n'

// Staff view of an invoice: preview, choose its language and a second currency, then share it.
export default function InvoiceView({ orderId, phone, name, onClose, onChanged }) {
  const toast = useToast()
  const [inv, setInv] = useState(null), [lang, setLang] = useState('en'), [code, setCode] = useState('NGN'), [rate, setRate] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const load = () => api(`/admin/invoice/${orderId}`).then((d) => { setInv(d); setLang(d.lang || 'en'); setCode(d.currency?.code || 'NGN'); setRate(d.currency?.rate ? String(d.currency.rate) : '') }).catch((e) => setErr(e.message))
  useEffect(() => { if (orderId) { setInv(null); setErr(''); load() } }, [orderId])
  const dirty = inv && (lang !== (inv.lang || 'en') || code !== (inv.currency?.code || 'NGN') || (code !== 'NGN' && Number(rate) !== Number(inv.currency?.rate || 0)))
  const todayRate = async (c = code) => { try { const j = await api('/rates'); const per = j.rates?.[c]; if (per > 0) setRate(String(Math.round((1 / per) * 100) / 100)); else setErr('Live rate unavailable. Type the rate yourself.') } catch { setErr('Live rate unavailable. Type the rate yourself.') } }
  const pickCurrency = (c) => { setCode(c); setRate(''); if (c !== 'NGN') todayRate(c) }
  const save = async () => {
    setBusy(true); setErr('')
    try { await api(`/admin/orders/${orderId}`, { method: 'PATCH', body: { inv_lang: lang, inv_currency: code, ...(code !== 'NGN' ? { inv_rate: Number(rate) } : {}) } }); toast('Invoice updated'); await load(); onChanged?.() } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  const link = inv ? `${location.origin}/invoice/${inv.share_token}` : ''
  const preview = inv && { ...inv, lang, currency: code === 'NGN' ? null : rate > 0 ? { code, rate: Number(rate), rate_on: inv.currency?.rate_on || new Date().toISOString().slice(0, 10) } : null }
  return (
    <Modal open={!!orderId} onClose={onClose} title="Invoice" sub={inv?.number}
      foot={<><Btn variant="ghost" icon="copy" onClick={() => { navigator.clipboard?.writeText(link); toast('Link copied') }}>Copy link</Btn>{phone && <Btn as="a" icon="whatsapp" href={waLink(phone, `${{ en: 'Hello', fr: 'Bonjour', es: 'Hola', pt: 'Olá' }[lang]} ${name?.split(' ')[0] || ''}, ${{ en: 'here is your invoice', fr: 'voici votre facture', es: 'aquí está su factura', pt: 'aqui está a sua fatura' }[lang]} ${inv?.number}: ${link}`)} target="_blank" rel="noreferrer">WhatsApp</Btn>}<Btn variant="pri" icon="print" onClick={() => window.open(link, '_blank')}>Open / print</Btn></>}>
      {!inv ? (err ? <Msg>{err}</Msg> : <p className="mute">Loading…</p>) : (
        <div className="vs" style={{ '--g': '16px' }}>
          <div className="card flat" style={{ padding: 14 }}>
            <div className="card-t" style={{ marginBottom: 10 }}>Language and currency</div>
            <div className="fgrid c3" style={{ alignItems: 'start' }}>
              <Select label="Language" value={lang} onChange={(e) => setLang(e.target.value)}>{LANGS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
              <Select label="Also show amounts in" value={code} onChange={(e) => pickCurrency(e.target.value)}>{CURRENCIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
              {code !== 'NGN' && <div><Field label={`₦ per 1 ${code}`} inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value.replace(/[^\d.]/g, ''))} /><button type="button" className="link" style={{ fontSize: 12.5, marginTop: 6 }} onClick={() => todayRate()}>Use today’s rate</button></div>}
            </div>
            <div className="hs wrapx" style={{ marginTop: 10 }}><span className="mute sp" style={{ fontSize: 12.5 }}>Payment is still in naira. The second currency is shown for reference at the rate you set. Write your payment terms in the invoice language (Settings, Invoices).</span>{dirty && <Btn size="sm" variant="gold" busy={busy} disabled={code !== 'NGN' && !(Number(rate) > 0)} onClick={save}>Save to this invoice</Btn>}</div>
            <div style={{ marginTop: 8 }}><Msg>{err}</Msg></div>
          </div>
          <InvoicePaper inv={preview} lang={lang} />
        </div>
      )}
    </Modal>
  )
}
