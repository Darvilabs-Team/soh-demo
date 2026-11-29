/**
 * ---------------------------------------------------------------------------
 *  MOTION PRIMITIVES
 * ---------------------------------------------------------------------------
 *  A small, closed set of components that cover every animation the app needs.
 *  Pages compose these rather than reaching for `motion.div` directly, so the
 *  vocabulary stays consistent and a change to the house style is a change to
 *  one file.
 *
 *  Accessibility: MotionRoot sets reducedMotion="user", which makes the motion
 *  library drop transforms and keep opacity for anyone who has asked their OS
 *  to reduce motion. Nothing below needs to check for that individually.
 * ---------------------------------------------------------------------------
 */
import { AnimatePresence, MotionConfig, animate, motion, useInView, useReducedMotion } from 'motion/react'
import type { Transition, Variants } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import {
  DUR, EASE, T, catcherVariants, pageVariants, popoverVariants, staggerChild, staggerParent,
} from '../lib/motion'
import { cn } from '../lib/utils'

/* ---------------------------------------------------------------- root ---- */

/**
 * Mount once, above the router. Supplies the house transition as the default
 * for every unspecified animation and honours the OS reduced-motion setting.
 */
export function MotionRoot({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={T.base as Transition}>
      {children}
    </MotionConfig>
  )
}

/* ------------------------------------------------------- page transition --- */

/**
 * Route-level entry, keyed on the pathname so each navigation replays it.
 *
 * Deliberately enter-only. A true crossfade (AnimatePresence mode="wait")
 * holds the outgoing page on screen until its exit finishes, which adds the
 * exit duration to every perceived navigation — the opposite of what an
 * operator clicking through thirty patients a day wants. Entering alone reads
 * as fast *and* composed, and it sidesteps the scroll-restoration and
 * double-mount problems that exit animations introduce under Suspense.
 */
export function PageTransition({ children, className }: { children: ReactNode; className?: string }) {
  const { pathname } = useLocation()
  return (
    <motion.div
      key={pathname}
      variants={pageVariants}
      initial="initial"
      animate="animate"
      className={className}
    >
      {children}
    </motion.div>
  )
}

/* ------------------------------------------------------------- stagger --- */

/**
 * Cascades its children in. Pair with <StaggerItem> for the children you want
 * to participate; anything else inside renders immediately.
 */
export function Stagger({
  children, className, step, delay = 0, as = 'div',
}: { children: ReactNode; className?: string; step?: number; delay?: number; as?: 'div' | 'ul' | 'section' }) {
  const Comp = motion[as]
  return (
    <Comp variants={staggerParent(step, delay)} initial="initial" animate="animate" className={className}>
      {children}
    </Comp>
  )
}

export function StaggerItem({
  children, className, as = 'div',
}: { children: ReactNode; className?: string; as?: 'div' | 'li' | 'tr' }) {
  const Comp = motion[as]
  return <Comp variants={staggerChild} className={className}>{children}</Comp>
}

/* -------------------------------------------------------------- reveal --- */

/**
 * Enters when scrolled into view, once. For long marketing-style pages and
 * report bodies where animating everything up front would be wasted.
 */
export function Reveal({
  children, className, y = 10, delay = 0, once = true,
}: { children: ReactNode; className?: string; y?: number; delay?: number; once?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once, margin: '-12% 0px -8% 0px' })
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y }}
      animate={inView ? { opacity: 1, y: 0 } : undefined}
      transition={{ duration: DUR.slow, ease: EASE.entrance, delay }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

/* ------------------------------------------------------------ collapse --- */

/** Height-auto expand/collapse, for accordions and inline detail rows. */
export function Collapse({ open, children, className }: { open: boolean; children: ReactNode; className?: string }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ height: { duration: DUR.base, ease: EASE.standard }, opacity: { duration: DUR.fast } }}
          className={cn('overflow-hidden', className)}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ------------------------------------------------------------- popover --- */

/**
 * Anchored menus, dropdowns and popovers.
 *
 * `origin` sets the corner the panel scales out of, and should match where the
 * trigger sits: a menu hanging below a button on the right of the header uses
 * `top-right`, so it appears to unfold from that button. Getting this wrong is
 * what makes a dropdown feel like it merely materialised nearby.
 *
 * The caller still owns positioning (`absolute right-0 mt-2 …`) and dismissal;
 * this only owns the motion. Pass the positioning classes through `className`
 * exactly as they were on the plain <div> it replaces.
 *
 * Named MenuPanel, not Menu: `Menu` is already the hamburger glyph in the
 * app's icon vocabulary, and shadowing it in a file that renders both is a
 * trap.
 */
