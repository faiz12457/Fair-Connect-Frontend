import { Link } from 'react-router'
import { ArrowRight } from 'lucide-react'
import { Button, Card, CardHeader, EmptyState } from '@/components/ui'
import { completeness } from '@/lib/match'
import { useStudentProfile } from './StudentProfileContext'

export default function Home() {
  const { profile } = useStudentProfile()
  const pct = completeness({ ...profile, skills: profile.skills || [] })
  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-[20px] bg-navy-950 p-5 text-white sm:p-7 dark:ring-1 dark:ring-white/8">
        <div className="absolute -top-16 -right-16 size-56 rounded-full bg-primary/25 blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <span className="text-[11px] font-semibold tracking-[0.12em] text-white/60 uppercase">Welcome back, {profile.name.split(' ')[0]}</span>
            <h1 className="mt-2 text-2xl font-bold text-white sm:text-[28px]">Get ready for your next opportunity.</h1>
            <p className="mt-1 text-sm text-white/70">Keep your profile ready for the next career fair.</p>
          </div>
          <Button to="/student/profile" size="lg" variant="white" className="sm:self-center">View profile</Button>
        </div>
        <div className="relative mt-6">
          <div className="flex justify-between text-xs"><span className="text-white/70">Profile completion</span><span className="font-semibold tabular">{pct}%</span></div>
          <div className="mt-2 h-1.5 rounded-full bg-white/15"><div className="h-full rounded-full bg-brand-400 transition-[width] duration-500" style={{ width: pct + '%' }} /></div>
          {pct < 100 && <Link to="/student/profile/edit" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-300 hover:text-white">Complete your profile <ArrowRight className="size-3" /></Link>}
        </div>
      </section>
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {[['Companies to visit', '/student/suggestions'], ['Profiles shared', '/student/activity']].map(([label, to]) => <Link key={to} to={to}><Card className="p-4 transition-shadow hover:shadow-raised sm:p-5"><div className="text-[11px] font-semibold tracking-wide text-ink-400 uppercase">{label}</div><div className="mt-1 flex flex-wrap items-baseline gap-2"><span className="text-[28px] font-bold text-ink-900">&mdash;</span><span className="text-xs text-ink-400">Not available yet</span></div></Card></Link>)}
      </div>
      <Card><CardHeader title="Companies you may want to visit" description="Only you can see these suggestions." actions={<Link to="/student/suggestions" className="text-[13px] font-semibold text-brand-600">See all</Link>} /><EmptyState tile="AI" title="Suggestions are not available yet" body="Keep your skills and project details up to date for future matches." action={<Button variant="secondary" to="/student/profile/edit">Update profile</Button>} /></Card>
      <Card><CardHeader title="Recent activity" actions={<Link to="/student/activity" className="text-[13px] font-semibold text-brand-600">View all</Link>} /><EmptyState tile="QR" title="Activity is not available yet" body="Your profile shares and follow-ups will appear here when career fair activity is available." /></Card>
    </div>
  )
}
