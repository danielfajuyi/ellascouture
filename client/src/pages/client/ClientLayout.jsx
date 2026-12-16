import { sendAttribution } from '../../lib/attribution'
import { api as apiCall } from '../../lib/api'
import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import { Sheet } from '../../components/ui/Sheet'
import { Avatar, cx } from '../../components/ui/kit'
import { ConfettiHost } from '../../components/ui/Confetti'
import { useAuth } from '../../context/AuthContext'
import { useConfig } from '../../context/ConfigContext'
import { useTheme } from '../../context/ThemeContext'
import { api } from '../../lib/api'

const Ctx = createContext({})
export const useClient = () => useContext(Ctx)

const NAV = [['Home', '/dashboard', 'home', true], ['Orders', '/dashboard/orders', 'orders'], ['Measurements', '/dashboard/measurements', 'ruler'], ['Payments', '/dashboard/payments', 'wallet'], ['Appointments', '/dashboard/fittings', 'calendar'], ['Gift cards', '/dashboard/gifts', 'gift'], ['Updates', '/dashboard/updates', 'bell'], ['Profile', '/dashboard/profile', 'user']]
const DOCK = [['Home', '/dashboard', 'home', true], ['Orders', '/dashboard/orders', 'orders'], ['Fit', '/dashboard/measurements', 'ruler']]

export default function ClientLayout() {
  const { profile, signOut } = useAuth(), { theme, toggle } = useTheme(), { business } = useConfig(), loc = useLocation()
  const [dash, setDash] = useState(null), [err, setErr] = useState(''), [more, setMore] = useState(false)
  const reload = useCallback(() => api('/me/dashboard').then((d) => { setDash(d); setErr('') }).catch((e) => setErr(e.message)), [])
  useEffect(() => { document.body.classList.remove('is-site'); reload(); sendAttribution(apiCall) }, [])
  useEffect(() => { setMore(false); window.scrollTo(0, 0) }, [loc.pathname])
  const unread = dash?.unread || 0
  return (
    <div className="app" data-area="client">
      <div className="shell">
        <aside className="rail">
          <Link to="/" className="rail-brand"><img src={business.logo || '/logo.png'} alt="Ella’s Couture" /><div><b style={{ font: 'italic 400 22px var(--serif)' }}>My Atelier</b><small>Ella’s Couture</small></div></Link>
          <div className="rail-sec">Your atelier</div>
          {NAV.map(([t, to, ic, end]) => <NavLink key={to} to={to} end={end} className={({ isActive }) => cx('rail-link', isActive && 'on')} title={t}><Icon n={ic} /><span>{t}</span>{t === 'Updates' && unread > 0 && <b className="rbadge">{unread}</b>}</NavLink>)}
          <div className="rail-foot">
            <Link to="/custom-order" className="bt gold block"><Icon n="plus" /><span className="hide-m" style={{ display: 'inline' }}>New design</span></Link>
            <div className="me-card"><Avatar name={profile?.full_name} /><div className="ellip"><b className="ellip">{profile?.full_name || 'Welcome'}</b><span>Client</span></div></div>
          </div>
        </aside>
        <div className="main">
          <div className="topbar">
            <Link to="/" className="search-pill" style={{ minWidth: 0 }}><Icon n="arrow-l" size={17} /><span className="hide-m">Back to website</span><span className="show-m">Website</span></Link>
            <span className="sp" />
            <button className="icon-bt" onClick={toggle} aria-label="Toggle theme"><Icon n={theme === 'dark' ? 'sun' : 'moon'} /></button>
            <Link to="/dashboard/updates" className="icon-bt" aria-label="Updates"><Icon n="bell" />{unread > 0 && <i className="pip" />}</Link>
            <button className="icon-bt hide-m" onClick={signOut} aria-label="Sign out"><Icon n="logout" /></button>
          </div>
          <Ctx.Provider value={{ dash, reload, err, unread }}><Outlet /></Ctx.Provider>
        </div>
      </div>
      <nav className="dock" aria-label="Main">
        {DOCK.slice(0, 2).map(([t, to, ic, end]) => <NavLink key={to} to={to} end={end} className={({ isActive }) => cx('dock-i', isActive && 'on')}><Icon n={ic} />{t}</NavLink>)}
        <Link className="dock-fab" to="/custom-order" aria-label="New design"><Icon n="plus" /></Link>
        <NavLink to={DOCK[2][1]} className={({ isActive }) => cx('dock-i', isActive && 'on')}><Icon n={DOCK[2][2]} />{DOCK[2][0]}</NavLink>
        <button className={cx('dock-i', more && 'on')} onClick={() => setMore(true)}><Icon n="dots" />More{unread > 0 && <i className="pip" />}</button>
      </nav>
      <Sheet open={more} onClose={() => setMore(false)} title="My Atelier" sub={profile?.full_name}>
        <div className="vs" style={{ '--g': '4px' }}>
          {NAV.slice(3).map(([t, to, ic]) => <NavLink key={to} to={to} className="rail-link"><Icon n={ic} /><span style={{ display: 'inline' }}>{t}</span></NavLink>)}
          <NavLink to="/shop" className="rail-link"><Icon n="shirt" /><span style={{ display: 'inline' }}>Shop</span></NavLink>
          <button className="rail-link" style={{ border: 0, background: 'none', cursor: 'pointer', color: 'var(--t-rose)' }} onClick={signOut}><Icon n="logout" /><span style={{ display: 'inline' }}>Sign out</span></button>
        </div>
      </Sheet>
      <ConfettiHost />
    </div>
  )
}
