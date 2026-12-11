import { useEffect } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { useSession, isEmailVerified, actions } from '@/store/store'
import { DEMO_MODE } from '@/lib/config'
import { bootstrapAuth } from '@/lib/session'
import { Button, Callout } from '@/components/ui'
import LiveAccountDashboard from './LiveAccountDashboard'

export default function RequireRole({ role, roles = [role], children }) {
  const { user, signOutReason, bootstrap, connectionError } = useSession()
  const loc = useLocation()
  if (!DEMO_MODE && (bootstrap === 'idle' || bootstrap === 'loading')) return <div role="status" className="p-8">Loading your account...</div>
  if (!DEMO_MODE && connectionError) return <div className="p-8"><Callout title={connectionError} /><Button onClick={() => bootstrapAuth({ retry: true })}>Retry connection</Button></div>
  if (!DEMO_MODE && bootstrap === 'forbidden') return <Navigate to="/403" replace />
  if (!user) return <Navigate to={`/login?returnTo=${encodeURIComponent(loc.pathname + loc.search)}${signOutReason === 'expired' ? '&reason=expired' : ''}`} replace />
  // A suspension takes effect on the next render, including tabs that were already open (store sync).
  if (['suspended', 'disabled'].includes(user.status)) return <SuspendedSignOut />
  // Defence in depth: sign-in already refuses unverified accounts.
  if (!isEmailVerified(user)) return <Navigate to="/verify-email" state={{ email: user.email }} replace />
  if (!roles.includes(user.role)) return <Navigate to="/403" replace />
  // Live APIs currently supply identity only. The demo children require profiles/fairs that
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
