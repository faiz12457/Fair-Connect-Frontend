/**
 * Auth boundary for the future backend (see docs/BACKEND_ARCHITECTURE.md §5.2–5.4 and §7.3).
 *
 * Every function is async and resolves to `{ ok, code?, message?, ... }` using the same error codes
 * as the API, so screens don't change when the HTTP implementation replaces the demo adapter:
 *
 * | Function                         | HTTP (planned)                                         |
 * |----------------------------------|--------------------------------------------------------|
 * | registerStudent(values)          | POST /api/v1/auth/register/student      → 202          |
 * | registerRecruiter(values)        | POST /api/v1/auth/register/recruiter    → 202          |
 * | resendVerification(email)        | POST /api/v1/auth/verify-email/resend   → 202 always   |
 * | verifyEmail(token)               | POST /api/v1/auth/verify-email          → 200, no session |
 * | adminResendVerification(id)      | POST /api/v1/admin/students/:id/resend-verification → 202 |
 *
 * Only the demo adapter exists in this prototype. It is backed by the local store and simulates the
 * email provider with an in-app "demo inbox" (state.emailOutbox). No real email is sent.
 */
import { actions } from '@/store/store'

export const AUTH_MODE = 'demo'

/** Resend button cooldown, mirrored by the backend rate limit. */
export const RESEND_COOLDOWN_S = 60

const LATENCY_MS = 400
const delay = (ms = LATENCY_MS) => new Promise((r) => setTimeout(r, ms))

async function demo(fn) {
  await delay()
  try {
    return fn()
  } catch (e) {
    return { ok: false, code: 'NETWORK', message: e?.message || 'Something went wrong. Try again.' }
  }
}

export const registerStudent = (values) => demo(() => actions.registerStudent(values))
export const registerRecruiter = (values) => demo(() => actions.registerRecruiter(values))
export const resendVerification = (email) => demo(() => actions.resendVerification(email))
export const verifyEmail = (token) => demo(() => actions.consumeEmailToken(token))
export const adminResendVerification = (studentId) => demo(() => actions.adminResendVerification(studentId))

// ---------- resend cooldown (per email, per tab) ----------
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
