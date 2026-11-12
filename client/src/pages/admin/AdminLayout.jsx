import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'

const NAV = [['Overview', '/admin', true], ['Orders', '/admin/orders'], ['Products', '/admin/products'], ['Inventory', '/admin/inventory'], ['Tasks', '/admin/tasks'], ['Finance', '/admin/finance'], ['Inbox', '/admin/inbox'], ['Messages', '/admin/messages']]

// A separate shell from the client site: sidebar, no public header/footer, no cursor effects.
export default function AdminLayout() {
  const { profile, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  return (
    <div className="adm">
      <aside className={`adm-side ${open ? 'open' : ''}`}>
        <div className="adm-brand">Ella’s<small>Studio admin</small></div>
        <nav onClick={() => setOpen(false)}>
          {NAV.map(([t, to, end]) => <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? 'on' : '')}>{t}</NavLink>)}
        </nav>
        <div className="foot-a">
          <span className="muted">{profile?.full_name || 'Admin'}</span>
          <Link to="/" className="muted">View site</Link>
          <button className="pill" onClick={signOut}>Sign out</button>
        </div>
      </aside>
      <div className="adm-main">
        <div className="adm-bar"><span style={{ font: "italic 400 24px var(--serif)" }}>Ella’s</span><button className="pill" onClick={() => setOpen(!open)}>{open ? 'Close' : 'Menu'}</button></div>
        <Outlet />
      </div>
    </div>
  )
}
