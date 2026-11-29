import { useEffect, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, BookOpen, CalendarOff, CheckCircle2, Clock, GitBranch, Globe2, History, ListTree, Pencil, Phone, PhoneForwarded, Plus, Rocket, ShieldCheck, Siren, Users, Voicemail, MessageSquareText } from '../../../components/icons'
import { Badge, Button, Card, CardHeader, Field, Input, Modal, Select, Textarea, Toggle } from '../../../components/ui'
import { useToast } from '../../../lib/hooks'
import { HOLIDAYS, KB, PLAYBOOKS, PROFILES, ROUTING_RULES, ccApi, flowVersions, hospitalNow, ivrFlow, type FlowVersion, type IvrNode, type KbArticle, type Playbook, type RoutingRule } from '../../../lib/mock/callcentre'
import { NETWORK, hospitalById } from '../../../lib/mock/network'
import { ago, cn, fmtDate } from '../../../lib/utils'
import { HospitalTag } from './shared'

function HospitalPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <>
      <Select aria-label="Hospital" className="lg:hidden mb-3" value={value} onChange={(e) => onChange(e.target.value)}>{NETWORK.map((h) => <option key={h.id} value={h.id}>{h.short} · {h.status}</option>)}</Select>
      <Card className="hidden lg:block p-2 animate-fade-up">
        {NETWORK.map((h) => (
          <button key={h.id} type="button" onClick={() => onChange(h.id)} className={cn('w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left cursor-pointer', value === h.id ? 'bg-stone-100' : 'hover:bg-stone-50')}>
            <HospitalTag h={h} />
            <span className={cn('text-[11px]', h.status === 'live' ? 'text-emerald-700' : h.status === 'pilot' ? 'text-sky-700' : h.status === 'onboarding' ? 'text-amber-700' : 'text-stone-500')}>{h.status}</span>
          </button>
        ))}
      </Card>
    </>
  )
}

const KIND: Record<IvrNode['kind'], { icon: ReactNode; cls: string; label: string }> = {
  entry: { icon: <Phone />, cls: 'bg-panel text-white', label: 'DID' },
  hours: { icon: <Clock />, cls: 'bg-sky-50 text-sky-700', label: 'Time rule' },
  holiday: { icon: <CalendarOff />, cls: 'bg-amber-50 text-amber-700', label: 'Holiday' },
  language: { icon: <Globe2 />, cls: 'bg-violet-50 text-violet-700', label: 'Language' },
  menu: { icon: <ListTree />, cls: 'bg-stone-100 text-stone-700', label: 'Menu' },
  queue: { icon: <Users />, cls: 'bg-brand-50 text-brand-700', label: 'Queue' },
  message: { icon: <MessageSquareText />, cls: 'bg-stone-100 text-stone-700', label: 'Message' },
  voicemail: { icon: <Voicemail />, cls: 'bg-stone-100 text-stone-700', label: 'Callback' },
  emergency: { icon: <Siren />, cls: 'bg-rose-50 text-rose-700', label: 'Emergency' },
}
function Tree({ node, depth, onEdit, edits }: { node: IvrNode; depth: number; onEdit: (n: IvrNode) => void; edits: Record<string, Partial<IvrNode>> }) {
  const [open, setOpen] = useState(depth < 3 || (node.kind === 'menu' && node.key === '1'))
  const n = { ...node, ...edits[node.id] }
  const k = KIND[n.kind]
  return (
    <li className="relative">
      <div className="flex items-start gap-2 py-1.5 group">
        {node.children?.length ? <button type="button" onClick={() => setOpen((o) => !o)} className="mt-1.5 size-5 shrink-0 rounded grid place-items-center text-muted hover:bg-stone-100 cursor-pointer text-[11px]" aria-label={open ? 'Collapse' : 'Expand'}>{open ? '−' : '+'}</button> : <span className="w-5 shrink-0" />}
        {n.key && <span className="mt-1 h-6 min-w-6 px-1.5 rounded-md bg-panel text-white text-[12px] font-semibold grid place-items-center tabular-nums">{n.key}</span>}
        <span className={cn('mt-0.5 size-7 shrink-0 rounded-lg grid place-items-center [&>svg]:size-3.5', k.cls)}>{k.icon}</span>
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-medium flex items-center gap-2 flex-wrap">{n.label}<span className="text-[10.5px] uppercase tracking-wide text-muted">{k.label}</span>{edits[node.id] && <Badge tone="warning">Edited</Badge>}</div>
          {n.detail && <div className="text-[12.5px] text-muted">{n.detail}</div>}
        </div>
        {n.kind !== 'entry' && <button type="button" onClick={() => onEdit(n)} className="opacity-60 group-hover:opacity-100 size-8 grid place-items-center rounded-lg hover:bg-stone-100 cursor-pointer text-muted" aria-label={`Edit ${n.label}`}><Pencil className="size-3.5" /></button>}
      </div>
      {open && node.children && <ul className="ml-[9px] pl-5 border-l border-dashed border-stone-300">{node.children.map((c) => <Tree key={c.id} node={c} depth={depth + 1} onEdit={onEdit} edits={edits} />)}</ul>}
    </li>
  )
}

