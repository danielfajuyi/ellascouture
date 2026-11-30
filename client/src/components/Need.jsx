import Icon from './ui/Icon'
import { useAuth } from '../context/AuthContext'

// Wrap a page: <Need perm="finance"> or <Need perm={['orders','orders.assigned']}>. The server enforces this too;
// this just shows a clear message instead of a broken page.
export default function Need({ perm, children }) {
  const { can, staff } = useAuth()
  const ok = [].concat(perm).some((p) => can(p))
  if (ok) return children
  return (
    <div className="page"><div className="empty" style={{ paddingTop: 80 }}>
      <svg className="art" viewBox="0 0 96 96" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><circle cx="48" cy="48" r="38" strokeDasharray="3 6" /><g transform="translate(30 30) scale(1.5)"><Icon n="lock" size={24} /></g></svg>
      <h4>This area is not part of your role</h4>
      <p>You are signed in as {staff === 'frontdesk' ? 'front desk' : staff || 'staff'}. If you need access, ask the studio owner.</p>
    </div></div>
  )
}
