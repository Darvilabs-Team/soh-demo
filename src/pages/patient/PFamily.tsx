import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight, BadgeCheck, CalendarDays, Check, CreditCard, Crown, Eye, HeartPulse, Link2, MessageCircle, Pill, Plus, ShieldCheck, Sparkles, UserPlus, Users,
} from '../../components/icons'
import {
  Avatar, Badge, Button, Card, CardHeader, Field, Input, Modal, PageHeader, Progress, Segmented, Select, Skeleton, Toggle,
} from '../../components/ui'
import { PortalHero, usePortalMember, type Member } from '../../components/PatientShell'
import { api } from '../../lib/api'
import { useAction, useAsync, useToast } from '../../lib/hooks'
import { cn, fmtDate } from '../../lib/utils'
import * as M from '../../lib/mock/portal2'
import { Mounted } from '../../components/motion'

type Perm = { view: boolean; book: boolean; pay: boolean; message: boolean }
type Row = Member & { nhid?: string; added?: boolean }

export default function PFamily() {
  const { member, members, setMember, isFamilyManager } = usePortalMember()
  const nav = useNavigate()
  const toast = useToast()
  const { data: deps, loading, setData: setDeps } = useAsync(() => api.dependents(), [])
  const [addOpen, setAddOpen] = useState(false)
  const [permFor, setPermFor] = useState<Row | null>(null)
  const [perms, setPerms] = useState<Record<string, Perm>>(() => structuredClone(M.FAMILY_PERMISSIONS))

  const known = new Set(members.map((m) => m.name))
  const rows: Row[] = [
    ...members.map((m) => ({ ...m, nhid: M.MEMBER_SNAPSHOT[m.id]?.nhid })),
    ...(deps ?? []).filter((d) => !known.has(d.name)).map((d) => ({ id: d.id, name: d.name, relation: d.relation, age: d.age, nhid: d.nhid, added: true })),
  ]
  const self = rows.find((r) => r.relation === 'Self')
  const others = rows.filter((r) => r.relation !== 'Self')
  const switchTo = (m: Row) => {
    const real = members.find((x) => x.id === m.id)
    if (!real) { toast.info(`${m.name.split(' ')[0]}'s profile is being set up — available within a few minutes`); return }
    setMember(real); toast.success(`Now viewing ${m.name.split(' ')[0]}'s care`); nav('/portal')
  }

  return (
    <div>
      <PageHeader
        eyebrow={isFamilyManager ? 'Your family hub' : 'Family members'}
        title={isFamilyManager ? 'Caring for your family, together' : 'Family members'}
        subtitle={isFamilyManager ? 'Book visits, see records, manage medicines and pay bills for everyone you look after — with consent, from one account.' : 'Add family to your account and choose exactly what each person can see and do.'}
        actions={<Button icon={<UserPlus className="size-4" />} onClick={() => setAddOpen(true)}>Add family member</Button>}
      />

      {isFamilyManager && <ManagerHero rows={others} current={member} onSwitch={switchTo} />}

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-6 mt-6">
        <div className="min-w-0">
          <h2 className="font-semibold text-[17px] mb-3">{isFamilyManager ? 'People you manage' : 'Your family'}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {loading && [0, 1].map((i) => <Skeleton key={i} className="h-56 rounded-2xl" />)}
            {[...(self ? [self] : []), ...others].map((m, i) => (
              <MemberCard key={m.id} m={m} i={i} active={m.id === member.id} perm={perms[m.id]} onSwitch={() => switchTo(m)} onPerms={() => setPermFor(m)} manager={isFamilyManager} />
            ))}
            <button onClick={() => setAddOpen(true)} className="rounded-2xl border-2 border-dashed border-stone-300 min-h-56 grid place-items-center text-center p-6 hover:border-brand hover:bg-brand-50/40 transition cursor-pointer group">
              <div><div className="mx-auto size-12 rounded-2xl bg-brand-50 text-brand grid place-items-center group-hover:scale-110 transition"><Plus className="size-6" /></div><div className="mt-3 font-semibold">Add a dependent</div><div className="text-[13px] text-muted mt-0.5">Child, parent or spouse</div></div>
            </button>
          </div>
        </div>
        <div className="space-y-6">
          <PlanCard />
          <Card className="p-5 animate-fade-up">
            <div className="flex items-center gap-2 font-semibold"><ShieldCheck className="size-4 text-brand" /> How family access works</div>
            <ul className="mt-3 space-y-2.5 text-[13.5px] text-ink/80">
              {['Adults (18+) must approve access to their own records.', 'You choose who can view records, book or pay for each person.', 'Every action taken on someone’s behalf is logged and visible to them.', 'Access can be changed or removed at any time.'].map((t) => (
                <li key={t} className="flex gap-2"><Check className="size-4 text-brand mt-0.5 shrink-0" />{t}</li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <AddModal open={addOpen} onClose={() => setAddOpen(false)} onAdded={(d) => { setDeps((x) => [...(x ?? []), d]); setPerms((p) => ({ ...p, [d.id]: { view: true, book: true, pay: true, message: false } })) }} />
      <Mounted value={permFor}>{(permFor, isOpen) => <PermModal open={isOpen} key={permFor.id} m={permFor} perm={perms[permFor.id] ?? { view: false, book: false, pay: false, message: false }} onClose={() => setPermFor(null)} onSave={(id, p) => setPerms((x) => ({ ...x, [id]: p }))} />}</Mounted>
    </div>
  )
}

function ManagerHero({ rows, current, onSwitch }: { rows: Row[]; current: Member; onSwitch: (m: Row) => void }) {
  const alerts = rows.reduce((a, r) => a + (M.MEMBER_SNAPSHOT[r.id]?.alerts ?? 0), 0)
  return (
    <PortalHero className="p-6 md:p-8 animate-fade-up">
      <div className="relative grid lg:grid-cols-[1fr_auto] gap-6 items-center">
        <div>
          <div className="text-[12px] uppercase tracking-[0.14em] text-white/55 font-semibold">Today for your family</div>
          <h2 className="font-display text-[28px] md:text-[34px] leading-tight mt-2">Namaste Kamala — {alerts ? `${alerts} things need your attention` : 'everyone is on track'}</h2>
          <div className="mt-4 grid sm:grid-cols-2 gap-2.5 max-w-2xl">
            <div className="rounded-2xl bg-white/8 ring-1 ring-white/10 p-3.5 flex gap-3"><HeartPulse className="size-5 text-rose-300 shrink-0" /><div className="text-[13.5px]"><b>Rajesh’s weight is up 2 kg.</b> <span className="text-white/65">Dr. Sharma adjusted his water tablet.</span></div></div>
            <div className="rounded-2xl bg-white/8 ring-1 ring-white/10 p-3.5 flex gap-3"><CalendarDays className="size-5 text-brand-200 shrink-0" /><div className="text-[13.5px]"><b>Hari Buwa · rehab Thu 09:30.</b> <span className="text-white/65">Home pickup arranged.</span></div></div>
          </div>
        </div>
        <div className="flex lg:flex-col gap-2">
          {rows.slice(0, 3).map((r) => (
            <button key={r.id} onClick={() => onSwitch(r)} className={cn('flex items-center gap-2.5 rounded-2xl px-3 py-2 text-left transition cursor-pointer', current.id === r.id ? 'bg-surface text-ink' : 'bg-white/8 hover:bg-white/15 ring-1 ring-white/10')}>
              <Avatar name={r.name} size={32} />
              <span className="hidden sm:block leading-tight"><span className="block text-[13px] font-semibold">{r.name.split(' ')[0]}</span><span className={cn('block text-[11px]', current.id === r.id ? 'text-muted' : 'text-white/55')}>{r.relation}</span></span>
            </button>
          ))}
        </div>
      </div>
    </PortalHero>
  )
}

function MemberCard({ m, i, active, perm, onSwitch, onPerms, manager }: { m: Row; i: number; active: boolean; perm?: Perm; onSwitch: () => void; onPerms: () => void; manager: boolean }) {
  const s = M.MEMBER_SNAPSHOT[m.id]
  const isSelf = m.relation === 'Self'
  return (
    <Card className={cn('p-5 flex flex-col animate-fade-up', active && 'ring-2 ring-brand')} style={{ animationDelay: `${i * 60}ms` }}>
      <div className="flex items-start gap-3">
        <Avatar name={m.name} size={48} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2"><span className="font-semibold truncate">{m.name}</span>{isSelf && <Crown className="size-4 text-amber-500 shrink-0" />}</div>
          <div className="text-[13px] text-muted">{m.relation} · {m.age} yrs</div>
        </div>
        {active ? <Badge tone="brand" dot>Viewing</Badge> : m.added ? <Badge tone="info">New</Badge> : null}
      </div>
      <div className="mt-4 space-y-2 text-[13px] flex-1">
        {s?.next && <div className="flex items-center gap-2"><CalendarDays className="size-4 text-muted" />{s.next}</div>}
        {s && s.meds > 0 && <div className="flex items-center gap-2"><Pill className="size-4 text-muted" />{s.meds} active medicines</div>}
        {s && s.conditions.length > 0 && <div className="flex flex-wrap gap-1">{s.conditions.map((c) => <Badge key={c}>{c}</Badge>)}</div>}
        {s && s.alerts > 0 && <div className="flex items-center gap-2 text-amber-700"><HeartPulse className="size-4" />{s.alerts} reading needs attention</div>}
        <div className="flex items-center gap-2 text-muted">{m.nhid ? <><BadgeCheck className="size-4 text-emerald-600" /> Health ID {m.nhid}</> : <><Link2 className="size-4" /> Health ID not linked</>}</div>
        {!isSelf && s?.consent && <div className="text-[12px] text-muted">{s.consent}</div>}
      </div>
      {!isSelf && perm && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {([['view', 'Records', <Eye key="e" className="size-3" />], ['book', 'Book', <CalendarDays key="c" className="size-3" />], ['pay', 'Pay', <CreditCard key="p" className="size-3" />], ['message', 'Message', <MessageCircle key="m" className="size-3" />]] as const).map(([k, l, ic]) => (
            <span key={k} className={cn('inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11.5px] font-medium', perm[k] ? 'bg-brand-50 text-brand-700' : 'bg-stone-100 text-stone-600 line-through')}>{ic}{l}</span>
          ))}
        </div>
      )}
      <div className="mt-4 flex gap-2">
        {!active && <Button size="sm" className="flex-1" onClick={onSwitch} icon={<ArrowRight className="size-4" />}>{manager ? 'Manage care' : 'Switch to'}</Button>}
        {!isSelf && <Button size="sm" variant="secondary" className={cn(active && 'flex-1')} onClick={onPerms}>Permissions</Button>}
        {isSelf && active && <Button size="sm" variant="secondary" className="flex-1" disabled>Your profile</Button>}
      </div>
    </Card>
  )
}

function PlanCard() {
  const p = M.FAMILY_PLAN
  const nav = useNavigate()
  return (
    <Card className="overflow-hidden animate-fade-up">
      <div className="p-5 text-white relative" style={{ background: 'linear-gradient(135deg, var(--brand), #0b5cad)' }}>
        <div className="flex items-center justify-between"><span className="text-[12px] uppercase tracking-[0.14em] text-white/70 font-semibold">Family membership</span><Badge tone="success" dot>Active</Badge></div>
        <div className="font-display text-[26px] mt-2">{p.name}</div>
        <div className="text-[13px] text-white/75">{p.used} of {p.seats} seats used · renews {fmtDate(p.renews)}</div>
      </div>
      <div className="p-5 space-y-4">
        <div><div className="flex justify-between text-[13px] mb-1.5"><span className="text-muted">Family video consults this month</span><b className="tabular-nums">{p.videoUsed} / {p.videoTotal}</b></div><Progress value={(p.videoUsed / p.videoTotal) * 100} /></div>
        <ul className="space-y-1.5">{p.perks.map((k) => <li key={k} className="text-[13px] flex gap-2"><Sparkles className="size-4 text-brand shrink-0" />{k}</li>)}</ul>
        <Button variant="outline" className="w-full" onClick={() => nav('/portal/membership')}>Manage membership</Button>
      </div>
    </Card>
  )
}

function AddModal({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (d: { id: string; name: string; relation: string; age: number; nhid: string }) => void }) {
  const [f, setF] = useState({ name: '', relation: 'Child', dob: '', sex: 'F', nhid: '' })
  const [link, setLink] = useState(false)
  const [run, pending] = useAction(api.addDependent, { success: (d) => `${d.name.split(' ')[0]} added to your family account` })
  const age = f.dob ? Math.max(0, Math.floor((Date.now() - new Date(f.dob).getTime()) / (365.25 * 864e5))) : 0
  const valid = f.name.trim().length > 2 && !!f.dob
  const submit = async () => {
    const d = await run({ name: f.name.trim(), relation: f.relation, age })
    if (link && f.nhid) await api.linkNhid('', f.nhid)
    onAdded({ ...d, nhid: link ? f.nhid : '' })
    onClose()
    setF({ name: '', relation: 'Child', dob: '', sex: 'F', nhid: '' }); setLink(false)
  }
  return (
    <Modal open={open} onClose={onClose} title="Add a family member" subtitle="They’ll get their own medical record, linked to your account."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={pending} disabled={!valid} icon={<UserPlus className="size-4" />} onClick={submit}>Add member</Button></>}>
      <div className="space-y-4">
        <Field label="Full name"><Input autoFocus placeholder="e.g. Aayush Shrestha" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Relation"><Select value={f.relation} onChange={(e) => setF({ ...f, relation: e.target.value })}>{['Child', 'Son', 'Daughter', 'Spouse', 'Father', 'Mother', 'Father-in-law', 'Mother-in-law', 'Grandparent', 'Sibling'].map((r) => <option key={r}>{r}</option>)}</Select></Field>
          <Field label="Date of birth" hint={f.dob ? `${age} years old${age >= 18 ? ' · they’ll be asked to approve access' : ''}` : undefined}><Input type="date" value={f.dob} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setF({ ...f, dob: e.target.value })} /></Field>
        </div>
        <div><div className="text-[13px] font-medium text-ink/80 mb-1.5">Sex</div><Segmented value={f.sex} onChange={(v) => setF({ ...f, sex: v })} options={[{ id: 'F', label: 'Female' }, { id: 'M', label: 'Male' }, { id: 'O', label: 'Other' }]} /></div>
        <div className="rounded-2xl border border-line p-4">
          <Toggle checked={link} onChange={setLink} label="Link National Health ID" description="Optional · imports records from other hospitals with consent" />
          {link && <Input className="mt-3 animate-fade-up" placeholder="91-XXXX-XXXX-XXXX" value={f.nhid} onChange={(e) => setF({ ...f, nhid: e.target.value })} icon={<Users />} />}
        </div>
      </div>
    </Modal>
  )
}

