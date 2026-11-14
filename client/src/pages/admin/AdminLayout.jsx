import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'

const NAV = [
  ['Overview', '/admin', true],
  ['Orders', '/admin/orders'],
  ['Clients', '/admin/clients'],
  ['Products', '/admin/products'],
  ['Inventory', '/admin/inventory'],
  ['Tasks', '/admin/tasks'],
  ['Finance', '/admin/finance'],
  ['Inbox', '/admin/inbox'],
  ['Messages', '/admin/messages'],
]

export default function AdminLayout() {
  const { profile, signOut } = useAuth()
  const { theme, toggle } = useTheme()
  const [open, setOpen] = useState(false)

  return (
    <div className="adm">
      <aside className={`adm-side ${open ? 'open' : ''}`}>
        <div className="adm-brand">
          <img src="/logo.png" alt="Ella's Couture" />
          <small>Studio admin</small>
        </div>
        <nav onClick={() => setOpen(false)}>
          {NAV.map(([t, to, end]) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? 'on' : '')}>
              {t}
            </NavLink>
          ))}
        </nav>
        <div className="foot-a">
          <span style={{ fontWeight: 500, fontSize: 14 }}>{profile?.full_name || 'Admin'}</span>
          <span style={{ opacity: .5, fontSize: 12 }}>{profile?.email || ''}</span>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
            <button className="pill" onClick={toggle} style={{ fontSize: 11, minHeight: 34, padding: '0 14px' }}>
              {theme === 'dark' ? '☀︎ Light' : '☽ Dark'}
            </button>
            <Link to="/" className="pill" style={{ fontSize: 11, minHeight: 34, padding: '0 14px', display: 'inline-flex', alignItems: 'center' }}>
              View site
            </Link>
          </div>
          <button className="pill danger" onClick={signOut} style={{ marginTop: 2 }}>Sign out</button>
        </div>
      </aside>

      <div className="adm-main">
        <div className="adm-bar">
          <span style={{ font: 'italic 400 22px var(--serif)' }}>Ella's</span>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="pill" onClick={toggle} style={{ fontSize: 11, minHeight: 34, padding: '0 14px' }}>
              {theme === 'dark' ? '☀︎' : '☽'}
            </button>
            <button className="pill" onClick={() => setOpen(!open)}>{open ? 'Close' : 'Menu'}</button>
          </div>
        </div>
        <Outlet />
      </div>
    </div>
  )
}
