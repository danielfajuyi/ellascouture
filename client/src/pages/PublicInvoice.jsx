import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import InvoicePaper from '../components/InvoicePaper'
import Icon from '../components/ui/Icon'
import { api } from '../lib/api'
import { useTheme } from '../context/ThemeContext'
import { LANGS } from '../lib/invoiceI18n'

// Shared invoice link: anyone with the link can view and print it. No sign-in needed.
export default function PublicInvoice() {
  const { token } = useParams(), { theme, toggle } = useTheme()
  const [inv, setInv] = useState(null), [err, setErr] = useState(''), [lang, setLang] = useState('')
  useEffect(() => { document.body.classList.add('is-print'); api(`/invoice/${token}`).then(setInv).catch((e) => setErr(e.message)); return () => document.body.classList.remove('is-print') }, [token])
  return (
    <div className="app" style={{ minHeight: '100vh' }}>
      <div className="page" style={{ maxWidth: 820, paddingTop: 28, position: 'relative', zIndex: 1 }}>
        <div className="hs noprint" style={{ marginBottom: 20 }}>
          <b className="serif sp" style={{ fontSize: 22, fontStyle: 'italic' }}>Ella’s Couture</b>
          {inv && <select aria-label="Language" value={lang || inv.lang || 'en'} onChange={(e) => setLang(e.target.value)} style={{ height: 44, borderRadius: 14, border: '1px solid var(--line2)', background: 'var(--card)', color: 'var(--fg)', padding: '0 12px' }}>{LANGS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
          <button className="icon-bt" onClick={toggle} aria-label="Toggle theme"><Icon n={theme === 'dark' ? 'sun' : 'moon'} /></button>
          <button className="bt gold" onClick={() => window.print()}><Icon n="print" />Print / save as PDF</button>
        </div>
        {err ? <div className="empty"><h4>Invoice not found</h4><p>This link may be incorrect or no longer available.</p></div> : !inv ? <div className="sk" style={{ height: 520, borderRadius: 12 }} /> : <InvoicePaper inv={inv} lang={lang || inv.lang} />}
      </div>
    </div>
  )
}
