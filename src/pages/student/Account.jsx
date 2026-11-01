import { useState } from 'react'
import { useFormik } from 'formik'
import { useNavigate } from 'react-router'
import { LogOut } from 'lucide-react'
import { PageHeader, Card, CardHeader, Field, Input, Button, ConfirmDialog, Badge } from '@/components/ui'
import { actions, toast } from '@/store/store'
import { useStudent } from './common'
import { passwordChangeSchema } from '@/lib/schemas'
import { fieldError, inputProps } from '@/lib/form'

export default function Account() {
  const { student, user } = useStudent()
  const nav = useNavigate()
  const [del, setDel] = useState(false)
  const formik = useFormik({
    initialValues: { current: '', next: '' },
    validationSchema: passwordChangeSchema(user.password),
    onSubmit: (_, helpers) => {
      helpers.resetForm()
      toast({ title: 'Password updated (demo)', tone: 'success' })
    },
  })
  const pw = formik.values
  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader title="Account" />
      <Card>
        <CardHeader title="Sign-in details" />
        <dl className="grid gap-4 p-5 text-sm sm:grid-cols-2">
          <div><dt className="text-[13px] text-ink-400">University email</dt><dd className="mt-0.5 font-medium">{student.email}</dd></div>
          <div><dt className="text-[13px] text-ink-400">Roll number</dt><dd className="mt-0.5 font-medium">{student.rollNo} <Badge tone="gray" className="ml-1">Private</Badge></dd></div>
        </dl>
      </Card>
      <Card as="form" onSubmit={formik.handleSubmit} noValidate>
        <CardHeader title="Change password" />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field label="Current password" htmlFor="pw-current" error={fieldError(formik, 'current')}><Input {...inputProps(formik, 'current', 'pw-current')} type="password" autoComplete="current-password" /></Field>
          <Field label="New password" htmlFor="pw-next" hint="At least 8 characters." error={fieldError(formik, 'next')}><Input {...inputProps(formik, 'next', 'pw-next')} type="password" autoComplete="new-password" /></Field>
          <div className="sm:col-span-2"><Button type="submit" disabled={!pw.current || !pw.next}>Update password</Button></div>
        </div>
      </Card>
      <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div><div className="text-sm font-semibold">Sign out</div><div className="text-[13px] text-ink-400">You’ll need to sign in again to share at stalls.</div></div>
        <Button variant="secondary" icon={LogOut} onClick={() => (actions.logout(), nav('/login'))}>Sign out</Button>
      </Card>
      <Card className="flex flex-wrap items-center justify-between gap-3 border-danger-600/20 p-5">
        <div><div className="text-sm font-semibold text-danger-700">Request account deletion</div><div className="text-[13px] text-ink-400">Career Services processes deletion requests within 7 days.</div></div>
        <Button variant="danger-outline" onClick={() => setDel(true)}>Request deletion</Button>
      </Card>
      <ConfirmDialog open={del} onClose={() => setDel(false)} onConfirm={() => (setDel(false), toast({ title: 'Deletion request sent to Career Services', tone: 'success' }))} title="Request account deletion?" body="Your profile and fair history will be removed after Career Services confirms." confirmLabel="Send request" tone="danger" />
    </div>
  )
}
