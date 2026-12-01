// Patient-facing lab results and prescription tracking (SRS 3.16 / 3.17).
// Results only appear once a clinician has reviewed and released them; until
// then the patient sees where the sample is and when to expect it.

import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, CheckCircle2, ChevronDown, Clock, Download, FlaskConical, Info, MessageCircle, ShieldCheck, Sparkles } from '../../components/icons'
import { AIBadge, Badge, Button, Card, EmptyState } from '../../components/ui'
import { useToast } from '../../lib/hooks'
import { cn, fmtDate, fmtTime, ago } from '../../lib/utils'
import { markPatientViewed, useOrderTracking, type LabOrder, type PharmacyOrder } from '../../lib/mock/orderTracking'

const ME = 'u1'
const ME_NAME = 'Rajesh Kumar Shrestha'
const dt = (iso: string) => `${fmtDate(iso, { day: 'numeric', month: 'short' })} · ${fmtTime(iso)}`

/** Portal order → tracked partner order. */
export const TRACK_LINK: Record<string, string> = { 'PH-88214': 'PHO-7741', 'LB-44102': 'LAB-50231', 'LB-43310': 'LAB-50164' }

function patientStatus(o: LabOrder): { label: string; tone: 'success' | 'info' | 'neutral' | 'warning'; note: string } {
  switch (o.status) {
    case 'pending-collection': return { label: o.collection === 'home' ? 'Collection booked' : 'Visit booked', tone: 'neutral', note: `${o.collection === 'home' ? 'Home collection' : 'Sample at the clinic'} on ${dt(o.collectAt)}.` }
    case 'in-progress': return { label: 'At the lab', tone: 'info', note: `Your sample reached ${o.refLab}. Results are expected by ${fmtTime(o.dueAt)}.` }
    case 'results-ready': return { label: 'With your doctor', tone: 'info', note: `${o.orderedBy} is reviewing your results. You will be notified when they are ready to view.` }
    case 'on-hold': return { label: 'Repeat test needed', tone: 'warning', note: 'Your care team needs a fresh sample to confirm one result. They will contact you to arrange it.' }
    case 'released': return { label: 'Ready', tone: 'success', note: '' }
  }
}

export function LabResults({ openId }: { openId?: string }) {
  const { labs } = useOrderTracking()
  const mine = labs.filter((l) => l.patientId === ME).sort((a, b) => b.orderedAt.localeCompare(a.orderedAt))
  const firstReleased = mine.find((l) => l.status === 'released')?.id
  const [open, setOpen] = useState<string | null>(openId ?? firstReleased ?? null)
  useEffect(() => { if (openId) setOpen(openId) }, [openId])
  if (!mine.length) return <Card><EmptyState icon={<FlaskConical />} title="No lab tests yet" body="Tests your doctor orders will appear here with live progress." /></Card>
  return (
    <div className="grid xl:grid-cols-[1fr_320px] gap-6">
      <div className="space-y-4 min-w-0">
        {mine.map((o) => <LabCard key={o.id} o={o} open={open === o.id} onToggle={() => setOpen(open === o.id ? null : o.id)} />)}
      </div>
      <Card className="p-5 h-fit text-[13px] space-y-3">
        <div className="flex items-center gap-2 font-semibold"><ShieldCheck className="size-4 text-brand" /> How results reach you</div>
        <ol className="space-y-2.5 text-muted">
          {['The lab sends your report securely to your care team.', 'Your doctor checks every value before anything is shared with you.', 'You get a notification with a plain-language explanation.', 'Questions? Message your doctor straight from the result.'].map((t, i) => (
            <li key={t} className="flex gap-2.5"><span className="size-5 rounded-full bg-stone-100 text-ink/70 text-[11px] font-semibold grid place-items-center shrink-0">{i + 1}</span>{t}</li>
          ))}
        </ol>
      </Card>
    </div>
  )
}

