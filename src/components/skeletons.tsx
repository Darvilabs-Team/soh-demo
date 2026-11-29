/**
 * ---------------------------------------------------------------------------
 *  SKELETON SYSTEM
 * ---------------------------------------------------------------------------
 *  A skeleton's job is to make the layout stop moving. If the placeholder has
 *  a different shape from the content that replaces it, the page jumps on
 *  arrival and the skeleton has made things worse — so every primitive here
 *  mirrors the geometry of a real component from ui.tsx: the same radius, the
 *  same border, the same padding, the same line heights.
 *
 *  Three rules the whole file follows:
 *
 *  1. Keep the chrome, blank the content. A loading card is a real card —
 *     border, radius, shadow — with shimmer where its text will be. One grey
 *     rectangle standing in for a card is the thing that reads as unfinished.
 *
 *  2. Never flash. `.skeleton-sheet` holds the placeholder at zero opacity for
 *     120ms, so anything that resolves quickly shows nothing at all instead of
 *     a blink of grey.
 *
 *  3. Structure, not noise. Widths vary on a fixed cycle rather than randomly,
 *     so a skeleton looks like prose without re-shuffling on every render.
 * ---------------------------------------------------------------------------
 */
import type { ReactNode } from 'react'
import { cn } from '../lib/utils'

/* ------------------------------------------------------------- helpers --- */

/** A single shimmering block. The one place `.skeleton` is referenced. */
export function Shimmer({ className }: { className?: string }) {
  return <div className={cn('skeleton', className)} aria-hidden />
}

/**
 * Wraps a whole placeholder screen: announces politely to assistive tech and
 * applies the anti-flash delay.
 */
export function SkeletonSheet({ children, className, label = 'Loading' }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className={cn('skeleton-sheet', className)}>
      {children}
    </div>
  )
}

/** Deterministic width cycle — prose-like, stable across renders. */
const WIDTHS = ['w-[92%]', 'w-[78%]', 'w-[85%]', 'w-[64%]', 'w-[88%]', 'w-[71%]']
const widthAt = (i: number) => WIDTHS[i % WIDTHS.length]

/* ---------------------------------------------------------------- text --- */

export function SkeletonText({ lines = 3, className, last = 'w-1/2' }: { lines?: number; className?: string; last?: string }) {
  return (
    <div className={cn('space-y-2', className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <Shimmer key={i} className={cn('h-3', i === lines - 1 ? last : widthAt(i))} />
      ))}
    </div>
  )
}

