import { store, homeFor } from '@/store/store'
import { authActions } from '@/store/authSlice'
import { apiClient } from '@/lib/http'
import { API_BASE_URL } from '@/lib/config'

// Decoding exp is only for expiry UX, never signature verification.
export function tokenExpiry(accessToken, expiresIn) {
  try {
    const segment = accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const claims = JSON.parse(atob(segment))
    if (typeof claims.exp === 'number' && Number.isFinite(claims.exp)) return claims.exp * 1000
  } catch { /* fall back to the server's configured duration */ }
  if (typeof expiresIn === 'number' && Number.isFinite(expiresIn)) return Date.now() + expiresIn * 1000
  const match = typeof expiresIn === 'string' && expiresIn.trim().match(/^(\d+(?:\.\d+)?)\s*(ms|milliseconds?|s|seconds?|m|minutes?|h|hours?|d|days?|w|weeks?|y|years?)?$/i)
  if (!match) return null
  const unit = (match[2] || 'ms').toLowerCase()
  const scale = unit.startsWith('ms') || unit.startsWith('millisecond') ? 1
    : unit.startsWith('s') ? 1000 : unit.startsWith('m') ? 60000 : unit.startsWith('h') ? 3600000
      : unit.startsWith('d') ? 86400000 : unit.startsWith('w') ? 604800000 : 31557600000
  const expiresAt = Date.now() + Number(match[1]) * scale
  return Number.isFinite(expiresAt) ? expiresAt : null
}

export function loginDestination(user, returnTo) {
  const fallback = homeFor(user)
  if (!returnTo || typeof returnTo !== 'string' || !returnTo.startsWith('/') || /[\\\u0000-\u0020]/.test(returnTo) || returnTo.startsWith('//')) return fallback
  try {
    const url = new URL(returnTo, window.location.origin)
    const path = decodeURIComponent(url.pathname)
    if (url.origin !== window.location.origin || /[\\\u0000-\u0020]/.test(path) || path.startsWith('//') || path.split('/').some((part) => part === '.' || part === '..')) return fallback
    const ownRole = fallback !== '/login' && (path === fallback || path.startsWith(fallback + '/'))
    const studentLink = user?.role === 'student' && (/^\/c\/[^/]+\/[^/]+\/?$/.test(path) || /^\/fair\/[^/]+\/checkin\/?$/.test(path))
    return ownRole || studentLink ? url.pathname + url.search + url.hash : fallback
  } catch { return fallback }
}

export function expireSession() {
  const { accessToken, expiresAt } = store.getState().auth
  if (accessToken && expiresAt <= Date.now()) store.dispatch(authActions.signedOut('expired'))
}

// No refresh endpoint exists. Expiry clears memory and the route guard requests login.
let expiryTimer
let scheduledExpiry
const scheduleExpiry = () => {
  const { expiresAt } = store.getState().auth
  if (expiresAt === scheduledExpiry) return
  scheduledExpiry = expiresAt
  clearTimeout(expiryTimer)
  if (!expiresAt) return
  const check = () => {
    const remaining = expiresAt - Date.now()
    if (remaining <= 0) expireSession()
    else expiryTimer = setTimeout(check, Math.min(remaining, 2147483647))
  }
  check()
}
const unsubscribe = store.subscribe(scheduleExpiry)
window.addEventListener('focus', expireSession)
document.addEventListener('visibilitychange', expireSession)
if (import.meta.hot) import.meta.hot.dispose(() => {
  unsubscribe()
  clearTimeout(expiryTimer)
  window.removeEventListener('focus', expireSession)
  document.removeEventListener('visibilitychange', expireSession)
})
scheduleExpiry()

// Reserved for actual protected endpoints when their contracts are available.
// Public auth calls never carry a bearer token. Never use a global Axios header.
export async function protectedRequest(config) {
  expireSession()
  const { accessToken } = store.getState().auth
  if (!accessToken) throw new Error('Please sign in to continue.')
  const backend = new URL(API_BASE_URL || '/', window.location.origin)
  const target = new URL(apiClient.getUri(config), window.location.origin)
  const prefix = backend.pathname.replace(/\/$/, '')
  if (!['http:', 'https:'].includes(target.protocol) || target.origin !== backend.origin || target.username || target.password || !(target.pathname === prefix || target.pathname.startsWith(prefix + '/'))) {
    throw new Error('Protected requests must use the configured backend.')
  }
  const response = await apiClient.request({ ...config, headers: { ...config.headers, Authorization: `Bearer ${accessToken}` } })
  if (response.status === 401 && store.getState().auth.accessToken === accessToken) store.dispatch(authActions.signedOut('expired'))
  return response
}
