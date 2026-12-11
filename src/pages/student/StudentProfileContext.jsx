import { createContext, useContext, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { studentApi } from '@/lib/studentApi'
import { authGeneration } from '@/lib/http'
import { Button, Callout, Card } from '@/components/ui'

const Context = createContext(null)
export const useStudentProfile = () => useContext(Context)

// Private cache exists only for the lifetime of this authenticated shell.
export function StudentProfileProvider({ children }) {
  const [profile, setProfile] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const lock = useRef(false)
  const lifetime = useRef(null)
  useEffect(() => {
    const controller = new AbortController()
    const generation = authGeneration()
    lifetime.current = { controller, generation }
    setError(null)
    studentApi.getProfile(controller.signal).then((saved) => {
      if (!controller.signal.aborted && generation === authGeneration()) setProfile(saved)
    }).catch((err) => {
      if (!controller.signal.aborted && generation === authGeneration() && !axios.isCancel(err)) setError(err)
    })
    return () => controller.abort()
  }, [attempt])

  async function run(operation, merge) {
    if (lock.current) throw new Error('Another operation is pending. Please wait.')
    const current = lifetime.current
    if (!current || current.controller.signal.aborted) throw new axios.CanceledError()
    lock.current = true
    setBusy(true)
    try {
      const result = await operation(current.controller.signal)
      if (current.controller.signal.aborted || current.generation !== authGeneration()) throw new axios.CanceledError()
      if (merge) setProfile((previous) => merge(previous, result))
      return result
    } catch (error) {
      if (current.controller.signal.aborted || current.generation !== authGeneration()) throw new axios.CanceledError()
      throw error
    } finally {
      lock.current = false
      if (!current.controller.signal.aborted && current.generation === authGeneration()) setBusy(false)
    }
  }
  const reload = async () => {
    try { return await run(studentApi.getProfile, (_previous, saved) => saved) }
    catch (err) {
      if ([403, 404].includes(err.status) && !axios.isCancel(err)) setError(err)
      throw err
    }
  }
  if (error) return <div className="min-h-screen bg-canvas px-4 py-12"><Card className="mx-auto max-w-2xl space-y-4 p-6" role="alert"><Callout title={error.status === 404 ? 'Profile unavailable' : error.status === 403 ? 'Access unavailable' : 'Unable to load your profile'}>{error.status === 404 ? 'Registration did not provide an accessible student profile. Contact support for account recovery.' : error.message}</Callout><Button onClick={() => setAttempt((value) => value + 1)}>Retry profile</Button></Card></div>
  if (!profile) return <div className="min-h-screen bg-canvas px-4 py-12"><Card className="mx-auto max-w-2xl space-y-4 p-6"><p role="status" className="text-sm font-semibold text-ink-600">Loading your student profile...</p><div aria-hidden="true" className="animate-pulse space-y-4"><div className="h-6 w-1/3 rounded bg-surface-muted" /><div className="h-32 rounded-xl bg-surface-muted" /><div className="h-12 rounded-xl bg-surface-muted" /></div></Card></div>
  return <Context.Provider value={{ profile, busy, run, reload }}>{children}</Context.Provider>
}
