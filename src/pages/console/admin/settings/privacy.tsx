import { useState } from 'react'
import { CheckCircle2, Database, FileText, Globe2, Lock, PenLine, ShieldCheck, UserCheck, XCircle } from '../../../../components/icons'
import { Badge, Button, Drawer, Segmented, Select, SkeletonRows, StatusBadge, Table, Td, Textarea, Toggle } from '../../../../components/ui'
import { useAsync, useToast } from '../../../../lib/hooks'
import { cn, fmtDate } from '../../../../lib/utils'
import { getEnv, listDsrs, updateDsr, LANG_NAME, type DSR, type Lang, type Privacy } from '../../../../lib/mock/settings'
import { FieldError, NumberInput, Panel, Row, SectionShell, inRange, useActor, useBrandText, useSettingsForm, type Errors } from './kit'

function validate(d: Privacy): Errors {
  const e: Errors = {}
  d.retention.forEach((r) => {
    if (!Number.isFinite(r.years) || r.years < 0 || r.years > 50) e[`ret.${r.id}`] = '0–50 years'
    else if (r.years < r.legalMinYears) e[`ret.${r.id}`] = `Below the legal minimum of ${r.legalMinYears} years`
  })
  if (!inRange(d.dsr.slaDays, 1, 45)) e['dsr.sla'] = 'Statutory response window is at most 45 days'
  if (!inRange(d.deid.kAnonymity, 2, 50)) e['deid.k'] = 'k must be 2–50'
  if (!inRange(d.deid.smallCell, 1, 50)) e['deid.cell'] = '1–50'
  d.consents.forEach((c) => { if (!c.body.en.trim()) e[`consent.${c.id}`] = 'English text is required' })
  return e
}

const daysLeft = (iso: string) => Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000)

