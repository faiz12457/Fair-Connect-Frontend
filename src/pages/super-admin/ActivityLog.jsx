import { Fragment, useEffect, useState } from 'react'
import { Search, ScrollText, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { PageHeader, Card, Table, th, td, Badge, Button, Input, Select, EmptyState } from '@/components/ui'
import { AUDIT_CATEGORY, ROLE_LABEL } from '@/lib/adminInvites'
import { fmtDateTime, timeAgo, cx } from '@/lib/format'
import { useSuperAdmin, CATEGORY_ICON } from './common'

const PAGE_SIZE = 25
const RANGES = { any: null, day: 24 * 3600 * 1000, week: 7 * 24 * 3600 * 1000, month: 30 * 24 * 3600 * 1000 }
const DETAIL_LABEL = { expiresAt: 'Link expires', resendCount: 'Resend count', errorCode: 'Error code', channel: 'Delivery channel', invitationId: 'Invitation', method: 'Method' }
const fmtDetail = (k, v) => (k === 'expiresAt' ? fmtDateTime(v) : k === 'channel' && v === 'demo_inbox' ? 'Demo inbox (no real email)' : k === 'method' && v === 'demo_switch' ? 'Demo persona switch' : String(v))

/** Read-only, append-only record. Nothing on this page can edit or delete an entry. */
export default function ActivityLog() {
  const { s } = useSuperAdmin()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('all')
  const [outcome, setOutcome] = useState('all')
  const [actor, setActor] = useState('all')
  const [range, setRange] = useState('any')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(0)
  const [expanded, setExpanded] = useState(null)

  const actors = s.users.filter((u) => u.role === 'admin' || u.role === 'super_admin').sort((a, b) => a.name.localeCompare(b.name))
  const needle = q.trim().toLowerCase()
  const since = RANGES[range] ? Date.now() - RANGES[range] : null
  const filtered = s.audit
    .filter((a) => {
      const cat = a.category || 'operations'
      if (category !== 'all' && cat !== category) return false
      if (outcome !== 'all' && (a.outcome || 'success') !== outcome) return false
      if (actor === 'system' && a.actorRole !== 'system' && a.actorRole !== 'anonymous') return false
      if (actor !== 'all' && actor !== 'system' && a.actorId !== actor) return false
      if (since && new Date(a.at).getTime() < since) return false
      return !needle || `${a.actor} ${a.action} ${a.target} ${a.reason || ''}`.toLowerCase().includes(needle)
    })
    .sort((a, b) => (sort === 'newest' ? 1 : -1) * (new Date(b.at) - new Date(a.at)))
  useEffect(() => setPage(0), [needle, category, outcome, actor, range, sort])
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, pages - 1)
  const visible = filtered.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE)
  const filtering = !!needle || category !== 'all' || outcome !== 'all' || actor !== 'all' || range !== 'any'
  const clear = () => (setQ(''), setCategory('all'), setOutcome('all'), setActor('all'), setRange('any'))

  return (
    <div className="space-y-5">
      <PageHeader title="Activity log" description="Administrator management, sign-in events and fair operations across UOL FairConnect. Entries can't be edited or deleted." />

      <Card>
        <div className="space-y-3 border-b border-line p-4">
          <Input icon={Search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people, actions, targets or reasons" aria-label="Search activity" type="search" />
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
            <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
              <option value="all">All categories</option>
              {Object.entries(AUDIT_CATEGORY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </Select>
            <Select value={actor} onChange={(e) => setActor(e.target.value)} aria-label="Actor">
              <option value="all">Anyone</option>
              {actors.map((u) => <option key={u.id} value={u.id}>{u.name} ({ROLE_LABEL[u.role]})</option>)}
              <option value="system">System or unknown</option>
            </Select>
            <Select value={outcome} onChange={(e) => setOutcome(e.target.value)} aria-label="Outcome">
              <option value="all">Any outcome</option>
              <option value="success">Succeeded</option>
              <option value="failure">Failed</option>
            </Select>
            <Select value={range} onChange={(e) => setRange(e.target.value)} aria-label="Time range">
              <option value="any">Any time</option>
              <option value="day">Last 24 hours</option>
              <option value="week">Last 7 days</option>
              <option value="month">Last 30 days</option>
            </Select>
            <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </Select>
          </div>
          {filtering && (
            <div className="flex items-center justify-between gap-2 text-[13px] text-ink-400">
              <span className="tabular">{filtered.length} matching entr{filtered.length === 1 ? 'y' : 'ies'}</span>
              <Button variant="ghost" size="sm" onClick={clear}>Clear filters</Button>
            </div>
          )}
        </div>

        {filtered.length === 0 ? (
          <EmptyState icon={filtering ? Search : ScrollText} title={filtering ? 'No entries match these filters' : 'No activity recorded yet'} body={filtering ? 'Widen the time range or clear the filters.' : undefined} action={filtering && <Button variant="secondary" onClick={clear}>Clear filters</Button>} />
        ) : (
          <>
            <Table>
              <thead className="border-b border-line">
                <tr>
                  <th className={th}>When</th>
                  <th className={cx(th, 'hidden sm:table-cell')}>Who</th>
                  <th className={th}>Action</th>
                  <th className={cx(th, 'hidden md:table-cell')}>Category</th>
                  <th className={cx(th, 'hidden sm:table-cell')}>Outcome</th>
                  <th className={th}><span className="sr-only">Details</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visible.map((a) => {
                  const cat = AUDIT_CATEGORY[a.category] || AUDIT_CATEGORY.operations
                  const [Icon] = CATEGORY_ICON[a.category] || CATEGORY_ICON.operations
                  const isOpen = expanded === a.id
                  const failed = a.outcome === 'failure'
                  return (
                    <Fragment key={a.id}>
                      <tr onClick={() => setExpanded(isOpen ? null : a.id)} className={cx('cursor-pointer transition-colors hover:bg-surface-muted', isOpen && 'bg-surface-muted')}>
                        <td className={cx(td, 'whitespace-nowrap')}>
                          <div className="text-ink-700 tabular">{timeAgo(a.at)}</div>
                          <div className="hidden text-xs text-ink-400 lg:block">{fmtDateTime(a.at)}</div>
                        </td>
                        <td className={cx(td, 'hidden sm:table-cell')}>
                          <div className="font-semibold text-ink-900">{a.actor}</div>
                          <div className="text-xs text-ink-400">{ROLE_LABEL[a.actorRole] || 'System'}</div>
                        </td>
                        <td className={cx(td, 'w-full max-w-0')}>
                          <div className="flex min-w-0 items-center gap-2 text-ink-900">
                            <Icon className="size-4 shrink-0 text-ink-400" strokeWidth={1.75} />
                            <span className="min-w-0 font-medium">{a.action}</span>
                            {failed && (
                              <span className="sm:hidden">
                                <Badge tone="danger">Failed</Badge>
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 truncate text-xs text-ink-400 sm:hidden">
                            {a.actor}
                            {a.target ? ` \u00b7 ${a.target}` : ''}
                          </div>
                          {a.target && <div className="mt-0.5 hidden truncate text-xs text-ink-400 sm:block">{a.target}</div>}
                        </td>
                        <td className={cx(td, 'hidden md:table-cell')}><Badge tone={cat.tone}>{cat.label}</Badge></td>
                        <td className={cx(td, 'hidden sm:table-cell')}>{failed ? <Badge tone="danger" dot>Failed</Badge> : <Badge tone="success" dot>Succeeded</Badge>}</td>
                        <td className={cx(td, 'text-right')}>
                          <button type="button" aria-expanded={isOpen} aria-label={isOpen ? 'Hide details' : 'Show details'} className="grid size-8 place-items-center rounded-lg text-ink-400 hover:bg-surface-raised hover:text-ink-900">
                            <ChevronDown className={cx('size-4 transition-transform', isOpen && 'rotate-180')} />
                          </button>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-surface-muted">
                          <td colSpan={6} className="px-4 pb-4">
                            <dl className="grid gap-x-6 gap-y-2 rounded-xl bg-surface p-4 text-[13px] ring-1 ring-line ring-inset sm:grid-cols-2">
                              <Detail k="Time" v={fmtDateTime(a.at)} />
                              <Detail k="Actor" v={`${a.actor} \u00b7 ${ROLE_LABEL[a.actorRole] || 'System'}`} />
                              {a.target && <Detail k="Target" v={a.target} />}
                              <Detail k="Category" v={cat.label} />
                              <Detail k="Outcome" v={failed ? 'Failed' : 'Succeeded'} />
                              {a.code && <Detail k="Event code" v={<span className="font-mono text-xs">{a.code}</span>} />}
                              {a.reason && <Detail k="Reason" v={`\u201c${a.reason}\u201d`} wide />}
                              {Object.entries(a.details || {}).map(([k, v]) => <Detail key={k} k={DETAIL_LABEL[k] || k} v={fmtDetail(k, v)} />)}
                            </dl>
                          </td>
                        </tr>
                      )}
                    </Fragment>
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
    </div>
  )
}

function Detail({ k, v, wide }) {
  return (
    <div className={cx('min-w-0', wide && 'sm:col-span-2')}>
      <dt className="text-xs text-ink-400">{k}</dt>
      <dd className="break-words text-ink-900">{v}</dd>
    </div>
  )
}
