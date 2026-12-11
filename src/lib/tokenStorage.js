export function readToken() {
  try { return typeof window === 'undefined' ? null : window.localStorage.getItem('accessToken') } catch { return null }
}
export function writeToken(token) {
  if (typeof window === 'undefined') return
  if (token) window.localStorage.setItem('accessToken', token)
  else { try { window.localStorage.removeItem('accessToken') } catch { /* storage unavailable */ } }
}
export function logoutBlocked() {
  try { return typeof window !== 'undefined' && window.localStorage.getItem('fc-auth-logged-out') === '1' } catch { return false }
}
export function setLogoutBlocked(value) {
  try { if (typeof window !== 'undefined') window.localStorage.setItem('fc-auth-logged-out', value ? '1' : '0') } catch { /* current tab remains blocked */ }
}
export function tokenExpiry(token) {
  try {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return null
    const segment = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const claims = JSON.parse(atob(segment.padEnd(Math.ceil(segment.length / 4) * 4, '=')))
    const expiry = claims.exp * 1000
    return typeof claims.exp === 'number' && Number.isFinite(expiry) ? expiry : null
  } catch { return null }
}
export const usableToken = (token) => (tokenExpiry(token) ?? 0) > Date.now() + 30000
