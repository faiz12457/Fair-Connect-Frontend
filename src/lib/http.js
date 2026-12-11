import { API_BASE_URL } from './config.js'
import axios from 'axios'

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: false,
  responseType: 'text',
  // Express may return HTML. Parse only after inspecting Content-Type.
  transformResponse: [(data) => data],
  validateStatus: () => true,
})

const fallback = (status) => {
  if (status === 400) return 'The request could not be accepted. Check your details or request a new verification link.'
  if (status === 409) return 'This email or roll number is already registered. If you previously registered, request a verification link.'
  if (status === 429) return 'Too many requests. Please wait before trying again.'
  if (status >= 500) return 'The service could not complete the request. Registration may have been saved; check your inbox or request another verification link.'
  return 'The request could not be completed. Please try again.'
}
const tokenCodes = new Set(['TOKEN_INVALID', 'ALREADY_VERIFIED', 'TOKEN_SUPERSEDED', 'TOKEN_EXPIRED'])
const loginMessages = {
  'Email and password are required.': 'VALIDATION',
  'Invalid email address.': 'VALIDATION',
  'Invalid email or password.': 'INVALID_CREDENTIALS',
  'Your account is suspended or disabled.': 'ACCOUNT_UNAVAILABLE',
  'Please verify your email before logging in.': 'unverified',
}
const loginFallback = (status) => status === 403
  ? 'Unable to sign in. Your account may require verification or may be unavailable.'
  : status >= 500 ? 'Unable to sign in right now. Please try again later.'
    : 'Unable to sign in. Check your email and password.'

export async function postAuth(path, body) {
  const isLogin = path === '/auth/login'
  const isReset = path === '/auth/reset-password'
  const isRecovery = isReset || path === '/auth/forgot-password'
  const recoveryFallback = isReset
    ? 'We could not reset your password. Try again, or request a new link.'
    : 'We could not request a reset link. Please try again.'
  try {
    const response = await apiClient.post(path, body, { withCredentials: isLogin || isRecovery })
    const contentType = response.headers['content-type'] || ''
    let json = null
    if (/\bapplication\/(?:[\w.-]+\+)?json\b/i.test(contentType)) {
      try { json = JSON.parse(response.data) } catch { /* malformed response */ }
    }
    if (response.status < 200 || response.status >= 300 || json?.success === false) {
      if (isRecovery) {
        const safeMessages = {
          'Invalid or expired password reset link.': 'TOKEN_INVALID',
          'Password must contain at least 8 characters.': 'VALIDATION',
          'Password must not exceed 72 UTF-8 bytes.': 'VALIDATION',
        }
        const recognized = isReset && Object.hasOwn(safeMessages, json?.message)
        return { ok: false, code: recognized ? safeMessages[json.message] : `HTTP_${response.status}`, message: recognized ? json.message : recoveryFallback }
      }
      if (isLogin) {
        const code = Object.hasOwn(loginMessages, json?.message) ? loginMessages[json.message] : `HTTP_${response.status}`
        return { ok: false, status: response.status, code, message: Object.hasOwn(loginMessages, json?.message) ? json.message : loginFallback(response.status) }
      }
      // Never expose Express's HTML error page/stack trace. JSON messages are text only.
      const message = typeof json?.message === 'string' && json.message.length < 500 && !/[<>]|\n\s*at\s/.test(json.message)
        ? json.message : fallback(response.status)
      return { ok: false, status: response.status, code: tokenCodes.has(message) ? message : `HTTP_${response.status}`, message }
    }
    if (isRecovery) {
      return response.status === 200 && json?.success === true && json.data && typeof json.data === 'object' && !Array.isArray(json.data)
        ? { ok: true }
        : { ok: false, code: 'INVALID_RESPONSE', message: recoveryFallback }
    }
    if (json?.success !== true || !json.data || typeof json.data !== 'object') {
      return { ok: false, code: 'INVALID_RESPONSE', message: 'The server returned an unexpected response. Please try again.' }
    }
    return { ...json.data, ok: true, status: response.status, message: json.message }
  } catch {
    if (isRecovery) return { ok: false, code: 'NETWORK', message: recoveryFallback }
    if (isLogin) return { ok: false, code: 'NETWORK', message: 'Unable to reach the server. Please try again.' }
    return { ok: false, code: 'NETWORK', message: 'Could not reach the server. Check your connection and try again. If you submitted registration, check your inbox before retrying.' }
  }
}
