import { useEffect, useState } from 'react'
import { CalendarDays, LogIn, ShieldCheck } from 'lucide-react'
import { useStore, useSession } from '@/store/store'
import { inviteStatus } from '@/lib/adminInvites'

export function useSuperAdmin() {
  const s = useStore()
  const { user } = useSession()
  return { s, user }
}

/** Re-renders on an interval so expiry labels and resend cooldowns stay current. */
export function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

export const userById = (s, id) => (id && s.users.find((u) => u.id === id)) || null
export const adminsOf = (s) => s.users.filter((u) => u.role === 'admin')
/** Audit entries are stored newest first. */
export const latestActivity = (s, userId) => s.audit.find((a) => a.actorId === userId) || null
export const activityBy = (s, userId, n = 8) => s.audit.filter((a) => a.actorId === userId).slice(0, n)
export const recentAdminActivity = (s, n = 8) => s.audit.filter((a) => a.actorRole === 'admin' || a.actorRole === 'super_admin').slice(0, n)
export const invitationEvents = (s, inv) =>
  s.audit.filter((a) => a.targetId === inv.id || (inv.acceptedUserId && a.targetId === inv.acceptedUserId && a.code === 'admin.invitation_accepted'))

/** Every figure is computed from stored records; nothing is hard-coded. */
export function platformStats(s, now = Date.now()) {
  const students = s.users.filter((u) => u.role === 'student')
  const admins = adminsOf(s)
  const invites = s.adminInvitations.map((i) => inviteStatus(i, now))
  const live = s.fairs.find((f) => f.status === 'live')
  const next = s.fairs.filter((f) => f.status === 'upcoming').sort((a, b) => new Date(a.date) - new Date(b.date))[0]
  return {
    students: students.length,
    studentsVerified: students.filter((u) => u.emailVerified !== false).length,
    recruiters: s.users.filter((u) => u.role === 'recruiter').length,
    companiesApproved: s.companies.filter((c) => c.status === 'approved').length,
    admins: admins.length,
    adminsActive: admins.filter((u) => u.status === 'active').length,
    adminsSuspended: admins.filter((u) => u.status === 'suspended').length,
    invitesPending: invites.filter((x) => x === 'pending').length,
    invitesExpired: invites.filter((x) => x === 'expired').length,
    invitesFailed: s.adminInvitations.filter((i) => inviteStatus(i, now) === 'pending' && i.delivery?.status === 'failed').length,
    fairs: s.fairs.length,
    fairsActive: s.fairs.filter((f) => f.status === 'live' || f.status === 'upcoming').length,
    fairsClosed: s.fairs.filter((f) => f.status === 'ended' || f.status === 'archived').length,
    liveFair: live || null,
    nextFair: next || null,
  }
}

export const CATEGORY_ICON = { admin_management: [ShieldCheck, 'ai'], auth: [LogIn, 'brand'], operations: [CalendarDays, 'gray'] }

/** "in 2 days" / "3 hours ago" for expiry dates. */
export function relativeTime(iso, now = Date.now()) {
  const diff = new Date(iso).getTime() - now
  const abs = Math.abs(diff)
  const [n, unit] = abs < 3600000 ? [Math.max(1, Math.round(abs / 60000)), 'minute'] : abs < 86400000 ? [Math.round(abs / 3600000), 'hour'] : [Math.round(abs / 86400000), 'day']
  const label = `${n} ${unit}${n === 1 ? '' : 's'}`
  return diff >= 0 ? `in ${label}` : `${label} ago`
}
