import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useFormik } from 'formik'
import { LoaderCircle, ShieldCheck, Clock, Ban, CircleCheck, CircleX, Lock, Mail, User } from 'lucide-react'
import AuthLayout from '@/components/shared/AuthLayout'
import { Button, Field, Input, IconTile, Callout } from '@/components/ui'
import { inspectInvite, acceptInvite } from '@/lib/superAdminApi'
import { acceptInviteSchema } from '@/lib/schemas'
import { fieldError, inputProps } from '@/lib/form'
import { ADMIN_PASSWORD_MIN } from '@/lib/adminInvites'
import { fmtDateTime, cx } from '@/lib/format'

const ASIDE = {
  title: 'Help run career fairs at the University of Lahore.',
  points: ['Prepare fairs, stalls and company approvals', 'Monitor fair day live, from check-in to shares', 'Every administrator is invited by the Super Admin'],
}

const RESULT = {
  UNAVAILABLE: { icon: CircleX, tone: 'warning', title: 'Invitations are unavailable', body: 'Please contact Career Services.' },
  checking: { icon: LoaderCircle, tone: 'brand', title: 'Checking your invitation\u2026', spin: true },
  INVITE_EXPIRED: { icon: Clock, tone: 'warning', title: 'This invitation has expired', body: 'Invitation links work for 72 hours. Ask the FairConnect Super Admin to resend it.' },
  INVITE_REVOKED: { icon: Ban, tone: 'danger', title: 'This invitation was withdrawn', body: 'The Super Admin revoked it, so the link no longer works. Contact Career Services if you think this is a mistake.' },
  INVITE_ALREADY_ACCEPTED: { icon: CircleCheck, tone: 'brand', title: 'This invitation was already accepted', body: 'Your administrator account exists. Sign in with the password you set.' },
  INVITE_INVALID: { icon: CircleX, tone: 'danger', title: 'This invitation link isn\u2019t valid', body: 'It may be incomplete, or a newer invitation replaced it. Use the most recent email, or ask the Super Admin to resend it.' },
}

export default function AcceptInvite() {
  const [params] = useSearchParams()
  // Read the token once, then drop it from the address bar so it isn't left in history or shared by accident.
  const [token] = useState(() => params.get('token') || '')
  const [check, setCheck] = useState(null)
  const [done, setDone] = useState(null)
  const ran = useRef(false)
  useEffect(() => {
    if (ran.current) return
    ran.current = true
    window.history.replaceState(window.history.state, '', window.location.pathname)
    inspectInvite(token).then(setCheck)
  }, [token])

  return (
    <AuthLayout aside={ASIDE}>
      {done ? <Success email={done.email} /> : !check ? <State k="checking" /> : check.ok ? <AcceptForm token={token} invitation={check.invitation} onDone={setDone} onFail={setCheck} /> : <State k={RESULT[check.code] ? check.code : 'INVITE_INVALID'} email={check.email} />}
    </AuthLayout>
  )
}

function State({ k, email }) {
  const navigate = useNavigate()
  const r = RESULT[k]
  const Icon = r.icon
  return (
    <div role="status" aria-live="polite">
      <IconTile tone={r.tone} size="lg"><Icon className={cx('size-5', r.spin && 'animate-spin')} /></IconTile>
      <h1 className="mt-5 text-[28px] font-bold">{r.title}</h1>
      {r.body && <p className="mt-2 text-[15px] text-ink-600">{r.body}</p>}
      {k !== 'checking' && (
        <div className="mt-8">
          <Button size="lg" variant={k === 'INVITE_ALREADY_ACCEPTED' ? 'primary' : 'secondary'} className="w-full" onClick={() => navigate('/login', { state: { email } })}>
            {k === 'INVITE_ALREADY_ACCEPTED' ? 'Sign in' : 'Go to sign in'}
          </Button>
        </div>
      )}
    </div>
  )
}

function AcceptForm({ token, invitation, onDone, onFail }) {
  const formik = useFormik({
    initialValues: { name: invitation.name, password: '', confirm: '' },
    validationSchema: acceptInviteSchema,
    onSubmit: async (values, helpers) => {
      const r = await acceptInvite({ token, name: values.name.trim(), password: values.password })
      if (r.ok) return onDone(r)
      if (r.code?.startsWith('INVITE_')) return onFail(r)
      if (r.field) helpers.setFieldError(r.field, r.message)
      else helpers.setStatus(r)
    },
  })
  return (
    <>
      <IconTile tone="ai" size="lg"><ShieldCheck className="size-5" /></IconTile>
      <h1 className="mt-5 text-[28px] font-bold">Accept your invitation</h1>
      <p className="mt-2 text-[15px] text-ink-600">
        {invitation.invitedByName} invited you to administer FairConnect for the University of Lahore. Set a password to create your University Admin account.
      </p>
      <p className="mt-2 text-[13px] text-ink-400">This link expires {fmtDateTime(invitation.expiresAt)} and works once.</p>

      <form onSubmit={formik.handleSubmit} noValidate className="mt-6 space-y-4">
        {formik.status && <Callout tone="danger" title={formik.status.message} />}
        <Field label="Email" htmlFor="accept-email" hint="Confirmed by opening this link. It can't be changed.">
          <Input id="accept-email" value={invitation.email} icon={Mail} readOnly disabled />
        </Field>
        <Field label="Full name" htmlFor="accept-name" error={fieldError(formik, 'name')}>
          <Input {...inputProps(formik, 'name', 'accept-name')} icon={User} autoComplete="name" />
        </Field>
        <Field label="Password" htmlFor="accept-password" error={fieldError(formik, 'password')} hint={`At least ${ADMIN_PASSWORD_MIN} characters.`}>
          <Input {...inputProps(formik, 'password', 'accept-password')} type="password" icon={Lock} autoComplete="new-password" />
        </Field>
        <Field label="Confirm password" htmlFor="accept-confirm" error={fieldError(formik, 'confirm')}>
          <Input {...inputProps(formik, 'confirm', 'accept-confirm')} type="password" icon={Lock} autoComplete="new-password" />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={formik.isSubmitting}>Create administrator account</Button>
      </form>
    </>
  )
}

function Success({ email }) {
  const navigate = useNavigate()
  return (
    <div role="status" aria-live="polite">
      <IconTile tone="success" size="lg"><CircleCheck className="size-5" /></IconTile>
      <h1 className="mt-5 text-[28px] font-bold">Your account is ready</h1>
      <p className="mt-2 text-[15px] text-ink-600">
        <span className="font-semibold break-words text-ink-900">{email}</span> is now a University Admin account. Sign in to start managing fairs.
      </p>
      <Button size="lg" className="mt-8 w-full" onClick={() => navigate('/login?invited=1', { state: { email } })}>Continue to sign in</Button>
    </div>
  )
}
