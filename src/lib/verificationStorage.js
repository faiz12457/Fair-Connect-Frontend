const RESEND_COOLDOWN_S = 60
const COOLDOWN_KEY = 'fc-resend-at'
const PENDING_EMAIL_KEY = 'fc-pending-email'

function readCooldowns() {
  try {
    return JSON.parse(sessionStorage.getItem(COOLDOWN_KEY) || '{}')
  } catch {
    return {}
  }
}
export function markResent(email) {
  try {
    const all = readCooldowns()
    all[(email || '').toLowerCase()] = Date.now()
    sessionStorage.setItem(COOLDOWN_KEY, JSON.stringify(all))
  } catch {
    /* storage unavailable: cooldown is in-memory only via component state */
  }
}
/** Seconds left before another resend is allowed for this email. */
export function cooldownLeft(email) {
  const at = readCooldowns()[(email || '').toLowerCase()]
  if (!at) return 0
  return Math.max(0, Math.ceil(RESEND_COOLDOWN_S - (Date.now() - at) / 1000))
}

export function rememberPendingEmail(email) {
  try {
    sessionStorage.setItem(PENDING_EMAIL_KEY, email)
  } catch {
    /* ignore */
  }
}
export function pendingEmail() {
  try {
    return sessionStorage.getItem(PENDING_EMAIL_KEY) || ''
  } catch {
    return ''
  }
}
