import React from 'react'
import { expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'

it('keeps demo mutations, Redux subscriptions, persistence and cross-tab updates working', async () => {
  vi.stubEnv('VITE_DEMO_MODE', 'true')
  vi.stubGlobal('BroadcastChannel', class { addEventListener() {} postMessage() {} })
  vi.resetModules()
  localStorage.clear()
  sessionStorage.clear()
  const { actions, store, useSession, getState } = await import('@/store/store')
  const { userId } = store.getState().session
  expect(userId).toBeNull()
  expect(getState().users.length).toBeGreaterThan(0)
  function SessionName() {
    const { student } = useSession()
    return <span>{student?.name || 'Signed out'}</span>
  }
  render(<Provider store={store}><SessionName /></Provider>)
  act(() => { expect(actions.login('ayesha.rehman@student.uol.edu.pk', 'demo1234').ok).toBe(true) })
  expect(screen.getByText('Ayesha Rehman')).toBeDefined()
  act(() => actions.updateStudent({ name: 'Updated Demo Student' }))
  expect(screen.getByText('Updated Demo Student')).toBeDefined()
  const next = JSON.parse(localStorage.getItem('fairconnect-demo-v1'))
  next.students.find((student) => student.id === 'st1').name = 'Changed in another tab'
  localStorage.setItem('fairconnect-demo-v1', JSON.stringify(next))
  act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'fairconnect-demo-v1' })))
  expect(screen.getByText('Changed in another tab')).toBeDefined()
  expect(store.getState().session.userId).not.toBeNull()
  act(() => actions.logout())
  expect(screen.getByText('Signed out')).toBeDefined()
  expect(sessionStorage.getItem('fairconnect-session')).toBeNull()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})
