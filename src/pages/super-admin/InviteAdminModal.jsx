import { useState } from 'react'
import { useFormik } from 'formik'
import { Mail, UserPlus, CircleCheck, MailWarning } from 'lucide-react'
import { Modal, Button, Field, Input, Callout, IconTile } from '@/components/ui'
import { AUTH_MODE } from '@/lib/authApi'
import { inviteAdmin } from '@/lib/superAdminApi'
import { adminInviteSchema } from '@/lib/schemas'
import { fieldError, inputProps } from '@/lib/form'
import { adminDomainsLabel } from '@/lib/adminInvites'
import { fmtDateTime } from '@/lib/format'
import { ResendInviteButton } from './InvitationActions'

/** Name + UOL staff email → pending invitation with a single-use, 72-hour link. */
export default function InviteAdminModal({ open, onClose, onOpenInvitation, s }) {
  const [result, setResult] = useState(null)
  const formik = useFormik({
    initialValues: { name: '', email: '' },
    validationSchema: adminInviteSchema,
    onSubmit: async (values, helpers) => {
      helpers.setStatus(null)
      const r = await inviteAdmin({ name: values.name.trim(), email: values.email.trim() })
      if (r.ok) return setResult(r)
      if (r.field) helpers.setFieldError(r.field, r.message)
      else helpers.setStatus(r)
    },
  })
  const close = () => {
    onClose()
    setTimeout(() => (setResult(null), formik.resetForm()), 200)
  }
  const again = () => (setResult(null), formik.resetForm())
  const error = formik.status
  // Live record, so a retry from this dialog updates the delivery state shown here.
  const inv = result && s.adminInvitations.find((i) => i.id === result.invitation.id)
  const failed = inv?.delivery?.status === 'failed'

  return (
    <Modal
      open={open}
      onClose={close}
      title={inv ? (failed ? 'Invitation created' : AUTH_MODE === 'demo' ? 'Invitation ready' : 'Invitation sent') : 'Invite a University Admin'}
      description={inv ? undefined : 'They get a single-use link to set their password. Links expire after 72 hours.'}
      footer={
        inv ? (
          <>
            <Button variant="secondary" onClick={() => (close(), onOpenInvitation?.(inv.id))}>View invitation</Button>
            <Button variant="secondary" icon={UserPlus} onClick={again}>Invite another</Button>
            <Button onClick={close}>Done</Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={close}>Cancel</Button>
            <Button type="submit" form="invite-admin-form" icon={Mail} loading={formik.isSubmitting}>Send invitation</Button>
          </>
        )
      }
    >
      {inv ? (
        <div role="status" aria-live="polite">
          <div className="flex items-start gap-3">
            <IconTile tone={failed ? 'warning' : 'success'}>{failed ? <MailWarning className="size-5" /> : <CircleCheck className="size-5" />}</IconTile>
            <div className="min-w-0">
              <div className="font-semibold text-ink-900">{inv.name}</div>
              <div className="truncate text-sm text-ink-600">{inv.email}</div>
              <div className="mt-1 text-[13px] text-ink-400">Link expires {fmtDateTime(inv.expiresAt)}</div>
            </div>
          </div>
          {failed ? (
            <Callout tone="danger" title="The invitation email couldn't be sent" className="mt-5" action={<ResendInviteButton inv={inv} />}>
              The email provider timed out. The invitation is saved and its link is valid. Retry once delivery is working.
            </Callout>
          ) : AUTH_MODE === 'demo' ? (
            <Callout tone="brand" title="Demo mode: no real email was sent" className="mt-5">
              The message is in the demo inbox on this invitation&rsquo;s details. Open the link there in a new tab to accept it as {inv.name.split(' ')[0]}.
            </Callout>
          ) : (
            <Callout tone="success" title="Email accepted by the provider" className="mt-5">
              Delivery to the inbox can still take a few minutes.
            </Callout>
          )}
        </div>
      ) : (
        <form id="invite-admin-form" onSubmit={formik.handleSubmit} noValidate className="space-y-4">
          {error && (
            <Callout
              tone="warning"
              title={error.message}
              action={
                error.code === 'INVITATION_PENDING' && (
                  <Button size="sm" variant="secondary" onClick={() => (close(), onOpenInvitation?.(error.invitationId))}>
                    Open invitation
                  </Button>
                )
              }
            >
              {error.code === 'INVITATION_PENDING' ? 'Resend it from the invitation instead of creating a duplicate.' : null}
            </Callout>
          )}
          <Field label="Full name" htmlFor="invite-admin-name" error={fieldError(formik, 'name')} required>
            <Input {...inputProps(formik, 'name', 'invite-admin-name')} autoComplete="off" placeholder="e.g. Hira Malik" />
          </Field>
          <Field label="UOL staff email" htmlFor="invite-admin-email" error={fieldError(formik, 'email')} hint={`Must be a ${adminDomainsLabel} address.`} required>
            <Input {...inputProps(formik, 'email', 'invite-admin-email')} type="email" icon={Mail} autoComplete="off" placeholder="name@uol.edu.pk" />
          </Field>
          <p className="text-[13px] text-ink-400">The account is created only when they accept. Until then the invitation appears under Invitations, not Administrators.</p>
        </form>
      )}
    </Modal>
  )
}
