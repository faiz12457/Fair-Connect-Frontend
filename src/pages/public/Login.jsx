import { DEMO_MODE } from '@/lib/config'
import FeatureUnavailable from './FeatureUnavailable'
import { useFormik } from 'formik'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Mail, Lock } from 'lucide-react'
import AuthLayout from '@/components/shared/AuthLayout'
import ResendButton from '@/components/shared/ResendButton'
import { Button, Field, Input, Callout, Avatar } from '@/components/ui'
import { actions, homeFor } from '@/store/store'
import { loginSchema } from '@/lib/schemas'
import { fieldError, inputProps } from '@/lib/form'

const DEMO = [
  ['Ayesha Rehman', 'Student', 'ayesha.rehman@student.uol.edu.pk'],
  ['Usman Khalid', 'Recruiter · Arbisoft', 'usman.khalid@arbisoft.com'],
  ['Sana Tariq', 'Admin · Career Services', 'sana.tariq@uol.edu.pk'],
  ['Dr. Ahmed Raza', 'Super Admin · Platform owner', 'ahmed.raza@uol.edu.pk'],
]

export default function Login() {
  return DEMO_MODE ? <DemoLogin /> : <FeatureUnavailable title="Sign-in is not available yet" description="You can register and verify your university email now. Sign-in and dashboard access will be available once account access is enabled." />
}

function DemoLogin() {
  const [params] = useSearchParams()
  const returnTo = params.get('returnTo')
  const justVerified = params.get('verified') === '1'
  const suspended = params.get('reason') === 'suspended'
  const invited = params.get('invited') === '1'
  const loc = useLocation()
  const navigate = useNavigate()
  const finish = (user) => {
    const ok = returnTo && (returnTo.startsWith('/c/') || returnTo.startsWith('/fair/') || returnTo === homeFor(user) || returnTo.startsWith(`${homeFor(user)}/`))
    navigate(ok ? returnTo : homeFor(user), { replace: true })
  }
  const formik = useFormik({
    initialValues: { email: loc.state?.email || '', password: '' },
    validationSchema: loginSchema,
    onSubmit: (values, helpers) => {
      const r = actions.login(values.email.trim(), values.password)
      if (r.ok) finish(r.user)
      else helpers.setStatus(r)
    },
  })
  const error = formik.status

  return (
    <AuthLayout>
      <h1 className="text-[28px] font-bold">Sign in</h1>
      <p className="mt-1.5 text-[15px] text-ink-600">{returnTo?.startsWith('/c/') ? 'Sign in to share your profile with this company.' : justVerified ? 'Your account is active.' : 'Welcome back to FairConnect.'}</p>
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

      <div className="mt-6">
        <div className="mb-2 text-xs font-semibold tracking-wide text-ink-400 uppercase">Demo accounts</div>
        <div className="grid gap-2">
          {DEMO.map(([n, r, em]) => (
            <button key={em} type="button" onClick={() => { const r = actions.login(em, 'demo1234'); r.ok ? finish(r.user) : formik.setStatus(r) }} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-left transition-colors hover:border-brand-300 hover:bg-brand-50/50">
              <Avatar name={n} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink-900">{n}</span>
                <span className="block text-xs text-ink-400">{r}</span>
              </span>
              <span className="text-xs font-semibold text-brand-600">Sign in</span>
            </button>
          ))}
        </div>
      </div>

      <div className="my-6 flex items-center gap-3 text-xs text-ink-400"><span className="h-px flex-1 bg-line" />or use email<span className="h-px flex-1 bg-line" /></div>

      <form onSubmit={formik.handleSubmit} className="space-y-4" noValidate>
        {error && error.code !== 'unverified' && <Callout tone="danger" title={error.message} />}
        {error?.code === 'unverified' && (
          <Callout tone="warning" icon={Mail} title={error.message}>
            <p>We sent a verification link to <span className="font-semibold break-words">{error.email}</span>. Open it to activate your account, then sign in.</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <ResendButton email={error.email} size="sm" />
              <Link className="font-semibold underline" to="/verify-email" state={{ email: error.email }}>Open check-your-inbox page</Link>
            </div>
          </Callout>
        )}
        <Field label="Email" htmlFor="email" error={fieldError(formik, 'email')}>
          <Input {...inputProps(formik, 'email')} type="email" icon={Mail} autoComplete="email" placeholder="you@student.uol.edu.pk" aria-invalid={Boolean((error && error.code !== 'unverified') || fieldError(formik, 'email'))} />
        </Field>
        <Field label="Password" htmlFor="pw" error={fieldError(formik, 'password')}>
          <Input {...inputProps(formik, 'password', 'pw')} type="password" icon={Lock} autoComplete="current-password" placeholder="••••••••" aria-invalid={Boolean((error && error.code !== 'unverified') || fieldError(formik, 'password'))} />
        </Field>
        <div className="flex justify-end"><Link to="/forgot-password" className="text-[13px] font-semibold text-brand-600">Forgot password?</Link></div>
        <Button type="submit" size="lg" className="w-full">Sign in</Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-600">New to FairConnect? <Link to="/register" className="font-semibold text-brand-600">Create an account</Link></p>
    </AuthLayout>
  )
}
