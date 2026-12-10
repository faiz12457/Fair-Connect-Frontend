import { useRef } from 'react'
import { motion, MotionConfig, useInView, useReducedMotion } from 'motion/react'
import { Check, ArrowRight, ScanLine } from 'lucide-react'
import { IconTile } from '@/components/ui'
import { EASE, fadeUp, scaleIn, slideIn, popIn, stagger, Reveal, Stagger, WordReveal, CountUp, Fill, useLoopActive, MotionButton } from './landing/motion'

// Faint student–company network behind the hero (decorative, brand tokens only).
const NODES = [[70, 90], [230, 40], [150, 250], [40, 430], [560, 60], [720, 140], [880, 50], [1070, 120], [1150, 310], [990, 520], [1130, 600], [660, 590], [300, 610]]
const LINKS = [[0, 1], [0, 2], [2, 3], [1, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [8, 10], [9, 11], [3, 12], [12, 11]]
const BREATHING = [2, 5, 8, 11]

function HeroNetwork({ active }) {
  const reduce = useReducedMotion()
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden text-brand-600 opacity-20 [mask-image:radial-gradient(ellipse_at_center,transparent_22%,black_78%)] sm:block">
      <svg className="size-full" viewBox="0 0 1200 640" preserveAspectRatio="xMidYMid slice" fill="none">
        <g className="animate-net-drift" style={{ animationPlayState: active ? 'running' : 'paused' }}>
          {LINKS.map(([a, b], i) => (
            <motion.line
              key={i}
              x1={NODES[a][0]} y1={NODES[a][1]} x2={NODES[b][0]} y2={NODES[b][1]}
              stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke"
              initial={reduce ? false : { pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 1.1, ease: EASE, delay: 0.2 + i * 0.07 }}
            />
          ))}
          {NODES.map(([x, y], i) => (
            <g key={i}>
              {BREATHING.includes(i) && (
                <circle cx={x} cy={y} r="10" fill="currentColor" className="animate-node origin-center opacity-30 [transform-box:fill-box]" style={{ animationDelay: `${i * 0.6}s`, animationPlayState: active ? 'running' : 'paused' }} />
              )}
              <motion.circle
                cx={x} cy={y} r="4" fill="currentColor"
                initial={reduce ? false : { scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.6, ease: EASE, delay: 0.3 + i * 0.06 }}
              />
            </g>
          ))}
        </g>
      </svg>
    </div>
  )
}

function HeroMock({ active }) {
  return (
    <div className="relative rounded-[20px] border border-line bg-surface p-5 shadow-raised before:absolute before:inset-x-0 before:-top-px before:h-1.5 before:rounded-t-[20px] before:bg-primary">
      <div className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-3">
          <IconTile tone="brand">FC</IconTile>
          <div>
            <div className="text-[15px] font-semibold text-ink-900">Student dashboard</div>
            <div className="text-xs text-ink-400">Your career fair workspace</div>
          </div>
        </div>
        <motion.span initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, ease: EASE, delay: 1.2 }} className="inline-flex items-center gap-1.5 rounded-full bg-success-50 px-3 py-1 text-xs font-semibold text-success-700"><span className="size-1.5 rounded-full bg-success-600" /> University email verified</motion.span>
      </div>
      <div className="mt-5 rounded-2xl bg-navy-950 p-5 text-white">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-semibold tracking-[0.12em] text-white/60 uppercase">Fair is live</div>
            <div className="mt-2 text-xl font-bold">Your next step starts here.</div>
            <div className="mt-1 text-[13px] text-white/70">Scan a company's stall QR to share your profile.</div>
          </div>
          <span className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-navy-800">
            <ScanLine className="size-6" />
            <span aria-hidden="true" className="absolute inset-x-2 top-0 h-0.5 animate-hero-scan rounded-full bg-brand-400/70 opacity-0 shadow-[0_0_8px_1px_rgb(96_165_250/0.6)]" style={{ animationPlayState: active ? 'running' : 'paused' }} />
          </span>
        </div>
        <div className="mt-5 flex justify-between text-xs"><span className="text-white/70">Profile completion</span><span className="font-semibold"><CountUp to={85} suffix="%" delay={1} /></span></div>
        <div className="mt-2 h-1.5 rounded-full bg-white/15"><Fill className="h-full w-[85%] rounded-full bg-brand-400" delay={1} /></div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {[['Companies to visit', 12, 0, 'Based on your skills'], ['Profiles shared', 3, 2, 'Today']].map(([l, v, pad, h]) => (
          <div key={l} className="rounded-xl border border-line p-4">
            <div className="text-[11px] font-semibold tracking-wide text-ink-400 uppercase">{l}</div>
            <div className="mt-1 flex items-baseline gap-3"><span className="text-2xl font-bold text-ink-900 tabular"><CountUp to={v} pad={pad} delay={1} /></span><span className="text-xs text-success-600">{h}</span></div>
          </div>
        ))}
      </div>
      <div className="mt-5 text-[13px] font-semibold text-ink-900">Companies you may want to visit</div>
      <Stagger mount gap={0.12} delay={1.1} className="mt-2.5 space-y-2">
        {[['A', 'Arbisoft', 'Backend Engineer · Stall 14', 92, 'ai', 'success'], ['N', 'NETSOL Technologies', 'Software Engineer · Stall 7', 86, 'orange', 'brand']].map(([m, n, r, s, t, st], i) => (
          <motion.div key={n} variants={slideIn(16)} className="flex items-center gap-3 rounded-xl bg-surface-muted px-3 py-2.5">
            <IconTile tone={t} size="sm">{m}</IconTile>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-ink-900">{n}</div>
              <div className="text-xs text-ink-400">{r}</div>
            </div>
            <span className={st === 'success' ? 'rounded-full bg-success-50 px-3 py-1 text-xs font-semibold text-success-700' : 'rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700'}><CountUp to={s} suffix="%" delay={1.2 + i * 0.12} /> match</span>
          </motion.div>
        ))}
      </Stagger>
    </div>
  )
}

