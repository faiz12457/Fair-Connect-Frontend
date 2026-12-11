import AuthLayout from '@/components/shared/AuthLayout'
import { Button, Callout } from '@/components/ui'

export default function FeatureUnavailable({ title, description = 'This feature is not available yet. Student registration and email verification are available.' }) {
  return (
    <AuthLayout>
      <h1 className="text-[28px] font-bold">{title}</h1>
      <Callout className="mt-5" title="Coming soon">{description}</Callout>
      <div className="mt-6 flex flex-col gap-3">
        <Button to="/register/student">Create student account</Button>
        <Button to="/verify-email" variant="secondary">Request a verification link</Button>
        <Button to="/" variant="ghost">Back to home</Button>
      </div>
    </AuthLayout>
  )
}
