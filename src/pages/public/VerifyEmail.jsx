import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { useFormik } from 'formik'
import { MailCheck, CircleCheck, Clock, MailWarning, CircleX, LoaderCircle, Mail, Send } from 'lucide-react'
import AuthLayout from '@/components/shared/AuthLayout'
import ResendButton from '@/components/shared/ResendButton'
import { Button, Field, Input, IconTile, Callout } from '@/components/ui'
import { verifyEmail, resendVerification, markResent, rememberPendingEmail, pendingEmail, RESEND_MESSAGE, cooldownLeft } from '@/lib/authApi'
import { resendSchema } from '@/lib/schemas'
import { fieldError, inputProps } from '@/lib/form'
import { cx } from '@/lib/format'

export default function VerifyEmail() {
  const [params] = useSearchParams()
  const loc = useLocation()
  const token = params.get('token')
  return <AuthLayout>{token != null ? <TokenResult key={token} token={token} /> : <CheckInbox key={loc.key} />}</AuthLayout>
}

function CheckInbox() {
  const loc = useLocation()
  const email = loc.state?.email || pendingEmail()
  const registered = !!loc.state?.registered
  const [requested, setRequested] = useState(!!loc.state?.requested)
  return (
    <>
      <IconTile tone="brand" size="lg"><MailCheck className="size-5" /></IconTile>
      <h1 className="mt-5 text-[28px] font-bold">{registered ? 'Check your inbox' : requested ? 'Request received' : 'Verification link required'}</h1>
      <p className="mt-2 text-[15px] text-ink-600">
        {registered ? <>Registration successful. Please check <span className="font-semibold break-words text-ink-900">{email}</span> for your verification link. Links expire after 24 hours.</> : requested ? RESEND_MESSAGE : 'This page has no verification token. Open the full link from your email, or request a new link below.'}
      </p>
      {registered && email ? <ResendButton email={email} size="lg" className="mt-6 w-full" onSent={() => setRequested(true)} /> : <RequestLink className="mt-6" initialEmail={email} onSent={() => setRequested(true)} />}
      {registered && requested && <Callout className="mt-4" title="Request received">{RESEND_MESSAGE}</Callout>}
      <p className="mt-6 text-[13px] text-ink-400">Check your spam or junk folder. After requesting a replacement, open the newest email.</p>
      <p className="mt-5 text-center text-sm"><Link to="/login" state={{ email }} className="font-semibold text-brand-600">Back to sign in</Link></p>
    </>
  )
}

function RequestLink({ onSent, className, initialEmail = '' }) {
  const inFlight = useRef(false)
  const [tick, setTick] = useState(0)
  const formik = useFormik({
    initialValues: { email: initialEmail },
    validationSchema: resendSchema(),
    onSubmit: async ({ email }, helpers) => {
      const mail = email.trim().toLowerCase()
      if (inFlight.current || cooldownLeft(mail) > 0) return
      inFlight.current = true
      helpers.setStatus(null)
      try {
        const result = await resendVerification(mail)
        if (!result.ok) return helpers.setStatus({ ok: false, message: result.message })
        markResent(mail)
        rememberPendingEmail(mail)
        helpers.setStatus({ ok: true, message: RESEND_MESSAGE })
        onSent?.(mail)
      } catch {
        helpers.setStatus({ ok: false, message: 'Could not reach the server. Please try again.' })
      } finally { inFlight.current = false }
    },
  })
  const left = cooldownLeft(formik.values.email)
  useEffect(() => {
    if (!left) return
    const timer = setTimeout(() => setTick(tick + 1), 1000)
    return () => clearTimeout(timer)
  }, [left, tick])
  return (
    <form onSubmit={formik.handleSubmit} noValidate className={cx('space-y-3', className)}>
      {formik.status && <Callout tone={formik.status.ok ? 'success' : 'danger'} title={formik.status.message} />}
      <Field label="Email" htmlFor="resend-email" error={fieldError(formik, 'email')}>
        <Input {...inputProps(formik, 'email', 'resend-email')} type="email" icon={Mail} autoComplete="email" placeholder="name@student.uol.edu.pk" />
      </Field>
      <Button type="submit" size="lg" icon={Send} className="w-full" disabled={left > 0} loading={formik.isSubmitting}>{left > 0 ? 'Resend in ' + left + 's' : 'Send a new link'}</Button>
    </form>
  )
}

// ---------- /verify-email?token=… ----------
const RESULT = {
  verifying: { icon: LoaderCircle, tone: 'brand', title: 'Verifying your email\u2026', spin: true },
  ok: { icon: CircleCheck, tone: 'success', title: 'Email verified' },
  TOKEN_EXPIRED: { icon: Clock, tone: 'warning', title: 'This link has expired', body: 'Verification links work for 24 hours. Send yourself a new one.' },
  TOKEN_SUPERSEDED: { icon: MailWarning, tone: 'warning', title: 'A newer link was sent', body: 'Use the most recent email we sent you, or request another link.' },
  ALREADY_VERIFIED: { icon: CircleCheck, tone: 'brand', title: 'Your email is already verified', body: 'This email has already been verified. No further verification is needed.' },
  TOKEN_INVALID: { icon: CircleX, tone: 'danger', title: 'This link isn\u2019t valid', body: 'It may be incomplete or mistyped. Enter your email to get a new one.' },
}

function TokenResult({ token }) {
  const [result, setResult] = useState(null)
  const consumed = useRef(false)
  const inFlight = useRef(false)
  const run = async () => {
    if (inFlight.current) return
    inFlight.current = true
    setResult(null)
    try {
      const response = await verifyEmail(token)
      setResult(response)
      // Preserve router history state while removing the raw token. It stays only in
      // this component's memory so an uncertain network outcome can be retried.
      const url = new URL(window.location.href)
      if (url.searchParams.get('token') === token) {
        url.searchParams.delete('token')
        window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
      }
    } finally { inFlight.current = false }
  }
  useEffect(() => {
    if (consumed.current) return
    consumed.current = true
    void run()
  }, [token])

  const key = !result ? 'verifying' : result.ok ? 'ok' : RESULT[result.code] ? result.code : 'error'
  const r = RESULT[key] || { icon: CircleX, tone: 'danger', title: 'Verification could not be completed', body: result?.message }
  const Icon = r.icon
  const canResend = ['TOKEN_INVALID', 'TOKEN_EXPIRED', 'TOKEN_SUPERSEDED', 'error'].includes(key)
  return (
    <div role="status" aria-live="polite">
      <IconTile tone={r.tone} size="lg"><Icon className={cx('size-5', r.spin && 'animate-spin')} /></IconTile>
      <h1 className="mt-5 text-[28px] font-bold">{r.title}</h1>
      {key === 'ok' && <p className="mt-2 text-[15px] text-ink-600">Your email <span className="font-semibold break-words text-ink-900">{result.email}</span> is verified. You can now sign in.</p>}
      {r.body && <p className="mt-2 text-[15px] text-ink-600">{r.body}</p>}
      <div className="mt-8 space-y-3">
        {(result?.code === 'NETWORK' || result?.code === 'INVALID_RESPONSE' || result?.status >= 500) && <Button size="lg" className="w-full" onClick={run}>Retry verification</Button>}
        {canResend && <RequestLink initialEmail={result?.email || pendingEmail()} />}
        {key !== 'verifying' && <Button size="lg" variant="secondary" className="w-full" to={key === 'ok' ? '/login?verified=1' : '/login'} state={{ email: result?.email || pendingEmail() }}>Continue to sign in</Button>}
      </div>
    </div>
  )
}
