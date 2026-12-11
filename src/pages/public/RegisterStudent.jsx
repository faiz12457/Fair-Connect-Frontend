import { useRef, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useFormik } from 'formik'
import { Link, useNavigate } from 'react-router'
import AuthLayout from '@/components/shared/AuthLayout'
import { Button, Field, Input, Select, Checkbox, Callout } from '@/components/ui'
import { useStore } from '@/store/store'
import { registerStudent, rememberPendingEmail } from '@/lib/authApi'
import { studentRegisterSchema } from '@/lib/schemas'
import { boolProps, fieldError, inputProps } from '@/lib/form'

export default function RegisterStudent() {
  const submitting = useRef(false)
  const [showPassword, setShowPassword] = useState(false)
  const s = useStore()
  const navigate = useNavigate()
  const formik = useFormik({
    initialValues: { name: '', email: '', rollNo: '', department: 'BSCS', password: '', agree: false },
    validationSchema: studentRegisterSchema(s.university.domains),
    onSubmit: async (f, helpers) => {
      if (submitting.current) return
      submitting.current = true
      helpers.setStatus(null)
      let r
      try { r = await registerStudent(f) } finally { submitting.current = false }
      if (!r.ok) {
        if (r.code === 'domain') return helpers.setFieldError('email', r.message)
        if (r.code === 'roll_taken') return helpers.setFieldError('rollNo', r.message)
        return helpers.setStatus(r.message || 'Something went wrong. Try again.')
      }
      rememberPendingEmail(r.email)
      navigate('/verify-email', { state: { email: r.email, registered: true } })
    },
  })
  const errors = { name: fieldError(formik, 'name'), email: fieldError(formik, 'email'), rollNo: fieldError(formik, 'rollNo'), password: fieldError(formik, 'password'), agree: fieldError(formik, 'agree') }

  return (
    <AuthLayout aside={{ title: 'One profile for every stall.', points: ['Sign up with your @uol.edu.pk email', 'Confirm your university email with one click', 'Decide what recruiters can see — CGPA can be hidden'] }}>
      <Link to="/register" className="text-[13px] font-semibold text-ink-400 hover:text-ink-700">← Back</Link>
      <h1 className="mt-3 text-[28px] font-bold">Student sign-up</h1>
      <p className="mt-1.5 text-[15px] text-ink-600">{s.university.name}</p>
      <form onSubmit={formik.handleSubmit} noValidate className="mt-6 space-y-4">
        {formik.status && <Callout tone="danger" title={formik.status}>
          <Link to="/verify-email" state={{ email: formik.values.email.trim().toLowerCase(), recovery: true }} className="font-semibold underline">Already submitted? Request a verification link</Link>
        </Callout>}
        <Field label="Full name" error={errors.name} htmlFor="n"><Input {...inputProps(formik, 'name', 'n')} autoComplete="name" placeholder="Ayesha Rehman" /></Field>
        <Field label="University email" error={errors.email} hint="We’ll email a link to confirm you own this address." htmlFor="e"><Input {...inputProps(formik, 'email', 'e')} type="email" autoComplete="email" placeholder="name@student.uol.edu.pk" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Roll number" error={errors.rollNo} htmlFor="r"><Input {...inputProps(formik, 'rollNo', 'r')} placeholder="BSCS-F21-118" /></Field>
          <Field label="Programme" htmlFor="d" error={fieldError(formik, 'department')}>
            <Select {...inputProps(formik, 'department', 'd')}>{['BSCS', 'BSSE', 'BSAI', 'BSIT', 'BSDS'].map((d) => <option key={d}>{d}</option>)}</Select>
          </Field>
        </div>
        <Field label="Password" error={errors.password} htmlFor="p">
          <div className="relative">
            <Input {...inputProps(formik, 'password', 'p')} type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="At least 8 characters" className="pr-12" />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-controls="p"
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-[10px] text-ink-400 hover:text-ink-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
            >
              {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
        </Field>
        <Field error={errors.agree}><Checkbox {...boolProps(formik, 'agree')} label="I agree to the FairConnect terms and understand a verification link will be sent to my university email." /></Field>
        <Button type="submit" size="lg" className="w-full" loading={formik.isSubmitting}>Create account</Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-600">Already registered? <Link to="/login" className="font-semibold text-brand-600">Sign in</Link></p>
    </AuthLayout>
  )
}
