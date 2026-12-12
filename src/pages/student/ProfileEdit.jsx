import { useMemo } from 'react'
import { useDispatch } from 'react-redux'
import { saveStudent } from '@/redux/slices/student/studentSlice'
import { useFormik } from 'formik'
import { useBlocker } from 'react-router'
import { PageHeader, Card, Field, Input, Select, Textarea, Button, Callout, ConfirmDialog } from '@/components/ui'
import SkillInput from '@/components/domain/SkillInput'
import { toast } from '@/store/store'
import { useStudent } from './common'
import { profileSchema } from '@/lib/schemas'
import { errorsOf, inputProps, numberProps, valueProps } from '@/lib/form'

function Section({ id, title, description, children }) {
  return (
    <Card id={id} className="scroll-mt-24 p-5 sm:p-6">
      <h2 className="text-base font-semibold">{title}</h2>
      {description && <p className="mt-0.5 text-[13px] text-ink-400">{description}</p>}
      <div className="mt-5 space-y-4">{children}</div>
    </Card>
  )
}

export default function ProfileEdit() {
  const { student } = useStudent()
  const dispatch = useDispatch()
  const formik = useFormik({
    initialValues: structuredClone(student),
    validationSchema: profileSchema,
    onSubmit: async (d, helpers) => {
      try {
        const saved = await dispatch(saveStudent(d))
        helpers.resetForm({ values: structuredClone(saved) })
      } catch (error) {
        return toast({ title: 'Could not save profile', description: error.message, tone: 'danger' })
      }
      toast({ title: 'Profile saved', tone: 'success' })
    },
  })
  const d = formik.values
  const err = errorsOf(formik)
  const p = (name, id = `pe-${name.replace('.', '-')}`) => inputProps(formik, name, id)
  const dirty = useMemo(() => JSON.stringify(d) !== JSON.stringify(student), [d, student])
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname)
  const save = async () => {
    if (formik.isSubmitting) return
    const errors = await formik.validateForm()
    if (Object.keys(errors).length) toast({ title: 'Check the highlighted fields', description: 'Some profile details need fixing before saving.', tone: 'danger' })
    formik.submitForm()
  }
  return (
    <div>
      <PageHeader back={{ to: '/student/profile', label: 'Profile' }} title="Edit profile" />
      <nav className="mb-5 flex gap-2 overflow-x-auto">
        {[['basics', 'Basics'], ['academic', 'Academic'], ['skills', 'Skills'], ['fyp', 'FYP'], ['links', 'Links']].map(([id, l]) => (
          <a key={id} href={`#${id}`} className="rounded-full border border-line bg-surface px-3 py-1 text-[13px] font-semibold text-ink-600 hover:border-brand-300">{l}</a>
        ))}
      </nav>
      <div className="space-y-4">
        <Section id="basics" title="Basics">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor="pe-name" error={err.name}><Input {...p('name')} /></Field>
            <Field label="Phone" hint="Never shown to recruiters." htmlFor="pe-phone" error={err.phone}><Input {...p('phone')} /></Field>
          </div>
          <Field label="Bio" htmlFor="pe-bio"><Textarea {...p('bio')} /></Field>
        </Section>
        <Section id="academic" title="Academic" description="Self-reported details shown to companies you share with.">
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Programme" htmlFor="pe-department" error={err.department}><Select {...p('department')} disabled>{['BSCS', 'BSSE', 'BSAI', 'BSIT', 'BSDS'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
            <Field label="Batch" htmlFor="pe-batch" error={err.batch}><Input {...p('batch')} /></Field>
            <Field label="Semester" htmlFor="pe-semester" error={err.semester}><Input {...numberProps(formik, 'semester', 'pe-semester')} type="number" /></Field>
            <Field label="CGPA" htmlFor="pe-cgpa" error={err.cgpa}><Input {...numberProps(formik, 'cgpa', 'pe-cgpa')} type="number" step="0.01" min="0" max="4" /></Field>
          </div>
          <Field label="Roll number" hint="Set at registration. Never shown to recruiters."><Input value={d.rollNo} disabled /></Field>
        </Section>
        <Section id="skills" title="Skills & certifications">
          <Field label="Skills"><SkillInput {...valueProps(formik, 'skills')} /></Field>
          <Field label="Certifications"><SkillInput {...valueProps(formik, 'certifications')} placeholder="Add a certification" suggestions={[]} /></Field>
        </Section>
        <Section id="fyp" title="Final Year Project">
          <Field label="Title" htmlFor="pe-fyp-title"><Input {...p('fyp.title')} /></Field>
          <Field label="Abstract" htmlFor="pe-fyp-abstract"><Textarea {...p('fyp.abstract')} /></Field>
          <Field label="Stack"><SkillInput {...valueProps(formik, 'fyp.stack')} suggestions={[]} /></Field>
        </Section>
        <Section id="links" title="Links">
          {[['github', 'GitHub'], ['linkedin', 'LinkedIn'], ['portfolio', 'Portfolio']].map(([k, l]) => (
            <Field key={k} label={l} htmlFor={`pe-links-${k}`} error={err[`links.${k}`]}><Input {...p(`links.${k}`)} /></Field>
          ))}
        </Section>
      </div>
      {dirty && (
        <div className="sticky bottom-20 z-10 mt-5 lg:bottom-4">
          <Callout tone="brand" title="You have unsaved changes" className="bg-surface-raised shadow-raised" action={<div className="flex gap-2"><Button size="sm" variant="ghost" onClick={() => formik.resetForm({ values: structuredClone(student) })}>Discard</Button><Button size="sm" onClick={save} disabled={formik.isSubmitting}>Save changes</Button></div>} />
        </div>
      )}
      <ConfirmDialog open={blocker.state === 'blocked'} onClose={() => blocker.reset?.()} onConfirm={() => blocker.proceed?.()} title="Leave without saving?" body="Your profile changes will be lost." confirmLabel="Leave page" tone="danger" />
    </div>
  )
}
