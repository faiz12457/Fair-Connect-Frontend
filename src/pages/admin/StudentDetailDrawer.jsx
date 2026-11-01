import { X, MailCheck, MailWarning, DoorOpen, Share2, CalendarClock } from "lucide-react"
import { Drawer, Avatar, Badge, Callout } from "@/components/ui"
import StudentProfileView from "@/components/domain/StudentProfileView"
import ResendButton from "@/components/shared/ResendButton"
import { adminResendVerification } from "@/lib/authApi"
import { completeness } from "@/lib/match"
import { fmtDate, fmtDateTime } from "@/lib/format"
import { isEmailVerified } from "@/store/store"

/** Read-only student record for Career Services. Academic details are self-reported. */
export default function StudentDetailDrawer({ s, student, user, onClose }) {
  return (
    <Drawer open={!!student} onClose={onClose} width={560} label="Student details">
      {student && <Body s={s} student={student} user={user} onClose={onClose} />}
    </Drawer>
  )
}

function Body({ s, student, user, onClose }) {
  const verified = isEmailVerified(user)
  const pct = completeness(student)
  const first = student.name.split(" ")[0]
  const activity = [
    [DoorOpen, "Check-ins", s.checkins.filter((c) => c.studentId === student.id).length],
    [Share2, "Profile shares", s.interactions.filter((i) => i.studentId === student.id).length],
    [CalendarClock, "Interviews", s.interviews.filter((i) => i.studentId === student.id).length],
  ]
  const rows = [
    ["University email", <span className="break-words">{student.email}</span>],
    ["Roll number", <span className="font-mono text-[13px]">{student.rollNo}</span>],
    ["Programme · Batch", `${student.department} · ${student.batch} · Semester ${student.semester}`],
    [
      "Phone",
      student.phone ? (
        <>
          {student.phone} <span className="text-xs text-ink-400">(Career Services only)</span>
        </>
      ) : (
        <span className="text-ink-400">Not added</span>
      ),
    ],
    ["Registered", fmtDate(student.createdAt)],
    [
      "Email verified",
      verified ? (
        user?.emailVerifiedAt ? fmtDateTime(user.emailVerifiedAt) : "Yes"
      ) : (
        <span className="font-semibold text-warning-700">Not yet</span>
      ),
    ],
    ["Onboarding", `${student.onboarded ? "Complete" : "Not finished"} · profile ${pct}%`],
    ["Account", user?.status === "suspended" ? <span className="font-semibold text-danger-700">Suspended</span> : "Active"],
  ]

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-4 border-b border-line px-6 py-5">
        <Avatar name={student.name} tint={student.tint} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-bold">{student.name}</h2>
          <div className="truncate text-[13px] text-ink-400">{student.email}</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {verified ? (
              <Badge tone="success" icon={MailCheck}>University email verified</Badge>
            ) : (
              <Badge tone="warning" icon={MailWarning}>Awaiting email</Badge>
            )}
            <Badge tone={student.onboarded ? "brand" : "gray"}>
              {student.onboarded ? "Profile complete" : "Onboarding not finished"}
            </Badge>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-2 grid size-8 shrink-0 place-items-center rounded-lg text-ink-400 hover:bg-surface-muted hover:text-ink-900"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="flex-1 space-y-6 overflow-y-auto p-6">
        {!verified && (
          <Callout tone="warning" icon={MailWarning} title={`${first} hasn\u2019t confirmed their university email yet`}>
            <p>They can&rsquo;t sign in until they open the verification link. Resending only proves email ownership &mdash; it doesn&rsquo;t approve anything.</p>
            <ResendButton
              email={student.email}
              size="sm"
              className="mt-3"
              send={() => adminResendVerification(student.id)}
              toastFor={(to) => ({ title: "Verification email resent", description: `Sent to ${to}.` })}
            />
          </Callout>
        )}

        <section>
          <SectionTitle>Registration</SectionTitle>
          <dl className="mt-2 divide-y divide-line text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[136px_1fr] gap-3 py-2.5">
                <dt className="text-ink-400">{k}</dt>
                <dd className="min-w-0 text-ink-900">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section>
          <SectionTitle>Fair activity</SectionTitle>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {activity.map(([Icon, label, n]) => (
              <div key={label} className="rounded-xl bg-surface-muted px-3 py-2.5 ring-1 ring-line ring-inset">
                <Icon className="size-4 text-ink-400" />
                <div className="mt-1.5 text-lg leading-none font-bold text-ink-900 tabular">{n}</div>
                <div className="mt-1 text-[11px] text-ink-400">{label}</div>
              </div>
            ))}
          </div>
        </section>

        <section>
          <SectionTitle>Profile (as recruiters see it)</SectionTitle>
          <div className="mt-3">
            {student.onboarded ? (
              <StudentProfileView student={student} emailVerified={verified} />
            ) : (
              <p className="rounded-xl border border-dashed border-line px-4 py-3 text-[13px] text-ink-400">
                {first} hasn&rsquo;t set up a profile yet. Recruiters can&rsquo;t receive it until onboarding is complete.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

function SectionTitle({ children }) {
  return <h3 className="text-xs font-semibold tracking-wide text-ink-400 uppercase">{children}</h3>
}
