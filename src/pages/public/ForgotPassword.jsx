import { useEffect, useRef, useState } from 'react'
import { useFormik } from 'formik'
import { Link } from 'react-router'
import { Mail } from 'lucide-react'
import AuthLayout from '@/components/shared/AuthLayout'
import { Button, Field, Input, Callout } from '@/components/ui'
import { forgotSchema } from '@/lib/schemas'
import { fieldError, inputProps } from '@/lib/form'
import { forgotPassword, PASSWORD_RESET_MESSAGE } from '@/lib/authApi'

export default function ForgotPassword() {
  const [sent, setSent] = useState(false)
  const submitting = useRef(false)
  const [resendAt, setResendAt] = useState(0)
  const [remaining, setRemaining] = useState(0)
  useEffect(() => {
    if (!resendAt) return
    const tick = () => setRemaining(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)))
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [resendAt])
  const formik = useFormik({
    initialValues: { email: '' }, validationSchema: forgotSchema,
    onSubmit: async (values, helpers) => {
      if (submitting.current || Date.now() < resendAt) return
      submitting.current = true
      helpers.setStatus(null)
      try {
        const result = await forgotPassword(values.email)
        if (result.ok) {
          setSent(true)
          setRemaining(60)
          setResendAt(Date.now() + 60000)
        } else helpers.setStatus(result.message)
      } catch {
        helpers.setStatus('We could not request a reset link. Please try again.')
      } finally {
        submitting.current = false
        helpers.setSubmitting(false)
      }
    },
  })
  return (
    <AuthLayout>
      <h1 className="text-[28px] font-bold">Reset password</h1>
      <p className="mt-1.5 text-[15px] text-ink-600">Enter your account email and we'll send a reset link.</p>
      <div aria-live="polite">
        {sent && <Callout tone="success" title="Request received" className="mt-6">{PASSWORD_RESET_MESSAGE}<p className="mt-2">Check your spam folder too. Links expire after 15 minutes; requesting a new link replaces the previous one.</p></Callout>}
        {formik.status && <Callout tone="danger" title={formik.status} className="mt-4" />}
      </div>
        <form onSubmit={formik.handleSubmit} noValidate className="mt-6 space-y-4" aria-busy={formik.isSubmitting}>
          <Field label="Email" htmlFor="fe" error={fieldError(formik, 'email')}><Input {...inputProps(formik, 'email', 'fe')} type="email" autoComplete="email" icon={Mail} disabled={formik.isSubmitting} /></Field>
          <Button type="submit" size="lg" className="w-full" loading={formik.isSubmitting} disabled={remaining > 0}>{formik.isSubmitting ? 'Sending…' : remaining > 0 ? `Send another link in ${remaining}s` : sent ? 'Send another link' : 'Send reset link'}</Button>
        </form>
      <p className="mt-6 text-center text-sm"><Link to="/login" className="font-semibold text-brand-600">Back to sign in</Link></p>
    </AuthLayout>
  )
}
