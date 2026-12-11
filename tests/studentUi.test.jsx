import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import StudentShell from '../src/pages/student/StudentShell'
import Home from '../src/pages/student/Home'
import { authActions } from '../src/store/authSlice'
import { within } from '@testing-library/react'
import { store } from '../src/store/store'
import { MemoryRouter, Route, Routes } from 'react-router'
import { studentApi } from '../src/lib/studentApi'
import { StudentProfileProvider, useStudentProfile } from '../src/pages/student/StudentProfileContext'
import StudentProfileForm from '../src/pages/student/StudentProfileForm'
import Privacy from '../src/pages/student/Privacy'
import Resume from '../src/pages/student/Resume'
import ProfilePreview from '../src/pages/student/ProfilePreview'

vi.mock('../src/lib/studentApi', () => ({ studentApi: { getProfile: vi.fn(), updateProfile: vi.fn(), completeOnboarding: vi.fn(), updatePrivacy: vi.fn(), uploadResume: vi.fn(), getResume: vi.fn() } }))
const base = () => ({ _id: 'private-id', userId: 'user', name: 'Student Name', email: 's@example.com', rollNo: 'BSCS-001', department: 'BSCS', batch: 'Fall 2021', phone: '03001234567', semester: 1, cgpa: 0, bio: '', skills: [], certifications: [], fyp: { title: '', abstract: '', stack: [], supervisor: '' }, links: { github: '', linkedin: '', portfolio: '' }, onboarded: false, resume: null, privacy: { showCgpa: true, showLinks: true, hiddenFairs: ['507f1f77bcf86cd799439011'] } })
const pdf = () => new File(['%PDF-1.7\n%%EOF'], 'resume.pdf', { type: 'application/pdf' })
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
function Snapshot() {
  const { profile, reload } = useStudentProfile()
  return <><output data-testid="profile">{JSON.stringify(profile)}</output><button onClick={reload}>Refetch</button></>
}
function mount(element, scope = 'user') {
  return render(<Provider store={store}><MemoryRouter initialEntries={['/edit']}><StudentProfileProvider key={scope}><Routes><Route path="/edit" element={element} /><Route path="/student/profile" element={<ProfilePreview />} /></Routes><Snapshot /></StudentProfileProvider></MemoryRouter></Provider>)
}
beforeEach(() => {
  vi.clearAllMocks()
  studentApi.getProfile.mockResolvedValue(base())
})
describe('profile and onboarding UI', () => {
  it.each([false, true])('adds and removes FYP stack chips and saves them (onboarding: %s)', async (onboarding) => {
    const saved = { ...base(), onboarded: onboarding, fyp: { ...base().fyp, stack: ['Node.js'] } }
    studentApi.updateProfile.mockResolvedValue(saved)
    studentApi.completeOnboarding.mockResolvedValue(saved)
    mount(<StudentProfileForm onboarding={onboarding} />)
    await screen.findByLabelText('Full name')
    if (onboarding) {
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    }
    const input = screen.getByLabelText('Project stack')
    const stackField = input.closest('label')?.parentElement || input.parentElement.parentElement
    fireEvent.change(input, { target: { value: 'React' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(within(stackField).getByText('React')).toBeTruthy()
    fireEvent.change(input, { target: { value: 'Node.js' } })
    fireEvent.keyDown(input, { key: ',' })
    expect(within(stackField).getByText('Node.js')).toBeTruthy()
    fireEvent.click(within(stackField).getByRole('button', { name: 'Remove React' }))
    expect(within(stackField).queryByText('React')).toBeNull()
    if (onboarding) {
      for (let step = 2; step < 5; step++) fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Complete onboarding' })) })
      await screen.findByText('Onboarding completed.')
    } else {
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
      await screen.findByText('Profile saved.')
    }
    expect(onboarding ? studentApi.completeOnboarding : studentApi.updateProfile).toHaveBeenCalledWith({ fyp: { stack: ['Node.js'] } }, expect.any(AbortSignal))
  })
  it('loads identity read-only and sends only changed fields; saved baseline disables Save', async () => {
    studentApi.updateProfile.mockResolvedValue({ ...base(), name: 'New Name', fyp: { ...base().fyp, supervisor: 'Professor' } })
    mount(<StudentProfileForm />)
    expect((await screen.findByLabelText('Full name')).value).toBe('Student Name')
    for (const label of ['Email', 'Roll number', 'Department']) expect(screen.getByLabelText(label).readOnly).toBe(true)
    expect(screen.getByRole('button', { name: 'Save changes' }).disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'New Name' } })
    fireEvent.change(screen.getByLabelText('Supervisor'), { target: { value: 'Professor' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText('Profile saved.')
    expect(studentApi.updateProfile).toHaveBeenCalledWith({ name: 'New Name', fyp: { supervisor: 'Professor' } }, expect.any(AbortSignal))
    expect(screen.getByRole('button', { name: 'Save changes' }).disabled).toBe(true)
  })
  it('preserves drafts on error and refetch; Cancel restores baseline', async () => {
    studentApi.updateProfile.mockRejectedValue(Object.assign(new Error('Semester rejected'), { fields: { semester: 'Try another semester.' }, status: 400 }))
    mount(<StudentProfileForm />)
    await screen.findByLabelText('Semester')
    fireEvent.change(screen.getByLabelText('Semester'), { target: { value: '7' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText('Semester rejected')
    expect(screen.getByLabelText('Semester').value).toBe('7')
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Semester')))
    studentApi.getProfile.mockResolvedValue({ ...base(), semester: 8 })
    fireEvent.click(screen.getByText('Refetch'))
    await waitFor(() => expect(JSON.parse(screen.getByTestId('profile').textContent).semester).toBe(8))
    expect(screen.getByLabelText('Semester').value).toBe('7')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel changes' }))
    expect(screen.getByLabelText('Semester').value).toBe('1')
  })
  it('shows invalid numeric input and prevents a blank from becoming zero', async () => {
    mount(<StudentProfileForm />)
    await screen.findByLabelText('CGPA')
    fireEvent.change(screen.getByLabelText('CGPA'), { target: { value: '' } })
    expect(screen.getByText('Enter a number from 0 to 4.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Save changes' }).disabled).toBe(true)
    expect(studentApi.updateProfile).not.toHaveBeenCalled()
  })
  it('completes onboarding with explicit empty JSON and no optional requirements', async () => {
    studentApi.completeOnboarding.mockResolvedValue({ ...base(), onboarded: true })
    mount(<StudentProfileForm onboarding />)
    await screen.findByLabelText('Full name')
    for (let step = 0; step < 5; step++) fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Complete onboarding' })) })
    await screen.findByText('Onboarding completed.')
    expect(studentApi.completeOnboarding).toHaveBeenCalledWith({}, expect.any(AbortSignal))
    expect(studentApi.updateProfile).not.toHaveBeenCalled()
  })
  it('reconciles onboarding conflicts without claiming the submitted draft was saved', async () => {
    studentApi.completeOnboarding.mockRejectedValue(Object.assign(new Error('Conflict'), { status: 409 }))
    mount(<StudentProfileForm onboarding />)
    await screen.findByLabelText('Bio')
    fireEvent.change(screen.getByLabelText('Bio'), { target: { value: 'Unsaved biography' } })
    studentApi.getProfile.mockResolvedValue({ ...base(), onboarded: true })
    for (let step = 0; step < 5; step++) fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Complete onboarding' })) })
    await screen.findByText(/This submission was not saved/)
    expect(screen.queryByText('Unsaved biography')).toBeNull()
  })
  it.each([403, 404, 500])('shows a distinct profile load failure for %s', async (status) => {
    studentApi.getProfile.mockRejectedValue(Object.assign(new Error('Server unavailable'), { status }))
    mount(<StudentProfileForm />)
    await screen.findByRole('alert')
    expect(screen.queryByLabelText('Full name')).toBeNull()
    expect(screen.getByRole('button', { name: 'Retry profile' })).toBeTruthy()
  })
  it('ignores a stale load after the private provider unmounts', async () => {
    const gate = deferred()
    studentApi.getProfile.mockReturnValueOnce(gate.promise)
    const first = mount(<StudentProfileForm />)
    await waitFor(() => expect(studentApi.getProfile).toHaveBeenCalled())
    const signal = studentApi.getProfile.mock.calls[0][0]
    first.unmount()
    expect(signal.aborted).toBe(true)
    studentApi.getProfile.mockResolvedValue({ ...base(), name: 'Second student' })
    mount(<StudentProfileForm />, 'second')
    await screen.findByDisplayValue('Second student')
    await act(async () => gate.resolve({ ...base(), name: 'Private first student' }))
    expect(screen.queryByDisplayValue('Private first student')).toBeNull()
  })
})
describe('privacy UI', () => {
  it('sends booleans, preserves hidden fairs, and merges the partial result', async () => {
    studentApi.updatePrivacy.mockResolvedValue({ showCgpa: false, showLinks: true })
    mount(<Privacy />)
    fireEvent.click(await screen.findByRole('switch', { name: 'Show CGPA' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save privacy' }))
    await screen.findByText('Privacy settings saved.')
    expect(studentApi.updatePrivacy).toHaveBeenCalledWith({ showCgpa: false }, expect.any(AbortSignal))
    const saved = JSON.parse(screen.getByTestId('profile').textContent)
    expect(saved.name).toBe(base().name)
    expect(saved.privacy.hiddenFairs).toEqual(base().privacy.hiddenFairs)
    expect(screen.getByText(/Fair visibility selection is unavailable/)).toBeTruthy()
  })
})
describe('resume UI', () => {
  const resume = { originalName: 'saved.pdf', size: 1024, uploadedAt: '2026-01-01T00:00:00Z', url: 'https://protected.example/raw.pdf' }
  it('uploads once, disables pending controls, merges metadata and leaves onboarding unchanged', async () => {
    const gate = deferred()
    studentApi.uploadResume.mockReturnValue(gate.promise)
    mount(<Resume />)
    const input = await screen.findByLabelText('Choose PDF resume')
    const file = pdf()
    fireEvent.change(input, { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: 'Upload resume' }))
    fireEvent.click(screen.getByRole('button', { name: 'Upload resume' }))
    expect(studentApi.uploadResume).toHaveBeenCalledTimes(1)
    expect(input.disabled).toBe(true)
    await act(async () => gate.resolve({ resume, download: {} }))
    await screen.findByText('Resume saved.')
    expect(screen.getByText('saved.pdf')).toBeTruthy()
    const saved = JSON.parse(screen.getByTestId('profile').textContent)
    expect(saved.onboarded).toBe(false)
    expect(saved.resume).toEqual(resume)
    expect(screen.queryByText(/Selected:/)).toBeNull()
  })
  it.each([409, 500, 502, undefined])('reconciles uncertain upload %s before manual retry and retains the selection', async (status) => {
    studentApi.getProfile.mockResolvedValue({ ...base(), resume })
    studentApi.uploadResume.mockRejectedValue(Object.assign(new Error('Upload failed'), { status }))
    mount(<Resume />)
    fireEvent.change(await screen.findByLabelText('Choose PDF resume'), { target: { files: [pdf()] } })
    fireEvent.click(screen.getByRole('button', { name: 'Replace resume' }))
    await screen.findByText(/Current metadata has been refreshed/)
    expect(studentApi.getProfile).toHaveBeenCalledTimes(2)
    expect(studentApi.uploadResume).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/Selected: resume.pdf/)).toBeTruthy()
    expect(screen.getByText('saved.pdf')).toBeTruthy()
  })
  it('blocks retry if reconciliation fails', async () => {
    studentApi.uploadResume.mockRejectedValue(new Error('Network'))
    mount(<Resume />)
    fireEvent.change(await screen.findByLabelText('Choose PDF resume'), { target: { files: [pdf()] } })
    studentApi.getProfile.mockRejectedValue(new Error('Offline'))
    fireEvent.click(screen.getByRole('button', { name: 'Upload resume' }))
    await screen.findByText(/Could not check the saved resume/)
    expect(screen.getByRole('button', { name: 'Upload resume' }).disabled).toBe(true)
    expect(screen.getByRole('button', { name: 'Check current resume' })).toBeTruthy()
  })
  it('uses fresh signed links only and prevents opening an expired link', async () => {
    studentApi.getProfile.mockResolvedValue({ ...base(), resume })
    const expiresAt = new Date(Date.now() + 300000).toISOString()
    studentApi.getResume.mockResolvedValue({ resume, download: { url: 'https://api.cloudinary.com/signed', expiresAt } })
    mount(<Resume />)
    fireEvent.click(await screen.findByRole('button', { name: 'Download' }))
    const link = await screen.findByRole('link', { name: 'Open download link' })
    expect(link.href).toBe('https://api.cloudinary.com/signed')
    expect(link.rel).toBe('noopener noreferrer')
    expect(document.querySelector('a[href="' + resume.url + '"]')).toBeNull()
    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.parse(expiresAt) + 1)
    fireEvent.click(link)
    expect(screen.queryByRole('link', { name: 'Open download link' })).toBeNull()
    now.mockRestore()
    fireEvent.click(screen.getByRole('button', { name: 'Download' }))
    await screen.findByRole('link', { name: 'Open download link' })
    expect(studentApi.getResume).toHaveBeenCalledTimes(2)
  })
  it.each([null, 'legacy resume', { size: 'unknown', uploadedAt: 'invalid' }])('handles legacy metadata %j', async (resume) => {
    studentApi.getProfile.mockResolvedValue({ ...base(), resume })
    mount(<Resume />)
    expect(await screen.findByLabelText('Choose PDF resume')).toBeTruthy()
  })
  it('rejects multiple files before any upload', async () => {
    mount(<Resume />)
    fireEvent.change(await screen.findByLabelText('Choose PDF resume'), { target: { files: [pdf(), pdf()] } })
    expect(screen.getByText('Choose exactly one PDF file.')).toBeTruthy()
    expect(studentApi.uploadResume).not.toHaveBeenCalled()
  })
})


describe('restored student layout', () => {
  it('keeps the dashboard and mobile navigation while showing unavailable fair data honestly', async () => {
    store.dispatch(authActions.signedIn({ user: { id: 'user', name: 'Student Name', role: 'student', emailVerified: true } }))
    render(<Provider store={store}><MemoryRouter initialEntries={['/student']}><Routes><Route path="/student" element={<StudentShell />}><Route index element={<Home />} /><Route path="companies" element={<div>Unconnected company screen</div>} /></Route></Routes></MemoryRouter></Provider>)
    await screen.findByText('Welcome back, Student')
    expect(screen.getByText('Profile completion')).toBeTruthy()
    expect(screen.getByText('Companies you may want to visit')).toBeTruthy()
    expect(screen.getByText('Recent activity')).toBeTruthy()
    const mobile = screen.getByRole('navigation', { name: 'Primary' })
    for (const label of ['Home', 'Companies', 'Activity', 'Profile', 'Scan a company stall QR']) expect(within(mobile).getByRole('link', { name: label })).toBeTruthy()
    fireEvent.click(within(mobile).getByRole('link', { name: 'Companies' }))
    expect(screen.getByText('This feature is not available yet')).toBeTruthy()
    expect(screen.queryByText('Unconnected company screen')).toBeNull()
    expect(studentApi.getProfile).toHaveBeenCalledTimes(1)
  })
  it('keeps zero CGPA and private links visible to the owner in the restored profile cards', async () => {
    studentApi.getProfile.mockResolvedValue({ ...base(), privacy: { showCgpa: false, showLinks: false }, links: { github: 'https://github.com/student' } })
    mount(<ProfilePreview />)
    expect(await screen.findByText('0.00')).toBeTruthy()
    expect(screen.getByText('https://github.com/student')).toBeTruthy()
    expect(screen.getByText('Profile completion')).toBeTruthy()
    expect(screen.queryByText('University email verified')).toBeNull()
    expect(screen.queryByText('GitHub activity')).toBeNull()
  })
})
