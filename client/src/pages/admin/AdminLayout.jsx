import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import Palette from '../../components/ui/Palette'
import { Sheet, Menu } from '../../components/ui/Sheet'
import { Avatar, Banner, Btn, cx } from '../../components/ui/kit'
import { ConfettiHost } from '../../components/ui/Confetti'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { useConfig } from '../../context/ConfigContext'
import { api } from '../../lib/api'

const Ctx = createContext({})
export const useAdmin = () => useContext(Ctx)

const NAV = [
  ['Workspace', [['Dashboard', '/admin', 'home', true], ['Orders', '/admin/orders', 'orders'], ['Customers', '/admin/customers', 'users'], ['Schedule', '/admin/schedule', 'calendar']]],
  ['Studio', [['Inventory', '/admin/inventory', 'box'], ['Products', '/admin/products', 'shirt'], ['Team', '/admin/team', 'team']]],
  ['Money', [['Invoices', '/admin/invoices', 'receipt'], ['Finance', '/admin/finance', 'wallet']]],
  ['Connect', [['Inbox', '/admin/inbox', 'inbox'], ['Settings', '/admin/settings', 'settings']]],
]
const DOCK = [['Home', '/admin', 'home', true], ['Orders', '/admin/orders', 'orders']]
const DOCK2 = [['Customers', '/admin/customers', 'users']]

