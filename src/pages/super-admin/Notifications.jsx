import { PageHeader } from '@/components/ui'
import NotificationsList from '@/components/shared/NotificationsList'

export default function SuperAdminNotifications() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Notifications" description="Accepted invitations and email delivery problems." />
      <NotificationsList to="super_admin" />
    </div>
  )
}
