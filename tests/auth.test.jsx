import React, { StrictMode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes } from 'react-router'
import { apiClient, postAuth } from '@/lib/http'
import { registerStudent, verifyEmail, resendVerification, cooldownLeft, markResent, RESEND_MESSAGE } from '@/lib/authApi'
import { actions, getSessionUser, store } from '@/store/store'
import { authActions } from '@/store/authSlice'
import { studentRegisterSchema } from '@/lib/schemas'
import RegisterStudent from '@/pages/public/RegisterStudent'
import VerifyEmail from '@/pages/public/VerifyEmail'
import Login from '@/pages/public/Login'
import ResendButton from '@/components/shared/ResendButton'

vi.mock('@/components/shared/AuthLayout', () => ({ default: ({ children }) => <main>{children}</main> }))

const values = { name: 'Test Student', email: 'test@uol.edu.pk', rollNo: 'BSCS-F21-118', department: 'BSCS', password: 'TestPass123!', agree: true }
function respond(status, data, type = 'application/json') {
  apiClient.defaults.adapter = vi.fn(async (config) => ({ config, status, statusText: '', headers: { 'content-type': type }, data: typeof data === 'string' ? data : JSON.stringify(data) }))
  return apiClient.defaults.adapter
}
const success = (data) => ({ success: true, data, message: 'Success' })
function mount(element, path = '/verify-email') {
  window.history.replaceState({}, '', path)
  return render(<StrictMode><Provider store={store}><MemoryRouter initialEntries={[path]}>{element}</MemoryRouter></Provider></StrictMode>)
}
beforeEach(() => {
  sessionStorage.clear()
  store.dispatch(authActions.restorePreferences({}))
  respond(200, success({ emailSent: true }))
})

describe('Axios auth contract', () => {
  it('posts exactly the documented registration fields and never stores a password or creates a session', async () => {
    const adapter = respond(201, success({ email: values.email, requiresVerification: true }))
    const result = await registerStudent({ ...values, name: ' Test Student ', email: ' TEST@UOL.EDU.PK ', rollNo: ' bscs-f21-118 ', role: 'admin', batch: 'ignore' })
    expect(result.ok).toBe(true)
    const config = adapter.mock.calls[0][0]
    expect(config.url).toBe('/auth/register/student')
    expect(config.method).toBe('post')
    expect(JSON.parse(config.data)).toEqual(values)
    expect(config.withCredentials).toBe(false)
    expect(config.headers.get('Authorization')).toBeUndefined()
    expect(config.headers.get('Content-Type')).toBe('application/json')
    expect(getSessionUser()).toBeNull()
    expect(store.getState().domain.users).toEqual([])
    expect(JSON.stringify(store.getState())).not.toContain(values.password)
    expect(JSON.stringify(sessionStorage)).not.toContain(values.password)
  })
  it('sends raw verification tokens unchanged and coalesces concurrent calls', async () => {
    let finish
    const adapter = apiClient.defaults.adapter = vi.fn((config) => new Promise((resolve) => { finish = () => resolve({ config, status: 200, headers: { 'content-type': 'application/json' }, data: JSON.stringify(success({ email: values.email, role: 'student', emailVerified: true })) }) }))
    const token = 'RAW+/single-use-token'
    const first = verifyEmail(token)
    const second = verifyEmail(token)
    expect(first).toBe(second)
    expect(adapter).toHaveBeenCalledTimes(1)
    expect(JSON.parse(adapter.mock.calls[0][0].data)).toEqual({ token })
    expect(adapter.mock.calls[0][0].url).toBe('/auth/verify-email')
    finish()
    expect((await first).ok).toBe(true)
    expect(JSON.stringify(store.getState())).not.toContain(token)
    expect(getSessionUser()).toBeNull()
  })
  it.each(['', '   ', null])('does not POST an empty token %s', async (token) => {
    const adapter = respond(200, success({}))
    expect((await verifyEmail(token)).code).toBe('TOKEN_INVALID')
    expect(adapter).not.toHaveBeenCalled()
  })
  it('uses the exact resend route and normalized email', async () => {
    const adapter = respond(200, success({ emailSent: true }))
    expect((await resendVerification(' TEST@UOL.EDU.PK ')).ok).toBe(true)
    expect(adapter.mock.calls[0][0].url).toBe('/auth/resend-verification-email')
    expect(JSON.parse(adapter.mock.calls[0][0].data)).toEqual({ email: values.email })
  })
  it.each(['TOKEN_INVALID', 'TOKEN_EXPIRED', 'TOKEN_SUPERSEDED', 'ALREADY_VERIFIED'])('recognizes JSON message %s', async (code) => {
    respond(400, { success: false, message: code })
    expect((await verifyEmail('test-token')).code).toBe(code)
  })
  it.each([400, 409, 500, 502])('handles HTML HTTP %s without exposing HTML or stack traces', async (status) => {
    respond(status, '<html><pre>Error: secret\n at controller.js:1</pre></html>', 'text/html')
    const result = await postAuth('/auth/verify-email', { token: 'test' })
    expect(result.ok).toBe(false)
    expect(result.status).toBe(status)
    expect(result.message).not.toMatch(/secret|controller|<html>/)
  })
  it('handles the minimal missing-email JSON response', async () => {
    respond(400, { success: false, message: 'Email address is required.' })
    expect((await resendVerification('')).message).toBe('Email address is required.')
  })
  it('rejects malformed JSON and incomplete success responses', async () => {
    respond(200, '{')
    expect((await verifyEmail('test')).code).toBe('INVALID_RESPONSE')
    respond(201, success({}))
    expect((await registerStudent(values)).code).toBe('INVALID_RESPONSE')
  })
  it('ends loading after network failure and permits retry', async () => {
    apiClient.defaults.adapter = vi.fn(async () => { throw new Error('Network Error') })
    expect((await registerStudent(values)).code).toBe('NETWORK')
    expect(store.getState().auth.requests.register.status).toBe('failed')
    respond(201, success({ email: values.email, requiresVerification: true }))
    expect((await registerStudent(values)).ok).toBe(true)
  })
  it('retains the 60 second cooldown in Redux if storage is unavailable', () => {
    vi.useFakeTimers()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('disabled') })
    markResent(values.email)
    expect(cooldownLeft(values.email)).toBe(60)
    vi.advanceTimersByTime(60000)
    expect(cooldownLeft(values.email)).toBe(0)
  })
  it('does not load demo records or allow local login in live mode', () => {
    expect(actions.login('ayesha.rehman@student.uol.edu.pk', 'demo1234').ok).toBe(false)
    expect(actions.loginAs('u_admin').ok).toBe(false)
    expect(store.getState().session.userId).toBeNull()
    expect(store.getState().domain.emailTokens).toEqual([])
  })
})

