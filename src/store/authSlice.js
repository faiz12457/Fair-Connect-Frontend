import { createSlice } from '@reduxjs/toolkit'

export const authSlice = createSlice({
  name: 'auth',
  initialState: { pendingEmail: '', resendAt: {}, requests: {} },
  reducers: {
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
