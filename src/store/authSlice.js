import { createSlice } from '@reduxjs/toolkit'

export const authSlice = createSlice({
  name: 'auth',
  initialState: { pendingEmail: '', resendAt: {}, requests: {}, user: null, bootstrap: 'idle', connectionError: null, logoutError: null, signOutReason: null },
  reducers: {
    signedIn(state, { payload }) {
      state.user = payload.user
      state.bootstrap = 'ready'
      state.connectionError = null
      state.logoutError = null
      state.signOutReason = null
    },
    signedOut(state, { payload = null }) {
      state.user = null
      state.bootstrap = 'ready'
      state.connectionError = null
      state.signOutReason = payload
    },
    bootstrapStarted(state) { state.bootstrap = 'loading'; state.connectionError = null },
    accessDenied(state) { state.bootstrap = 'forbidden'; state.connectionError = null },
    connectionFailed(state) { state.bootstrap = 'error'; state.connectionError = 'Unable to connect to your account. Please retry.' },
    logoutResult(state, { payload }) { state.logoutError = payload },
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
