import { useEffect, useState } from 'react'
import Icon from '../../components/ui/Icon'
import { Banner, Btn, Card, Chip, Loading, Msg } from '../../components/ui/kit'
import { useToast } from '../../context/ToastContext'
import { api } from '../../lib/api'
import { ago, fmtDate } from '../../lib/format'

const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)
const TONE = { ok: ['t-sage', 'Saved'], failed: ['t-rose', 'Failed'], running: ['t-amber', 'Running'] }

// Back up the studio's data, download it, and prove a saved backup is intact.
export default function BackupsPanel() {
  const toast = useToast()
  const [d, setD] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(''), [check, setCheck] = useState({})
  const load = () => api('/admin/backups').then((r) => { setD(r); setErr('') }).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])
  const run = async () => { setBusy('run'); setErr(''); try { await api('/admin/backups', { method: 'POST' }); toast('Backup saved'); await load() } catch (e) { setErr(e.message); load() } setBusy('') }
  const download = async (r) => { setBusy(r.id); try { const { url } = await api(`/admin/backups/${r.id}/download`); window.location.href = url } catch (e) { setErr(e.message) } setBusy('') }
  const verify = async (r) => { setBusy(`v${r.id}`); try { setCheck((c) => ({ ...c, [r.id]: null })); const v = await api(`/admin/backups/${r.id}/verify`); setCheck((c) => ({ ...c, [r.id]: v })) } catch (e) { setErr(e.message) } setBusy('') }
  if (!d) return err ? <Msg>{err}</Msg> : <Loading rows={2} h={120} />
  const st = d.status
  return (
    <div className="vs" style={{ '--g': '18px' }}>
      {st.state !== 'ok' ? <Banner tone="rose" icon="alert" title={st.state === 'never' ? 'No backup has been made yet.' : `Your last backup was ${st.days} days ago.`}>If something went wrong with your data today, there would be nothing recent to go back to. Make a backup now.</Banner>
        : <Banner tone="sage" icon="check" title={`Protected. Last backup ${st.days === 0 ? 'today' : `${st.days} day${st.days === 1 ? '' : 's'} ago`}.`}>Backups also run automatically every Sunday. The newest 8 are kept.</Banner>}
      <Card title="Backups" big action={<Btn variant="gold" icon="download" busy={busy === 'run'} onClick={run}>Back up now</Btn>}>
        <Msg>{err}</Msg>
        <p className="mute" style={{ fontSize: 14, margin: '0 0 14px' }}>Each backup is a ZIP of spreadsheets (CSV) and exact data files (JSON) for your customers, orders, payments, measurements, agreements, inventory and settings. Download a copy now and then and keep it somewhere safe off this system, such as your own computer or Google Drive.</p>
        {d.runs.length === 0 && <p className="mute">Nothing yet.</p>}
        <div className="vs" style={{ '--g': '10px' }}>{d.runs.map((r) => { const [tone, label] = TONE[r.status] || TONE.running, v = check[r.id]; return (
          <div key={r.id} className="card flat" style={{ padding: 14 }}>
            <div className="hs wrapx" style={{ '--g': '8px' }}><b className="sp">{fmtDate(r.created_at.slice(0, 10))} <span className="mute" style={{ fontWeight: 500 }}>· {r.kind === 'scheduled' ? 'automatic' : `by ${r.created_by_name || 'someone'}`} · {ago(r.created_at)}</span></b><Chip sm tone={tone} dot>{label}</Chip></div>
            {r.status === 'ok' && <div className="mute" style={{ fontSize: 13, marginTop: 4 }}>{r.rows.toLocaleString('en-NG')} records · {r.tables} tables · {kb(r.bytes)}</div>}
            {r.status === 'failed' && <div style={{ fontSize: 13.5, marginTop: 4, color: 'var(--t-rose)' }}>{r.error || 'This backup did not finish.'}</div>}
            {r.status === 'ok' && <div className="hs wrapx" style={{ '--g': '6px', marginTop: 10 }}><Btn size="sm" variant="soft" icon="download" busy={busy === r.id} onClick={() => download(r)}>Download</Btn><Btn size="sm" variant="ghost" icon="check" busy={busy === `v${r.id}`} onClick={() => verify(r)}>Check it’s intact</Btn></div>}
            {v && <div className="msg" style={{ '--c': v.ok && v.fileMatches ? 'var(--t-sage)' : 'var(--t-rose)', marginTop: 8 }}><Icon n={v.ok ? 'check' : 'alert'} /><span>{v.ok && v.fileMatches ? `Intact: ${v.summary.rows.toLocaleString('en-NG')} records across ${v.summary.tables} tables match their checksums.` : `Problem found: ${(v.problems || ['the file differs from what was saved']).slice(0, 3).join('; ')}`}</span></div>}
          </div>) })}</div>
      </Card>
      <Card title="Good to know" big>
        <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.8, fontSize: 14 }} className="mute">
          <li>This is a <b>copy of your data</b>, not a one-click restore. For restoring an entire database, use Supabase’s own backups (their plan decides how far back you can go).</li>
          <li>Two-step login secrets, device notification keys and private link tokens are left out on purpose.</li>
          <li>Backups contain customer details. Store downloaded files carefully and delete copies you no longer need.</li>
          <li>To check a downloaded file later, run <code>node scripts/verify-backup.mjs yourfile.zip</code>.</li>
        </ul>
      </Card>
    </div>
  )
}
