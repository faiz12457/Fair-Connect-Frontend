import { useEffect, useRef, useState } from 'react'
import { login, rememberPendingEmail } from '@/lib/authApi'
import { bootstrapAuth, logout, loginDestination } from '@/lib/session'
import { useFormik } from 'formik'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Mail, Lock, Eye, EyeOff } from 'lucide-react'
import AuthLayout from '@/components/shared/AuthLayout'
import ResendButton from '@/components/shared/ResendButton'
import { Button, Field, Input, Callout } from '@/components/ui'
import { useSession } from '@/store/store'
import { loginSchema } from '@/lib/schemas'
import { fieldError, inputProps } from '@/lib/form'

export default function Login() {
  const { user, bootstrap, connectionError, logoutError } = useSession()
  const submitting = useRef(false)
  const [showPassword, setShowPassword] = useState(false)
  const [params] = useSearchParams()
  const returnTo = params.get('returnTo')
  const justVerified = params.get('verified') === '1'
  const suspended = params.get('reason') === 'suspended'
  const expired = params.get('reason') === 'expired'
  const invited = params.get('invited') === '1'
  const loc = useLocation()
  const navigate = useNavigate()
  const finish = (user) => navigate(loginDestination(user, returnTo), { replace: true })
  const formik = useFormik({
    initialValues: { email: loc.state?.email || '', password: '' },
    validationSchema: loginSchema,
    onSubmit: async (values, helpers) => {
      if (submitting.current) return
      submitting.current = true
      helpers.setStatus(null)
      const email = values.email.trim().toLowerCase()
      try {
        const result = await login({ email, password: values.password })
        if (result.ok) {
          helpers.resetForm({ values: { email, password: '' } })
          finish(result.user)
        } else helpers.setStatus(result)
      } catch {
        helpers.setStatus({ ok: false, code: 'NETWORK', email, message: 'Unable to reach the server. Please try again.' })
      } finally {
        submitting.current = false
        helpers.setSubmitting(false)
      }
    },
  })
  useEffect(() => {
    if (user && bootstrap === 'ready' && !connectionError) navigate(loginDestination(user, returnTo), { replace: true })
  }, [user, bootstrap, connectionError, navigate, returnTo])
  const error = formik.status

  return (
    <AuthLayout>
      <h1 className="text-[28px] font-bold">Sign in</h1>
      <p className="mt-1.5 text-[15px] text-ink-600">{returnTo?.startsWith('/c/') ? 'Sign in to share your profile with this company.' : justVerified ? 'Your account is active.' : 'Welcome back to FairConnect.'}</p>
      {expired && !error && <div role="status"><Callout className="mt-5" title="Your session has expired">Please sign in again to continue.</Callout></div>}
      {suspended && !error && (
        <Callout tone="danger" className="mt-5" title="Your account has been suspended">
          You were signed out. Contact the FairConnect Super Admin if you think this is a mistake.
        </Callout>
      )}
      {invited && !error && (
        <Callout tone="success" className="mt-5" title="Administrator account created">
          Sign in with the password you just set.
        </Callout>
      )}
      {justVerified && !error && (
        <Callout tone="success" className="mt-5" title="Email verified">
          {returnTo === '/student/onboarding' ? 'Sign in to set up your profile.' : 'Sign in to continue.'}
        </Callout>
      )}

      {bootstrap === 'forbidden' && <Callout className="mt-5" tone="danger" title="Access denied">Your account does not have permission to access this resource.</Callout>}
      {connectionError && <Callout className="mt-5" title={connectionError}><Button onClick={() => bootstrapAuth({ retry: true })}>Retry connection</Button></Callout>}
      {logoutError && <Callout className="mt-5" tone="warning" title={logoutError.message}>{!logoutError.all && <Button onClick={() => logout()}>Retry server sign out</Button>}</Callout>}
      <form onSubmit={formik.handleSubmit} className="mt-6 space-y-4" noValidate aria-busy={formik.isSubmitting}>
        {error && error.code !== 'unverified' && <div role="alert"><Callout tone="danger" title={error.message} /></div>}
        {error?.code === 'unverified' && (
          <div role="alert"><Callout tone="warning" icon={Mail} title={error.message}>
            <p>Verify <span className="font-semibold wrap-break">{error.email}</span> before signing in. Open your verification email or request a replacement below.</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <ResendButton email={error.email} size="sm" />
              <Link className="font-semibold underline" to="/verify-email" state={{ email: error.email }}>Open check-your-inbox page</Link>
            </div>
          </Callout></div>
        )}
        <Field label="Email" htmlFor="email" error={fieldError(formik, 'email')}>
          <Input {...inputProps(formik, 'email')} type="email" icon={Mail} autoComplete="username" disabled={formik.isSubmitting} placeholder="you@student.uol.edu.pk" aria-invalid={Boolean((error && error.code !== 'unverified') || fieldError(formik, 'email'))} />
        </Field>
        <Field label="Password" htmlFor="pw" error={fieldError(formik, 'password')}>
          <div className="relative">
            <Input {...inputProps(formik, 'password', 'pw')} type={showPassword ? 'text' : 'password'} className="pr-12" icon={Lock} autoComplete="current-password" disabled={formik.isSubmitting} placeholder="••••••••" aria-invalid={Boolean((error && error.code !== 'unverified') || fieldError(formik, 'password'))} />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-controls="pw"
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-[10px] text-ink-400 hover:text-ink-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
            >
              {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
        </Field>
        <div className="flex justify-end"><Link to="/forgot-password" className="text-[13px] font-semibold text-brand-600">Forgot password?</Link></div>
        <Button type="submit" size="lg" className="w-full" loading={formik.isSubmitting}>Sign in</Button>
      </form>
      {error && error.code !== 'unverified' && error.code !== 'ACCOUNT_UNAVAILABLE' && (
        <p className="mt-4 text-sm text-ink-600">Need to verify your email? <Link to="/verify-email" state={{ email: error.email || formik.values.email.trim().toLowerCase(), recovery: true }} onClick={() => rememberPendingEmail(error.email || formik.values.email)} className="font-semibold text-brand-600">Request a verification link</Link></p>
      )}
      <p className="mt-6 text-center text-sm text-ink-600">New to FairConnect? <Link to="/register" className="font-semibold text-brand-600">Create an account</Link></p>
    </AuthLayout>
  )
}
