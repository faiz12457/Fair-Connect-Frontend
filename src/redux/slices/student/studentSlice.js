import { createSlice, isAnyOf } from '@reduxjs/toolkit'
import {
  loginThunk, logoutThunk, logoutAllThunk, resetLoginUser, resetPasswordThunk,
  getCurrentUserThunk, refreshTokenThunk,
} from '../studentAuth/studentAuthSlice.js'
import * as studentApi from './studentApi.js'

function resumeDetails(resume) {
  if (!resume) return null
  return {
    fileName: resume.originalName,
    uploadedAt: resume.uploadedAt,
    size: Math.max(1, Math.round(resume.size / 1024)) + ' KB',
  }
}

const initialState = { profile: null }

const studentSlice = createSlice({
  name: 'student',
  initialState,
  reducers: {
    profileReceived(state, { payload }) {
      const { _id, resume, ...profile } = payload
      state.profile = { ...profile, id: _id, resume: resumeDetails(resume) }
    },
    privacyReceived(state, { payload }) {
      state.profile.privacy = payload
    },
    resumeReceived(state, { payload }) {
      state.profile.resume = resumeDetails(payload)
    },
  },
  extraReducers(builder) {
    builder.addMatcher(isAnyOf(
      loginThunk.fulfilled, logoutThunk.pending, logoutAllThunk.fulfilled,
      resetLoginUser, resetPasswordThunk.fulfilled, getCurrentUserThunk.rejected,
    ), () => initialState)
    builder.addMatcher(action => refreshTokenThunk.rejected.match(action) && action.error.code === '401',
      () => initialState)
  },
})

const { profileReceived, privacyReceived, resumeReceived } = studentSlice.actions
export const selectStudent = state => state.student.profile
export default studentSlice.reducer

// Ignore responses that arrive after logout or an account switch.
function studentRequest(run) {
  return async (dispatch, getState) => {
    const user = getState().studentAuth.loginUser
    if (user?.role !== 'student') throw new Error('Sign in with a student account.')
    const current = () => {
      if (getState().studentAuth.loginUser?.id !== user.id) throw new Error('Your session changed.')
      return selectStudent(getState())
    }
    const apply = action => {
      current()
      dispatch(action)
      return selectStudent(getState())
    }
    return run(apply, current, user)
  }
}

export const loadStudent = () => studentRequest(async (apply, _, user) => {
  const { profile } = await studentApi.getProfile()
  if (!profile?._id || profile.userId !== user.id || (user.studentId && profile._id !== user.studentId)) {
    throw new Error('Unable to load your student profile.')
  }
  return apply(profileReceived(profile))
})

export const savePrivacy = patch => studentRequest(async apply => {
  const { privacy } = await studentApi.updatePrivacy(patch)
  return apply(privacyReceived(privacy))
})

export const saveStudent = (values, onboarding = false) => studentRequest(async (apply, current) => {
  if (values.department && values.department !== current().department) {
    throw new Error('Your registered programme cannot be changed.')
  }
  const save = onboarding ? studentApi.completeOnboarding : studentApi.updateProfile
  const { profile } = await save(values)
  return apply(profileReceived(profile))
})

export const saveResume = file => studentRequest(async apply => {
  const { resume } = await studentApi.uploadResume(file)
  return apply(resumeReceived(resume)).resume
})
