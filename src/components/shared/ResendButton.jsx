import { useEffect, useRef, useState } from 'react'
import { RotateCw } from 'lucide-react'
import { Button } from '@/components/ui'
import { toast } from '@/store/store'
import { resendVerification, markResent, cooldownLeft, RESEND_MESSAGE } from '@/lib/authApi'

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** "Resend verification email" with a per-email cooldown that survives reloads in this tab. */
export default function ResendButton({
  email,
  label = 'Resend verification email',
  onSent,
  send = resendVerification,
  toastFor = () => ({ title: 'Request received', description: RESEND_MESSAGE }),
  variant = 'secondary',
  size = 'md',
  className,
  icon = RotateCw,
}) {
  const [left, setLeft] = useState(() => cooldownLeft(email))
  const [sending, setSending] = useState(false)
  const inFlight = useRef(false)

  useEffect(() => setLeft(cooldownLeft(email)), [email])
  useEffect(() => {
    if (left <= 0) return
    const t = setInterval(() => setLeft(cooldownLeft(email)), 1000)
    return () => clearInterval(t)
  }, [left > 0, email]) // eslint-disable-line react-hooks/exhaustive-deps

  const resend = async () => {
    if (!email || cooldownLeft(email) > 0 || inFlight.current) return
    inFlight.current = true
    setSending(true)
    try {
      const res = await send(email)
      if (!res?.ok) return toast({ title: 'Couldn\u2019t send the email', description: res?.message || 'Please try again.', tone: 'danger' })
      markResent(email)
      setLeft(cooldownLeft(email))
      toast({ ...toastFor(email), tone: 'success' })
      onSent?.(res)
    } catch {
      toast({ title: 'Could not reach the server', description: 'Please try again.', tone: 'danger' })
    } finally {
      inFlight.current = false
      setSending(false)
    }
  }

  return (
    <Button variant={variant} size={size} icon={left > 0 ? undefined : icon} loading={sending} disabled={!email || left > 0} onClick={resend} className={className} aria-live="polite">
      {left > 0 ? `Resend in ${fmt(left)}` : label}
    </Button>
  )
}
