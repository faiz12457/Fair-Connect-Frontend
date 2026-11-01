/**
 * Super Admin boundary for the future backend (`/api/v1/super-admin/*`, see the Super Admin plan).
 *
 * | Function                    | HTTP (planned)                                        |
 * |-----------------------------|-------------------------------------------------------|
 * | inviteAdmin(values)         | POST /super-admin/invitations            → 201        |
 * | resendInvitation(id)        | POST /super-admin/invitations/:id/resend → 200        |
 * | revokeInvitation(id, why)   | POST /super-admin/invitations/:id/revoke → 200        |
 * | suspendAdmin(id, reason)    | POST /super-admin/admins/:id/suspend     → 200        |
 * | reactivateAdmin(id)         | POST /super-admin/admins/:id/reactivate  → 200        |
 *
 * Only the demo adapter exists: it is backed by the local store and the simulated email outbox.
 * Tokens are generated here and only their SHA-256 hash reaches the invitation record.
 */
import { actions } from '@/store/store'
import { inviteLink, randomToken, sha256Hex } from '@/lib/adminInvites'

const delay = (ms = 450) => new Promise((r) => setTimeout(r, ms))
async function demo(fn) {
  await delay()
  try {
    return await fn()
  } catch (e) {
    return { ok: false, code: 'NETWORK', message: e?.message || 'Something went wrong. Try again.' }
  }
}
async function freshToken() {
  const token = randomToken()
  return { tokenHash: await sha256Hex(token), link: inviteLink(token) }
}

export const inviteAdmin = ({ name, email }) => demo(async () => actions.inviteAdmin({ name, email, ...(await freshToken()) }))
export const resendInvitation = (id) => demo(async () => actions.resendAdminInvitation(id, await freshToken()))
export const revokeInvitation = (id, reason) => demo(() => actions.revokeAdminInvitation(id, reason))
export const suspendAdmin = (id, reason) => demo(() => actions.suspendAdmin(id, reason))
export const reactivateAdmin = (id) => demo(() => actions.reactivateAdmin(id))
