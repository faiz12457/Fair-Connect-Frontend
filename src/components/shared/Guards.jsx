import { Navigate, useLocation } from 'react-router'
import { useSession, isEmailVerified } from '@/store/store'

export default function RequireRole({ role, children }) {
  const { user } = useSession()
  const loc = useLocation()
  if (!user) return <Navigate to={`/login?returnTo=${encodeURIComponent(loc.pathname + loc.search)}`} replace />
  // Defence in depth: sign-in already refuses unverified accounts.
  if (!isEmailVerified(user)) return <Navigate to="/verify-email" state={{ email: user.email }} replace />
  if (user.role !== role) return <Navigate to="/403" replace />
  return children
}
