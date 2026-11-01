import { useEffect } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { useSession, isEmailVerified, actions } from '@/store/store'

export default function RequireRole({ role, children }) {
  const { user } = useSession()
  const loc = useLocation()
  if (!user) return <Navigate to={`/login?returnTo=${encodeURIComponent(loc.pathname + loc.search)}`} replace />
  // A suspension takes effect on the next render, including tabs that were already open (store sync).
  if (user.status === 'suspended') return <SuspendedSignOut />
  // Defence in depth: sign-in already refuses unverified accounts.
  if (!isEmailVerified(user)) return <Navigate to="/verify-email" state={{ email: user.email }} replace />
  if (user.role !== role) return <Navigate to="/403" replace />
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