export default function PrivacySection() {
  const form = useSettingsForm('privacy', validate)
  const brandText = useBrandText()
  const [editing, setEditing] = useState<string | null>(null)
  const e = form.errors
  const set = form.set
  return (
    <SectionShell form={form} icon={<ShieldCheck />} title="Privacy, consent & data" subtitle="Retention schedule, recording rules, consent templates, patient data requests and de-identification. Retention changes need a second administrator.">
      {(d) => {
        const c = d.consents.find((x) => x.id === editing)
        return (
          <>
            <Panel id="retention" template="override" title="Data retention schedule" badge={<Badge tone="warning"><UserCheck className="size-3" /> Four-eyes</Badge>}
              hint="How long each record type is kept and what happens after. Values cannot go below the legal minimum for the jurisdiction.">
              <div className="-mx-5 md:-mx-6">
                <Table head={['Record type', 'Legal minimum', 'Keep for', 'Then']}>
                  {d.retention.map((r) => (
                    <tr key={r.id} className={cn(e[`ret.${r.id}`] && 'bg-rose-50/50')}>
                      <Td className="min-w-[240px]"><div className="font-medium">{r.label}</div><div className="text-[12px] text-muted mt-0.5 leading-snug">{r.basis}</div></Td>
                      <Td className="whitespace-nowrap tabular-nums text-muted">{r.legalMinYears ? `${r.legalMinYears} years` : 'None'}</Td>
                      <Td className="min-w-[140px]"><NumberInput value={r.years} onChange={(n) => set((x) => { x.retention.find((y) => y.id === r.id)!.years = n })} suffix="years" min={r.legalMinYears} invalid={!!e[`ret.${r.id}`]} />{e[`ret.${r.id}`] && <FieldError>{e[`ret.${r.id}`]}</FieldError>}</Td>
                      <Td className="min-w-[140px]"><Select value={r.action} onChange={(ev) => set((x) => { x.retention.find((y) => y.id === r.id)!.action = ev.target.value as Privacy['retention'][number]['action'] })} className="h-9"><option value="archive">Archive (cold)</option><option value="anonymise">Anonymise</option><option value="delete">Delete</option></Select></Td>
                    </tr>
                  ))}
                </Table>
              </div>
              <p className="text-[12.5px] text-muted mt-4 flex gap-1.5"><Lock className="size-3.5 mt-0.5 shrink-0" />Records under legal hold or with an open complaint are excluded from deletion automatically. Purge jobs run nightly at 03:00 and produce a certificate of destruction.</p>
            </Panel>

            <Panel id="recording" title="Call recording policy" hint="Video consult recording is off unless both parties agree. Recordings are encrypted with a per-tenant key.">
              <Row label="Allow consult recording" help="When off, the record button is hidden for everyone."><Toggle checked={d.recording.allowed} onChange={(v) => set((x) => { x.recording.allowed = v })} /></Row>
              <Row label="Start recording automatically" help={<>Recommended <b>off</b>. Turning this on needs approval and patients must still consent each time.</>}><Toggle checked={d.recording.defaultOn} onChange={(v) => set((x) => { x.recording.defaultOn = v })} /></Row>
              <Row label="Both parties must consent" help="Patient and clinician each tap “Agree” before recording begins."><Toggle checked={d.recording.bothPartiesConsent} onChange={(v) => set((x) => { x.recording.bothPartiesConsent = v })} /></Row>
              <Row label="Audible announcement" help="Plays “This consultation is being recorded” in the patient's language."><Toggle checked={d.recording.announce} onChange={(v) => set((x) => { x.recording.announce = v })} /></Row>
              <Row label="Patients can request a copy" help="Creates a data access request with the recording attached."><Toggle checked={d.recording.patientCanRequestCopy} onChange={(v) => set((x) => { x.recording.patientCanRequestCopy = v })} /></Row>
              <Row label="Forensic watermark" help="Invisible watermark identifies who downloaded a recording."><Toggle checked={d.recording.watermark} onChange={(v) => set((x) => { x.recording.watermark = v })} /></Row>
            </Panel>

            <Panel id="consents" title="Consent templates" hint="Versioned consent texts shown to patients. Publishing a new version can require existing patients to consent again.">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {d.consents.map((t) => {
                  const missing = (['en', 'ne', 'hi'] as Lang[]).filter((l) => !t.body[l]?.trim())
                  return (
                    <div key={t.id} className={cn('rounded-2xl border p-4 flex flex-col', e[`consent.${t.id}`] ? 'border-rose-300' : 'border-line')}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0"><div className="font-medium text-[14px] flex items-center gap-2"><FileText className="size-4 text-brand shrink-0" /><span className="truncate">{t.name}</span></div><div className="text-[12.5px] text-muted mt-1">{t.purpose}</div></div>
                        <span className="font-mono text-[11.5px] px-1.5 py-0.5 rounded-md bg-stone-100 shrink-0">{t.version}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-3">
                        {(['en', 'ne', 'hi'] as Lang[]).map((l) => <Badge key={l} tone={t.body[l]?.trim() ? 'success' : 'neutral'}>{t.body[l]?.trim() ? <CheckCircle2 className="size-3" /> : <XCircle className="size-3" />}{LANG_NAME[l]}</Badge>)}
                      </div>
                      <div className="text-[12px] text-muted mt-3 flex-1">{t.requiredFor} · updated {fmtDate(t.updated)}{missing.length > 0 && <span className="text-amber-700"> · {missing.length} translation{missing.length > 1 ? 's' : ''} missing — patients see English</span>}</div>
                      {e[`consent.${t.id}`] && <FieldError>{e[`consent.${t.id}`]}</FieldError>}
                      <div className="mt-3"><Button size="sm" variant="secondary" icon={<PenLine className="size-3.5" />} onClick={() => setEditing(t.id)}>Edit & version</Button></div>
                    </div>
                  )
                })}
              </div>
            </Panel>

            <DsrPanel d={d} set={set} e={e} />

            <Panel id="deid" template="locked" title="De-identification for analytics" hint="Applied to every dataset that leaves the clinical record — dashboards, research extracts and the sandbox.">
              <Row label="De-identify analytics datasets"><Toggle checked={d.deid.enabled} onChange={(v) => set((x) => { x.deid.enabled = v })} /></Row>
              <div className={cn(!d.deid.enabled && 'opacity-50 pointer-events-none')}>
                <Row label="Method" help="Safe Harbor removes 18 identifier types. Expert determination keeps more detail under a documented risk assessment.">
                  <Segmented value={d.deid.method} onChange={(v) => set((x) => { x.deid.method = v })} options={[{ id: 'safe-harbor', label: 'Safe Harbor' }, { id: 'expert', label: 'Expert determination' }]} />
                </Row>
                <Row label="k-anonymity" help="Every record is indistinguishable from at least k−1 others on quasi-identifiers (age band, sex, district)." error={e['deid.k']}><NumberInput value={d.deid.kAnonymity} onChange={(n) => set((x) => { x.deid.kAnonymity = n })} prefix="k =" invalid={!!e['deid.k']} /></Row>
                <Row label="Suppress small cells below" help="Counts under this number show as “<n” in reports." error={e['deid.cell']}><NumberInput value={d.deid.smallCell} onChange={(n) => set((x) => { x.deid.smallCell = n })} suffix="patients" invalid={!!e['deid.cell']} /></Row>
                <Row label="Shift dates per patient" help="Random ±30-day offset, consistent within a patient so intervals are preserved."><Toggle checked={d.deid.dateShift} onChange={(v) => set((x) => { x.deid.dateShift = v })} /></Row>
                <Row label="Scrub free text" help="Names, phone numbers and addresses removed from notes with an NER model, then sampled by a human monthly."><Toggle checked={d.deid.freeTextScrub} onChange={(v) => set((x) => { x.deid.freeTextScrub = v })} /></Row>
              </div>
            </Panel>

            <Residency />

            <Drawer open={!!c} onClose={() => setEditing(null)} width={640} title={c ? c.name : ''} subtitle={c ? `Current ${c.version} · ${c.requiredFor}` : ''}
              footer={<Button onClick={() => setEditing(null)}>Done</Button>}>
              {c && <ConsentEditor key={c.id} c={c} brandText={brandText} onChange={(next) => set((x) => { const i = x.consents.findIndex((y) => y.id === c.id); x.consents[i] = next })} />}
            </Drawer>
          </>
        )
      }}
    </SectionShell>
  )
}

