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

export async function postAuth(path, body) {
  try {
    const response = await apiClient.post(path, body)
    const contentType = response.headers['content-type'] || ''
    let json = null
    if (/\bapplication\/(?:[\w.-]+\+)?json\b/i.test(contentType)) {
      try { json = JSON.parse(response.data) } catch { /* malformed response */ }
    }
    if (response.status < 200 || response.status >= 300 || json?.success === false) {
      // Never expose Express's HTML error page/stack trace. JSON messages are text only.
      const message = typeof json?.message === 'string' && json.message.length < 500 && !/[<>]|\n\s*at\s/.test(json.message)
        ? json.message : fallback(response.status)
      return { ok: false, status: response.status, code: tokenCodes.has(message) ? message : `HTTP_${response.status}`, message }
    }
    if (json?.success !== true || !json.data || typeof json.data !== 'object') {
      return { ok: false, code: 'INVALID_RESPONSE', message: 'The server returned an unexpected response. Please try again.' }
    }
    return { ...json.data, ok: true, status: response.status, message: json.message }
  } catch {
    return { ok: false, code: 'NETWORK', message: 'Could not reach the server. Check your connection and try again. If you submitted registration, check your inbox before retrying.' }
  }
}
