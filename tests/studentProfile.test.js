import { describe, expect, it } from 'vitest'
import { profileDraft, profilePayload, validateResume } from '../src/lib/studentProfile'

const baseline = { name: 'Student', email: 's@example.com', department: 'BSCS', semester: 1, cgpa: 3, skills: ['React'], phone: '03001234567', fyp: { title: 'Project', stack: ['JS'], supervisor: 'Professor' }, links: { github: 'https://example.com' } }
const payload = (changes) => profilePayload({ ...profileDraft(baseline), ...changes }, baseline)
describe('student profile patches', () => {
  it('does not send unchanged or protected fields', () => {
    expect(payload({ email: 'other@example.com', department: 'BSIT', onboarded: true, resume: {} }).patch).toEqual({})
  })
  it('preserves zero, leading zeros, nested siblings, and explicit clears', () => {
    expect(payload({ cgpa: '0', phone: '03001234568', skills: '', 'fyp.title': '', 'links.github': '' }).patch).toEqual({ cgpa: 0, phone: '03001234568', skills: [], fyp: { title: '' }, links: { github: '' } })
  })
  it.each(['1', '8'])('accepts semester %s', (semester) => expect(payload({ semester }).errors).toEqual({}))
  it.each(['', '0', '9', '1.5', 'Infinity'])('rejects semester %s without truncation', (semester) => expect(payload({ semester }).errors.semester).toBeTruthy())
  it.each(['0', '4', '3.75'])('accepts CGPA %s', (cgpa) => expect(payload({ cgpa }).errors).toEqual({}))
  it.each(['', '-1', '4.1', 'Infinity', 'NaN'])('rejects CGPA %s', (cgpa) => expect(payload({ cgpa }).errors.cgpa).toBeTruthy())
  it.each(['+923001234567', '03001234567', ''])('accepts phone %s', (phone) => expect(payload({ phone }).errors).toEqual({}))
  it.each(['123', '0300-1234567', '0300 1234567', 'abc1234567'])('rejects phone %s', (phone) => expect(payload({ phone }).errors.phone).toBeTruthy())
  it.each(['javascript:alert(1)', 'https://user:pass@example.com', 'ftp://example.com', 'invalid'])('rejects unsafe link %s', (url) => expect(payload({ 'links.github': url }).errors['links.github']).toBeTruthy())
  it('validates array entries and trims valid text', () => {
    expect(payload({ skills: 'React\n\nVue' }).errors.skills).toBeTruthy()
    expect(payload({ certifications: [{ name: 'Certificate' }] }).errors.certifications).toBeTruthy()
    expect(payload({ skills: ' React \n Vue ', batch: ' Fall 2021 ' }).patch).toEqual({ skills: ['React', 'Vue'], batch: 'Fall 2021' })
  })
  it('allows an explicit empty onboarding body without inventing optional requirements', () => {
    const minimal = { name: 'Student' }
    expect(profilePayload(profileDraft(minimal), minimal)).toEqual({ patch: {}, errors: {} })
  })
})
describe('PDF selection', () => {
  const file = (name = 'Resume.PDF', size = 100, type = 'application/pdf') => ({ name, size, type })
  it('accepts the exact limit', () => expect(validateResume([file('resume.pdf', 5242880)])).toBeNull())
  it.each([[], [file(), file()], [file('resume.pdf', 0)], [file('resume.pdf', 5242881)], [file('resume.txt')], [file('resume.pdf', 100, '')], [file('resume.pdf', 100, 'text/plain')]].map((files) => ({ files })))('rejects invalid files $files', ({ files }) => expect(validateResume(files)).toBeTruthy())
})
