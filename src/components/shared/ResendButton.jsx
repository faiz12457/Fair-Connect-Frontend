import { useEffect, useState } from 'react'
import { RotateCw } from 'lucide-react'
import { Button } from '@/components/ui'
import { toast } from '@/store/store'
import { resendVerification, markResent, cooldownLeft } from '@/lib/authApi'

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** "Resend verification email" with a per-email cooldown that survives reloads in this tab. */
export default function ResendButton({
  email,
  label = 'Resend verification email',
  onSent,
  send = resendVerification,
  toastFor = (to) => ({ title: 'Verification email sent', description: `Check ${to}. The newest link replaces any earlier ones.` }),
  variant = 'secondary',
  size = 'md',
  className,
  icon = RotateCw,
}) {
  const [left, setLeft] = useState(() => cooldownLeft(email))
  const [sending, setSending] = useState(false)

  useEffect(() => setLeft(cooldownLeft(email)), [email])
  useEffect(() => {
    if (left <= 0) return
    const t = setInterval(() => setLeft(cooldownLeft(email)), 1000)
    return () => clearInterval(t)
  }, [left > 0, email]) // eslint-disable-line react-hooks/exhaustive-deps

  const resend = async () => {
    if (!email || left > 0) return
    setSending(true)
    const res = await send(email)
    setSending(false)
    if (res && res.ok === false) return toast({ title: 'Couldn\u2019t send the email', description: res.message, tone: 'danger' })
    markResent(email)
    setLeft(cooldownLeft(email))
    toast({ ...toastFor(email), tone: 'success' })
    onSent?.(res)
  }

  return (
    <Button variant={variant} size={size} icon={left > 0 ? undefined : icon} loading={sending} disabled={!email || left > 0} onClick={resend} className={className} aria-live="polite">
      {left > 0 ? `Resend in ${fmt(left)}` : label}
    </Button>
  )
}
