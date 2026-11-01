import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Search, ShieldCheck, UserPlus, ChevronRight, ChevronLeft, MailPlus } from 'lucide-react'
import { PageHeader, Card, Table, th, td, Avatar, Badge, Button, Input, Select, SegmentedControl, EmptyState, Callout, ConfirmDialog } from '@/components/ui'
import { toast } from '@/store/store'
import { reactivateAdmin } from '@/lib/superAdminApi'
import { ADMIN_STATUS, inviteStatus } from '@/lib/adminInvites'
import { cx, fmtDate, timeAgo } from '@/lib/format'
import { useSuperAdmin, adminsOf, latestActivity } from './common'
import AdminDetailDrawer from './AdminDetailDrawer'
import SuspendAdminDialog from './SuspendAdminDialog'
import InviteAdminModal from './InviteAdminModal'

const PAGE_SIZE = 25
const SORTS = {
  name: (a, b) => a.name.localeCompare(b.name),
  newest: (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
  login: (a, b) => new Date(b.lastLoginAt || 0) - new Date(a.lastLoginAt || 0),
}

/** University Admin accounts only. Pending invitations live on the Invitations page. */
export default function Administrators() {
  const { s } = useSuperAdmin()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('name')
  const [page, setPage] = useState(0)
  const [suspending, setSuspending] = useState(null)
  const [reactivating, setReactivating] = useState(null)
  const [inviting, setInviting] = useState(false)
  const status = ['active', 'suspended'].includes(params.get('status')) ? params.get('status') : 'all'
  const update = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    setParams(next, { replace: true })
  }

  const admins = adminsOf(s)
  const counts = { all: admins.length, active: admins.filter((a) => a.status === 'active').length, suspended: admins.filter((a) => a.status === 'suspended').length }
  const pending = s.adminInvitations.filter((i) => inviteStatus(i) === 'pending').length
  const needle = q.trim().toLowerCase()
  const filtered = admins
    .filter((a) => (status === 'all' || a.status === status) && (!needle || `${a.name} ${a.email}`.toLowerCase().includes(needle)))
    .sort(SORTS[sort])
  useEffect(() => setPage(0), [needle, status, sort])
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, pages - 1)
  const visible = filtered.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE)
  const filtering = !!needle || status !== 'all'
  const clear = () => (setQ(''), update({ status: null }))

  const openId = params.get('open')
  const open = admins.find((a) => a.id === openId) || null

  const reactivate = async (admin) => {
    const r = await reactivateAdmin(admin.id)
    toast(r.ok ? { title: `${admin.name} reactivated`, description: 'They can sign in again. Earlier sessions stay signed out.', tone: 'success' } : { title: r.message, tone: 'warning' })
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Administrators"
        description="University Admin accounts for UOL. Search, review activity, and suspend or reactivate access."
        actions={<Button icon={UserPlus} onClick={() => setInviting(true)}>Invite admin</Button>}
      />

      {pending > 0 && (
        <Callout
          tone="brand"
          icon={MailPlus}
          title={`${pending} invitation${pending === 1 ? ' is' : 's are'} still pending`}
          action={<Button size="sm" variant="secondary" to="/super-admin/invitations?status=pending">View invitations</Button>}
        >
          Invited people appear here only after they accept and set a password.
        </Callout>
      )}

      <Card>
        <div className="space-y-3 border-b border-line p-4">
          <Input icon={Search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or email" aria-label="Search administrators" type="search" />
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              value={status}
              onChange={(v) => update({ status: v === 'all' ? null : v })}
              options={[
                { value: 'all', label: 'All', count: counts.all },
                { value: 'active', label: 'Active', count: counts.active },
                { value: 'suspended', label: 'Suspended', count: counts.suspended },
              ]}
            />
            <div className="w-full sm:ml-auto sm:w-48">
              <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort administrators">
                <option value="name">Name A&ndash;Z</option>
                <option value="newest">Newest account</option>
                <option value="login">Recent sign-in</option>
              </Select>
            </div>
            {filtering && <Button variant="ghost" size="sm" onClick={clear}>Clear</Button>}
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={filtering ? Search : ShieldCheck}
            title={filtering ? (needle ? `No administrators match \u201c${q.trim()}\u201d` : 'No administrators with this status') : 'No University Admins yet'}
            body={filtering ? 'Try another name or email, or clear the filters.' : 'Invite the first University Admin to start running fairs.'}
            action={filtering ? <Button variant="secondary" onClick={clear}>Clear filters</Button> : <Button icon={UserPlus} onClick={() => setInviting(true)}>Invite admin</Button>}
          />
        ) : (
          <>
            <Table>
              <thead className="border-b border-line">
                <tr>
                  <th className={th}>Administrator</th>
                  <th className={th}>Status</th>
                  <th className={cx(th, 'hidden md:table-cell')}>Created</th>
                  <th className={cx(th, 'hidden lg:table-cell')}>Last sign-in</th>
                  <th className={cx(th, 'hidden xl:table-cell')}>Latest activity</th>
                  <th className={th}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visible.map((a) => {
                  const st = ADMIN_STATUS[a.status] || ADMIN_STATUS.active
                  const last = latestActivity(s, a.id)
                  return (
                    <tr key={a.id} onClick={() => update({ open: a.id })} className={cx('cursor-pointer transition-colors hover:bg-surface-muted', openId === a.id && 'bg-brand-50/60')}>
                      <td className={cx(td, 'w-full max-w-0')}>
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar name={a.name} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-ink-900">{a.name}</div>
                            <div className="truncate text-xs text-ink-400">{a.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className={td}><Badge tone={st.tone} dot>{st.label}</Badge></td>
                      <td className={cx(td, 'hidden whitespace-nowrap text-ink-600 md:table-cell')}>{a.createdAt ? fmtDate(a.createdAt, { year: 'numeric' }) : '\u2014'}</td>
                      <td className={cx(td, 'hidden whitespace-nowrap text-ink-600 lg:table-cell')}>{a.lastLoginAt ? timeAgo(a.lastLoginAt) : <span className="text-ink-400">Never</span>}</td>
                      <td className={cx(td, 'hidden max-w-[260px] xl:table-cell')}>
                        {last ? (
                          <div className="min-w-0">
                            <div className="truncate text-ink-700">{last.action}</div>
                            <div className="text-xs text-ink-400">{timeAgo(last.at)}</div>
                          </div>
                        ) : (
                          <span className="text-ink-400">None yet</span>
                        )}
                      </td>
                      <td className={cx(td, 'text-right')}>
                        <button
                          type="button"
                          onClick={(e) => (e.stopPropagation(), update({ open: a.id }))}
                          className="inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[13px] font-semibold text-brand-600 hover:bg-brand-50"
                          aria-label={`View ${a.name}`}
                        >
                          <span className="hidden sm:inline">View</span>
                          <ChevronRight className="size-4" />
                        </button>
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

      <AdminDetailDrawer s={s} admin={open} onClose={() => update({ open: null })} onSuspend={setSuspending} onReactivate={setReactivating} />
      {suspending && <SuspendAdminDialog key={suspending.id} admin={suspending} onlyActive={counts.active === 1 && suspending.status === 'active'} onClose={() => setSuspending(null)} />}
      {reactivating && (
        <ConfirmDialog
          open
          onClose={() => setReactivating(null)}
          onConfirm={() => reactivate(reactivating)}
          title={`Reactivate ${reactivating.name}?`}
          body="They can sign in and use the admin pages again. Sessions ended by the suspension stay signed out."
          confirmLabel="Reactivate"
          tone="success"
        />
      )}
      <InviteAdminModal s={s} open={inviting} onClose={() => setInviting(false)} onOpenInvitation={(id) => navigate(`/super-admin/invitations?status=all&open=${id}`)} />
    </div>
  )
}
