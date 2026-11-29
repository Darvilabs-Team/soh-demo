import { useMemo, useState } from 'react'
import { AlertCircle, CalendarClock, CheckCircle2, Download, FileBarChart2, Lock, Pause, Pencil, Play, Plus, Search, Star, Trash2, Wand2 } from '../../../components/icons'
import { Badge, Button, Card, EmptyState, IconButton, Input, Modal, PageHeader, PhaseBadge, Skeleton, StatusBadge, Table, Tabs, Td } from '../../../components/ui'
import { ROLE_USER, useAsync, useBrand, useSession, useToast } from '../../../lib/hooks'
import { cn } from '../../../lib/utils'
import { HISTORY_ERRORS, REPORTS, REPORT_CATS, deleteSchedule, getHistory, getSchedules, setScheduleStatus, type ReportDef, type Schedule } from '../../../lib/mock/insights'
import { RunModal, ScheduleModal, type ScheduleDraft } from './ReportDialogs'
import { ReportBuilder } from './ReportBuilder'
import { Mounted } from '../../../components/motion'

type Tab = 'catalogue' | 'schedules' | 'history' | 'builder'
const STAR_KEY = 'soh.reportStars'
const loadStars = (): string[] => { try { return JSON.parse(localStorage.getItem(STAR_KEY) || 'null') ?? ['fin-01', 'rc-01', 'rpm-01', 'rg-01'] } catch { return ['fin-01', 'rc-01', 'rpm-01', 'rg-01'] } }

