import { createSeed } from '@/data/seed'
import { store } from '@/redux/store'
import { useSelector } from 'react-redux'
import { selectLoginUser } from '@/redux/slices/studentAuth/studentAuthSlice'
import { selectStudent } from '@/redux/slices/student/studentSlice'

import { toast } from '@/lib/toast'

export { toast }

// Sample records supply display data only. Session and profile data come from Redux.
const collections = createSeed()

export function useStore() {
  return collections
}

export function useSession() {
  const user = useSelector(selectLoginUser)
  const student = useSelector(selectStudent)
  const companyId = user?.role === 'recruiter' && (
    user.companyId || collections.users.find(u => u.role === 'recruiter' && u.email === user.email)?.companyId
  )
  const company = collections.companies.find(c => c.id === companyId) || null
  return { user: user?.role === 'student' && !student ? null : user, student, company }
}

export function homeFor(user) {
  return { student: '/student', recruiter: '/recruiter', admin: '/admin', super_admin: '/super-admin' }[user?.role] || '/login'
}

export const isEmailVerified = user => !!user && user.emailVerified !== false
export const userForStudent = (s, id) => s.users.find(user => user.studentId === id)
export const isShareReady = (s, student) => {
  const user = userForStudent(s, student?.id)
  return isEmailVerified(user) && user.status === 'active' && student?.onboarded
}
export function stallFor(s, fairId, companyId) {
  return s.stalls.find((st) => st.fairId === fairId && st.companyId === companyId) || null
}
export function currentFair(s = collections) {
  return s.fairs.find((f) => f.status === 'live') || s.fairs.find((f) => f.status === 'upcoming') || s.fairs[0]
}

/**
 * Validates a share request. Student identity comes from the session only —
 * never from the QR payload or request body.
 */
export function validateShare(companyId, fairId, code, s = collections) {
  const user = store.getState().studentAuth.loginUser
  const fair = s.fairs.find((f) => f.id === fairId)
  const company = s.companies.find((c) => c.id === companyId)
  if (!fair || !company || !fair.companyIds.includes(companyId)) return fail('invalid', 'This QR code is not recognised for any fair.')
  const stall = stallFor(s, fairId, companyId)
  if (!stall || stall.qr.status === 'none') return fail('invalid', 'This company has no active stall QR for this fair.')
  if (stall.qr.status === 'revoked') return fail('revoked', 'This stall QR has been revoked by the organisers.')
  if (code && code !== stall.qr.code) return fail('expired', 'This QR has been replaced with a newer one.')
  if (!user) return fail('signed_out', 'Sign in to share your profile.')
  if (user.role !== 'student') return fail('not_student', 'Only students can share a profile with a company.')
  const student = selectStudent(store.getState())
  if (!isEmailVerified(user)) return fail('email_unverified', 'Confirm your university email before sharing your profile.', { email: user.email })
  if (fair.status !== 'live') return fail('not_live', fair.status === 'upcoming' ? 'The fair has not started yet.' : 'This fair has ended.')
  if (!student?.onboarded) return fail('onboarding', 'Finish setting up your profile to share it with companies.')
  if (student.privacy.hiddenFairs.includes(fairId)) return fail('hidden', 'You have turned off profile visibility for this fair.')
  const existing = s.interactions.find((i) => i.studentId === student.id && i.companyId === companyId && i.fairId === fairId)
  if (existing) return fail('already', 'You already shared your profile with this company.', { interaction: existing })
  return { ok: true, fair, company, stall, student }
}

const fail = (code, message, extra = {}) => ({ ok: false, code, message, ...extra })

export const actions = {
  async readOnly() {
    toast({ title: 'Sample records are read-only.', tone: 'info' })
  },
}
