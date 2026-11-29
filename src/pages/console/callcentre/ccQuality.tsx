import { useEffect, useMemo, useState } from 'react'
import { Ban, BarChart3, ClipboardCheck, Download, FileAudio, Megaphone, Pause, Play, Plus, Receipt, Rocket, Scale, ShieldCheck, SkipBack, SkipForward, Sparkles } from '../../../components/icons'
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AIBadge, Avatar, Badge, Button, Card, CardHeader, Confidence, Field, Input, Modal, Progress, Segmented, Select, Textarea } from '../../../components/ui'
import { useToast } from '../../../lib/hooks'
import { CAMPAIGNS, DNC, HEATMAP, LIVE, RECORDINGS, REPORT_HOSPITALS, ccApi, fee, maskPhone, scoreOf, type Campaign, type Recording, type ScoreItem } from '../../../lib/mock/callcentre'
import { hospitalById } from '../../../lib/mock/network'
import { ago, cn } from '../../../lib/utils'
import { HospitalTag, Waveform, mmss } from './shared'

const tip = { borderRadius: 12, border: '1px solid var(--color-line)', background: 'var(--color-surface)', color: 'var(--color-ink)', fontSize: 12, boxShadow: '0 8px 24px -8px rgb(0 0 0 / 0.3)' }