export function RoutingTab() {
  const toast = useToast()
  const [hid, setHid] = useState('h-meridian')
  const [edits, setEdits] = useState<Record<string, Record<string, Partial<IvrNode>>>>({})
  const [versions, setVersions] = useState<Record<string, FlowVersion[]>>({})
  const [editing, setEditing] = useState<IvrNode | null>(null)
  const [draft, setDraft] = useState({ label: '', detail: '' })
  const [pub, setPub] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [rules, setRules] = useState<RoutingRule[]>(ROUTING_RULES)
  const h = hospitalById(hid)!
  const p = PROFILES[hid]
  const flow = ivrFlow(hid)
  const myEdits = edits[hid] ?? {}
  const vers = versions[hid] ?? flowVersions(hid)
  const dirty = Object.keys(myEdits).length > 0
  const publish = async () => {
    setBusy(true)
    try {
      const r = await ccApi.publishFlow(hid, note)
      const nv = `v${Number(vers[0].v.slice(1)) + 1}`
      setVersions((x) => ({ ...x, [hid]: [{ v: nv, by: 'Rohan Shrestha', at: new Date().toISOString(), note: note || 'Menu changes', status: 'live' }, ...vers.map((v) => ({ ...v, status: 'previous' as const }))] }))
      setEdits((x) => ({ ...x, [hid]: {} }))
      setPub(false); setNote('')
      toast.success(`${h.short} IVR ${nv} published · live on ${h.did} within 60 s`)
      void r
    } finally { setBusy(false) }
  }
  const move = (i: number, d: -1 | 1) => setRules((r) => { const x = [...r]; const j = i + d; if (j < 0 || j >= x.length) return r; [x[i], x[j]] = [x[j], x[i]]; return x.map((y, k) => ({ ...y, priority: k + 1 })) })
  return (
    <div className="grid lg:grid-cols-[240px_minmax(0,1fr)] gap-5 items-start">
      <div><HospitalPicker value={hid} onChange={setHid} /></div>
      <div className="space-y-5 min-w-0">
        <Card className="animate-fade-up overflow-hidden">
          <div className="h-1.5" style={{ background: h.brand }} />
          <CardHeader title={`${h.short} · IVR flow`} subtitle={`${h.did} · ${h.timezone} · local time ${hospitalNow(h)}`} icon={<GitBranch />}
            action={<div className="flex gap-2">{dirty && <Button size="sm" variant="ghost" onClick={() => setEdits((x) => ({ ...x, [hid]: {} }))}>Discard</Button>}<Button size="sm" disabled={!dirty} onClick={() => setPub(true)} icon={<Rocket className="size-3.5" />}>Publish{dirty ? ` (${Object.keys(myEdits).length})` : ''}</Button></div>} />
          {h.status !== 'live' && h.status !== 'pilot' && <div className="mx-5 mb-3 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[12.5px] text-amber-900">{h.status === 'onboarding' ? 'Number porting in progress: this flow goes live when the carrier completes the port.' : 'Hospital suspended: the DID plays the closure message and offers the emergency route only.'}</div>}
          <div className="px-3 sm:px-5 pb-5 overflow-x-auto scroll-thin"><ul className="min-w-[520px]"><Tree node={flow} depth={0} onEdit={(n) => { setEditing(n); setDraft({ label: n.label, detail: n.detail ?? '' }) }} edits={myEdits} /></ul></div>
        </Card>
        <div className="grid xl:grid-cols-2 gap-5">
          <Card className="animate-fade-up">
            <CardHeader title="After-hours & holidays" subtitle={`Evaluated in ${h.timezone}`} icon={<CalendarOff />} />
            <div className="px-5 pb-5 space-y-3 text-[13px]">
              <div className="rounded-xl bg-stone-50 p-3"><div className="font-medium">OPD hours</div><div className="text-muted">{p.opd}. Outside these hours: emergency press-0 to {p.emergency}, SOH night desk for bookings, or voicemail → callback from 08:00.</div></div>
              <ul className="divide-y divide-line">
                {HOLIDAYS.filter((x) => x.scope === 'All hospitals' || x.scope.startsWith(h.country)).map((x) => {
                  const past = new Date(x.to) < new Date()
                  return <li key={x.name} className="py-2 flex items-start gap-3"><span className={cn('mt-1 size-2 rounded-full', past ? 'bg-stone-300' : 'bg-amber-500')} /><div className="min-w-0 flex-1"><div className="font-medium">{x.name}</div><div className="text-[12px] text-muted">{fmtDate(x.from, { day: 'numeric', month: 'short' })}{x.to !== x.from && ` – ${fmtDate(x.to, { day: 'numeric', month: 'short', year: 'numeric' })}`} · {x.rule}</div></div>{past ? <Badge>Done</Badge> : <Badge tone="warning">Upcoming</Badge>}</li>
                })}
              </ul>
              <Button size="sm" variant="secondary" icon={<Plus className="size-3.5" />} onClick={() => toast.info(`Closure added to ${h.short}'s calendar draft · publish to apply`)}>Add closure</Button>
            </div>
          </Card>
          <Card className="animate-fade-up">
            <CardHeader title="Version history" subtitle="Every publish is versioned and reversible" icon={<History />} />
            <ul className="px-5 pb-5 divide-y divide-line">
              {vers.map((v) => (
                <li key={v.v + v.at} className="py-2.5 flex items-center gap-3 text-[13px]">
                  <span className="font-mono font-semibold w-8">{v.v}</span>
                  <div className="min-w-0 flex-1"><div className="truncate">{v.note}</div><div className="text-[12px] text-muted">{v.by} · {ago(v.at)}</div></div>
                  {v.status === 'live' ? <Badge tone="success" dot>Live</Badge> : <Button size="sm" variant="ghost" onClick={() => toast.info(`Rollback to ${v.v} staged · publish to apply`)}>Roll back</Button>}
                </li>
              ))}
            </ul>
          </Card>
        </div>
        <Card className="animate-fade-up">
          <CardHeader title="Skills-based routing rules" subtitle="Applied to every hospital in priority order" icon={<Users />} />
          <div className="px-5 pb-5 space-y-2">
            {rules.map((r, i) => (
              <div key={r.id} className={cn('flex items-start gap-3 rounded-xl border border-line p-3', !r.enabled && 'opacity-60')}>
                <div className="flex flex-col items-center gap-0.5"><button type="button" aria-label="Move up" onClick={() => move(i, -1)} className="size-5 grid place-items-center rounded hover:bg-stone-100 cursor-pointer"><ArrowUp className="size-3" /></button><span className="text-[12px] font-semibold tabular-nums">{r.priority}</span><button type="button" aria-label="Move down" onClick={() => move(i, 1)} className="size-5 grid place-items-center rounded hover:bg-stone-100 cursor-pointer"><ArrowDown className="size-3" /></button></div>
                <div className="min-w-0 flex-1 text-[13px]"><div className="font-medium">{r.name}</div><div className="text-muted"><span className="font-medium text-ink/70">When</span> {r.condition}</div><div className="text-muted"><span className="font-medium text-ink/70">Then</span> {r.action}</div></div>
                <Toggle checked={r.enabled} onChange={(v) => { setRules((x) => x.map((y) => (y.id === r.id ? { ...y, enabled: v } : y))); toast.success(`${r.name} ${v ? 'enabled' : 'disabled'}`) }} />
              </div>
            ))}
          </div>
        </Card>
      </div>
      <Modal open={!!editing} onClose={() => setEditing(null)} title={`Edit ${editing ? KIND[editing.kind].label.toLowerCase() : ''} node`} subtitle={`${h.short} IVR · changes stay in draft until published`}
        footer={<><Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button><Button onClick={() => { if (editing) setEdits((x) => ({ ...x, [hid]: { ...myEdits, [editing.id]: { label: draft.label, detail: draft.detail } } })); setEditing(null) }}>Save to draft</Button></>}>
        <div className="space-y-3">
          <Field label="Label"><Input value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} /></Field>
          <Field label={editing?.kind === 'message' ? 'Prompt (text-to-speech)' : 'Routing / detail'}><Textarea value={draft.detail} onChange={(e) => setDraft({ ...draft, detail: e.target.value })} /></Field>
        </div>
      </Modal>
      <Modal open={pub} onClose={() => setPub(false)} title={`Publish ${h.short} IVR`} subtitle="Goes live on the DID within 60 seconds. Calls in progress are not affected."
        footer={<><Button variant="ghost" onClick={() => setPub(false)}>Cancel</Button><Button loading={busy} onClick={publish} icon={<Rocket className="size-4" />}>Publish</Button></>}>
        <Field label="Change note"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Added Dashain closure prompt" /></Field>
        <ul className="mt-3 text-[12.5px] text-muted list-disc pl-5">{Object.values(myEdits).map((e, i) => <li key={i}>{e.label}</li>)}</ul>
      </Modal>
    </div>
  )
}

