import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, CalendarClock, CheckCircle2, Columns3, List, Plus, Rocket, Timer, Trophy } from '../../../components/icons'
import { Badge, Button, Card, CardHeader, Field, Input, Modal, PageHeader, Progress, Segmented, Select, Skeleton, Stat, Table, Td } from '../../../components/ui'
import { useAsync, useToast } from '../../../lib/hooks'
import { cn } from '../../../lib/utils'
import { COMPLETED_PROJECTS, H, SOH_TEAM, STAGES, daysUntil, op, type PlanId, type Project } from '../../../lib/mock/operator'
import { HospitalCell, RagBadge, RagDot, fmtD, fmtDY } from './kit'
import OnbProject from './OnbProject'

const done = (p: Project) => p.tasks.filter((t) => t.status === 'done').length
const blocked = (p: Project) => p.tasks.filter((t) => t.status === 'blocked').length

export default function Onboarding() {
  const [sp, setSp] = useSearchParams()
  const projectId = sp.get('project')
  const { data, loading, setData, reload } = useAsync(() => op.projects(), [projectId])
  const [view, setView] = useState<'board' | 'list'>('board')
  const [newOpen, setNewOpen] = useState(false)

  if (projectId) {
    const p = data?.find((x) => x.hospitalId === projectId)
    if (loading && !p) return <div className="space-y-4"><Skeleton className="h-24 rounded-2xl" /><Skeleton className="h-40 rounded-2xl" /><Skeleton className="h-96 rounded-2xl" /></div>
    if (p) return <OnbProject project={p} onBack={() => setSp({})} onChange={(np) => setData((d) => d?.map((x) => (x.hospitalId === np.hospitalId ? np : x)))} />
  }

  const projects = data ?? []
  const active = projects.filter((p) => p.stage < 8)
  const next30 = active.filter((p) => daysUntil(p.targetGoLive) <= 30).length
  const totalBlocked = projects.reduce((a, p) => a + blocked(p), 0)
  const open = (id: string) => setSp({ project: id })

  return (
    <>
      <PageHeader eyebrow="Hospital onboarding" title="Onboarding pipeline"
        subtitle="Every hospital from contract signature to the end of 30-day hypercare: checklists, integrations, migration, training, UAT and go-live readiness."
        actions={<>
          <Segmented value={view} onChange={setView} options={[{ id: 'board', label: <><Columns3 className="size-3.5" />Board</> }, { id: 'list', label: <><List className="size-3.5" />List</> }]} />
          <Button icon={<Plus className="size-4" />} onClick={() => setNewOpen(true)}>New project</Button>
        </>} />

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {loading ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[124px] rounded-2xl" />) : <>
          <Stat label="Active projects" value={active.length} icon={<Rocket />} hint={`${projects.filter((p) => p.stage === 8).length} in hypercare`} />
          <Stat label="Go-lives in next 30 days" value={next30} icon={<CalendarClock />} tone="warning" hint={active.filter((p) => daysUntil(p.targetGoLive) <= 30).map((p) => H(p.hospitalId).short).join(', ') || '—'} />
          <Stat label="Avg. contract → go-live" value="71 days" icon={<Timer />} tone="success" delta={{ value: '9 days faster', up: false, good: true }} hint="last 3 go-lives" />
          <Stat label="Blocked tasks" value={totalBlocked} icon={<AlertTriangle />} tone="danger" hint={`${projects.filter((p) => p.health === 'red').length} project off track`} />
        </>}
      </div>

      {loading ? <Skeleton className="h-[420px] rounded-2xl" /> : view === 'board' ? (
        <Card className="animate-fade-up overflow-hidden">
          <div className="overflow-x-auto scroll-thin">
            <div className="flex gap-3 p-4 min-w-max">
              {STAGES.map((st, i) => {
                const items = projects.filter((p) => p.stage === i)
                return (
                  <div key={st} className="w-[236px] shrink-0 rounded-2xl bg-stone-50 border border-line p-2.5">
                    <div className="flex items-center justify-between px-1.5 pb-2.5 pt-1">
                      <div className="text-[12.5px] font-semibold text-ink/80"><span className="text-muted tabular-nums mr-1.5">{i + 1}</span>{st}{st === 'Hypercare' && <span className="text-muted font-normal"> · 30 days</span>}</div>
                      <span className="text-[11px] px-1.5 rounded-md bg-surface ring-1 ring-line tabular-nums">{items.length}</span>
                    </div>
                    <div className="space-y-2 min-h-[120px]">
                      {items.map((p) => <BoardCard key={p.hospitalId} p={p} onOpen={() => open(p.hospitalId)} />)}
                      {!items.length && <div className="h-[100px] rounded-xl border border-dashed border-stone-300 grid place-items-center text-[12px] text-stone-400">No hospitals</div>}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </Card>
      ) : (
        <Card className="animate-fade-up">
          <Table head={['Hospital', 'Stage', 'Tasks done', 'Blocked', 'Kick-off', 'Go-live target', 'PM', 'Health']}>
            {projects.map((p) => (
              <tr key={p.hospitalId} className="hover:bg-stone-50/70 cursor-pointer" onClick={() => open(p.hospitalId)}>
                <Td><HospitalCell id={p.hospitalId} sub={`${H(p.hospitalId).plan} · ${H(p.hospitalId).city}`} /></Td>
                <Td className="whitespace-nowrap"><div className="text-[13px] font-medium">{STAGES[p.stage]}</div><div className="text-[12px] text-muted">Stage {p.stage + 1} of 9</div></Td>
                <Td><div className="flex items-center gap-2 w-36"><Progress value={(done(p) / p.tasks.length) * 100} className="h-1.5 flex-1" /><span className="text-[12px] tabular-nums text-muted">{done(p)}/{p.tasks.length}</span></div></Td>
                <Td>{blocked(p) ? <Badge tone="danger">{blocked(p)}</Badge> : <span className="text-muted">—</span>}</Td>
                <Td className="whitespace-nowrap tabular-nums">{fmtD(p.kickoff)}</Td>
                <Td className="whitespace-nowrap tabular-nums">{fmtDY(p.targetGoLive)}{p.targetGoLive !== p.originalGoLive && <div className="text-[12px] text-amber-600">was {fmtD(p.originalGoLive)}</div>}</Td>
                <Td className="whitespace-nowrap">{p.pm}</Td>
                <Td><RagBadge rag={p.health} /></Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}

      <Card className="mt-6 animate-fade-up">
        <CardHeader title="Recently completed" subtitle="Handed over to Customer Success after hypercare" icon={<Trophy />} />
        <Table head={['Hospital', 'Went live', 'Contract → go-live', 'On time', 'Go-live CSAT']}>
          {COMPLETED_PROJECTS.map((c) => (
            <tr key={c.hospitalId}>
              <Td><HospitalCell id={c.hospitalId} link /></Td>
              <Td className="tabular-nums whitespace-nowrap">{fmtDY(c.goLive)}</Td>
              <Td className="tabular-nums">{c.daysToLive} days</Td>
              <Td>{c.onTime ? <Badge tone="success" dot>On time</Badge> : <Badge tone="warning" dot>+9 days</Badge>}</Td>
              <Td className="tabular-nums">{c.csat.toFixed(1)} / 5</Td>
            </tr>
          ))}
        </Table>
      </Card>

      <NewProject open={newOpen} onClose={() => setNewOpen(false)} onCreated={(p) => { reload(); setNewOpen(false); setSp({ project: p.hospitalId }) }} />
    </>
  )
}

function BoardCard({ p, onOpen }: { p: Project; onOpen: () => void }) {
  const d = done(p); const b = blocked(p); const gd = daysUntil(p.targetGoLive)
  return (
    <button onClick={onOpen} className="w-full text-left rounded-xl bg-surface border border-line shadow-xs p-3 hover:border-stone-300 hover:shadow-card transition cursor-pointer">
      <div className="flex items-start justify-between gap-2">
        <HospitalCell id={p.hospitalId} sub={`${H(p.hospitalId).plan} · ${H(p.hospitalId).country}`} size="sm" />
        <RagDot rag={p.health} className="mt-1" />
      </div>
      <div className="mt-3 flex items-center gap-2"><Progress value={(d / p.tasks.length) * 100} className="h-1.5 flex-1" /><span className="text-[11.5px] tabular-nums text-muted">{Math.round((d / p.tasks.length) * 100)}%</span></div>
      <div className="mt-2.5 flex items-center justify-between text-[12px]">
        <span className={cn('tabular-nums', p.stage >= 7 ? 'text-emerald-700' : gd < 21 ? 'text-amber-700' : 'text-muted')}>
          {p.stage >= 7 ? <span className="inline-flex items-center gap-1"><CheckCircle2 className="size-3.5" />Live {fmtD(p.liveAt ?? p.targetGoLive)}</span> : <>Go-live {fmtD(p.targetGoLive)}</>}
        </span>
        {b > 0 && <Badge tone="danger" className="h-5 text-[11px]">{b} blocked</Badge>}
      </div>
      <div className="mt-2 text-[11.5px] text-muted truncate">PM {p.pm}</div>
    </button>
  )
}

function NewProject({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (p: Project) => void }) {
  const toast = useToast()
  const [f, setF] = useState({ name: 'Bhaktapur Kidney & Transplant Centre', city: 'Bhaktapur', country: 'Nepal' as const as 'Nepal' | 'India' | 'Bangladesh' | 'UAE', plan: 'Professional' as PlanId, pm: 'Pooja Adhikari', sponsor: 'Dr. Rajendra Prajapati', kickoffDays: 10 })
  const [busy, setBusy] = useState(false)
  const pms = useMemo(() => SOH_TEAM.filter((p) => p.role.startsWith('Implementation') || p.role.startsWith('Head')), [])
  const submit = async () => {
    if (f.name.trim().length < 4 || f.city.trim().length < 2) { toast.error('Enter the hospital name and city'); return }
    setBusy(true)
    const p = await op.createProject(f)
    setBusy(false)
    toast.success(`Project created with ${p.tasks.length} checklist tasks — kick-off invite drafted for ${f.sponsor}`)
    onCreated(p)
  }
  return (
    <Modal open={open} onClose={onClose} title="New onboarding project" subtitle="Creates the go-live checklist from the standard SOH implementation template. The tenant is provisioned at kick-off."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={submit}>Create project</Button></>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Hospital legal name" className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="City"><Input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
        <Field label="Country" hint="Sets currency, tax and data region"><Select value={f.country} onChange={(e) => setF({ ...f, country: e.target.value as typeof f.country })}>{['Nepal', 'India', 'Bangladesh', 'UAE'].map((c) => <option key={c}>{c}</option>)}</Select></Field>
        <Field label="Plan signed"><Select value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value as PlanId })}>{['Starter', 'Professional', 'Enterprise'].map((c) => <option key={c}>{c}</option>)}</Select></Field>
        <Field label="Implementation manager"><Select value={f.pm} onChange={(e) => setF({ ...f, pm: e.target.value })}>{pms.map((p) => <option key={p.name}>{p.name}</option>)}</Select></Field>
        <Field label="Hospital executive sponsor"><Input value={f.sponsor} onChange={(e) => setF({ ...f, sponsor: e.target.value })} /></Field>
        <Field label="Kick-off in (days)" hint={`Target go-live ≈ ${fmtDY(new Date(Date.now() + (f.kickoffDays + 60) * 864e5).toISOString())}`}><Input type="number" min={0} max={60} value={f.kickoffDays} onChange={(e) => setF({ ...f, kickoffDays: Math.max(0, Math.min(60, Number(e.target.value) || 0)) })} /></Field>
      </div>
    </Modal>
  )
}