const ORIGIN = {
  'top-left': 'origin-top-left',
  'top-right': 'origin-top-right',
  'top': 'origin-top',
  'bottom-left': 'origin-bottom-left',
  'bottom-right': 'origin-bottom-right',
  'bottom': 'origin-bottom',
} as const

export function MenuPanel({
  open, children, className, style, origin = 'top-right', role, label, as = 'div',
}: {
  open: boolean
  children: ReactNode
  className?: string
  style?: CSSProperties
  origin?: keyof typeof ORIGIN
  role?: string
  label?: string
  as?: 'div' | 'ul'
}) {
  const Comp = motion[as]
  return (
    <AnimatePresence>
      {open && (
        <Comp
          role={role} aria-label={label} style={style}
          variants={popoverVariants}
          initial="initial" animate="animate" exit="exit"
          className={cn(ORIGIN[origin], className)}
        >
          {children}
        </Comp>
      )}
    </AnimatePresence>
  )
}

/** Alias; `MenuPanel` is the name to reach for. */
export const Popover = MenuPanel

/**
 * The transparent full-screen layer that closes a menu on outside click. Kept
 * separate from <Menu> because it is a sibling, not a child — nesting it would
 * put it inside the scaling transform.
 */
export function MenuCatcher({ open, onClose, className }: { open: boolean; onClose: () => void; className?: string }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          aria-hidden onClick={onClose}
          variants={catcherVariants} initial="initial" animate="animate" exit="exit"
          className={cn('fixed inset-0 z-40', className)}
        />
      )}
    </AnimatePresence>
  )
}

/* ------------------------------------------------------------- overlay --- */

/**
 * Transient overlays that are not anchored to a trigger: call-status banners,
 * a paused-video veil, a slide-in chat rail. Like the menus, the point is the
 * exit — a "Reconnecting…" banner that vanishes the instant the connection
 * returns is easy to miss, whereas one that fades out tells the user what
 * happened.
 *
 * `from` picks the direction it travels. `fade` is for things covering an
 * area, where movement would be wrong.
 */
const OVERLAY_FROM = {
  top: { y: -12 },
  bottom: { y: 12 },
  left: { x: -16 },
  right: { x: 16 },
  fade: {},
} as const

export function Overlay({
  open, children, className, from = 'top', style, as = 'div',
}: {
  open: boolean
  children: ReactNode
  className?: string
  from?: keyof typeof OVERLAY_FROM
  style?: CSSProperties
  as?: 'div' | 'aside'
}) {
  const Comp = motion[as]
  const offset = OVERLAY_FROM[from]
  return (
    <AnimatePresence>
      {open && (
        <Comp
          style={style}
          initial={{ opacity: 0, ...offset }}
          animate={{ opacity: 1, x: 0, y: 0, transition: { duration: DUR.base, ease: EASE.entrance } }}
          exit={{ opacity: 0, ...offset, transition: { duration: DUR.fast, ease: EASE.exit } }}
          className={className}
        >
          {children}
        </Comp>
      )}
    </AnimatePresence>
  )
}

/* ----------------------------------------------------- exit preserve --- */

/**
 * Holds on to the last non-null value for a beat after it clears.
 *
 * This exists because of a trap that defeats every exit animation in the app.
 * The natural way to show a detail panel is:
 *
 *     {row && <RowDrawer row={row} onClose={() => setRow(null)} />}
 *
 * which looks right and is wrong: clicking close sets `row` to null, React
 * removes <RowDrawer> on that very frame, and the AnimatePresence *inside* it
 * never gets to see `open` turn false. The panel has a perfectly good exit
 * animation that can never run. It opens beautifully and then simply ceases to
 * exist — which is exactly what "it's cool when it appears but not when it
 * closes" looks like from the outside.
 *
 * Feeding the held value back in keeps the panel mounted, with content to
 * render, for as long as its exit takes:
 *
 *     const shown = useExitValue(row)
 *     {shown && <RowDrawer row={shown} open={!!row} onClose={() => setRow(null)} />}
 *
 * The delay only has to outlast the longest exit in `lib/motion`; it releases
 * immediately if a new value arrives, so opening a second row while the first
 * is still leaving swaps the content rather than queueing.
 *
 * Panels that are already mounted all the time and return null on a null prop
 * have the same bug for the same reason, and use this internally instead —
 * holding their own prop so there is still something to draw on the way out.
 */