// ---------------------------------------------------------------- playbooks
export function PlaybooksTab() {
  const toast = useToast()
  const [hid, setHid] = useState('h-meridian')
  const [books, setBooks] = useState<Record<string, Playbook>>(PLAYBOOKS)
  const [kb, setKb] = useState<KbArticle[]>(KB)
  const [editKb, setEditKb] = useState<KbArticle | null>(null)
  const [busy, setBusy] = useState(false)
  const h = hospitalById(hid)!
  const pb = books[hid]
  const [greet, setGreet] = useState(pb.greeting)
  const [close, setClose] = useState(pb.closing)
  useEffect(() => { setGreet(books[hid].greeting); setClose(books[hid].closing) }, [hid]) // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = greet !== pb.greeting || close !== pb.closing
  const submit = async () => {
    setBusy(true)
    try {
      const r = await ccApi.savePlaybook({ ...pb, greeting: greet, closing: close })
      setBooks((b) => ({ ...b, [hid]: { ...r, version: pb.version.replace(/\.(\d+)$/, (_, n) => `.${Number(n) + 1}`) } }))
      toast.success(`Sent to ${h.short} for approval · ${pb.escalation[0].name} notified`)
    } finally { setBusy(false) }
  }
  const approve = () => { setBooks((b) => ({ ...b, [hid]: { ...b[hid], status: 'approved', approvedAt: new Date().toISOString() } })); toast.success(`${h.short} approved the playbook (simulated hospital sign-off)`) }
  return (
    <div className="grid lg:grid-cols-[240px_minmax(0,1fr)] gap-5 items-start">
      <div><HospitalPicker value={hid} onChange={setHid} /></div>
      <div className="space-y-5 min-w-0">
        <Card className="animate-fade-up overflow-hidden">
          <div className="h-1.5" style={{ background: h.brand }} />
          <div className="p-5 flex flex-wrap items-start gap-3">
            <div className="min-w-0 mr-auto">
              <div className="font-semibold text-[16px]">{h.name}</div>
              <div className="text-[12.5px] text-muted">Playbook {pb.version} · owned by Second Option Health · approved by {pb.approvedBy} {pb.status === 'approved' && `on ${fmtDate(pb.approvedAt)}`}</div>
            </div>
            {pb.status === 'approved' ? <Badge tone="success"><ShieldCheck className="size-3" /> Approved by hospital</Badge> : <><Badge tone="warning">Awaiting hospital approval</Badge><Button size="sm" variant="secondary" onClick={approve}>Simulate approval</Button></>}
          </div>
          <div className="px-5 pb-5 grid md:grid-cols-2 gap-4">
            <Field label="Greeting script" hint="{agent} is replaced with the agent's first name"><Textarea value={greet} onChange={(e) => setGreet(e.target.value)} /></Field>
            <Field label="Closing script"><Textarea value={close} onChange={(e) => setClose(e.target.value)} /></Field>
          </div>
          <div className="px-5 pb-5 flex justify-end gap-2">{dirty && <Button variant="ghost" onClick={() => { setGreet(pb.greeting); setClose(pb.closing) }}>Revert</Button>}<Button disabled={!dirty} loading={busy} onClick={submit}>Submit to {h.short} for approval</Button></div>
        </Card>
        <div className="grid xl:grid-cols-2 gap-5">
          <Card className="animate-fade-up">
            <CardHeader title="What agents may do" subtitle={`Agreed with ${h.short} · enforced on the agent desk`} icon={<ShieldCheck />} />
            <div className="px-5 pb-5 space-y-3">
              {pb.permissions.map((x) => (
                <div key={x.key} className="flex items-start justify-between gap-3">
                  <div className="text-[13px]"><div className="font-medium">{x.label}</div>{x.note && <div className="text-[12px] text-muted">{x.note}</div>}</div>
                  <Toggle checked={x.allowed} onChange={(v) => { if (x.key === 'refunds') { toast.error('Refunds are reserved for hospital billing desks under the SOH service agreement'); return } setBooks((b) => ({ ...b, [hid]: { ...b[hid], status: 'pending-approval', permissions: b[hid].permissions.map((y) => (y.key === x.key ? { ...y, allowed: v } : y)) } })); toast.info(`Change sent to ${h.short} for approval`) }} />
                </div>
              ))}
            </div>
          </Card>
          <Card className="animate-fade-up">
            <CardHeader title="Escalation contacts" icon={<PhoneForwarded />} />
            <ul className="px-5 pb-5 divide-y divide-line">
              {pb.escalation.map((e) => <li key={e.role} className="py-2.5 text-[13px]"><div className="flex justify-between gap-2"><span className="font-medium">{e.role}</span><span className="tabular-nums text-muted">{e.phone}</span></div><div className="text-muted">{e.name} · {e.when}</div></li>)}
            </ul>
          </Card>
        </div>
        <Card className="animate-fade-up">
          <CardHeader title="Knowledge base" subtitle={`Source for AI-suggested answers on ${h.short} calls. Only these articles are used.`} icon={<BookOpen />}
            action={<Button size="sm" variant="secondary" icon={<Plus className="size-3.5" />} onClick={() => setEditKb({ id: `${hid}-new-${Date.now()}`, hospitalId: hid, title: '', body: '', tags: [], updated: new Date().toISOString(), approvedBy: 'Pending' })}>Article</Button>} />
          <div className="px-5 pb-5 grid md:grid-cols-2 gap-3">
            {kb.filter((k) => k.hospitalId === hid).map((k) => (
              <div key={k.id} className="rounded-xl border border-line p-3.5">
                <div className="flex items-start justify-between gap-2"><div className="font-medium text-[13.5px]">{k.title}</div><button type="button" onClick={() => setEditKb(k)} aria-label={`Edit ${k.title}`} className="size-7 grid place-items-center rounded-lg hover:bg-stone-100 cursor-pointer text-muted"><Pencil className="size-3.5" /></button></div>
                <p className="text-[12.5px] text-ink/75 mt-1 line-clamp-3">{k.body}</p>
                <div className="mt-2 text-[11.5px] text-muted flex items-center gap-1.5">{k.approvedBy === 'Pending' ? <Badge tone="warning">Pending approval</Badge> : <><CheckCircle2 className="size-3 text-emerald-600" /> {k.approvedBy}</>} · {ago(k.updated)}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <Modal open={!!editKb} onClose={() => setEditKb(null)} title={editKb?.title ? 'Edit article' : 'New article'} subtitle={`${h.short} · changes need hospital approval before agents see them`}
        footer={<><Button variant="ghost" onClick={() => setEditKb(null)}>Cancel</Button><Button disabled={!editKb?.title.trim() || !editKb?.body.trim()} onClick={() => { if (!editKb) return; const n = { ...editKb, approvedBy: 'Pending', updated: new Date().toISOString() }; setKb((x) => (x.some((y) => y.id === n.id) ? x.map((y) => (y.id === n.id ? n : y)) : [n, ...x])); setEditKb(null); toast.success(`Article sent to ${h.short} for approval`) }}>Save & request approval</Button></>}>
        {editKb && <div className="space-y-3"><Field label="Title"><Input value={editKb.title} onChange={(e) => setEditKb({ ...editKb, title: e.target.value })} /></Field><Field label="Content"><Textarea className="min-h-[140px]" value={editKb.body} onChange={(e) => setEditKb({ ...editKb, body: e.target.value })} /></Field></div>}
      </Modal>
    </div>
  )
}