// ---------------------------------------------------------------- quality
export function QualityTab() {
  const toast = useToast()
  const [recs, setRecs] = useState<Recording[]>(RECORDINGS)
  const [sel, setSel] = useState(RECORDINGS[0].id)
  const [playing, setPlaying] = useState(false)
  const [pos, setPos] = useState(0)
  const [speed, setSpeed] = useState<'1' | '1.5' | '2'>('1')
  const [items, setItems] = useState<ScoreItem[]>(RECORDINGS[0].items)
  const [coaching, setCoaching] = useState('')
  const [saving, setSaving] = useState(false)
  const [calib, setCalib] = useState(false)
  const rec = recs.find((r) => r.id === sel)!
  useEffect(() => { setItems(rec.items.map((x) => ({ ...x }))); setCoaching(rec.coaching ?? ''); setPos(0); setPlaying(false) }, [sel]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!playing) return
    const t = setInterval(() => setPos((p) => { const n = p + Number(speed) / 4; if (n >= rec.durationSec) { setPlaying(false); return rec.durationSec } return n }), 250)
    return () => clearInterval(t)
  }, [playing, speed, rec.durationSec])
  const score = scoreOf(items)
  const save = async () => {
    setSaving(true)
    try {
      await ccApi.saveScore(rec.id, items, coaching)
      setRecs((r) => r.map((x) => (x.id === rec.id ? { ...x, items, coaching, reviewer: 'Rohan Shrestha', status: 'reviewed' } : x)))
      toast.success(`Review saved · ${rec.agent} scored ${score}% · coaching note shared`)
    } finally { setSaving(false) }
  }
  const avg = Math.round(recs.reduce((s, r) => s + scoreOf(r.items), 0) / recs.length)
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[['Calls auto-scored today', '1,284', 'AI scores 100% of calls'], ['Average QA score', `${avg}%`, 'Target 85%'], ['Human-reviewed', '6.2%', 'Target ≥ 5% sample'], ['AI vs reviewer agreement', '91%', 'Last calibration 3 days ago']].map(([l, v, h]) => (
          <Card key={l} className="p-4"><div className="text-[12.5px] text-muted">{l}</div><div className="font-display text-[26px] font-semibold tabular-nums mt-1">{v}</div><div className="text-[12px] text-muted">{h}</div></Card>
        ))}
      </div>
      <div className="grid xl:grid-cols-[360px_minmax(0,1fr)] gap-5 items-start">
        <Card className="animate-fade-up overflow-hidden">
          <CardHeader title="Recordings" subtitle="Last 4 hours · flagged first" icon={<FileAudio />} action={<Button size="sm" variant="secondary" icon={<Scale className="size-3.5" />} onClick={() => setCalib(true)}>Calibration</Button>} />
          <ul className="divide-y divide-line max-h-[640px] overflow-y-auto scroll-thin">
            {[...recs].sort((a, b) => b.flags.length - a.flags.length).map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => setSel(r.id)} className={cn('w-full text-left px-4 py-3 cursor-pointer', sel === r.id ? 'bg-brand-50/60' : 'hover:bg-stone-50')}>
                  <div className="flex items-center justify-between gap-2"><span className="font-medium text-[13.5px]">{r.agent}</span><span className={cn('text-[13px] font-semibold tabular-nums', scoreOf(r.items) < 75 ? 'text-rose-600' : scoreOf(r.items) < 85 ? 'text-amber-600' : 'text-emerald-600')}>{scoreOf(r.items)}%</span></div>
                  <div className="flex items-center gap-2 mt-0.5 text-[12px] text-muted"><HospitalTag id={r.hospitalId} /> · {mmss(r.durationSec)} · {ago(r.at)}</div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    <Badge tone={r.status === 'reviewed' ? 'success' : r.status === 'disputed' ? 'danger' : r.status === 'calibration' ? 'warning' : 'ai'}>{r.status === 'ai-scored' ? 'AI scored' : r.status}</Badge>
                    {r.flags.map((f) => <Badge key={f} tone={/wrong|negative|consent/i.test(f) ? 'danger' : 'neutral'}>{f}</Badge>)}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <div className="space-y-5 min-w-0">
          <Card className="animate-fade-up p-4 sm:p-5">
            <div className="flex flex-wrap items-start gap-3">
              <Avatar name={rec.agent} size={38} />
              <div className="min-w-0 mr-auto"><div className="font-semibold">{rec.agent} · {rec.disposition}</div><div className="text-[12.5px] text-muted flex flex-wrap items-center gap-1.5"><HospitalTag id={rec.hospitalId} /> · {rec.direction === 'in' ? 'Inbound' : 'Outbound'} · {rec.id} · {ago(rec.at)}</div></div>
              <Button size="sm" variant="ghost" icon={<Download className="size-3.5" />} onClick={() => toast.info(`Export of ${rec.id} requested · audit-logged, link valid 15 min`)}>Export</Button>
            </div>
            <div className="mt-4 rounded-2xl bg-stone-50 border border-line p-3 sm:p-4">
              <Waveform seed={rec.id} progress={pos / rec.durationSec} onSeek={(p) => setPos(p * rec.durationSec)} pciFrom={rec.disposition === 'Booked' ? 0.55 : undefined} />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" aria-label="Back 10 seconds" onClick={() => setPos((p) => Math.max(0, p - 10))} className="size-9 grid place-items-center rounded-lg hover:bg-surface cursor-pointer"><SkipBack className="size-4" /></button>
                <button type="button" aria-label={playing ? 'Pause' : 'Play'} onClick={() => { if (pos >= rec.durationSec) setPos(0); setPlaying((p) => !p) }} className="size-11 grid place-items-center rounded-full bg-brand text-white cursor-pointer shadow-sm">{playing ? <Pause className="size-5" /> : <Play className="size-5 ml-0.5" />}</button>
                <button type="button" aria-label="Forward 10 seconds" onClick={() => setPos((p) => Math.min(rec.durationSec, p + 10))} className="size-9 grid place-items-center rounded-lg hover:bg-surface cursor-pointer"><SkipForward className="size-4" /></button>
                <span className="text-[13px] tabular-nums">{mmss(pos)} / {mmss(rec.durationSec)}</span>
                <Segmented className="ml-auto" value={speed} onChange={setSpeed} options={[{ id: '1', label: '1×' }, { id: '1.5', label: '1.5×' }, { id: '2', label: '2×' }]} />
              </div>
              {rec.disposition === 'Booked' && <div className="mt-2 text-[11.5px] text-amber-700 flex items-center gap-1.5"><span className="size-2 rounded-sm bg-amber-300" /> PCI pause: card details were not recorded</div>}
            </div>
            <div className="mt-4 rounded-xl border border-ai-100 bg-ai-50/40 p-3 text-[13px]"><div className="flex items-center gap-2 mb-1"><AIBadge>Call summary</AIBadge></div>{rec.summary}</div>
          </Card>
          <Card className="animate-fade-up">
            <CardHeader title="QA scorecard" subtitle="AI scores every call; a reviewer confirms or overrides" icon={<ClipboardCheck />} action={<div className="text-right"><div className={cn('font-display text-[28px] leading-none font-semibold tabular-nums', score < 75 ? 'text-rose-600' : score < 85 ? 'text-amber-600' : 'text-emerald-600')}>{score}%</div><div className="text-[11.5px] text-muted">AI {rec.aiScore}%</div></div>} />
            <div className="px-5 pb-5 space-y-3">
              {items.map((it, i) => (
                <div key={it.key} className="rounded-xl border border-line p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[13.5px] mr-auto">{it.label} <span className="text-muted font-normal text-[12px]">· weight {it.weight}%</span></span>
                    <span className="inline-flex items-center gap-1.5 text-[12px]"><Sparkles className="size-3 text-ai" /> AI {it.ai}</span>
                    <Select aria-label={`Reviewer score for ${it.label}`} value={String(it.reviewer ?? '')} onChange={(e) => setItems((x) => x.map((y, k) => (k === i ? { ...y, reviewer: e.target.value === '' ? undefined : Number(e.target.value) } : y)))} className="!w-32 !h-8 !text-[12.5px]">
                      <option value="">Accept AI</option><option value="100">Met (100)</option><option value="50">Partly (50)</option><option value="0">Missed (0)</option>
                    </Select>
                  </div>
                  {it.note && <div className="text-[12px] text-muted mt-1">{it.note}</div>}
                  <Progress className="mt-2 h-1.5" value={it.reviewer ?? it.ai} tone={(it.reviewer ?? it.ai) < 60 ? 'danger' : (it.reviewer ?? it.ai) < 85 ? 'warning' : 'success'} />
                </div>
              ))}
              <Field label="Coaching note for the agent"><Textarea value={coaching} onChange={(e) => setCoaching(e.target.value)} placeholder="What went well, one thing to change on the next call" /></Field>
              <div className="flex flex-wrap items-center gap-2 justify-end">
                {rec.reviewer && <span className="text-[12px] text-muted mr-auto">Reviewed by {rec.reviewer}</span>}
                <Button variant="secondary" onClick={() => { setRecs((r) => r.map((x) => (x.id === rec.id ? { ...x, status: 'calibration' } : x))); toast.info('Added to Friday calibration session') }}>Send to calibration</Button>
                <Button loading={saving} onClick={save} icon={<ShieldCheck className="size-4" />}>Save review</Button>
              </div>
            </div>
          </Card>
        </div>
      </div>
      <Modal open={calib} onClose={() => setCalib(false)} size="lg" title="Calibration · rec-9799 (Ganga Heart)" subtitle="Three reviewers and the AI scored the same call independently"
        footer={<Button onClick={() => { setCalib(false); toast.success('Calibration closed · consensus 70% · greeting rule clarified in QA guide') }}>Close session with consensus</Button>}>
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full text-sm min-w-[520px]">
            <thead><tr className="text-left text-[12px] uppercase tracking-wide text-muted border-b border-line">{['Criterion', 'AI', 'Sabina Rai', 'Rohan Shrestha', 'Hospital QA (Ganga)', 'Spread'].map((h) => <th key={h} className="font-medium py-2 pr-3">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {[['Greeting correct hospital', 0, 0, 50, 0], ['2 identifiers', 100, 100, 100, 100], ['Empathy', 80, 70, 85, 75], ['Accurate info', 90, 100, 90, 90], ['Disposition', 100, 100, 100, 100]].map(([c, ...v]) => {
                const nums = v as number[]
                const spread = Math.max(...nums) - Math.min(...nums)
                return <tr key={c as string}><td className="py-2 pr-3">{c}</td>{nums.map((n, i) => <td key={i} className="py-2 pr-3 tabular-nums">{n}</td>)}<td className={cn('py-2 pr-3 tabular-nums font-semibold', spread > 20 ? 'text-rose-600' : 'text-emerald-600')}>{spread}</td></tr>
              })}
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  )
}

