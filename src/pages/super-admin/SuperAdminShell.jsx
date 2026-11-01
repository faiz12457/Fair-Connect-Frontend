import { LayoutDashboard, ShieldCheck, MailPlus, ScrollText } from 'lucide-react'
import DashboardShell from '@/components/shared/DashboardShell'
import RequireRole from '@/components/shared/Guards'
import { Badge } from '@/components/ui'
import { inviteStatus } from '@/lib/adminInvites'
import { useSuperAdmin } from './common'

function Inner() {
  const { s, user } = useSuperAdmin()
  const pending = s.adminInvitations.filter((i) => inviteStatus(i) === 'pending').length
  const nav = [
    { to: '/super-admin', label: 'Overview', icon: LayoutDashboard, end: true },
    { section: 'Administrators' },
    { to: '/super-admin/admins', label: 'Administrators', icon: ShieldCheck },
    { to: '/super-admin/invitations', label: 'Invitations', icon: MailPlus, badge: pending || null },
    { section: 'Oversight' },
    { to: '/super-admin/activity', label: 'Activity log', icon: ScrollText },
  ]
  return (
    <DashboardShell
      nav={nav}
      user={user}
      subtitle={`Super Admin \u00b7 ${s.university.short}`}
      notifTo="super_admin"
      notifHref="/super-admin/notifications"
      homeTo="/super-admin"
      topLeft={
        <span className="hidden sm:block">
          <Badge tone="ai" icon={ShieldCheck}>
            Super Admin &middot; {s.university.name}
          </Badge>
        </span>
      }
    />
  )
}

export default function SuperAdminShell() {
  return (
    <RequireRole role="super_admin">
      <Inner />
    </RequireRole>
  )
}