/** Mirrors <PageHeader>: eyebrow, 23–26px title, subtitle, action cluster. */
export function SkeletonPageHeader({ actions = 2 }: { actions?: number }) {
  return (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-5">
      <div className="space-y-2.5">
        <Shimmer className="h-3 w-24" />
        <Shimmer className="h-7 w-64 md:w-80 rounded-lg" />
        <Shimmer className="h-3 w-full max-w-md" />
      </div>
      {actions > 0 && (
        <div className="flex items-center gap-2">
          {Array.from({ length: actions }).map((_, i) => (
            <Shimmer key={i} className={cn('h-9 rounded-lg', i === actions - 1 ? 'w-32' : 'w-24')} />
          ))}
        </div>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------- card --- */

/** Card chrome with a blank body — the base for every panel placeholder. */
export function SkeletonCard({ children, className, header = true, icon = false }: { children?: ReactNode; className?: string; header?: boolean; icon?: boolean }) {
  return (
    <div className={cn('bg-surface rounded-xl border border-line shadow-card', className)}>
      {header && (
        <div className="flex items-start justify-between gap-4 px-5 pt-4.5 pb-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            {icon && <Shimmer className="size-7.5 shrink-0 rounded-md" />}
            <div className="min-w-0 flex-1 space-y-2">
              <Shimmer className="h-3.5 w-40" />
              <Shimmer className="h-3 w-56 max-w-full" />
            </div>
          </div>
          <Shimmer className="h-7 w-20 rounded-md" />
        </div>
      )}
      {children}
    </div>
  )
}

/* ---------------------------------------------------------------- stat --- */

/** Mirrors <Stat> exactly: p-4.5, 12.5px label, 24px figure, delta row. */
export function SkeletonStat() {
  return (
    <div className="bg-surface rounded-xl border border-line shadow-card p-4.5">
      <div className="flex items-start justify-between gap-2">
        <Shimmer className="h-3 w-24" />
        <Shimmer className="size-7 rounded-md" />
      </div>
      <Shimmer className="mt-2.5 h-6 w-20 rounded-md" />
      <div className="mt-3 flex items-center gap-1.5">
        <Shimmer className="h-2.5 w-12" />
        <Shimmer className="h-2.5 w-20" />
      </div>
    </div>
  )
}

export function SkeletonStatRow({ count = 4, className }: { count?: number; className?: string }) {
  return (
    <div className={cn('grid grid-cols-2 xl:grid-cols-4 gap-4', className)}>
      {Array.from({ length: count }).map((_, i) => <SkeletonStat key={i} />)}
    </div>
  )
}

/* --------------------------------------------------------------- chart --- */

/**
 * Charts are the one place a flat grey block is genuinely wrong: the reader is
 * waiting to see a *shape*, so the placeholder suggests one. Bars and the area
 * silhouette are drawn from a fixed series, so nothing dances between renders.
 */
const BARS = [52, 71, 44, 86, 63, 92, 58, 77, 49, 83, 67, 95]
const LINE = 'M0,78 C28,62 44,70 70,48 C96,26 118,44 146,30 C174,16 196,30 224,18 C252,6 274,16 300,10'

export function SkeletonChart({
  variant = 'bar', height = 240, axis = true, className,
}: { variant?: 'bar' | 'line' | 'donut' | 'sparkline'; height?: number; axis?: boolean; className?: string }) {
  if (variant === 'sparkline') {
    return (
      <div className={cn('relative w-full', className)} style={{ height }} aria-hidden>
        <svg viewBox="0 0 300 88" preserveAspectRatio="none" className="absolute inset-0 size-full">
          <path d={LINE} fill="none" stroke="var(--skeleton-b)" strokeWidth={3} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
    )
  }

  if (variant === 'donut') {
    return (
      <div className={cn('flex items-center gap-7 px-5 py-6', className)}>
        <div className="relative shrink-0" style={{ width: height * 0.72, height: height * 0.72 }}>
          <div className="skeleton absolute inset-0 !rounded-full" />
          {/* Punch the centre with the card's own surface so it reads as a ring. */}
          <div className="absolute inset-[26%] rounded-full bg-surface" />
        </div>
        <div className="flex-1 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center gap-2.5">
              <Shimmer className="size-2.5 rounded-full shrink-0" />
              <Shimmer className={cn('h-3', widthAt(i))} />
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className={cn('px-5 pb-5 pt-1', className)}>
      <div className="flex gap-3" style={{ height }}>
        {axis && (
          <div className="flex flex-col justify-between py-1 shrink-0">
            {Array.from({ length: 5 }).map((_, i) => <Shimmer key={i} className="h-2 w-7" />)}
          </div>
        )}
        <div className="flex-1 relative">
          {/* Gridlines, so the plot area has the structure of a real chart. */}
          <div className="absolute inset-0 flex flex-col justify-between">
            {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-px w-full bg-line/70" />)}
          </div>
          {variant === 'bar' ? (
            <div className="absolute inset-0 flex items-end justify-between gap-[2.5%]">
              {BARS.map((h, i) => <div key={i} className="skeleton flex-1 !rounded-t-md !rounded-b-none" style={{ height: `${h}%` }} />)}
            </div>
          ) : (
            <svg viewBox="0 0 300 88" preserveAspectRatio="none" className="absolute inset-0 size-full">
              <path d={`${LINE} L300,88 L0,88 Z`} fill="var(--skeleton-a)" />
              <path d={LINE} fill="none" stroke="var(--skeleton-b)" strokeWidth={2.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
          )}
        </div>
      </div>
      {axis && (
        <div className="flex justify-between gap-2 mt-3 pl-10">
          {Array.from({ length: 6 }).map((_, i) => <Shimmer key={i} className="h-2 w-8" />)}
        </div>
      )}
    </div>
  )
}

/* --------------------------------------------------------------- table --- */

/**
 * Mirrors <Table>: uppercase 12px head, px-5 py-3 head cells, py-3.5 body
 * cells, divide-y rows. `lead` renders the first column as avatar + two lines,
 * which is what most index pages in this app actually show.
 */
export function SkeletonTable({
  rows = 8, cols = 5, lead = true, className,
}: { rows?: number; cols?: number; lead?: boolean; className?: string }) {
  return (
    <div className={cn('overflow-hidden', className)}>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line">
            {Array.from({ length: cols }).map((_, i) => (
              <th key={i} className="px-5 py-3"><Shimmer className={cn('h-2.5', i === 0 ? 'w-28' : 'w-16')} /></th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {Array.from({ length: rows }).map((_, r) => (
            <tr key={r}>
              {Array.from({ length: cols }).map((_, c) => (
                <td key={c} className="px-5 py-3.5 align-middle">
                  {c === 0 && lead ? (
                    <div className="flex items-center gap-3">
                      <Shimmer className="size-9 rounded-full shrink-0" />
                      <div className="space-y-1.5 min-w-0">
                        <Shimmer className="h-3 w-32" />
                        <Shimmer className="h-2.5 w-20" />
                      </div>
                    </div>
                  ) : c === cols - 1 ? (
                    <Shimmer className="h-6 w-16 rounded-md" />
                  ) : (
                    <Shimmer className={cn('h-3', widthAt(r + c))} />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Filter/search bar that sits above most tables. */
export function SkeletonToolbar({ filters = 3 }: { filters?: number }) {
  return (
    <div className="flex flex-wrap items-center gap-2 px-5 py-3.5 border-b border-line">
      <Shimmer className="h-9 w-64 rounded-lg" />
      <div className="flex-1" />
      {Array.from({ length: filters }).map((_, i) => <Shimmer key={i} className="h-9 w-24 rounded-lg" />)}
    </div>
  )
}

/* ---------------------------------------------------------------- list --- */

export function SkeletonList({ rows = 5, avatar = true, className }: { rows?: number; avatar?: boolean; className?: string }) {
  return (
    <div className={cn('divide-y divide-line', className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-5 py-3.5">
          {avatar && <Shimmer className="size-9 rounded-full shrink-0" />}
          <div className="flex-1 min-w-0 space-y-2">
            <Shimmer className={cn('h-3', widthAt(i))} />
            <Shimmer className="h-2.5 w-1/3" />
          </div>
          <Shimmer className="h-6 w-14 rounded-md shrink-0" />
        </div>
      ))}
    </div>
  )
}

/* ---------------------------------------------------------------- form --- */

export function SkeletonForm({ fields = 6, columns = 2, className }: { fields?: number; columns?: 1 | 2; className?: string }) {
  return (
    <div className={cn('px-5 py-5', className)}>
      <div className={cn('grid gap-5', columns === 2 ? 'sm:grid-cols-2' : 'grid-cols-1')}>
        {Array.from({ length: fields }).map((_, i) => (
          <div key={i} className="space-y-2">
            <Shimmer className="h-2.5 w-24" />
            <Shimmer className="h-10 w-full rounded-lg" />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-end gap-2 mt-6 pt-5 border-t border-line">
        <Shimmer className="h-9 w-20 rounded-lg" />
        <Shimmer className="h-9 w-28 rounded-lg" />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------ specialised */

/** Day columns with events — for Schedule and Appointments. */
export function SkeletonCalendar({ days = 7, className }: { days?: number; className?: string }) {
  const blocks = [[2, 5], [1, 3, 6], [4], [0, 2, 7], [3, 5], [1, 6], [2]]
  return (
    <div className={cn('overflow-hidden', className)}>
      <div className="grid border-b border-line" style={{ gridTemplateColumns: `repeat(${days}, minmax(0,1fr))` }}>
        {Array.from({ length: days }).map((_, i) => (
          <div key={i} className="px-3 py-3 space-y-1.5 border-r border-line last:border-r-0">
            <Shimmer className="h-2.5 w-8" />
            <Shimmer className="h-4 w-6" />
          </div>
        ))}
      </div>
      <div className="grid" style={{ gridTemplateColumns: `repeat(${days}, minmax(0,1fr))` }}>
        {Array.from({ length: days }).map((_, d) => (
          <div key={d} className="border-r border-line last:border-r-0 p-2 space-y-2" style={{ minHeight: 420 }}>
            {Array.from({ length: 8 }).map((_, slot) =>
              blocks[d % blocks.length].includes(slot)
                ? <Shimmer key={slot} className="h-12 w-full rounded-lg" />
                : <div key={slot} className="h-12" />,
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Thread list beside a transcript — for Messages, consults, agent desk. */
export function SkeletonConversation({ className }: { className?: string }) {
  const bubbles: Array<['in' | 'out', string]> = [
    ['in', 'w-[58%]'], ['out', 'w-[44%]'], ['in', 'w-[66%]'],
    ['out', 'w-[38%]'], ['in', 'w-[50%]'], ['out', 'w-[60%]'],
  ]
  return (
    <div className={cn('grid lg:grid-cols-[320px_1fr] gap-4', className)}>
      <div className="bg-surface rounded-xl border border-line shadow-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-line"><Shimmer className="h-9 w-full rounded-lg" /></div>
        <SkeletonList rows={6} />
      </div>
      <div className="bg-surface rounded-xl border border-line shadow-card flex flex-col overflow-hidden" style={{ minHeight: 480 }}>
        <div className="flex items-center gap-3 px-5 py-4 border-b border-line">
          <Shimmer className="size-10 rounded-full" />
          <div className="space-y-2"><Shimmer className="h-3 w-36" /><Shimmer className="h-2.5 w-24" /></div>
        </div>
        <div className="flex-1 px-5 py-5 space-y-4">
          {bubbles.map(([side, w], i) => (
            <div key={i} className={cn('flex', side === 'out' && 'justify-end')}>
              <Shimmer className={cn('h-14 rounded-2xl', w)} />
            </div>
          ))}
        </div>
        <div className="px-5 py-3.5 border-t border-line flex items-center gap-2">
          <Shimmer className="h-10 flex-1 rounded-lg" />
          <Shimmer className="size-10 rounded-lg shrink-0" />
        </div>
      </div>
    </div>
  )
}

/** Column board — for the contact centre queues. */
export function SkeletonBoard({ columns = 4, className }: { columns?: number; className?: string }) {
  const counts = [3, 5, 2, 4, 3]
  return (
    <div className={cn('grid gap-4', className)} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0,1fr))` }}>
      {Array.from({ length: columns }).map((_, c) => (
        <div key={c} className="bg-surface-2 rounded-xl border border-line p-3 space-y-3">
          <div className="flex items-center justify-between px-1">
            <Shimmer className="h-3 w-24" />
            <Shimmer className="h-5 w-6 rounded-md" />
          </div>
          {Array.from({ length: counts[c % counts.length] }).map((_, i) => (
            <div key={i} className="bg-surface rounded-lg border border-line shadow-card p-3 space-y-2.5">
              <div className="flex items-center gap-2">
                <Shimmer className="size-7 rounded-full" />
                <Shimmer className="h-2.5 w-24" />
              </div>
              <Shimmer className={cn('h-2.5', widthAt(i))} />
              <div className="flex gap-1.5 pt-0.5">
                <Shimmer className="h-5 w-14 rounded-md" />
                <Shimmer className="h-5 w-10 rounded-md" />
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

/** Record header plus tabs plus body — patient charts, provider profiles. */
export function SkeletonDetail({ className }: { className?: string }) {
  return (
    <div className={cn('space-y-4', className)}>
      <div className="bg-surface rounded-xl border border-line shadow-card p-5">
        <div className="flex items-start gap-4">
          <Shimmer className="size-16 rounded-2xl shrink-0" />
          <div className="flex-1 min-w-0 space-y-2.5">
            <Shimmer className="h-5 w-56" />
            <Shimmer className="h-3 w-72 max-w-full" />
            <div className="flex gap-2 pt-1">
              {Array.from({ length: 3 }).map((_, i) => <Shimmer key={i} className="h-6 w-20 rounded-md" />)}
            </div>
          </div>
          <div className="hidden sm:flex gap-2 shrink-0">
            <Shimmer className="h-9 w-24 rounded-lg" />
            <Shimmer className="h-9 w-28 rounded-lg" />
          </div>
        </div>
      </div>
      <div className="flex gap-5 border-b border-line px-1">
        {Array.from({ length: 5 }).map((_, i) => <Shimmer key={i} className="h-2.5 w-16 mb-3" />)}
      </div>
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <SkeletonCard icon><div className="px-5 pb-5"><SkeletonText lines={4} /></div></SkeletonCard>
          <SkeletonCard icon><SkeletonChart variant="line" height={200} /></SkeletonCard>
        </div>
        <div className="space-y-4">
          <SkeletonCard><SkeletonList rows={4} avatar={false} /></SkeletonCard>
          <SkeletonCard><div className="px-5 pb-5"><SkeletonText lines={3} /></div></SkeletonCard>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------ page templates --- */

export function DashboardSkeleton() {
  return (
    <SkeletonSheet className="space-y-4" label="Loading dashboard">
      <SkeletonPageHeader />
      <SkeletonStatRow />
      <div className="grid lg:grid-cols-3 gap-4">
        <SkeletonCard className="lg:col-span-2" icon><SkeletonChart variant="bar" height={260} /></SkeletonCard>
        <SkeletonCard icon><SkeletonChart variant="donut" height={200} /></SkeletonCard>
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <SkeletonCard icon><SkeletonList rows={5} /></SkeletonCard>
        <SkeletonCard icon><SkeletonChart variant="line" height={220} /></SkeletonCard>
      </div>
    </SkeletonSheet>
  )
}

export function IndexSkeleton({ cols = 5, rows = 9 }: { cols?: number; rows?: number }) {
  return (
    <SkeletonSheet className="space-y-4" label="Loading records">
      <SkeletonPageHeader />
      <SkeletonStatRow count={4} />
      <div className="bg-surface rounded-xl border border-line shadow-card overflow-hidden">
        <SkeletonToolbar />
        <SkeletonTable cols={cols} rows={rows} />
        <div className="flex items-center justify-between px-5 py-3.5 border-t border-line">
          <Shimmer className="h-2.5 w-40" />
          <div className="flex gap-1.5">
            {Array.from({ length: 4 }).map((_, i) => <Shimmer key={i} className="size-8 rounded-md" />)}
          </div>
        </div>
      </div>
    </SkeletonSheet>
  )
}

export function DetailSkeleton() {
  return (
    <SkeletonSheet label="Loading record">
      <SkeletonPageHeader actions={2} />
      <SkeletonDetail />
    </SkeletonSheet>
  )
}

export function FormSkeleton() {
  return (
    <SkeletonSheet className="space-y-4" label="Loading settings">
      <SkeletonPageHeader actions={1} />
      <div className="grid lg:grid-cols-[220px_1fr] gap-4">
        <div className="bg-surface rounded-xl border border-line shadow-card p-3 space-y-1.5 h-fit">
          {Array.from({ length: 8 }).map((_, i) => <Shimmer key={i} className="h-9 w-full rounded-lg" />)}
        </div>
        <div className="space-y-4">
          <SkeletonCard icon><SkeletonForm fields={6} /></SkeletonCard>
          <SkeletonCard icon><SkeletonForm fields={2} /></SkeletonCard>
        </div>
      </div>
    </SkeletonSheet>
  )
}

export function CalendarSkeleton() {
  return (
    <SkeletonSheet className="space-y-4" label="Loading schedule">
      <SkeletonPageHeader />
      <div className="bg-surface rounded-xl border border-line shadow-card overflow-hidden">
        <SkeletonToolbar filters={2} />
        <SkeletonCalendar />
      </div>
    </SkeletonSheet>
  )
}

export function ConversationSkeleton() {
  return (
    <SkeletonSheet className="space-y-4" label="Loading conversations">
      <SkeletonPageHeader actions={1} />
      <SkeletonConversation />
    </SkeletonSheet>
  )
}

export function BoardSkeleton() {
  return (
    <SkeletonSheet className="space-y-4" label="Loading queues">
      <SkeletonPageHeader />
      <SkeletonStatRow count={4} />
      <SkeletonBoard />
    </SkeletonSheet>
  )
}

export function ReportSkeleton() {
  return (
    <SkeletonSheet className="space-y-4" label="Loading report">
      <SkeletonPageHeader actions={2} />
      <div className="grid lg:grid-cols-2 gap-4">
        <SkeletonCard icon><SkeletonChart variant="bar" height={240} /></SkeletonCard>
        <SkeletonCard icon><SkeletonChart variant="line" height={240} /></SkeletonCard>
        <SkeletonCard icon><SkeletonChart variant="donut" height={200} /></SkeletonCard>
        <SkeletonCard icon><SkeletonTable cols={4} rows={5} lead={false} /></SkeletonCard>
      </div>
    </SkeletonSheet>
  )
}

/** The patient portal is a single column of cards, not a console grid. */
export function PortalSkeleton() {
  return (
    <SkeletonSheet className="space-y-4" label="Loading">
      <SkeletonPageHeader actions={1} />
      <div className="grid sm:grid-cols-2 gap-4">
        <SkeletonCard className="sm:col-span-2" icon>
          <div className="px-5 pb-5 flex items-center gap-4">
            <Shimmer className="size-14 rounded-2xl shrink-0" />
            <div className="flex-1 space-y-2"><Shimmer className="h-4 w-48" /><Shimmer className="h-3 w-full max-w-sm" /></div>
            <Shimmer className="h-9 w-28 rounded-lg shrink-0 hidden sm:block" />
          </div>
        </SkeletonCard>
        <SkeletonCard icon><SkeletonChart variant="sparkline" height={120} /></SkeletonCard>
        <SkeletonCard icon><div className="px-5 pb-5"><SkeletonText lines={4} /></div></SkeletonCard>
        <SkeletonCard className="sm:col-span-2" icon><SkeletonList rows={4} /></SkeletonCard>
      </div>
    </SkeletonSheet>
  )
}

/**
 * Sign-in, registration and guest-join sit outside both shells: a single
 * centred card on an empty canvas rather than a console grid.
 */
export function AuthSkeleton() {
  return (
    <SkeletonSheet className="min-h-[70vh] grid place-items-center px-4 py-10" label="Loading">
      <div className="w-full max-w-md space-y-5">
        <div className="flex flex-col items-center gap-3">
          <Shimmer className="size-11 rounded-xl" />
          <Shimmer className="h-5 w-44" />
          <Shimmer className="h-3 w-64" />
        </div>
        <div className="bg-surface rounded-xl border border-line shadow-card p-6 space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Shimmer className="h-2.5 w-20" />
              <Shimmer className="h-10 w-full rounded-lg" />
            </div>
          ))}
          <Shimmer className="h-10 w-full rounded-lg mt-1" />
          <div className="flex items-center gap-3 pt-1">
            <Shimmer className="h-px flex-1" />
            <Shimmer className="h-2.5 w-8" />
            <Shimmer className="h-px flex-1" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Shimmer className="h-10 rounded-lg" />
            <Shimmer className="h-10 rounded-lg" />
          </div>
        </div>
      </div>
    </SkeletonSheet>
  )
}

/* ---------------------------------------------------- route → template --- */

/**
 * Picks the placeholder whose shape matches the route about to mount. Order
 * matters: the first matching rule wins, so narrow patterns sit above broad
 * ones. A route with no rule falls back to the dashboard shape, which is the
 * most common layout in the console.
 */
/**
 * Named templates, so a loading state can be reviewed on demand rather than
 * only glimpsed. In development, appending `?skeleton` to any console or
 * portal route holds that route's placeholder on screen, and
 * `?skeleton=<name>` shows a specific one — the practical way to walk a
 * stakeholder through loading states without throttling a network tab.
 */
export const SKELETON_TEMPLATES = {
  dashboard: () => <DashboardSkeleton />,
  index: () => <IndexSkeleton />,
  detail: () => <DetailSkeleton />,
  form: () => <FormSkeleton />,
  calendar: () => <CalendarSkeleton />,
  conversation: () => <ConversationSkeleton />,
  board: () => <BoardSkeleton />,
  report: () => <ReportSkeleton />,
  portal: () => <PortalSkeleton />,
  auth: () => <AuthSkeleton />,
} satisfies Record<string, () => ReactNode>

export type SkeletonTemplate = keyof typeof SKELETON_TEMPLATES

const RULES: Array<[RegExp, () => ReactNode]> = [
  // Specific records before their index pages.
  [/\/patients\/[^/]+|\/chart|\/providers\/[^/]+|\/monitoring\/[^/]+|\/tenants\/[^/]+/, () => <DetailSkeleton />],
  // Conversations and live consults.
  [/messages|consults?|agent-desk|video|consult\/|support|scribe/, () => <ConversationSkeleton />],
  // Calendars.
  [/schedule|appointments|cc-bookings|calendar/, () => <CalendarSkeleton />],
  // Queue boards.
  [/contact-centre|queues?/, () => <BoardSkeleton />],
  // Settings and configuration forms.
  [/settings|organization|branding|interop|profile|config-templates|onboarding|membership/, () => <FormSkeleton />],
  // Analytics.
  [/insights|reports?|report-library|audit|platform\/ops|monitoring/, () => <ReportSkeleton />],
  // Record indexes.
  [/patients|team|tenants|orders|logs|memberships|referrals|find|doctors|coding|billing|knowledge|devices|records|family/, () => <IndexSkeleton />],
  // Patient portal catch-all.
  [/^\/portal/, () => <PortalSkeleton />],
]

export function RouteSkeleton({ pathname, template }: { pathname: string; template?: string | null }) {
  if (template && template in SKELETON_TEMPLATES) {
    return <>{SKELETON_TEMPLATES[template as SkeletonTemplate]()}</>
  }
  const portal = pathname.startsWith('/portal')
  for (const [re, make] of RULES) {
    if (re.test(pathname)) {
      // In the portal the single-column shape is a better match than the
      // console grid for everything except real detail and chat screens.
      if (portal && !/messages|consult|providers\/|records\/|chart/.test(pathname)) return <PortalSkeleton />
      return <>{make()}</>
    }
  }
  return portal ? <PortalSkeleton /> : <DashboardSkeleton />
}
