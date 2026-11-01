import { useState } from 'react'
import { Send, RefreshCw } from 'lucide-react'
import { Button, ConfirmDialog, Field, Textarea } from '@/components/ui'
import { toast } from '@/store/store'
import { AUTH_MODE } from '@/lib/authApi'
import { resendInvitation, revokeInvitation } from '@/lib/superAdminApi'
import { inviteStatus, resendCooldownLeft } from '@/lib/adminInvites'
import { useNow } from './common'

/** Honest delivery feedback: "sent" only when the (demo) provider accepted the message. */
export function deliveryToast(inv, delivered, verb = 'sent') {
  if (!delivered)
    return toast({
      title: `Invitation ${verb === 'sent' ? 'created' : 'renewed'}, but the email failed`,
      description: 'The link is valid. Retry sending once email delivery is working.',
      tone: 'warning',
    })
  toast({
    title: `Invitation ${verb} to ${inv.name}`,
    description:
      AUTH_MODE === 'demo'
        ? 'Placed in the demo inbox. No real email is sent in this prototype.'
        : `Sent to ${inv.email}. It expires in 72 hours.`,
    tone: 'success',
  })
}

export function ResendInviteButton({ inv, size = 'sm', variant = 'secondary', className }) {
  const now = useNow(1000)
  const [busy, setBusy] = useState(false)
  const wait = resendCooldownLeft(inv, now)
  const failed = inv.delivery?.status === 'failed' && inviteStatus(inv, now) === 'pending'
  const send = async () => {
    setBusy(true)
    const r = await resendInvitation(inv.id)
    setBusy(false)
    if (!r.ok) return toast({ title: r.message, tone: 'warning' })
    deliveryToast(r.invitation, r.delivered, 'resent')
  }
  return (
    <Button
      size={size}
      variant={variant}
      icon={failed ? RefreshCw : Send}
      loading={busy}
      disabled={wait > 0}
      onClick={send}
      className={className}
      aria-label={wait > 0 ? `Resend available in ${wait} seconds` : `${failed ? 'Retry sending' : 'Resend'} invitation to ${inv.name}`}
    >
      {wait > 0 ? `Resend in ${wait}s` : failed ? 'Retry sending' : 'Resend'}
    </Button>
  )
}

export function RevokeInvitationDialog({ inv, onClose }) {
  const [reason, setReason] = useState('')
  const confirm = async () => {
    const r = await revokeInvitation(inv.id, reason)
    toast(r.ok ? { title: `Invitation for ${inv.name} revoked`, description: 'The link no longer works.', tone: 'info' } : { title: r.message, tone: 'warning' })
  }
  return (
    <ConfirmDialog
      open
      onClose={onClose}
      onConfirm={confirm}
      title={`Revoke invitation for ${inv.name}?`}
      body={`The link sent to ${inv.email} stops working immediately. You can send a new invitation later.`}
      confirmLabel="Revoke invitation"
      tone="danger"
    >
      <Field label="Reason (optional)" htmlFor="revoke-reason" hint="Recorded in the activity log." className="mt-4">
        <Textarea id="revoke-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} placeholder="For example: sent to the wrong address" />
      </Field>
    </ConfirmDialog>
  )
}