// ---------------------------------------------------------------- campaigns
const TYPES: Campaign['type'][] = ['Appointment reminders', 'Missed-appointment recovery', 'RPM non-adherence', 'Vaccination drive']
export function CampaignsTab() {
  const toast = useToast()
  const [list, setList] = useState<Campaign[]>(CAMPAIGNS)
  const [dnc, setDnc] = useState(DNC)
  const [open, setOpen] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [form, setForm] = useState({ name: '', type: TYPES[0], hospitalId: 'h-meridian', mode: 'progressive' as Campaign['mode'], size: '250' })
  const [dncNum, setDncNum] = useState('')
  const act = async (c: Campaign, action: 'pause' | 'resume' | 'start') => {
    setBusyId(c.id)
    try {
      await ccApi.campaignAction(c.id, action)
      setList((l) => l.map((x) => (x.id === c.id ? { ...x, status: action === 'pause' ? 'paused' : 'running', dialled: action === 'start' ? 12 : x.dialled, connected: action === 'start' ? 9 : x.connected } : x)))
      toast.success(`${c.name}: ${action === 'pause' ? 'paused · agents released to inbound' : action === 'start' ? 'started' : 'resumed'}`)
    } finally { setBusyId(null) }
  }
  const create = () => {
    const h = hospitalById(form.hospitalId)!
    const n = Number(form.size) || 100
    setList((l) => [{ id: `cmp${Date.now()}`, name: form.name || `${form.type} · ${h.short}`, type: form.type, hospitalId: h.id, mode: form.mode, status: 'scheduled', total: n, dialled: 0, connected: 0, success: 0, optOut: 0, dncSuppressed: Math.round(n * 0.03), consent: form.type === 'Vaccination drive' ? 'Guardian consent (registration form)' : 'Appointment consent at booking', window: `10:00–18:00 ${h.timezone}`, agents: 2, starts: new Date(Date.now() + 3600e3).toISOString() }, ...l])
    setOpen(false)
    toast.success(`Campaign created for ${h.short} · ${Math.round(n * 0.03)} numbers suppressed by DNC`)
  }
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2"><p className="text-sm text-muted mr-auto max-w-2xl">Outbound runs on behalf of each hospital, showing that hospital's DID as caller ID, only inside its call window and only to patients with consent.</p><Button icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>New campaign</Button></div>
      <div className="grid md:grid-cols-2 2xl:grid-cols-3 gap-4">
        {list.map((c) => {
          const h = hospitalById(c.hospitalId)!
          const pct = c.total ? Math.round((c.dialled / c.total) * 100) : 0
          return (
            <Card key={c.id} className="p-4 animate-fade-up flex flex-col">
              <div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="font-semibold text-[14.5px] leading-snug">{c.name}</div><div className="mt-1 flex items-center gap-1.5 text-[12px] text-muted"><HospitalTag h={h} /> · {c.type}</div></div>
                <Badge tone={c.status === 'running' ? 'success' : c.status === 'paused' ? 'warning' : c.status === 'scheduled' ? 'info' : 'neutral'} dot>{c.status}</Badge></div>
              <div className="mt-3 flex items-center justify-between text-[12px] text-muted"><span>{c.dialled} / {c.total} dialled</span><span className="tabular-nums">{pct}%</span></div>
              <Progress className="mt-1" value={pct} tone={c.status === 'paused' ? 'warning' : 'brand'} />
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                {[['Connected', c.connected], [c.type === 'Appointment reminders' ? 'Confirmed' : 'Booked', c.success], ['Opt-out', c.optOut]].map(([l, v]) => <div key={l as string} className="rounded-lg bg-stone-50 py-1.5"><div className="font-semibold tabular-nums">{v}</div><div className="text-[11px] text-muted">{l}</div></div>)}
              </div>
              <dl className="mt-3 text-[12px] space-y-1 text-muted">
                <div><span className="text-ink/70 font-medium">Dialler</span> {c.mode === 'preview' ? 'Preview (agent sees record first)' : 'Progressive (dials as agents free up)'} · {c.agents} agents</div>
                <div><span className="text-ink/70 font-medium">Window</span> {c.window}</div>
                <div><span className="text-ink/70 font-medium">Consent</span> {c.consent}</div>
                <div><span className="text-ink/70 font-medium">DNC</span> {c.dncSuppressed} suppressed</div>
              </dl>
              <div className="mt-auto pt-3 flex gap-2">
                {c.status === 'running' && <Button size="sm" variant="secondary" loading={busyId === c.id} onClick={() => act(c, 'pause')} icon={<Pause className="size-3.5" />}>Pause</Button>}
                {c.status === 'paused' && <Button size="sm" loading={busyId === c.id} onClick={() => act(c, 'resume')} icon={<Play className="size-3.5" />}>Resume</Button>}
                {c.status === 'scheduled' && <Button size="sm" loading={busyId === c.id} onClick={() => act(c, 'start')} icon={<Rocket className="size-3.5" />}>Start now</Button>}
                {c.status === 'completed' && <Button size="sm" variant="secondary" onClick={() => toast.info(`${c.name}: ${c.success} confirmed, ${c.total - c.connected} unreachable → SMS fallback sent`)}>Outcome report</Button>}
              </div>
            </Card>
          )
        })}
      </div>
      <Card className="animate-fade-up">
        <CardHeader title="Do-not-call list" subtitle="Checked before every outbound dial, across all hospitals and campaigns" icon={<Ban />} />
        <div className="px-5 pb-5">
          <form className="flex flex-col sm:flex-row gap-2 mb-3" onSubmit={(e) => { e.preventDefault(); if (dncNum.replace(/\D/g, '').length < 8) return; setDnc((d) => [{ phone: dncNum, hospitalId: 'h-meridian', added: new Date().toISOString(), reason: 'Caller request' }, ...d]); setDncNum(''); toast.success('Added to DNC · removed from 2 active campaign lists') }}>
            <Input className="flex-1" value={dncNum} onChange={(e) => setDncNum(e.target.value.replace(/[^\d+ ]/g, ''))} placeholder="+977 98xxx xxxxx" aria-label="Number to add to DNC" />
            <Button type="submit" variant="secondary">Add number</Button>
          </form>
          <ul className="divide-y divide-line text-[13px]">
            {dnc.map((d) => <li key={d.phone + d.added} className="py-2 flex flex-wrap items-center gap-x-3 gap-y-1"><span className="tabular-nums font-medium">{maskPhone(d.phone)}</span><HospitalTag id={d.hospitalId} /><span className="text-muted">{d.reason}</span><span className="ml-auto text-[12px] text-muted">{ago(d.added)}</span></li>)}
          </ul>
        </div>
      </Card>
      <Modal open={open} onClose={() => setOpen(false)} title="New outbound campaign" subtitle="Calls show the hospital's DID and follow its call window"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={create} icon={<Megaphone className="size-4" />}>Create campaign</Button></>}>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Name" className="sm:col-span-2"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Diabetes review recall · December" /></Field>
          <Field label="Type"><Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as Campaign['type'] })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</Select></Field>
          <Field label="Hospital"><Select value={form.hospitalId} onChange={(e) => setForm({ ...form, hospitalId: e.target.value })}>{LIVE.map((h) => <option key={h.id} value={h.id}>{h.short}</option>)}</Select></Field>
          <Field label="Dialler mode"><Segmented value={form.mode} onChange={(v) => setForm({ ...form, mode: v })} options={[{ id: 'preview', label: 'Preview' }, { id: 'progressive', label: 'Progressive' }]} /></Field>
          <Field label="Contacts (from hospital list)"><Input value={form.size} onChange={(e) => setForm({ ...form, size: e.target.value.replace(/\D/g, '') })} inputMode="numeric" /></Field>
          <p className="sm:col-span-2 text-[12px] text-muted">Only patients with a recorded consent for this purpose are included. DNC and national do-not-disturb registries are applied automatically.</p>
        </div>
      </Modal>
    </div>
  )
}

