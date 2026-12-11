import { afterEach, expect, it, vi } from 'vitest'
import { tokenExpiry, usableToken, readToken, writeToken, logoutBlocked, setLogoutBlocked } from '../src/lib/tokenStorage'
afterEach(() => vi.unstubAllGlobals())
it('guards browser storage when window is absent', () => {
  vi.stubGlobal('window', undefined)
  expect(readToken()).toBeNull()
  expect(logoutBlocked()).toBe(false)
  expect(() => writeToken('token')).not.toThrow()
  expect(() => setLogoutBlocked(true)).not.toThrow()
})
it.each([null, '', 'a.b.c', 'e30.e30.sig', `e30.${btoa(JSON.stringify({ exp: '123' }))}.sig`, `e30.${btoa('{"exp":1e400}')}.sig`])('rejects malformed expiry %s', (value) => {
  expect(tokenExpiry(value)).toBeNull()
  expect(usableToken(value)).toBe(false)
})
