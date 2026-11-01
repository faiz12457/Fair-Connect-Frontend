import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { GraduationCap, Building2, CalendarDays, CalendarClock, UserPlus, MailPlus, ShieldCheck, ScrollText, ArrowRight, MailWarning, UserX, Inbox } from 'lucide-react'
import { PageHeader, Card, CardHeader, StatCard, Button, Badge, Avatar, IconTile, EmptyState } from '@/components/ui'
import { INVITE_STATUS, inviteStatus } from '@/lib/adminInvites'
import { timeAgo, fmtDate, cx } from '@/lib/format'
import { useSuperAdmin, useNow, platformStats, recentAdminActivity, adminsOf, CATEGORY_ICON } from './common'
import InviteAdminModal from './InviteAdminModal'

export default function SuperAdminOverview() {
  const { s, user } = useSuperAdmin()
  const now = useNow()
  const navigate = useNavigate()
  const [inviting, setInviting] = useState(false)
  const st = platformStats(s, now)
  const activity = recentAdminActivity(s, 8)
  const recentInvites = [...s.adminInvitations].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5)
  const signIns = [...adminsOf(s)].sort((a, b) => new Date(b.lastLoginAt || 0) - new Date(a.lastLoginAt || 0)).slice(0, 3)
  const fairHint = st.liveFair ? `${st.liveFair.name} is live now` : st.nextFair ? `Next: ${st.nextFair.name}, ${fmtDate(st.nextFair.date)}` : 'None scheduled'

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`${s.university.short} FairConnect \u00b7 Super Admin`}
        title={`Welcome back, ${user.name.replace(/^Dr\.\s*/, '').split(' ')[0]}`}
        description="The administrators who run UOL career fairs, and the platform they look after."
        actions={
          <>
            <Button variant="secondary" icon={ScrollText} to="/super-admin/activity">Activity log</Button>
            <Button icon={UserPlus} onClick={() => setInviting(true)}>Invite admin</Button>
          </>
        }
      />

      <section aria-label="Platform statistics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Students" value={st.students} icon={GraduationCap} hint={`${st.studentsVerified} with a verified email`} />
        <StatCard label="Recruiters" value={st.recruiters} icon={Building2} tone="ai" hint={`${st.companiesApproved} approved companies`} />
        <StatCard label="Career fairs" value={st.fairs} icon={CalendarDays} tone="gray" hint={`${st.fairsClosed} ended or archived`} />
        <StatCard label="Active or upcoming" value={st.fairsActive} icon={CalendarClock} tone="success" hint={fairHint} />
      </section>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="min-w-0 lg:col-span-2">
          <CardHeader
            title="Administrator accounts"
            description="University Admin accounts, and invitations that haven't been accepted yet"
            actions={<Button size="sm" variant="secondary" to="/super-admin/admins">Manage</Button>}
          />
          <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-4">
            <AdminTile to="/super-admin/admins" label="University Admins" value={st.admins} dot="bg-ink-400" />
            <AdminTile to="/super-admin/admins?status=active" label="Active" value={st.adminsActive} dot="bg-success-600" />
            <AdminTile to="/super-admin/admins?status=suspended" label="Suspended" value={st.adminsSuspended} dot="bg-danger-600" />
            <AdminTile to="/super-admin/invitations?status=pending" label="Pending invitations" value={st.invitesPending} dot="bg-warning-600" />
          </div>
          <div className="px-5 pb-5">
            <StatusBar
              parts={[
                ['Active', st.adminsActive, 'bg-success-600'],
                ['Suspended', st.adminsSuspended, 'bg-danger-600'],
                ['Pending invitations', st.invitesPending, 'bg-warning-600'],
              ]}
            />
            <p className="mt-2.5 text-[13px] text-ink-400">
              Pending invitations aren&rsquo;t accounts yet. People appear as administrators only after they accept.
            </p>
          </div>
          {signIns.length > 0 && (
            <div className="border-t border-line px-5 py-4">
              <div className="mb-2.5 text-xs font-semibold tracking-wide text-ink-400 uppercase">Latest sign-ins</div>
              <ul className="grid gap-3 sm:grid-cols-3">
                {signIns.map((a) => (
                  <li key={a.id}>
                    <Link to={`/super-admin/admins?open=${a.id}`} className="flex min-w-0 items-center gap-2.5 rounded-lg hover:opacity-80">
                      <Avatar name={a.name} size="xs" />
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-semibold text-ink-900">{a.name}</span>
                        <span className="block truncate text-xs text-ink-400">
                          {a.lastLoginAt ? timeAgo(a.lastLoginAt) : 'Never signed in'}
                          {a.status === 'suspended' ? ' \u00b7 suspended' : ''}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        <Card className="min-w-0">
          <CardHeader title="Quick actions" />
          <div className="grid gap-2 p-5">
            <Button icon={UserPlus} className="w-full justify-start!" onClick={() => setInviting(true)}>Invite a University Admin</Button>
            {st.invitesFailed > 0 && (
              <Button variant="danger-outline" icon={MailWarning} className="w-full justify-start!" to="/super-admin/invitations?status=pending">
                Retry {st.invitesFailed} failed email{st.invitesFailed === 1 ? '' : 's'}
              </Button>
            )}
            <Button variant="secondary" icon={MailPlus} className="w-full justify-start!" to="/super-admin/invitations?status=pending">
              Review pending invitations <span className="ml-auto text-ink-400 tabular">{st.invitesPending}</span>
            </Button>
            <Button variant="secondary" icon={UserX} className="w-full justify-start!" to="/super-admin/admins?status=suspended">
              Suspended administrators <span className="ml-auto text-ink-400 tabular">{st.adminsSuspended}</span>
            </Button>
            <Button variant="secondary" icon={ShieldCheck} className="w-full justify-start!" to="/super-admin/admins">
              All administrators
            </Button>
          </div>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader
            title="Recent administrator activity"
            description="Actions by University Admins and Super Admins"
            actions={<Button size="sm" variant="ghost" iconRight={ArrowRight} to="/super-admin/activity">View all</Button>}
          />
          {activity.length === 0 ? (
            <EmptyState icon={ScrollText} title="No administrator activity yet" />
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {activity.map((a) => {
                const [Icon, tone] = CATEGORY_ICON[a.category] || CATEGORY_ICON.operations
                return (
                  <li key={a.id} className="flex items-start gap-3 px-5 py-3">
                    <IconTile tone={tone} size="sm"><Icon className="size-4" strokeWidth={1.75} /></IconTile>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-sm font-semibold text-ink-900">{a.action}</span>
                        {a.outcome === 'failure' && <Badge tone="danger">Failed</Badge>}
                      </div>
                      <div className="truncate text-[13px] text-ink-400">
                        {a.actor}
                        {a.target ? ` \u00b7 ${a.target}` : ''}
                      </div>
                    </div>
                    <span className="shrink-0 text-xs text-ink-400">{timeAgo(a.at)}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card className="min-w-0">
          <CardHeader
            title="Recently invited"
            description="The latest administrator invitations"
            actions={<Button size="sm" variant="ghost" iconRight={ArrowRight} to="/super-admin/invitations?status=all">All invitations</Button>}
          />
          {recentInvites.length === 0 ? (
            <EmptyState icon={Inbox} title="No invitations yet" body="Invite a University Admin to get started." action={<Button icon={UserPlus} onClick={() => setInviting(true)}>Invite admin</Button>} />
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {recentInvites.map((inv) => {
                const status = inviteStatus(inv, now)
                const failed = status === 'pending' && inv.delivery?.status === 'failed'
                return (
                  <li key={inv.id}>
                    <Link to={`/super-admin/invitations?status=all&open=${inv.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-muted">
                      <Avatar name={inv.name} size="sm" tint="ai" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink-900">{inv.name}</span>
                        <span className="block truncate text-[13px] text-ink-400">{inv.email} &middot; invited {timeAgo(inv.createdAt)}</span>
                      </span>
                      {failed ? <Badge tone="danger" dot>Email failed</Badge> : <Badge tone={INVITE_STATUS[status].tone} dot>{INVITE_STATUS[status].label}</Badge>}
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>

      <InviteAdminModal s={s} open={inviting} onClose={() => setInviting(false)} onOpenInvitation={(id) => navigate(`/super-admin/invitations?status=all&open=${id}`)} />
    </div>
  )
}

function AdminTile({ to, label, value, dot }) {
  return (
    <Link to={to} className="group rounded-xl bg-surface-muted px-4 py-3 ring-1 ring-line transition-colors ring-inset hover:ring-ink-300">
      <div className="flex items-center gap-2 text-xs font-semibold text-ink-400">
        <span className={cx('size-2 rounded-full', dot)} />
        {label}
      </div>
      <div className="mt-1.5 text-2xl leading-none font-bold text-ink-900 tabular">{value}</div>
    </Link>
  )
}

function StatusBar({ parts }) {
  const total = parts.reduce((n, [, v]) => n + v, 0)
  if (!total) return <div className="h-2.5 rounded-full bg-line" />
  return (
    <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-line" role="img" aria-label={parts.map(([l, v]) => `${l}: ${v}`).join(', ')}>
      {parts.filter(([, v]) => v > 0).map(([label, v, cls]) => (
        <span key={label} className={cls} style={{ width: `${(v / total) * 100}%` }} title={`${label}: ${v}`} />
      ))}
    </div>
  )
}
