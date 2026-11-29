/**
 * ---------------------------------------------------------------------------
 *  MOTION TOKENS
 * ---------------------------------------------------------------------------
 *  Motion is a design token like colour or type, so it lives in one place and
 *  is referenced by name. Nothing in the app should hand-write a duration or a
 *  cubic-bezier; if a value is missing here, it gets added here.
 *
 *  The house style is restraint. Enterprise software is used all day by people
 *  who are not watching the animation — they are reading the number it just
 *  moved. So: short, decelerating, no overshoot on anything informational, and
 *  transform/opacity only so the compositor does the work and dense pages stay
 *  at 60fps. Spring is reserved for surfaces the user summoned themselves
 *  (dialogs, drawers), where a little physical weight reads as responsiveness.
 * ---------------------------------------------------------------------------
 */
import type { Transition, Variants } from 'motion/react'

/* --- Easing ---------------------------------------------------------------
   `standard` is the default. `entrance` decelerates harder, for things that
   arrive from nowhere. `exit` accelerates, because something leaving should
   not linger. `emphasis` is the only curve with overshoot and is reserved for
   a single deliberate accent — never for text or data. */
export const EASE = {
  standard: [0.2, 0.7, 0.2, 1],
  entrance: [0.16, 1, 0.3, 1],
  exit: [0.4, 0, 1, 1],
  emphasis: [0.34, 1.26, 0.64, 1],
} as const

/* --- Duration (seconds) ---------------------------------------------------
   Anything above `slow` starts to feel like the app is thinking rather than
   responding. `page` is the one exception and is still under a third of a
   second. */
export const DUR = {
  instant: 0.09,
  fast: 0.14,
  base: 0.2,
  slow: 0.3,
  page: 0.26,
} as const

/* --- Springs --------------------------------------------------------------
   Tuned to settle without visible wobble: high stiffness, damping close to
   critical. `dialog` carries a touch of mass so a modal feels like an object;
   `snappy` is for small controls where any settle time reads as lag. */
export const SPRING: Record<'dialog' | 'panel' | 'snappy', Transition> = {
  dialog: { type: 'spring', stiffness: 420, damping: 34, mass: 0.9 },
  panel: { type: 'spring', stiffness: 380, damping: 36, mass: 1 },
  snappy: { type: 'spring', stiffness: 600, damping: 30, mass: 0.6 },
}

/* --- Named transitions ---------------------------------------------------- */
export const T = {
  fast: { duration: DUR.fast, ease: EASE.standard },
  base: { duration: DUR.base, ease: EASE.standard },
  enter: { duration: DUR.base, ease: EASE.entrance },
  leave: { duration: DUR.fast, ease: EASE.exit },
  page: { duration: DUR.page, ease: EASE.entrance },
} satisfies Record<string, Transition>

/* --- Variants -------------------------------------------------------------
   Shared so that the same gesture means the same thing everywhere: a rise of
   8px is "a page or section arriving", 6px is "a row arriving", and scale is
   only ever used by summoned surfaces. */

/** Route-level entry. Exit is intentionally absent — see PageTransition. */
export const pageVariants: Variants = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: T.page },
}

/** Scrim behind a dialog or drawer. */
export const scrimVariants: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: DUR.base, ease: EASE.standard } },
  exit: { opacity: 0, transition: { duration: 0.18, ease: EASE.exit } },
}

/**
 * Centre-screen dialog. Rises and settles on open; on close it moves *towards*
 * the viewer and dissolves, rather than shrinking back the way it came.
 *
 * The two halves are deliberately on different curves, and that is the whole
 * trick:
 *
 *   scale   decelerating, so the push forward happens almost entirely in the
 *           first few frames and is read as a movement.
 *   opacity accelerating, so it holds nearly solid through that push and only
 *           then falls away.
 *
 * Run together they read as one gesture - forward, then gone - and because the
 * opacity lands first, the dialog is never actually seen at full 1.03. That is
 * what keeps it from looking like a zoom effect; the growth is felt more than
 * it is seen. The small negative `y` lifts it very slightly off the page as it
 * goes, which stops the movement reading as flat.
 */
export const dialogVariants: Variants = {
  initial: { opacity: 0, scale: 0.97, y: 12 },
  animate: { opacity: 1, scale: 1, y: 0, transition: SPRING.dialog },
  exit: {
    opacity: 0,
    scale: 1.03,
    y: -4,
    transition: {
      duration: 0.2,
      ease: EASE.entrance,
      opacity: { duration: 0.17, ease: EASE.exit },
    },
  },
}

/** Mobile dialogs dock to the bottom edge instead of floating. */
export const sheetVariants: Variants = {
  initial: { opacity: 0, y: '100%' },
  animate: { opacity: 1, y: 0, transition: SPRING.panel },
  exit: { opacity: 0, y: '100%', transition: { duration: DUR.base, ease: EASE.exit } },
}

/** Right-hand drawer. */
export const drawerVariants: Variants = {
  initial: { x: '100%' },
  animate: { x: 0, transition: SPRING.panel },
  exit: { x: '100%', transition: { duration: DUR.base, ease: EASE.exit } },
}

/** Toasts arrive from the bottom-right and collapse out of the stack. */
export const toastVariants: Variants = {
  initial: { opacity: 0, y: 16, scale: 0.96 },
  animate: { opacity: 1, y: 0, scale: 1, transition: SPRING.snappy },
  exit: { opacity: 0, x: 24, scale: 0.96, transition: { duration: DUR.fast, ease: EASE.exit } },
}

/**
 * Popovers and menus. These grow from the corner nearest their trigger, which
 * is what makes a dropdown feel attached to the button that opened it rather
 * than merely positioned under it — so the caller must also set a
 * transform-origin (the `Menu` primitive does this from its `origin` prop).
 *
 * The exit is the important half. A menu that fades in and then vanishes on
 * close reads as "hide and show" no matter how good the entrance is; the
 * shorter, accelerating exit is what makes dismissal feel deliberate.
 */
export const popoverVariants: Variants = {
  initial: { opacity: 0, scale: 0.95, y: -6 },
  animate: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.18, ease: EASE.entrance } },
  exit: { opacity: 0, scale: 0.96, y: -4, transition: { duration: 0.12, ease: EASE.exit } },
}

/** The click-catcher behind an open menu. Fades only; it must not move. */
export const catcherVariants: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: DUR.fast } },
  exit: { opacity: 0, transition: { duration: DUR.fast } },
}

/* --- Stagger --------------------------------------------------------------
   `STAGGER_STEP` is deliberately small. A long cascade looks like a showreel;
   a short one looks like the page assembled itself. */
export const STAGGER_STEP = 0.045

export const staggerParent = (step: number = STAGGER_STEP, delay = 0): Variants => ({
  initial: {},
  animate: { transition: { staggerChildren: step, delayChildren: delay } },
})

export const staggerChild: Variants = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: { duration: DUR.base, ease: EASE.entrance } },
}