function bump(v: string, major: boolean) {
  const m = v.match(/^v(\d+)\.(\d+)$/)
  if (!m) return 'v1.0'
  return major ? `v${Number(m[1]) + 1}.0` : `v${m[1]}.${Number(m[2]) + 1}`
}

function ConsentEditor({ c, onChange, brandText }: { c: Privacy['consents'][number]; onChange: (c: Privacy['consents'][number]) => void; brandText: (s: string) => string }) {
  const [lang, setLang] = useState<Lang>('en')
  const [orig] = useState(c)
  const changed = JSON.stringify(orig.body) !== JSON.stringify(c.body)
  const major = c.reconsentOnChange
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented value={lang} onChange={setLang} options={(['en', 'ne', 'hi'] as Lang[]).map((l) => ({ id: l, label: LANG_NAME[l] }))} />
        <span className="text-[12.5px] text-muted">{c.body[lang]?.length ?? 0} characters</span>
      </div>
      <label className="block">
        <span className="block text-[13px] font-medium text-ink/80 mb-1.5">Consent text ({LANG_NAME[lang]})</span>
        <Textarea value={c.body[lang] ?? ''} onChange={(ev) => { const body = { ...c.body, [lang]: ev.target.value }; const languages = (['en', 'ne', 'hi'] as Lang[]).filter((l) => body[l]?.trim()); onChange({ ...c, body, languages, version: changed || JSON.stringify(orig.body) !== JSON.stringify(body) ? bump(orig.version, major) : orig.version, updated: new Date().toISOString() }) }} className="min-h-[160px]" lang={lang} placeholder={lang === 'en' ? 'English text is required' : 'Leave empty to show English to patients using this language'} />
        <span className="block text-[12px] text-muted mt-1">Variables: <span className="font-mono">{'{{hospital.name}}'}</span>, <span className="font-mono">{'{{patient.first_name}}'}</span></span>
      </label>
      <Toggle checked={c.reconsentOnChange} onChange={(v) => onChange({ ...c, reconsentOnChange: v, version: changed ? bump(orig.version, v) : orig.version })} label="Material change — ask existing patients to consent again" description="Major version. Patients see the new text at their next visit and cannot proceed until they respond." />
      {changed && <div className="rounded-2xl bg-brand-50/60 border border-brand-200 px-4 py-3 text-[13px]">Will publish as <b className="font-mono">{c.version}</b> when you save this section. {orig.version} stays on record for patients who signed it.</div>}
      <div>
        <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-2">Patient preview</div>
        <div className="rounded-3xl border border-line bg-canvas p-4">
          <div className="rounded-2xl bg-surface shadow-card p-5 max-w-sm mx-auto">
            <div className="font-semibold">{c.name}</div>
            <p className="text-[13px] text-ink/80 mt-2 leading-relaxed whitespace-pre-wrap" lang={lang}>{brandText(c.body[lang]?.trim() ? c.body[lang] : c.body.en)}</p>
            <div className="mt-4 grid grid-cols-2 gap-2"><span className="h-9 rounded-xl border border-line grid place-items-center text-[13px]">Not now</span><span className="h-9 rounded-xl bg-brand text-white grid place-items-center text-[13px] font-medium">I agree</span></div>
            <div className="text-[11px] text-muted mt-3 text-center">{c.version} · {LANG_NAME[lang]}</div>
          </div>
        </div>
      </div>
    </div>
  )
}

