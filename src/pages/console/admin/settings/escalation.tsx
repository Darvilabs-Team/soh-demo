import { useState } from 'react'
import { ArrowDown, BellRing, ChevronDown, Copy, FlaskConical, Mail, MessageCircle, Phone, Plus, Radio, Smartphone, Trash2 } from '../../../../components/icons'
import { Badge, Button, Input, Modal, Select, Toggle } from '../../../../components/ui'
import { DEPARTMENTS } from '../../../../lib/data'
import { cn } from '../../../../lib/utils'
import type { Escalation, EscalationRule } from '../../../../lib/mock/settings'
import { FieldError, NumberInput, Panel, Row, SectionShell, inRange, useSettingsForm, type Errors } from './kit'

const EVENTS: Record<EscalationRule['event'], string> = { 'rpm-alert': 'RPM alert', 'lab-critical': 'Critical lab result', 'text-consult': 'Text consult', 'waiting-room': 'Patient waiting in video lobby', 'integration-failure': 'Integration failure' }
const CONDS: Record<EscalationRule['condition'], string> = { 'not-acknowledged': 'is not acknowledged within', 'not-responded': 'gets no reply within', occurs: 'lasts longer than' }
const ACTIONS: Record<EscalationRule['steps'][number]['action'], { label: string; icon: React.ReactNode }> = {
  page: { label: 'Page', icon: <Radio className="size-3.5" /> }, call: { label: 'Phone call', icon: <Phone className="size-3.5" /> }, sms: { label: 'SMS', icon: <Smartphone className="size-3.5" /> },
  whatsapp: { label: 'WhatsApp', icon: <MessageCircle className="size-3.5" /> }, email: { label: 'Email', icon: <Mail className="size-3.5" /> },
}
const TARGETS = ['Assigned provider', 'Ordering clinician', 'On-call cardiologist', 'On-call physician', 'Night nurse in charge', 'Nurse in charge', 'Department coordinator', 'Head of department — Cardiology', 'Head of department', 'Duty medical officer', 'Medical superintendent', 'Care concierge desk', 'Integration engineer on call', 'IT service desk lead']
const LOCATIONS = ['All locations', 'Central Campus', 'Lakeside Clinic', 'Heart Institute', 'Delhi Tele-clinic']

function validate(d: Escalation): Errors {
  const e: Errors = {}
  d.rules.forEach((r) => {
    if (r.name.trim().length < 4) e[`r.${r.id}.name`] = 'Name the rule'
    if (!inRange(r.minutes, 1, 240)) e[`r.${r.id}.min`] = '1–240 minutes'
    if (!r.steps.length) e[`r.${r.id}.steps`] = 'Add at least one step'
    r.steps.forEach((s, i) => {
      if (!inRange(s.afterMin, 0, 240)) e[`r.${r.id}.steps`] = 'Step delays must be 0–240 minutes'
      else if (i > 0 && s.afterMin <= r.steps[i - 1].afterMin) e[`r.${r.id}.steps`] = 'Each step must come after the previous one'
    })
    if (r.steps[0] && r.steps[0].afterMin !== 0) e[`r.${r.id}.steps`] = 'The first step fires immediately (0 min)'
  })
  return e
}

