import { API_BASE_URL } from './config.js'
import axios from 'axios'

import { readToken, writeToken, usableToken, logoutBlocked, setLogoutBlocked } from './tokenStorage'

const options = { baseURL: API_BASE_URL, timeout: 20000, withCredentials: true }
export const publicAuthClient = axios.create(options)
export const apiClient = axios.create(options)
export const csrfConfig = { headers: { 'X-CSRF-Protection': '1' } }
let generation = 0
let blocked = logoutBlocked()
let refreshPromise
let refreshGeneration
let cookieQueue = Promise.resolve()
// Serialize cookie-changing operations so a late login/refresh cannot undo logout.
export function cookieRequest(path, body, config = {}, client = publicAuthClient) {
  const operation = generation
  const request = cookieQueue.catch(() => {}).then(() => {
    assertGeneration(operation)
    return client.post(path, body, config)
  })
  cookieQueue = request.catch(() => {})
  return request
}
let listener = () => {}
export const observeAuth = (fn) => { listener = fn; return () => { listener = () => {} } }
export const authGeneration = () => generation
export const authBlocked = () => blocked
export function invalidateAuth(reason = 'expired') {
  generation++
  blocked = true
  setLogoutBlocked(true)
  writeToken(null)
  listener({ type: 'signedOut', reason })
}
export function beginLogin() {
  blocked = true
  listener({ type: 'signedOut', reason: null })
  return ++generation
}
export function acceptLogin(token, operation) {
  assertGeneration(operation)
  writeToken(token)
  blocked = false
  setLogoutBlocked(false)
}
export function assertGeneration(operation) {
  if (operation !== generation) throw new axios.CanceledError('Authentication changed.')
}
export const pendingRefresh = () => refreshPromise
export function adoptStorageToken() {
  generation++
  blocked = logoutBlocked() || !readToken()
}
function restrictBackend(config) {
  const origin = typeof window === 'undefined' ? 'http://localhost' : window.location.origin
  const backend = new URL(API_BASE_URL || '/', origin)
  const target = new URL(axios.getUri(config), origin)
  const prefix = backend.pathname.replace(/\/$/, '')
  if (!['http:', 'https:'].includes(target.protocol) || target.origin !== backend.origin || target.username || target.password || !(target.pathname === prefix || target.pathname.startsWith(prefix + '/'))) throw new Error('Requests must use the configured backend.')
  config.withCredentials = true
  return config
}
publicAuthClient.interceptors.request.use((config) => {
  restrictBackend(config)
  config.headers.delete('Authorization')
  return config
})
export function refreshAccessToken() {
  if (blocked) return Promise.reject(new axios.CanceledError('Please sign in to continue.'))
  if (refreshPromise && refreshGeneration === generation) return refreshPromise
  refreshGeneration = generation
  const operation = generation
  const promise = (async () => {
    try {
      const response = await cookieRequest('/auth/refresh-token', undefined, csrfConfig)
      assertGeneration(operation)
      const data = response.data?.data
      if (response.data?.success !== true || data?.tokenType !== 'Bearer' || !usableToken(data?.accessToken)) throw new Error('Invalid refresh response')
      writeToken(data.accessToken)
      return data.accessToken
    } catch (error) {
      assertGeneration(operation)
      if ([401, 403].includes(error.response?.status)) invalidateAuth()
      else if (!axios.isCancel(error)) listener({ type: 'connectionError' })
      throw error
    }
  })().finally(() => { if (refreshPromise === promise) refreshPromise = undefined })
  refreshPromise = promise
  return promise
}
apiClient.interceptors.request.use(async (config) => {
  restrictBackend(config)
  if (config._logoutGeneration === generation && config.url === '/auth/logout-all' && blocked) return config
  if (blocked) throw new axios.CanceledError('Please sign in to continue.')
  const operation = config._authGeneration ?? generation
  assertGeneration(operation)
  config.signal?.throwIfAborted()
  const token = usableToken(readToken()) ? readToken() : await refreshAccessToken()
  assertGeneration(operation)
  config.signal?.throwIfAborted()
  config._authGeneration = operation
  config._authToken = token
  config.headers.set('Authorization', 'Bearer ' + token)
  return config
})
apiClient.interceptors.response.use((response) => {
  assertGeneration(response.config._authGeneration ?? response.config._logoutGeneration)
  return response
}, async (error) => {
  const config = error.config
  if (axios.isCancel(error) || !config || error.response?.status !== 401 || config._logoutGeneration != null) throw error
  assertGeneration(config._authGeneration)
  config.signal?.throwIfAborted()
  if (config._authRetry) { invalidateAuth(); throw error }
  config._authRetry = true
  const latest = readToken()
  const token = latest !== config._authToken && usableToken(latest) ? latest : await refreshAccessToken()
  assertGeneration(config._authGeneration)
  config.signal?.throwIfAborted()
  config.headers.set('Authorization', 'Bearer ' + token)
  return apiClient.request(config)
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
    const response = await (isLogin ? cookieRequest : (url, data, config) => publicAuthClient.post(url, data, config))(path, body, { validateStatus: () => true })
    const contentType = response.headers['content-type'] || ''
    let json = null
    if (/\bapplication\/(?:[\w.-]+\+)?json\b/i.test(contentType)) {
      try { json = typeof response.data === 'string' ? JSON.parse(response.data) : response.data } catch { /* malformed response */ }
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

// Each module owns its clients; discard pending results when Vite replaces it.
if (import.meta.hot) import.meta.hot.dispose(() => {
  generation++
  blocked = true
  listener = () => {}
  publicAuthClient.interceptors.request.clear()
  apiClient.interceptors.request.clear()
  apiClient.interceptors.response.clear()
})
