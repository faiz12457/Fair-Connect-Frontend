import { useEffect } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { useSession, isEmailVerified, actions } from '@/store/store'
import { DEMO_MODE } from '@/lib/config'
import LiveAccountDashboard from './LiveAccountDashboard'

export default function RequireRole({ role, children }) {
  const { user, signOutReason } = useSession()
  const loc = useLocation()
  if (!user) return <Navigate to={`/login?returnTo=${encodeURIComponent(loc.pathname + loc.search)}${signOutReason === 'expired' ? '&reason=expired' : ''}`} replace />
  // A suspension takes effect on the next render, including tabs that were already open (store sync).
  if (user.status === 'suspended') return <SuspendedSignOut />
  // Defence in depth: sign-in already refuses unverified accounts.
  if (!isEmailVerified(user)) return <Navigate to="/verify-email" state={{ email: user.email }} replace />
  if (user.role !== role) return <Navigate to="/403" replace />
  // Login supplies identity only. The demo children require profiles/fairs that
  // the backend does not yet expose; never fabricate those records for a live user.
  if (!DEMO_MODE) return <LiveAccountDashboard user={user} />
  return children
}

function SuspendedSignOut() {
  const navigate = useNavigate()
  useEffect(() => {
    navigate('/login?reason=suspended', { replace: true })
    actions.logout()
  }, [navigate])
  return null
}
