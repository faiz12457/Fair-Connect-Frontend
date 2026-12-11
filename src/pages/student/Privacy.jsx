import { useState } from 'react'
import axios from 'axios'
import { PageHeader, Card, CardHeader, Button, Switch, PrivacyNote } from '@/components/ui'
import { studentApi } from '@/lib/studentApi'
import { useStudentProfile } from './StudentProfileContext'
export default function Privacy() {
  const { profile, busy, run, reload } = useStudentProfile()
  const [draft, setDraft] = useState({ showCgpa: !!profile.privacy?.showCgpa, showLinks: !!profile.privacy?.showLinks })
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const patch = Object.fromEntries(Object.entries(draft).filter(([key, value]) => value !== profile.privacy?.[key]))
  async function save() {
    if (!Object.keys(patch).length || busy) return
    setMessage('')
    try {
      const privacy = await run((signal) => studentApi.updatePrivacy(patch, signal), (old, value) => ({ ...old, privacy: { ...old.privacy, ...value } }))
      setDraft({ showCgpa: privacy.showCgpa, showLinks: privacy.showLinks })
      setFailed(false)
      setMessage('Privacy settings saved.')
    } catch (error) {
      if (axios.isCancel(error)) return
      setFailed(true)
      setMessage(error.message)
      if (!error.status || error.status >= 500) {
        try { await reload(); setMessage('The save could not be confirmed. Saved settings were refreshed; your choices are retained for review.') }
        catch (err) { if (!axios.isCancel(err)) setMessage('Unable to check saved settings. Your choices are retained. ' + err.message) }
      }
    }
  }
  return <div className="max-w-2xl space-y-5"><PageHeader title="Privacy" description="Manage your saved visibility preferences. Your own profile always shows your CGPA and links." /><Card><CardHeader title="What you share" /><div className="space-y-5 p-5">
    <Switch checked={draft.showCgpa} disabled={busy} onChange={(value) => setDraft({ ...draft, showCgpa: value })} label="Show CGPA" description="Choose whether recruiters can see your CGPA." />
    <Switch checked={draft.showLinks} disabled={busy} onChange={(value) => setDraft({ ...draft, showLinks: value })} label="Show profile links" description="GitHub, LinkedIn and portfolio." />
    <PrivacyNote>Your phone number and roll number are never shown to companies.</PrivacyNote>
    <Button disabled={busy || !Object.keys(patch).length} loading={busy} onClick={save}>Save privacy</Button>
    {message && <p role={failed ? 'alert' : 'status'}>{message}</p>}
  </div></Card><Card><CardHeader title="Fair visibility" description="Choose which fairs you share your profile at." /><p className="p-5 text-sm text-ink-400">Fair visibility selection is unavailable right now. Existing fair preferences are preserved.</p></Card></div>
}
