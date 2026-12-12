import { FileText, Download } from 'lucide-react'
import { PageHeader, Card, Button, IconTile } from '@/components/ui'
import ResumeUploader from '@/components/domain/ResumeUploader'
import { downloadResume } from '@/redux/slices/student/studentApi'
import { toast } from '@/store/store'
import { useStudent } from './common'
import { fmtDate } from '@/lib/format'

export default function Resume() {
  const { student } = useStudent()
  const download = async () => {
    try {
      await downloadResume()
    } catch (error) {
      toast({ title: 'Download failed', description: error.message, tone: 'danger' })
    }
  }
  return (
    <div>
      <PageHeader back={{ to: '/student/profile', label: 'Profile' }} title="Resume" description="Upload a new version anytime." />
      {student.resume && (
        <Card className="mb-5 flex items-center gap-4 p-4">
          <IconTile tone="danger"><FileText className="size-5" /></IconTile>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-ink-900">{student.resume.fileName}</div>
            <div className="text-[13px] text-ink-400">{student.resume.size} · Uploaded {fmtDate(student.resume.uploadedAt)}</div>
          </div>
          <Button size="sm" variant="ghost" icon={Download} onClick={download}>Download</Button>
        </Card>
      )}
      <ResumeUploader onDone={() => toast({ title: 'Resume saved', tone: 'success' })} />
    </div>
  )
}
