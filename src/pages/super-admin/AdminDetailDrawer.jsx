import { X, UserX, UserCheck, MailCheck, ShieldAlert } from 'lucide-react'
import { Drawer, Avatar, Badge, Button, Callout, Timeline, IconTile } from '@/components/ui'
import { ADMIN_STATUS } from '@/lib/adminInvites'
import { fmtDateTime, timeAgo } from '@/lib/format'
import { userById, activityBy, CATEGORY_ICON } from './common'

export default function AdminDetailDrawer({ s, admin, onClose, onSuspend, onReactivate }) {
  return (
    <Drawer open={!!admin} onClose={onClose} width={520} label="Administrator details">
      {admin && <Body s={s} admin={admin} onClose={onClose} onSuspend={onSuspend} onReactivate={onReactivate} />}
    </Drawer>
  )
}

function Body({ s, admin, onClose, onSuspend, onReactivate }) {
  const status = ADMIN_STATUS[admin.status] || ADMIN_STATUS.active
  const inv = admin.invitationId && s.adminInvitations.find((i) => i.id === admin.invitationId)
  const inviter = userById(s, inv?.invitedBy)
  const suspendedBy = userById(s, admin.suspension?.by)
  const activity = activityBy(s, admin.id, 8)
  const rows = [
    ['Role', 'University Admin'],
    ['Job title', admin.title || <span className="text-ink-400">Not set</span>],
    ['Account created', admin.createdAt ? fmtDateTime(admin.createdAt) : <span className="text-ink-400">Before tracking began</span>],
    ['Email verified', admin.emailVerifiedAt ? fmtDateTime(admin.emailVerifiedAt) : 'Yes'],
    ['Last sign-in', admin.lastLoginAt ? `${fmtDateTime(admin.lastLoginAt)} (${timeAgo(admin.lastLoginAt)})` : <span className="text-ink-400">Never signed in</span>],
  ]
  const timeline = inv
    ? [
        { title: `Invited by ${inviter?.name || 'the Super Admin'}`, meta: fmtDateTime(inv.createdAt), done: true },
        inv.resendCount > 0 && { title: `Invitation resent ${inv.resendCount} time${inv.resendCount === 1 ? '' : 's'}`, meta: inv.lastSentAt ? fmtDateTime(inv.lastSentAt) : undefined, done: true },
        inv.acceptedAt && { title: 'Accepted and set a password', meta: fmtDateTime(inv.acceptedAt), done: true },
        admin.status === 'suspended' && admin.suspension && { title: 'Suspended', meta: fmtDateTime(admin.suspension.at), active: true },
      ].filter(Boolean)
    : []

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-4 border-b border-line px-6 py-5">
        <Avatar name={admin.name} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-bold">{admin.name}</h2>
          <div className="truncate text-[13px] text-ink-400">{admin.email}</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge tone={status.tone} dot>{status.label}</Badge>
            <Badge tone="success" icon={MailCheck}>Email verified</Badge>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 grid size-8 shrink-0 place-items-center rounded-lg text-ink-400 hover:bg-surface-muted hover:text-ink-900">
          <X className="size-4" />
        </button>
      </div>

      <div className="flex-1 space-y-6 overflow-y-auto p-6">
        {admin.status === 'suspended' && (
          <Callout tone="danger" icon={ShieldAlert} title={`Suspended ${admin.suspension ? timeAgo(admin.suspension.at) : ''}`}>
            {admin.suspension?.reason && <p>&ldquo;{admin.suspension.reason}&rdquo;</p>}
            <p className="mt-1">
              {suspendedBy ? `By ${suspendedBy.name}` : 'By the Super Admin'}
              {admin.suspension ? ` \u00b7 ${fmtDateTime(admin.suspension.at)}` : ''}. They can&rsquo;t sign in or open admin pages.
            </p>
          </Callout>
        )}

        <section>
          <SectionTitle>Account</SectionTitle>
          <dl className="mt-2 divide-y divide-line text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[128px_1fr] gap-3 py-2.5">
                <dt className="text-ink-400">{k}</dt>
                <dd className="min-w-0 break-words text-ink-900">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section>
          <SectionTitle>Invitation</SectionTitle>
          <div className="mt-3">
            {timeline.length ? (
              <Timeline items={timeline} />
            ) : (
              <p className="rounded-xl border border-dashed border-line px-4 py-3 text-[13px] text-ink-400">This account was created before invitations were tracked.</p>
            )}
          </div>
        </section>

        <section>
          <SectionTitle>Recent activity</SectionTitle>
          {activity.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-line px-4 py-3 text-[13px] text-ink-400">No recorded activity yet.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {activity.map((a) => {
                const [Icon, tone] = CATEGORY_ICON[a.category] || CATEGORY_ICON.operations
                return (
                  <li key={a.id} className="flex items-start gap-3">
                    <IconTile tone={tone} size="sm"><Icon className="size-4" strokeWidth={1.75} /></IconTile>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-ink-900">
                        {a.action} {a.outcome === 'failure' && <Badge tone="danger" className="ml-1">Failed</Badge>}
                      </div>
                      {a.target && <div className="truncate text-[13px] text-ink-400">{a.target}</div>}
                    </div>
                    <span className="shrink-0 text-xs text-ink-400">{timeAgo(a.at)}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-6 py-4">
        <span className="text-[13px] text-ink-400">Changes are recorded in the activity log.</span>
        {admin.status === 'suspended' ? (
          <Button variant="secondary" icon={UserCheck} onClick={() => onReactivate(admin)}>Reactivate</Button>
        ) : (
          <Button variant="danger-outline" icon={UserX} onClick={() => onSuspend(admin)}>Suspend</Button>
        )}
      </div>
    </div>
  )
}

function SectionTitle({ children }) {
  return <h3 className="text-xs font-semibold tracking-wide text-ink-400 uppercase">{children}</h3>
}
