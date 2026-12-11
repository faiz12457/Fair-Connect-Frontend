import { actions, store } from '@/store/store'
import { authActions } from '@/store/authSlice'
import { DEMO_MODE } from '@/lib/config'
import { beginLogin, acceptLogin, assertGeneration, pendingRefresh, postAuth } from '@/lib/http'
import { sha256Hex } from '@/lib/adminInvites'
import { bootstrapAuth, validUser } from '@/lib/session'
import { usableToken } from '@/lib/tokenStorage'

export const AUTH_MODE = DEMO_MODE ? 'demo' : 'live'
export const PASSWORD_RESET_MESSAGE = 'If an eligible account exists for this email, a password reset link will be sent.'
export const forgotPassword = (email) => postAuth('/auth/forgot-password', { email: email.trim().toLowerCase() })
export const resetPassword = ({ token, password }) => postAuth('/auth/reset-password', { token, password })
export const RESEND_MESSAGE = 'If an unverified account exists for this email, a verification link will be sent.'

/** Resend button cooldown, mirrored by the backend rate limit. */
export const RESEND_COOLDOWN_S = 60

const LATENCY_MS = 400
const delay = (ms = LATENCY_MS) => new Promise((r) => setTimeout(r, ms))

async function demo(fn) {
  if (!DEMO_MODE) return { ok: false, code: 'UNAVAILABLE', message: 'This feature is not available yet.' }
  await delay()
  try {
    return fn()
  } catch (e) {
    return { ok: false, code: 'NETWORK', message: e?.message || 'Something went wrong. Try again.' }
  }
}

// Keep credentials and raw tokens in the request closure, never Redux action payloads.
const inFlight = new Map()
export function login({ email, password }) {
  if (DEMO_MODE) return demo(() => actions.login(email.trim().toLowerCase(), password))
  if (inFlight.has('login')) return inFlight.get('login')
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || password.length === 0) {
    return Promise.resolve({ ok: false, code: 'VALIDATION', message: 'Email and password are required.' })
  }
  const mail = email.trim().toLowerCase()
  const operation = beginLogin()
  const refreshing = pendingRefresh()
  store.dispatch(authActions.requestStarted('login'))
  const promise = (async () => {
    await refreshing?.catch(() => {})
    assertGeneration(operation)
    const response = await postAuth('/auth/login', { email: mail, password })
    assertGeneration(operation)
    let result = response
    if (response.ok) {
      const { accessToken, user, tokenType } = response
      if (response.status !== 200 || tokenType !== 'Bearer' || !usableToken(accessToken) || !validUser(user) || user.emailVerified !== true) {
        result = { ok: false, code: 'INVALID_RESPONSE', message: 'The server returned an unexpected sign-in response. Please try again.' }
      } else {
        acceptLogin(accessToken, operation)
        // Resolve identity from the authoritative current-user endpoint before routing.
        await bootstrapAuth({ retry: true })
        assertGeneration(operation)
        const account = store.getState().auth.user
        result = account ? { ok: true, user: account } : { ok: false, code: 'NETWORK', message: 'Signed in, but your account could not be loaded. Retry connecting below.' }
      }
    }
    store.dispatch(authActions.requestFinished({ operation: 'login', ok: result.ok, message: result.message }))
    return result.ok ? result : { ...result, email: mail }
  })().catch(() => {
    const result = { ok: false, code: 'AUTH_CHANGED', message: 'Sign-in could not finish. Please try again.', email: mail }
    store.dispatch(authActions.requestFinished({ operation: 'login', ok: false, message: result.message }))
    return result
  })
    .finally(() => inFlight.delete('login'))
  inFlight.set('login', promise)
  return promise
}

