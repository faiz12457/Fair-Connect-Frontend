import { useEffect, useMemo, useState } from "react"
import { useSearchParams } from "react-router"
import { Search, Users, MailCheck, MailWarning, ClipboardCheck, ChevronRight, ChevronLeft, GraduationCap } from "lucide-react"
import {
  PageHeader,
  Card,
  Table,
  th,
  td,
  Avatar,
  Badge,
  Button,
  Input,
  Select,
  SegmentedControl,
  EmptyState,
  StatCard,
} from "@/components/ui"
import { isEmailVerified, userForStudent } from "@/store/store"
import { cx, fmtDate } from "@/lib/format"
import { useAdmin } from "./common"
import StudentDetailDrawer from "./StudentDetailDrawer"

const PROGRAMMES = ["BSCS", "BSSE", "BSAI", "BSIT", "BSDS"]
const PAGE_SIZE = 25

function registeredLabel(iso) {
  const d = new Date(iso)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) return "Today"
  return fmtDate(iso, { year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" })
}

/** Directory of everyone registered with a university email. Read-only except resending a verification link. */
export default function Students() {
  const { s } = useAdmin()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState("")
  const [programme, setProgramme] = useState("")
  const [status, setStatus] = useState("all")
  const [sort, setSort] = useState("newest")
  const [page, setPage] = useState(0)

  const all = useMemo(
    () =>
      s.students.map((student) => {
        const user = userForStudent(s, student.id)
        return { student, user, verified: isEmailVerified(user) }
      }),
    [s],
  )
  const verifiedCount = all.filter((r) => r.verified).length
  const awaitingCount = all.length - verifiedCount
  const completeCount = all.filter((r) => r.student.onboarded).length

  const needle = q.trim().toLowerCase()
  const filtered = all
    .filter(
      ({ student: st, verified }) =>
        (!needle || `${st.name} ${st.email} ${st.rollNo}`.toLowerCase().includes(needle)) &&
        (!programme || st.department === programme) &&
        (status === "all" || (status === "verified" ? verified : !verified)),
    )
    .sort((a, b) =>
      sort === "name"
        ? a.student.name.localeCompare(b.student.name)
        : new Date(b.student.createdAt) - new Date(a.student.createdAt) || a.student.name.localeCompare(b.student.name),
    )

  // Back to the first page whenever the result set changes shape.
  useEffect(() => setPage(0), [needle, programme, status, sort])
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, pages - 1)
  const visible = filtered.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE)
  const filtering = !!needle || !!programme || status !== "all"
  const clear = () => (setQ(""), setProgramme(""), setStatus("all"))

  const openId = params.get("open")
  const openRow = all.find((r) => r.student.id === openId)
  const openStudent = (id) => setParams({ open: id })
  const close = () => setParams({})

  return (
    <div className="space-y-5">
      <PageHeader
        title="Student directory"
        description="Everyone registered on FairConnect with a university email. Academic details are self-reported."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Registered" value={all.length} icon={Users} />
        <StatCard label="Email verified" value={verifiedCount} icon={MailCheck} tone="success" />
        <StatCard label="Awaiting email" value={awaitingCount} icon={MailWarning} tone="warning" />
        <StatCard label="Profiles complete" value={completeCount} icon={ClipboardCheck} tone="ai" />
      </div>

      <Card>
        <div className="space-y-3 border-b border-line p-4">
          <Input
            icon={Search}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name, university email or roll number"
            aria-label="Search students"
            type="search"
          />
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-full sm:w-44">
              <Select value={programme} onChange={(e) => setProgramme(e.target.value)} aria-label="Programme">
                <option value="">All programmes</option>
                {PROGRAMMES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </Select>
            </div>
            <SegmentedControl
              value={status}
              onChange={setStatus}
              options={[
                { value: "all", label: "All", count: all.length },
                { value: "verified", label: "Verified", count: verifiedCount },
                { value: "awaiting", label: "Awaiting", count: awaitingCount },
              ]}
            />
            <div className="w-full sm:ml-auto sm:w-40">
              <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
                <option value="newest">Newest first</option>
                <option value="name">Name A–Z</option>
              </Select>
            </div>
            {filtering && (
              <Button variant="ghost" size="sm" onClick={clear}>
                Clear
              </Button>
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={filtering ? Search : GraduationCap}
            title={filtering ? (needle ? `No students match \u201c${q.trim()}\u201d` : "No students match these filters") : "No students registered yet"}
            body={filtering ? "Try a different name, email or roll number, or clear the filters." : "Students appear here as soon as they sign up with a university email."}
            action={
              filtering && (
                <Button variant="secondary" onClick={clear}>
                  Clear filters
                </Button>
              )
            }
          />
        ) : (
          <>
            <Table>
              <thead className="border-b border-line">
                <tr>
                  <th className={th}>Student</th>
                  <th className={cx(th, "hidden md:table-cell")}>University email</th>
                  <th className={cx(th, "hidden sm:table-cell")}>Programme</th>
                  <th className={cx(th, "hidden lg:table-cell")}>Registered</th>
                  <th className={th}>Email</th>
                  <th className={th}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visible.map(({ student: st, verified }) => (
                  <tr
                    key={st.id}
                    onClick={() => openStudent(st.id)}
                    className={cx("cursor-pointer transition-colors hover:bg-surface-muted", openId === st.id && "bg-brand-50/60")}
                  >
                    <td className={td}>
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar name={st.name} tint={st.tint} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-ink-900">{st.name}</div>
                          <div className="truncate font-mono text-xs text-ink-400">{st.rollNo}</div>
                        </div>
                      </div>
                    </td>
                    <td className={cx(td, "hidden max-w-[260px] truncate text-ink-600 md:table-cell")}>{st.email}</td>
                    <td className={cx(td, "hidden whitespace-nowrap text-ink-600 sm:table-cell")}>
                      {st.department} <span className="text-ink-400">· {st.batch.replace(/^(Fall|Spring) 20/, (m, t) => `${t[0]}`)}</span>
                    </td>
                    <td className={cx(td, "hidden whitespace-nowrap text-ink-600 lg:table-cell")}>{registeredLabel(st.createdAt)}</td>
                    <td className={td}>
                      {verified ? (
                        <Badge tone="success" dot>
                          Verified
                        </Badge>
                      ) : (
                        <Badge tone="warning" dot>
                          Awaiting email
                        </Badge>
                      )}
                    </td>
                    <td className={cx(td, "text-right")}>
                      <button
                        type="button"
                        onClick={(e) => (e.stopPropagation(), openStudent(st.id))}
                        className="inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[13px] font-semibold text-brand-600 hover:bg-brand-50"
                        aria-label={`View ${st.name}`}
                      >
                        <span className="hidden sm:inline">View</span>
                        <ChevronRight className="size-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px] text-ink-400">
              <span className="tabular">
                Showing {current * PAGE_SIZE + 1}–{current * PAGE_SIZE + visible.length} of {filtered.length}
              </span>
              {pages > 1 && (
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" icon={ChevronLeft} disabled={current === 0} onClick={() => setPage(current - 1)}>
                    Previous
                  </Button>
                  <Button size="sm" variant="secondary" iconRight={ChevronRight} disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>
                    Next
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </Card>

      <StudentDetailDrawer s={s} student={openRow?.student} user={openRow?.user} onClose={close} />
    </div>
  )
}
