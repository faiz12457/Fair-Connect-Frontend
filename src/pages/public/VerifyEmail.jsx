import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { useFormik } from 'formik'
import { MailCheck, CircleCheck, Clock, MailWarning, CircleX, LoaderCircle, Mail, Inbox, ExternalLink, TimerOff, Send } from 'lucide-react'
import AuthLayout from '@/components/shared/AuthLayout'
import ResendButton from '@/components/shared/ResendButton'
import { Button, Field, Input, IconTile, Badge } from '@/components/ui'
import { actions, useStore } from '@/store/store'
import { AUTH_MODE, verifyEmail, resendVerification, markResent, rememberPendingEmail, pendingEmail } from '@/lib/authApi'
import { resendSchema } from '@/lib/schemas'
import { fieldError, inputProps } from '@/lib/form'
import { timeAgo, cx } from '@/lib/format'

export default function VerifyEmail() {
  const [params] = useSearchParams()
  const token = params.get('token')
  return <AuthLayout>{token != null ? <TokenResult key={token} token={token} /> : <CheckInbox />}</AuthLayout>
}

// ---------- "Check your inbox" (no token) ----------
function CheckInbox() {
  const loc = useLocation()
  const [email, setEmail] = useState(() => loc.state?.email || pendingEmail())
  useEffect(() => {
    if (loc.state?.email) {
      setEmail(loc.state.email)
      rememberPendingEmail(loc.state.email)
    }
  }, [loc.state?.email])

  if (!email)
    return (
      <>
        <IconTile tone="brand" size="lg"><Mail className="size-5" /></IconTile>
        <h1 className="mt-5 text-[28px] font-bold">Verify your email</h1>
        <p className="mt-2 text-[15px] text-ink-600">Enter the email you registered with and we&rsquo;ll send a new verification link.</p>
        <RequestLink className="mt-6" onSent={setEmail} />
        <p className="mt-6 text-center text-sm text-ink-600"><Link to="/login" className="font-semibold text-brand-600">Back to sign in</Link></p>
      </>
    )

  return (
    <>
      <IconTile tone="brand" size="lg"><MailCheck className="size-5" /></IconTile>
      <h1 className="mt-5 text-[28px] font-bold">Check your inbox</h1>
      <p className="mt-2 text-[15px] text-ink-600">
        We sent a verification link to <span className="font-semibold break-words text-ink-900">{email}</span>. Open it within 24 hours to activate your account.
      </p>
      <div className="mt-8 space-y-3">
        <ResendButton email={email} size="lg" className="w-full" />
      </div>
      <p className="mt-5 text-center text-[13px] text-ink-600">
        Wrong address? <Link to="/register" className="font-semibold text-brand-600">Create the account again</Link> · <Link to="/login" state={{ email }} className="font-semibold text-brand-600">Back to sign in</Link>
      </p>
      <p className="mt-6 text-[13px] text-ink-400">Didn&rsquo;t get it? Check your spam or junk folder, and make sure the address is your university email.</p>
      {AUTH_MODE === 'demo' && <DemoInbox email={email} />}
    </>
  )
}

/** Email input + "Send a new link" (fresh tab, invalid link). */
function RequestLink({ onSent, className, initialEmail = '' }) {
  const s = useStore()
  const navigate = useNavigate()
  const formik = useFormik({
    initialValues: { email: initialEmail },
    validationSchema: resendSchema(s.university.domains),
    onSubmit: async ({ email }) => {
      const mail = email.trim().toLowerCase()
      await resendVerification(mail)
      markResent(mail)
      rememberPendingEmail(mail)
      if (onSent) onSent(mail)
      else navigate('/verify-email', { state: { email: mail } })
    },
  })
  return (
    <form onSubmit={formik.handleSubmit} noValidate className={cx('space-y-3', className)}>
      <Field label="University email" htmlFor="resend-email" error={fieldError(formik, 'email')}>
        <Input {...inputProps(formik, 'email', 'resend-email')} type="email" icon={Mail} autoComplete="email" placeholder="name@student.uol.edu.pk" />
      </Field>
      <Button type="submit" size="lg" icon={Send} className="w-full" loading={formik.isSubmitting}>Send a new link</Button>
    </form>
  )
}

