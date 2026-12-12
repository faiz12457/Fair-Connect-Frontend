import { useState } from 'react'
import { useFormik } from 'formik'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useDispatch } from 'react-redux'
import { forgotPasswordThunk, resetPasswordThunk } from '@/redux/slices/studentAuth/studentAuthSlice'
import { toast } from '@/store/store'
import { Mail, Lock } from 'lucide-react'
import AuthLayout from '@/components/shared/AuthLayout'
import { Button, Field, Input, Callout } from '@/components/ui'
import { forgotSchema } from '@/lib/schemas'
import { fieldError, inputProps } from '@/lib/form'

export default function ForgotPassword({ reset = false }) {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [sent, setSent] = useState(false)
  const formik = useFormik({
    initialValues: { email: '', password: '' },
    validationSchema: reset ? undefined : forgotSchema,
    onSubmit: async ({ email, password }, helpers) => {
      try {
        if (reset) {
          const token = params.get('token')
          if (!token) return helpers.setFieldError('password', 'Open the latest password reset link from your email.')
          if (password.length < 8 || new TextEncoder().encode(password).length > 72) {
            return helpers.setFieldError('password', 'Use at least 8 characters and at most 72 bytes.')
          }
          await dispatch(resetPasswordThunk({ token, password })).unwrap()
          toast({ title: 'Password updated', tone: 'success' })
          navigate('/login', { replace: true })
        } else {
          await dispatch(forgotPasswordThunk({ email: email.trim() })).unwrap()
          setSent(true)
        }
      } catch (error) {
        helpers.setFieldError(reset ? 'password' : 'email', error.message)
      }
    },
  })
  const email = formik.values.email
  return (
    <AuthLayout>
      <h1 className="text-[28px] font-bold">Reset password</h1>
      <p className="mt-1.5 text-[15px] text-ink-600">{reset ? 'Enter your new password.' : "Enter your account email and we'll send a reset link."}</p>
      {sent ? (
        <Callout tone="success" title="Reset link sent" className="mt-6">If an account exists for {email}, you'll get an email in a minute.</Callout>
      ) : (
        <form onSubmit={formik.handleSubmit} noValidate className="mt-6 space-y-4">
          {reset ? (
            <Field label="New password" htmlFor="fp" error={fieldError(formik, 'password')}><Input {...inputProps(formik, 'password', 'fp')} type="password" icon={Lock} autoComplete="new-password" /></Field>
          ) : (
            <Field label="Email" htmlFor="fe" error={fieldError(formik, 'email')}><Input {...inputProps(formik, 'email', 'fe')} type="email" icon={Mail} /></Field>
          )}
          <Button type="submit" size="lg" disabled={formik.isSubmitting} className="w-full">{reset ? 'Reset password' : 'Send reset link'}</Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm"><Link to="/login" className="font-semibold text-brand-600">Back to sign in</Link></p>
    </AuthLayout>
  )
}