// ---------------------------------------------------------------- reports & billing
export function ReportsTab() {
  const toast = useToast()
  const [period, setPeriod] = useState<'month' | 'last'>('month')
  const f = period === 'month' ? 1 : 1.08
  const rows = useMemo(() => REPORT_HOSPITALS.map((r) => ({ ...r, h: hospitalById(r.hospitalId)!, calls: Math.round(r.calls * f), minutes: Math.round(r.minutes * f), billable: Math.round(r.billable * f), bookings: Math.round(r.bookings * f), revenue: Math.round(r.revenue * f) })), [f])
  const maxHeat = Math.max(...HEATMAP.flatMap((d) => d.hours.map((x) => x.v)))
  const [pushing, setPushing] = useState(false)
  const totalCalls = rows.reduce((s, r) => s + r.calls, 0)
  const totalMins = rows.reduce((s, r) => s + r.minutes, 0)
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={period} onChange={setPeriod} options={[{ id: 'month', label: 'November (to date)' }, { id: 'last', label: 'October' }]} />
        <span className="text-[12.5px] text-muted mr-auto">{totalCalls.toLocaleString('en-IN')} calls · {totalMins.toLocaleString('en-IN')} billable minutes · {rows.length} hospitals</span>
        <Button variant="secondary" icon={<Download className="size-4" />} onClick={() => toast.success('Contact-centre report exported (CSV) · audit-logged')}>Export</Button>
      </div>
      <div className="grid xl:grid-cols-2 gap-5">
        <Card className="animate-fade-up">
          <CardHeader title="Volume by hospital" subtitle="Calls and chats" icon={<BarChart3 />} />
          <div className="h-64 px-2 pb-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows.map((r) => ({ name: r.h.short, calls: r.calls, chats: r.chats }))} margin={{ top: 6, right: 12, left: -6, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} interval={0} angle={-30} textAnchor="end" height={54} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tip} cursor={{ fill: 'var(--chart-cursor)' }} />
                <Bar dataKey="calls" stackId="a" fill="var(--brand)" />
                <Bar dataKey="chats" stackId="a" fill="#6d5dfc" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="animate-fade-up">
          <CardHeader title="SLA by hospital" subtitle="% answered within 20 s · target 80%" icon={<ShieldCheck />} />
          <div className="h-64 px-2 pb-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows.map((r) => ({ name: r.h.short, sla: r.sla }))} margin={{ top: 6, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} interval={0} angle={-30} textAnchor="end" height={54} />
                <YAxis domain={[50, 100]} tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tip} cursor={{ fill: 'var(--chart-cursor)' }} formatter={(v) => [`${v}%`, 'SLA']} />
                <ReferenceLine y={80} stroke="#f43f5e" strokeDasharray="4 4" />
                <Bar dataKey="sla" radius={[4, 4, 0, 0]}>{rows.map((r) => <Cell key={r.hospitalId} fill={r.sla < 80 ? '#f43f5e' : 'var(--brand)'} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
      <Card className="animate-fade-up">
        <CardHeader title="Calls by hour" subtitle="All hospitals · local time · last 4 weeks average" icon={<BarChart3 />} />
        <div className="px-5 pb-5 overflow-x-auto scroll-thin">
          <div className="min-w-[620px]">
            <div className="grid grid-cols-[44px_repeat(15,minmax(0,1fr))] gap-1 text-[11px] text-muted mb-1"><span />{HEATMAP[0].hours.map((x) => <span key={x.hr} className="text-center tabular-nums">{x.hr}</span>)}</div>
            {HEATMAP.map((d) => (
              <div key={d.day} className="grid grid-cols-[44px_repeat(15,minmax(0,1fr))] gap-1 mb-1">
                <span className="text-[12px] text-muted self-center">{d.day}</span>
                {d.hours.map((x) => <span key={x.hr} title={`${d.day} ${x.hr}:00 · ${x.v} calls`} className="h-7 rounded-md" style={{ background: `color-mix(in oklab, var(--brand) ${Math.round((x.v / maxHeat) * 90) + 6}%, var(--surface-mix))` }} />)}
              </div>
            ))}
            <div className="mt-2 text-[12px] text-muted">Peak 10:00–11:00 Sun–Thu. Staffing plan adds 3 agents 09:30–12:00.</div>
          </div>
        </div>
      </Card>
      <Card className="animate-fade-up overflow-hidden">
        <CardHeader title="Value & billing per hospital" subtitle="Bookings and revenue attributed to the contact centre, and the minutes billed to each hospital on its SOH invoice" icon={<Receipt />}
          action={<Button size="sm" loading={pushing} onClick={async () => { setPushing(true); await new Promise((r) => setTimeout(r, 1200)); setPushing(false); toast.success(`${rows.length} hospital usage lines pushed to SOH invoicing (Plans & billing)`) }}>Push to invoices</Button>} />
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full text-sm min-w-[920px]">
            <thead><tr className="text-left text-[12px] uppercase tracking-wide text-muted border-y border-line">{['Hospital', 'Calls', 'Bookings', 'Revenue attributed', 'Cost / contact', 'Minutes', 'Contract use', 'Rate / min', 'Billable'].map((h) => <th key={h} className="font-medium px-4 py-2.5 whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => {
                const use = Math.round((r.minutes / r.contractMins) * 100)
                return (
                  <tr key={r.hospitalId}>
                    <td className="px-4 py-2.5"><HospitalTag h={r.h} /></td>
                    <td className="px-4 py-2.5 tabular-nums">{r.calls.toLocaleString('en-IN')}</td>
                    <td className="px-4 py-2.5 tabular-nums">{r.bookings.toLocaleString('en-IN')} <span className="text-[12px] text-muted">({Math.round((r.bookings / r.calls) * 100)}%)</span></td>
                    <td className="px-4 py-2.5 tabular-nums font-medium">{fee(r.h, r.revenue)}</td>
                    <td className="px-4 py-2.5 tabular-nums">{fee(r.h, r.costPerContact)}</td>
                    <td className="px-4 py-2.5 tabular-nums">{r.minutes.toLocaleString('en-IN')}</td>
                    <td className="px-4 py-2.5"><div className="flex items-center gap-2"><Progress className="w-16 h-1.5" value={use} tone={use > 100 ? 'danger' : use > 85 ? 'warning' : 'brand'} /><span className={cn('tabular-nums text-[12.5px]', use > 100 && 'text-rose-600 font-semibold')}>{use}%</span></div></td>
                    <td className="px-4 py-2.5 tabular-nums">{fee(r.h, r.ratePerMin)}</td>
                    <td className="px-4 py-2.5 tabular-nums font-semibold">{fee(r.h, r.billable)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-line text-[12px] text-muted flex items-center gap-1.5"><Confidence value={0.97} /> Attribution: bookings created on a contact-centre interaction within 7 days, matched to the hospital's appointment system. Minutes above contract are billed at the overage rate.</div>
      </Card>
    </div>
  )
}
