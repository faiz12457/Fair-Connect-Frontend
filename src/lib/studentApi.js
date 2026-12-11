import axios from 'axios'
import { apiClient } from './http'
import { profileFields } from './studentProfile'

const root = '/api/v1/students/me'
const object = (value) => value && typeof value === 'object' && !Array.isArray(value)
const safeText = (value) => typeof value === 'string' && value.length < 500 && !/[<>]|\n\s*at\s/.test(value)
export function studentError(error) {
  if (axios.isCancel(error)) return error
  const status = error.response?.status ?? error.status
  const body = error.response?.data
  const fallback = status === 403 ? 'Your account is not eligible to access this student profile.'
    : status === 404 ? 'Student profile or resume unavailable. Please check your account.'
      : status === 413 ? 'Choose a PDF no larger than 5 MiB (5 MB).'
        : status === 409 ? 'The saved data changed. Review the current data before trying again.'
          : status >= 500 ? 'The service could not complete the request. Please try again.'
            : 'Unable to complete the request. Check your connection and try again.'
  const result = new Error(safeText(body?.message) ? body.message : fallback)
  result.status = status
  result.fields = {}
  const recognized = new Set(profileFields.map(([path]) => path))
  for (const item of Array.isArray(body?.errors) ? body.errors : []) {
    if (recognized.has(item?.path) && safeText(item.message)) result.fields[item.path] = item.message
    else if (['email', 'rollNo', 'department', 'userId'].includes(item?.path)) result.message = 'Stored account information is invalid. Contact support to correct your registered identity.'
  }
  return result
}
async function request(method, suffix = '', data, signal, extra = {}) {
  try {
    const response = await apiClient.request({ method, url: root + suffix, data, signal, ...extra })
    const envelope = response.data
    if (response.status !== 200 || envelope?.success !== true || !object(envelope.data)) throw new Error('Unexpected student API response.')
    return envelope.data
  } catch (error) { throw studentError(error) }
}
function profile(data) {
  if (!object(data.profile) || typeof data.profile.name !== 'string' || typeof data.profile.onboarded !== 'boolean') throw new Error('Unexpected student profile response. Please retry.')
  return data.profile
}
function resume(data) {
  if (!object(data.resume) || !object(data.download)) throw new Error('Unexpected resume response. Check the saved resume before retrying.')
  return data
}
export const studentApi = {
  getProfile: async (signal) => profile(await request('get', '', undefined, signal)),
  updateProfile: async (patch, signal) => profile(await request('patch', '', patch, signal)),
  completeOnboarding: async (patch = {}, signal) => profile(await request('post', '/onboarding', patch, signal)),
  updatePrivacy: async (patch, signal) => {
    const data = await request('patch', '/privacy', patch, signal)
    if (!object(data.privacy) || typeof data.privacy.showCgpa !== 'boolean' || typeof data.privacy.showLinks !== 'boolean') throw new Error('Unexpected privacy response. Please reload to check your settings.')
    return data.privacy
  },
  uploadResume: async (file, signal) => resume(await request('post', '/resume', undefined, signal, {
    // Recreate the multipart body for the one permitted authentication replay.
    transformRequest: [(_data, headers) => {
      headers.setContentType(false)
      const form = new FormData()
      form.append('resume', file, file.name)
      return form
    }],
  })),
  getResume: async (signal) => resume(await request('get', '/resume', undefined, signal)),
}
