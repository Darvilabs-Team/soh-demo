import { useMemo, useState } from 'react'
import { AlertTriangle, BadgeCheck, Bell, Certificate, CheckCircle2, Eye, FileText, RefreshCw, Search, ShieldCheck, UploadCloud, XCircle } from '../../components/icons'
import { Avatar, Badge, Button, Card, Drawer, EmptyState, Field, Input, Modal, PageHeader, Select, Table, Td, Textarea, Toggle } from '../../components/ui'
import { useToast } from '../../lib/hooks'
import {
  DOC_LABEL, approveProvider, daysUntil, reinstateProvider, renewDoc, sendReminder, setService, suspendProvider, useCredentials, verifyDoc,
  type CredDoc, type CredStatus, type DocState, type ProviderCred,
} from '../../lib/mock/credentials'
import { ago, cn, fmtDate } from '../../lib/utils'
import { FilterStat, Section } from './orders/kit'

type Filter = 'all' | 'pending' | 'expiring' | 'blocked'
const STATUS_TONE: Record<CredStatus, 'success' | 'warning' | 'danger' | 'neutral'> = { approved: 'success', pending: 'warning', suspended: 'danger', expired: 'danger' }
const STATUS_LABEL: Record<CredStatus, string> = { approved: 'Approved', pending: 'Pending review', suspended: 'Suspended', expired: 'Expired' }
const DOC_TONE: Record<DocState, string> = { verified: 'bg-emerald-500', pending: 'bg-stone-300', failed: 'bg-rose-500', expiring: 'bg-amber-500', expired: 'bg-rose-500' }
const nextExpiry = (p: ProviderCred) => p.docs.filter((d) => d.expires).map((d) => d.expires!).sort()[0]
const expiringSoon = (p: ProviderCred) => p.docs.some((d) => d.state === 'expiring')

