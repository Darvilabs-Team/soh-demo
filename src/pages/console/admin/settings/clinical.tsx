import { useState } from 'react'
import { ArrowRight, FileSignature, RefreshCw } from '../../../../components/icons'
import { Link } from 'react-router-dom'
import { Badge, Button, Checkbox, Select, Table, Td, Toggle } from '../../../../components/ui'
import { useToast } from '../../../../lib/hooks'
import { ago, sleep } from '../../../../lib/utils'
import type { Clinical } from '../../../../lib/mock/settings'
import { NumberInput, Panel, Row, SectionShell, inRange, useSettingsForm, type Errors } from './kit'

const TEMPLATE_OPTIONS: Record<string, string[]> = {
  Cardiology: ['Cardiology follow-up (HF)', 'Cardiology new patient', 'Post-PCI review', 'General SOAP'],
  Endocrinology: ['Diabetes review', 'Thyroid clinic', 'General SOAP'],
  'Internal Medicine': ['General SOAP', 'Chronic disease review', 'Pre-operative assessment'],
  Pediatrics: ['Paediatric well-child', 'Paediatric acute visit', 'General SOAP'],
  Dermatology: ['Dermatology lesion review', 'Teledermatology (photo)', 'General SOAP'],
  Orthopedics: ['Orthopaedic post-op', 'Fracture clinic', 'General SOAP'],
  'Obstetrics & Gynecology': ['Antenatal visit', 'Postnatal review', 'Gynaecology consult'],
  Psychiatry: ['Psychiatric follow-up (restricted)', 'Psychiatric intake (restricted)'],
}

function validate(d: Clinical): Errors {
  const e: Errors = {}
  if (!inRange(d.cosign.windowHours, 1, 72)) e['cosign.window'] = '1–72 hours'
  if (!inRange(d.addendum.lockAfterHours, 0, 168)) e['add.lock'] = '0–168 hours'
  if (!inRange(d.addendum.lateEntryHours, 1, 720)) e['add.late'] = '1–720 hours'
  else if (d.addendum.lateEntryHours < d.addendum.lockAfterHours) e['add.late'] = 'Must be at least the lock period'
  if (!inRange(d.erx.maxDaysSupply, 1, 180)) e['erx.max'] = '1–180 days'
  if (!inRange(d.erx.controlledMaxDays, 1, 30)) e['erx.ctl'] = '1–30 days'
  else if (d.erx.controlledMaxDays > d.erx.maxDaysSupply) e['erx.ctl'] = 'Cannot exceed the general maximum'
  if (d.labs.criticalCallback && !inRange(d.labs.criticalCallbackMin, 5, 120)) e['labs.cb'] = '5–120 minutes'
  if (!d.required.find((r) => r.id === 'dx')?.on && d.coding.requirePrimaryDx) e['req.dx'] = 'Primary diagnosis is required for coding — keep “At least one diagnosis” on'
  return e
}