const mockIn = { opacity: 1, y: 0, scale: 1 }
const mockHidden = { opacity: 0, y: 16, scale: 0.97 }
const mockHover = { y: -4, transition: { type: 'spring', stiffness: 300, damping: 22 } }

function StudentMock() {
  const ref = useRef(null)
  const play = useInView(ref, { once: true, amount: 0.35 })
  const reduce = useReducedMotion()
  return (
    <motion.div ref={ref} initial={mockHidden} animate={play ? mockIn : mockHidden} whileHover={mockHover} transition={{ duration: 0.9, ease: EASE }} className="rounded-[20px] border border-line bg-surface p-6 shadow-raised">
      <div className="flex items-center gap-3">
        <IconTile tone="brand" size="lg">S</IconTile>
        <div>
          <div className="text-[15px] font-semibold text-ink-900">Your career profile</div>
          <div className="text-xs text-ink-400">One link. Your whole story.</div>
        </div>
      </div>
      <div className="mt-6 text-[11px] font-semibold tracking-wider text-ink-400 uppercase">Skills & experience</div>
      <div className="mt-2 h-1.5 rounded-full bg-line"><Fill className="h-full w-3/4 rounded-full bg-primary" delay={0.4} /></div>
      <div className="mt-4 flex flex-wrap gap-2">
        {['React', 'Django', 'Problem solving'].map((s, i) => (
          <motion.span key={s} initial={{ opacity: 0, scale: 0.8 }} animate={play ? { opacity: 1, scale: 1 } : {}} transition={{ type: 'spring', stiffness: 420, damping: 22, delay: 0.5 + i * 0.08 }} className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">{s}</motion.span>
        ))}
      </div>
      <div className="mt-5 rounded-xl bg-surface-muted p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-ink-400"><ScanLine className="size-3.5" /> Scan company QR</div>
        <motion.div animate={play && !reduce ? { scale: [1, 0.98, 1] } : {}} transition={{ duration: 0.5, ease: EASE, delay: 1.9 }} className="relative mt-3 flex items-center gap-3 overflow-hidden rounded-xl border border-line bg-surface p-3">
          <span className="grid size-11 place-items-center rounded-[10px] bg-[#1D4ED8] text-xs font-bold text-white">SL</span>
          <div className="flex-1">
            <div className="text-[13px] font-semibold text-ink-900">Systems Limited</div>
            <div className="text-xs text-ink-400">Stall 3 · UOL Career Fair</div>
          </div>
          {!reduce && (
            <>
              {/* One-time QR scan beam, then a "connected" ring */}
              <motion.span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-brand-500/80 shadow-[0_0_12px_2px_rgb(59_130_246/0.45)]" initial={{ y: 0, opacity: 0 }} animate={play ? { y: [0, 68], opacity: [0, 1, 1, 0] } : {}} transition={{ duration: 1.1, ease: 'easeInOut', delay: 0.8 }} />
              <motion.span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-xl ring-2 ring-brand-500/60 ring-inset" initial={{ opacity: 0 }} animate={play ? { opacity: [0, 1, 0] } : {}} transition={{ duration: 1.2, ease: 'easeOut', delay: 1.9 }} />
            </>
          )}
        </motion.div>
        <div className="relative mt-3 overflow-hidden rounded-[10px] bg-primary py-2.5 text-center text-[13px] font-semibold text-white">
          Share My Profile
          {!reduce && <motion.span aria-hidden="true" className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 bg-linear-to-r from-transparent via-white/25 to-transparent" initial={{ x: '0%' }} animate={play ? { x: '300%' } : {}} transition={{ duration: 1.1, ease: 'easeOut', delay: 2.3 }} />}
        </div>
        <div className="mt-2 text-center text-[11px] text-ink-400">Scanning doesn't book an interview.</div>
      </div>
    </motion.div>
  )
}

function RecruiterMock() {
  const ref = useRef(null)
  const play = useInView(ref, { once: true, amount: 0.35 })
  const reduce = useReducedMotion()
  return (
    <motion.div ref={ref} initial={mockHidden} animate={play ? mockIn : mockHidden} whileHover={mockHover} transition={{ duration: 0.9, ease: EASE }} className="rounded-[20px] border border-line bg-surface p-6 shadow-raised">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2 text-[15px] font-semibold text-ink-900">Candidate overview
            <span className="inline-flex items-center gap-1.5 rounded-full bg-success-50 px-2 py-0.5 text-[11px] font-semibold text-success-700"><span className="size-1.5 animate-pulse rounded-full bg-success-600" /> Live</span>
          </div>
          <div className="text-xs text-ink-400">Students who scanned your stall</div>
        </div>
        <span className="rounded-full bg-brand-50 px-3 py-1 text-[11px] font-semibold tracking-wide text-brand-700 uppercase">Backend Engineer</span>
      </div>
      <div className="mt-5 space-y-2.5">
        {[['AR', 'Ayesha R.', 'BS Computer Science · Final year', 92, 'brand', true], ['HM', 'Hamza M.', 'BS Software Engineering · Final year', 87, 'ai'], ['SK', 'Sara K.', 'BS Computer Science · 7th semester', 82, 'orange']].map(([i, n, d, s, t, top], idx) => (
          <motion.div key={n} initial={{ opacity: 0, y: 12 }} animate={play ? { opacity: 1, y: 0 } : {}} transition={{ duration: 0.6, ease: EASE, delay: 0.4 + idx * 0.15 }} className={top ? 'relative flex items-center gap-3 rounded-xl bg-surface-muted px-3 py-3' : 'flex items-center gap-3 rounded-xl border border-line px-3 py-3'}>
            <span className={`grid size-9 place-items-center rounded-full text-[11px] font-bold ${t === 'brand' ? 'bg-brand-50 text-brand-700' : t === 'ai' ? 'bg-ai-50 text-ai-700' : 'bg-orange-50 text-orange-600'}`}>{i}</span>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-ink-900">{n}</div>
              <div className="truncate text-xs text-ink-400">{d}</div>
            </div>
            <span className={top ? 'rounded-full bg-success-50 px-3 py-1 text-xs font-semibold text-success-700' : 'rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700'}><CountUp to={s} suffix="%" delay={0.5 + idx * 0.15} /> match</span>
            {top && !reduce && <motion.span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-xl ring-2 ring-success-600/40 ring-inset" initial={{ opacity: 0 }} animate={play ? { opacity: [0, 1, 0] } : {}} transition={{ duration: 1.4, ease: 'easeOut', delay: 1.5 }} />}
          </motion.div>
        ))}
      </div>
      <div className="mt-4 text-center text-[11px] text-ink-400">Illustrative candidates and scores — not real hiring data</div>
    </motion.div>
  )
}

const ITEM = ({ children }) => (
  <motion.li variants={slideIn(-12)} className="flex items-start gap-2.5 text-[15px] text-ink-700">
    <motion.span variants={popIn} className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-success-50 text-success-600"><Check className="size-3" strokeWidth={3} /></motion.span>
    {children}
  </motion.li>
)

const tileHover = 'transition-transform duration-300 ease-out group-hover:scale-110 group-hover:-rotate-3'

export default function Landing() {
  const heroRef = useRef(null)
  const loop = useLoopActive(heroRef)
  return (
    <MotionConfig reducedMotion="user">
      {/* Hero */}
      <section ref={heroRef} className="relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-[78%] bg-surface-muted" />
        <HeroNetwork active={loop} />
        <div className="relative mx-auto grid max-w-[1200px] items-center gap-12 px-5 pt-14 pb-16 lg:grid-cols-[1.05fr_1fr] lg:pt-20">
          <div>
            <Reveal mount className="eyebrow">The smarter university career fair</Reveal>
            <h1 className="mt-4 text-[40px] leading-[1.05] font-extrabold tracking-[-0.02em] sm:text-[56px]">
              <WordReveal text="Your talent deserves" delay={0.1} />{' '}
              <span className="text-brand-600"><WordReveal text="to be discovered." delay={0.1} startIndex={3} /></span>
            </h1>
            <Reveal as="p" mount delay={0.55} className="mt-5 max-w-xl text-lg leading-relaxed text-ink-600">Students scan a company's stall QR to share their profile; recruiters see a live, AI-assisted shortlist.</Reveal>
            <Stagger mount delay={0.7} className="mt-8 flex flex-wrap gap-3">
              <MotionButton variants={fadeUp} size="lg" to="/register/student" className="min-w-[180px]">I'm a student</MotionButton>
              <MotionButton variants={fadeUp} size="lg" variant="secondary" to="/register/recruiter" className="min-w-[180px]">I'm a recruiter</MotionButton>
            </Stagger>
            <Stagger mount gap={0.05} delay={0.85} className="mt-6 grid max-w-md grid-cols-2 gap-x-6 gap-y-2 text-[13px] text-ink-600">
              {['Digital student profiles', 'Company stall QR scans', 'AI-assisted matching', 'Live recruiter shortlist'].map((t) => (
                <motion.span key={t} variants={fadeUp} className="flex items-center gap-2"><Check className="size-3.5 text-ink-400" /> {t}</motion.span>
              ))}
            </Stagger>
          </div>
          <motion.div animate={loop ? { y: [0, -8, 0] } : { y: 0 }} transition={loop ? { duration: 6, ease: 'easeInOut', repeat: Infinity, delay: 1.3 } : { duration: 0.6, ease: EASE }}>
            <Reveal mount variants={scaleIn} delay={0.3}>
              <HeroMock active={loop} />
            </Reveal>
          </motion.div>
        </div>
      </section>

      {/* Value strip */}
      <Stagger as="section" gap={0.1} className="mx-auto grid max-w-[1200px] gap-6 px-5 py-10 sm:grid-cols-3">
        {[['01', 'Built for students', 'Make your first impression count', 'brand'], ['02', 'Designed for recruiters', 'Find relevant candidates faster', 'brand'], ['03', 'A more organized fair', 'Less paper, easier connections', 'success']].map(([n, t, d, tone]) => (
          <motion.div key={n} variants={fadeUp} className="group flex items-center gap-4">
            <IconTile tone={tone} size="lg" className={tileHover}>{n}</IconTile>
            <div>
              <div className="font-semibold text-ink-900">{t}</div>
              <div className="text-[13px] text-ink-400">{d}</div>
            </div>
          </motion.div>
        ))}
      </Stagger>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-[1200px] scroll-mt-24 px-5 py-14 sm:py-24">
        <Stagger className="text-center">
          <motion.div variants={fadeUp} className="eyebrow">How it works</motion.div>
          <motion.h2 variants={fadeUp} className="mt-3 text-[28px] font-bold sm:text-[36px]">A simpler process. Better connections.</motion.h2>
          <motion.p variants={fadeUp} className="mx-auto mt-3 max-w-2xl text-[17px] text-ink-600">Bring your career fair experience into one organized digital platform — before, during, and after the event.</motion.p>
        </Stagger>
        <Stagger gap={0.12} className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            ['ID', 'brand', '01', 'One digital profile', 'Keep your resume, skills, education, and projects in one profile — linked to your university email.'],
            ['AI', 'ai', '02', 'Smarter resume matching', 'AI compares your skills, CGPA, FYP and certifications with each job and suggests companies worth visiting.'],
            ['QR', 'brand', '03', 'Scan a stall, share your profile', 'Scan the company\u2019s QR at its stall and confirm sharing. No paper CV, no repeated pitch.'],
          ].map(([m, tone, n, t, d]) => (
            <motion.div key={n} variants={fadeUp} whileHover={{ y: -6, transition: { type: 'spring', stiffness: 300, damping: 22 } }} className="group rounded-2xl border border-line bg-surface p-7 transition-shadow hover:shadow-raised">
              <div className="flex items-start justify-between"><IconTile tone={tone} size="lg" className={tileHover}>{m}</IconTile><span className="text-[13px] font-semibold text-ink-400">{n}</span></div>
              <h3 className="mt-6 text-lg font-semibold">{t}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-600">{d}</p>
              <a href="#students" className="group/link mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 transition-colors hover:text-brand-700">Explore feature <ArrowRight className="size-4 transition-transform duration-200 group-hover/link:translate-x-1" /></a>
            </motion.div>
          ))}
        </Stagger>
      </section>

      {/* For students */}
      <section id="students" className="scroll-mt-16 bg-surface-muted">
        <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-5 py-14 sm:py-24 lg:grid-cols-2">
          <StudentMock />
          <Stagger>
            <motion.div variants={fadeUp} className="eyebrow">For students</motion.div>
            <motion.h2 variants={fadeUp} className="mt-3 text-[28px] leading-tight font-bold sm:text-[36px]">Spend less time handing out resumes. More time making connections.</motion.h2>
            <motion.p variants={fadeUp} className="mt-4 text-[17px] text-ink-600">Build a profile that brings your education, projects, and skills together. At the fair, scan a company's stall QR and confirm exactly what you share.</motion.p>
            <motion.ul variants={stagger(0.08)} className="mt-6 space-y-3">
              <ITEM>Build a digital career profile</ITEM>
              <ITEM>Upload and manage your resume</ITEM>
              <ITEM>Discover companies you may want to visit</ITEM>
              <ITEM>Share your profile by scanning a company's stall QR</ITEM>
            </motion.ul>
            <MotionButton variants={fadeUp} size="lg" to="/register/student" className="mt-8">Create student profile</MotionButton>
          </Stagger>
        </div>
      </section>

      {/* For recruiters */}
      <section id="recruiters" className="mx-auto grid max-w-[1200px] scroll-mt-16 items-center gap-12 px-5 py-14 sm:py-24 lg:grid-cols-2">
        <Stagger>
          <motion.div variants={fadeUp} className="eyebrow">For recruiters</motion.div>
          <motion.h2 variants={fadeUp} className="mt-3 text-[28px] leading-tight font-bold sm:text-[36px]">Meet relevant talent without getting buried in paperwork.</motion.h2>
          <motion.p variants={fadeUp} className="mt-4 text-[17px] text-ink-600">Review candidate profiles in one place and use AI-assisted matching to help prioritize resumes against the requirements of each role.</motion.p>
          <motion.div variants={stagger(0.1)} className="mt-8 space-y-5">
            {[['S', 'brand', 'Search with purpose', 'Review skills, education, and projects from one view.'], ['AI', 'ai', 'AI-assisted shortlisting', 'Use match scores as decision support, not a final hiring decision.'], ['QR', 'brand', 'Live stall feed', 'Students who scan your stall QR appear instantly, ranked by match.']].map(([m, t, h, d]) => (
              <motion.div key={h} variants={fadeUp} className="group flex gap-4">
                <IconTile tone={t} className={tileHover}>{m}</IconTile>
                <div>
                  <div className="font-semibold text-ink-900">{h}</div>
                  <div className="text-[14px] text-ink-400">{d}</div>
                </div>
              </motion.div>
            ))}
          </motion.div>
          <MotionButton variants={fadeUp} size="lg" variant="secondary" to="/register/recruiter" className="mt-8">Register your company</MotionButton>
        </Stagger>
        <RecruiterMock />
      </section>

      {/* CTA */}
      <section className="bg-navy-900">
        <Stagger className="mx-auto max-w-[1200px] px-5 py-16 text-center sm:py-20">
          <motion.div variants={fadeUp} className="text-xs font-semibold tracking-[0.12em] text-brand-300 uppercase">The future of career fairs</motion.div>
          <motion.h2 variants={fadeUp} className="mt-3 text-[28px] font-bold text-white sm:text-[36px]">A handshake can start with one scan.</motion.h2>
          <motion.p variants={fadeUp} className="mt-3 text-[17px] text-white/70">Student profiles, company opportunities, and recruiter workflows — all in one connected experience.</motion.p>
          <MotionButton variants={fadeUp} size="lg" to="/register" className="mt-8">Get started today</MotionButton>
        </Stagger>
      </section>
    </MotionConfig>
  )
}