export default function Credentials() {
  const list = useCredentials()
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const rows = useMemo(() => list
    .filter((p) => filter === 'all' ? true : filter === 'pending' ? p.status === 'pending' : filter === 'expiring' ? expiringSoon(p) : p.status === 'suspended' || p.status === 'expired')
    .filter((p) => !q || (p.name + p.specialty + p.dept).toLowerCase().includes(q.toLowerCase())), [list, filter, q])
  const p = list.find((x) => x.id === open)
  return (
    <div>
      <PageHeader eyebrow="Administration" title="Provider credentials"
        subtitle="Licences, council registration, specialist certificates and identity for every provider. Nobody is listed for booking until verified, and expired credentials switch services off automatically." />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 animate-fade-up">
        <FilterStat label="All providers" value={list.length} active={filter === 'all'} onClick={() => setFilter('all')} />
        <FilterStat label="Pending review" value={list.filter((x) => x.status === 'pending').length} tone="warning" active={filter === 'pending'} onClick={() => setFilter('pending')} />
        <FilterStat label="Expiring in 60 days" value={list.filter(expiringSoon).length} tone="warning" active={filter === 'expiring'} onClick={() => setFilter('expiring')} />
        <FilterStat label="Suspended or expired" value={list.filter((x) => x.status === 'suspended' || x.status === 'expired').length} tone="danger" active={filter === 'blocked'} onClick={() => setFilter('blocked')} />
      </div>
      <Card className="mt-5 overflow-hidden animate-fade-up">
        <div className="px-5 py-3.5 border-b border-line"><Input icon={<Search />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search provider or specialty" className="sm:max-w-xs" /></div>
        {rows.length === 0 ? <EmptyState icon={<Certificate />} title="No providers match" /> : (
          <Table head={['Provider', 'Status', 'Documents', 'Next expiry', 'Listed for booking', '']}>
            {rows.map((x) => {
              const exp = nextExpiry(x)
              const d = daysUntil(exp)
              return (
                <tr key={x.id} onClick={() => setOpen(x.id)} className="cursor-pointer hover:bg-stone-50/70">
                  <Td><div className="flex items-center gap-2.5"><Avatar name={x.name} size={32} /><div className="min-w-0"><div className="text-[13.5px] font-medium truncate">{x.name}</div><div className="text-[12px] text-muted truncate">{x.specialty} · {x.location.replace('Meridian ', '')}</div></div></div></Td>
                  <Td><Badge tone={STATUS_TONE[x.status]} dot>{STATUS_LABEL[x.status]}</Badge></Td>
                  <Td><div className="flex items-center gap-1.5" title={x.docs.map((y) => `${DOC_LABEL[y.kind]}: ${y.state}`).join('\n')}>{x.docs.map((y) => <span key={y.id} className={cn('h-1.5 w-5 rounded-full', DOC_TONE[y.state])} />)}<span className="ml-1.5 text-[12px] text-muted tabular-nums">{x.docs.filter((y) => y.state === 'verified').length}/4</span></div></Td>
                  <Td className={cn('text-[12.5px] tabular-nums whitespace-nowrap', d !== undefined && d < 0 ? 'text-rose-600 font-medium' : d !== undefined && d < 60 ? 'text-amber-700 font-medium' : '')}>{exp ? <>{fmtDate(exp)}<div className="text-[12px] text-muted font-normal">{d! < 0 ? `${-d!} days ago` : `in ${d} days`}</div></> : '—'}</Td>
                  <Td>{x.listed ? <span className="inline-flex items-center gap-1.5 text-[13px] text-emerald-700"><CheckCircle2 className="size-4" />Listed</span> : <span className="text-[13px] text-muted">Hidden</span>}</Td>
                  <Td className="text-right"><span className="text-[12.5px] font-medium text-brand-700">Review</span></Td>
                </tr>
              )
            })}
          </Table>
        )}
      </Card>
      {p && <CredDrawer key={p.id} p={p} onClose={() => setOpen(null)} />}
    </div>
  )
}

function CredDrawer({ p, onClose }: { p: ProviderCred; onClose: () => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const [suspend, setSuspend] = useState(false)
  const [viewDoc, setViewDoc] = useState<CredDoc | null>(null)
  const allVerified = p.docs.every((d) => d.state === 'verified' || d.state === 'expiring')
  const run = async (key: string, fn: () => Promise<unknown>, msg?: string) => { setBusy(key); await fn(); setBusy(null); if (msg) toast.success(msg) }
  return (
    <Drawer open onClose={onClose} width={720}
      title={<span className="flex items-center gap-2.5">{p.name}<Badge tone={STATUS_TONE[p.status]} dot>{STATUS_LABEL[p.status]}</Badge></span>}
      subtitle={`${p.specialty} · ${p.dept} · ${p.location}`}
      footer={<>
        {p.status === 'pending' && <><span className="mr-auto text-[12.5px] text-muted">{allVerified ? 'All documents verified' : `${p.docs.filter((d) => d.state !== 'verified').length} document${p.docs.filter((d) => d.state !== 'verified').length > 1 ? 's' : ''} still to verify`}</span>
          <Button loading={busy === 'approve'} disabled={!allVerified} icon={<BadgeCheck className="size-4" />} onClick={() => run('approve', () => approveProvider(p.id), `${p.name} approved and listed for booking`)}>Approve and list</Button></>}
        {p.status === 'approved' && <Button variant="secondary" onClick={() => setSuspend(true)}>Suspend</Button>}
        {p.status === 'suspended' && <Button loading={busy === 'reinstate'} onClick={() => run('reinstate', () => reinstateProvider(p.id), `${p.name} reinstated`)}>Reinstate</Button>}
      </>}>
      {p.reason && <div className="mb-5 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-[13px] text-rose-900 flex items-start gap-2"><AlertTriangle className="size-4 mt-0.5 shrink-0" />{p.reason}</div>}
      <Section title="Documents">
        <div className="rounded-xl border border-line divide-y divide-line">
          {p.docs.map((d) => {
            const days = daysUntil(d.expires)
            return (
              <div key={d.id} className="p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <span className={cn('size-9 rounded-lg grid place-items-center shrink-0', d.state === 'verified' ? 'bg-emerald-50 text-emerald-700' : d.state === 'failed' || d.state === 'expired' ? 'bg-rose-50 text-rose-600' : d.state === 'expiring' ? 'bg-amber-50 text-amber-700' : 'bg-stone-100 text-muted')}>
                    {d.state === 'verified' ? <ShieldCheck className="size-4.5" /> : d.state === 'failed' || d.state === 'expired' ? <XCircle className="size-4.5" /> : d.state === 'expiring' ? <AlertTriangle className="size-4.5" /> : <FileText className="size-4.5" />}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13.5px] font-medium">{d.label}</div>
                    <div className="text-[12.5px] text-muted">{d.number} · {d.issuer}</div>
                    <div className="mt-1 text-[12px] text-muted tabular-nums">Issued {fmtDate(d.issued)}{d.expires && <> · <span className={cn(days! < 0 ? 'text-rose-600 font-medium' : days! < 60 && 'text-amber-700 font-medium')}>expires {fmtDate(d.expires)} ({days! < 0 ? `${-days!} days ago` : `${days} days`})</span></>}</div>
                    {d.verifiedVia && d.state !== 'expired' && <div className="mt-1 text-[12px] text-emerald-700">Verified via {d.verifiedVia}{d.verifiedAt && ` · ${ago(d.verifiedAt)}`}</div>}
                    {d.note && <p className="mt-2 text-[12.5px] text-rose-900 bg-rose-50 rounded-lg px-3 py-2">{d.note}</p>}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" variant="ghost" icon={<Eye className="size-3.5" />} onClick={() => setViewDoc(d)}>View</Button>
                    {d.state === 'pending' && <Button size="sm" variant="secondary" loading={busy === d.id} icon={<ShieldCheck className="size-3.5" />} onClick={() => run(d.id, async () => { const ok = await verifyDoc(p.id, d.id); toast[ok ? 'success' : 'error'](ok ? `${DOC_LABEL[d.kind]} verified` : 'Verification failed') })}>{d.kind === 'id' ? 'Mark verified' : 'Verify with NMC'}</Button>}
                    {(d.state === 'expiring' || d.state === 'expired' || d.state === 'failed') && <Button size="sm" variant="secondary" loading={busy === d.id} icon={<UploadCloud className="size-3.5" />} onClick={() => run(d.id, () => renewDoc(p.id, d.id), d.state === 'failed' ? 'Updated document verified against the register' : 'Renewed licence verified · valid 3 years')}>{d.state === 'failed' ? 'Upload correction' : 'Upload renewal'}</Button>}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
        {p.docs.some((d) => d.state === 'expiring') && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-[13px] text-amber-900">
            <span className="flex items-center gap-2"><Bell className="size-4" />{p.reminderSentAt ? `Renewal reminder sent ${ago(p.reminderSentAt)}` : 'Renewal reminders go at 60, 30 and 7 days'}</span>
            <Button size="sm" variant="secondary" loading={busy === 'remind'} icon={<RefreshCw className="size-3.5" />} onClick={() => run('remind', () => sendReminder(p.id), `Reminder sent to ${p.name}`)}>Send reminder now</Button>
          </div>
        )}
      </Section>

      <Section title="Services and visibility">
        <div className="rounded-xl border border-line p-4 space-y-3.5">
          <Toggle checked={p.listed} onChange={() => toast.info(p.listed ? 'Suspend the provider to hide them from booking' : 'Approve the provider to list them for booking')} label="Listed in Find a doctor and the public directory" description={p.listed ? 'Patients and the contact centre can book' : 'Hidden until credentials are approved'} />
          {(['video', 'inPerson', 'text', 'prescribe'] as const).map((k) => (
            <Toggle key={k} checked={p.services[k]} onChange={async (v) => { if (p.status !== 'approved') { toast.info('Services can be enabled once the provider is approved'); return } await setService(p.id, k, v); toast.success(`${{ video: 'Video consultations', inPerson: 'In-person visits', text: 'Text consultations', prescribe: 'e-Prescribing' }[k]} ${v ? 'enabled' : 'restricted'}`) }}
              label={{ video: 'Video consultations', inPerson: 'In-person visits', text: 'Text consultations', prescribe: 'e-Prescribing' }[k]} />
          ))}
        </div>
      </Section>

      <Section title="Audit trail">
        <ol className="space-y-2.5">
          {[...p.audit].reverse().map((a, i) => (
            <li key={i} className="flex items-start gap-3 text-[13px]"><span className="mt-1.5 size-1.5 rounded-full bg-stone-400 shrink-0" /><div className="flex-1">{a.text}<div className="text-[12px] text-muted">{a.who} · {fmtDate(a.at)}</div></div></li>
          ))}
        </ol>
      </Section>

      <SuspendModal open={suspend} onClose={() => setSuspend(false)} onConfirm={async (r) => { await suspendProvider(p.id, r); setSuspend(false); toast.info(`${p.name} suspended · hidden from booking, upcoming patients offered another doctor`) }} />
      <Modal open={!!viewDoc} onClose={() => setViewDoc(null)} title={viewDoc?.label ?? ''} subtitle={viewDoc?.file}>
        {viewDoc && <div className="rounded-xl border border-line bg-stone-50 aspect-[1.41] grid place-items-center">
          <div className="w-[78%] rounded-lg bg-surface border border-line shadow-card p-6 text-center">
            <Certificate className="size-8 mx-auto text-brand" />
            <div className="mt-3 text-[11px] uppercase tracking-[0.18em] text-muted">{viewDoc.issuer}</div>
            <div className="mt-2 font-display text-[19px] font-semibold">{p.name}</div>
            <div className="mt-1 text-[13px] text-muted">{viewDoc.label}</div>
            <div className="mt-4 text-[12.5px] font-mono">{viewDoc.number}</div>
            <div className="mt-1 text-[12px] text-muted">Issued {fmtDate(viewDoc.issued)}{viewDoc.expires && ` · valid to ${fmtDate(viewDoc.expires)}`}</div>
          </div>
        </div>}
      </Modal>
    </Drawer>
  )
}

function SuspendModal({ open, onClose, onConfirm }: { open: boolean; onClose: () => void; onConfirm: (r: string) => Promise<void> }) {
  const [r, setR] = useState('Licence under council review')
  const [n, setN] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Suspend provider" subtitle="Hides them from booking and switches off all services. Upcoming patients are offered another doctor."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="danger" loading={busy} onClick={async () => { setBusy(true); await onConfirm(n ? `${r} — ${n}` : r); setBusy(false) }}>Suspend</Button></>}>
      <div className="space-y-3">
        <Field label="Reason"><Select value={r} onChange={(e) => setR(e.target.value)}>{['Licence under council review', 'Credential document expired', 'Internal investigation', 'Extended leave'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
        <Field label="Note"><Textarea value={n} onChange={(e) => setN(e.target.value)} className="min-h-[70px]" /></Field>
      </div>
    </Modal>
  )
}
