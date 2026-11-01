import { useSyncExternalStore } from 'react'
import { createSeed } from '@/data/seed'
import { bestJobMatch } from '@/lib/match'
import { uid } from '@/lib/format'
import {
  DEFAULT_ZONES,
  emptyQr,
  NEW_ZONE,
  STALL_LIMITS,
  MAX_ZONES,
  ZONE_LABEL_LIMITS,
  defaultZoneFor,
  makeStall,
  nextStallNumbers,
  nextZoneId,
  normalizeZoneLabel,
  stallRange,
  zoneLabelTaken,
  zonesFor,
} from '@/lib/stalls'

const KEY = 'fairconnect-demo-v1'
const SESSION_KEY = 'fairconnect-session'
const VERSION = 3

// ---------- migrations ----------
// Each step upgrades persisted demo data by one version. Steps are idempotent and chained,
// so data saved by any older build loads without being discarded.
const ACADEMIC_AUDIT = new Set(['Uploaded registrar records', 'Verified student', 'Flagged student', 'Ran registrar match'])
const MIGRATIONS = {
  // v1 → v2: zones become per-fair data (needed to add stall slots / new zones later).
  1: (d) => {
    d.fairs?.forEach((f) => {
      if (!Array.isArray(f.zones) || !f.zones.length) f.zones = structuredClone(DEFAULT_ZONES)
    })
  },
  // v2 → v3: academic verification removed; university email verification is the only requirement.
  2: (d) => {
    delete d.registrar
    d.students?.forEach((st) => {
      delete st.verification
      delete st.verificationNote
    })
    d.fairs?.forEach((f) => {
      if (f.policy) delete f.policy.requireVerification
    })
    const fallbackAt = d.meta?.seededAt || new Date().toISOString()
    d.users?.forEach((u) => {
      if (u.emailVerified === undefined) u.emailVerified = true
      if (u.emailVerifiedAt === undefined) {
        const st = u.studentId && d.students?.find((x) => x.id === u.studentId)
        u.emailVerifiedAt = u.emailVerified ? st?.createdAt || fallbackAt : null
      }
    })
    if (!Array.isArray(d.emailTokens)) d.emailTokens = []
    if (!Array.isArray(d.emailOutbox)) d.emailOutbox = []
    d.notifications = (d.notifications || [])
      .map((n) => {
        if (n.kind !== 'verify') return n
        if (n.id === 'n1')
          return { ...n, kind: 'account', title: 'University email verified', body: 'Your FairConnect account is active. Complete your profile before the fair.' }
        return null // artefacts of the removed academic review process
      })
      .filter(Boolean)
    d.audit = (d.audit || []).filter((a) => !ACADEMIC_AUDIT.has(a.action))
  },
}

export function migrate(data) {
  let v = Number(data?.version) || 0
  if (v < 1 || v > VERSION) return null
  while (v < VERSION) {
    MIGRATIONS[v]?.(data)
    v += 1
    data.version = v
  }
  return data
}

// ---------- persistence + cross-tab sync ----------
function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed.version === VERSION) return parsed
    const upgraded = migrate(parsed)
    if (upgraded) localStorage.setItem(KEY, JSON.stringify(upgraded))
    return upgraded
  } catch {
    return null
  }
}

const loaded = load()
let state = loaded || createSeed()
if (!loaded) localStorage.setItem(KEY, JSON.stringify(state))

const listeners = new Set()
const notify = () => listeners.forEach((l) => l())
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('fairconnect') : null
const eventListeners = new Set()

function reloadFromStorage(event) {
  const next = load()
  if (next) {
    state = next
    notify()
  }
  if (event) eventListeners.forEach((l) => l(event))
}
channel?.addEventListener('message', (e) => reloadFromStorage(e.data?.event))
window.addEventListener('storage', (e) => {
  if (e.key === KEY) reloadFromStorage()
})

function commit(mutator, event) {
  const draft = structuredClone(state)
  const result = mutator(draft)
  state = draft
  localStorage.setItem(KEY, JSON.stringify(state))
  notify()
  channel?.postMessage({ type: 'sync', event })
  if (event) eventListeners.forEach((l) => l(event, true))
  return result
}

export function getState() {
  return state
}
export function useStore() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => state,
  )
}
/** Subscribe to domain events (fired locally and from other tabs). */
export function onStoreEvent(fn) {
  eventListeners.add(fn)
  return () => eventListeners.delete(fn)
}

