import React from 'react'
import { expect, it } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router'
import { store } from '@/store/store'
import { setTheme, useTheme } from '@/lib/theme'
import AuthLayout from '@/components/shared/AuthLayout'

it('uses Redux for theme updates and restores the theme after printing', () => {
  function Theme() { return <span>{useTheme().theme}</span> }
  render(<Provider store={store}><Theme /></Provider>)
  act(() => setTheme('dark'))
  expect(store.getState().theme.resolved).toBe('dark')
  expect(screen.getByText('dark')).toBeDefined()
  expect(document.documentElement.classList.contains('dark')).toBe(true)
  act(() => window.dispatchEvent(new Event('beforeprint')))
  expect(store.getState().theme.resolved).toBe('light')
  act(() => window.dispatchEvent(new Event('afterprint')))
  expect(store.getState().theme.resolved).toBe('dark')
})

it('hides demo credentials in the live auth layout', () => {
  render(<Provider store={store}><MemoryRouter><AuthLayout>Registration</AuthLayout></MemoryRouter></Provider>)
  expect(screen.getByText('Registration')).toBeDefined()
  expect(screen.queryByText('demo1234')).toBeNull()
})
