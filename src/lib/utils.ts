import { ORG } from './data'

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

export const money = (n: number) => `${ORG.currency}\u00a0${Math.round(n).toLocaleString("en-IN")}`

export const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  new Date(iso).toLocaleDateString('en-GB', opts)

export const fmtDay = (iso: string) => {
  const d = new Date(iso)
  const today = new Date()
  const diff = Math.round((new Date(d.toDateString()).getTime() - new Date(today.toDateString()).getTime()) / 86400000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

export const ago = (iso: string) => {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000))
  if (s < 60) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.round(h / 24)
  return `${d}d ago`
}

export const initials = (name: string) =>
  name.replace(/^Dr\.\s*/, '').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase()

const AVATAR_TONES = [
  '#235359', '#334155', '#2d4a6a', '#3d584b',
  '#4c4656', '#54493e', '#264653', '#3f4a54',
]
export const gradFor = (seed: string) => {
  let h = 0
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return AVATAR_TONES[h % AVATAR_TONES.length]
}

/* ---------------------------------------------------------------------------
   Readable foregrounds on an arbitrary accent fill.

   Programme, channel and payment-method colours come from the data, not from
   the theme, so a hard-coded `text-white` on them is a coin flip: white reads
   on #e5484d but scores 2.0:1 on amber #f5a524. These helpers pick the
   foreground from the fill's own luminance instead, and darken the fill when
   neither black nor white clears WCAG AA. Being data-driven, they behave the
   same in light and dark.
--------------------------------------------------------------------------- */

const INK = '#0b1d26'
const WHITE = '#ffffff'

const rgbOf = (hex: string): [number, number, number] | null => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]
}
const hexOf = (c: number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
const WEIGHTS = [0.2126, 0.7152, 0.0722]
const luminance = (c: number[]) =>
  c.reduce((a, v, i) => {
    const n = v / 255
    return a + WEIGHTS[i] * (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)
  }, 0)
const contrast = (a: number[], b: number[]) => {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
const AA = 4.5
const INK_RGB = rgbOf(INK)!
const WHITE_RGB = rgbOf(WHITE)!
/** Mix `rgb` toward the panel ink until white text on it clears AA. */
const sink = (rgb: number[]) => {
  for (let keep = 0.96; keep > 0; keep -= 0.04) {
    const mixed = rgb.map((v, i) => v * keep + INK_RGB[i] * (1 - keep))
    if (contrast(mixed, WHITE_RGB) >= AA) return hexOf(mixed)
  }
  return INK
}

/**
 * Fill + foreground for a solid accent chip carrying small text or an icon,
 * shaped as a style object so it drops straight into `style={onTone(c)}`.
 * Non-hex input (`var(--brand)`) is left alone with white on it, since the
 * white-label brand is resolved by the browser, not here.
 */
export const onTone = (tone: string): { background: string; color: string } => {
  const rgb = rgbOf(tone)
  if (!rgb) return { background: tone, color: WHITE }
  const onInk = contrast(rgb, INK_RGB)
  const onWhite = contrast(rgb, WHITE_RGB)
  if (Math.max(onInk, onWhite) >= AA) return { background: tone, color: onInk >= onWhite ? INK : WHITE }
  return { background: sink(rgb), color: WHITE }
}

/** Just the readable foreground for `tone` — for a mark painted over a swatch. */
export const inkOn = (tone: string) => onTone(tone).color

/** `tone` darkened just enough to carry white text — for gradient stops. */
export const deepTone = (tone: string) => {
  const rgb = rgbOf(tone)
  if (!rgb) return tone
  return contrast(rgb, WHITE_RGB) >= AA ? tone : sink(rgb)
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