// ---------- session (per tab) ----------
const sessionListeners = new Set()
let sessionUserId = sessionStorage.getItem(SESSION_KEY)
function setSession(userId) {
  sessionUserId = userId
  if (userId) sessionStorage.setItem(SESSION_KEY, userId)
  else sessionStorage.removeItem(SESSION_KEY)
  sessionListeners.forEach((l) => l())
}
export function getSessionUser() {
  return state.users.find((u) => u.id === sessionUserId) || null
}
export function useSession() {
  const s = useStore()
  const id = useSyncExternalStore(
    (l) => (sessionListeners.add(l), () => sessionListeners.delete(l)),
    () => sessionUserId,
  )
  const user = s.users.find((u) => u.id === id) || null
  return {
    user,
    student: user?.studentId ? s.students.find((st) => st.id === user.studentId) : null,
    company: user?.companyId ? s.companies.find((c) => c.id === user.companyId) : null,
  }
}
export function homeFor(user) {
  if (!user) return '/login'
  if (user.role === 'student') return '/student'
  if (user.role === 'recruiter') return '/recruiter'
  return '/admin'
}

// ---------- toasts ----------
// Rendering lives in React Toastify; the adapter keeps the original toast() API for existing imports.
export { toast } from '@/lib/toast'

// ---------- helpers ----------
const now = () => new Date().toISOString()
function pushNote(d, to, title, body, link, kind = 'info') {
  d.notifications.unshift({ id: uid('n'), to, title, body, link, at: now(), read: false, kind })
}
function audit(d, action, target, actor) {
  const u = getSessionUser()
  d.audit.unshift({ id: uid('a'), at: now(), actor: actor || u?.name || 'System', action, target })
}
const fail = (code, message, extra = {}) => ({ ok: false, code, message, ...extra })
const normEmail = (email) => (email || '').trim().toLowerCase()
const normRoll = (roll) => (roll || '').trim().toUpperCase()

/** Accounts created before email verification existed have no flag and count as verified. */
export const isEmailVerified = (user) => !!user && user.emailVerified !== false
export function userForStudent(s, studentId) {
  return s.users.find((u) => u.studentId === studentId) || null
}
/** A student can share at stalls once their university email is verified, the account is active and onboarding is done. */
export function isShareReady(s, student) {
  if (!student) return false
  const user = userForStudent(s, student.id)
  return isEmailVerified(user) && user.status === 'active' && !!student.onboarded
}

