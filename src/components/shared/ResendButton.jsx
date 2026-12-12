import { useEffect, useState } from 'react'
import { RotateCw } from 'lucide-react'
import { Button } from '@/components/ui'
import { toast } from '@/store/store'
import { useDispatch } from 'react-redux'
import { resendVerificationEmailThunk } from '@/redux/slices/studentAuth/studentAuthSlice'
import { markResent, cooldownLeft } from '@/lib/verificationStorage'

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** "Resend verification email" with a per-email cooldown that survives reloads in this tab. */
export default function ResendButton({
  email,
  label = 'Resend verification email',
  onSent,
  unavailableMessage,
  variant = 'secondary',
  size = 'md',
  className,
  icon = RotateCw,
}) {
  const dispatch = useDispatch()
  const [left, setLeft] = useState(() => cooldownLeft(email))
  const [sending, setSending] = useState(false)

  useEffect(() => setLeft(cooldownLeft(email)), [email])
  useEffect(() => {
    if (left <= 0) return
    const t = setInterval(() => setLeft(cooldownLeft(email)), 1000)
    return () => clearInterval(t)
  }, [left > 0, email]) // eslint-disable-line react-hooks/exhaustive-deps

  const resend = async () => {
    if (!email || left > 0 || sending) return
    if (unavailableMessage) return toast({ title: 'Couldn’t send the email', description: unavailableMessage, tone: 'danger' })
    setSending(true)
    const result = await dispatch(resendVerificationEmailThunk({ email }))
    setSending(false)
    if (resendVerificationEmailThunk.rejected.match(result)) {
      return toast({ title: 'Couldn’t send the email', description: result.error.message, tone: 'danger' })
    }
    markResent(email)
    setLeft(cooldownLeft(email))
    toast({ title: 'Verification email sent', description: `Check ${email}. The newest link replaces any earlier ones.`, tone: 'success' })
    onSent?.(result.payload)
  }

  return (
    <Button variant={variant} size={size} icon={left > 0 ? undefined : icon} loading={sending} disabled={!email || left > 0} onClick={resend} className={className} aria-live="polite">
      {left > 0 ? `Resend in ${fmt(left)}` : label}
    </Button>
  )
}
