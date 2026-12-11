import { useEffect } from 'react'
import { startAuthSync } from '@/lib/session'
import { RouterProvider } from 'react-router'
import { router } from '@/app/router'

export default function App() {
  useEffect(startAuthSync, [])
  return <RouterProvider router={router} />
}