function PermModal({ open, m, perm, onClose, onSave }: { open: boolean; m: Row; perm: Perm; onClose: () => void; onSave: (id: string, p: Perm) => void }) {
  const [p, setP] = useState<Perm>(perm)
  const [run, pending] = useAction(M.savePermissions, { success: 'Permissions updated · change logged' })
  const items: [keyof Perm, string, string][] = [
    ['view', 'View medical records', 'Visit notes, lab results, prescriptions and documents'],
    ['book', 'Book & manage appointments', 'Schedule, reschedule and join visits on their behalf'],
    ['pay', 'Pay bills', 'Use family payment methods and see invoices'],
    ['message', 'Message their doctors', 'Start and reply to text consultations'],
  ]
  return (
    <Modal open={open} onClose={onClose} title={`Permissions for ${m.name.split(' ')[0]}`} subtitle={`What you can do on ${m.name.split(' ')[0]}’s behalf`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={pending} onClick={async () => { await run(m.id, p); onSave(m.id, p); onClose() }}>Save permissions</Button></>}>
      <div className="flex items-center gap-3 rounded-2xl bg-stone-50 border border-line p-3.5 mb-4"><Avatar name={m.name} size={40} /><div><div className="font-semibold text-sm">{m.name}</div><div className="text-[12px] text-muted">{m.relation} · {m.age} yrs · {M.MEMBER_SNAPSHOT[m.id]?.consent ?? 'Dependent'}</div></div></div>
      <div className="space-y-2">
        {items.map(([k, l, d]) => <div key={k} className="rounded-xl border border-line px-4 py-3"><Toggle checked={p[k]} onChange={(v) => setP({ ...p, [k]: v })} label={l} description={d} /></div>)}
      </div>
      {m.age >= 18 && <p className="text-[12px] text-muted mt-3 flex items-center gap-1.5"><ShieldCheck className="size-4 text-brand" /> {m.name.split(' ')[0]} is an adult and will be notified of any change.</p>}
    </Modal>
  )
}
