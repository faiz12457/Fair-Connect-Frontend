import { useDispatch } from 'react-redux'
import { logoutThunk } from '@/redux/slices/studentAuth/studentAuthSlice'
import { useNavigate } from 'react-router'
import { LogOut } from 'lucide-react'
import { PageHeader, Card, CardHeader, Button, Badge } from '@/components/ui'
import { useStudent } from './common'

export default function Account() {
  const { student } = useStudent()
  const dispatch = useDispatch()
  const nav = useNavigate()

  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader title="Account" />
      <Card>
        <CardHeader title="Sign-in details" />
        <dl className="grid gap-4 p-5 text-sm sm:grid-cols-2">
          <div><dt className="text-[13px] text-ink-400">University email</dt><dd className="mt-0.5 font-medium">{student.email}</dd></div>
          <div><dt className="text-[13px] text-ink-400">Roll number</dt><dd className="mt-0.5 font-medium">{student.rollNo} <Badge tone="gray" className="ml-1">Private</Badge></dd></div>
        </dl>
      </Card>
      <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div className="text-sm font-semibold">Change password</div>
        <Button variant="secondary" to="/forgot-password">Reset password</Button>
      </Card>
      <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div><div className="text-sm font-semibold">Sign out</div><div className="text-[13px] text-ink-400">You’ll need to sign in again to share at stalls.</div></div>
        <Button variant="secondary" icon={LogOut} onClick={() => (dispatch(logoutThunk()), nav('/login'))}>Sign out</Button>
      </Card>
    </div>
  )
}