export default function EscalationSection() {
  const form = useSettingsForm('escalation', validate)
  const [openId, setOpenId] = useState<string | null>('rule-rpm-crit')
  const [sim, setSim] = useState<EscalationRule | null>(null)
  const e = form.errors
  const set = form.set
  const upd = (id: string, fn: (r: EscalationRule) => void) => set((x) => { fn(x.rules.find((r) => r.id === id)!) })
  return (
    <SectionShell form={form} icon={<BellRing />} title="Notifications & escalation" subtitle="Rules that make sure nothing urgent is missed — who is told, how, and who comes next if nobody acknowledges.">
      {(d) => (
        <>
          <Panel id="rules" title="Escalation rules" hint="Evaluated every minute. Rules are routed by department, location and shift; on-call names come from the duty roster."
            action={<Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => { const id = 'rule-' + Date.now(); set((x) => { x.rules.unshift({ id, name: 'New escalation rule', enabled: false, event: 'rpm-alert', severity: 'critical', condition: 'not-acknowledged', minutes: 15, department: 'Cardiology', location: 'All locations', shift: 'any', steps: [{ id: 's1', afterMin: 0, action: 'page', target: 'Assigned provider' }], fired30d: 0 }) }); setOpenId(id) }}>New rule</Button>}>
            <div className="space-y-3">
              {d.rules.map((r) => {
                const open = openId === r.id
                const err = e[`r.${r.id}.name`] || e[`r.${r.id}.min`] || e[`r.${r.id}.steps`]
                return (
                  <div key={r.id} className={cn('rounded-2xl border transition', open ? 'border-brand-200 shadow-card' : 'border-line', err && 'border-rose-300')}>
                    <div className="flex items-start gap-3 p-4">
                      <Toggle checked={r.enabled} onChange={(v) => upd(r.id, (x) => { x.enabled = v })} />
                      <button type="button" onClick={() => setOpenId(open ? null : r.id)} className="flex-1 min-w-0 text-left cursor-pointer">
                        <div className="font-medium text-[14px] flex flex-wrap items-center gap-2">{r.name}{!r.enabled && <Badge>Off</Badge>}{r.fired30d > 0 && <span className="text-[12px] font-normal text-muted">fired {r.fired30d}× in 30 days</span>}</div>
                        <p className="text-[13px] text-muted mt-1 leading-relaxed">
                          When a <b className="text-ink/80">{r.severity !== 'any' ? `${r.severity} ` : ''}{EVENTS[r.event].toLowerCase()}</b> {CONDS[r.condition]} <b className="text-ink/80">{r.minutes} min</b>
                          {' '}({r.department}, {r.location}{r.shift !== 'any' ? `, ${r.shift} shift` : ''}) → {r.steps.map((s) => `${ACTIONS[s.action].label.toLowerCase()} ${s.target}`).join(' → ')}
                        </p>
                      </button>
                      <ChevronDown className={cn('size-4 text-muted shrink-0 mt-1 transition', open && 'rotate-180')} />
                    </div>
                    {!open && err && <div className="px-4 pb-3 -mt-1"><FieldError>{err}</FieldError></div>}
                    {open && (
                      <div className="border-t border-line p-4 space-y-4">
                        <label className="block"><span className="block text-[12px] font-medium text-muted mb-1">Rule name</span><Input value={r.name} onChange={(ev) => upd(r.id, (x) => { x.name = ev.target.value })} />{e[`r.${r.id}.name`] && <FieldError>{e[`r.${r.id}.name`]}</FieldError>}</label>
                        <div className="rounded-xl bg-stone-50 border border-line p-3">
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted mb-2">When</div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                            <Select className="h-9" value={r.event} onChange={(ev) => upd(r.id, (x) => { x.event = ev.target.value as EscalationRule['event'] })}>{Object.entries(EVENTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
                            <Select className="h-9" value={r.severity} onChange={(ev) => upd(r.id, (x) => { x.severity = ev.target.value as EscalationRule['severity'] })}><option value="critical">severity is Critical</option><option value="high">severity is High or above</option><option value="any">any severity</option></Select>
                            <Select className="h-9" value={r.condition} onChange={(ev) => upd(r.id, (x) => { x.condition = ev.target.value as EscalationRule['condition'] })}>{Object.entries(CONDS).map(([k, v]) => <option key={k} value={k}>AND {v}</option>)}</Select>
                            <div><NumberInput value={r.minutes} onChange={(n) => upd(r.id, (x) => { x.minutes = n })} suffix="min" invalid={!!e[`r.${r.id}.min`]} />{e[`r.${r.id}.min`] && <FieldError>{e[`r.${r.id}.min`]}</FieldError>}</div>
                          </div>
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted mt-3 mb-2">Only for</div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <Select className="h-9" value={r.department} onChange={(ev) => upd(r.id, (x) => { x.department = ev.target.value })}>{['All departments', ...DEPARTMENTS, 'IT'].map((o) => <option key={o}>{o}</option>)}</Select>
                            <Select className="h-9" value={r.location} onChange={(ev) => upd(r.id, (x) => { x.location = ev.target.value })}>{LOCATIONS.map((o) => <option key={o}>{o}</option>)}</Select>
                            <Select className="h-9" value={r.shift} onChange={(ev) => upd(r.id, (x) => { x.shift = ev.target.value as EscalationRule['shift'] })}><option value="any">Any shift</option><option value="day">Day (08:00–20:00)</option><option value="night">Night (20:00–08:00)</option><option value="weekend">Weekends & holidays</option></Select>
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted mb-2">Then</div>
                          <ol className="space-y-2">
                            {r.steps.map((s, i) => (
                              <li key={s.id}>
                                {i > 0 && <ArrowDown className="size-3.5 text-muted mx-auto mb-2" />}
                                <div className="grid grid-cols-[auto_1fr] sm:grid-cols-[110px_140px_1fr_auto] gap-2 items-center rounded-xl border border-line p-2">
                                  <NumberInput value={s.afterMin} onChange={(n) => upd(r.id, (x) => { x.steps[i].afterMin = n })} prefix="+" suffix="min" className="h-9 w-[110px]" />
                                  <Select className="h-9" value={s.action} onChange={(ev) => upd(r.id, (x) => { x.steps[i].action = ev.target.value as EscalationRule['steps'][number]['action'] })}>{Object.entries(ACTIONS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
                                  <Select className="h-9 col-span-2 sm:col-span-1" value={s.target} onChange={(ev) => upd(r.id, (x) => { x.steps[i].target = ev.target.value })}>{[...new Set([s.target, ...TARGETS])].map((o) => <option key={o}>{o}</option>)}</Select>
                                  <Button size="sm" variant="ghost" aria-label="Remove step" disabled={r.steps.length <= 1} onClick={() => upd(r.id, (x) => { x.steps.splice(i, 1) })}><Trash2 className="size-3.5" /></Button>
                                </div>
                              </li>
                            ))}
                          </ol>
                          {e[`r.${r.id}.steps`] && <FieldError>{e[`r.${r.id}.steps`]}</FieldError>}
                          <div className="flex flex-wrap gap-2 mt-3">
                            <Button size="sm" variant="secondary" icon={<Plus className="size-3.5" />} disabled={r.steps.length >= 5} onClick={() => upd(r.id, (x) => { const last = x.steps[x.steps.length - 1]; x.steps.push({ id: 's' + Date.now(), afterMin: (last?.afterMin ?? 0) + 15, action: 'call', target: 'Head of department' }) })}>Add step</Button>
                            <Button size="sm" variant="ghost" icon={<FlaskConical className="size-3.5" />} onClick={() => setSim(r)}>Simulate</Button>
                            <Button size="sm" variant="ghost" icon={<Copy className="size-3.5" />} onClick={() => set((x) => { const c = JSON.parse(JSON.stringify(r)) as EscalationRule; c.id = 'rule-' + Date.now(); c.name = `${r.name} (copy)`; c.enabled = false; c.fired30d = 0; x.rules.splice(x.rules.findIndex((y) => y.id === r.id) + 1, 0, c) })}>Duplicate</Button>
                            <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50 ml-auto" icon={<Trash2 className="size-3.5" />} onClick={() => set((x) => { x.rules = x.rules.filter((y) => y.id !== r.id) })}>Delete rule</Button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </Panel>

          <Panel id="policy" template="override" title="Acknowledgement policy">
            <Row label="Acknowledging needs a note" help="“Called patient, BP rechecked 150/95” — becomes part of the clinical record."><Toggle checked={d.ackRequiresNote} onChange={(v) => set((x) => { x.ackRequiresNote = v })} /></Row>
            <Row label="Repeat the last step until acknowledged" help="Every 10 minutes, up to 6 times."><Toggle checked={d.repeatUntilAck} onChange={(v) => set((x) => { x.repeatUntilAck = v })} /></Row>
          </Panel>

          <Modal open={!!sim} onClose={() => setSim(null)} title="Simulation" subtitle={sim ? `${sim.name} — dry run, nobody is notified` : ''} footer={<Button onClick={() => setSim(null)}>Close</Button>}>
            {sim && (
              <ol className="relative border-l-2 border-line ml-2 space-y-5 py-1">
                <li className="pl-5 relative"><span className="absolute -left-[7px] top-1 size-3 rounded-full bg-rose-500" /><div className="text-[12px] text-muted tabular-nums">09:00</div><div className="text-[13.5px]"><b>{sim.severity !== 'any' ? sim.severity[0].toUpperCase() + sim.severity.slice(1) + ' ' : ''}{EVENTS[sim.event].toLowerCase()}</b> raised — e.g. Rajesh K. Shrestha, BP 182/110 ({sim.department})</div></li>
                {sim.steps.map((s) => {
                  const t = sim.minutes + s.afterMin
                  return (
                    <li key={s.id} className="pl-5 relative"><span className="absolute -left-[7px] top-1 size-3 rounded-full bg-brand" />
                      <div className="text-[12px] text-muted tabular-nums">{String(9 + Math.floor(t / 60)).padStart(2, '0')}:{String(t % 60).padStart(2, '0')} · still unacknowledged</div>
                      <div className="text-[13.5px] flex items-center gap-1.5">{ACTIONS[s.action].icon}{ACTIONS[s.action].label} <b>{s.target}</b>{s.target.startsWith('On-call') && <span className="text-muted"> — today: Dr. Rohan Mehta</span>}</div>
                    </li>
                  )
                })}
              </ol>
            )}
          </Modal>
        </>
      )}
    </SectionShell>
  )
}
