// The backend currently exposes no administrator management routes.
const unavailable = async () => ({ ok: false, code: 'UNAVAILABLE', message: 'Administrator management is unavailable.' })

export {
  unavailable as inspectInvite,
  unavailable as acceptInvite,
  unavailable as inviteAdmin,
  unavailable as resendInvitation,
  unavailable as revokeInvitation,
  unavailable as suspendAdmin,
  unavailable as reactivateAdmin,
}
