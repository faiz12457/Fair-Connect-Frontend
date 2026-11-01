import { useFormik } from 'formik'
import { UserX } from 'lucide-react'
import { Modal, Button, Field, Textarea, Callout } from '@/components/ui'
import { toast } from '@/store/store'
import { suspendAdmin } from '@/lib/superAdminApi'
import { suspendSchema } from '@/lib/schemas'
import { fieldError, inputProps } from '@/lib/form'
import { SUSPEND_REASON } from '@/lib/adminInvites'

/** Suspension requires a reason; it is shown to other Super Admins and recorded in the activity log. */
export default function SuspendAdminDialog({ admin, onlyActive, onClose }) {
  const first = admin.name.split(' ')[0]
  const formik = useFormik({
    initialValues: { reason: '' },
    validationSchema: suspendSchema,
    onSubmit: async ({ reason }, helpers) => {
      const r = await suspendAdmin(admin.id, reason.trim())
      if (!r.ok) return r.field ? helpers.setFieldError(r.field, r.message) : helpers.setStatus(r)
      toast({ title: `${admin.name} suspended`, description: 'They were signed out and can\u2019t sign in until reactivated.', tone: 'warning' })
      onClose()
    },
  })
  const len = formik.values.reason.trim().length
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Suspend ${admin.name}?`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="suspend-admin-form" variant="danger" icon={UserX} loading={formik.isSubmitting}>Suspend administrator</Button>
        </>
      }
    >
      <form id="suspend-admin-form" onSubmit={formik.handleSubmit} noValidate className="space-y-4">
        <p className="text-sm text-ink-600">
          {first} is signed out everywhere straight away and can&rsquo;t open any admin page until you reactivate the account. Their fairs, settings and history are kept.
        </p>
        {onlyActive && (
          <Callout tone="warning" title={`${first} is the only active University Admin`}>
            Fair operations will have no administrator until you reactivate them or invite someone new.
          </Callout>
        )}
        {formik.status && <Callout tone="danger" title={formik.status.message} />}
        <Field
          label="Reason"
          htmlFor="suspend-reason"
          required
          error={fieldError(formik, 'reason')}
          hint={`${len}/${SUSPEND_REASON.max} characters \u00b7 recorded in the activity log`}
        >
          <Textarea {...inputProps(formik, 'reason', 'suspend-reason')} maxLength={SUSPEND_REASON.max} placeholder="For example: left Career Services on 31 October" />
        </Field>
      </form>
    </Modal>
  )
}
