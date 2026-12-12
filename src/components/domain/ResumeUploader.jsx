import { useRef, useState } from 'react'
import { useDispatch } from 'react-redux'
import { Upload } from 'lucide-react'
import { Button, Callout } from '@/components/ui'
import { saveResume } from '@/redux/slices/student/studentSlice'

export default function ResumeUploader({ onDone }) {
  const dispatch = useDispatch()
  const input = useRef(null)
  const [file, setFile] = useState(null)
  const [failure, setFailure] = useState('')
  const [saving, setSaving] = useState(false)

  const select = file => {
    if (!file || saving) return
    if (!/\.pdf$/i.test(file.name) || file.type !== 'application/pdf' || file.size > 5 * 1024 * 1024) {
      setFile(null)
      return setFailure('Choose a PDF file up to 5 MB.')
    }
    setFailure('')
    setFile(file)
  }

  const upload = async () => {
    setSaving(true)
    setFailure('')
    try {
      const resume = await dispatch(saveResume(file))
      setFile(null)
      onDone(resume)
    } catch (error) {
      setFailure(error.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      onDragOver={e => e.preventDefault()}
      onDrop={e => { e.preventDefault(); select(e.dataTransfer.files[0]) }}
      className="flex flex-col items-center rounded-2xl border-2 border-dashed border-line bg-surface-muted/60 p-8 text-center"
    >
      <span className="grid size-12 place-items-center rounded-xl bg-surface text-brand-600 shadow-card"><Upload className="size-5" /></span>
      <div className="mt-3 text-sm font-semibold text-ink-900">{file?.name || 'Drop your resume here'}</div>
      <div className="mt-0.5 text-[13px] text-ink-400">PDF, up to 5 MB</div>
      <input ref={input} type="file" className="sr-only" accept=".pdf" onChange={e => { select(e.target.files[0]); e.target.value = '' }} />
      {failure && <Callout tone="danger" className="mt-3" title={failure} />}
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {file ? (
          <>
            <Button size="sm" onClick={upload} loading={saving}>Save resume</Button>
            <Button size="sm" variant="ghost" disabled={saving} onClick={() => { setFile(null); setFailure('') }}>Cancel</Button>
          </>
        ) : <Button size="sm" onClick={() => input.current.click()}>Choose file</Button>}
      </div>
    </div>
  )
}