function LabCard({ o, open, onToggle }: { o: LabOrder; open: boolean; onToggle: () => void }) {
  const nav = useNavigate()
  const toast = useToast()
  const st = patientStatus(o)
  const released = o.status === 'released' && o.report
  useEffect(() => { if (open && released) markPatientViewed(o.id, ME_NAME) }, [open, released, o.id])
  const out = o.report?.results.filter((r) => r.flag !== 'normal').length ?? 0
  return (
    <Card className="overflow-hidden">
      <button onClick={released ? onToggle : undefined} className={cn('w-full p-5 flex items-start gap-3 text-left', released && 'cursor-pointer hover:bg-stone-50/50')}>
        <span className={cn('size-10 rounded-xl grid place-items-center shrink-0', released ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-ink/70')}>{released ? <CheckCircle2 className="size-5" /> : <FlaskConical className="size-5" />}</span>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2"><span className="font-semibold text-[14.5px]">{o.tests.join(', ')}</span><Badge tone={st.tone} dot>{st.label}</Badge></div>
          <div className="text-[12.5px] text-muted mt-0.5">{o.refLab} · ordered by {o.orderedBy} · {fmtDate(o.orderedAt, { day: 'numeric', month: 'short', year: 'numeric' })}</div>
          {!released && <p className="text-[13px] mt-2 text-ink/85">{st.note}</p>}
          {released && !open && <p className="text-[13px] mt-2 text-ink/85">{out ? `${out} of ${o.report!.results.length} values outside the usual range` : 'All values in the usual range'} · reviewed by {o.review?.by ?? o.orderedBy}</p>}
        </div>
        {released && <ChevronDown className={cn('size-4 text-muted mt-1 transition', open && 'rotate-180')} />}
      </button>

      {!released && <Progress o={o} />}

      {released && open && (
        <div className="px-5 pb-5 space-y-4 animate-fade-up">
          <div className="rounded-2xl border border-line p-4 bg-stone-50/50">
            <div className="flex flex-wrap items-center gap-2"><span className="text-[12px] uppercase tracking-wider font-semibold text-ink/70">What this means</span><AIBadge>Plain-language summary</AIBadge><Badge tone="success" className="ml-auto"><Check className="size-3" /> Reviewed by {o.review?.by ?? o.orderedBy}</Badge></div>
            <p className="text-[14px] leading-relaxed mt-2">{o.report!.patientSummary}</p>
          </div>
          <div className="rounded-2xl border border-line divide-y divide-line">
            {o.report!.results.map((r) => (
              <div key={r.analyte} className="px-4 py-3 flex items-center gap-3">
                <span className={cn('size-2.5 rounded-full shrink-0', r.flag === 'normal' ? 'bg-emerald-500' : r.flag === 'critical' ? 'bg-rose-500' : 'bg-amber-400')} />
                <div className="flex-1 min-w-0"><div className="text-[13.5px] font-medium">{r.analyte}</div><div className="text-[12px] text-muted">Usual range {r.ref}{r.unit && ` ${r.unit}`}{r.prev && ` · last time ${r.prev}`}</div></div>
                <div className="text-right shrink-0">
                  <div className={cn('text-[15px] font-semibold tabular-nums', r.flag === 'normal' ? 'text-ink' : r.flag === 'critical' ? 'text-rose-700' : 'text-amber-700')}>{r.value} <span className="text-[11.5px] font-normal text-muted">{r.unit}</span></div>
                  <div className="text-[11.5px] text-muted">{r.flag === 'normal' ? 'Normal' : r.flag === 'low' ? 'Below range' : r.flag === 'high' ? 'Above range' : 'Needs attention'}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={<Download className="size-4" />} onClick={() => toast.success(`${o.id} report (PDF) saved to your device`)}>Download report</Button>
            <Button size="sm" variant="secondary" icon={<MessageCircle className="size-4" />} onClick={() => nav('/portal/messages')}>Ask {o.review?.by.split(' ').slice(0, 2).join(' ') ?? 'your doctor'}</Button>
          </div>
          <p className="text-[12px] text-muted flex gap-2"><Info className="size-3.5 shrink-0 mt-0.5" />This explanation was drafted by AI and checked by your doctor. It is not a diagnosis. Released {o.review ? ago(o.review.at) : ''}.</p>
        </div>
      )}
    </Card>
  )
}

function Progress({ o }: { o: LabOrder }) {
  const steps = [['Ordered', true], ['Sample collected', o.status !== 'pending-collection'], ['At the lab', o.status !== 'pending-collection'], ['Doctor review', o.status === 'results-ready' || o.status === 'on-hold'], ['Ready', false]] as const
  const idx = steps.reduce((a, [, done], i) => (done ? i : a), 0)
  return (
    <div className="px-5 pb-5">
      <div className="flex">
        {steps.map(([l], i) => (
          <div key={l} className="flex-1 flex flex-col items-center relative">
            {i > 0 && <span className={cn('absolute top-2.5 right-1/2 w-full h-0.5', i <= idx ? 'bg-brand' : 'bg-stone-200')} />}
            <span className={cn('relative z-10 size-5 rounded-full grid place-items-center', i <= idx ? 'bg-brand text-white' : 'bg-surface border-2 border-stone-200')}>{i < idx ? <Check className="size-3" /> : i === idx ? <Clock className="size-3" /> : null}</span>
            <span className={cn('text-[11px] mt-1.5 text-center leading-tight', i <= idx ? 'text-ink font-medium' : 'text-muted')}>{l}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Inside an active medicine order: what the pharmacy actually packed, checked against the prescription. */
export function RxCheck({ orderId }: { orderId: string }) {
  const { rx } = useOrderTracking()
  const o: PharmacyOrder | undefined = rx.find((x) => x.id === TRACK_LINK[orderId])
  const [hist, setHist] = useState(false)
  if (!o) return null
  const checked = o.lines.filter((l) => l.dispensed).length
  return (
    <div className="mx-5 mb-4 rounded-2xl border border-line">
      <div className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <ShieldCheck className="size-4 text-emerald-600" />
          <span className="text-[13.5px] font-semibold">Checked against your prescription</span>
          <AIBadge className="ml-auto">AI check</AIBadge>
        </div>
        <p className="text-[13px] text-ink/85 mt-1.5 leading-relaxed">{o.patientSummary}</p>
        <ul className="mt-3 grid sm:grid-cols-2 gap-x-4 gap-y-1.5">
          {o.lines.map((l) => (
            <li key={l.drug} className="flex items-center gap-2 text-[12.5px]">
              {l.match === 'match' || l.match === 'substitution' ? <CheckCircle2 className="size-3.5 text-emerald-600 shrink-0" /> : <Clock className="size-3.5 text-amber-600 shrink-0" />}
              <span className="truncate">{l.drug} {l.strength} ×{l.qty}</span>
              {l.match === 'substitution' && <span className="text-[11px] text-muted shrink-0">generic</span>}
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-center gap-3 text-[12px] text-muted">
          <span>{checked} of {o.lines.length} items verified · {o.pharmacy}</span>
          <button onClick={() => setHist((h) => !h)} className="ml-auto inline-flex items-center gap-1 font-medium text-brand cursor-pointer">{hist ? 'Hide' : 'Show'} history <ChevronDown className={cn('size-3.5 transition', hist && 'rotate-180')} /></button>
        </div>
      </div>
      {hist && (
        <ol className="border-t border-line px-4 py-3 space-y-2.5">
          {o.timeline.map((e, i) => (
            <li key={i} className="flex gap-3 text-[12.5px]">
              <span className="w-24 shrink-0 text-muted tabular-nums">{dt(e.at)}</span>
              <span className={cn('flex-1', e.actor === 'ai' && 'text-ai')}>{e.actor === 'ai' && <Sparkles className="inline size-3 mr-1 -mt-0.5" />}{e.text}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