export default function ReportLibrary() {
  const { role } = useSession()
  const { brand } = useBrand()
  const toast = useToast()
  const user = ROLE_USER[role ?? 'management']
  const aggregate = role !== 'admin'
  const [tab, setTab] = useState<Tab>('catalogue')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<string>('all')
  const [stars, setStars] = useState<string[]>(loadStars)
  const [onlyStars, setOnlyStars] = useState(false)
  const [running, setRunning] = useState<ReportDef | null>(null)
  const [schedDraft, setSchedDraft] = useState<ScheduleDraft | null>(null)
  const [version, setVersion] = useState(0)
  const sched = useAsync(() => getSchedules(), [])
  const hist = useAsync(() => getHistory(), [tab])

  const toggleStar = (id: string) => setStars((s) => {
    const n = s.includes(id) ? s.filter((x) => x !== id) : [...s, id]
    try { localStorage.setItem(STAR_KEY, JSON.stringify(n)) } catch { /* ignore */ }
    return n
  })
  const cats = useMemo(() => ['My reports', ...REPORT_CATS].filter((c) => REPORTS.some((r) => r.cat === c)), [version]) // eslint-disable-line react-hooks/exhaustive-deps
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    return REPORTS.filter((r) => (cat === 'all' || r.cat === cat) && (!onlyStars || stars.includes(r.id)) && (!s || `${r.name} ${r.desc} ${r.owner} ${r.cat} ${r.statutory ?? ''}`.toLowerCase().includes(s)))
  }, [q, cat, onlyStars, stars, version]) // eslint-disable-line react-hooks/exhaustive-deps
  const grouped = cats.map((c) => ({ c, items: filtered.filter((r) => r.cat === c) })).filter((g) => g.items.length)
  const openSchedule = (r: ReportDef) => { setRunning(null); setSchedDraft({ reportId: r.id, name: r.name, freq: 'Weekly', day: 'Sunday', time: '07:00', recipients: [user.email || 'ceo@meridian.health'], format: r.formats.includes('PDF') ? 'PDF' : r.formats[0], delivery: 'Email', password: !!r.phi }) }

  return (
    <div>
      <PageHeader eyebrow="Intelligence" title="Report library"
        subtitle={`${REPORTS.length} standard and statutory reports for ${brand.name} — run, export, schedule, or build your own.`}
        actions={<>
          <Button variant="secondary" icon={<Wand2 className="size-4" />} onClick={() => setTab('builder')}>Custom report</Button>
          <Button icon={<CalendarClock className="size-4" />} onClick={() => setTab('schedules')}>My schedules</Button>
        </>} />

      <Card className="mb-5 animate-fade-up">
        <Tabs className="px-3 border-b-0" value={tab} onChange={setTab} tabs={[
          { id: 'catalogue', label: 'Catalogue', count: REPORTS.length }, { id: 'schedules', label: 'My schedules', count: sched.data?.length },
          { id: 'history', label: 'Run history' }, { id: 'builder', label: 'Custom report builder' },
        ]} />
      </Card>

      {tab === 'catalogue' && (
        <>
          <div className="flex flex-col lg:flex-row gap-3 mb-4 animate-fade-up">
            <Input icon={<Search />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search reports, owners, HMIS, IRD, HIB…" className="lg:w-96" aria-label="Search reports" />
            <div className="flex gap-1.5 overflow-x-auto scroll-thin pb-1 -mb-1">
              <Chip on={cat === 'all' && !onlyStars} onClick={() => { setCat('all'); setOnlyStars(false) }}>All</Chip>
              <Chip on={onlyStars} onClick={() => setOnlyStars((v) => !v)}><Star className={cn('size-3.5', onlyStars && 'fill-current')} />Starred {stars.length}</Chip>
              {cats.map((c) => <Chip key={c} on={cat === c} onClick={() => setCat(cat === c ? 'all' : c)}>{c}</Chip>)}
            </div>
          </div>
          {aggregate && <p className="text-[12.5px] text-muted mb-4 flex items-center gap-1.5"><Lock className="size-3.5" />Reports marked “Contains PHI” run as aggregate versions for your role.</p>}
          {grouped.length === 0 ? <Card><EmptyState icon={<Search />} title="No reports match" body="Try another keyword, or clear the starred / category filters." action={<Button variant="secondary" onClick={() => { setQ(''); setCat('all'); setOnlyStars(false) }}>Clear filters</Button>} /></Card> : (
            <div className="space-y-6">
              {grouped.map((g) => (
                <section key={g.c} className="animate-fade-up">
                  <h2 className="text-[13px] font-semibold uppercase tracking-wide text-muted mb-2 flex items-center gap-2">{g.c}<span className="text-stone-400 normal-case tracking-normal font-normal">{g.items.length}</span>{g.c === 'Pharmacy & lab' && <PhaseBadge />}</h2>
                  <div className="grid md:grid-cols-2 2xl:grid-cols-3 gap-3">
                    {g.items.map((r) => (
                      <Card key={r.id} className="p-4 flex flex-col min-w-0">
                        <div className="flex items-start gap-3">
                          <div className="size-9 rounded-lg bg-brand-50 text-brand grid place-items-center shrink-0"><FileBarChart2 className="size-4" /></div>
                          <div className="flex-1 min-w-0">
                            <button type="button" onClick={() => setRunning(r)} className="text-left text-[14px] font-semibold leading-snug hover:text-brand cursor-pointer">{r.name}</button>
                            <p className="text-[12.5px] text-muted mt-0.5 line-clamp-2">{r.desc}</p>
                          </div>
                          <IconButton label={stars.includes(r.id) ? 'Unstar report' : 'Star report'} onClick={() => toggleStar(r.id)} className={cn('-mr-1 -mt-1 size-8', stars.includes(r.id) && 'text-amber-500 hover:text-amber-600')}><Star className={cn('size-4', stars.includes(r.id) && 'fill-current')} /></IconButton>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {r.phi && <Badge tone="danger"><Lock className="size-3" />Contains PHI · restricted</Badge>}
                          {r.statutory && <Badge tone="info">{r.statutory}</Badge>}
                          {r.phase2 && <PhaseBadge />}
                          {r.custom && <Badge tone="ai">Shared: {r.sharedWith?.join(', ')}</Badge>}
                          {r.formats.map((f) => <Badge key={f} tone="neutral">{f}</Badge>)}
                        </div>
                        <div className="mt-auto pt-3 flex items-center justify-between gap-2 text-[12px] text-muted">
                          <span className="truncate">{r.owner} · last run {r.lastRun}</span>
                          <span className="flex gap-1 shrink-0">
                            <Button size="sm" variant="ghost" onClick={() => openSchedule(r)} aria-label={`Schedule ${r.name}`}><CalendarClock className="size-3.5" /></Button>
                            <Button size="sm" variant="secondary" icon={<Play className="size-3.5" />} onClick={() => setRunning(r)}>Run</Button>
                          </span>
                        </div>
                      </Card>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'schedules' && <Schedules data={sched.data} loading={sched.loading} setData={sched.setData} onEdit={(s) => setSchedDraft({ id: s.id, reportId: s.reportId, name: s.name, freq: s.freq, day: s.day, time: s.time, recipients: s.recipients, format: s.format, delivery: s.delivery, password: s.password })} onNew={() => setTab('catalogue')} />}

      {tab === 'history' && (
        <Card className="animate-fade-up">
          {hist.loading || !hist.data ? <div className="p-5 space-y-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div> : (
            <Table head={['Report', 'Run by', 'When', 'Parameters', 'Rows', 'Duration', 'Status', '']}>
              {hist.data.map((h) => (
                <tr key={h.id} className="hover:bg-stone-50/60">
                  <Td><div className="font-medium whitespace-nowrap">{h.name}</div></Td>
                  <Td><div className="whitespace-nowrap">{h.by}</div><div className="text-[12px] text-muted">{h.role}</div></Td>
                  <Td className="text-muted whitespace-nowrap">{h.at}</Td>
                  <Td className="text-muted text-[12.5px] whitespace-nowrap">{h.params}</Td>
                  <Td className="tabular-nums">{h.status === 'failed' ? '—' : h.rows}</Td>
                  <Td className="tabular-nums text-muted">{h.status === 'failed' ? '—' : `${(h.ms / 1000).toFixed(1)} s`}</Td>
                  <Td>{h.status === 'failed' ? <span title={HISTORY_ERRORS[h.id]}><Badge tone="danger" dot>Failed</Badge></span> : <StatusBadge status={h.status} />}</Td>
                  <Td>{h.status === 'failed'
                    ? <Button size="sm" variant="ghost" icon={<AlertCircle className="size-3.5" />} onClick={() => toast.info(HISTORY_ERRORS[h.id] ?? 'Run failed.')}>Details</Button>
                    : <Button size="sm" variant="ghost" icon={<Download className="size-3.5" />} onClick={() => { const r = REPORTS.find((x) => x.id === h.reportId); if (r) setRunning(r); else toast.info('Report no longer available.') }}>{h.format === '—' ? 'Re-run' : h.format}</Button>}</Td>
                </tr>
              ))}
            </Table>
          )}
          <div className="px-5 py-3 border-t border-line text-[12px] text-muted">Output files are retained for 90 days. Every run and download is written to the audit trail.</div>
        </Card>
      )}

      {tab === 'builder' && <ReportBuilder onSaved={() => { setVersion((v) => v + 1); setCat('My reports'); setTab('catalogue') }} />}

      <RunModal def={running} onClose={() => setRunning(null)} aggregate={aggregate} user={user.name} roleLabel={role === 'admin' ? 'Practice admin' : 'CEO'} onSchedule={openSchedule} />
      <Mounted value={schedDraft}>{(schedDraft, isOpen) => <ScheduleModal open={isOpen} draft={schedDraft} owner={user.name} onClose={() => setSchedDraft(null)} onSaved={(s) => { sched.setData((xs) => (xs?.some((x) => x.id === s.id) ? xs.map((x) => (x.id === s.id ? s : x)) : [s, ...(xs ?? [])])); setSchedDraft(null) }} />}</Mounted>
    </div>
  )
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} className={cn('h-9 px-3 rounded-xl text-[13px] font-medium border whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer transition', on ? 'bg-panel text-white border-panel' : 'bg-surface border-line text-ink/80 hover:border-stone-300')}>{children}</button>
}

function Schedules({ data, loading, setData, onEdit, onNew }: { data?: Schedule[]; loading: boolean; setData: (f: (x: Schedule[] | undefined) => Schedule[] | undefined) => void; onEdit: (s: Schedule) => void; onNew: () => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const [del, setDel] = useState<Schedule | null>(null)
  const toggle = async (s: Schedule) => {
    setBusy(s.id)
    const next = await setScheduleStatus(s.id, s.status === 'active' ? 'paused' : 'active')
    setData(() => next); setBusy(null)
    toast.success(s.status === 'active' ? `Paused “${s.name}”.` : `Resumed “${s.name}” — next run tomorrow, ${s.time}.`)
  }
  const remove = async () => {
    if (!del) return
    setBusy(del.id)
    const next = await deleteSchedule(del.id)
    setData(() => next); setBusy(null)
    toast.success(`Deleted schedule “${del.name}”. Past outputs stay in Run history.`)
    setDel(null)
  }
  return (
    <Card className="animate-fade-up">
      {loading || !data ? <div className="p-5 space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div> : data.length === 0 ? (
        <EmptyState icon={<CalendarClock />} title="No schedules yet" body="Schedule any report from the catalogue to receive it by email or SFTP." action={<Button icon={<Plus className="size-4" />} onClick={onNew}>Browse reports</Button>} />
      ) : (
        <Table head={['Report', 'Frequency', 'Next run', 'Delivery', 'Format', 'Owner', 'Status', '']}>
          {data.map((s) => (
            <tr key={s.id} className={cn('hover:bg-stone-50/60', s.status === 'paused' && 'opacity-70')}>
              <Td><div className="font-medium whitespace-nowrap">{s.name}</div><div className="text-[12px] text-muted truncate max-w-[260px]">{s.recipients.join(', ')}</div></Td>
              <Td className="whitespace-nowrap">{s.freq}<div className="text-[12px] text-muted">{s.day !== '—' ? `${s.day} · ` : ''}{s.time} NPT</div></Td>
              <Td className="whitespace-nowrap text-muted">{s.nextRun}</Td>
              <Td className="whitespace-nowrap">{s.delivery}{s.password && <Lock className="inline size-3.5 ml-1 text-muted" aria-label="Password-protected" />}</Td>
              <Td><Badge tone="neutral">{s.format}</Badge></Td>
              <Td className="text-muted whitespace-nowrap">{s.owner}</Td>
              <Td>{s.status === 'active' ? <Badge tone="success" dot>Active</Badge> : <Badge tone="neutral" dot>Paused</Badge>}</Td>
              <Td>
                <div className="flex gap-0.5">
                  <IconButton label={s.status === 'active' ? 'Pause' : 'Resume'} onClick={() => toggle(s)} disabled={busy === s.id}>{s.status === 'active' ? <Pause className="size-4" /> : <Play className="size-4" />}</IconButton>
                  <IconButton label="Edit" onClick={() => onEdit(s)}><Pencil className="size-4" /></IconButton>
                  <IconButton label="Delete" onClick={() => setDel(s)} className="hover:text-rose-600"><Trash2 className="size-4" /></IconButton>
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      )}
      <Modal open={!!del} onClose={() => setDel(null)} title="Delete schedule?" subtitle={del?.name} size="sm"
        footer={<><Button variant="secondary" onClick={() => setDel(null)}>Cancel</Button><Button variant="danger" loading={busy === del?.id} onClick={remove} icon={<Trash2 className="size-4" />}>Delete</Button></>}>
        <p className="text-sm text-muted">Recipients will stop receiving this report. You can pause instead to keep the settings. <CheckCircle2 className="inline size-3.5" /> Past outputs remain in Run history.</p>
      </Modal>
    </Card>
  )
}
