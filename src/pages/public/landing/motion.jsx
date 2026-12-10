// Landing-page-only motion primitives (built on `motion`, already a project dependency).
import { Fragment, useEffect, useRef } from 'react'
import { motion, animate, useInView, useReducedMotion } from 'motion/react'
import { Button } from '@/components/ui'
import { cx } from '@/lib/format'

export const EASE = [0.22, 1, 0.36, 1]
export const SPRING = { type: 'spring', stiffness: 400, damping: 25 }
export const VIEWPORT = { once: true, amount: 0.2, margin: '0px 0px -8% 0px' }

// `show` accepts an optional delay through the `custom` prop. The delay key is omitted when unset
// so parent stagger timing is never overridden.
const withDelay = (t, d) => (d ? { ...t, delay: d } : t)

export const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  show: (d) => ({ opacity: 1, y: 0, transition: withDelay({ duration: 0.7, ease: EASE }, d) }),
}
export const fadeIn = {
  hidden: { opacity: 0 },
  show: (d) => ({ opacity: 1, transition: withDelay({ duration: 0.6, ease: EASE }, d) }),
}
export const scaleIn = {
  hidden: { opacity: 0, y: 16, scale: 0.97 },
  show: (d) => ({ opacity: 1, y: 0, scale: 1, transition: withDelay({ duration: 0.9, ease: EASE }, d) }),
}
export const slideIn = (x = 16) => ({
  hidden: { opacity: 0, x },
  show: (d) => ({ opacity: 1, x: 0, transition: withDelay({ duration: 0.6, ease: EASE }, d) }),
})
export const popIn = {
  hidden: { opacity: 0, scale: 0.6 },
  show: { opacity: 1, scale: 1, transition: { type: 'spring', stiffness: 500, damping: 22 } },
}
export const stagger = (gap = 0.08, delay = 0) => ({
  hidden: {},
  show: { transition: { staggerChildren: gap, delayChildren: delay } },
})

// Plays on scroll into view (once), or immediately on mount with `mount`.
function trigger(mount) {
  return mount ? { initial: 'hidden', animate: 'show' } : { initial: 'hidden', whileInView: 'show', viewport: VIEWPORT }
}

export function Reveal({ as = 'div', variants = fadeUp, delay, mount, children, ...rest }) {
  const C = motion[as]
  return <C variants={variants} custom={delay} {...trigger(mount)} {...rest}>{children}</C>
}

export function Stagger({ as = 'div', gap = 0.08, delay = 0, mount, children, ...rest }) {
  const C = motion[as]
  return <C variants={stagger(gap, delay)} {...trigger(mount)} {...rest}>{children}</C>
}

/** Word-by-word heading reveal. Real spaces stay between words so wrapping and screen-reader text are unchanged. */
export function WordReveal({ text, delay = 0, gap = 0.06, startIndex = 0 }) {
  const reduce = useReducedMotion()
  const words = text.split(' ')
  return words.map((w, i) => (
    <Fragment key={i}>
      <motion.span
        className="inline-block"
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: '0.35em', filter: 'blur(8px)' }}
        animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: 'blur(0px)' }}
        transition={{ duration: 0.7, ease: EASE, delay: delay + (startIndex + i) * gap }}
      >
        {w}
      </motion.span>
      {i < words.length - 1 && ' '}
    </Fragment>
  ))
}

/** Counts up once in view. An invisible copy of the final value reserves the width, so nothing shifts. */
export function CountUp({ to, pad = 0, suffix = '', delay = 0, duration = 1.2, className }) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true, amount: 0.5 })
  const reduce = useReducedMotion()
  const fmt = (n) => String(Math.round(n)).padStart(pad, '0') + suffix

  useEffect(() => {
    const node = ref.current
    if (!inView || reduce || !node) return
    const controls = animate(0, to, { duration, delay, ease: EASE, onUpdate: (v) => { node.textContent = fmt(v) } })
    return () => controls.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, reduce, to])

  return (
    <span className={cx('inline-grid justify-items-end', className)}>
      <span aria-hidden="true" className="invisible col-start-1 row-start-1">{fmt(to)}</span>
      <span ref={ref} aria-hidden="true" className="col-start-1 row-start-1">{fmt(reduce ? to : 0)}</span>
      <span className="sr-only">{fmt(to)}</span>
    </span>
  )
}

/** Progress-bar fill that grows from the left (transform only). */
export function Fill({ className, delay = 0 }) {
  return (
    <motion.div
      className={cx(className, 'origin-left')}
      initial={{ scaleX: 0 }}
      whileInView={{ scaleX: 1 }}
      viewport={{ once: true, amount: 0.5 }}
      transition={{ duration: 1.2, ease: EASE, delay }}
    />
  )
}

/** True while the element is on screen and the user allows motion. Gates every continuous loop. */
export function useLoopActive(ref) {
  const inView = useInView(ref, { amount: 0 })
  const reduce = useReducedMotion()
  return inView && !reduce
}

const MButton = motion.create(Button)
/** The shared Button with a gentle lift on hover and a press on tap. */
export function MotionButton(props) {
  return <MButton whileHover={{ y: -2, transition: SPRING }} whileTap={{ scale: 0.98, transition: SPRING }} {...props} />
}
