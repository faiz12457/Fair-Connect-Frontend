import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { useFormik } from 'formik'
import { MailCheck, CircleCheck, Clock, MailWarning, CircleX, LoaderCircle, Mail, Send } from 'lucide-react'
import AuthLayout from '@/components/shared/AuthLayout'
import ResendButton from '@/components/shared/ResendButton'
import { Button, Field, Input, IconTile } from '@/components/ui'
import { useStore } from '@/store/store'
import { useDispatch } from 'react-redux'
import { verifyEmailThunk, resendVerificationEmailThunk } from '@/redux/slices/studentAuth/studentAuthSlice'
import { markResent, rememberPendingEmail, pendingEmail } from '@/lib/verificationStorage'
import { resendSchema } from '@/lib/schemas'
import { fieldError, inputProps } from '@/lib/form'
import { cx } from '@/lib/format'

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
    </>
  )
}

/** Email input + "Send a new link" (fresh tab, invalid link). */
function RequestLink({ onSent, className, initialEmail = '' }) {
  const dispatch = useDispatch()
  const s = useStore()
  const navigate = useNavigate()
  const formik = useFormik({
    initialValues: { email: initialEmail },
    validationSchema: resendSchema(s.university.domains),
    onSubmit: async ({ email }, helpers) => {
      const mail = email.trim().toLowerCase()
      const result = await dispatch(resendVerificationEmailThunk({ email: mail }))
      if (resendVerificationEmailThunk.rejected.match(result)) {
        return helpers.setFieldError('email', result.error.message)
      }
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

// ---------- /verify-email?token=… ----------
const RESULT = {
  verifying: { icon: LoaderCircle, tone: 'brand', title: 'Verifying your email\u2026', spin: true },
  ok: { icon: CircleCheck, tone: 'success', title: 'Email verified' },
  TOKEN_EXPIRED: { icon: Clock, tone: 'warning', title: 'This link has expired', body: 'Verification links work for 24 hours. Send yourself a new one.' },
  TOKEN_SUPERSEDED: { icon: MailWarning, tone: 'warning', title: 'A newer link was sent', body: 'Use the most recent email we sent you, or request another link.' },
  ALREADY_VERIFIED: { icon: CircleCheck, tone: 'brand', title: 'Your email is already verified', body: 'This link has already been used. You can sign in.' },
  NETWORK: { icon: CircleX, tone: 'danger', title: 'Email verification failed', body: 'Please reopen the link to try again.' },
  TOKEN_INVALID: { icon: CircleX, tone: 'danger', title: 'This link isn\u2019t valid', body: 'It may be incomplete or mistyped. Enter your email to get a new one.' },
}

function TokenResult({ token }) {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const [result, setResult] = useState(null)
  // Consume the token exactly once (StrictMode double effects, re-renders).
  const consumed = useRef(null)
  useEffect(() => {
    if (consumed.current === token) return
    consumed.current = token
    dispatch(verifyEmailThunk({ token })).then(action => {
      if (verifyEmailThunk.fulfilled.match(action)) {
        setResult({ ...action.payload, key: 'ok' })
        return
      }
      const { message, code } = action.error
      const key = ['TOKEN_EXPIRED', 'TOKEN_SUPERSEDED', 'ALREADY_VERIFIED'].includes(message)
        ? message : code === '400' ? 'TOKEN_INVALID' : 'NETWORK'
      setResult({ key, email: pendingEmail() })
    })
  }, [dispatch, token])

  const key = result?.key || 'verifying'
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
        {email && (key === 'TOKEN_EXPIRED' || key === 'TOKEN_SUPERSEDED') && (
          <>
            <ResendButton email={email} size="lg" variant="primary" className="w-full" onSent={() => navigate('/verify-email', { state: { email } })} />
            <Button size="lg" variant="ghost" className="w-full" onClick={() => toLogin()}>Back to sign in</Button>
          </>
        )}
        {(key === 'TOKEN_INVALID' || key === 'NETWORK' || (!email && ['TOKEN_EXPIRED', 'TOKEN_SUPERSEDED'].includes(key))) && (
          <>
            <RequestLink />
            <Button size="lg" variant="ghost" className="w-full" to="/login">Back to sign in</Button>
          </>
        )}
      </div>
    </div>
  )
}
