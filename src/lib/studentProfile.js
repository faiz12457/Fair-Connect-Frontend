export const profileFields = [
  ['name', 'Full name'], ['phone', 'Phone'], ['batch', 'Batch'],
  ['semester', 'Semester'], ['cgpa', 'CGPA'], ['bio', 'Bio'],
  ['skills', 'Skills'], ['certifications', 'Certifications'],
  ['fyp.title', 'Project title'], ['fyp.abstract', 'Project abstract'],
  ['fyp.stack', 'Project stack'], ['fyp.supervisor', 'Supervisor'],
  ['links.github', 'GitHub'], ['links.linkedin', 'LinkedIn'], ['links.portfolio', 'Portfolio'],
]
const arrays = new Set(['skills', 'certifications', 'fyp.stack'])
export const getField = (object, path) => path.split('.').reduce((value, key) => value?.[key], object)
export const isArrayField = (path) => arrays.has(path)
export function profileDraft(profile) {
  return Object.fromEntries(profileFields.map(([path]) => {
    const value = getField(profile, path)
    return [path, arrays.has(path) ? (Array.isArray(value) ? value.join('\n') : '') : String(value ?? '')]
  }))
}
export function safeProfileUrl(value, httpsOnly = false) {
  try {
    const url = new URL(value)
    return (httpsOnly ? url.protocol === 'https:' : ['http:', 'https:'].includes(url.protocol)) && !url.username && !url.password
  } catch { return false }
}
export function profilePayload(draft, baseline) {
  const original = profileDraft(baseline)
  const errors = {}
  const patch = {}
  for (const [path] of profileFields) {
    const raw = draft[path]
    let value = typeof raw === 'string' ? raw.trim() : raw
    if (arrays.has(path)) {
      value = typeof raw === 'string' ? (raw.trim() ? raw.split('\n').map((item) => item.trim()) : []) : raw
      if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || !item.trim())) errors[path] = 'Enter one nonempty item per line.'
    } else if (path === 'semester' || path === 'cgpa') {
      if (value === '' && raw === original[path]) continue
      const number = Number(value)
      if ((typeof raw !== 'string' && typeof raw !== 'number') || value === '' || !Number.isFinite(number) || (path === 'semester' ? !Number.isInteger(number) || number < 1 || number > 8 : number < 0 || number > 4)) errors[path] = path === 'semester' ? 'Enter a whole number from 1 to 8.' : 'Enter a number from 0 to 4.'
      value = number
    } else if (typeof value !== 'string') errors[path] = 'Enter text.'
    else if (path === 'name' && !value) errors[path] = 'Enter your name.'
    else if (path === 'phone' && value && !/^\+?\d{7,15}$/.test(value)) errors[path] = 'Use 7–15 digits, with an optional leading +.'
    else if (path.startsWith('links.') && value && !safeProfileUrl(value)) errors[path] = 'Enter an HTTP or HTTPS URL without a username or password.'
    const saved = getField(baseline, path) ?? (arrays.has(path) ? [] : '')
    if (JSON.stringify(value) === JSON.stringify(saved)) continue
    const [parent, child] = path.split('.')
    if (child) (patch[parent] ||= {})[child] = value
    else patch[parent] = value
  }
  return { patch, errors }
}
export function validateResume(files) {
  if (files.length !== 1) return 'Choose exactly one PDF file.'
  const file = files[0]
  if (!file.size) return 'The PDF is empty. Choose a nonempty file.'
  if (file.size > 5242880) return 'Choose a PDF no larger than 5 MiB (5 MB).'
  if (!/\.pdf$/i.test(file.name)) return 'The filename must end in .pdf.'
  if (file.type !== 'application/pdf') return file.type ? 'Choose a PDF with type application/pdf.' : 'Your browser could not identify this file as PDF. Export it as PDF and select it again.'
  return null
}
