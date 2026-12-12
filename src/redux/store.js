import { configureStore } from '@reduxjs/toolkit'
import studentAuth from './slices/studentAuth/studentAuthSlice.js'
import student from './slices/student/studentSlice.js'

export const store = configureStore({
  reducer: {
    studentAuth,
    student,
  },
})
