import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { Provider } from 'react-redux'
import { store } from '../src/store/store'
import { authActions } from '../src/store/authSlice'
import RequireRole from '../src/components/shared/Guards'

vi.mock('../src/components/shared/LiveAccountDashboard', () => ({ default: ({ user }) => <div>Account: {user.role}</div> }))
beforeEach(() => store.dispatch(authActions.signedOut()))
function renderGuard(role) {
  return render(<Provider store={store}><MemoryRouter initialEntries={['/private']}><Routes>
    <Route path="/private" element={<RequireRole roles={[role]}><div>Protected</div></RequireRole>} />
    <Route path="/login" element={<div>Login destination</div>} />
    <Route path="/403" element={<div>Forbidden destination</div>} />
  </Routes></MemoryRouter></Provider>)
}
describe('role guards', () => {
  for (const role of ['student', 'recruiter', 'admin', 'super_admin']) {
    it(`allows only explicitly included ${role}`, () => {
      store.dispatch(authActions.signedIn({ user: { role, emailVerified: true } }))
      renderGuard(role)
      expect(screen.getByText(`Account: ${role}`)).toBeTruthy()
    })
    it(`denies ${role} when absent from the allowlist`, () => {
      store.dispatch(authActions.signedIn({ user: { role, emailVerified: true } }))
      renderGuard(role === 'student' ? 'admin' : 'student')
      expect(screen.getByText('Forbidden destination')).toBeTruthy()
    })
  }
  it('waits for bootstrap without flashing login', () => {
    store.dispatch(authActions.bootstrapStarted())
    renderGuard('student')
    expect(screen.getByRole('status')).toBeTruthy()
    expect(screen.queryByText('Login destination')).toBeNull()
  })
  it('shows retry on temporary connection failure without redirecting', () => {
    store.dispatch(authActions.connectionFailed())
    renderGuard('student')
    expect(screen.getByRole('button', { name: 'Retry connection' })).toBeTruthy()
    expect(screen.queryByText('Login destination')).toBeNull()
  })
  it('redirects unauthenticated visitors after bootstrap completes', () => {
    renderGuard('student')
    expect(screen.getByText('Login destination')).toBeTruthy()
  })
})
