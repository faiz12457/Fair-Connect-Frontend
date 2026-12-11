import { useRef, useState } from 'react'
import { useFormik } from 'formik'
import { Link, useSearchParams } from 'react-router'
import { Eye, EyeOff, Lock } from 'lucide-react'
import AuthLayout from '@/components/shared/AuthLayout'
import { Button, Callout, Field, Input } from '@/components/ui'
import { resetPassword } from '@/lib/authApi'
import { resetPasswordSchema } from '@/lib/schemas'
import { fieldError, inputProps } from '@/lib/form'
import { actions } from '@/store/store'

export default function ResetPassword() {
  const [params, setParams] = useSearchParams()
  const tokens = params.getAll('token')
  const token = tokens.length === 1 && /^[a-f0-9]{64}$/.test(tokens[0]) ? tokens[0] : null
  const [success, setSuccess] = useState(false)
  const [visible, setVisible] = useState({ password: false, confirmPassword: false })
  const submitting = useRef(false)
  const formik = useFormik({
    initialValues: { password: '', confirmPassword: '' },
    validationSchema: resetPasswordSchema,
    onSubmit: async ({ password }, helpers) => {
      if (!token || submitting.current) return
      submitting.current = true
      helpers.setStatus(null)
      try {
        const result = await resetPassword({ token, password })
        if (result.ok) {
          helpers.resetForm()
          actions.logout()
          setSuccess(true)
          setParams({}, { replace: true })
        } else helpers.setStatus(result)
      } catch {
        helpers.setStatus({ message: 'We could not reset your password. Try again, or request a new link.' })
      } finally {
        submitting.current = false
        helpers.setSubmitting(false)
      }
    },
  })
  const invalid = !token || formik.status?.code === 'TOKEN_INVALID'
  return (
    <AuthLayout>
      <h1 className="text-[28px] font-bold">Reset password</h1>
      <div aria-live="polite" className="mt-5">
        {success ? <Callout tone="success" title="Password reset successful. Please log in." />
          : invalid ? <Callout tone="danger" title="Invalid or expired password reset link." />
            : formik.status && <Callout tone="danger" title={formik.status.message} />}
      </div>
      {!success && !invalid && <>
        <p className="mt-2 text-sm text-ink-600">Use at least 8 characters and no more than 72 UTF-8 bytes.</p>
        <form onSubmit={formik.handleSubmit} noValidate aria-busy={formik.isSubmitting} className="mt-6 space-y-4">
          {[['password', 'New password'], ['confirmPassword', 'Confirm password']].map(([name, label]) => (
            <Field key={name} label={label} htmlFor={name} error={fieldError(formik, name)}>
              <div className="relative">
                <Input {...inputProps(formik, name)} type={visible[name] ? 'text' : 'password'} className="pr-12" autoComplete="new-password" icon={Lock} disabled={formik.isSubmitting} />
                <button
                  type="button"
                  onClick={() => setVisible((current) => ({ ...current, [name]: !current[name] }))}
                  aria-label={`${visible[name] ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
                  aria-controls={name}
                  aria-pressed={visible[name]}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-[10px] text-ink-400 hover:text-ink-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
                >
                  {visible[name] ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>
            </Field>
          ))}
          <Button type="submit" size="lg" className="w-full" loading={formik.isSubmitting}>{formik.isSubmitting ? 'Resetting…' : 'Reset password'}</Button>
        </form>
      </>}
      {!success && <p className="mt-6 text-center text-sm"><Link to="/forgot-password" className="font-semibold text-brand-600">Request a new link</Link></p>}
      <p className="mt-6 text-center text-sm"><Link to="/login" className="font-semibold text-brand-600">Back to sign in</Link></p>
    </AuthLayout>
  )
}