describe('registration validation', () => {
  it('accepts all UOL subdomains and trims roll numbers', async () => {
    await expect(studentRegisterSchema().validate({ ...values, email: 'test@cs.student.uol.edu.pk', rollNo: ' bscs-f21-118 ' })).resolves.toBeDefined()
  })
  it.each([{ agree: false }, { agree: 'true' }, { name: 'a'.repeat(81) }, { email: 'test@eviluol.edu.pk' }, { email: 'test@uol.edu.pk.evil.com' }, { department: 'Other' }, { rollNo: 'bad' }, { password: 'short' }])('rejects invalid fields %j', async (patch) => {
    await expect(studentRegisterSchema().validate({ ...values, ...patch })).rejects.toBeDefined()
  })
})

describe('auth screens', () => {
  it('shows missing/empty-token states without making requests', async () => {
    const adapter = respond(200, success({}))
    const view = mount(<VerifyEmail />)
    expect(screen.getByText('Verification link required')).toBeDefined()
    expect(adapter).not.toHaveBeenCalled()
    view.unmount()
    mount(<VerifyEmail />, '/verify-email?token=')
    await screen.findByText('This link isn’t valid')
    expect(adapter).not.toHaveBeenCalled()
  })
  it('verifies once under StrictMode and removes the token from the visible URL', async () => {
    const adapter = respond(200, success({ email: values.email, role: 'student', emailVerified: true }))
    mount(<VerifyEmail />, '/verify-email?token=single-use')
    await screen.findByText('Email verified')
    expect(adapter).toHaveBeenCalledTimes(1)
    expect(window.location.search).not.toContain('token')
  })
  it('offers an email input when an expired-token response has no email', async () => {
    respond(400, { message: 'TOKEN_EXPIRED' })
    mount(<VerifyEmail />, '/verify-email?token=expired')
    await screen.findByText('This link has expired')
    expect(screen.getByLabelText('Email')).toBeDefined()
  })
  it('does not claim resend success or start cooldown on an error', async () => {
    respond(500, '<html>SMTP failure</html>', 'text/html')
    mount(<VerifyEmail />)
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: values.email } })
    fireEvent.click(screen.getByRole('button', { name: 'Send a new link' }))
    await screen.findByText(/service could not complete/)
    expect(cooldownLeft(values.email)).toBe(0)
    expect(screen.queryByText('Request received')).toBeNull()
  })
  it('uses generic resend success and disables the button for 60 seconds', async () => {
    mount(<VerifyEmail />)
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: values.email } })
    fireEvent.click(screen.getByRole('button', { name: 'Send a new link' }))
    await screen.findByRole('heading', { name: 'Request received' })
    expect(screen.getAllByText(RESEND_MESSAGE).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /Resend in/ }).disabled).toBe(true)
  })
  it('prevents duplicate resend clicks and resets loading on rejection', async () => {
    let reject
    const send = vi.fn(() => new Promise((_, fail) => { reject = fail }))
    mount(<ResendButton email={values.email} send={send} />)
    const button = screen.getByRole('button', { name: 'Resend verification email' })
    fireEvent.click(button)
    fireEvent.click(button)
    expect(send).toHaveBeenCalledTimes(1)
    await act(async () => reject(new Error('offline')))
    expect(button.disabled).toBe(false)
    expect(cooldownLeft(values.email)).toBe(0)
  })
  it('posts agree=true from the form and reaches check-inbox without signing in', async () => {
    const adapter = respond(201, success({ email: values.email, requiresVerification: true }))
    mount(<Routes><Route path="/register/student" element={<RegisterStudent />} /><Route path="/verify-email" element={<VerifyEmail />} /></Routes>, '/register/student')
    for (const [label, value] of [['Full name', values.name], ['University email', values.email], ['Roll number', values.rollNo], ['Password', values.password]]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } })
    }
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await screen.findByText('Check your inbox')
    expect(adapter).toHaveBeenCalledTimes(1)
    expect(JSON.parse(adapter.mock.calls[0][0].data).agree).toBe(true)
    expect(getSessionUser()).toBeNull()
    expect(screen.queryByText('Demo inbox')).toBeNull()
  })
  it('shows a truthful unavailable state for login', () => {
    mount(<Login />, '/login')
    expect(screen.getByText('Sign-in is not available yet')).toBeDefined()
    expect(screen.queryByText('Demo accounts')).toBeNull()
  })
})
