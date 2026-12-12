import { useEffect, useState } from 'react'
import { Link, useLocation, useOutlet } from 'react-router-dom'
import { AnimatePresence, motion, useScroll, useSpring } from 'framer-motion'
import Cursor from './Cursor'
import Preloader from './Preloader'
import SmoothScroll from './SmoothScroll'
import { useAuth } from '../context/AuthContext'
import { useCurrency } from '../context/CurrencyContext'
import { useConfig } from '../context/ConfigContext'
import Icon from './ui/Icon'
import { useTheme } from '../context/ThemeContext'
import { EASE } from '../lib/constants'

function ThemeToggle({ className = '' }) {
  const { theme, toggle } = useTheme()
  return (
    <button
      onClick={toggle}
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
      className={className}
      style={{ background: 'none', border: 0, cursor: 'pointer', padding: '10px 0', color: 'inherit' }}
    >
      {theme === 'dark' ? '☀︎' : '☽'}
    </button>
  )
}
export { ThemeToggle }

const LINKS = [['Shop', '/shop'], ['Custom Order', '/custom-order'], ['Gift Cards', '/gift-cards'], ['Gallery', '/gallery'], ['About', '/about'], ['Book a Consultation', '/booking'], ['Contact', '/contact']]

function Footer() {
  const { business: b } = useConfig()
  const wa = String(b.whatsapp || '').replace(/\D/g, '')
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))' }}>
          <div><img src={b.logo || '/logo.png'} alt="Ella’s Couture" className="foot-logo" /><p className="muted" style={{ marginTop: 16, maxWidth: 260 }}>{b.address || 'Abuja, Nigeria'}</p>{b.hours && <p className="muted" style={{ marginTop: 8, fontSize: 13 }}>{b.hours}</p>}</div>
          <div className="fcol"><span className="kicker">Explore</span><Link to="/shop">Shop</Link><Link to="/custom-order">Custom Order</Link><Link to="/quote">Get a Quote</Link><Link to="/gift-cards">Gift Cards</Link><Link to="/gallery">Gallery</Link><Link to="/reviews">Reviews</Link></div>
          <div className="fcol"><span className="kicker">Studio</span><Link to="/about">About</Link><Link to="/booking">Book a consultation</Link><Link to="/contact">Contact</Link><Link to="/dashboard">My Atelier</Link></div>
          <div className="fcol"><span className="kicker">Talk to us</span>{wa && <a href={`https://wa.me/${wa}`}>WhatsApp</a>}{b.phone && <a href={`tel:${b.phone}`}>{b.phone}</a>}{b.email && <a href={`mailto:${b.email}`}>{b.email}</a>}{b.instagram && <a href={`https://instagram.com/${String(b.instagram).replace('@', '')}`}>Instagram</a>}</div>
        </div>
        <p className="foot-word" aria-hidden="true">Ella’s Couture</p>
        <div className="row" style={{ justifyContent: 'space-between', opacity: 0.5, fontSize: 12, padding: '24px 0 32px' }}>
          <span>© {new Date().getFullYear()} {b.name || 'Ella’s Couture'}</span><span>{b.tagline || '...simply adorable'}</span>
        </div>
      </div>
    </footer>
  )
}

export default function Layout() {
  const { pathname } = useLocation()
  const outlet = useOutlet()
  const { user, isAdmin } = useAuth()
  const { theme, toggle: toggleTheme } = useTheme()
  const { site, business } = useConfig()
  const { currency, setCurrency, currencies } = useCurrency()
  const [open, setOpen] = useState(false)
  const bare = ['/login', '/forgot-password', '/reset-password'].includes(pathname) // auth screens have their own full-bleed layout
  const [ready, setReady] = useState(() => sessionStorage.getItem('ellas-pre') === '1')
  const { scrollYProgress } = useScroll()
  const sx = useSpring(scrollYProgress, { stiffness: 120, damping: 30 })

  useEffect(() => { document.body.classList.add('is-site'); return () => document.body.classList.remove('is-site') }, [])
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => { document.body.style.overflow = open ? 'hidden' : '' }, [open])

  const links = [...LINKS, ...(isAdmin ? [['Studio admin', '/admin']] : []), [user ? 'My Atelier' : 'Sign in', user ? '/dashboard' : '/login']]

  return (
    <>
      <SmoothScroll />
      <Cursor />
      <AnimatePresence>
        {!ready && <Preloader key="pre" onDone={() => { sessionStorage.setItem('ellas-pre', '1'); setReady(true) }} />}
      </AnimatePresence>
      <motion.i className="progress" style={{ scaleX: sx }} />

      {!bare && site.announcement && <div className="announce">{site.announcement}</div>}
      {!bare && <header className="nav">
        <div className="nav-in">
          <Link to="/" className="brand">Ella’s<i /></Link>
          <nav className="nav-links" aria-label="Primary">
            {[['Shop', '/shop'], ['Custom', '/custom-order'], ['Gallery', '/gallery'], ['About', '/about'], ['Contact', '/contact']].map(([t, to]) => <Link key={to} to={to} className={pathname.startsWith(to) ? 'on' : ''}>{t}</Link>)}
          </nav>
          <div className="row" style={{ gap: 8 }}>
            <select aria-label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className="hide-m">{currencies.map((c) => <option key={c}>{c}</option>)}</select>
            <button className="icon-btn" onClick={toggleTheme} aria-label="Toggle theme"><Icon n={theme === 'dark' ? 'sun' : 'moon'} size={18} /></button>
            <Link to={user ? (isAdmin ? '/admin' : '/dashboard') : '/login'} className="pillbtn hide-m">{user ? (isAdmin ? 'Studio' : 'My Atelier') : 'Sign in'}</Link>
            <button className="icon-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu"><Icon n={open ? 'x' : 'list'} size={18} /></button>
          </div>
        </div>
      </header>}

      <AnimatePresence>
        {open && !bare && (
          <motion.nav className="menu" initial={{ clipPath: 'inset(0 0 100% 0)' }} animate={{ clipPath: 'inset(0 0 0% 0)' }} exit={{ clipPath: 'inset(0 0 100% 0)' }} transition={{ duration: 0.8, ease: [0.76, 0, 0.24, 1] }}>
            <div className="menu-links">
              {links.map(([t, to], i) => (
                <div className="mask" style={{ display: 'block' }} key={to}>
                  <motion.div initial={{ y: '110%' }} animate={{ y: 0 }} transition={{ delay: 0.3 + i * 0.05, duration: 0.9, ease: EASE }}>
                    <Link className="big" to={to}>{t}</Link>
                  </motion.div>
                </div>
              ))}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>

      {ready && (
        <>
          <AnimatePresence mode="wait" onExitComplete={() => window.scrollTo(0, 0)}>
            <motion.main key={pathname} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }}>
              {outlet}
            </motion.main>
          </AnimatePresence>
          {!bare && <Footer />}
          {!bare && business.whatsapp && <a className="wa-float" href={`https://wa.me/${String(business.whatsapp).replace(/\D/g, '')}`} target="_blank" rel="noreferrer" aria-label="Chat on WhatsApp"><Icon n="whatsapp" /><span>Chat with us</span></a>}
        </>
      )}
    </>
  )
}
