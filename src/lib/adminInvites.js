/**
 * Shared rules for the Super Admin features (administrator invitations, account status, activity log).
 * The planned backend enforces the same values; see the Super Admin plan for the API contract.
 */

/** Only UOL staff addresses can become administrators (never student.uol.edu.pk). */
export const ADMIN_EMAIL_DOMAINS = ['uol.edu.pk']
export const INVITE_TTL_MS = 72 * 3600 * 1000
export const INVITE_RESEND_COOLDOWN_S = 60
export const INVITE_MAX_RESENDS_PER_DAY = 5
export const SUSPEND_REASON = { min: 10, max: 500 }
export const ADMIN_PASSWORD_MIN = 12

export const normEmail = (email) => (email || '').trim().toLowerCase()
export const adminDomainsLabel = ADMIN_EMAIL_DOMAINS.map((d) => `@${d}`).join(' or ')
export function isAdminEmail(email) {
  return ADMIN_EMAIL_DOMAINS.includes(normEmail(email).split('@')[1] || '')
}

/** Stored status plus time: a pending invitation past its expiry is effectively "expired". */
export function inviteStatus(inv, now = Date.now()) {
  if (inv.status === 'pending' && new Date(inv.expiresAt).getTime() <= now) return 'expired'
  return inv.status
}
export const canResend = (inv, now) => ['pending', 'expired'].includes(inviteStatus(inv, now))
export const canRevoke = (inv, now) => inviteStatus(inv, now) === 'pending'

/** Seconds before another resend is allowed. Failed deliveries can be retried straight away. */
export function resendCooldownLeft(inv, now = Date.now()) {
  if (!inv.lastSentAt || inv.delivery?.status !== 'sent') return 0
  return Math.max(0, Math.ceil(INVITE_RESEND_COOLDOWN_S - (now - new Date(inv.lastSentAt).getTime()) / 1000))
}
export function resendsToday(inv, now = Date.now()) {
  return (inv.resentAt || []).filter((at) => now - new Date(at).getTime() < 24 * 3600 * 1000).length
}

// ---------- tokens ----------
export function randomToken() {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
/** Only this hash is stored on the invitation; the raw token exists only in the (simulated) email. */
export async function sha256Hex(text) {
  const data = new TextEncoder().encode(text)
  const buf = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
export const inviteLink = (token) => `/accept-invite?token=${encodeURIComponent(token)}`

// ---------- labels ----------
export const ADMIN_STATUS = {
  active: { label: 'Active', tone: 'success' },
  suspended: { label: 'Suspended', tone: 'danger' },
}
export const INVITE_STATUS = {
  pending: { label: 'Pending', tone: 'warning' },
  expired: { label: 'Expired', tone: 'gray' },
  revoked: { label: 'Revoked', tone: 'danger' },
  accepted: { label: 'Accepted', tone: 'success' },
}
export const DELIVERY_STATUS = {
  pending: { label: 'Sending', tone: 'gray' },
  sent: { label: 'Sent', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
}
export const AUDIT_CATEGORY = {
  admin_management: { label: 'Admin management', tone: 'ai' },
  auth: { label: 'Sign-in', tone: 'brand' },
  operations: { label: 'Fair operations', tone: 'gray' },
}
export const ROLE_LABEL = {
  super_admin: 'Super Admin',
  admin: 'University Admin',
  student: 'Student',
  recruiter: 'Recruiter',
  system: 'System',
  anonymous: 'Unknown',
}