// ---------- Prototype-only inbox (stands in for the email provider) ----------
function DemoInbox({ email }) {
  const s = useStore()
  const navigate = useNavigate()
  const mails = s.emailOutbox.filter((m) => m.to.toLowerCase() === email.toLowerCase()).slice(0, 4)
  const tokenState = (token) => {
    const t = s.emailTokens.find((x) => x.token === token)
    if (!t) return null
    if (t.usedAt) return ['Used', 'gray']
    if (t.supersededAt) return ['Superseded', 'warning']
    if (new Date(t.expiresAt).getTime() <= Date.now()) return ['Expired', 'danger']
    return ['Active', 'success']
  }
  return (
    <section aria-label="Demo inbox" className="mt-8 rounded-2xl border border-dashed border-ink-300 p-4">
      <div className="flex items-center gap-2 text-[13px] font-semibold text-ink-900">
        <Inbox className="size-4 text-brand-600" /> Demo inbox <span className="font-medium text-ink-400">· prototype only</span>
      </div>
      <p className="mt-1 text-xs text-ink-400">No real email is sent in this prototype. In production the backend delivers this message.</p>
      {mails.length === 0 ? (
        <p className="mt-3 rounded-xl bg-surface-muted px-3 py-2.5 text-[13px] text-ink-600">No messages for this address. If it isn&rsquo;t registered, nothing is sent.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {mails.map((m, i) => {
            const st = m.kind === 'verify' ? tokenState(m.token) : null
            return (
              <li key={m.id} className={cx('rounded-xl px-3 py-2.5 ring-1 ring-line ring-inset', i === 0 ? 'bg-surface-muted' : 'opacity-80')}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-semibold text-ink-900">{m.subject}</div>
                    <div className="text-xs text-ink-400">{timeAgo(m.at)}{i === 0 && mails.length > 1 ? ' · newest' : ''}</div>
                  </div>
                  {st && <Badge tone={st[1]} dot>{st[0]}</Badge>}
                </div>
                {m.kind === 'verify' && st && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <Button size="sm" variant={st[0] === 'Active' ? 'primary' : 'secondary'} icon={ExternalLink} onClick={() => navigate(m.link)}>Open verification link</Button>
                    {st[0] === 'Active' && (
                      <Button size="sm" variant="secondary" icon={TimerOff} onClick={() => (actions.demoExpireToken(m.token), navigate(m.link))}>Simulate expired link</Button>
                    )}
                  </div>
                )}
                {m.kind === 'account_exists' && (
                  <div className="mt-2 text-xs text-ink-600">
                    &ldquo;Someone tried to create an account with this email. If it was you, <Link to="/login" state={{ email: m.to }} className="font-semibold text-brand-600">sign in</Link> or <Link to="/forgot-password" className="font-semibold text-brand-600">reset your password</Link>.&rdquo;
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

// ---------- /verify-email?token=… ----------
const RESULT = {
  verifying: { icon: LoaderCircle, tone: 'brand', title: 'Verifying your email\u2026', spin: true },
  ok: { icon: CircleCheck, tone: 'success', title: 'Email verified' },
  TOKEN_EXPIRED: { icon: Clock, tone: 'warning', title: 'This link has expired', body: 'Verification links work for 24 hours. Send yourself a new one.' },
  TOKEN_SUPERSEDED: { icon: MailWarning, tone: 'warning', title: 'A newer link was sent', body: 'Use the most recent email we sent you, or request another link.' },
  ALREADY_VERIFIED: { icon: CircleCheck, tone: 'brand', title: 'Your email is already verified', body: 'This link has already been used. You can sign in.' },
  TOKEN_INVALID: { icon: CircleX, tone: 'danger', title: 'This link isn\u2019t valid', body: 'It may be incomplete or mistyped. Enter your email to get a new one.' },
}

function TokenResult({ token }) {
  const navigate = useNavigate()
  const [result, setResult] = useState(null)
  // Consume the token exactly once (StrictMode double effects, re-renders).
  const consumed = useRef(null)
  useEffect(() => {
    if (consumed.current === token) return
    consumed.current = token
    verifyEmail(token).then(setResult)
  }, [token])

  const key = !result ? 'verifying' : result.ok ? 'ok' : RESULT[result.code] ? result.code : 'TOKEN_INVALID'
  const r = RESULT[key]
  const Icon = r.icon
  const email = result?.email
  const toLogin = (extra = '') => navigate(`/login${extra}`, { state: { email } })

  return (
    <div role="status" aria-live="polite">
      <IconTile tone={r.tone} size="lg"><Icon className={cx('size-5', r.spin && 'animate-spin')} /></IconTile>
      <h1 className="mt-5 text-[28px] font-bold">{r.title}</h1>
      {key === 'ok' && (
        <p className="mt-2 text-[15px] text-ink-600">
          Your {result.role === 'student' ? 'university' : 'work'} email <span className="font-semibold break-words text-ink-900">{email}</span> is confirmed and your account is active.
        </p>
      )}
      {r.body && <p className="mt-2 text-[15px] text-ink-600">{r.body}</p>}

      <div className="mt-8 space-y-3">
        {key === 'ok' && (
          <Button size="lg" className="w-full" onClick={() => toLogin(`?verified=1${result.role === 'student' ? '&returnTo=/student/onboarding' : ''}`)}>
            Continue to sign in
          </Button>
        )}
        {key === 'ALREADY_VERIFIED' && <Button size="lg" className="w-full" onClick={() => toLogin()}>Sign in</Button>}
        {(key === 'TOKEN_EXPIRED' || key === 'TOKEN_SUPERSEDED') && (
          <>
            <ResendButton email={email} size="lg" variant="primary" className="w-full" onSent={() => navigate('/verify-email', { state: { email } })} />
            <Button size="lg" variant="ghost" className="w-full" onClick={() => toLogin()}>Back to sign in</Button>
          </>
        )}
        {key === 'TOKEN_INVALID' && (
          <>
            <RequestLink />
            <Button size="lg" variant="ghost" className="w-full" to="/login">Back to sign in</Button>
          </>
        )}
      </div>
    </div>
  )
}
