import { Link, useLocation } from 'react-router'
import { Pencil, FileText, Eye } from 'lucide-react'
import { PageHeader, Button, Card, Callout, ProgressBar } from '@/components/ui'
import StudentProfileView from '@/components/domain/StudentProfileView'
import { completeness } from '@/lib/match'
import { useStudentProfile } from './StudentProfileContext'

export default function ProfilePreview() {
  const { profile } = useStudentProfile()
  const { state } = useLocation()
  const student = { ...profile, skills: profile.skills || [], certifications: profile.certifications || [], links: profile.links || {}, fyp: { ...profile.fyp, stack: profile.fyp?.stack || [] }, privacy: { showCgpa: true, showLinks: true }, resume: profile.resume ? { fileName: profile.resume.originalName || 'Saved resume' } : null }
  const pct = completeness(student)
  return (
    <div>
      <PageHeader eyebrow="My profile" title="Your student profile" description="Your saved details. You can always see your own CGPA and links." actions={<><Button variant="secondary" icon={FileText} to="/student/profile/resume">Resume</Button><Button icon={Pencil} to="/student/profile/edit">Edit profile</Button></>} />
      {state?.studentNotice && <p role="status" className="mb-5 rounded-xl bg-brand-50 p-4 text-sm text-brand-700">{state.studentNotice}</p>}
      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <StudentProfileView student={student} emailVerified={null} />
        <div className="space-y-4">
          <Card className="p-5"><div className="flex justify-between text-sm"><span className="font-semibold text-ink-900">Profile completion</span><span className="font-bold tabular">{pct}%</span></div><ProgressBar value={pct} className="mt-3" /><p className="mt-3 text-[13px] text-ink-400">Add your skills, project and resume to complete your profile.</p></Card>
          <Card className="p-5"><h2 className="text-sm font-semibold">Account details</h2><dl className="mt-4 space-y-3">{[['Email', profile.email], ['Roll number', profile.rollNo], ['Phone', profile.phone]].map(([label, value]) => <div key={label}><dt className="text-xs text-ink-400">{label}</dt><dd className="break-words text-sm text-ink-700">{value || 'Not provided'}</dd></div>)}</dl></Card>
          <Callout tone="brand" icon={Eye} title="Privacy">CGPA is {profile.privacy?.showCgpa ? 'visible' : 'hidden'} to recruiters. Links are {profile.privacy?.showLinks ? 'visible' : 'hidden'}. <Link to="/student/settings/privacy" className="font-semibold underline">Change</Link></Callout>
        </div>
      </div>
    </div>
  )
}
