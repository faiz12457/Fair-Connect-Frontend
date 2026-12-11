import { useEffect, useRef, useState } from 'react'
import { useFormik } from 'formik'
import { Navigate, useNavigate } from 'react-router'
import axios from 'axios'
import { PageHeader, Card, Field, Input, Textarea, Button, Logo, Stepper } from '@/components/ui'
import { profileDraft, profileFields, profilePayload, isArrayField } from '@/lib/studentProfile'
import { studentApi } from '@/lib/studentApi'
import { useStudentProfile } from './StudentProfileContext'
import SkillInput from '@/components/domain/SkillInput'
import ThemeToggle from '@/components/shared/ThemeToggle'
import Resume from './Resume'
import Privacy from './Privacy'

const sections = [
  ['Personal information', ['name', 'phone', 'bio']],
  ['Academics', ['batch', 'semester', 'cgpa']],
  ['Skills and certifications', ['skills', 'certifications']],
  ['Final year project', ['fyp.title', 'fyp.abstract', 'fyp.stack', 'fyp.supervisor']],
  ['Profile links', ['links.github', 'links.linkedin', 'links.portfolio']],
]
export default function StudentProfileForm({ onboarding = false }) {
  const [step, setStep] = useState(0)
  const { profile, busy, run, reload } = useStudentProfile()
  const [baseline, setBaseline] = useState(profile)
  const alreadyOnboarded = useRef(profile.onboarded)
  const [message, setMessage] = useState('')
  const [failure, setFailure] = useState(false)
  const formRef = useRef(null)
  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const navigate = useNavigate()
  const formik = useFormik({
    initialValues: profileDraft(profile),
    onSubmit: async (draft) => {
      const { patch, errors } = profilePayload(draft, baseline)
      if (Object.keys(errors).length) {
        formik.setErrors(errors)
        if (onboarding) setStep(stepForField(Object.keys(errors)[0]))
        formRef.current?.elements.namedItem(Object.keys(errors)[0])?.focus()
        return
      }
      if (!onboarding && !Object.keys(patch).length) return
      setMessage('')
      setFailure(false)
      try {
        const saved = await run((signal) => onboarding ? studentApi.completeOnboarding(patch, signal) : studentApi.updateProfile(patch, signal), (_old, value) => value)
        if (!mounted.current) return
        setBaseline(saved)
        formik.resetForm({ values: profileDraft(saved) })
        if (onboarding) navigate('/student/profile', { replace: true, state: { studentNotice: 'Onboarding completed.' } })
        else setMessage('Profile saved.')
      } catch (error) {
        if (axios.isCancel(error) || !mounted.current) return
        setFailure(true)
        setMessage(error.message)
        formik.setErrors(error.fields || {})
        if (onboarding && Object.keys(error.fields || {}).length) setStep(stepForField(Object.keys(error.fields)[0]))
        if (!error.status || error.status >= 500) {
          try {
            await reload()
            if (mounted.current) setMessage('The save could not be confirmed. Saved data was refreshed; your draft is retained. Review it before saving again.')
          } catch (err) { if (!axios.isCancel(err) && mounted.current) setMessage('Unable to check the saved profile. Your draft is retained. ' + err.message) }
        }
        if (onboarding && error.status === 409) {
          try {
            const saved = await reload()
            if (!mounted.current) return
            if (saved.onboarded) navigate('/student/profile', { replace: true, state: { studentNotice: 'Onboarding was already completed. This submission was not saved. Use Edit profile to apply further changes.' } })
          } catch (err) { if (!axios.isCancel(err)) setMessage('Could not check onboarding: ' + err.message) }
        }
      }
    },
  })
  const validation = profilePayload(formik.values, baseline)
  const errors = { ...validation.errors, ...formik.errors }
  const dirty = Object.keys(validation.patch).length > 0
  useEffect(() => {
    if (!busy && !formik.isSubmitting && Object.keys(formik.errors).length) formRef.current?.elements.namedItem(Object.keys(formik.errors)[0])?.focus()
  }, [busy, formik.isSubmitting, formik.errors])
  if (onboarding && alreadyOnboarded.current) return <Navigate to="/student/profile" replace />
  const stepForField = (path) => path.startsWith('fyp.') ? 2 : ['skills', 'certifications'].includes(path) ? 1 : path.startsWith('links.') ? 4 : 0
  const identity = (key, label) => <Field key={key} label={label} htmlFor={'identity-' + key}><Input id={'identity-' + key} value={profile[key] || ''} readOnly /></Field>
  const field = (path) => {
    const label = profileFields.find(([key]) => key === path)[1]
    const id = 'student-' + path.replace('.', '-')
    if (isArrayField(path)) return <Field key={path} label={label} htmlFor={id} error={errors[path]}><SkillInput id={id} name={path} value={formik.values[path] ? formik.values[path].split('\n') : []} onChange={(items) => { formik.setValues((values) => ({ ...values, [path]: items.join('\n') }), false); formik.setErrors({}); setMessage('') }} suggestions={path === 'skills' ? undefined : []} /></Field>
    const Control = isArrayField(path) || ['bio', 'fyp.abstract'].includes(path) ? Textarea : Input
    return <Field key={path} label={label} htmlFor={id} error={errors[path]} hint={isArrayField(path) ? 'One item per line. Leave empty to clear.' : undefined}>
      <Control id={id} name={path} value={formik.values[path]} onChange={(event) => { formik.setValues({ ...formik.values, [path]: event.target.value }, false); formik.setErrors({}); setMessage('') }} aria-invalid={!!errors[path]} aria-describedby={errors[path] ? id + '-error' : undefined} type={['semester', 'cgpa'].includes(path) ? 'number' : 'text'} min={path === 'semester' ? 1 : path === 'cgpa' ? 0 : undefined} max={path === 'semester' ? 8 : path === 'cgpa' ? 4 : undefined} step={path === 'cgpa' ? 'any' : undefined} />
    </Field>
  }
  const basics = <><div className="grid gap-4 sm:grid-cols-2">{field('name')}{field('phone')}</div>{field('bio')}</>
  const academic = <><div className="grid gap-4 sm:grid-cols-2">{identity('department', 'Department')}{field('batch')}{field('semester')}{field('cgpa')}</div><div className="grid gap-4 sm:grid-cols-2">{identity('email', 'Email')}{identity('rollNo', 'Roll number')}</div></>
  const contents = [basics, academic, <>{field('skills')}{field('certifications')}</>, <>{['fyp.title', 'fyp.abstract', 'fyp.stack', 'fyp.supervisor'].map(field)}</>, <>{['links.github', 'links.linkedin', 'links.portfolio'].map(field)}</>]
  const ids = ['basics', 'academic', 'skills', 'fyp', 'links']
  const steps = ['Academic', 'Skills', 'FYP', 'Resume', 'Links', 'Privacy']
  const next = () => {
    const invalid = Object.keys(errors).find((path) => stepForField(path) === step)
    if (invalid) { formRef.current?.elements.namedItem(invalid)?.focus(); return }
    setStep(Math.min(5, step + 1))
  }
  const notices = <>{message && <p className={failure ? 'text-sm text-danger-700' : 'text-sm text-success-600'} role={failure ? 'alert' : 'status'}>{message}</p>}{(busy || formik.isSubmitting) && <p role="status">Saving your profile...</p>}</>
  if (onboarding) return <div className="min-h-screen bg-canvas">
    <header className="flex h-16 items-center justify-between gap-3 border-b border-line bg-surface px-5"><Logo to="/student" size="sm" wordmarkClassName="max-[419px]:hidden" /><div className="flex items-center gap-3"><span className="text-[13px] font-semibold text-ink-400 tabular">Step {step + 1} of {steps.length}</span><ThemeToggle /></div></header>
    <div className="mx-auto max-w-2xl px-4 py-8">
      <Stepper steps={steps} current={step} onStep={(value) => { if (!busy && !formik.isSubmitting) setStep(value) }} />
      <form ref={formRef} onSubmit={formik.handleSubmit} noValidate>
        <Card className="mt-6 p-6 sm:p-8"><fieldset disabled={busy || formik.isSubmitting} className="space-y-5">
          {step === 0 && <><div><h1 className="text-xl font-bold">Academic details</h1><p className="mt-1 text-sm text-ink-600">Review your registered details. Additional information is optional.</p></div>{academic}{basics}</>}
          {step === 1 && <><h1 className="text-xl font-bold">Your skills</h1>{contents[2]}</>}
          {step === 2 && <><h1 className="text-xl font-bold">Final Year Project</h1>{contents[3]}</>}
          {step === 3 && <><p className="text-sm text-ink-600">Optional. Upload your resume now or add it later from your profile.</p><Resume /></>}
          {step === 4 && <><h1 className="text-xl font-bold">Links</h1><p className="text-sm text-ink-600">Show recruiters your work.</p>{contents[4]}</>}
          {step === 5 && <><Privacy /><p className="text-sm text-ink-400">Save any privacy changes above before finishing.</p></>}
          {notices}
          <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-5"><Button variant="ghost" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>Back</Button><div className="flex gap-2">{step > 0 && step < 5 && <Button variant="secondary" onClick={() => setStep(step + 1)}>Skip for now</Button>}{step < 5 ? <Button onClick={next}>Continue</Button> : <Button type="submit" loading={busy || formik.isSubmitting}>Complete onboarding</Button>}</div></div>
        </fieldset></Card>
      </form>
    </div>
  </div>
  return <div>
    <PageHeader title="Edit profile" back={{ to: '/student/profile', label: 'Profile' }} />
    <nav className="mb-5 flex gap-2 overflow-x-auto">{['Basics', 'Academic', 'Skills', 'FYP', 'Links'].map((label, index) => <a key={label} href={'#' + ids[index]} className="rounded-full border border-line bg-surface px-3 py-1 text-[13px] font-semibold text-ink-600 hover:border-brand-300">{label}</a>)}</nav>
    <form ref={formRef} onSubmit={formik.handleSubmit} noValidate className="space-y-4">
      <fieldset disabled={busy || formik.isSubmitting} className="space-y-4">
        {sections.map(([title], index) => <Card id={ids[index]} className="scroll-mt-24 p-5 sm:p-6" key={title}><h2 className="text-base font-semibold">{title}</h2><div className="mt-5 space-y-4">{contents[index]}</div></Card>)}
        <div className="sticky bottom-20 z-10 rounded-xl border border-line bg-surface-raised p-4 shadow-raised lg:bottom-4"><div className="flex flex-wrap items-center justify-between gap-3"><span className="text-sm font-semibold">{dirty ? 'You have unsaved changes' : 'Your profile is up to date'}</span><div className="flex gap-2"><Button variant="ghost" onClick={() => { formik.resetForm({ values: profileDraft(baseline) }); setMessage('') }}>Cancel changes</Button><Button type="submit" disabled={!dirty || Object.keys(validation.errors).length > 0} loading={busy || formik.isSubmitting}>Save changes</Button></div></div></div>
      </fieldset>
      {notices}
    </form>
  </div>
}
