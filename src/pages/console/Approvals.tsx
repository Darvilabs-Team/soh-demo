import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { AlertTriangle, BadgeCheck, Check, CheckCircle2, Clock, Copy, Fingerprint, IdCard, Lock, Mail, Phone, ShieldCheck, UserCheck, Users, X, FileSignature } from '../../components/icons'
import { AIBadge, Avatar, Badge, Button, Card, Confidence, EmptyState, Field, Modal, PageHeader, Select, Table, Tabs, Td, Textarea } from '../../components/ui'
import { useSession, useToast } from '../../lib/hooks'
import { NotNurseError, decideRegistration, mergeDuplicate, useRegistrations, type Registration } from '../../lib/mock/access'
import { ago, cn, fmtDate, fmtTime } from '../../lib/utils'

export default function Approvals() {
  const regs = useRegistrations()
  const { role } = useSession()
  const pending = regs.filter((r) => r.status === 'pending' || r.status === 'info-requested')
  const decided = regs.filter((r) => r.status === 'approved' || r.status === 'rejected')
  const [tab, setTab] = useState<'pending' | 'history'>('pending')
  const openId = new URLSearchParams(useLocation().search).get('open')
  const [sel, setSel] = useState<string | null>(openId ?? pending[0]?.id ?? null)
  const current = regs.find((r) => r.id === sel && (r.status === 'pending' || r.status === 'info-requested')) ?? pending[0]
  const isNurse = role === 'team'

  return (
    <div>
      <PageHeader eyebrow="Patient registration" title="Account approvals"
        subtitle="New patient accounts stay in Pending approval until a nurse checks them. Patients can browse but cannot book, message or see records until approved." />
      {!isNurse && (
        <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-line bg-stone-50 px-4 py-3 text-[13px] text-ink/80 animate-fade-up">
          <Lock className="size-4 text-muted shrink-0" /> You can view this queue. Only users with the <b className="font-semibold">Nurse</b> role can approve accounts — switch to Grace Thomas to approve.
        </div>
      )}
      <Tabs value={tab} onChange={setTab} className="mb-5" tabs={[{ id: 'pending', label: 'Waiting', count: pending.length }, { id: 'history', label: 'Decided', count: decided.length }]} />

      {tab === 'pending' && (pending.length === 0 ? <Card><EmptyState icon={<UserCheck />} title="All caught up" body="New registrations will appear here." /></Card> : (
        <div className="grid lg:grid-cols-[340px_1fr] gap-5 animate-fade-up">
          <Card className="overflow-hidden self-start">
            <ul className="divide-y divide-line">
              {pending.map((r) => (
                <li key={r.id}>
                  <button onClick={() => setSel(r.id)} className={cn('w-full flex items-center gap-3 px-4 py-3.5 text-left cursor-pointer transition', current?.id === r.id ? 'bg-brand-50/60' : 'hover:bg-stone-50')}>
                    <Avatar name={r.name} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2"><span className="text-[13.5px] font-medium truncate">{r.name}</span>{r.duplicate && <span className="size-1.5 rounded-full bg-amber-500" title="Possible duplicate" />}</span>
                      <span className="block text-[12px] text-muted truncate">{r.channel} · {ago(r.submittedAt)}</span>
                    </span>
                    {r.status === 'info-requested' ? <Badge tone="info">Info requested</Badge> : <Checks r={r} compact />}
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          {current && <Detail key={current.id} r={current} canApprove={isNurse} role={role} />}
        </div>
      ))}

      {tab === 'history' && (
        <Card className="overflow-hidden animate-fade-up">
          <Table head={['Applicant', 'Channel', 'Submitted', 'Decision', 'By', 'Outcome']}>
            {decided.map((r) => (
              <tr key={r.id}>
                <Td><div className="flex items-center gap-2.5"><Avatar name={r.name} size={28} /><div><div className="text-[13.5px] font-medium">{r.name}</div><div className="text-[12px] text-muted">{r.id}</div></div></div></Td>
                <Td className="text-[13px]">{r.channel}</Td>
                <Td className="text-[12.5px] tabular-nums">{fmtDate(r.submittedAt, { day: 'numeric', month: 'short' })}, {fmtTime(r.submittedAt)}</Td>
                <Td><Badge tone={r.status === 'approved' ? 'success' : 'danger'}>{r.status === 'approved' ? 'Approved' : 'Rejected'}</Badge></Td>
                <Td className="text-[13px]">{r.decidedBy}<div className="text-[12px] text-muted">{r.decidedAt && ago(r.decidedAt)}</div></Td>
                <Td className="text-[13px]">{r.mrn ? <span className="font-mono text-[12.5px]">{r.mrn}</span> : <span className="text-muted">{r.reason}</span>}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </div>
  )
}

function Checks({ r, compact }: { r: Registration; compact?: boolean }) {
  const n = [r.checks.phone, r.checks.email, r.checks.nhid === 'matched', r.checks.id === 'verified', r.checks.consent].filter(Boolean).length
  if (compact) return <span className={cn('text-[12px] tabular-nums font-medium', n === 5 ? 'text-emerald-700' : 'text-muted')}>{n}/5</span>
  return null
}

function CheckRow({ ok, warn, icon, label, detail }: { ok: boolean; warn?: boolean; icon: React.ReactNode; label: string; detail: string }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <span className="size-8 rounded-lg bg-stone-100 text-ink/70 grid place-items-center [&>svg]:size-4 shrink-0">{icon}</span>
      <div className="flex-1 min-w-0"><div className="text-[13.5px] font-medium">{label}</div><div className="text-[12.5px] text-muted">{detail}</div></div>
      {ok ? <CheckCircle2 className="size-5 text-emerald-600 shrink-0" /> : warn ? <AlertTriangle className="size-5 text-amber-600 shrink-0" /> : <span className="size-5 grid place-items-center shrink-0"><span className="size-2 rounded-full bg-stone-300" /></span>}
    </div>
  )
}

function Detail({ r, canApprove, role }: { r: Registration; canApprove: boolean; role: string | null }) {
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const [modal, setModal] = useState<null | 'reject' | 'info'>(null)
  const approve = async () => {
    setBusy('approve')
    try { const x = await decideRegistration(r.id, 'approved', role); toast.success(`${x.name.split(' ')[0]} approved · ${x.mrn} created · welcome SMS sent`) }
    catch (e) { toast.error(e instanceof NotNurseError ? e.message : 'Could not approve') }
    finally { setBusy(null) }
  }
  return (
    <Card className="p-5 md:p-6">
      <div className="flex flex-wrap items-start gap-4">
        <Avatar name={r.name} size={52} />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-[19px] font-semibold tracking-tight">{r.name}</h2><Badge tone="warning" dot>Pending approval</Badge></div>
          <div className="mt-1 text-[13px] text-muted">{r.age} y · {r.sex === 'F' ? 'Female' : 'Male'} · {r.city} · {r.id} · submitted {ago(r.submittedAt)} via {r.channel}</div>
        </div>
      </div>

      {r.duplicate && (
        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="flex flex-wrap items-center gap-2"><Copy className="size-4 text-amber-700" /><span className="text-[13.5px] font-semibold text-amber-900">Possible duplicate of {r.duplicate.mrn} · {r.duplicate.name}</span><span className="ml-auto flex items-center gap-2"><AIBadge>Duplicate check</AIBadge><Confidence value={r.duplicate.score} /></span></div>
          <p className="mt-1 text-[13px] text-amber-900/90 pl-6">{r.duplicate.reason}. Approving would create a second record for the same person.</p>
          <div className="mt-3 pl-6"><Button size="sm" variant="secondary" loading={busy === 'merge'} disabled={!canApprove} onClick={async () => { setBusy('merge'); await mergeDuplicate(r.id); setBusy(null); toast.success(`Linked to ${r.duplicate!.mrn} · patient can sign in to their existing record`) }}>Link to existing record</Button></div>
        </div>
      )}

      <div className="mt-5 grid md:grid-cols-2 gap-x-8 divide-y md:divide-y-0 divide-line">
        <div className="divide-y divide-line">
          <CheckRow ok={r.checks.phone} icon={<Phone />} label="Mobile number" detail={`${r.phone} · ${r.checks.phone ? 'verified by OTP' : 'not verified'}`} />
          <CheckRow ok={r.checks.email} icon={<Mail />} label="Email" detail={r.email ? `${r.email} · ${r.checks.email ? 'verified' : 'not verified'}` : 'Not provided'} />
          <CheckRow ok={r.checks.consent} icon={<FileSignature />} label="Terms and consent" detail={r.checks.consent ? 'eSigned · terms v3.2 · privacy notice v2.8 · telemedicine' : 'Not signed'} />
        </div>
        <div className="divide-y divide-line">
          <CheckRow ok={r.checks.nhid === 'matched'} warn={r.checks.nhid === 'mismatch'} icon={<Fingerprint />} label="National Health ID" detail={r.checks.nhid === 'matched' ? 'Matched to the national register' : r.checks.nhid === 'mismatch' ? 'Name differs from the national register' : 'Not provided'} />
          <CheckRow ok={r.checks.id === 'verified'} warn={r.checks.id === 'uploaded'} icon={<IdCard />} label="Identity document" detail={`${r.idDoc} · ${r.checks.id === 'verified' ? 'verified automatically' : r.checks.id === 'uploaded' ? 'uploaded, check the photo' : 'missing'}`} />
          {r.dependents ? <CheckRow ok icon={<Users />} label="Dependents" detail={`${r.dependents} dependent added · approved with this account`} /> : <CheckRow ok icon={<ShieldCheck />} label="Risk screen" detail="No watch-list or fraud signals" />}
        </div>
      </div>
      {r.note && <p className="mt-4 text-[13px] text-ink/80 rounded-xl bg-stone-50 border border-line px-4 py-3">{r.note}</p>}
      {r.status === 'info-requested' && <p className="mt-4 text-[13px] text-sky-900 rounded-xl bg-sky-50 border border-sky-200 px-4 py-3 flex items-center gap-2"><Clock className="size-4" />Waiting for the applicant: {r.reason}</p>}

      <div className="mt-6 pt-5 border-t border-line flex flex-wrap items-center gap-2">
        <span className="mr-auto text-[12.5px] text-muted flex items-center gap-1.5">{canApprove ? <><BadgeCheck className="size-4 text-brand" />Approving as Grace Thomas, RN</> : <><Lock className="size-3.5" />Nurse role required to approve</>}</span>
        <Button variant="ghost" icon={<X className="size-4" />} onClick={() => setModal('reject')}>Reject</Button>
        <Button variant="secondary" onClick={() => setModal('info')}>Request information</Button>
        <Button loading={busy === 'approve'} icon={<Check className="size-4" />} onClick={approve} disabled={!canApprove || !!r.duplicate}>Approve account</Button>
      </div>
      <ReasonModal open={modal !== null} kind={modal ?? 'reject'} onClose={() => setModal(null)} onSubmit={async (reason) => {
        await decideRegistration(r.id, modal === 'reject' ? 'rejected' : 'info-requested', role, reason)
        toast.info(modal === 'reject' ? `Registration rejected · ${r.name.split(' ')[0]} notified by SMS` : 'Request sent to the applicant by SMS and email')
        setModal(null)
      }} />
    </Card>
  )
}

function ReasonModal({ open, kind, onClose, onSubmit }: { open: boolean; kind: 'reject' | 'info'; onClose: () => void; onSubmit: (r: string) => Promise<void> }) {
  const opts = kind === 'reject' ? ['Test or spam registration', 'Identity could not be verified', 'Duplicate account', 'Outside our service area'] : ['Please upload a clearer photo of your ID', 'Please confirm your Health ID name', 'Please verify your email address']
  const [reason, setReason] = useState(opts[0])
  const [extra, setExtra] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onClose} size="sm" title={kind === 'reject' ? 'Reject registration' : 'Request information'} subtitle="The applicant is told by SMS and email."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant={kind === 'reject' ? 'danger' : 'primary'} loading={busy} onClick={async () => { setBusy(true); await onSubmit(extra ? `${reason} — ${extra}` : reason); setBusy(false) }}>{kind === 'reject' ? 'Reject' : 'Send request'}</Button></>}>
      <div className="space-y-3">
        <Field label="Reason"><Select value={reason} onChange={(e) => setReason(e.target.value)}>{opts.map((o) => <option key={o}>{o}</option>)}</Select></Field>
        <Field label="Message (optional)"><Textarea value={extra} onChange={(e) => setExtra(e.target.value)} className="min-h-[70px]" /></Field>
      </div>
    </Modal>
  )
}
