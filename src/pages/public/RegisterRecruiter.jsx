import { useFormik } from 'formik'
import { Link, useNavigate } from 'react-router'
import AuthLayout from '@/components/shared/AuthLayout'
import { Button, Field, Input, Select, Callout } from '@/components/ui'
import { registerRecruiter, rememberPendingEmail } from '@/lib/authApi'
import { recruiterRegisterSchema } from '@/lib/schemas'
import { errorsOf, inputProps } from '@/lib/form'

export default function RegisterRecruiter() {
  const navigate = useNavigate()
  const formik = useFormik({
    initialValues: { companyName: '', industry: 'Software Engineering', city: 'Lahore', website: '', name: '', title: '', email: '', password: '' },
    validationSchema: recruiterRegisterSchema,
    onSubmit: async (f, helpers) => {
      const r = await registerRecruiter(f)
      if (!r.ok) return helpers.setFieldError('email', r.message)
      rememberPendingEmail(r.email)
      navigate('/verify-email', { state: { email: r.email } })
    },
  })
  const errors = errorsOf(formik)
  const p = (name, id) => inputProps(formik, name, id)
  return (
    <AuthLayout aside={{ title: 'Meet students who chose your stall.', points: ['Career Services approves every company', 'Print your stall QR and post your roles', 'See visitors live, ranked by AI match — you decide'] }}>
      <Link to="/register" className="text-[13px] font-semibold text-ink-400 hover:text-ink-700">← Back</Link>
      <h1 className="mt-3 text-[28px] font-bold">Register your company</h1>
      <p className="mt-1.5 text-[15px] text-ink-600">Accounts are reviewed by UOL Career Services before activation.</p>
      <form onSubmit={formik.handleSubmit} noValidate className="mt-6 space-y-4">
        <div className="text-xs font-semibold tracking-wide text-ink-400 uppercase">Company</div>
        <Field label="Company name" error={errors.companyName} htmlFor="cn"><Input {...p('companyName', 'cn')} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Industry" htmlFor="in"><Select {...p('industry', 'in')}>{['Software Engineering', 'IT Services & Consulting', 'FinTech', 'Telecom & Digital', 'AI / Machine Learning', 'Banking', 'FMCG'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
          <Field label="City" htmlFor="ci"><Select {...p('city', 'ci')}>{['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
        </div>
        <Field label="Website" error={errors.website} htmlFor="w"><Input {...p('website', 'w')} placeholder="company.com" /></Field>
        <div className="pt-2 text-xs font-semibold tracking-wide text-ink-400 uppercase">You</div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Full name" error={errors.name} htmlFor="nm"><Input {...p('name', 'nm')} /></Field>
          <Field label="Job title" error={errors.title} htmlFor="t"><Input {...p('title', 't')} placeholder="HR Lead" /></Field>
        </div>
        <Field label="Work email" error={errors.email} htmlFor="em"><Input {...p('email', 'em')} type="email" placeholder="you@company.com" /></Field>
        <Field label="Password" error={errors.password} htmlFor="pw"><Input {...p('password', 'pw')} type="password" /></Field>
        <Callout tone="brand">You won't see any student data until the fair goes Live — and then only students who chose to share with you.</Callout>
        <Button type="submit" size="lg" className="w-full" loading={formik.isSubmitting}>Submit for approval</Button>
      </form>
    </AuthLayout>
  )
}
