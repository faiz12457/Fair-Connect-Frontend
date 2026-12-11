import { useState } from 'react'
import { logoutAll } from '@/lib/session'
import { LayoutDashboard } from 'lucide-react'
import DashboardShell from './DashboardShell'
import { Badge, Card, PageHeader, Callout, Button } from '@/components/ui'
import { homeFor } from '@/store/store'

const labels = { student: 'Student', recruiter: 'Recruiter', admin: 'University Admin', super_admin: 'Super Admin' }

export default function LiveAccountDashboard({ user }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const home = homeFor(user)
  const role = labels[user.role] || 'Account'
  return (
    <DashboardShell user={user} homeTo={home} subtitle={role} nav={[{ to: home, label: 'Overview', icon: LayoutDashboard, end: true }]}>
      <PageHeader title={`Welcome, ${user.name}`} description={`${role} workspace`} />
      <Card className="mt-6 space-y-4 p-6">
        <Badge tone="success">Email verified</Badge>
        <dl className="space-y-3 text-sm">
          <div><dt className="text-ink-400">Name</dt><dd className="font-semibold text-ink-900">{user.name}</dd></div>
          <div><dt className="text-ink-400">Email</dt><dd className="break-words text-ink-900">{user.email}</dd></div>
          <div><dt className="text-ink-400">Role</dt><dd className="text-ink-900">{role}</dd></div>
        </dl>
      </Card>
      <Callout className="mt-6" title="Your account is ready">Profile and career fair features are not available yet.</Callout>
      <p className="mt-4 text-sm text-ink-600">Sign out removes credentials on this browser. Use sign out on all devices to invalidate previous tokens.</p>
      <Button className="mt-4" loading={busy} onClick={async () => { setBusy(true); const result = await logoutAll(); setBusy(false); if (!result.ok) setError(result.message) }}>Sign out on all devices</Button>
      {error && <Callout tone="danger" title={error} />}
    </DashboardShell>
  )
}
