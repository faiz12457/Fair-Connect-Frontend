import { useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { FileText, UploadCloud, Download } from 'lucide-react'
import { PageHeader, Card, Button, Field, Input, IconTile } from '@/components/ui'
import { studentApi } from '@/lib/studentApi'
import { safeProfileUrl, validateResume } from '@/lib/studentProfile'
import { useStudentProfile } from './StudentProfileContext'

const sizeText = (size) => typeof size === 'number' && Number.isFinite(size) ? (size / 1024).toFixed(1) + ' KiB' : 'Size unavailable'
const dateText = (value) => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString() : 'Date unavailable'
export default function Resume() {
  const { profile, busy, run, reload } = useStudentProfile()
  const [file, setFile] = useState(null)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const [download, setDownload] = useState(null)
  const [needsCheck, setNeedsCheck] = useState(false)
  const [pending, setPending] = useState(false)
  const picker = useRef(null)
  const mounted = useRef(true)
  const submitting = useRef(false)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useEffect(() => {
    if (!download) return
    const timer = setTimeout(() => setDownload(null), Math.max(0, Date.parse(download.expiresAt) - Date.now()))
    return () => clearTimeout(timer)
  }, [download])
  const saved = profile.resume
  const metadata = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : null
  const notify = (text, failure = false) => { if (mounted.current) { setMessage(text); setFailed(failure) } }
  async function reconcile() {
    await reload()
    if (mounted.current) { setNeedsCheck(false); setDownload(null) }
  }
  async function upload() {
    if (!file || busy || submitting.current || needsCheck) return
    submitting.current = true
    setPending(true)
    setDownload(null)
    notify('')
    try {
      await run(async (signal) => {
        const data = await studentApi.uploadResume(file, signal)
        if (!data.resume || typeof data.resume !== 'object' || Array.isArray(data.resume)) throw new Error('Unexpected upload response. Check the saved resume before retrying.')
        return data
      }, (old, data) => ({ ...old, resume: data.resume }))
      if (mounted.current) { setFile(null); if (picker.current) picker.current.value = ''; notify('Resume saved.') }
    } catch (error) {
      if (axios.isCancel(error)) return
      notify(error.message, true)
      if (!error.status || error.status === 409 || error.status >= 500) {
        if (mounted.current) setNeedsCheck(true)
        try {
          await reconcile()
          notify(error.status === 409 ? 'The resume changed. Current metadata has been refreshed; review it before choosing to replace it.' : 'The upload could not be confirmed. Current metadata has been refreshed; review it before retrying.', true)
        } catch (err) { if (!axios.isCancel(err)) notify('Could not check the saved resume. Check current resume before retrying the upload.', true) }
      }
    } finally { submitting.current = false; if (mounted.current) setPending(false) }
  }
  async function prepareDownload() {
    if (busy || pending) return
    setDownload(null)
    notify('')
    try {
      const data = await run(studentApi.getResume, (old, value) => ({ ...old, resume: value.resume }))
      if (!safeProfileUrl(data.download?.url, true) || !Number.isFinite(Date.parse(data.download?.expiresAt)) || Date.parse(data.download.expiresAt) <= Date.now()) throw new Error('The download link is unavailable or expired. Request a fresh link.')
      if (mounted.current) setDownload(data.download)
    } catch (error) {
      if (axios.isCancel(error)) return
      notify(error.message, true)
      if (error.status === 404) {
        try { await reconcile(); notify('No downloadable resume was found. The profile has been checked; upload or replace your PDF.', true) }
        catch (err) { if (!axios.isCancel(err)) notify(err.status === 404 ? 'Your student profile is unavailable. Contact support for account recovery.' : err.message, true) }
      }
    }
  }
  return <div className="max-w-2xl space-y-5"><PageHeader back={{ to: "/student/profile", label: "Profile" }} title="Resume" description="Upload or replace your PDF resume. Maximum size: 5 MiB (5 MB)." />
    <Card className="space-y-3 p-5"><div className="flex items-center gap-3"><IconTile tone="danger"><FileText className="size-5" /></IconTile><h2 className="font-semibold">Saved resume</h2></div>{saved ? <><p className="break-words">{typeof metadata?.originalName === 'string' ? metadata.originalName : 'Saved resume'}</p><p>{sizeText(metadata?.size)} · Uploaded {dateText(metadata?.uploadedAt)}</p><Button variant="secondary" icon={Download} disabled={busy || pending} onClick={prepareDownload}>Download</Button></> : <p>No resume uploaded.</p>}
      {download && <p><a className="font-semibold text-brand-700 underline" href={download.url} target="_blank" rel="noopener noreferrer" onClick={(event) => { if (Date.parse(download.expiresAt) <= Date.now()) { event.preventDefault(); setDownload(null); notify('The link expired. Choose Download to request another.') } }}>Open download link</a><span className="block text-sm">Temporary link expires at {dateText(download.expiresAt)}. Request a fresh link with Download.</span></p>}
    </Card>
    <Card className="space-y-4 p-5"><div className="rounded-xl border-2 border-dashed border-line bg-surface-muted p-6 text-center sm:p-8"><UploadCloud className="mx-auto mb-3 size-8 text-brand-600" /><h2 className="mb-1 text-base font-semibold">Upload your resume</h2><p className="mb-5 text-sm text-ink-400">Choose a PDF up to 5 MB.</p><Field label="Choose PDF resume" htmlFor="resume-file"><Input ref={picker} id="resume-file" type="file" className="min-h-14 cursor-pointer py-2 file:mr-4 file:cursor-pointer file:rounded-lg file:border-0 file:bg-primary file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white file:shadow-sm file:transition-colors hover:file:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60 disabled:file:cursor-not-allowed" accept="application/pdf,.pdf" disabled={busy || pending} aria-describedby="resume-status" onChange={(event) => {
      const files = Array.from(event.target.files || [])
      const error = validateResume(files)
      setFile(error ? null : files[0])
      notify(error || '')
      setFailed(!!error)
      event.target.value = ''
    }} /></Field></div>
      {file && <p>Selected: {file.name} · {sizeText(file.size)}</p>}
      <Button disabled={!file || busy || pending || needsCheck} loading={pending} onClick={upload}>{saved ? 'Replace resume' : 'Upload resume'}</Button>
      {needsCheck && <Button disabled={busy || pending} variant="secondary" onClick={async () => { try { await reconcile(); notify('Current resume checked. Review it before retrying.') } catch (err) { if (!axios.isCancel(err)) notify(err.message, true) } }}>Check current resume</Button>}
      {(busy || pending) && <p role="status">Processing resume request…</p>}
      <p id="resume-status" role={failed ? 'alert' : 'status'}>{message}</p>
    </Card>
  </div>
}