function DsrPanel({ d, set, e }: { d: Privacy; set: (fn: (x: Privacy) => void) => void; e: Errors }) {
  const toast = useToast()
  const actor = useActor()
  const { data, loading, setData } = useAsync(listDsrs, [])
  const [open, setOpen] = useState<DSR | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [rejectNote, setRejectNote] = useState('')
  const act = async (id: string, patch: Partial<DSR>, msg: string) => {
    setBusy(msg)
    try {
      const r = await updateDsr(id, patch)
      setData((list) => list?.map((x) => (x.id === id ? r : x)))
      setOpen(r)
      toast.success(msg)
    } finally { setBusy(null) }
  }
  const openCount = data?.filter((x) => x.status === 'new' || x.status === 'in-progress').length ?? 0
  return (
    <Panel id="dsr" title="Patient data requests" badge={openCount ? <Badge tone="info">{openCount} open</Badge> : undefined} hint="Access, export, correction and erasure requests from patients. The clock starts when the request is received.">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
        <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">Response SLA</span><NumberInput value={d.dsr.slaDays} onChange={(n) => set((x) => { x.dsr.slaDays = n })} suffix="days" invalid={!!e['dsr.sla']} />{e['dsr.sla'] && <FieldError>{e['dsr.sla']}</FieldError>}</label>
        <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">Identity verification</span><Select value={d.dsr.verifyIdentity} onChange={(ev) => set((x) => { x.dsr.verifyIdentity = ev.target.value as Privacy['dsr']['verifyIdentity'] })}><option value="otp">Phone OTP</option><option value="otp-and-id">OTP + government ID</option><option value="in-person">In person at records desk</option></Select></label>
        <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">Export format</span><Select value={d.dsr.autoExportFormat} onChange={(ev) => set((x) => { x.dsr.autoExportFormat = ev.target.value as Privacy['dsr']['autoExportFormat'] })}><option value="fhir">FHIR R4 bundle</option><option value="pdf">PDF record pack</option><option value="both">FHIR + PDF</option></Select></label>
      </div>
      <div className="-mx-5 md:-mx-6 border-t border-line">
        {loading || !data ? <SkeletonRows rows={4} /> : (
          <Table head={['Request', 'Patient', 'Type', 'Due', 'Status', 'Assignee', '']}>
            {data.map((r) => {
              const left = daysLeft(r.due)
              const closed = r.status === 'completed' || r.status === 'rejected'
              return (
                <tr key={r.id} className="hover:bg-stone-50/60">
                  <Td className="font-mono text-[12.5px] whitespace-nowrap">{r.id}</Td>
                  <Td className="whitespace-nowrap"><div className="font-medium">{r.patient}</div><div className="text-[12px] text-muted">{r.mrn}</div></Td>
                  <Td><Badge tone={r.type === 'Erasure' ? 'danger' : r.type === 'Correction' ? 'warning' : 'info'}>{r.type}</Badge></Td>
                  <Td className="whitespace-nowrap tabular-nums">{closed ? <span className="text-muted">{fmtDate(r.due)}</span> : left < 0 ? <span className="text-rose-600 font-medium">{-left} d overdue</span> : <span className={cn(left <= 5 && 'text-amber-700 font-medium')}>{left} d left</span>}</Td>
                  <Td><StatusBadge status={r.status === 'new' ? 'requested' : r.status} /></Td>
                  <Td className="whitespace-nowrap text-muted">{r.assignee}</Td>
                  <Td><Button size="sm" variant="ghost" onClick={() => { setRejectNote(''); setOpen(r) }}>Open</Button></Td>
                </tr>
              )
            })}
          </Table>
        )}
      </div>
      <Drawer open={!!open} onClose={() => setOpen(null)} title={open ? `${open.id} · ${open.type} request` : ''} subtitle={open ? `${open.patient} · ${open.mrn} · via ${open.channel}` : ''}
        footer={open && (open.status === 'new' || open.status === 'in-progress') ? <>
          {open.status === 'new' && <Button variant="secondary" loading={busy === 'Assigned to you'} onClick={() => act(open.id, { assignee: actor, status: 'in-progress' }, 'Assigned to you')}>Assign to me</Button>}
          <Button loading={busy === 'Request completed — patient notified'} icon={<CheckCircle2 className="size-4" />} onClick={() => act(open.id, { status: 'completed' }, 'Request completed — patient notified')}>{open.type === 'Export' || open.type === 'Access' ? 'Generate & send pack' : open.type === 'Correction' ? 'Apply correction' : 'Complete erasure'}</Button>
        </> : undefined}>
        {open && (
          <div className="space-y-5 text-[13.5px]">
            <div className="grid grid-cols-2 gap-3">
              {[['Received', fmtDate(open.received)], ['Due', fmtDate(open.due)], ['Status', <StatusBadge key="s" status={open.status === 'new' ? 'requested' : open.status} />], ['Assignee', open.assignee]].map(([k, v]) => (
                <div key={String(k)} className="rounded-xl bg-stone-50 border border-line p-3"><div className="text-[12px] text-muted">{k}</div><div className="font-medium mt-0.5">{v}</div></div>
              ))}
            </div>
            <div><div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-1.5">Request</div><p className="leading-relaxed">{open.detail}</p></div>
            {open.type === 'Erasure' && (open.status === 'new' || open.status === 'in-progress') && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-[13px] text-amber-900">Clinical records inside the retention period cannot be erased. Completing will close the portal account, remove marketing preferences and mark the record “restricted processing”.</div>
            )}
            <ol className="space-y-2">
              {['Identity verified (' + (open.channel === 'Patient portal' ? 'portal OTP + ID' : 'records desk') + ')', 'Scope confirmed with patient', open.type === 'Correction' ? 'Treating clinician review' : 'Records compiled', 'Response sent & logged'].map((s, i) => {
                const done = open.status === 'completed' ? true : open.status === 'in-progress' ? i < 2 : i < 1
                return <li key={s} className="flex items-center gap-2.5">{done ? <CheckCircle2 className="size-4 text-emerald-600" /> : <span className="size-4 rounded-full border-2 border-stone-300" />}<span className={cn(!done && 'text-muted')}>{s}</span></li>
              })}
            </ol>
            {(open.status === 'new' || open.status === 'in-progress') && (
              <div className="rounded-2xl border border-line p-4">
                <div className="font-medium mb-2">Reject request</div>
                <Textarea value={rejectNote} onChange={(ev) => setRejectNote(ev.target.value)} className="min-h-[70px]" placeholder="Reason sent to the patient, e.g. records within statutory retention period" />
                <Button size="sm" variant="danger" className="mt-2" disabled={rejectNote.trim().length < 10} loading={busy === 'Request rejected — patient notified with reason'} onClick={() => act(open.id, { status: 'rejected', detail: `${open.detail} Rejected: ${rejectNote.trim()}` }, 'Request rejected — patient notified with reason')}>Reject with reason</Button>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </Panel>
  )
}

function Residency() {
  const { data } = useAsync(getEnv, [])
  return (
    <Panel id="residency" template="locked" title="Data residency" badge={<Badge><Lock className="size-3" /> Read-only</Badge>} hint="Set by your contract. Changing region is a migration project agreed with Second Option Health.">
      {!data ? <SkeletonRows rows={2} /> : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[13.5px]">
          <div className="rounded-2xl border border-line p-4"><Globe2 className="size-4 text-brand" /><div className="text-[12px] text-muted mt-2">Region</div><div className="font-medium mt-0.5">{data.production.region}</div></div>
          <div className="rounded-2xl border border-line p-4"><Database className="size-4 text-brand" /><div className="text-[12px] text-muted mt-2">Residency</div><div className="mt-0.5">{data.production.dataResidency}</div></div>
          <div className="rounded-2xl border border-line p-4"><ShieldCheck className="size-4 text-brand" /><div className="text-[12px] text-muted mt-2">Backups & encryption</div><div className="mt-0.5">{data.production.backups} · AES-256 at rest with per-tenant KMS key · TLS 1.3 in transit</div></div>
        </div>
      )}
    </Panel>
  )
}
