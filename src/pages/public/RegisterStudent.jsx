import { useFormik } from 'formik'
import { Link, useNavigate } from 'react-router'
import AuthLayout from '@/components/shared/AuthLayout'
import { Button, Field, Input, Select, Checkbox, Callout } from '@/components/ui'
import { useStore } from '@/store/store'
import { useDispatch } from 'react-redux'
import { registerUserThunk } from '@/redux/slices/studentAuth/studentAuthSlice'
import { studentRegisterSchema } from '@/lib/schemas'
import { boolProps, fieldError, inputProps } from '@/lib/form'

export default function RegisterStudent() {
  const dispatch = useDispatch()
  const s = useStore()
  const navigate = useNavigate()
  const formik = useFormik({
    initialValues: { name: '', email: '', rollNo: '', department: 'BSCS', password: '', agree: false },
    validationSchema: studentRegisterSchema(s.university.domains),
    onSubmit: async (f, helpers) => {
      helpers.setStatus(null)
      const result = await dispatch(registerUserThunk({
        ...f,
        name: f.name.trim(),
        email: f.email.trim().toLowerCase(),
        rollNo: f.rollNo.trim().toUpperCase(),
      }))
      if (registerUserThunk.rejected.match(result)) {
        const { code, message } = result.error
        if (code === '409' && /account with this email/i.test(message)) return helpers.setFieldError('email', message)
        if (code === '409' && /this roll number/i.test(message)) return helpers.setFieldError('rollNo', message)
        return helpers.setStatus(message || 'Something went wrong. Try again.')
      }
      navigate('/verify-email', { state: { email: result.payload.email } })
    },
  })
  const errors = { name: fieldError(formik, 'name'), email: fieldError(formik, 'email'), rollNo: fieldError(formik, 'rollNo'), password: fieldError(formik, 'password'), agree: fieldError(formik, 'agree') }

  return (
    <AuthLayout aside={{ title: 'One profile for every stall.', points: ['Sign up with your @uol.edu.pk email', 'Confirm your university email with one click', 'Decide what recruiters can see — CGPA can be hidden'] }}>
      <Link to="/register" className="text-[13px] font-semibold text-ink-400 hover:text-ink-700">← Back</Link>
      <h1 className="mt-3 text-[28px] font-bold">Student sign-up</h1>
      <p className="mt-1.5 text-[15px] text-ink-600">{s.university.name}</p>
      <form onSubmit={formik.handleSubmit} noValidate className="mt-6 space-y-4">
        {formik.status && <Callout tone="danger" title={formik.status} />}
        <Field label="Full name" error={errors.name} htmlFor="n"><Input {...inputProps(formik, 'name', 'n')} autoComplete="name" placeholder="Ayesha Rehman" /></Field>
        <Field label="University email" error={errors.email} hint="We’ll email a link to confirm you own this address." htmlFor="e"><Input {...inputProps(formik, 'email', 'e')} type="email" autoComplete="email" placeholder="name@student.uol.edu.pk" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Roll number" error={errors.rollNo} htmlFor="r"><Input {...inputProps(formik, 'rollNo', 'r')} placeholder="BSCS-F21-118" /></Field>
          <Field label="Programme" htmlFor="d">
            <Select {...inputProps(formik, 'department', 'd')}>{['BSCS', 'BSSE', 'BSAI', 'BSIT', 'BSDS'].map((d) => <option key={d}>{d}</option>)}</Select>
          </Field>
        </div>
        <Field label="Password" error={errors.password} htmlFor="p"><Input {...inputProps(formik, 'password', 'p')} type="password" autoComplete="new-password" placeholder="At least 8 characters" /></Field>
        <Field error={errors.agree}><Checkbox {...boolProps(formik, 'agree')} label="I agree to the FairConnect terms and understand a verification link will be sent to my university email." /></Field>
        <Button type="submit" size="lg" className="w-full" loading={formik.isSubmitting}>Create account</Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-600">Already registered? <Link to="/login" className="font-semibold text-brand-600">Sign in</Link></p>
    </AuthLayout>
  )
}