export function useExitValue<T>(value: T, ms = 420): NonNullable<T> | null {
  const [held, setHeld] = useState<NonNullable<T> | null>(value ? (value as NonNullable<T>) : null)

  useEffect(() => {
    if (value) { setHeld(value as NonNullable<T>); return }
    const t = window.setTimeout(() => setHeld(null), ms)
    return () => window.clearTimeout(t)
  }, [value, ms])

  return value ? (value as NonNullable<T>) : held
}

/**
 * The same thing as a wrapper, for the usual call site. This:
 *
 *     {row && <RowDrawer row={row} onClose={() => setRow(null)} />}
 *
 * becomes:
 *
 *     <Mounted value={row}>{(row, open) => (
 *       <RowDrawer row={row} open={open} onClose={() => setRow(null)} />
 *     )}</Mounted>
 *
 * Naming the first parameter after the value it replaces lets the panel's own
 * props stay exactly as they were, and narrows it to non-null inside. The
 * setter is untouched by the shadowing, so dismissal still works the same way.
 */
export function Mounted<T>({
  value, ms, children,
}: { value: T; ms?: number; children: (value: NonNullable<T>, open: boolean) => ReactNode }) {
  const held = useExitValue(value, ms)
  if (held == null) return null
  return <>{children(held, Boolean(value))}</>
}

/* ------------------------------------------------------ animated number --- */

const NUMERIC = /^([^\d-]*)(-?[\d,]*\.?\d+)(.*)$/s

/**
 * Counts a figure up to its value when it first scrolls into view, preserving
 * any prefix or suffix ("$1,284", "98.2%", "1.4k") and the original number's
 * decimal places and thousands separators.
 *
 * Returns null from `parse` for anything non-numeric, which is how <Stat>
 * decides whether a value can be animated at all.
 */
export function parseFigure(raw: string) {
  const m = NUMERIC.exec(raw.trim())
  if (!m) return null
  const [, prefix, digits, suffix] = m
  const grouped = digits.includes(',')
  const value = Number(digits.replace(/,/g, ''))
  if (!Number.isFinite(value)) return null
  const decimals = digits.includes('.') ? digits.split('.')[1].length : 0
  return { prefix, suffix, value, decimals, grouped }
}

/**
 * Below this, a count-up is not worth doing. "0 → 6" is not a flourish, it is
 * a second of the dashboard claiming there are no patients today — which in a
 * clinical console is a misread waiting to happen. Small figures render
 * immediately; only numbers large enough to read as obviously mid-animation
 * get counted.
 */
const COUNT_THRESHOLD = 10

export function AnimatedNumber({
  value, decimals = 0, grouped = true, prefix = '', suffix = '', className,
}: { value: number; decimals?: number; grouped?: boolean; prefix?: string; suffix?: string; className?: string }) {
  const reduce = useReducedMotion()
  const animatable = !reduce && Math.abs(value) >= COUNT_THRESHOLD
  const [shown, setShown] = useState(value)
  const from = useRef(value)

  /**
   * Layout effect, not effect: the first paint already shows the true value,
   * and starting the animation before the browser paints means there is never
   * a frame where the real figure flashes and then resets to zero.
   *
   * Deliberately not gated on scroll position. A stat below the fold would
   * otherwise have to snap back to zero the moment it scrolled into view;
   * animating on mount means anything off-screen has simply settled by the
   * time it is looked at.
   */
  useLayoutEffect(() => {
    if (!animatable) { setShown(value); from.current = value; return }
    const start = from.current === value ? 0 : from.current
    const controls = animate(start, value, {
      duration: 0.75,
      ease: EASE.entrance,
      onUpdate: setShown,
      onComplete: () => { from.current = value },
    })
    return () => controls.stop()
  }, [value, animatable])

  const fmt = (n: number) => n.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: grouped,
  })

  return (
    <span className={className}>
      {/* The settled value is always in the DOM for assistive tech, copy and
          print; the counting text is decorative. */}
      <span aria-hidden>{prefix}{fmt(shown)}{suffix}</span>
      <span className="sr-only">{prefix}{fmt(value)}{suffix}</span>
    </span>
  )
}

/* --------------------------------------------------------------- misc ---- */

/** Re-exported so pages never import the vendor directly. */
export { AnimatePresence, motion }
export type { Variants }
