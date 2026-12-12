import { useFormik } from 'formik'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Mail, Lock } from 'lucide-react'
import AuthLayout from '@/components/shared/AuthLayout'
import ResendButton from '@/components/shared/ResendButton'
import { Button, Field, Input, Callout } from '@/components/ui'
import { useDispatch } from 'react-redux'
import { loginThunk, resetLoginUser } from '@/redux/slices/studentAuth/studentAuthSlice'
import { loadStudent } from '@/redux/slices/student/studentSlice'
import { homeFor } from '@/store/store'
import { loginSchema } from '@/lib/schemas'
import { fieldError, inputProps } from '@/lib/form'

export default function Login() {
  const dispatch = useDispatch()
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
    onSubmit: async (values, helpers) => {
      helpers.setStatus(null)
      const email = values.email.trim().toLowerCase()
      const result = await dispatch(loginThunk({ email, password: values.password }))
      if (loginThunk.rejected.match(result)) {
        const { code, message } = result.error
        const unverified = code === '403' && /verify your email|unverified/i.test(message)
        return helpers.setStatus({ code: unverified ? 'unverified' : code, message, email })
      }

      const { user } = result.payload
      if (user.role === 'student') {
        try {
          await dispatch(loadStudent())
        } catch (error) {
          localStorage.removeItem('accessToken')
          dispatch(resetLoginUser())
          return helpers.setStatus({ message: error.message })
        }
      }
      finish(user)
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

      <form onSubmit={formik.handleSubmit} className="mt-6 space-y-4" noValidate>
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
        <Button type="submit" disabled={formik.isSubmitting} size="lg" className="w-full">Sign in</Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-600">New to FairConnect? <Link to="/register" className="font-semibold text-brand-600">Create an account</Link></p>
    </AuthLayout>
  )
}