// ---------- email verification (prototype stand-in for the backend ActionToken + email provider) ----------
export const EMAIL_TOKEN_TTL_MS = 24 * 3600 * 1000
export const RESEND_LIMIT_PER_HOUR = 3
function randomToken() {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
function sendEmail(d, to, kind, extra = {}) {
  const subject = kind === 'verify' ? 'Verify your FairConnect email' : 'You already have a FairConnect account'
  const link = extra.link || (kind === 'verify' ? '' : '/login')
  d.emailOutbox.unshift({ id: uid('mail'), to, kind, subject, link, at: now(), ...extra })
}
/** Supersedes earlier open links for the user, then issues a fresh 24 h token and "emails" it. */
function issueVerifyToken(d, user, at = Date.now()) {
  d.emailTokens.forEach((t) => {
    if (t.userId === user.id && !t.usedAt && !t.supersededAt) t.supersededAt = new Date(at).toISOString()
  })
  const token = randomToken()
  d.emailTokens.push({ token, userId: user.id, purpose: 'email_verify', createdAt: new Date(at).toISOString(), expiresAt: new Date(at + EMAIL_TOKEN_TTL_MS).toISOString(), usedAt: null, supersededAt: null })
  sendEmail(d, user.email, 'verify', { link: `/verify-email?token=${token}`, token, userId: user.id })
  return token
}
const issuesInLastHour = (s, userId) => s.emailTokens.filter((t) => t.userId === userId && Date.now() - new Date(t.createdAt).getTime() < 3600 * 1000).length
/** Duplicate sign-ups never change the existing account: unverified → fresh link, verified → "account exists" email. */
function handleExistingSignup(d, existing) {
  if (existing.emailVerified === false) {
    if (issuesInLastHour(d, existing.id) < RESEND_LIMIT_PER_HOUR) issueVerifyToken(d, existing)
  } else sendEmail(d, existing.email, 'account_exists', { userId: existing.id })
}

export function stallFor(s, fairId, companyId) {
  return s.stalls.find((st) => st.fairId === fairId && st.companyId === companyId) || null
}
export function currentFair(s = state) {
  return s.fairs.find((f) => f.status === 'live') || s.fairs.find((f) => f.status === 'upcoming') || s.fairs[0]
}

/**
 * Validates a share request. Student identity comes from the session only —
 * never from the QR payload or request body.
 */
export function validateShare(companyId, fairId, code, s = state) {
  const user = s.users.find((u) => u.id === sessionUserId)
  const fair = s.fairs.find((f) => f.id === fairId)
  const company = s.companies.find((c) => c.id === companyId)
  if (!fair || !company || !fair.companyIds.includes(companyId)) return fail('invalid', 'This QR code is not recognised for any fair.')
  const stall = stallFor(s, fairId, companyId)
  if (!stall || stall.qr.status === 'none') return fail('invalid', 'This company has no active stall QR for this fair.')
  if (stall.qr.status === 'revoked') return fail('revoked', 'This stall QR has been revoked by the organisers.')
  if (code && code !== stall.qr.code) return fail('expired', 'This QR has been replaced with a newer one.')
  if (!user) return fail('signed_out', 'Sign in to share your profile.')
  if (user.role !== 'student') return fail('not_student', 'Only students can share a profile with a company.')
  const student = s.students.find((st) => st.id === user.studentId)
  if (!isEmailVerified(user)) return fail('email_unverified', 'Confirm your university email before sharing your profile.', { email: user.email })
  if (fair.status !== 'live') return fail('not_live', fair.status === 'upcoming' ? 'The fair has not started yet.' : 'This fair has ended.')
  if (!student?.onboarded) return fail('onboarding', 'Finish setting up your profile to share it with companies.')
  if (student.privacy.hiddenFairs.includes(fairId)) return fail('hidden', 'You have turned off profile visibility for this fair.')
  const existing = s.interactions.find((i) => i.studentId === student.id && i.companyId === companyId && i.fairId === fairId)
  if (existing) return fail('already', 'You already shared your profile with this company.', { interaction: existing })
  return { ok: true, fair, company, stall, student }
}

function createInteraction(d, studentId, companyId, fairId) {
  const student = d.students.find((s) => s.id === studentId)
  const fair = d.fairs.find((f) => f.id === fairId)
  const jobs = d.jobs.filter((j) => j.companyId === companyId && j.status === 'active')
  const best = bestJobMatch(student, jobs, fair.weights)
  const at = now()
  const ix = {
    id: uid('ix'),
    studentId,
    companyId,
    fairId,
    jobId: best?.jobId || null,
    score: best?.score ?? 0,
    breakdown: best?.breakdown || { skills: 0, cgpa: 0, fyp: 0, certs: 0 },
    matchedSkills: best?.matchedSkills || [],
    missingSkills: best?.missingSkills || [],
    weights: { ...fair.weights },
    status: 'pending',
    createdAt: at,
    history: [{ status: 'pending', at }],
    notes: [],
  }
  d.interactions.unshift(ix)
  const stall = d.stalls.find((s) => s.fairId === fairId && s.companyId === companyId)
  pushNote(d, `company:${companyId}`, `New visitor: ${student.name}`, `${best?.score ?? 0}% match for ${best?.job?.title || 'your roles'} · Stall ${stall?.number}`, `/recruiter/live?open=${ix.id}`, 'visitor')
  return ix
}

function requireRecruiterInteraction(d, interactionId) {
  const user = getSessionUser()
  const ix = d.interactions.find((i) => i.id === interactionId)
  if (!ix || !user || user.role !== 'recruiter' || user.companyId !== ix.companyId) return null
  return ix
}

// ---------- actions ----------
export const actions = {
  login(email, password) {
    const user = state.users.find((u) => u.email.toLowerCase() === normEmail(email))
    if (!user || user.password !== password) return fail('invalid', 'That email and password don\u2019t match an account.')
    if (user.status === 'suspended') return fail('suspended', 'This account has been suspended by Career Services.')
    // Only reported after a correct password, so it can't be used to probe which emails exist.
    if (!isEmailVerified(user)) return fail('unverified', `Confirm your ${user.role === 'student' ? 'university ' : ''}email to sign in.`, { email: user.email })
    setSession(user.id)
    return { ok: true, user }
  },
  /** Demo persona switch. Unverified accounts never get a session; the caller routes them to the inbox page. */
  loginAs(userId) {
    const user = state.users.find((u) => u.id === userId)
    if (!user) return null
    if (isEmailVerified(user)) setSession(userId)
    return user
  },
  logout() {
    setSession(null)
  },

  /** Always answers generically for an allowed domain (no account enumeration). */
  registerStudent({ name, email, password, rollNo, department }) {
    const mail = normEmail(email)
    const domain = mail.split('@')[1]
    if (!state.university.domains.includes(domain))
      return fail('domain', `Use your university email (${state.university.domains.map((d) => '@' + d).join(' or ')}). Personal emails aren\u2019t accepted.`)
    const existing = state.users.find((u) => u.email.toLowerCase() === mail)
    if (existing) {
      commit((d) => handleExistingSignup(d, d.users.find((u) => u.id === existing.id)))
      return { ok: true, email: mail }
    }
    const roll = normRoll(rollNo)
    if (state.students.some((st) => normRoll(st.rollNo) === roll))
      return fail('roll_taken', 'This roll number is already registered. Sign in, or contact Career Services.')
    const [, term, yy] = roll.match(/-([FS])(\d{2})-/) || []
    commit((d) => {
      const sid = uid('st')
      const at = now()
      d.students.push({
        id: sid, name: name.trim(), email: mail, phone: '', rollNo: roll, department,
        batch: term ? `${term === 'F' ? 'Fall' : 'Spring'} 20${yy}` : 'Fall 2021', semester: 8, cgpa: 0,
        skills: [], fyp: { title: '', abstract: '', stack: [], supervisor: '' }, certifications: [],
        links: { github: '', linkedin: '', portfolio: '' }, resume: null, bio: '',
        privacy: { showCgpa: true, showLinks: true, hiddenFairs: [] }, bookmarks: [],
        tint: 'ai', onboarded: false, createdAt: at,
      })
      const user = { id: `u_${sid}`, role: 'student', name: name.trim(), email: mail, password, status: 'active', studentId: sid, emailVerified: false, emailVerifiedAt: null, createdAt: at }
      d.users.push(user)
      issueVerifyToken(d, user)
    })
    return { ok: true, email: mail }
  },
  registerRecruiter({ companyName, industry, city, website, name, title, email, password }) {
    const mail = normEmail(email)
    const existing = state.users.find((u) => u.email.toLowerCase() === mail)
    if (existing) {
      commit((d) => handleExistingSignup(d, d.users.find((u) => u.id === existing.id)))
      return { ok: true, email: mail }
    }
    commit((d) => {
      const cid = uid('co')
      d.companies.push({ id: cid, name: companyName, industry, city, website, color: '#2563EB', size: '—', about: '', status: 'pending', rejectReason: '', submittedAt: now(), perks: [] })
      d.fairs.filter((f) => f.status !== 'ended' && f.status !== 'archived').forEach((f) => f.companyIds.push(cid))
      const user = { id: uid('u'), role: 'recruiter', name, title, email: mail, password, status: 'active', companyId: cid, emailVerified: false, emailVerifiedAt: null, createdAt: now() }
      d.users.push(user)
      pushNote(d, 'admin', `${companyName} requested approval`, 'A new company registration is waiting for review.', '/admin/companies', 'company')
      issueVerifyToken(d, user)
    })
    return { ok: true, email: mail }
  },
  /** Issues a fresh link for an unverified account (max 3 per hour). Always answers `{ ok: true }`. */
  resendVerification(email) {
    const user = state.users.find((u) => u.email.toLowerCase() === normEmail(email))
    if (!user || isEmailVerified(user)) return { ok: true }
    if (issuesInLastHour(state, user.id) >= RESEND_LIMIT_PER_HOUR) return { ok: true, throttled: true }
    commit((d) => issueVerifyToken(d, d.users.find((u) => u.id === user.id)))
    return { ok: true }
  },
  /** Career Services can resend the link. This proves email ownership only — it approves nothing. */
  adminResendVerification(studentId) {
    const user = userForStudent(state, studentId)
    if (!user) return fail('not_found', 'Student not found.')
    if (isEmailVerified(user)) return fail('ALREADY_VERIFIED', 'This student has already verified their email.')
    commit((d) => {
      issueVerifyToken(d, d.users.find((u) => u.id === user.id))
      audit(d, 'Resent verification email', user.email)
    })
    return { ok: true, email: user.email }
  },
  /** Consumes a verification link. Never creates a session — the student signs in afterwards. */
  consumeEmailToken(token) {
    const t = token && state.emailTokens.find((x) => x.token === token)
    const user = t && state.users.find((u) => u.id === t.userId)
    if (!t || !user) return fail('TOKEN_INVALID', 'This link isn\u2019t valid.')
    if (t.usedAt || isEmailVerified(user)) return fail('ALREADY_VERIFIED', 'Your email is already verified.', { email: user.email, role: user.role })
    if (t.supersededAt) return fail('TOKEN_SUPERSEDED', 'A newer link was sent.', { email: user.email })
    if (new Date(t.expiresAt).getTime() <= Date.now()) return fail('TOKEN_EXPIRED', 'This link has expired.', { email: user.email })
    commit((d) => {
      const at = now()
      d.emailTokens.find((x) => x.token === token).usedAt = at
      const u = d.users.find((x) => x.id === user.id)
      u.emailVerified = true
      u.emailVerifiedAt = at
      audit(d, 'Email verified', u.email, u.name)
    })
    return { ok: true, email: user.email, role: user.role }
  },
  /** Demo-only helper behind "Simulate expired link". */
  demoExpireToken(token) {
    commit((d) => {
      const t = d.emailTokens.find((x) => x.token === token)
      if (t) t.expiresAt = new Date(Date.now() - 60000).toISOString()
    })
  },

  // ----- student -----
  updateStudent(patch) {
    const user = getSessionUser()
    if (user?.role !== 'student') return
    commit((d) => {
      const s = d.students.find((x) => x.id === user.studentId)
      Object.assign(s, typeof patch === 'function' ? patch(structuredClone(s)) : patch)
    })
  },
  toggleBookmark(companyId) {
    actions.updateStudent((s) => ({ bookmarks: s.bookmarks.includes(companyId) ? s.bookmarks.filter((b) => b !== companyId) : [...s.bookmarks, companyId] }))
  },
  shareProfile(companyId, fairId, code) {
    const v = validateShare(companyId, fairId, code)
    if (!v.ok) return v
    const ix = commit((d) => createInteraction(d, v.student.id, companyId, fairId), { type: 'interaction', companyId, studentId: v.student.id })
    return { ok: true, interaction: ix }
  },
  checkIn(fairId) {
    const user = getSessionUser()
    if (user?.role !== 'student') return fail('not_student', 'Only students check in at the gate.')
    const fair = state.fairs.find((f) => f.id === fairId)
    if (!fair) return fail('invalid', 'Unknown fair.')
    if (fair.status === 'ended' || fair.status === 'archived') return fail('ended', 'This fair has ended.')
    const existing = state.checkins.find((c) => c.fairId === fairId && c.studentId === user.studentId)
    if (existing) return fail('already', 'You are already checked in.', { checkin: existing })
    const c = commit((d) => {
      const ci = { id: uid('ci'), fairId, studentId: user.studentId, at: now() }
      d.checkins.push(ci)
      return ci
    }, { type: 'checkin' })
    return { ok: true, checkin: c }
  },
  respondToInvite(interviewId, slotId) {
    const user = getSessionUser()
    const iv = state.interviews.find((i) => i.id === interviewId)
    if (!iv || iv.studentId !== user?.studentId) return fail('forbidden', 'Not your interview.')
    const slot = state.slots.find((s) => s.id === slotId)
    if (!slot || (slot.interviewId && slot.interviewId !== iv.id)) return fail('taken', 'That slot was just taken. Pick another one.')
    commit((d) => {
      const i = d.interviews.find((x) => x.id === interviewId)
      d.slots.forEach((s) => s.interviewId === i.id && (s.interviewId = null))
      d.slots.find((s) => s.id === slotId).interviewId = i.id
      i.slotId = slotId
      i.status = 'scheduled'
      i.proposedTime = ''
      const ix = d.interactions.find((x) => x.id === i.interactionId)
      ix.status = 'interview_scheduled'
      ix.history.push({ status: 'interview_scheduled', at: now() })
      const st = d.students.find((s) => s.id === i.studentId)
      pushNote(d, `company:${i.companyId}`, `${st.name} confirmed ${slot.time}`, `${slot.location}`, '/recruiter/interviews', 'interview')
    }, { type: 'interview' })
    return { ok: true }
  },
  proposeTime(interviewId, text) {
    commit((d) => {
      const i = d.interviews.find((x) => x.id === interviewId)
      i.proposedTime = text
      const st = d.students.find((s) => s.id === i.studentId)
      pushNote(d, `company:${i.companyId}`, `${st.name} proposed another time`, `"${text}"`, '/recruiter/interviews', 'interview')
    }, { type: 'interview' })
  },
  declineInvite(interviewId) {
    commit((d) => {
      const i = d.interviews.find((x) => x.id === interviewId)
      i.status = 'declined'
      d.slots.forEach((s) => s.interviewId === i.id && (s.interviewId = null))
      const st = d.students.find((s) => s.id === i.studentId)
      pushNote(d, `company:${i.companyId}`, `${st.name} declined the interview`, '', '/recruiter/interviews', 'interview')
    })
  },

  // ----- recruiter -----
  setInteractionStatus(interactionId, status, { silent } = {}) {
    let prev = null
    commit((d) => {
      const ix = requireRecruiterInteraction(d, interactionId)
      if (!ix || ix.status === status) return
      prev = ix.status
      ix.status = status
      ix.history.push({ status, at: now() })
      const company = d.companies.find((c) => c.id === ix.companyId)
      if (!silent && status === 'shortlisted')
        pushNote(d, `student:${ix.studentId}`, `${company.name} shortlisted you`, 'Your profile moved forward. Watch for an interview invite.', `/student/activity/${ix.id}`, 'status')
    }, { type: 'status', interactionId })
    return prev
  },
  bulkStatus(ids, status) {
    ids.forEach((id) => actions.setInteractionStatus(id, status))
  },
  addNote(interactionId, text) {
    const user = getSessionUser()
    commit((d) => {
      const ix = requireRecruiterInteraction(d, interactionId)
      if (ix) ix.notes.push({ id: uid('note'), text, at: now(), by: user.name })
    })
  },
  inviteInterview(interactionId, slotIds, { mode = 'in-person', message = '' } = {}) {
    return commit((d) => {
      const ix = requireRecruiterInteraction(d, interactionId)
      if (!ix) return fail('forbidden', 'Not allowed')
      const iv = { id: uid('iv'), interactionId, companyId: ix.companyId, studentId: ix.studentId, fairId: ix.fairId, offeredSlotIds: slotIds, slotId: null, status: 'invited', mode, message, proposedTime: '', createdAt: now(), notes: '' }
      d.interviews.push(iv)
      ix.status = 'interview_invited'
      ix.history.push({ status: 'interview_invited', at: now() })
      const company = d.companies.find((c) => c.id === ix.companyId)
      pushNote(d, `student:${ix.studentId}`, `${company.name} invited you to interview`, 'Pick one of the offered slots or propose another time.', '/student/interviews', 'interview')
      return { ok: true, interview: iv }
    }, { type: 'interview' })
  },
  scheduleInterview(interactionId, slotId, { mode = 'in-person' } = {}) {
    const slot = state.slots.find((s) => s.id === slotId)
    if (!slot || slot.interviewId) return fail('taken', 'That slot is already booked. Choose another.')
    return commit((d) => {
      const ix = requireRecruiterInteraction(d, interactionId)
      if (!ix) return fail('forbidden', 'Not allowed')
      let iv = d.interviews.find((i) => i.interactionId === interactionId && i.status !== 'declined')
      if (!iv) {
        iv = { id: uid('iv'), interactionId, companyId: ix.companyId, studentId: ix.studentId, fairId: ix.fairId, offeredSlotIds: [slotId], createdAt: now(), notes: '', message: '', proposedTime: '' }
        d.interviews.push(iv)
      }
      d.slots.forEach((s) => s.interviewId === iv.id && (s.interviewId = null))
      d.slots.find((s) => s.id === slotId).interviewId = iv.id
      Object.assign(iv, { slotId, status: 'scheduled', mode })
      ix.status = 'interview_scheduled'
      ix.history.push({ status: 'interview_scheduled', at: now() })
      const company = d.companies.find((c) => c.id === ix.companyId)
      pushNote(d, `student:${ix.studentId}`, `Interview scheduled with ${company.name}`, `${slot.time} · ${slot.location}`, '/student/interviews', 'interview')
      return { ok: true, interview: iv }
    }, { type: 'interview' })
  },
  completeInterview(interactionId, notes) {
    commit((d) => {
      const ix = requireRecruiterInteraction(d, interactionId)
      if (!ix) return
      let iv = d.interviews.find((i) => i.interactionId === interactionId && i.status !== 'declined')
      if (!iv) {
        iv = { id: uid('iv'), interactionId, companyId: ix.companyId, studentId: ix.studentId, fairId: ix.fairId, offeredSlotIds: [], slotId: null, mode: 'in-person', createdAt: now(), message: '', proposedTime: '' }
        d.interviews.push(iv)
      }
      iv.status = 'completed'
      iv.notes = notes
      ix.status = 'interview_completed'
      ix.history.push({ status: 'interview_completed', at: now() })
      if (notes) ix.notes.push({ id: uid('note'), text: `Interview notes: ${notes}`, at: now(), by: getSessionUser().name })
    }, { type: 'interview' })
  },
  addSlot(fairId, time, location) {
    const user = getSessionUser()
    commit((d) => {
      d.slots.push({ id: uid('slot'), companyId: user.companyId, fairId, time, location, interviewId: null })
      d.slots.sort((a, b) => a.time.localeCompare(b.time))
    })
  },
  removeSlot(slotId) {
    commit((d) => {
      d.slots = d.slots.filter((s) => s.id !== slotId || s.interviewId)
    })
  },
  updateCompany(patch) {
    const user = getSessionUser()
    commit((d) => Object.assign(d.companies.find((c) => c.id === user.companyId), patch))
  },
  saveJob(job) {
    const user = getSessionUser()
    return commit((d) => {
      if (job.id) {
        Object.assign(d.jobs.find((j) => j.id === job.id && j.companyId === user.companyId), job)
        return job.id
      }
      const id = uid('job')
      d.jobs.push({ ...job, id, companyId: user.companyId, createdAt: now(), location: job.location || 'Lahore' })
      return id
    })
  },
  deleteJob(id) {
    commit((d) => {
      d.jobs = d.jobs.filter((j) => j.id !== id)
    })
  },
  requestQrRegeneration(fairId) {
    const user = getSessionUser()
    const company = state.companies.find((c) => c.id === user.companyId)
    commit((d) => pushNote(d, 'admin', `${company.name} requested a new stall QR`, 'Review on the stall assignment page.', `/admin/fairs/${fairId}/stalls`, 'stall'))
  },
  inviteTeammate(name, email) {
    const user = getSessionUser()
    commit((d) => d.users.push({ id: uid('u'), role: 'recruiter', name, title: 'Recruiter', email, password: 'demo1234', status: 'invited', companyId: user.companyId }))
  },

  // ----- admin -----
  approveCompany(id) {
    commit((d) => {
      const c = d.companies.find((x) => x.id === id)
      c.status = 'approved'
      c.rejectReason = ''
      pushNote(d, `company:${id}`, 'Your company was approved', 'You can now build your stall profile, post jobs and get your stall QR once a stall is assigned.', '/recruiter', 'company')
      audit(d, 'Approved company', c.name)
    }, { type: 'company' })
  },
  rejectCompany(id, reason) {
    commit((d) => {
      const c = d.companies.find((x) => x.id === id)
      c.status = 'rejected'
      c.rejectReason = reason
      audit(d, 'Rejected company', `${c.name} — ${reason}`)
    }, { type: 'company' })
  },
  assignStall(fairId, number, companyId) {
    const conflict = companyId && state.stalls.find((s) => s.fairId === fairId && s.companyId === companyId && s.number !== number)
    return commit((d) => {
      if (conflict) {
        const old = d.stalls.find((s) => s.id === conflict.id)
        old.companyId = null
        old.qr = emptyQr()
      }
      const st = d.stalls.find((s) => s.fairId === fairId && s.number === number)
      st.companyId = companyId
      st.qr = emptyQr()
      const c = d.companies.find((x) => x.id === companyId)
      if (c) {
        pushNote(d, `company:${companyId}`, `Stall ${number} assigned`, 'Your stall QR will be available once Career Services generates it.', '/recruiter/qr', 'stall')
        audit(d, 'Assigned stall', `${c.name} → Stall ${number}`)
      }
      return { ok: true, movedFrom: conflict?.number }
    })
  },
  generateQR(stallId) {
    commit((d) => {
      const st = d.stalls.find((s) => s.id === stallId)
      st.qr = { status: 'active', code: `${st.companyId.toUpperCase().slice(0, 3)}-${st.number}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`, generatedAt: now() }
      const c = d.companies.find((x) => x.id === st.companyId)
      pushNote(d, `company:${st.companyId}`, 'Your stall QR is ready', `Stall ${st.number}. Print the poster from Stall & QR.`, '/recruiter/qr', 'stall')
      audit(d, 'Generated stall QR', `${c.name} · Stall ${st.number}`)
    }, { type: 'qr' })
  },
  revokeQR(stallId) {
    commit((d) => {
      const st = d.stalls.find((s) => s.id === stallId)
      st.qr.status = 'revoked'
      const c = d.companies.find((x) => x.id === st.companyId)
      pushNote(d, `company:${st.companyId}`, 'Your stall QR was revoked', 'Scans of the old poster will be rejected. A new QR can be generated by Career Services.', '/recruiter/qr', 'stall')
      audit(d, 'Revoked stall QR', `${c.name} · Stall ${st.number}`)
    }, { type: 'qr' })
  },
  setFairStatus(fairId, status) {
    commit((d) => {
      const f = d.fairs.find((x) => x.id === fairId)
      f.status = status
      if (status === 'live') {
        d.students.forEach((s) => pushNote(d, `student:${s.id}`, `${f.name} is Live`, 'Scan a company\u2019s stall QR to share your profile.', '/student/scan', 'fair'))
        f.companyIds.forEach((cid) => pushNote(d, `company:${cid}`, `${f.name} is Live`, 'Your live candidate dashboard is open.', '/recruiter/live', 'fair'))
      }
      audit(d, `Set fair status: ${status}`, f.name)
    }, { type: 'fair', status })
  },
  createFair(data) {
    const count = Math.min(STALL_LIMITS.max, Math.max(STALL_LIMITS.min, Number(data.stallCount) || 24))
    return commit((d) => {
      const id = uid('fair')
      d.fairs.unshift({ ...data, id, status: 'upcoming', companyIds: d.companies.filter((c) => c.status === 'approved').map((c) => c.id), stallCount: count, zones: structuredClone(DEFAULT_ZONES) })
      for (let n = 1; n <= count; n++) d.stalls.push(makeStall(id, n, defaultZoneFor(n)))
      audit(d, 'Created fair', data.name)
      return id
    })
  },
  /**
   * Appends empty stalls to a fair. Existing stalls (assignments, QR codes, statuses) are never touched.
   * `zone` is an existing zone id, or NEW_ZONE together with `newZoneLabel`.
   */
  addStallSlots(fairId, { count, zone, newZoneLabel } = {}) {
    const fair = state.fairs.find((f) => f.id === fairId)
    if (!fair) return fail('invalid', 'This fair no longer exists.')
    if (fair.status === 'archived') return fail('read_only', 'This fair is archived \u2014 stalls and QR codes are read-only.')
    const current = state.stalls.filter((st) => st.fairId === fairId).length
    const remaining = STALL_LIMITS.max - current
    const n = Number(count)
    if (!Number.isInteger(n) || n < 1 || n > remaining)
      return fail('quantity', remaining > 0 ? `This fair can have up to ${STALL_LIMITS.max} stalls \u2014 you can add ${remaining} more.` : `This fair has reached the ${STALL_LIMITS.max}-stall limit.`)
    const zones = zonesFor(fair)
    let label = ''
    if (zone === NEW_ZONE) {
      label = normalizeZoneLabel(newZoneLabel)
      if (zones.length >= MAX_ZONES) return fail('zone', `A fair can have up to ${MAX_ZONES} zones.`)
      if (label.length < ZONE_LABEL_LIMITS.min || label.length > ZONE_LABEL_LIMITS.max) return fail('zone', `Use ${ZONE_LABEL_LIMITS.min}\u2013${ZONE_LABEL_LIMITS.max} characters.`)
      if (zoneLabelTaken(zones, label)) return fail('zone', 'A zone with this name already exists.')
    } else if (!zones.some((z) => z.id === zone)) return fail('zone', 'Choose a zone for the new stalls.')

    return commit((d) => {
      const f = d.fairs.find((x) => x.id === fairId)
      if (!Array.isArray(f.zones) || !f.zones.length) f.zones = structuredClone(DEFAULT_ZONES)
      const fairStalls = d.stalls.filter((st) => st.fairId === fairId)
      // Numbers are computed from the latest committed state, so they're always contiguous and unique.
      const numbers = nextStallNumbers(fairStalls, n)
      const ids = new Set(d.stalls.map((st) => st.id))
      const taken = new Set(fairStalls.map((st) => st.number))
      if (numbers.some((num) => taken.has(num) || ids.has(`${fairId}_s${num}`))) return fail('conflict', 'Stall numbers changed while you were editing. Try again.')
      let target = f.zones.find((z) => z.id === zone)
      if (zone === NEW_ZONE) {
        target = { id: nextZoneId(f.zones), label }
        f.zones.push(target)
      }
      numbers.forEach((num) => d.stalls.push(makeStall(fairId, num, target.id)))
      f.stallCount = fairStalls.length + n
      audit(d, 'Added stall slots', `${f.name} \u00b7 ${stallRange(numbers)} \u2192 Zone ${target.id}`)
      return { ok: true, numbers, zone: { ...target }, created: zone === NEW_ZONE }
    }, { type: 'stalls', fairId })
  },
  updateFair(fairId, patch) {
    commit((d) => Object.assign(d.fairs.find((f) => f.id === fairId), patch))
  },
  updateWeights(fairId, weights) {
    const sum = weights.skills + weights.cgpa + weights.fyp + weights.certs
    if (sum !== 100) return fail('sum', `Weights must add up to 100 (currently ${sum}).`)
    commit((d) => {
      d.fairs.find((f) => f.id === fairId).weights = { ...weights }
      audit(d, 'Updated AI weights', `${weights.skills}/${weights.cgpa}/${weights.fyp}/${weights.certs}`)
    })
    return { ok: true }
  },
  setUserStatus(userId, status) {
    commit((d) => {
      const u = d.users.find((x) => x.id === userId)
      u.status = status
      audit(d, status === 'suspended' ? 'Suspended user' : 'Reactivated user', u.name)
    })
  },
  adminCheckIn(fairId, studentId) {
    if (state.checkins.some((c) => c.fairId === fairId && c.studentId === studentId)) return
    commit((d) => d.checkins.push({ id: uid('ci'), fairId, studentId, at: now() }), { type: 'checkin' })
  },
  updateUniversity(patch) {
    commit((d) => Object.assign(d.university, patch))
  },

  // ----- notifications -----
  markRead(to, id) {
    commit((d) => d.notifications.forEach((n) => n.to === to && (!id || n.id === id) && (n.read = true)))
  },

  // ----- demo -----
  resetDemo() {
    const user = getSessionUser()
    commit((d) => {
      const fresh = createSeed()
      Object.keys(d).forEach((k) => delete d[k])
      Object.assign(d, fresh)
    }, { type: 'reset' })
    if (user && !state.users.some((u) => u.id === user.id)) setSession(null)
  },
  simulateScan(companyId = 'arb') {
    const fair = state.fairs.find((f) => f.status === 'live')
    if (!fair) return fail('not_live', 'Set the fair to Live first.')
    const stall = stallFor(state, fair.id, companyId)
    if (!stall || stall.qr.status !== 'active') return fail('no_qr', 'That company has no active stall QR.')
    const taken = new Set(state.interactions.filter((i) => i.fairId === fair.id && i.companyId === companyId).map((i) => i.studentId))
    const pool = state.students.filter((s) => isShareReady(state, s) && !taken.has(s.id) && s.id !== 'st1' && !s.privacy.hiddenFairs.includes(fair.id))
    if (!pool.length) return fail('empty', 'Every eligible student has already visited this stall.')
    const student = pool[Math.floor(Math.random() * pool.length)]
    const ix = commit((d) => createInteraction(d, student.id, companyId, fair.id), { type: 'interaction', companyId, studentId: student.id })
    return { ok: true, interaction: ix, student }
  },
}
