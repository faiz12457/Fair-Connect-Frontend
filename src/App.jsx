import { useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { RouterProvider } from 'react-router'
import { router } from '@/app/router'
import { getCurrentUserThunk, resetLoginUser, selectLogoutErrors } from '@/redux/slices/studentAuth/studentAuthSlice'
import { loadStudent } from '@/redux/slices/student/studentSlice'
import { toast } from '@/lib/toast'

export default function App() {
  const dispatch = useDispatch()
  const logoutError = useSelector(selectLogoutErrors)
  const started = useRef(false)
  const [ready, setReady] = useState(() =>
    !localStorage.getItem('accessToken') || ['/verify-email', '/reset-password'].includes(window.location.pathname)
  )

  useEffect(() => {
    if (ready || started.current) return
    started.current = true

    async function restore() {
      try {
        const { user } = await dispatch(getCurrentUserThunk()).unwrap()
        if (user.role === 'student') await dispatch(loadStudent())
      } catch (error) {
        dispatch(resetLoginUser())
        if (['401', '403'].includes(error.code)) localStorage.removeItem('accessToken')
        else toast({ title: 'Could not restore your session', description: error.message, tone: 'danger' })
      } finally {
        setReady(true)
      }
    }
    restore()
  }, [dispatch, ready])

  useEffect(() => {
    if (logoutError) toast({ title: 'Signed out locally', description: logoutError, tone: 'warning' })
  }, [logoutError])

  return ready ? <RouterProvider router={router} /> : null
}
