import { useState } from 'react'
import { useDispatch } from 'react-redux'
import { saveStudent, savePrivacy } from '@/redux/slices/student/studentSlice'
import { useFormik } from 'formik'
import { useNavigate } from 'react-router'
import { FileText } from 'lucide-react'
import { Logo, Button, Field, Input, Select, Textarea, Stepper, Switch, Card, PrivacyNote, Callout } from '@/components/ui'
import SkillInput from '@/components/domain/SkillInput'
import ResumeUploader from '@/components/domain/ResumeUploader'
import ThemeToggle from '@/components/shared/ThemeToggle'
import { toast } from '@/store/store'
import { useStudent } from './common'
import { onboardingSchema, ONBOARDING_STEP_FIELDS } from '@/lib/schemas'
import { boolProps, errorsOf, inputProps, numberProps, submitSteps, validateStep, valueProps } from '@/lib/form'

const STEPS = ['Academic', 'Skills', 'FYP', 'Resume', 'Links', 'Privacy']

export default function Onboarding() {
  const { student } = useStudent()
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const formik = useFormik({
    initialValues: structuredClone(student),
    validationSchema: onboardingSchema,
    onSubmit: async (d) => {
      try {
        if (d.department !== student.department) throw new Error('Your registered programme cannot be changed.')
        const { showCgpa, showLinks } = d.privacy
        await dispatch(savePrivacy({ showCgpa, showLinks }))
        await dispatch(saveStudent(d, true))
      } catch (error) {
        return toast({ title: 'Could not save profile', description: error.message, tone: 'danger' })
      }
      toast({ title: 'Profile ready', description: 'You can edit it anytime from Profile.', tone: 'success' })
      navigate('/student')
    },
  })
  const d = formik.values
  const err = errorsOf(formik)
  const p = (name, id = `ob-${name.replace('.', '-')}`) => inputProps(formik, name, id)

  const next = async () => {
    if (formik.isSubmitting) return
    if (!(await validateStep(formik, ONBOARDING_STEP_FIELDS[step]))) return
    if (step < STEPS.length - 1) return setStep(step + 1)
    // Final step: re-check every step (the stepper allows jumping ahead).
    submitSteps(formik, ONBOARDING_STEP_FIELDS, setStep)
  }
  const skip = () => (step < STEPS.length - 1 ? setStep(step + 1) : next())

  return (
    <div className="min-h-screen bg-canvas">
      <header className="flex h-16 items-center justify-between gap-3 border-b border-line bg-surface px-5"><Logo to="/student" size="sm" wordmarkClassName="max-[419px]:hidden" /><div className="flex items-center gap-3"><span className="text-[13px] font-semibold text-ink-400 tabular">Step {step + 1} of {STEPS.length}</span><ThemeToggle /></div></header>
      <div className="mx-auto max-w-2xl px-4 py-8">
        <Stepper steps={STEPS} current={step} onStep={setStep} />
        <Card className="mt-6 p-6 sm:p-8">
          {step === 0 && (
            <div className="space-y-4">
              <div><h1 className="text-xl font-bold">Academic details</h1><p className="mt-1 text-sm text-ink-600">These details are self-reported and shown only to companies you share with.</p></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Programme" htmlFor="ob-department"><Select {...p('department')} disabled>{['BSCS', 'BSSE', 'BSAI', 'BSIT', 'BSDS'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
                <Field label="Batch" htmlFor="ob-batch"><Select {...p('batch')}>{[...new Set(['Fall 2020', 'Fall 2021', 'Spring 2022', 'Fall 2022', student.batch].filter(Boolean))].map((x) => <option key={x}>{x}</option>)}</Select></Field>
                <Field label="Current semester" htmlFor="ob-semester"><Select {...numberProps(formik, 'semester', 'ob-semester')}>{[1, 2, 3, 4, 5, 6, 7, 8].map((x) => <option key={x} value={x}>{x}</option>)}</Select></Field>
                <Field label="CGPA" error={err.cgpa} required htmlFor="ob-cgpa"><Input {...numberProps(formik, 'cgpa', 'ob-cgpa', { blankZero: true })} type="number" step="0.01" min="0" max="4" placeholder="3.45" /></Field>
              </div>
              <Field label="Short bio" hint="One or two lines recruiters will read first." htmlFor="ob-bio"><Textarea {...p('bio')} placeholder="Final-year CS student who enjoys…" /></Field>
            </div>
          )}
          {step === 1 && (
            <div className="space-y-4">
              <div><h1 className="text-xl font-bold">Your skills</h1><p className="mt-1 text-sm text-ink-600">Skills carry 40% of the AI match score. Be specific.</p></div>
              <Field error={err.skills}><SkillInput {...valueProps(formik, 'skills')} /></Field>
              <Field label="Certifications" hint="Press Enter after each."><SkillInput {...valueProps(formik, 'certifications')} placeholder="e.g. AWS Cloud Practitioner" suggestions={['AWS Cloud Practitioner', 'Google Data Analytics', 'Meta Front-End Developer', 'Microsoft Azure Fundamentals']} /></Field>
            </div>
          )}
          {step === 2 && (
            <div className="space-y-4">
              <div><h1 className="text-xl font-bold">Final Year Project</h1><p className="mt-1 text-sm text-ink-600">FYP relevance is 25% of the match score.</p></div>
              <Field label="Project title" htmlFor="ob-fyp-title"><Input {...p('fyp.title')} placeholder="MediQueue — Hospital Queue Optimisation" /></Field>
              <Field label="Abstract" htmlFor="ob-fyp-abstract"><Textarea {...p('fyp.abstract')} placeholder="What does it do, and how?" /></Field>
              <Field label="Tech stack"><SkillInput {...valueProps(formik, 'fyp.stack')} placeholder="Django, React…" /></Field>
              <Field label="Supervisor" htmlFor="ob-fyp-supervisor"><Input {...p('fyp.supervisor')} /></Field>
            </div>
          )}
          {step === 3 && (
            <div className="space-y-4">
              <div><h1 className="text-xl font-bold">Resume</h1><p className="mt-1 text-sm text-ink-600">Upload your resume as a PDF.</p></div>
              {d.resume && <Callout tone="success" icon={FileText} title={d.resume.fileName}>Uploaded · {d.resume.size}</Callout>}
              <ResumeUploader onDone={file => formik.setFieldValue('resume', file)} />
            </div>
          )}
          {step === 4 && (
            <div className="space-y-4">
              <div><h1 className="text-xl font-bold">Links</h1><p className="mt-1 text-sm text-ink-600">Optional, but recruiters love seeing real work.</p></div>
              {[['github', 'GitHub', 'github.com/username'], ['linkedin', 'LinkedIn', 'linkedin.com/in/username'], ['portfolio', 'Portfolio', 'yourname.dev']].map(([k, l, ph]) => (
                <Field key={k} label={l} htmlFor={`ob-links-${k}`} error={err[`links.${k}`]}><Input {...p(`links.${k}`)} placeholder={ph} /></Field>
              ))}
              <Field label="Phone" hint="Only Career Services can see this. Recruiters never do." htmlFor="ob-phone" error={err.phone}><Input {...p('phone')} placeholder="+92 300 0000000" /></Field>
            </div>
          )}
          {step === 5 && (
            <div className="space-y-5">
              <div><h1 className="text-xl font-bold">Privacy</h1><p className="mt-1 text-sm text-ink-600">You decide what a recruiter sees after you scan their stall.</p></div>
              <Switch {...boolProps(formik, 'privacy.showCgpa')} label="Show my CGPA to recruiters" description="If hidden, recruiters see “Hidden by student”. Your match score still accounts for it." />
              <Switch {...boolProps(formik, 'privacy.showLinks')} label="Show my links" description="GitHub, LinkedIn and portfolio." />
              <PrivacyNote>Recruiters only see your profile after you scan their stall QR and tap Share My Profile. Your phone number is never shared.</PrivacyNote>
            </div>
          )}
          <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-5">
            <Button variant="ghost" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>Back</Button>
            <div className="flex gap-2">
              {step > 0 && step < 5 && <Button variant="secondary" onClick={skip}>Skip for now</Button>}
              <Button onClick={next} disabled={formik.isSubmitting}>{step === STEPS.length - 1 ? 'Finish' : 'Continue'}</Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
