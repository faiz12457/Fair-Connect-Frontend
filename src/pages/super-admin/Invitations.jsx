import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Search, MailPlus, UserPlus, ChevronRight, ChevronLeft, Ban, MailWarning } from 'lucide-react'
import { PageHeader, Card, Table, th, td, Avatar, Badge, Button, Input, Select, SegmentedControl, EmptyState, Callout } from '@/components/ui'
import { INVITE_STATUS, canResend, canRevoke, inviteStatus } from '@/lib/adminInvites'
import { cx, fmtDate } from '@/lib/format'
import { useSuperAdmin, useNow, userById, relativeTime } from './common'
import InvitationDrawer from './InvitationDrawer'
import InviteAdminModal from './InviteAdminModal'
import { ResendInviteButton, RevokeInvitationDialog } from './InvitationActions'

const PAGE_SIZE = 25
const FILTERS = ['pending', 'expired', 'revoked', 'accepted', 'all']

export default function Invitations() {
  const { s } = useSuperAdmin()
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [page, setPage] = useState(0)
  const [revoking, setRevoking] = useState(null)
  const [inviting, setInviting] = useState(false)
  const status = FILTERS.includes(params.get('status')) ? params.get('status') : 'pending'
  const update = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    setParams(next, { replace: true })
  }

  const rows = [...s.adminInvitations]
    .map((inv) => ({ inv, status: inviteStatus(inv, now) }))
    .sort((a, b) => new Date(b.inv.createdAt) - new Date(a.inv.createdAt))
  const count = (k) => (k === 'all' ? rows.length : rows.filter((r) => r.status === k).length)
  const failed = rows.filter((r) => r.status === 'pending' && r.inv.delivery?.status === 'failed').length
  const needle = q.trim().toLowerCase()
  const filtered = rows.filter((r) => (status === 'all' || r.status === status) && (!needle || `${r.inv.name} ${r.inv.email}`.toLowerCase().includes(needle)))
  useEffect(() => setPage(0), [needle, status])
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, pages - 1)
  const visible = filtered.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE)

  const openId = params.get('open')
  const open = s.adminInvitations.find((i) => i.id === openId) || null
  const emptyCopy = {
    pending: ['No pending invitations', 'Everyone you invited has accepted, or their invitations were closed.'],
    expired: ['No expired invitations', 'Invitations that pass 72 hours without being accepted show up here.'],
    revoked: ['No revoked invitations', 'Invitations you withdraw show up here.'],
    accepted: ['No accepted invitations yet', 'Accepted invitations link to the new administrator account.'],
    all: ['No invitations yet', 'Invite a University Admin to get started.'],
  }[status]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Invitations"
        description="Track administrator invitations. Links are single-use and expire after 72 hours; resending issues a new link."
        actions={<Button icon={UserPlus} onClick={() => setInviting(true)}>Invite admin</Button>}
      />

      {failed > 0 && (
        <Callout
          tone="danger"
          icon={MailWarning}
          title={`${failed} invitation email${failed === 1 ? '' : 's'} couldn't be sent`}
          action={status !== 'pending' && <Button size="sm" variant="secondary" onClick={() => update({ status: 'pending' })}>Show pending</Button>}
        >
          Those invitations are saved but nobody received the link. Use &ldquo;Retry sending&rdquo; once delivery is working.
        </Callout>
      )}

      <Card>
        <div className="space-y-3 border-b border-line p-4">
          <Input icon={Search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or email" aria-label="Search invitations" type="search" />
          <div className="sm:hidden">
            <Select value={status} onChange={(e) => update({ status: e.target.value })} aria-label="Invitation status">
              {FILTERS.map((k) => (
                <option key={k} value={k}>
                  {k === 'all' ? 'All' : INVITE_STATUS[k].label} ({count(k)})
                </option>
              ))}
            </Select>
          </div>
          <div className="hidden sm:block">
            <SegmentedControl
              value={status}
              onChange={(v) => update({ status: v })}
              options={FILTERS.map((k) => ({ value: k, label: k === 'all' ? 'All' : INVITE_STATUS[k].label, count: count(k) }))}
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={needle ? Search : MailPlus}
            title={needle ? `No invitations match \u201c${q.trim()}\u201d` : emptyCopy[0]}
            body={needle ? 'Try another name or email.' : emptyCopy[1]}
            action={needle ? <Button variant="secondary" onClick={() => setQ('')}>Clear search</Button> : status === 'all' || status === 'pending' ? <Button icon={UserPlus} onClick={() => setInviting(true)}>Invite admin</Button> : null}
          />
        ) : (
          <>
            <Table>
              <thead className="border-b border-line">
                <tr>
                  <th className={th}>Invitee</th>
                  <th className={th}>Status</th>
                  <th className={cx(th, 'hidden md:table-cell')}>Invited</th>
                  <th className={cx(th, 'hidden lg:table-cell')}>Expires</th>
                  <th className={cx(th, 'hidden sm:table-cell')}>Email</th>
                  <th className={cx(th, 'text-right')}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visible.map(({ inv, status: st }) => {
                  const meta = INVITE_STATUS[st]
                  const by = userById(s, inv.invitedBy)
                  const mailFailed = st === 'pending' && inv.delivery?.status === 'failed'
                  return (
                    <tr key={inv.id} onClick={() => update({ open: inv.id })} className={cx('cursor-pointer transition-colors hover:bg-surface-muted', openId === inv.id && 'bg-brand-50/60')}>
                      <td className={cx(td, 'w-full max-w-0')}>
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar name={inv.name} size="sm" tint="ai" />
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-ink-900">{inv.name}</div>
                            <div className="truncate text-xs text-ink-400">{inv.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className={td}><Badge tone={meta.tone} dot>{meta.label}</Badge></td>
                      <td className={cx(td, 'hidden whitespace-nowrap md:table-cell')}>
                        <div className="text-ink-700">{fmtDate(inv.createdAt, { year: 'numeric' })}</div>
                        <div className="text-xs text-ink-400">by {by?.name || 'Super Admin'}</div>
                      </td>
                      <td className={cx(td, 'hidden whitespace-nowrap lg:table-cell', st === 'expired' ? 'text-ink-400' : 'text-ink-700')}>
                        {st === 'pending' || st === 'expired' ? relativeTime(inv.expiresAt, now) : <span className="text-ink-400">&mdash;</span>}
                      </td>
                      <td className={cx(td, 'hidden sm:table-cell')}>
                        {mailFailed ? <Badge tone="danger" dot>Failed</Badge> : st === 'pending' ? <Badge tone="success" dot>Sent</Badge> : <span className="text-ink-400">&mdash;</span>}
                      </td>
                      <td className={cx(td, 'text-right')} onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          {canResend(inv, now) && (
                            <span className="hidden md:block">
                              <ResendInviteButton inv={inv} />
                            </span>
                          )}
                          {canRevoke(inv, now) && (
                            <span className="hidden lg:block">
                              <Button size="sm" variant="ghost" icon={Ban} onClick={() => setRevoking(inv)}>Revoke</Button>
                            </span>
                          )}
                          {st === 'accepted' && inv.acceptedUserId && (
                            <span className="hidden md:block">
                              <Button size="sm" variant="ghost" to={`/super-admin/admins?open=${inv.acceptedUserId}`}>View admin</Button>
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => update({ open: inv.id })}
                            className="inline-flex items-center rounded-lg px-1.5 py-1 text-brand-600 hover:bg-brand-50"
                            aria-label={`Open invitation for ${inv.name}`}
                          >
                            <ChevronRight className="size-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </Table>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px] text-ink-400">
              <span className="tabular">Showing {current * PAGE_SIZE + 1}&ndash;{current * PAGE_SIZE + visible.length} of {filtered.length}</span>
              {pages > 1 && (
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" icon={ChevronLeft} disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</Button>
                  <Button size="sm" variant="secondary" iconRight={ChevronRight} disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</Button>
                </div>
              )}
            </div>
          </>
        )}
      </Card>

      <InvitationDrawer s={s} inv={open} now={now} onClose={() => update({ open: null })} onRevoke={setRevoking} />
      {revoking && <RevokeInvitationDialog key={revoking.id} inv={revoking} onClose={() => setRevoking(null)} />}
      <InviteAdminModal s={s} open={inviting} onClose={() => setInviting(false)} onOpenInvitation={(id) => update({ status: 'all', open: id })} />
    </div>
  )
}
