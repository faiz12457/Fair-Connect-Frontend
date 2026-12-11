import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { AxiosError } from 'axios'

const token = (seconds = 900, id = 'a') => `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ exp: Date.now() / 1000 + seconds, id })).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')}.signature`
const user = { id: '1', name: 'Student', email: 'student@example.com', role: 'student', emailVerified: true, studentId: 's1', status: 'active' }
const reply = (config, data = {}, status = 200) => ({ config, status, statusText: '', headers: { 'content-type': 'application/json' }, data: { success: true, data } })
const failure = (config, status) => Promise.reject(new AxiosError('HTTP failure', 'ERR_BAD_RESPONSE', config, null, { ...reply(config, {}, status), data: '<html>Private stack trace</html>' }))
const deferred = () => { let resolve; const promise = new Promise((r) => { resolve = r }); return { promise, resolve } }
describe.each(['false', 'true'])('authentication with VITE_DEMO_MODE=%s', (demoMode) => {
let http, session, store, stop
beforeEach(async () => {
  vi.resetModules()
  vi.stubEnv('VITE_DEMO_MODE', demoMode)
  vi.stubGlobal('BroadcastChannel', undefined)
  localStorage.clear()
  sessionStorage.clear()
  vi.spyOn(Date, 'now').mockReturnValue(1800000000000)
  http = await import('../src/lib/http')
  session = await import('../src/lib/session')
  store = (await import('../src/store/store')).store
  stop = http.observeAuth((event) => {
    if (event.type === 'signedOut') store.dispatch({ type: 'auth/signedOut', payload: event.reason })
    if (event.type === 'connectionError') store.dispatch({ type: 'auth/connectionFailed' })
  })
})
afterEach(() => { stop?.(); vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.unstubAllGlobals() })

describe('protected transport', () => {
  it('attaches the latest usable token without refresh and restricts both clients to the backend', async () => {
    const current = token()
    localStorage.setItem('accessToken', current)
    const publicAdapter = vi.fn()
    http.publicAuthClient.defaults.adapter = publicAdapter
    http.apiClient.defaults.adapter = async (config) => {
      expect(config.headers.get('Authorization')).toBe(`Bearer ${current}`)
      expect(config.withCredentials).toBe(true)
      return reply(config)
    }
    await http.apiClient.get('/private')
    await expect(http.apiClient.get('https://evil.example/private')).rejects.toThrow('configured backend')
    await expect(http.publicAuthClient.post('https://evil.example/auth/login')).rejects.toThrow('configured backend')
    expect(publicAdapter).not.toHaveBeenCalled()
  })
  it.each([null, 'malformed', -10, 30, 'e30.e30.sig'])('refreshes unusable token %s before sending', async (old) => {
    if (old) localStorage.setItem('accessToken', typeof old === 'number' ? token(old) : old)
    const next = token(900, 'next')
    const order = []
    http.publicAuthClient.defaults.adapter = async (config) => {
      order.push('refresh')
      expect(config.url).toBe('/auth/refresh-token')
      expect(config.data).toBeUndefined()
      expect(config.headers.get('X-CSRF-Protection')).toBe('1')
      return reply(config, { accessToken: next, tokenType: 'Bearer' })
    }
    http.apiClient.defaults.adapter = async (config) => { order.push('protected'); expect(config.headers.get('Authorization')).toBe(`Bearer ${next}`); return reply(config) }
    await http.apiClient.get('/private')
    expect(order).toEqual(['refresh', 'protected'])
    expect(localStorage.getItem('accessToken')).toBe(next)
  })
  it('shares refresh among concurrent callers', async () => {
    const gate = deferred()
    http.publicAuthClient.defaults.adapter = vi.fn(async (config) => { await gate.promise; return reply(config, { accessToken: token(), tokenType: 'Bearer' }) })
    http.apiClient.defaults.adapter = async (config) => reply(config)
    const requests = Promise.all([http.apiClient.get('/a'), http.apiClient.get('/b'), http.apiClient.get('/c')])
    await vi.waitFor(() => expect(http.publicAuthClient.defaults.adapter).toHaveBeenCalledTimes(1))
    gate.resolve()
    await requests
    expect(http.publicAuthClient.defaults.adapter).toHaveBeenCalledTimes(1)
  })
  it('retries a protected 401 once, preserving method/body/params, then stops', async () => {
    localStorage.setItem('accessToken', token())
    http.publicAuthClient.defaults.adapter = vi.fn(async (config) => reply(config, { accessToken: token(900, 'next'), tokenType: 'Bearer' }))
    http.apiClient.defaults.adapter = vi.fn(async (config) => {
      expect(config.method).toBe('post')
      expect(JSON.parse(config.data)).toEqual({ value: 1 })
      expect(config.params).toEqual({ id: 2 })
      return failure(config, 401)
    })
    await expect(http.apiClient.post('/private', { value: 1 }, { params: { id: 2 } })).rejects.toThrow()
    expect(http.apiClient.defaults.adapter).toHaveBeenCalledTimes(2)
    expect(http.publicAuthClient.defaults.adapter).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem('accessToken')).toBeNull()
    expect(http.authBlocked()).toBe(true)
  })
  it('uses an updated token for delayed 401 without refreshing', async () => {
    localStorage.setItem('accessToken', token())
    const next = token(900, 'next')
    http.publicAuthClient.defaults.adapter = vi.fn()
    http.apiClient.defaults.adapter = vi.fn(async (config) => {
      if (!config._authRetry) { localStorage.setItem('accessToken', next); return failure(config, 401) }
      expect(config.headers.get('Authorization')).toBe(`Bearer ${next}`)
      return reply(config)
    })
    await http.apiClient.get('/private')
    expect(http.publicAuthClient.defaults.adapter).not.toHaveBeenCalled()
  })
  it.each([401, 403])('invalid refresh %s clears authentication once', async (status) => {
    const events = vi.fn()
    stop(); stop = http.observeAuth(events)
    http.publicAuthClient.defaults.adapter = vi.fn((config) => failure(config, status))
    await expect(http.apiClient.get('/private')).rejects.toThrow()
    await expect(http.apiClient.get('/private')).rejects.toThrow()
    expect(events).toHaveBeenCalledTimes(1)
    expect(http.publicAuthClient.defaults.adapter).toHaveBeenCalledTimes(1)
  })
  it.each([403, 404, 500])('does not refresh for protected %s', async (status) => {
    const current = token()
    localStorage.setItem('accessToken', current)
    http.publicAuthClient.defaults.adapter = vi.fn()
    http.apiClient.defaults.adapter = (config) => failure(config, status)
    await expect(http.apiClient.get('/private')).rejects.toThrow()
    expect(http.publicAuthClient.defaults.adapter).not.toHaveBeenCalled()
    expect(localStorage.getItem('accessToken')).toBe(current)
  })
  it.each([500, 'network'])('allows explicit retry after refresh %s without false logout', async (status) => {
    http.publicAuthClient.defaults.adapter = vi.fn((config) => status === 'network' ? Promise.reject(new AxiosError('Network Error')) : failure(config, status))
    http.apiClient.defaults.adapter = vi.fn(async (config) => reply(config, { user }))
    await session.bootstrapAuth()
    expect(store.getState().auth.bootstrap).toBe('error')
    expect(store.getState().auth.signOutReason).toBeNull()
    expect(http.apiClient.defaults.adapter).not.toHaveBeenCalled()
    http.publicAuthClient.defaults.adapter = async (config) => reply(config, { accessToken: token(), tokenType: 'Bearer' })
    await session.bootstrapAuth({ retry: true })
    expect(store.getState().auth.user).toEqual(user)
  })
  it('does not replay a request canceled during refresh', async () => {
    localStorage.setItem('accessToken', token())
    const gate = deferred()
    const controller = new AbortController()
    http.apiClient.defaults.adapter = vi.fn((config) => failure(config, 401))
    http.publicAuthClient.defaults.adapter = vi.fn(async (config) => { await gate.promise; return reply(config, { accessToken: token(900, 'next'), tokenType: 'Bearer' }) })
    const request = http.apiClient.get('/private', { signal: controller.signal }).catch((error) => error)
    await vi.waitFor(() => expect(http.publicAuthClient.defaults.adapter).toHaveBeenCalledTimes(1))
    controller.abort()
    gate.resolve()
    await request
    expect(http.apiClient.defaults.adapter).toHaveBeenCalledTimes(1)
  })
})

describe('account flows', () => {
  it('shows access denied for /me 403 while preserving credentials', async () => {
    localStorage.setItem('accessToken', token())
    http.publicAuthClient.defaults.adapter = vi.fn()
    http.apiClient.defaults.adapter = (config) => failure(config, 403)
    await session.bootstrapAuth()
    expect(store.getState().auth.bootstrap).toBe('forbidden')
    expect(store.getState().auth.connectionError).toBeNull()
    expect(localStorage.getItem('accessToken')).toBe(token())
    expect(http.publicAuthClient.defaults.adapter).not.toHaveBeenCalled()
  })
  it('ignores a late login and clears its cookie after logout', async () => {
    const gate = deferred()
    const paths = []
    http.publicAuthClient.defaults.adapter = async (config) => {
      paths.push(config.url)
      if (config.url === '/auth/login') { await gate.promise; return reply(config, { accessToken: token(), tokenType: 'Bearer', user }) }
      return reply(config)
    }
    http.apiClient.defaults.adapter = vi.fn()
    const { login } = await import('../src/lib/authApi')
    const signingIn = login({ email: user.email, password: 'secret1234' })
    await vi.waitFor(() => expect(paths).toEqual(['/auth/login']))
    const signingOut = session.logout()
    gate.resolve()
    expect((await signingIn).ok).toBe(false)
    expect(await signingOut).toEqual({ ok: true })
    expect(paths).toEqual(['/auth/login', '/auth/logout'])
    expect(localStorage.getItem('accessToken')).toBeNull()
    expect(store.getState().auth.user).toBeNull()
    expect(http.apiClient.defaults.adapter).not.toHaveBeenCalled()
  })
  it('a newer login wins over a pending refresh and bootstrap', async () => {
    const gate = deferred()
    const paths = []
    const current = token(900, 'current')
    http.publicAuthClient.defaults.adapter = async (config) => {
      paths.push(config.url)
      if (config.url === '/auth/refresh-token') { await gate.promise; return reply(config, { accessToken: token(), tokenType: 'Bearer' }) }
      return reply(config, { accessToken: current, tokenType: 'Bearer', user })
    }
    http.apiClient.defaults.adapter = async (config) => reply(config, { user })
    const booting = session.bootstrapAuth()
    await vi.waitFor(() => expect(paths).toEqual(['/auth/refresh-token']))
    const { login } = await import('../src/lib/authApi')
    const signingIn = login({ email: user.email, password: 'secret1234' })
    gate.resolve()
    await booting
    expect((await signingIn).ok).toBe(true)
    expect(localStorage.getItem('accessToken')).toBe(current)
    expect(store.getState().auth.user).toEqual(user)
  })
  it('ignores an old /me response after logout', async () => {
    localStorage.setItem('accessToken', token())
    const gate = deferred()
    http.apiClient.defaults.adapter = vi.fn(async (config) => { await gate.promise; return reply(config, { user }) })
    http.publicAuthClient.defaults.adapter = async (config) => reply(config)
    const booting = session.bootstrapAuth()
    await vi.waitFor(() => expect(http.apiClient.defaults.adapter).toHaveBeenCalledTimes(1))
    await session.logout()
    gate.resolve()
    await booting
    expect(store.getState().auth.user).toBeNull()
  })
  it('keeps registration, verification, resend and reset requests on the public client', async () => {
    const responses = {
      '/auth/register/student': [{ email: user.email, requiresVerification: true }, 201],
      '/auth/verify-email': [{ email: user.email, role: 'student', emailVerified: true }, 200],
      '/auth/resend-verification-email': [{ emailSent: true }, 200],
      '/auth/forgot-password': [{}, 200],
      '/auth/reset-password': [{}, 200],
    }
    localStorage.setItem('accessToken', token())
    http.publicAuthClient.defaults.adapter = vi.fn(async (config) => {
      expect(config.headers.get('Authorization')).toBeUndefined()
      expect(config.withCredentials).toBe(true)
      const [data, status] = responses[config.url]
      return reply(config, data, status)
    })
    http.apiClient.defaults.adapter = vi.fn()
    const auth = await import('../src/lib/authApi')
    expect((await auth.registerStudent({ name: 'Student', email: user.email, rollNo: 'abc', department: 'CS', password: 'secret1234', agree: true })).ok).toBe(true)
    expect((await auth.verifyEmail('verification-token')).ok).toBe(true)
    expect((await auth.resendVerification(user.email)).ok).toBe(true)
    expect((await auth.forgotPassword(user.email)).ok).toBe(true)
    expect((await auth.resetPassword({ token: 'reset-token', password: 'newsecret1234' })).ok).toBe(true)
    expect(http.publicAuthClient.defaults.adapter).toHaveBeenCalledTimes(5)
    expect(http.apiClient.defaults.adapter).not.toHaveBeenCalled()
  })
  it('stores nested login access token and gets authoritative identity from /me', async () => {
    http.publicAuthClient.defaults.adapter = async (config) => reply(config, { accessToken: token(), tokenType: 'Bearer', user, expiresIn: '15m' })
    http.apiClient.defaults.adapter = async (config) => { expect(config.url).toBe('/auth/me'); return reply(config, { user }) }
    const { login } = await import('../src/lib/authApi')
    expect(await login({ email: 'student@example.com', password: 'secret1234' })).toEqual({ ok: true, user })
    expect(localStorage.getItem('accessToken')).toBe(token())
    expect(JSON.stringify(store.getState().auth)).not.toContain('secret1234')
    expect(localStorage.getItem('refreshToken')).toBeNull()
  })
  it('public failures do not refresh or expose HTML', async () => {
    http.publicAuthClient.defaults.adapter = vi.fn(async (config) => ({ ...reply(config, {}, 401), data: '<html>private stack</html>', headers: { 'content-type': 'text/html' } }))
    const result = await http.postAuth('/auth/login', { email: 'a', password: 'b' })
    expect(result.ok).toBe(false)
    expect(result.message).not.toContain('<')
    expect(http.publicAuthClient.defaults.adapter).toHaveBeenCalledTimes(1)
  })
  it('deduplicates startup and does not authenticate on refresh alone', async () => {
    const gate = deferred()
    http.publicAuthClient.defaults.adapter = async (config) => reply(config, { accessToken: token(), tokenType: 'Bearer' })
    http.apiClient.defaults.adapter = vi.fn(async (config) => { await gate.promise; return reply(config, { user }) })
    const first = session.bootstrapAuth()
    expect(session.bootstrapAuth()).toBe(first)
    await vi.waitFor(() => expect(http.apiClient.defaults.adapter).toHaveBeenCalledTimes(1))
    expect(store.getState().auth.user).toBeNull()
    expect(store.getState().auth.bootstrap).toBe('loading')
    gate.resolve()
    await first
    expect(store.getState().auth.user).toEqual(user)
  })
  it('drains refresh before logout and never sends queued protected requests', async () => {
    const gate = deferred()
    const paths = []
    http.publicAuthClient.defaults.adapter = vi.fn(async (config) => {
      paths.push(config.url)
      if (config.url.includes('refresh')) { await gate.promise; return reply(config, { accessToken: token(), tokenType: 'Bearer' }) }
      expect(config.headers.get('X-CSRF-Protection')).toBe('1')
      return reply(config)
    })
    http.apiClient.defaults.adapter = vi.fn()
    const request = http.apiClient.get('/private').catch(() => {})
    await vi.waitFor(() => expect(paths).toEqual(['/auth/refresh-token']))
    const logout = session.logout()
    expect(http.authBlocked()).toBe(true)
    gate.resolve()
    await request
    expect(await logout).toEqual({ ok: true })
    expect(paths).toEqual(['/auth/refresh-token', '/auth/logout'])
    expect(localStorage.getItem('accessToken')).toBeNull()
    expect(http.apiClient.defaults.adapter).not.toHaveBeenCalled()
  })
  it('refreshes an expired token before logout-all', async () => {
    localStorage.setItem('accessToken', token(-100))
    const next = token(900, 'next')
    http.publicAuthClient.defaults.adapter = async (config) => reply(config, { accessToken: next, tokenType: 'Bearer' })
    http.apiClient.defaults.adapter = async (config) => {
      expect(config.url).toBe('/auth/logout-all')
      expect(config.headers.get('Authorization')).toBe(`Bearer ${next}`)
      expect(config.headers.get('X-CSRF-Protection')).toBe('1')
      return reply(config)
    }
    expect(await session.logoutAll()).toEqual({ ok: true })
    expect(localStorage.getItem('accessToken')).toBeNull()
  })
  it.each([false, true])('reports logout failure (all=%s) and clears local auth', async (all) => {
    localStorage.setItem('accessToken', token())
    http.publicAuthClient.defaults.adapter = (config) => failure(config, 500)
    http.apiClient.defaults.adapter = (config) => failure(config, 500)
    expect((await session.logout(all)).ok).toBe(false)
    expect(localStorage.getItem('accessToken')).toBeNull()
    expect(store.getState().auth.logoutError).toBeTruthy()
  })
  it('observes token changes and explicit logout across tabs', async () => {
    localStorage.setItem('accessToken', token())
    http.apiClient.defaults.adapter = async (config) => reply(config, { user })
    stop(); stop = session.startAuthSync()
    await session.bootstrapAuth()
    localStorage.setItem('fc-auth-logged-out', '1')
    localStorage.removeItem('accessToken')
    window.dispatchEvent(new StorageEvent('storage', { key: 'fc-auth-logged-out' }))
    expect(store.getState().auth.user).toBeNull()
    expect(http.authBlocked()).toBe(true)
    localStorage.setItem('accessToken', token(900, 'new-login'))
    localStorage.setItem('fc-auth-logged-out', '0')
    window.dispatchEvent(new StorageEvent('storage', { key: 'accessToken' }))
    expect(http.authBlocked()).toBe(false)
    expect(store.getState().auth.bootstrap).toBe('loading')
    await session.bootstrapAuth()
    expect(store.getState().auth.user).toEqual(user)
  })
})

it('ignores persisted demo identity and signs out through the backend', async () => {
  sessionStorage.setItem('fairconnect-session', 'u_admin')
  const { getSessionUser, actions } = await import('../src/store/store')
  expect(getSessionUser()).toBeNull()
  store.dispatch({ type: 'auth/signedIn', payload: { user } })
  expect(getSessionUser()).toEqual(user)
  http.publicAuthClient.defaults.adapter = vi.fn(async (config) => reply(config))
  expect((await actions.logout()).ok).toBe(true)
  expect(http.publicAuthClient.defaults.adapter.mock.calls[0][0].url).toBe('/auth/logout')
  expect(getSessionUser()).toBeNull()
})
})
