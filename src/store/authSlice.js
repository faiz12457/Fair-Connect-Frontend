import { createSlice } from '@reduxjs/toolkit'

export const authSlice = createSlice({
  name: 'auth',
  initialState: { pendingEmail: '', resendAt: {}, requests: {}, user: null, accessToken: null, expiresAt: null, signOutReason: null },
  reducers: {
    signedIn(state, { payload }) {
      state.user = payload.user
      state.accessToken = payload.accessToken
      state.expiresAt = payload.expiresAt
      state.signOutReason = null
    },
    signedOut(state, { payload = null }) {
      state.user = null
      state.accessToken = null
      state.expiresAt = null
      state.signOutReason = payload
    },
    requestStarted(state, { payload: operation }) {
      state.requests[operation] = { status: 'pending', error: null }
    },
    requestFinished(state, { payload: { operation, ok, message } }) {
      state.requests[operation] = { status: ok ? 'succeeded' : 'failed', error: ok ? null : message }
    },
    pendingEmailChanged(state, { payload }) { state.pendingEmail = payload },
    resendRecorded(state, { payload: { email, at } }) { state.resendAt[email] = at },
    restorePreferences(state, { payload }) {
      state.pendingEmail = payload.pendingEmail || ''
      state.resendAt = payload.resendAt || {}
    },
  },
})

export const authActions = authSlice.actions
