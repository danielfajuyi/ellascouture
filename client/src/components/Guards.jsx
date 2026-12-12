import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export function RequireAuth({ children }) {
  const { user, loading } = useAuth()
  const loc = useLocation()
  if (loading) return null
  return user ? children : <Navigate to="/login" state={{ from: loc.pathname }} replace />
}

// Admin area: anyone who is not a signed-in admin is sent to the separate admin sign-in page.
export function RequireAdmin({ children }) {
  const { isAdmin, loading } = useAuth()
  if (loading) return null
  return isAdmin ? children : <Navigate to="/admin/login" replace />
}
