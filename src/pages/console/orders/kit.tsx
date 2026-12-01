import { useState, type ReactNode } from 'react'
import { Bot, Building2, CheckCircle2, Link2, Stethoscope, User, Loader2 } from '../../../components/icons'
import { Avatar, Badge } from '../../../components/ui'
import { useToast } from '../../../lib/hooks'
import { AI_TRACK, patientMrn, patientName, type AiTrack, type TimelineEvent } from '../../../lib/mock/orderTracking'
import { sleep, cn, fmtDate, fmtTime } from '../../../lib/utils'

export function AiTrackBadge({ s }: { s: AiTrack }) {
  const m = AI_TRACK[s]
  return <Badge tone={m.tone} dot>{m.label}</Badge>
}

export function PatientCell({ id, sub }: { id: string; sub?: ReactNode }) {
  const name = patientName(id)
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <Avatar name={name} size={30} />
      <div className="min-w-0">
        <div className="text-[13.5px] font-medium truncate">{name}</div>
        <div className="text-[12px] text-muted tabular-nums truncate">{sub ?? patientMrn(id)}</div>
      </div>
    </div>
  )
}

export const when = (iso: string) => `${fmtDate(iso, { day: 'numeric', month: 'short' })}, ${fmtTime(iso)}`

const ACTOR_ICON: Record<TimelineEvent['actor'], ReactNode> = {
  system: <Link2 />, ai: <Bot />, clinician: <Stethoscope />, partner: <Building2 />, patient: <User />,
}

/** Append-only event history. Each entry shows the first characters of its chained hash. */
export function Timeline({ events }: { events: TimelineEvent[] }) {
  const toast = useToast()
  const [verifying, setVerifying] = useState(false)
  return (
    <div>
      <ol className="relative">
        {events.map((e, i) => (
          <li key={e.hash} className="relative flex gap-3 pb-4 last:pb-0">
            {i < events.length - 1 && <span aria-hidden className="absolute left-[13px] top-7 bottom-0 w-px bg-line" />}
            <span className={cn('relative z-[1] size-[27px] shrink-0 rounded-full grid place-items-center ring-4 ring-surface [&>svg]:size-3.5',
              e.actor === 'ai' ? 'bg-ai-50 text-ai' : e.actor === 'clinician' ? 'bg-brand-50 text-brand-700' : e.actor === 'patient' ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-ink/60')}>
              {ACTOR_ICON[e.actor]}
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="text-[13px] leading-snug text-ink">{e.text}</div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11.5px] text-muted">
                <span>{e.who}</span><span aria-hidden>·</span><span className="tabular-nums">{when(e.at)}</span>
                <span className="font-mono text-[10.5px] text-stone-500" title="Hash of this entry, chained to the one before">#{e.hash.slice(0, 8)}</span>
              </div>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-stone-50 border border-line px-3 py-2">
        <span className="text-[12px] text-muted">Append-only · {events.length} entries, each hashed to the one before</span>
        <button disabled={verifying} onClick={async () => { setVerifying(true); await sleep(900); setVerifying(false); toast.success(`Chain intact · ${events.length} of ${events.length} entries verified`) }}
          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-brand-700 hover:underline cursor-pointer disabled:opacity-60">
          {verifying ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />} Verify
        </button>
      </div>
    </div>
  )
}

/** A stat that doubles as a filter. */
export function FilterStat({ label, value, active, onClick, tone }: { label: string; value: number; active: boolean; onClick: () => void; tone?: 'danger' | 'warning' | 'ai' }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={cn('text-left rounded-xl border bg-surface px-4 py-3.5 shadow-card transition cursor-pointer',
        active ? 'border-brand ring-2 ring-brand/15' : 'border-line hover:border-stone-300')}>
      <div className="text-[12.5px] font-medium text-muted">{label}</div>
      <div className={cn('mt-1.5 text-[24px] font-semibold tabular-nums leading-none',
        value > 0 && tone === 'danger' ? 'text-rose-600' : value > 0 && tone === 'warning' ? 'text-amber-700' : 'text-ink')}>{value}</div>
    </button>
  )
}

export function Section({ title, children, action }: { title: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="mt-6 first:mt-0">
      <div className="flex items-center justify-between gap-3 mb-2.5">
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}
