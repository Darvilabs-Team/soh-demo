import { cn, onTone } from '../lib/utils'

/**
 * Second Option Health (SOH) — SaaS Platform Logomark.
 * Dual interlocking clinical pathways forming an architectural "S" around a
 * luminous emerald medical cross core ("second option / connected care").
 */
export function SohLogoMark({ size = 36, className }: { size?: number; className?: string }) {
  const r = Math.round(size * 0.28)
  return (
    <span
      className={cn(
        'inline-grid place-items-center shrink-0 select-none shadow-xs ring-1 ring-inset ring-white/15',
        className,
      )}
      style={{
        width: size,
        height: size,
        borderRadius: r,
        background: 'linear-gradient(145deg, #0d2530 0%, #07161d 100%)',
      }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" className="w-[74%] h-[74%]" fill="none">
        {/* Upper pathway arc */}
        <path
          d="M27.5 12.5C24.5 9.2 16.5 8.8 13.2 12.6C10.5 15.7 12.8 19.2 18.2 20"
          stroke="#5eead4"
          strokeWidth="3.1"
          strokeLinecap="round"
        />
        {/* Lower pathway arc (second option mirror) */}
        <path
          d="M12.5 27.5C15.5 30.8 23.5 31.2 26.8 27.4C29.5 24.3 27.2 20.8 21.8 20"
          stroke="#38bdf8"
          strokeWidth="3.1"
          strokeLinecap="round"
        />
        {/* Central precision clinical cross */}
        <path
          d="M20 16.2V23.8M16.2 20H23.8"
          stroke="#ffffff"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        {/* Terminal pathway nodes */}
        <circle cx="28" cy="12.8" r="2" fill="#5eead4" />
        <circle cx="12" cy="27.2" r="2" fill="#38bdf8" />
      </svg>
    </span>
  )
}

/**
 * Arclight Health Tech — Technology Vendor Logomark (for superadmin view).
 */
export function VendorLogoMark({ size = 36, className }: { size?: number; className?: string }) {
  const r = Math.round(size * 0.28)
  return (
    <span
      className={cn(
        'inline-grid place-items-center shrink-0 select-none ring-1 ring-inset ring-white/15',
        className,
      )}
      style={{
        width: size,
        height: size,
        borderRadius: r,
        background: 'linear-gradient(145deg, #1e293b 0%, #0f172a 100%)',
      }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" className="w-[70%] h-[70%]" fill="none">
        <path d="M20 8L31 29H25.2L20 18.6L14.8 29H9L20 8Z" fill="#cbd5e1" />
        <path d="M13 24.5C16.8 21.5 23.2 21.5 27 24.5" stroke="#38bdf8" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    </span>
  )
}

/**
 * Meridian Multispeciality Hospital — Flagship Hospital Emblem.
 * Orbital meridian globe ring + twin ascending "M" architectural pillars +
 * clinical cross at the crown. Automatically tracks `--brand` for live
 * white-label recolouring in `/app/branding`.
 */
export function MeridianLogoMark({
  size = 36,
  dark,
  customMonogram,
  className,
}: {
  size?: number
  dark?: boolean
  /** Shown only when the admin rebrands away from Meridian to a custom hospital name */
  customMonogram?: string
  className?: string
}) {
  const r = Math.round(size * 0.28)
  return (
    <span
      className={cn(
        'relative inline-grid place-items-center shrink-0 select-none overflow-hidden',
        dark ? 'bg-white/[0.08] ring-1 ring-inset ring-white/18' : 'bg-brand text-white shadow-xs',
        className,
      )}
      style={{ width: size, height: size, borderRadius: r }}
      aria-hidden="true"
    >
      {/* Subtle top-left specular sheen on solid brand badge */}
      {!dark && (
        <span
          className="pointer-events-none absolute inset-0"
          style={{ background: 'linear-gradient(145deg, rgba(255,255,255,0.18) 0%, rgba(0,0,0,0.10) 100%)' }}
        />
      )}

      {customMonogram ? (
        <svg viewBox="0 0 40 40" className="relative w-[78%] h-[78%]" fill="none">
          <circle
            cx="20"
            cy="20"
            r="15"
            stroke={dark ? 'var(--brand)' : 'rgba(255,255,255,0.38)'}
            strokeWidth="1.8"
            style={dark ? { filter: 'brightness(1.55)' } : undefined}
          />
          <text
            x="20"
            y="25.5"
            textAnchor="middle"
            fill="#ffffff"
            fontFamily="Fraunces, Georgia, serif"
            fontWeight="700"
            fontSize="16"
          >
            {customMonogram}
          </text>
        </svg>
      ) : (
        <svg viewBox="0 0 40 40" className="relative w-[80%] h-[80%]" fill="none">
          {/* Outer meridian orbital ring */}
          <circle
            cx="20"
            cy="20.5"
            r="14.5"
            stroke={dark ? 'var(--brand)' : 'rgba(255,255,255,0.34)'}
            strokeWidth="1.75"
            style={dark ? { filter: 'brightness(1.5)' } : undefined}
          />
          {/* Longitudinal meridian arc */}
          <ellipse
            cx="20"
            cy="20.5"
            rx="7.5"
            ry="14.5"
            stroke={dark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.22)'}
            strokeWidth="1.25"
          />
          {/* Twin ascending M architectural pillars */}
          <path
            d="M11.5 27.5V15.5L20 23.2L28.5 15.5V27.5"
            stroke="#ffffff"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Crown clinical cross */}
          <path
            d="M20 9.2V14.8M17.2 12H22.8"
            stroke={dark ? 'var(--brand)' : '#ffffff'}
            strokeWidth="2.4"
            strokeLinecap="round"
            style={dark ? { filter: 'brightness(1.75) saturate(1.15)' } : undefined}
          />
        </svg>
      )}
    </span>
  )
}

/**
 * Bespoke vector emblems for partner hospitals across the Second Option Health
 * network (`NETWORK` in `src/lib/mock/network.ts`).
 * Uses `onTone(brandColor)` so foreground icons always clear WCAG AA in both themes.
 */
export function HospitalMark({
  id,
  brandColor,
  shortName,
  size = 32,
  rounded = 'lg',
  glassOnDark = false,
  className,
}: {
  id: string
  brandColor: string
  shortName?: string
  size?: number
  rounded?: 'sm' | 'md' | 'lg' | 'xl' | '2xl'
  glassOnDark?: boolean
  className?: string
}) {
  if (id === 'h-meridian') {
    return (
      <span
        className={cn(
          'relative inline-grid place-items-center shrink-0 select-none overflow-hidden',
          rounded === 'sm' && 'rounded-[5px]',
          rounded === 'md' && 'rounded-md',
          rounded === 'lg' && 'rounded-lg',
          rounded === 'xl' && 'rounded-xl',
          rounded === '2xl' && 'rounded-2xl',
          className,
        )}
        style={
          glassOnDark
            ? { width: size, height: size, background: 'rgba(255,255,255,0.15)', color: '#ffffff' }
            : { width: size, height: size, ...onTone(brandColor) }
        }
        aria-hidden="true"
      >
        <svg viewBox="0 0 40 40" className="w-[80%] h-[80%]" fill="none" stroke="currentColor">
          <circle cx="20" cy="20.5" r="14.2" strokeOpacity="0.38" strokeWidth="2" />
          <path d="M11.5 27.5V15.5L20 23.2L28.5 15.5V27.5" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20 9.4V14.6M17.4 12H22.6" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </span>
    )
  }

  const toneStyle = glassOnDark
    ? { width: size, height: size, background: 'rgba(255,255,255,0.16)', color: '#ffffff' }
    : { width: size, height: size, ...onTone(brandColor) }

  return (
    <span
      className={cn(
        'relative inline-grid place-items-center shrink-0 select-none overflow-hidden',
        rounded === 'sm' && 'rounded-[5px]',
        rounded === 'md' && 'rounded-md',
        rounded === 'lg' && 'rounded-lg',
        rounded === 'xl' && 'rounded-xl',
        rounded === '2xl' && 'rounded-2xl',
        className,
      )}
      style={toneStyle}
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" className="w-[74%] h-[74%]" fill="none" stroke="currentColor">
        {renderHospitalGlyph(id, shortName)}
      </svg>
    </span>
  )
}

function renderHospitalGlyph(id: string, shortName?: string) {
  switch (id) {
    // Himal Care Hospital (Pokhara) — Twin Himalayan peaks + clinical cross
    case 'h-himal':
      return (
        <>
          <path d="M4.5 23.5L12 11L17.2 19L21.5 13L27.5 23.5" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M6 26.5H26" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.55" />
          <path d="M21.5 5.5V10.5M19 8H24" strokeWidth="2.3" strokeLinecap="round" />
        </>
      )

    // Ganga Heart & Vascular Institute (Varanasi) — Geometric heart + ECG pulse
    case 'h-ganga':
      return (
        <>
          <path
            d="M16 26.5C16 26.5 6 20.2 6 12.6C6 9.3 8.6 6.8 11.7 6.8C13.7 6.8 15.2 7.8 16 9.3C16.8 7.8 18.3 6.8 20.3 6.8C23.4 6.8 26 9.3 26 12.6C26 20.2 16 26.5 16 26.5Z"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path d="M8.5 16H12.5L14.3 12.5L16.8 19.5L18.8 15.2H23.5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )

    // Sunrise Children's Hospital (Lalitpur) — Rising sun rays + cradling care arc
    case 'h-sunrise':
      return (
        <>
          <path d="M9.5 19A6.5 6.5 0 0 1 22.5 19" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M16 6.5V9.2M8.4 9.8L10.3 11.7M23.6 9.8L21.7 11.7M5.5 17.5H8M24 17.5H26.5" strokeWidth="2.3" strokeLinecap="round" />
          <path d="M6.5 22.5C10.5 25.8 21.5 25.8 25.5 22.5" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )

    // Narayani Medical College Teaching Hospital (Birgunj) — Academic shield + medical cross
    case 'h-narayani':
      return (
        <>
          <path
            d="M16 5.2L25.5 9V15.8C25.5 21.4 21.4 25.5 16 27.2C10.6 25.5 6.5 21.4 6.5 15.8V9L16 5.2Z"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path d="M16 11.5V20.5M11.5 16H20.5" strokeWidth="2.6" strokeLinecap="round" />
        </>
      )

    // Deccan Women & Child Hospital (Pune) — Symmetrical blooming lotus + care core
    case 'h-deccan':
      return (
        <>
          <path d="M16 7C19.5 11.2 19.5 17.2 16 21.5C12.5 17.2 12.5 11.2 16 7Z" strokeWidth="2.3" strokeLinejoin="round" />
          <path d="M16 21.5C11.2 21 7.2 17.8 6.5 13C10.5 13.2 13.8 16.2 16 21.5Z" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M16 21.5C20.8 21 24.8 17.8 25.5 13C21.5 13.2 18.2 16.2 16 21.5Z" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M9.5 25H22.5" strokeWidth="2.3" strokeLinecap="round" />
        </>
      )

    // Koshi Valley Hospital (Biratnagar) — Flowing valley river waves + clinical cross
    case 'h-koshi':
      return (
        <>
          <path d="M16 6.5V14.5M12 10.5H20" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M5.5 19.5C8.5 17.2 11.8 17.2 14.8 19.5C17.8 21.8 21.2 21.8 26.5 19" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M5.5 24.5C8.5 22.2 11.8 22.2 14.8 24.5C17.8 26.8 21.2 26.8 26.5 24" strokeWidth="2.4" strokeLinecap="round" strokeOpacity="0.7" />
        </>
      )

    // Annapurna Neuro Rehab (Kathmandu) — Dual neural pathways + synaptic nodes
    case 'h-annapurna':
      return (
        <>
          <path d="M15 7.5C10.2 7.8 7 11.2 7 16C7 20.8 10.2 24.2 15 24.5V7.5Z" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M17 7.5C21.8 7.8 25 11.2 25 16C25 20.8 21.8 24.2 17 24.5V7.5Z" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="11.5" cy="13.5" r="1.4" fill="currentColor" stroke="none" />
          <circle cx="20.5" cy="13.5" r="1.4" fill="currentColor" stroke="none" />
          <circle cx="11.5" cy="18.5" r="1.4" fill="currentColor" stroke="none" />
          <circle cx="20.5" cy="18.5" r="1.4" fill="currentColor" stroke="none" />
        </>
      )

    // Lumbini Eye & ENT Centre (Butwal) — Precision ocular contour + iris cross
    case 'h-lumbini':
      return (
        <>
          <path d="M4.5 16C7.8 10.2 11.8 8 16 8C20.2 8 24.2 10.2 27.5 16C24.2 21.8 20.2 24 16 24C11.8 24 7.8 21.8 4.5 16Z" strokeWidth="2.3" strokeLinejoin="round" />
          <circle cx="16" cy="16" r="4.2" strokeWidth="2.2" />
          <circle cx="16" cy="16" r="1.5" fill="currentColor" stroke="none" />
        </>
      )

    // Lakeview Diagnostics & Day Care (Pokhara) — Molecular hex prism + lens
    case 'h-lakeview':
      return (
        <>
          <path d="M16 5.5L25 10.8V21.2L16 26.5L7 21.2V10.8L16 5.5Z" strokeWidth="2.3" strokeLinejoin="round" />
          <circle cx="16" cy="16" r="4" strokeWidth="2.2" />
        </>
      )

    // Dhaka Heart Foundation Clinic — Pulse diamond + cross
    case 'h-dhaka':
      return (
        <>
          <path d="M16 5.5L26.5 16L16 26.5L5.5 16L16 5.5Z" strokeWidth="2.3" strokeLinejoin="round" />
          <path d="M9.5 16H13L14.8 12.5L17.4 19.5L19 16H22.5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )

    // Coastal Kidney Care (Kochi) — Paired care arcs + droplet
    case 'h-coastal':
      return (
        <>
          <path d="M13 8.5C8.8 8.5 6.5 12 6.5 16C6.5 20 8.8 23.5 13 23.5C14.8 23.5 15 21 13.8 19C12.8 17.5 12.8 14.5 13.8 13C15 11 14.8 8.5 13 8.5Z" strokeWidth="2.2" />
          <path d="M19 8.5C23.2 8.5 25.5 12 25.5 16C25.5 20 23.2 23.5 19 23.5C17.2 23.5 17 21 18.2 19C19.2 17.5 19.2 14.5 18.2 13C17 11 17.2 8.5 19 8.5Z" strokeWidth="2.2" />
        </>
      )

    // Al Noor Day Surgery Centre (Dubai) — Crescent arc + precision star cross
    case 'h-alnoor':
      return (
        <>
          <path d="M21.5 22.8A8.5 8.5 0 1 1 21.5 9.2A6.8 6.8 0 1 0 21.5 22.8Z" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M21.5 13V19M18.5 16H24.5" strokeWidth="2.3" strokeLinecap="round" />
        </>
      )

    // Terai Community Hospital (Nepalgunj) — Shelter chevron + clinical cross
    case 'h-terai':
      return (
        <>
          <path d="M6 15.5L16 7.5L26 15.5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M16 14V23M11.5 18.5H20.5" strokeWidth="2.6" strokeLinecap="round" />
        </>
      )

    default:
      return (
        <>
          <circle cx="16" cy="16" r="10.5" strokeWidth="2.2" strokeOpacity="0.45" />
          <text x="16" y="20.5" textAnchor="middle" fill="currentColor" stroke="none" fontSize="12" fontWeight="700">
            {(shortName ?? 'H').slice(0, 2).toUpperCase()}
          </text>
        </>
      )
  }
}
