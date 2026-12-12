import api from '../../../../api.js'

const path = '/api/v1/students/me'

async function request(promise) {
  try {
    const { data } = await promise
    if (!data?.success || !data.data) throw new Error(data?.message || 'Unexpected student response.')
    return data.data
  } catch (error) {
    throw new Error(error.response?.data?.message || error.message || 'Student request failed.')
  }
}

// Only send editable fields. Identity, onboarding state, privacy and files are server-managed.
export function profileFields(values) {
  const fields = ['name', 'phone', 'batch', 'semester', 'cgpa', 'skills', 'certifications', 'bio', 'fyp', 'links']
  const body = Object.fromEntries(fields.filter(key => key in values).map(key => [key, values[key]]))
  if (body.phone) body.phone = body.phone.replace(/[\s()-]/g, '')
  if (body.links) {
    body.links = Object.fromEntries(['github', 'linkedin', 'portfolio'].map(key => {
      const url = body.links[key]?.trim() || ''
      return [key, url && !/^https?:\/\//i.test(url) ? 'https://' + url : url]
    }))
  }
  return body
}

export const getProfile = () => request(api.get(path))
export const updateProfile = values => request(api.patch(path, profileFields(values)))
export const completeOnboarding = values => request(api.post(path + '/onboarding', profileFields(values)))
export const updatePrivacy = patch => request(api.patch(path + '/privacy', patch))

export function uploadResume(file) {
  const data = new FormData()
  data.append('resume', file)
  return request(api.post(path + '/resume', data))
}

export async function downloadResume() {
  const { download } = await request(api.get(path + '/resume'))
  if (!download?.url || new URL(download.url).protocol !== 'https:') {
    throw new Error('Resume download is unavailable.')
  }
  window.location.assign(download.url)
}
