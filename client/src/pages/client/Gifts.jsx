import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Btn, Card, Chip, Empty, Loading, Page } from '../../components/ui/kit'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { fmtDate, naira } from '../../lib/format'

export default function Gifts() {
  const toast = useToast(), [list, setList] = useState(null)
  useEffect(() => { api('/me/gift-cards').then(setList).catch(() => setList([])) }, [])
  if (!list) return <Page><Loading /></Page>
  return (
    <Page kicker="Give the gift of couture" title="Gift cards" sub="Cards you’ve purchased. Share the code with the lucky recipient." actions={<Btn as={Link} to="/gift-cards" variant="gold" icon="gift">Buy a gift card</Btn>}>
      {list.length === 0 ? <Empty icon="gift" title="No gift cards yet" text="Surprise someone with a gift card for a bespoke piece." action={<Btn as={Link} to="/gift-cards" variant="gold">Buy one</Btn>} /> : (
        <div className="g3">{list.map((g) => (
          <div key={g.id} className="hero-card" style={{ padding: 22, borderRadius: 24 }}><div className="ruler" />
            <div className="hs" style={{ marginTop: 14 }}><span style={{ font: '700 10.5px var(--sans)', letterSpacing: '.22em', textTransform: 'uppercase', opacity: .6 }} className="sp">Ella’s Couture</span><Chip tone={g.status === 'active' ? 't-sage' : 't-amber'} sm>{g.status === 'pending' ? 'Awaiting payment' : g.status}</Chip></div>
            <div className="serif" style={{ fontSize: 40, margin: '18px 0 2px', color: '#EBD9B4' }}>{naira(g.balance_ngn)}</div>
            <div style={{ opacity: .6, fontSize: 13 }}>of {naira(g.amount_ngn)} · {g.recipient_name ? `for ${g.recipient_name}` : fmtDate(g.created_at.slice(0, 10))}</div>
            <button className="bt soft sm" style={{ marginTop: 16, color: '#F3ECDF', letterSpacing: '.12em' }} onClick={() => { navigator.clipboard?.writeText(g.code); toast('Code copied') }}>{g.code}</button>
          </div>))}</div>
      )}
    </Page>
  )
}