function request(operation, key, path, body) {
  if (inFlight.has(key)) return inFlight.get(key)
  store.dispatch(authActions.requestStarted(operation))
  const promise = postAuth(path, body).then((response) => {
    const valid = operation === 'register' ? response.status === 201 && typeof response.email === 'string' && response.requiresVerification === true
      : operation === 'verify' ? response.status === 200 && typeof response.email === 'string' && response.role === 'student' && response.emailVerified === true
      : response.status === 200 && response.emailSent === true
    const result = response.ok && !valid
      ? { ok: false, code: 'INVALID_RESPONSE', message: 'The server returned an unexpected response. Please try again.' }
      : response
    store.dispatch(authActions.requestFinished({ operation, ok: result.ok, message: result.message }))
    return result
  }).finally(() => inFlight.delete(key))
  inFlight.set(key, promise)
  return promise
}
export function registerStudent(values) {
  if (DEMO_MODE) return demo(() => actions.registerStudent(values))
  const body = {
    name: values.name.trim(), email: values.email.trim().toLowerCase(),
    rollNo: values.rollNo.trim().toUpperCase(), department: values.department,
    password: values.password, agree: values.agree === true,
  }
  return request('register', 'register', '/auth/register/student', body)
}
export const registerRecruiter = (values) => demo(() => actions.registerRecruiter(values))
export function resendVerification(email) {
  const mail = email.trim().toLowerCase()
  if (DEMO_MODE) return demo(() => actions.resendVerification(mail))
  return request('resend', 'resend:' + mail, '/auth/resend-verification-email', { email: mail })
}
export function verifyEmail(token) {
  if (!token || !token.trim()) return Promise.resolve({ ok: false, code: 'TOKEN_INVALID', message: 'This verification link is missing its token.' })
  if (DEMO_MODE) return demo(() => actions.consumeEmailToken(token))
  return request('verify', 'verify:' + token, '/auth/verify-email', { token })
}
export const adminResendVerification = (studentId) => demo(() => actions.adminResendVerification(studentId))

// Administrator invitations: the raw token from the link is hashed before lookup, as the backend will.
async function hashOrNull(token) {
  return token ? sha256Hex(token) : null
}
export async function inspectInvite(token) {
  if (!DEMO_MODE) return { ok: false, code: 'UNAVAILABLE', message: 'Invitations are not available yet.' }
  await delay()
  try {
    return actions.inspectAdminInvitation(await hashOrNull(token))
  } catch (e) {
    return { ok: false, code: 'NETWORK', message: e?.message || 'Something went wrong. Try again.' }
  }
}
export async function acceptInvite({ token, name, password }) {
  if (!DEMO_MODE) return { ok: false, code: 'UNAVAILABLE', message: 'Invitations are not available yet.' }
  await delay()
  try {
    return actions.acceptAdminInvitation({ tokenHash: await hashOrNull(token), name, password })
  } catch (e) {
    return { ok: false, code: 'NETWORK', message: e?.message || 'Something went wrong. Try again.' }
  }
}

// Only non-secret UI preferences survive a reload, separated from demo mode.
const COOLDOWN_KEY = 'fc-' + AUTH_MODE + '-resend-at'
const PENDING_EMAIL_KEY = 'fc-' + AUTH_MODE + '-pending-email'
try {
  const saved = JSON.parse(sessionStorage.getItem(COOLDOWN_KEY) || '{}')
  const resendAt = Object.fromEntries(Object.entries(saved || {}).filter(([, at]) => typeof at === 'number' && Number.isFinite(at)))
  store.dispatch(authActions.restorePreferences({ pendingEmail: sessionStorage.getItem(PENDING_EMAIL_KEY) || '', resendAt }))
} catch { /* storage unavailable */ }
const normalizeEmail = (email) => (email || '').trim().toLowerCase()
export function markResent(email) {
  store.dispatch(authActions.resendRecorded({ email: normalizeEmail(email), at: Date.now() }))
  try { sessionStorage.setItem(COOLDOWN_KEY, JSON.stringify(store.getState().auth.resendAt)) } catch { /* Redux retains cooldown */ }
}
export function cooldownLeft(email) {
  const at = store.getState().auth.resendAt[normalizeEmail(email)]
  return at ? Math.max(0, Math.ceil(RESEND_COOLDOWN_S - (Date.now() - at) / 1000)) : 0
}
export function rememberPendingEmail(email) {
  const mail = normalizeEmail(email)
  store.dispatch(authActions.pendingEmailChanged(mail))
  try { sessionStorage.setItem(PENDING_EMAIL_KEY, mail) } catch { /* Redux retains email */ }
}
export const pendingEmail = () => store.getState().auth.pendingEmail
