import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle, ArrowRight, BadgeCheck, CalendarDays, CheckCircle2, ChevronRight, Database, Download, FileStack, Gavel, Gauge, Library, Loader2, MapPin,
  Percent, Presentation, RefreshCw, Share2, ShieldAlert, Sparkles, Tag, Trophy, Users,
} from '../../../components/icons'
import { AIBadge, Badge, Button, Card, CardHeader, Checkbox, Confidence, Modal, PageHeader, Segmented, Skeleton, Table, Td, Textarea, Toggle } from '../../../components/ui'
import { ROLE_USER, useAsync, useBrand, useToast } from '../../../lib/hooks'
import { cn } from '../../../lib/utils'
import {
  AS_OF, BOARD_MEETING, FISCAL_NOTE, PERIODS, buildBoardPack, decideApproval, getApprovals, getBriefing, regenerateSummary, type Approval, type Period,
} from '../../../lib/mock/insights'
import { KpiCard, crore, num } from './kit'

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }
const todayLong = () => new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

export default function ManagementHome() {
  const nav = useNavigate()
  const { brand } = useBrand()
  const [period, setPeriod] = useState<Period>('mtd')
  const b = useAsync(() => getBriefing(period), [period])
  const me = ROLE_USER.management

  return (
    <>
      <PageHeader
        eyebrow={`${todayLong()} · Executive briefing`}
        title={`${greeting()}, Dr. Koirala`}
        subtitle={`${brand.name} — digital health performance across 3 locations, ${PERIODS[period].range}. Data refreshed ${AS_OF}.`}
        actions={<>
          <Button variant="secondary" icon={<Library className="size-4" />} onClick={() => nav('/app/report-library')}>Report library</Button>
          <Button icon={<Gauge className="size-4" />} onClick={() => nav('/app/insights')}>Executive insights</Button>
        </>}
      />

      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-5 animate-fade-up">
        <Segmented value={period} onChange={setPeriod} options={(['mtd', 'qtd', 'ytd'] as Period[]).map((p) => ({ id: p, label: PERIODS[p].label }))} />
        <p className="text-[12.5px] text-muted flex items-start gap-1.5"><CalendarDays className="size-3.5 mt-0.5 shrink-0" />{FISCAL_NOTE}</p>
      </div>

      {/* KPI grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        {b.loading || !b.data ? Array.from({ length: 8 }).map((_, i) => <Card key={i} className="p-5"><Skeleton className="h-3 w-28" /><Skeleton className="h-7 w-24 mt-3" /><Skeleton className="h-3 w-20 mt-2" /><Skeleton className="h-10 mt-3" /></Card>)
          : b.data.kpis.map((k) => <KpiCard key={k.id} k={k} onClick={() => nav(`/app/insights?tab=${k.tab}&period=${period}`)} />)}
      </div>

      <div className="grid xl:grid-cols-[1.65fr_1fr] gap-6">
        <AISummary period={period} data={b.data?.summary} loading={b.loading} />
        <div className="space-y-6 min-w-0">
          <Approvals />
          <BoardMeeting name={me.name} />
        </div>
      </div>

      <League period={period} loading={b.loading} data={b.data?.league} />
    </>
  )
}

// ---------------------------------------------------------------------------
type Summary = Awaited<ReturnType<typeof getBriefing>>['summary']
function AISummary({ period, data, loading }: { period: Period; data?: Summary; loading: boolean }) {
  const toast = useToast()
  const nav = useNavigate()
  const [regen, setRegen] = useState<{ busy: boolean; at?: string }>({ busy: false })
  const [showSources, setShowSources] = useState(false)
  const run = async () => {
    setRegen({ busy: true })
    const r = await regenerateSummary()
    setRegen({ busy: false, at: r.generatedAt })
    toast.ai('Summary regenerated from 14 reports — sent to Anil Basnet for review before it is shared.')
  }
  const busy = loading || regen.busy || !data
  return (
    <Card className="ai-border animate-fade-up min-w-0">
      <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-line">
        <div className="flex flex-wrap items-center gap-2 justify-between">
          <div className="flex items-center gap-2 flex-wrap"><AIBadge>AI-written executive summary</AIBadge><Badge tone="neutral">{PERIODS[period].long}</Badge></div>
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" icon={<RefreshCw className={cn('size-3.5', regen.busy && 'animate-spin')} />} onClick={run} disabled={busy}>Regenerate</Button>
            <Button size="sm" variant="ghost" icon={<Presentation className="size-3.5" />} onClick={() => toast.success('Summary added to the Q2 board pack draft (section 1).')} disabled={busy}>Add to board pack</Button>
          </div>
        </div>
        {busy ? <div className="mt-4 space-y-2"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-4/5" /></div> : (
          <p className="mt-3 font-display text-[19px] sm:text-[21px] leading-snug text-ink">{data.headline}</p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-muted">
          <span className="flex items-center gap-1.5"><FileStack className="size-3.5" />Generated from 14 reports · {regen.at ?? data?.generatedAt ?? '—'}</span>
          {regen.at ? <span className="flex items-center gap-1.5 text-amber-700"><Loader2 className="size-3.5" />Awaiting review · Anil Basnet</span>
            : <span className="flex items-center gap-1.5 text-emerald-700"><BadgeCheck className="size-3.5" />Reviewed by {data?.reviewedBy ?? '—'} · {data?.reviewedAt.split(', ')[1] ?? ''}</span>}
          {data && <Confidence value={data.confidence} />}
        </div>
      </div>
      <div className="grid md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-line">
        {([
          ['Wins', 'wins', <Trophy className="size-4" />, 'text-emerald-600 bg-emerald-50'],
          ['Risks', 'risks', <AlertTriangle className="size-4" />, 'text-rose-600 bg-rose-50'],
          ['Decisions needed', 'decisions', <Gavel className="size-4" />, 'text-ai bg-ai-50'],
        ] as const).map(([label, key, icon, tone]) => (
          <div key={key} className="p-5 min-w-0">
            <div className="flex items-center gap-2 text-[13px] font-semibold"><span className={cn('size-7 rounded-lg grid place-items-center', tone)}>{icon}</span>{label}</div>
            <ol className="mt-3 space-y-3.5">
              {busy ? Array.from({ length: 3 }).map((_, i) => <li key={i} className="space-y-1.5"><Skeleton className="h-3.5 w-3/4" /><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-5/6" /></li>)
                : data[key].map((x, i) => (
                  <li key={i} className="text-[13px] leading-relaxed">
                    <div className="font-semibold text-ink">{x.title}</div>
                    <div className="text-muted mt-0.5">{x.body}</div>
                    {'action' in x && x.action && <button type="button" onClick={() => document.getElementById(`appr-${x.action}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })} className="mt-1 text-[12.5px] font-medium text-brand inline-flex items-center gap-0.5 cursor-pointer hover:underline">Review approval <ChevronRight className="size-3.5" /></button>}
                    {'action' in x && !x.action && <button type="button" onClick={() => nav('/app/insights?tab=finance')} className="mt-1 text-[12.5px] font-medium text-brand inline-flex items-center gap-0.5 cursor-pointer hover:underline">See AR analysis <ChevronRight className="size-3.5" /></button>}
                  </li>
                ))}
            </ol>
          </div>
        ))}
      </div>
      <div className="px-5 sm:px-6 py-3.5 border-t border-line bg-stone-50/60 rounded-b-2xl">
        <button type="button" onClick={() => setShowSources((v) => !v)} className="text-[12.5px] font-medium text-ink/80 inline-flex items-center gap-1.5 cursor-pointer hover:text-ink"><Database className="size-3.5" />{showSources ? 'Hide' : 'Show'} the 14 source reports<ChevronRight className={cn('size-3.5 transition', showSources && 'rotate-90')} /></button>
        {showSources && data && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {data.sources.map((s) => <button key={s} type="button" onClick={() => nav('/app/report-library')} className="h-7 px-2.5 rounded-lg bg-surface border border-line text-[12px] text-ink/80 hover:border-brand-200 hover:text-brand cursor-pointer">{s}</button>)}
          </div>
        )}
        <p className="mt-2 text-[11.5px] text-muted">AI-drafted from aggregate reports only (no patient-identifiable data). Figures are recalculated from source, not generated; narrative is reviewed by a named person before distribution.</p>
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------------------
const kindIcon = { 'Discount policy': <Percent className="size-4" />, 'Service pricing': <Tag className="size-4" />, 'Data export': <ShieldAlert className="size-4" /> }
function Approvals() {
  const a = useAsync(() => getApprovals(), [])
  const toast = useToast()
  const [open, setOpen] = useState<Approval | null>(null)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState<'approved' | 'rejected' | null>(null)
  const pending = a.data?.filter((x) => x.status === 'pending').length ?? 0
  const decide = async (d: 'approved' | 'rejected') => {
    if (!open) return
    if (d === 'rejected' && !comment.trim()) { toast.error('Add a short reason so the requester knows what to change.'); return }
    setBusy(d)
    const r = await decideApproval(open.id, d)
    a.setData((xs) => xs?.map((x) => (x.id === r.id ? r : x)))
    setBusy(null); setOpen(null); setComment('')
    toast.success(d === 'approved' ? `Approved: ${r.title.split(' (')[0]}. ${r.requestedBy} has been notified and the change is logged in the audit trail.` : `Returned to ${r.requestedBy} with your comments.`)
  }
  return (
    <Card className="animate-fade-up">
      <CardHeader title="Approvals waiting for you" subtitle={a.loading ? 'Loading…' : pending ? `${pending} pending · policy requires CEO sign-off` : 'All caught up'} icon={<Gavel />} action={pending > 0 ? <Badge tone="warning">{pending}</Badge> : <Badge tone="success">Done</Badge>} />
      <div className="px-3 pb-3">
        {a.loading || !a.data ? <div className="p-2 space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div> : a.data.map((x) => (
          <button id={`appr-${x.id}`} key={x.id} type="button" onClick={() => setOpen(x)} className="w-full text-left flex items-start gap-3 p-3 rounded-xl hover:bg-stone-50 transition cursor-pointer">
            <span className={cn('mt-0.5 size-8 rounded-lg grid place-items-center shrink-0', x.risk === 'high' ? 'bg-rose-50 text-rose-600' : x.risk === 'moderate' ? 'bg-amber-50 text-amber-600' : 'bg-brand-50 text-brand')}>{kindIcon[x.kind]}</span>
            <span className="flex-1 min-w-0">
              <span className="block text-[13.5px] font-medium leading-snug">{x.title}</span>
              <span className="block text-[12px] text-muted mt-0.5">{x.kind} · {x.requestedBy} · {x.submitted}</span>
              <span className="block text-[12px] text-ink/70 mt-0.5 tabular-nums">{x.impact}</span>
            </span>
            {x.status === 'pending' ? <ChevronRight className="size-4 text-stone-400 mt-1" /> : <Badge tone={x.status === 'approved' ? 'success' : 'danger'} dot>{x.status === 'approved' ? 'Approved' : 'Returned'}</Badge>}
          </button>
        ))}
      </div>
      <Modal open={!!open} onClose={() => { setOpen(null); setComment('') }} title={open?.title ?? ''} subtitle={open ? `${open.kind} · requested by ${open.requestedBy}, ${open.role} · ${open.submitted}` : ''} size="lg"
        footer={open?.status === 'pending' ? <>
          <Button variant="secondary" onClick={() => decide('rejected')} loading={busy === 'rejected'} disabled={!!busy}>Return with comments</Button>
          <Button onClick={() => decide('approved')} loading={busy === 'approved'} disabled={!!busy} icon={<CheckCircle2 className="size-4" />}>Approve</Button>
        </> : <Button variant="secondary" onClick={() => setOpen(null)}>Close</Button>}>
        {open && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2"><Badge tone={open.risk === 'high' ? 'danger' : open.risk === 'moderate' ? 'warning' : 'success'} dot>{open.risk === 'high' ? 'High' : open.risk === 'moderate' ? 'Moderate' : 'Low'} risk</Badge><Badge tone="neutral">{open.impact}</Badge>{open.status !== 'pending' && <Badge tone={open.status === 'approved' ? 'success' : 'danger'}>{open.status === 'approved' ? 'Approved' : 'Returned'}</Badge>}</div>
            <dl className="rounded-2xl border border-line divide-y divide-line">
              {open.detail.map((d) => <div key={d.label} className="grid sm:grid-cols-[180px_1fr] gap-1 sm:gap-4 px-4 py-3 text-[13.5px]"><dt className="text-muted">{d.label}</dt><dd className="font-medium">{d.value}</dd></div>)}
            </dl>
            {open.kind === 'Data export' && <p className="text-[12.5px] rounded-xl bg-amber-50 border border-amber-100 p-3 text-amber-900 flex gap-2"><ShieldAlert className="size-4 shrink-0 mt-0.5" />Exports above 10,000 records require CEO approval under the data-governance policy. The export runs once, is watermarked, and every file access is written to the audit trail.</p>}
            {open.status === 'pending' && <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">Comment to requester {open && <span className="text-muted font-normal">(required to return)</span>}</span><Textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="e.g. Approve for 6 months, then review repeat-visit uplift." /></label>}
          </div>
        )}
      </Modal>
    </Card>
  )
}

// ---------------------------------------------------------------------------
function BoardMeeting({ name }: { name: string }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [sel, setSel] = useState<string[]>(BOARD_MEETING.packSections)
  const [narr, setNarr] = useState(true)
  const [stage, setStage] = useState<'pick' | 'building' | 'done'>('pick')
  const [step, setStep] = useState(0)
  const [res, setRes] = useState<{ slides: number; file: string } | null>(null)
  const steps = ['Pulling figures from 14 reports', 'Building charts for each section', narr ? 'Drafting narrative (AI) for review' : 'Formatting tables', 'Applying hospital template & watermark']
  const build = async () => {
    setStage('building'); setStep(0)
    const t = setInterval(() => setStep((s) => Math.min(s + 1, steps.length - 1)), 650)
    const r = await buildBoardPack(sel)
    clearInterval(t)
    setRes(r); setStage('done')
  }
  const close = () => { setOpen(false); setTimeout(() => { setStage('pick'); setRes(null) }, 200) }
  return (
    <Card className="animate-fade-up overflow-hidden">
      <div className="relative bg-panel text-white p-5 grain">
        <div className="relative">
          <div className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-brand-200">Next board meeting · in 14 days</div>
          <div className="mt-1.5 text-lg font-semibold">{BOARD_MEETING.title}</div>
          <div className="mt-1 text-[13px] text-white/70">{BOARD_MEETING.date} · {BOARD_MEETING.time}</div>
          <div className="text-[12.5px] text-white/50">{BOARD_MEETING.bs} · {BOARD_MEETING.attendees} directors</div>
          <div className="mt-1 text-[12.5px] text-white/60 flex items-center gap-1.5"><MapPin className="size-3.5" />{BOARD_MEETING.place}</div>
        </div>
      </div>
      <div className="p-5">
        <div className="text-[12px] font-semibold uppercase tracking-wide text-muted">Agenda</div>
        <ol className="mt-2 space-y-1.5 text-[13px]">{BOARD_MEETING.agenda.map((a, i) => <li key={a} className="flex gap-2"><span className="text-muted tabular-nums w-4">{i + 1}.</span>{a}</li>)}</ol>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button icon={<Presentation className="size-4" />} onClick={() => setOpen(true)}>Prepare board pack</Button>
          <Button variant="secondary" icon={<Users className="size-4" />} onClick={() => toast.success('Agenda sent to the board secretary (Ramesh Shrestha) for circulation.')}>Send agenda</Button>
        </div>
      </div>
      <Modal open={open} onClose={close} title="Prepare board pack" subtitle={`${BOARD_MEETING.title} · ${BOARD_MEETING.date}`} size="md"
        footer={stage === 'pick' ? <><Button variant="secondary" onClick={close}>Cancel</Button><Button onClick={build} disabled={!sel.length} icon={<Sparkles className="size-4" />}>Build pack ({sel.length} sections)</Button></>
          : stage === 'done' ? <><Button variant="secondary" icon={<Share2 className="size-4" />} onClick={() => { toast.success('Secure link shared with the board secretary — expires 12 Dec 2026, view-only, watermarked.'); close() }}>Share securely</Button><Button icon={<Download className="size-4" />} onClick={() => toast.success(`Downloading ${res?.file} (${res?.slides} slides, 7.4 MB)`)}>Download PPTX</Button></> : undefined}>
        {stage === 'pick' && (
          <div>
            <div className="text-[13px] text-muted mb-3">Choose sections. Figures are pulled live from the report library as of {AS_OF}.</div>
            <div className="grid sm:grid-cols-2 gap-2.5">{BOARD_MEETING.packSections.map((s) => <Checkbox key={s} checked={sel.includes(s)} onChange={(v) => setSel((x) => (v ? [...x, s] : x.filter((y) => y !== s)))} label={s} />)}</div>
            <div className="mt-5 rounded-2xl border border-line p-4"><Toggle checked={narr} onChange={setNarr} label="Include AI-drafted commentary" description="Each section gets a draft narrative marked 'AI draft — reviewed by' for you to edit before circulation." /></div>
          </div>
        )}
        {stage === 'building' && (
          <div className="py-2 space-y-3">
            {steps.map((s, i) => (
              <div key={s} className={cn('flex items-center gap-3 text-sm', i > step && 'text-muted')}>
                {i < step ? <CheckCircle2 className="size-4 text-emerald-600" /> : i === step ? <Loader2 className="size-4 animate-spin text-brand" /> : <span className="size-4 rounded-full border border-line" />}{s}
              </div>
            ))}
          </div>
        )}
        {stage === 'done' && res && (
          <div className="text-center py-4">
            <div className="mx-auto size-12 rounded-2xl bg-emerald-50 text-emerald-600 grid place-items-center"><CheckCircle2 className="size-6" /></div>
            <div className="mt-3 font-semibold">Board pack ready</div>
            <div className="text-sm text-muted mt-1">{res.file} · {res.slides} slides · prepared for {name}</div>
            {narr && <div className="mt-3 inline-flex"><AIBadge>Narrative is an AI draft — review before sharing</AIBadge></div>}
          </div>
        )}
      </Modal>
    </Card>
  )
}

// ---------------------------------------------------------------------------
type LeagueData = Awaited<ReturnType<typeof getBriefing>>['league']
function League({ period, data, loading }: { period: Period; data?: LeagueData; loading: boolean }) {
  const nav = useNavigate()
  const [by, setBy] = useState<'location' | 'department'>('location')
  const rows = data?.[by] ?? []
  return (
    <Card className="mt-6 animate-fade-up">
      <CardHeader title="League table" subtitle={`Net digital revenue vs pro-rated budget · ${PERIODS[period].range}`} icon={<Trophy />}
        action={<Segmented value={by} onChange={setBy} options={[{ id: 'location', label: 'Locations' }, { id: 'department', label: 'Departments' }]} />} />
      {loading ? <div className="p-5 space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div> : (
        <Table head={['#', by === 'location' ? 'Location' : 'Department', 'Net revenue', 'vs budget', 'Consults', 'Utilisation', 'NPS', 'Avg wait', 'AR days', 'AI Scribe use']}>
          {rows.map((r, i) => {
            const v = ((r.revenue - r.target) / r.target) * 100
            return (
              <tr key={r.id} onClick={() => nav(`/app/insights?tab=operations&${by === 'location' ? `loc=${r.id}` : `dept=${encodeURIComponent(r.id)}`}&period=${period}`)} className="hover:bg-stone-50/70 cursor-pointer">
                <Td className="text-muted tabular-nums w-10">{i + 1}</Td>
                <Td><div className="font-medium whitespace-nowrap">{r.name}</div><div className="text-[12px] text-muted">{r.sub}</div></Td>
                <Td className="tabular-nums font-medium whitespace-nowrap">{crore(r.revenue)}</Td>
                <Td><span className={cn('text-[12.5px] font-semibold tabular-nums', v >= 0 ? 'text-emerald-600' : 'text-rose-600')}>{v >= 0 ? '+' : '−'}{Math.abs(v).toFixed(1)}%</span></Td>
                <Td className="tabular-nums">{num(r.consults)}</Td>
                <Td><div className="flex items-center gap-2 w-28"><div className="flex-1 h-1.5 rounded-full bg-stone-100 overflow-hidden"><div className={cn('h-full rounded-full', r.util >= 85 ? 'bg-brand' : r.util >= 75 ? 'bg-amber-400' : 'bg-rose-400')} style={{ width: `${r.util}%` }} /></div><span className="text-[12px] tabular-nums text-muted">{r.util}%</span></div></Td>
                <Td><Badge tone={r.nps >= 75 ? 'success' : r.nps >= 70 ? 'brand' : 'warning'}>{r.nps}</Badge></Td>
                <Td className={cn('tabular-nums whitespace-nowrap', r.wait > 7 ? 'text-rose-600 font-medium' : 'text-muted')}>{r.wait} min</Td>
                <Td className={cn('tabular-nums', r.arDays > 35 ? 'text-rose-600 font-medium' : 'text-muted')}>{r.arDays}</Td>
                <Td className="tabular-nums text-muted">{r.ai}%</Td>
              </tr>
            )
          })}
        </Table>
      )}
      <div className="px-5 py-3 border-t border-line text-[12px] text-muted flex flex-wrap gap-x-4 gap-y-1 justify-between">
        <span>Ranked by attainment vs budget{by === 'department' ? ' (sorted by revenue)' : ''}. Click a row for operational detail.</span>
        <button type="button" onClick={() => nav('/app/insights?tab=finance')} className="text-brand font-medium inline-flex items-center gap-1 cursor-pointer hover:underline">Finance dashboard <ArrowRight className="size-3.5" /></button>
      </div>
    </Card>
  )
}