export default function AdminLayout() {
  const { profile, signOut } = useAuth()
  const { theme, toggle } = useTheme()
  const { business } = useConfig()
  const nav = useNavigate(), loc = useLocation()
  const [pal, setPal] = useState(false), [more, setMore] = useState(false), [bell, setBell] = useState(false), [quick, setQuick] = useState(false)
  const [alerts, setAlerts] = useState([]), [setup, setSetup] = useState(null), [scrolled, setScrolled] = useState(false)

  useEffect(() => { document.body.classList.remove('is-site'); document.documentElement.style.scrollBehavior = 'auto' }, [])
  const loadAlerts = useCallback(() => api('/admin/alerts').then(setAlerts).catch(() => {}), [])
  useEffect(() => { loadAlerts(); api('/admin/setup-check').then(setSetup).catch(() => {}) }, [loc.pathname])
  useEffect(() => { setMore(false); setQuick(false); setBell(false) }, [loc.pathname])
  useEffect(() => {
    const k = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPal((p) => !p) } }
    const s = () => setScrolled(window.scrollY > 8)
    addEventListener('keydown', k); addEventListener('scroll', s, { passive: true }); return () => { removeEventListener('keydown', k); removeEventListener('scroll', s) }
  }, [])

  const reqCount = parseInt(alerts.find((a) => a.id === 'req')?.title) || 0
  const go = (to) => nav(to)
  const actions = useMemo(() => [
    { icon: 'plus', label: 'New order', run: () => go('/admin/orders?new=1') },
    { icon: 'user', label: 'New customer', run: () => go('/admin/customers?new=1') },
    { icon: 'calendar', label: 'Book an appointment', run: () => go('/admin/schedule?new=1') },
    { icon: 'wallet', label: 'Record an expense', run: () => go('/admin/finance?new=1') },
    ...NAV.flatMap(([, l]) => l).map(([t, to, ic]) => ({ icon: ic, label: `Go to ${t}`, hint: '', run: () => go(to) })),
    { icon: theme === 'dark' ? 'sun' : 'moon', label: theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode', run: toggle },
  ], [theme])
  const ctx = { alerts, reload: loadAlerts, openPalette: () => setPal(true), setup }

  const Link = ({ t, to, ic, end }) => (
    <NavLink to={to} end={end} className={({ isActive }) => cx('rail-link', isActive && 'on')} title={t}>
      <Icon n={ic} /><span>{t}</span>{t === 'Orders' && reqCount > 0 && <b className="rbadge">{reqCount}</b>}
    </NavLink>
  )

  return (
    <div className="app" data-area="admin">
      <div className="shell">
        <aside className="rail">
          <div className="rail-brand"><img src={business.logo || '/logo.png'} alt="" /><div><b style={{ font: "italic 400 22px var(--serif)" }}>Ella’s</b><small>Studio</small></div></div>
          {NAV.map(([sec, links]) => (<div key={sec}><div className="rail-sec">{sec}</div>{links.map(([t, to, ic, end]) => <Link key={to} t={t} to={to} ic={ic} end={end} />)}</div>))}
          <div className="rail-foot">
            <div className="me-card"><Avatar name={profile?.full_name || 'Admin'} /><div className="ellip"><b className="ellip">{profile?.full_name || 'Studio admin'}</b><span>Administrator</span></div></div>
            <NavLink to="/" className="rail-link" title="View website"><Icon n="globe" /><span>View website</span></NavLink>
          </div>
        </aside>

        <div className="main">
          <div className={cx('topbar', scrolled && 'scrolled')}>
            <button className="search-pill" onClick={() => setPal(true)} aria-label="Search"><Icon n="search" size={18} /><span className="lbl-long">Search customers, orders…</span><span className="show-m">Search</span><kbd>⌘K</kbd></button>
            <span className="sp hide-m" />
            <button className="icon-bt" onClick={toggle} aria-label="Toggle theme"><Icon n={theme === 'dark' ? 'sun' : 'moon'} /></button>
            <button className="icon-bt" onClick={() => setBell(true)} aria-label="Alerts"><Icon n="bell" />{alerts.length > 0 && <i className="pip" />}</button>
            <Menu align="right" trigger={<Btn variant="gold" icon="plus" className="hide-m">New</Btn>} items={[
              { icon: 'orders', label: 'New order', onClick: () => go('/admin/orders?new=1') }, { icon: 'user', label: 'New customer', onClick: () => go('/admin/customers?new=1') },
              { icon: 'calendar', label: 'Appointment', onClick: () => go('/admin/schedule?new=1') }, { icon: 'wallet', label: 'Expense', onClick: () => go('/admin/finance?new=1') }]} />
            <button className="icon-bt show-m" onClick={signOut} aria-label="Sign out"><Icon n="logout" /></button>
          </div>
          {setup && !setup.ok && (
            <div style={{ padding: '0 clamp(16px,2.6vw,36px)' }}><Banner tone="amber" icon="alert" title="One-time setup needed.">Run <b>server/supabase/migration_v4.sql</b> in the Supabase SQL editor to switch on: {setup.missing.join(', ')}.</Banner></div>
          )}
          <Ctx.Provider value={ctx}><Outlet /></Ctx.Provider>
        </div>
      </div>

      <nav className="dock" aria-label="Main">
        {DOCK.map(([t, to, ic, end]) => <NavLink key={to} to={to} end={end} className={({ isActive }) => cx('dock-i', isActive && 'on')}><Icon n={ic} />{t}{t === 'Orders' && reqCount > 0 && <i className="pip" />}</NavLink>)}
        <button className="dock-fab" onClick={() => setQuick(true)} aria-label="Create"><Icon n="plus" /></button>
        {DOCK2.map(([t, to, ic]) => <NavLink key={to} to={to} className={({ isActive }) => cx('dock-i', isActive && 'on')}><Icon n={ic} />{t}</NavLink>)}
        <button className={cx('dock-i', more && 'on')} onClick={() => setMore(true)}><Icon n="dots" />More</button>
      </nav>

      <Sheet open={more} onClose={() => setMore(false)} title="Menu" sub={profile?.full_name}>
        <div className="vs" style={{ '--g': '4px' }}>
          {NAV.flatMap(([, l]) => l).map(([t, to, ic]) => <NavLink key={to} to={to} end={to === '/admin'} className={({ isActive }) => cx('rail-link', isActive && 'on')}><Icon n={ic} /><span style={{ display: 'inline' }}>{t}</span></NavLink>)}
          <NavLink to="/" className="rail-link"><Icon n="globe" /><span style={{ display: 'inline' }}>View website</span></NavLink>
          <button className="rail-link" style={{ border: 0, background: 'none', cursor: 'pointer' }} onClick={toggle}><Icon n={theme === 'dark' ? 'sun' : 'moon'} /><span style={{ display: 'inline' }}>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span></button>
          <button className="rail-link" style={{ border: 0, background: 'none', cursor: 'pointer', color: 'var(--t-rose)' }} onClick={signOut}><Icon n="logout" /><span style={{ display: 'inline' }}>Sign out</span></button>
        </div>
      </Sheet>
      <Sheet open={quick} onClose={() => setQuick(false)} title="Create" sub="What would you like to add?">
        <div className="vs">
          {[['orders', 'New order', 'For a walk-in or existing customer', '/admin/orders?new=1'], ['user', 'New customer', 'Save contact details and measurements', '/admin/customers?new=1'], ['calendar', 'Appointment', 'Book a consultation or fitting', '/admin/schedule?new=1'], ['wallet', 'Expense', 'Record money going out', '/admin/finance?new=1']].map(([ic, t, d, to]) => (
            <button key={t} className="card flat opt" style={{ padding: 14, textAlign: 'left', cursor: 'pointer', border: '1px solid var(--line)', color: 'inherit', borderRadius: 18 }} onClick={() => go(to)}><span className="ic"><Icon n={ic} /></span><span><b>{t}</b><span>{d}</span></span></button>
          ))}
        </div>
      </Sheet>
      <Sheet open={bell} onClose={() => setBell(false)} title="Needs your attention" sub={alerts.length ? `${alerts.length} item${alerts.length > 1 ? 's' : ''}` : 'You’re all caught up'}>
        {alerts.length === 0 ? <p className="mute tc" style={{ padding: 30 }}>Nothing urgent. Enjoy the calm ✦</p> : alerts.map((a) => (
          <div key={a.id} className="li click" onClick={() => go(a.link)}><span className="av sm" style={{ '--c': `var(--t-${a.tone})` }}><Icon n="alert" size={15} /></span><div className="t"><b>{a.title}</b><span>{a.detail}</span></div><Icon n="chev-r" size={16} /></div>
        ))}
      </Sheet>
      <Palette open={pal} onClose={() => setPal(false)} go={go} actions={actions} />
      <ConfettiHost />
    </div>
  )
}
