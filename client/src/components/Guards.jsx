import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

// Client area: must be signed in AND must NOT be an admin.
// Admins who wander to /dashboard are sent to their own panel instead.
export function RequireAuth({ children }) {
  const { user, profile, loading } = useAuth()
  const loc = useLocation()
  if (loading) return null
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />
  // Admins belong in the studio, not the client dashboard.
  if (profile?.role === 'admin') return <Navigate to="/admin" replace />
  return children
}

// Admin area: anyone who is not a signed-in admin is sent to the separate admin sign-in page.
// Clients who try to reach /admin are sent to the client login page instead.
export function RequireAdmin({ children }) {
  const { user, profile, loading } = useAuth()
  if (loading) return null
  if (!user) return <Navigate to="/admin/login" replace />
  // A signed-in client who somehow hits /admin goes to their own dashboard.
  if (profile && profile.role !== 'admin') return <Navigate to="/dashboard" replace />
  return children
}
