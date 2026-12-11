import { store, homeFor } from '@/store/store'
import { authActions } from '@/store/authSlice'
import { DEMO_MODE } from './config'
import { apiClient, cookieRequest, csrfConfig, observeAuth, authGeneration, assertGeneration, authBlocked, invalidateAuth, pendingRefresh, refreshAccessToken, adoptStorageToken } from './http'
import { readToken, usableToken, logoutBlocked } from './tokenStorage'
export { tokenExpiry } from './tokenStorage'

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

export const protectedRequest = (config) => apiClient.request(config)
export const validUser = (user) => user && ['id', 'name', 'email'].every((key) => typeof user[key] === 'string' && user[key].trim()) && ['student', 'recruiter', 'admin', 'super_admin'].includes(user.role) && typeof user.emailVerified === 'boolean'
let bootstrapPromise
let bootstrapGeneration
export function bootstrapAuth({ retry = false } = {}) {
  if (DEMO_MODE || authBlocked()) return Promise.resolve()
  if (bootstrapPromise && bootstrapGeneration === authGeneration()) return bootstrapPromise
  bootstrapGeneration = authGeneration()
  if (!retry && store.getState().auth.bootstrap === 'ready') return Promise.resolve()
  const operation = authGeneration()
  store.dispatch(authActions.bootstrapStarted())
  const promise = (async () => {
    try {
      const response = await apiClient.get('/auth/me')
      assertGeneration(operation)
      const user = response.data?.data?.user
      if (response.data?.success !== true || !validUser(user)) throw new Error('Invalid account response')
      store.dispatch(authActions.signedIn({ user }))
    } catch (error) {
      if (operation === authGeneration() && !authBlocked()) {
        store.dispatch(error.response?.status === 403 ? authActions.accessDenied() : authActions.connectionFailed())
      }
    }
  })().finally(() => { if (bootstrapPromise === promise) bootstrapPromise = undefined })
  bootstrapPromise = promise
  return promise
}
export async function logout(all = false) {
  let token
  if (all) {
    try { token = usableToken(readToken()) ? readToken() : await refreshAccessToken() }
    catch { return { ok: false, message: 'Could not authorize sign out on all devices. Please retry.' } }
  }
  const refreshing = pendingRefresh()
  invalidateAuth('logout')
  const operation = authGeneration()
  bootstrapPromise = undefined
  try {
    await refreshing?.catch(() => {})
    assertGeneration(operation)
    const response = all
      ? await cookieRequest('/auth/logout-all', undefined, { ...csrfConfig, headers: { ...csrfConfig.headers, Authorization: 'Bearer ' + token }, _logoutGeneration: operation }, apiClient)
      : await cookieRequest('/auth/logout', undefined, csrfConfig)
    assertGeneration(operation)
    if (response.data?.success !== true) throw new Error('Invalid logout response')
    store.dispatch(authActions.logoutResult(null))
    return { ok: true }
  } catch {
    const message = all ? 'Signed out locally, but sign out on other devices was not confirmed. Sign in again to retry.' : 'Signed out locally, but the server cookie could not be cleared. Retry server sign out.'
    if (operation === authGeneration()) store.dispatch(authActions.logoutResult({ message, all }))
    return { ok: false, message }
  }
}
export const logoutAll = () => logout(true)
export function startAuthSync() {
  if (DEMO_MODE || typeof window === 'undefined') return () => {}
  const stop = observeAuth((event) => {
    if (event.type === 'signedOut') store.dispatch(authActions.signedOut(event.reason))
    if (event.type === 'connectionError') store.dispatch(authActions.connectionFailed())
  })
  const sync = (event) => {
    if (!['accessToken', 'fc-auth-logged-out', null].includes(event.key)) return
    adoptStorageToken()
    bootstrapPromise = undefined
    if (logoutBlocked() || !readToken()) store.dispatch(authActions.signedOut('logout'))
    else void bootstrapAuth({ retry: true })
  }
  window.addEventListener('storage', sync)
  if (authBlocked()) store.dispatch(authActions.signedOut('logout'))
  else void bootstrapAuth()
  return () => { stop(); window.removeEventListener('storage', sync) }
}