export default function ClinicalSection() {
  const form = useSettingsForm('clinical', validate)
  const toast = useToast()
  const [syncing, setSyncing] = useState(false)
  const e = form.errors
  const set = form.set
  return (
    <SectionShell form={form} icon={<FileSignature />} title="Clinical documentation" subtitle="What a note needs before it can be signed, who must co-sign, how signed notes change, e-prescribing safeguards and the code sets in use.">
      {(d) => (
        <>
          <Panel id="templates" title="Default note template per specialty" hint="Used when a provider starts a note or the AI scribe drafts one. Templates are designed in Scribe studio."
            action={<Link to="/app/scribe" className="text-[13px] font-medium text-brand inline-flex items-center gap-1 hover:underline">Open Scribe studio <ArrowRight className="size-3.5" /></Link>}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
              {d.defaultTemplates.map((t) => (
                <label key={t.id} className="block">
                  <span className="block text-[13px] font-medium text-ink/80 mb-1.5">{t.specialty}</span>
                  <Select value={t.template} onChange={(ev) => set((x) => { x.defaultTemplates.find((y) => y.id === t.id)!.template = ev.target.value })}>{(TEMPLATE_OPTIONS[t.specialty] ?? ['General SOAP']).map((o) => <option key={o}>{o}</option>)}</Select>
                </label>
              ))}
            </div>
          </Panel>

          <Panel id="required" template="override" title="Required before signing" hint="Sign is disabled until these are complete. The note shows a checklist so nothing is a surprise.">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {d.required.map((r) => <div key={r.id} className="rounded-xl border border-line px-3.5 py-2.5"><Checkbox checked={r.on} onChange={(v) => set((x) => { x.required.find((y) => y.id === r.id)!.on = v })} label={r.label} /></div>)}
            </div>
            {e['req.dx'] && <p className="mt-3 text-[12.5px] text-rose-600" data-invalid="true">{e['req.dx']}</p>}
          </Panel>

          <Panel id="cosign" title="Co-signature" hint="Residents and interns document; a consultant countersigns. Unsigned items are visible to the department head.">
            <Row label="Residents require co-signature"><Toggle checked={d.cosign.residents} onChange={(v) => set((x) => { x.cosign.residents = v })} /></Row>
            <Row label="Applies to" help="Prescriptions by residents are held until co-signed, except STAT doses.">
              <div className="flex flex-wrap gap-4"><Checkbox checked={d.cosign.notes} onChange={(v) => set((x) => { x.cosign.notes = v })} label="Notes" /><Checkbox checked={d.cosign.prescriptions} onChange={(v) => set((x) => { x.cosign.prescriptions = v })} label="Prescriptions" /><Checkbox checked={d.cosign.discharge} onChange={(v) => set((x) => { x.cosign.discharge = v })} label="Discharge summaries" /></div>
            </Row>
            <Row label="Co-sign within" error={e['cosign.window']}><NumberInput value={d.cosign.windowHours} onChange={(n) => set((x) => { x.cosign.windowHours = n })} suffix="hours" invalid={!!e['cosign.window']} /></Row>
            <Row label="Escalate overdue co-signs to head of department"><Toggle checked={d.cosign.escalateToHod} onChange={(v) => set((x) => { x.cosign.escalateToHod = v })} /></Row>
          </Panel>

          <Panel id="addendum" template="locked" title="Signed notes & addenda" hint="Signed notes are never edited in place. Changes are addenda with author, time and reason; the original stays visible.">
            <Row label="Author can amend without addendum for" help="Short grace window for typos. 0 = locked on signing." error={e['add.lock']}><NumberInput value={d.addendum.lockAfterHours} onChange={(n) => set((x) => { x.addendum.lockAfterHours = n })} suffix="hours" invalid={!!e['add.lock']} /></Row>
            <Row label="Reason required for addenda"><Toggle checked={d.addendum.requireReason} onChange={(v) => set((x) => { x.addendum.requireReason = v })} /></Row>
            <Row label="Show original alongside addendum"><Toggle checked={d.addendum.showOriginal} onChange={(v) => set((x) => { x.addendum.showOriginal = v })} /></Row>
            <Row label="Label as “late entry” after" error={e['add.late']}><NumberInput value={d.addendum.lateEntryHours} onChange={(n) => set((x) => { x.addendum.lateEntryHours = n })} suffix="hours" invalid={!!e['add.late']} /></Row>
          </Panel>

          <Panel id="erx" title="E-prescribing" hint="Safety rules applied at the moment of signing a prescription.">
            <Row label="Controlled drugs need re-authentication" help="Narcotics and psychotropics (Schedule I–III, Narcotic Drugs Control Act) require a fresh passkey or authenticator code. Turning this off needs a second admin."><Toggle checked={d.erx.controlledReauth} onChange={(v) => set((x) => { x.erx.controlledReauth = v })} /></Row>
            <Row label="Maximum days supply" error={e['erx.max']}><NumberInput value={d.erx.maxDaysSupply} onChange={(n) => set((x) => { x.erx.maxDaysSupply = n })} suffix="days" invalid={!!e['erx.max']} /></Row>
            <Row label="Controlled drugs maximum" error={e['erx.ctl']}><NumberInput value={d.erx.controlledMaxDays} onChange={(n) => set((x) => { x.erx.controlledMaxDays = n })} suffix="days" invalid={!!e['erx.ctl']} /></Row>
            <Row label="Drug interaction checking">
              <Select value={d.erx.interactions} onChange={(ev) => set((x) => { x.erx.interactions = ev.target.value as Clinical['erx']['interactions'] })}><option value="block-severe">Block contraindicated, warn on others</option><option value="warn-severe">Warn on severe only</option><option value="warn-all">Warn on all interactions</option></Select>
            </Row>
            <Row label="Allergy hard stop" help="Cannot sign when the drug class matches a recorded allergy, unless overridden with a reason."><Toggle checked={d.erx.allergyHardStop} onChange={(v) => set((x) => { x.erx.allergyHardStop = v })} /></Row>
            <Row label="Allow generic substitution by pharmacy"><Toggle checked={d.erx.genericSubstitution} onChange={(v) => set((x) => { x.erx.genericSubstitution = v })} /></Row>
          </Panel>

          <Panel id="formulary" template="override" title="Formulary & code sets">
            <Row label="Drug formulary source" help={<>Last synced {ago(d.formulary.lastSync)} · 1,284 products · 412 generics</>}>
              <div className="space-y-2">
                <Select value={d.formulary.source} onChange={(ev) => set((x) => { x.formulary.source = ev.target.value })}>
                  {['Nepal National List of Essential Medicines 2021 + hospital formulary', 'India NLEM 2022 + hospital formulary', 'Hospital formulary only', 'CIMS India drug database'].map((o) => <option key={o}>{o}</option>)}
                </Select>
                <Button size="sm" variant="secondary" loading={syncing} icon={<RefreshCw className="size-3.5" />} onClick={async () => { setSyncing(true); await sleep(1400); form.applyServer((x) => { x.formulary.lastSync = new Date().toISOString() }); setSyncing(false); toast.success('Formulary synced — 3 price updates, 1 new product') }}>Sync now</Button>
              </div>
            </Row>
            <Row label="Restrict to hospital formulary" help="Off-formulary drugs need a pharmacy override."><Toggle checked={d.formulary.hospitalOnly} onChange={(v) => set((x) => { x.formulary.hospitalOnly = v })} /></Row>
            <Row label="Diagnosis code set" help="ICD-11 is available for pilot sites; claims to HIB still need ICD-10.">
              <Select value={d.coding.icd} onChange={(ev) => set((x) => { x.coding.icd = ev.target.value })}>{['ICD-10 (WHO 2019)', 'ICD-10-CM 2026', 'ICD-11 MMS 2025-01'].map((o) => <option key={o}>{o}</option>)}</Select>
            </Row>
            <Row label="Procedure code set">
              <Select value={d.coding.procedure} onChange={(ev) => set((x) => { x.coding.procedure = ev.target.value })}>{['Health Insurance Board package codes', 'CPT 2026 (AMA licence)', 'India NHA HBP 2.2', 'Hospital tariff codes'].map((o) => <option key={o}>{o}</option>)}</Select>
            </Row>
            <Row label="Suggest codes when signing" help={<>AI coding suggestions — see <Link to="?section=ai&focus=features" className="text-brand hover:underline">AI controls</Link>.</>}><Toggle checked={d.coding.suggestOnSign} onChange={(v) => set((x) => { x.coding.suggestOnSign = v })} /></Row>
            <Row label="Require a primary diagnosis"><Toggle checked={d.coding.requirePrimaryDx} onChange={(v) => set((x) => { x.coding.requirePrimaryDx = v })} /></Row>
          </Panel>

          <Panel id="labs" title="Laboratory reference ranges" hint="Used to flag results in the chart, smart reports and RPM.">
            <Row label="Reference range source">
              <Select value={d.labs.source} onChange={(ev) => set((x) => { x.labs.source = ev.target.value })}>{['In-house LIS (age & sex specific)', 'CLSI EP28 defaults', 'Per performing lab (from HL7 OBX-7)'].map((o) => <option key={o}>{o}</option>)}</Select>
            </Row>
            <Row label="Use age & sex specific ranges"><Toggle checked={d.labs.ageSex} onChange={(v) => set((x) => { x.labs.ageSex = v })} /></Row>
            <Row label="Critical value callback" help="Lab must phone the clinician and document read-back." error={e['labs.cb']}>
              <div className="flex items-center gap-3"><Toggle checked={d.labs.criticalCallback} onChange={(v) => set((x) => { x.labs.criticalCallback = v })} />{d.labs.criticalCallback && <NumberInput className="flex-1" value={d.labs.criticalCallbackMin} onChange={(n) => set((x) => { x.labs.criticalCallbackMin = n })} prefix="within" suffix="min" invalid={!!e['labs.cb']} />}</div>
            </Row>
            <div className="mt-3 -mx-5 md:-mx-6">
              <Table head={['Analyte', 'Adult male', 'Adult female', 'Critical']}>
                {[['Potassium', '3.5–5.1 mmol/L', '3.5–5.1 mmol/L', '<2.8 or >6.2'], ['Haemoglobin', '13.5–17.5 g/dL', '12.0–15.5 g/dL', '<7.0'], ['Troponin I (hs)', '<34 ng/L', '<16 ng/L', '>100'], ['NT-proBNP', '<125 pg/mL (<75 y)', '<125 pg/mL (<75 y)', '—']].map((r) => (
                  <tr key={r[0]}><Td className="font-medium">{r[0]}</Td><Td className="tabular-nums whitespace-nowrap">{r[1]}</Td><Td className="tabular-nums whitespace-nowrap">{r[2]}</Td><Td><Badge tone={r[3] === '—' ? 'neutral' : 'danger'}>{r[3]}</Badge></Td></tr>
                ))}
              </Table>
            </div>
            <p className="mt-3 text-[12px] text-muted">Sample ranges from the current source.</p>
          </Panel>
        </>
      )}
    </SectionShell>
  )
}
