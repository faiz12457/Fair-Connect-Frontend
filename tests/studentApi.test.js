import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AxiosError } from 'axios'
const token = (id = 'a') => `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ exp: Date.now() / 1000 + 900, id })).replace(/=/g, '')}.signature`
const reply = (config, data) => ({ config, status: 200, headers: {}, data: { success: true, data } })
const reject = (config, status, data = '<html>Private stack</html>') => Promise.reject(new AxiosError('Failed', 'ERR_BAD_RESPONSE', config, null, { config, status, data }))
const profile = { name: 'Student', onboarded: false }
let http, api
beforeEach(async () => {
  vi.resetModules()
  localStorage.clear()
  localStorage.setItem('accessToken', token())
  http = await import('../src/lib/http')
  api = (await import('../src/lib/studentApi')).studentApi
})
afterEach(() => vi.restoreAllMocks())
describe('student transport', () => {
  it('uses all six exact endpoints, unwraps once, and attaches authentication', async () => {
    const calls = []
    http.apiClient.defaults.adapter = async (config) => {
      calls.push([config.method, config.url])
      expect(config.headers.get('Authorization')).toBe('Bearer ' + token())
      return reply(config, { profile, privacy: { showCgpa: false, showLinks: true }, resume: {}, download: {} })
    }
    // Keep the token stable across asynchronous calls.
    vi.spyOn(Date, 'now').mockReturnValue(Date.now())
    localStorage.setItem('accessToken', token())
    expect(await api.getProfile()).toEqual(profile)
    expect(await api.updateProfile({ name: 'Changed' })).toEqual(profile)
    await api.completeOnboarding()
    await api.updatePrivacy({ showCgpa: false })
    await api.uploadResume(new File(['pdf'], 'resume.pdf', { type: 'application/pdf' }))
    await api.getResume()
    expect(calls).toEqual([['get', '/api/v1/students/me'], ['patch', '/api/v1/students/me'], ['post', '/api/v1/students/me/onboarding'], ['patch', '/api/v1/students/me/privacy'], ['post', '/api/v1/students/me/resume'], ['get', '/api/v1/students/me/resume']])
  })
  it('sends explicit empty onboarding JSON and top-level privacy booleans', async () => {
    http.apiClient.defaults.adapter = async (config) => {
      expect(JSON.parse(config.data)).toEqual(config.url.endsWith('privacy') ? { showCgpa: false } : {})
      return reply(config, { profile, privacy: { showCgpa: false, showLinks: true } })
    }
    await api.completeOnboarding()
    await api.updatePrivacy({ showCgpa: false })
  })
  it('shares one refresh for simultaneous 401s and reconstructs multipart without a content type', async () => {
    const file = new File(['%PDF-1.7\n%%EOF'], 'resume.pdf', { type: 'application/pdf' })
    const forms = []
    const counts = {}
    http.publicAuthClient.defaults.adapter = vi.fn(async (config) => {
      expect(config.url).toBe('/auth/refresh-token')
      expect(config.withCredentials).toBe(true)
      return reply(config, { accessToken: token('new'), tokenType: 'Bearer' })
    })
    http.apiClient.defaults.adapter = async (config) => {
      counts[config.url] = (counts[config.url] || 0) + 1
      if (config.method === 'post') {
        expect(config.data).toBeInstanceOf(FormData)
        expect([...config.data.keys()]).toEqual(['resume'])
        expect(config.data.get('resume').name).toBe(file.name)
        expect(config.data.get('resume').size).toBe(file.size)
        expect(config.headers.get('Content-Type')).toBe(false)
        forms.push(config.data)
      }
      if (!config._authRetry) return reject(config, 401)
      return reply(config, { profile, resume: {}, download: {} })
    }
    await Promise.all([api.getProfile(), api.uploadResume(file)])
    expect(http.publicAuthClient.defaults.adapter).toHaveBeenCalledTimes(1)
    expect(Object.values(counts)).toEqual([2, 2])
    expect(forms[0]).not.toBe(forms[1])
  })
  it.each([400, 403, 404, 409, 413, 500, 502])('does not refresh on %s and safely normalizes HTML', async (status) => {
    http.publicAuthClient.defaults.adapter = vi.fn()
    http.apiClient.defaults.adapter = (config) => reject(config, status)
    const error = await api.getProfile().catch((err) => err)
    expect(error.status).toBe(status)
    expect(error.message).not.toContain('<html>')
    expect(http.publicAuthClient.defaults.adapter).not.toHaveBeenCalled()
  })
  it('maps recognized field errors only', async () => {
    http.apiClient.defaults.adapter = (config) => reject(config, 400, { message: 'Validation failed.', errors: [{ path: 'semester', message: 'Invalid semester.' }, { path: 'password', message: 'Secret' }] })
    await expect(api.updateProfile({ semester: 9 })).rejects.toMatchObject({ fields: { semester: 'Invalid semester.' } })
  })
  it('rejects stale account and aborted requests', async () => {
    let release
    http.apiClient.defaults.adapter = (config) => new Promise((resolve) => { release = () => resolve(reply(config, { profile })) })
    const request = api.getProfile().catch((error) => error)
    await vi.waitFor(() => expect(release).toBeTypeOf('function'))
    http.invalidateAuth()
    release()
    expect((await request).code).toBe('ERR_CANCELED')
    const controller = new AbortController()
    controller.abort()
    await expect(api.getProfile(controller.signal)).rejects.toMatchObject({ code: 'ERR_CANCELED' })
  })
})
