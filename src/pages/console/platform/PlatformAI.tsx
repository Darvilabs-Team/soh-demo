import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, BrainCircuit, CheckCircle2, ClipboardCheck, Download, FileText, FlaskConical, GitCommitHorizontal, Plus, RotateCcw, ShieldCheck, Sparkles, TrendingUp, Undo2 } from '../../../components/icons'
import { AIBadge, Badge, Button, Card, CardHeader, Drawer, Field, Input, Modal, PageHeader, Progress, Select, Skeleton, Stat, Table, Tabs, Td, Textarea, Toggle } from '../../../components/ui'
import { OPERATOR, VENDOR, useAsync, useToast } from '../../../lib/hooks'
import { cn, fmtDate } from '../../../lib/utils'
import * as P from '../../../lib/mock/platform'
import { AXIS, C2, C3, C4, GRID, KV, NoPhiNote, TenantCell, TypedConfirm, chartTip, downloadCsv, sevTone } from './kit'

type Tab = 'registry' | 'evals' | 'feedback' | 'drift' | 'changes' | 'rollouts' | 'cost'
const valTone = (v: P.AiModel['validation']) => (v === 'validated' ? 'success' : v === 'conditional' ? 'warning' : 'info') as 'success' | 'warning' | 'info'
const valLabel = (v: P.AiModel['validation']) => (v === 'validated' ? 'Validated' : v === 'conditional' ? 'Validated with conditions' : 'In validation')
const riskTone = (r: string) => (r === 'High' ? 'danger' : r === 'Medium' ? 'warning' : 'success') as 'danger' | 'warning' | 'success'

export default function PlatformAI() {
  const toast = useToast()
  const g = useAsync(() => P.aiGovernance())
  const [tab, setTab] = useState<Tab>('registry')
  const [model, setModel] = useState<P.AiModel | null>(null)
  const [policy, setPolicy] = useState(false)
  const d = g.data
  const latestHalluc = d?.halluc[d.halluc.length - 1]
  const totalNotes = d?.acceptance.reduce((s, a) => s + a.notes, 0) ?? 0

  return (
    <>
      <PageHeader eyebrow={`${VENDOR.name} · AI governance`} title="AI model governance" subtitle="Every model we run for the hospital network: what it is for, how it is validated, how clinicians judge it, what it costs, and how fast we can roll it back."
        actions={<>
          <Button variant="secondary" icon={<ShieldCheck className="size-4" />} onClick={() => setPolicy(true)}>Data-use policy</Button>
          <Button variant="secondary" icon={<Download className="size-4" />} disabled={!d} onClick={() => { downloadCsv(`arclight-model-register-${new Date().toISOString().slice(0, 10)}.csv`, ['model', 'version', 'provider', 'hosting', 'risk', 'validation', 'intended_use', 'human_review', 'released'], d!.models.map((m) => [m.name, m.version, m.provider, m.hosting, m.risk, m.validation, m.intended, m.humanReview, m.released.slice(0, 10)])); toast.success('Model register exported (7 models)') }}>Export register</Button>
        </>} />

      <div className="grid grid-cols-2 xl:grid-cols-5 gap-4 mb-6">
        {!d ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-[124px] rounded-2xl" />) : <>
          <Stat label="Models in production" value={d.models.length} icon={<BrainCircuit />} tone="ai" hint="1 in validation" />
          <Stat label="AI notes reviewed (30 d)" value={P.compact(totalNotes)} icon={<ClipboardCheck />} tone="ai" hint="100% clinician sign-off" />
          <Stat label="Hallucination rate" value={`${latestHalluc?.rate}%`} icon={<FlaskConical />} tone="success" hint={`threshold ${latestHalluc?.threshold}% · ${P.num(latestHalluc?.reviewed ?? 0)} sampled`} />
          <Stat label="Triage under-triage" value={`${d.triage.underTriage}%`} icon={<ShieldCheck />} tone="success" hint={`target < ${d.triage.underTarget}% · ${P.num(d.triage.vignettes)} vignettes`} />
          <Stat label="AI safety incidents" value={d.incidents.filter((i) => i.status !== 'closed').length} icon={<AlertTriangle />} tone="warning" hint={`${d.incidents.length} in 90 d · 0 patient harm`} />
        </>}
      </div>

      <Tabs value={tab} onChange={setTab} className="mb-5" tabs={[
        { id: 'registry', label: 'Model registry' }, { id: 'evals', label: 'Evaluations' }, { id: 'feedback', label: 'Clinician feedback' }, { id: 'drift', label: 'Drift' },
        { id: 'changes', label: 'Changes & incidents' }, { id: 'rollouts', label: 'Rollouts & enablement' }, { id: 'cost', label: 'Cost' },
      ]} />

      {!d ? <Card className="p-5"><Skeleton className="h-72" /></Card> : <div className="animate-fade-up">
        {tab === 'registry' && (
          <Card>
            <CardHeader icon={<BrainCircuit />} title="Model registry" subtitle="Click a model for its model card" />
            <Table head={['Model', 'Version', 'Provider & hosting', 'Released', 'Validation', 'Risk class', 'Hospitals', 'Human review']}>
              {d.models.map((m) => (
                <tr key={m.id} className="hover:bg-stone-50/70 cursor-pointer" onClick={() => setModel(m)}>
                  <Td className="min-w-[200px]"><div className="flex items-center gap-2 font-medium"><Sparkles className="size-3.5 text-ai" />{m.name}</div><div className="text-[11.5px] text-muted line-clamp-1">{m.intended}</div></Td>
                  <Td className="font-mono text-[12.5px]">{m.version}</Td>
                  <Td className="min-w-[220px] text-[12.5px]"><div>{m.provider}</div><div className="text-muted">{m.hosting}</div></Td>
                  <Td className="whitespace-nowrap text-[12.5px]">{fmtDate(m.released)}</Td>
                  <Td><Badge tone={valTone(m.validation)} dot>{valLabel(m.validation)}</Badge></Td>
                  <Td><Badge tone={riskTone(m.risk)}>{m.risk}</Badge></Td>
                  <Td className="tabular-nums">{m.tenants}</Td>
                  <Td className="text-[12.5px] min-w-[170px]">{m.humanReview}</Td>
                </tr>
              ))}
            </Table>
          </Card>
        )}

        {tab === 'evals' && (
          <div className="grid xl:grid-cols-2 gap-6">
            <Card>
              <CardHeader title="Scribe ASR — word error rate by language" subtitle="Held-out clinical audio (1,820 consults). Lower is better; dashed = release gate." />
              <div className="h-72 px-2 pb-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={d.wer} margin={{ top: 4, right: 8, left: -18, bottom: 0 }} barGap={2}>
                    <CartesianGrid {...GRID} />
                    <XAxis dataKey="lang" {...AXIS} interval={0} tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} />
                    <YAxis {...AXIS} unit="%" />
                    <Tooltip cursor={{ fill: 'rgba(11,29,38,0.03)' }} content={chartTip((v) => `${v}%`)} />
                    <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={8} />
                    <Bar dataKey="v32" name="v3.2" fill={C4} radius={[3, 3, 0, 0]} />
                    <Bar dataKey="v33" name="v3.3" fill={C2} radius={[3, 3, 0, 0]} />
                    <Bar dataKey="v34" name="v3.4 (prod)" fill="var(--brand)" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="px-5 pb-5 text-[12.5px] text-muted">Code-switched Nepali–English improved 21.2% → 15.7%, now inside its 20% gate. Maithili and Bhojpuri remain unsupported and are routed to manual notes.</p>
            </Card>
            <Card>
              <CardHeader title="Hallucination rate from human review" subtitle="SOAP sentences flagged “not supported by transcript” by clinician reviewers, weekly" />
              <div className="h-60 px-2">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={d.halluc} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid {...GRID} />
                    <XAxis dataKey="w" {...AXIS} />
                    <YAxis {...AXIS} unit="%" domain={[0, 1.2]} />
                    <Tooltip content={chartTip((v) => `${v}%`)} />
                    <ReferenceLine y={1} stroke={C3} strokeDasharray="4 4" label={{ value: 'Gate 1.0%', fontSize: 11, fill: 'var(--chart-label-warn)', position: 'insideTopRight' }} />
                    <Line type="monotone" dataKey="rate" name="Hallucination" stroke={C2} strokeWidth={2} dot={{ r: 2.5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <p className="px-5 pb-5 pt-2 text-[12.5px] text-muted">W43 bump (0.79%) traced to the SOAP 2.8.3 cardiology template; fixed by 2.9.0 grounded citations.</p>
            </Card>
            <Card>
              <CardHeader title="Coding suggester — precision & recall" subtitle="Against certified coder gold labels, last 30 days" />
              <div className="px-5 pb-5 space-y-3">
                {d.coding.map((c) => (
                  <div key={c.family}>
                    <div className="flex justify-between text-[13px]"><span className="font-medium">{c.family}</span><span className="text-muted tabular-nums">n = {P.num(c.n)}</span></div>
                    <div className="grid grid-cols-2 gap-3 mt-1.5">
                      <div className="flex items-center gap-2"><span className="text-[11.5px] text-muted w-14">Precision</span><Progress value={c.precision * 100} tone={c.precision >= 0.88 ? 'success' : 'warning'} className="flex-1 h-1.5" /><span className="text-[12px] tabular-nums w-9 text-right">{Math.round(c.precision * 100)}%</span></div>
                      <div className="flex items-center gap-2"><span className="text-[11.5px] text-muted w-14">Recall</span><Progress value={c.recall * 100} tone={c.recall >= 0.85 ? 'success' : 'warning'} className="flex-1 h-1.5" /><span className="text-[12px] tabular-nums w-9 text-right">{Math.round(c.recall * 100)}%</span></div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
            <Card>
              <CardHeader title="Symptom triage — clinical safety panel" subtitle={`${P.num(d.triage.vignettes)} vignettes, physician panel of 5 · last run ${fmtDate(d.triage.lastPanel)}`} />
              <div className="px-5 pb-5 grid grid-cols-2 gap-3">
                {[['Under-triage', d.triage.underTriage, d.triage.underTarget, 'Sent to a lower urgency than the panel'], ['Over-triage', d.triage.overTriage, d.triage.overTarget, 'Sent to a higher urgency — safe but costly'], ['Red-flag recall', d.triage.redFlagRecall, 99, 'Emergencies caught by hard rules']].map(([l, v, t, s]) => {
                  const good = l === 'Red-flag recall' ? (v as number) >= (t as number) : (v as number) < (t as number)
                  return (
                    <div key={l as string} className={cn('rounded-xl p-3.5 ring-1 ring-inset', good ? 'bg-emerald-50 ring-emerald-200' : 'bg-amber-50 ring-amber-200')}>
                      <div className="text-[12px] text-muted">{l as string}</div>
                      <div className="text-2xl font-semibold tabular-nums">{v as number}%</div>
                      <div className="text-[11.5px] text-muted">{l === 'Red-flag recall' ? '≥' : '<'} {t as number}% · {s as string}</div>
                    </div>
                  )
                })}
                <div className="rounded-xl p-3.5 bg-stone-50 text-[12.5px] text-muted leading-relaxed">Condition of validation: not enabled for children under 2 until the paediatric panel (Sunrise Children’s) completes.</div>
              </div>
            </Card>
          </div>
        )}

        {tab === 'feedback' && (
          <Card>
            <CardHeader icon={<ClipboardCheck />} title={<span className="flex items-center gap-2">Clinician acceptance by hospital <AIBadge>Human in the loop</AIBadge></span>} subtitle="Share of AI-drafted notes accepted as-is, modified, or rejected before signature (30 days)" />
            <div className="px-5 pb-5 space-y-3">
              {d.acceptance.map((a) => (
                <div key={a.tenantId} className="grid grid-cols-1 sm:grid-cols-[200px_1fr_90px] items-center gap-2 sm:gap-4">
                  <TenantCell id={a.tenantId} sub={`${P.num(a.notes)} notes`} />
                  <div className="flex h-6 rounded-lg overflow-hidden text-[11px] font-semibold text-white">
                    <div className="grid place-items-center" style={{ width: `${a.accepted}%`, background: 'var(--brand)' }}>{a.accepted}%</div>
                    <div className="grid place-items-center" style={{ width: `${a.modified}%`, background: C2 }}>{a.modified}%</div>
                    <div className="grid place-items-center" style={{ width: `${a.rejected}%`, background: C3 }}>{a.rejected >= 5 ? `${a.rejected}%` : ''}</div>
                  </div>
                  <span className={cn('text-[12px] tabular-nums', a.rejected >= 8 ? 'text-amber-700 font-semibold' : 'text-muted')}>{a.rejected >= 8 ? 'Review' : 'Normal'}</span>
                </div>
              ))}
              <div className="flex flex-wrap gap-4 text-[12px] text-muted pt-2">
                <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-brand" />Accepted</span>
                <span className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: C2 }} />Modified</span>
                <span className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: C3 }} />Rejected</span>
              </div>
              <p className="text-[12.5px] text-muted">Narayani MCTH’s higher modify rate is driven by resident-doctor teaching notes (longer assessments). Koshi Valley and Annapurna Neuro show more rejections on Maithili-heavy consults, where ASR falls back.</p>
            </div>
          </Card>
        )}

        {tab === 'drift' && <DriftTab drift={d.drift} />}
        {tab === 'changes' && <ChangesTab changes={d.changes} incidents={d.incidents} />}
        {tab === 'rollouts' && <RolloutsTab rollouts={d.rollouts} models={d.models} enablement={d.enablement} onRolledBack={(id) => g.setData((x) => x && { ...x, rollouts: x.rollouts.filter((r) => r.modelId !== id) })} />}

        {tab === 'cost' && (
          <div className="grid xl:grid-cols-[1.4fr_1fr] gap-6">
            <Card>
              <CardHeader title="Inference cost by hospital (30 days)" subtitle={`Blended ASR GPU + LLM tokens at $${d.costs[0]?.perNote.toFixed(3)} per note · recharged to ${OPERATOR.short} per the platform agreement`} />
              <div className="h-56 px-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={d.costs.map((c) => ({ ...c, name: P.tenantName(c.tenantId) }))} margin={{ top: 4, right: 8, left: -10, bottom: 0 }}>
                    <CartesianGrid {...GRID} />
                    <XAxis dataKey="name" {...AXIS} interval={0} tick={{ fontSize: 10.5, fill: 'var(--chart-axis)' }} />
                    <YAxis {...AXIS} tickFormatter={(v: number) => `$${v}`} />
                    <Tooltip cursor={{ fill: 'rgba(11,29,38,0.03)' }} content={chartTip((v) => P.usd(v))} />
                    <Bar dataKey="cost" name="Cost" fill={C2} radius={[5, 5, 0, 0]} barSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <Table head={['Hospital', 'Notes', 'Tokens', 'GPU h', 'Cost', 'In plan']}>
                {d.costs.map((c) => (
                  <tr key={c.tenantId}>
                    <Td className="min-w-[180px]"><TenantCell id={c.tenantId} /></Td>
                    <Td className="tabular-nums">{P.num(c.notes)}</Td>
                    <Td className="tabular-nums">{P.compact(c.tokens)}</Td>
                    <Td className="tabular-nums">{c.gpuHours}</Td>
                    <Td className="tabular-nums">{P.usd(c.cost)}</Td>
                    <Td>{c.included ? <Badge tone="success">Included</Badge> : <Badge tone="warning">Metered</Badge>}</Td>
                  </tr>
                ))}
              </Table>
            </Card>
            <PolicyCard redaction={d.redaction} />
          </div>
        )}
      </div>}

      <Drawer open={!!model} onClose={() => setModel(null)} width={620} title={model ? <span className="flex items-center gap-2">{model.name} <span className="font-mono text-[13px] text-muted">v{model.version}</span></span> : ''} subtitle="Model card"
        footer={<Button variant="secondary" icon={<FileText className="size-4" />} onClick={() => toast.info(`Model card ${model?.name} v${model?.version}.pdf prepared — download started`)}>Download model card</Button>}>
        {model && <div className="space-y-5">
          <div className="flex flex-wrap gap-2"><AIBadge>{model.risk} risk</AIBadge><Badge tone={valTone(model.validation)} dot>{valLabel(model.validation)}</Badge><Badge>{model.tenants} hospitals</Badge></div>
          <div><h4 className="text-[13px] font-semibold mb-1">Intended use</h4><p className="text-[13.5px] text-ink/80">{model.intended}</p></div>
          <div>
            <KV k="Provider" v={model.provider} />
            <KV k="Hosting" v={model.hosting} />
            <KV k="Released" v={fmtDate(model.released)} />
            <KV k="Last evaluation" v={fmtDate(model.lastEval)} />
            <KV k="Risk rationale" v={model.riskNote} />
            <KV k="Human review" v={model.humanReview} />
            <KV k="Clinical owner" v={model.owner} />
            {model.languages && <KV k="Languages" v={model.languages} />}
          </div>
          <div><h4 className="text-[13px] font-semibold mb-2">Limitations & safeguards</h4><ul className="space-y-1.5">{model.card.map((c) => <li key={c} className="flex gap-2 text-[13px]"><CheckCircle2 className="size-4 text-emerald-600 shrink-0 mt-0.5" />{c}</li>)}</ul></div>
          <NoPhiNote>No hospital data is used to train or fine-tune this model.</NoPhiNote>
        </div>}
      </Drawer>

      <Modal open={policy} onClose={() => setPolicy(false)} title="PHI redaction & data-use policy" subtitle={`Applies to every model ${VENDOR.short} operates for ${OPERATOR.name}'s hospitals`} size="lg" footer={<Button onClick={() => setPolicy(false)}>Close</Button>}>
        {d && <PolicyCard redaction={d.redaction} bare />}
      </Modal>
    </>
  )
}

function PolicyCard({ redaction, bare }: { redaction: { scanned: number; redacted: number; leaks: number }; bare?: boolean }) {
  const body = (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        {[[P.compact(redaction.scanned), 'prompts scanned (30 d)'], [P.compact(redaction.redacted), 'identifiers redacted'], [String(redaction.leaks), 'leaks to provider']].map(([v, l]) => <div key={l} className="rounded-xl bg-emerald-50 p-3 text-center"><div className="text-lg font-semibold tabular-nums text-emerald-800">{v}</div><div className="text-[11px] text-muted">{l}</div></div>)}
      </div>
      <ul className="space-y-2 text-[13px]">
        {['No training on customer data — contractual with every model provider; Bedrock runs with zero data retention.', 'Names, phone numbers, MRNs, national IDs (NHID/ABHA/NID) and addresses are tokenised before any LLM call and re-inserted only inside the hospital tenant.', 'Inference stays in the hospital’s region (ap-south-1 or me-central-1); no cross-border calls.', 'Prompts and outputs are logged in the hospital’s own audit trail, not in Arclight’s analytics.', 'Model evaluation uses licensed, consented or synthetic data only. Hospital records are never pulled for evals without a de-identified export signed by the hospital.', 'Every patient-facing AI output carries a disclaimer; every clinical draft needs clinician accept / modify / reject.'].map((x) => (
          <li key={x} className="flex gap-2"><ShieldCheck className="size-4 text-emerald-600 shrink-0 mt-0.5" />{x}</li>
        ))}
      </ul>
    </div>
  )
  if (bare) return body
  return <Card><CardHeader icon={<ShieldCheck />} title="PHI redaction & data-use policy" subtitle="Policy v4.2 · approved by Clinical Safety Board and CISO" /><div className="px-5 pb-5">{body}</div></Card>
}

function DriftTab({ drift }: { drift: typeof P.DRIFT }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const last = drift[drift.length - 1]
  return (
    <div className="space-y-6">
      {last.psi > 0.15 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl bg-amber-50 ring-1 ring-inset ring-amber-200 p-4">
          <TrendingUp className="size-5 text-amber-700 shrink-0" />
          <div className="flex-1 text-[13.5px] text-amber-900"><b>Input drift rising on Scribe ASR:</b> population stability index {last.psi} (alert at 0.20). Driver: Bangla-language UAT audio from Dhaka Heart and more Maithili consults at Koshi Valley. Confidence down to {last.conf}.</div>
          <Button size="sm" loading={busy} onClick={async () => { setBusy(true); await P.fakeCall(1200); setBusy(false); toast.success('Drift investigation DRF-019 opened — 400-utterance Bangla sample queued for labelling') }}>Open investigation</Button>
        </div>
      )}
      <div className="grid xl:grid-cols-2 gap-6">
        <Card>
          <CardHeader title="Scribe ASR input drift (PSI)" subtitle="Audio feature distribution vs. validation set · warn 0.10, alert 0.20" />
          <div className="h-60 px-2 pb-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={drift} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid {...GRID} />
                <XAxis dataKey="w" {...AXIS} />
                <YAxis {...AXIS} domain={[0, 0.25]} />
                <Tooltip content={chartTip()} />
                <ReferenceLine y={0.1} stroke={C4} strokeDasharray="4 4" />
                <ReferenceLine y={0.2} stroke={C3} strokeDasharray="4 4" label={{ value: 'Alert', fontSize: 11, fill: 'var(--chart-label-warn)', position: 'insideTopRight' }} />
                <Line type="monotone" dataKey="psi" name="PSI" stroke="var(--brand)" strokeWidth={2} dot={{ r: 2.5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHeader title="SOAP edit distance" subtitle="Mean % of draft characters changed by clinicians before signing · alert at 13%" />
          <div className="h-60 px-2 pb-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={drift} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid {...GRID} />
                <XAxis dataKey="w" {...AXIS} />
                <YAxis {...AXIS} unit="%" domain={[8, 16]} />
                <Tooltip content={chartTip((v) => `${v}%`)} />
                <ReferenceLine y={13} stroke={C3} strokeDasharray="4 4" />
                <Line type="monotone" dataKey="editDist" name="Edit distance" stroke={C2} strokeWidth={2} dot={{ r: 2.5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  )
}

function ChangesTab({ changes: init, incidents }: { changes: P.AiChange[]; incidents: P.AiIncident[] }) {
  const toast = useToast()
  const [changes, setChanges] = useState<(P.AiChange & { pending?: boolean })[]>(init)
  const [open, setOpen] = useState<string | null>(init[0]?.id ?? null)
  const [propose, setPropose] = useState(false)
  const [report, setReport] = useState(false)
  const [form, setForm] = useState({ model: 'SOAP note generator 2.9.0', kind: 'prompt' as P.AiChange['kind'], change: '', ticket: '' })
  const [inc, setInc] = useState({ model: 'SOAP note generator', tenant: 'h-meridian', summary: '' })
  const [busy, setBusy] = useState(false)
  return (
    <div className="grid xl:grid-cols-[1.3fr_1fr] gap-6">
      <Card>
        <CardHeader icon={<GitCommitHorizontal />} title="Prompt & config change log" subtitle="Every change is reviewed and approved before it reaches production" action={<Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => setPropose(true)}>Propose change</Button>} />
        <div className="px-5 pb-5 space-y-2.5">
          {changes.map((c) => (
            <div key={c.id} className="rounded-xl border border-line">
              <button className="w-full text-left p-3.5 cursor-pointer" onClick={() => setOpen(open === c.id ? null : c.id)}>
                <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-[12px] text-muted">{c.id}</span><Badge tone={c.kind === 'guardrail' ? 'success' : c.kind === 'model' ? 'ai' : 'neutral'}>{c.kind}</Badge><span className="text-[12.5px] font-medium">{c.model}</span>{c.pending && <Badge tone="warning" dot>Awaiting approval</Badge>}<span className="ml-auto text-[11.5px] text-muted">{fmtDate(c.at, { day: 'numeric', month: 'short' })}</span></div>
                <p className="text-[13px] mt-1.5">{c.change}</p>
                <p className="text-[11.5px] text-muted mt-1">Author {c.author} · Approver {c.approver} · {c.ticket}</p>
              </button>
              {open === c.id && c.diff.length > 0 && <pre className="mx-3.5 mb-3.5 rounded-lg bg-panel text-[11.5px] leading-relaxed p-3 overflow-x-auto scroll-thin">{c.diff.map((l) => <div key={l} className={l.startsWith('+') ? 'text-emerald-300' : l.startsWith('-') ? 'text-rose-300' : 'text-white/70'}>{l}</div>)}</pre>}
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <CardHeader icon={<AlertTriangle />} title="AI safety incidents" subtitle="Root cause and fix for every AI-related event" action={<Button size="sm" variant="secondary" onClick={() => setReport(true)}>Report</Button>} />
        <div className="px-5 pb-5 space-y-3">
          {incidents.map((i) => (
            <div key={i.id} className="rounded-xl border border-line p-3.5">
              <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-[12px]">{i.id}</span><Badge tone={sevTone(i.severity)}>{i.severity}</Badge><Badge tone={i.status === 'closed' ? 'success' : 'warning'} dot>{i.status}</Badge><span className="ml-auto text-[11.5px] text-muted">{fmtDate(i.at, { day: 'numeric', month: 'short' })}</span></div>
              <div className="text-[13px] font-medium mt-1.5">{i.summary}</div>
              <div className="text-[12px] text-muted mt-0.5">{i.model} · {P.tenantName(i.tenantId)} · detected by {i.detectedBy}</div>
              <div className="mt-2 text-[12.5px] space-y-1"><div><b>Harm:</b> {i.harm}</div><div><b>Root cause:</b> {i.rootCause}</div><div><b>Fix:</b> {i.fix}</div></div>
            </div>
          ))}
          <NoPhiNote>Incidents describe the event, not the patient. Case details stay in the hospital's own record.</NoPhiNote>
        </div>
      </Card>

      <Modal open={propose} onClose={() => setPropose(false)} title="Propose prompt / config change" subtitle="Requires Clinical AI Lead approval; patient-facing models also need the Clinical Safety Board"
        footer={<><Button variant="ghost" onClick={() => setPropose(false)}>Cancel</Button><Button disabled={form.change.length < 10} loading={busy} onClick={async () => { setBusy(true); await P.fakeCall(900); setChanges((c) => [{ id: `PCR-0${189 + c.length - 6}`, at: new Date().toISOString(), model: form.model, kind: form.kind, change: form.change, author: 'Priya Nair', approver: 'Dr. Neha Joshi (pending)', ticket: form.ticket || 'SAFE-—', diff: [], pending: true }, ...c]); setBusy(false); setPropose(false); setForm((f) => ({ ...f, change: '', ticket: '' })); toast.success('Change submitted for approval — Dr. Neha Joshi notified') }}>Submit for approval</Button></>}>
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Model"><Select value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })}>{P.AI_MODELS.map((m) => <option key={m.id}>{`${m.name} ${m.version}`}</option>)}</Select></Field>
            <Field label="Change type"><Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as P.AiChange['kind'] })}>{['prompt', 'config', 'guardrail', 'model'].map((k) => <option key={k}>{k}</option>)}</Select></Field>
          </div>
          <Field label="What changes and why"><Textarea value={form.change} onChange={(e) => setForm({ ...form, change: e.target.value })} placeholder="e.g. Add allergy cross-check before medication plan section" /></Field>
          <Field label="Linked ticket"><Input value={form.ticket} onChange={(e) => setForm({ ...form, ticket: e.target.value })} placeholder="SAFE-420" /></Field>
        </div>
      </Modal>
      <Modal open={report} onClose={() => setReport(false)} title="Report AI safety incident" subtitle="Do not include patient names or identifiers"
        footer={<><Button variant="ghost" onClick={() => setReport(false)}>Cancel</Button><Button disabled={inc.summary.length < 10} loading={busy} onClick={async () => { setBusy(true); await P.fakeCall(900); setBusy(false); setReport(false); setInc({ ...inc, summary: '' }); toast.success('AIS-032 opened — Clinical AI on-call and the hospital CMIO notified') }}>Open incident</Button></>}>
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Model"><Select value={inc.model} onChange={(e) => setInc({ ...inc, model: e.target.value })}>{P.AI_MODELS.map((m) => <option key={m.id}>{m.name}</option>)}</Select></Field>
            <Field label="Hospital"><Select value={inc.tenant} onChange={(e) => setInc({ ...inc, tenant: e.target.value })}>{P.tenantsSync().map((t) => <option key={t.id} value={t.id}>{t.short}</option>)}</Select></Field>
          </div>
          <Field label="What happened"><Textarea value={inc.summary} onChange={(e) => setInc({ ...inc, summary: e.target.value })} placeholder="Describe the output and how it was caught" /></Field>
        </div>
      </Modal>
    </div>
  )
}

function RolloutsTab({ rollouts, models, enablement: init, onRolledBack }: { rollouts: P.Rollout[]; models: P.AiModel[]; enablement: { tenantId: string; scribe: boolean; coding: boolean; triage: boolean; reply: boolean; explainer: boolean; rag: boolean }[]; onRolledBack: (id: string) => void }) {
  const toast = useToast()
  const [pcts, setPcts] = useState<Record<string, number>>(() => Object.fromEntries(rollouts.flatMap((r) => r.tenants.map((t) => [`${r.modelId}:${t.tenantId}`, t.pct]))))
  const [busy, setBusy] = useState<string | null>(null)
  const [rb, setRb] = useState<P.Rollout | null>(null)
  const [en, setEn] = useState(init)
  const FEAT = [['scribe', 'Scribe'], ['coding', 'Coding'], ['triage', 'Triage'], ['reply', 'Replies'], ['explainer', 'Explainer'], ['rag', 'RAG']] as const
  const name = useMemo(() => Object.fromEntries(models.map((m) => [m.id, m.name])), [models])
  return (
    <div className="space-y-6">
      {rollouts.length === 0 && <Card className="p-6 text-sm text-muted">No model rollouts in progress.</Card>}
      {rollouts.map((r) => (
        <Card key={r.modelId}>
          <CardHeader icon={<Sparkles />} title={<span>{name[r.modelId]} <span className="font-mono text-[13px] text-muted">{r.from} → {r.to}</span></span>} subtitle={`Started ${fmtDate(r.started)} · promotion gate: ${r.gate}`}
            action={<Button size="sm" variant="danger" icon={<Undo2 className="size-3.5" />} onClick={() => setRb(r)}>Roll back</Button>} />
          <div className="px-5 pb-5 divide-y divide-line">
            {r.tenants.map((t) => {
              const k = `${r.modelId}:${t.tenantId}`
              const v = pcts[k] ?? t.pct
              return (
                <div key={k} className="py-3 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="sm:w-56"><TenantCell id={t.tenantId} /></div>
                  <div className="flex-1 flex items-center gap-3">
                    <input type="range" min={0} max={100} step={5} value={v} onChange={(e) => setPcts({ ...pcts, [k]: Number(e.target.value) })} className="flex-1" aria-label={`Canary percentage for ${P.tenantName(t.tenantId)}`} />
                    <span className="w-12 text-right tabular-nums text-sm font-semibold">{v}%</span>
                  </div>
                  <Button size="sm" variant="secondary" disabled={v === t.pct} loading={busy === k} onClick={async () => { setBusy(k); await P.setCanary(r.modelId, t.tenantId, v); t.pct = v; setBusy(null); toast.success(`${name[r.modelId]} ${r.to} at ${v}% for ${P.tenantName(t.tenantId)} — logged CHG-${30900 + v}`) }}>Apply</Button>
                </div>
              )
            })}
          </div>
        </Card>
      ))}
      <Card>
        <CardHeader icon={<ShieldCheck />} title="Per-hospital AI enablement" subtitle={`Technical enablement by ${VENDOR.short}. Commercial entitlement is set by ${OPERATOR.short}; the hospital admin can switch any feature off for their staff.`} />
        <Table head={['Hospital', ...FEAT.map(([, l]) => l)]}>
          {en.map((row, i) => (
            <tr key={row.tenantId}>
              <Td className="min-w-[200px]"><TenantCell id={row.tenantId} /></Td>
              {FEAT.map(([f]) => (
                <Td key={f}><Toggle checked={row[f]} onChange={(v) => { setEn((x) => x.map((y, j) => (j === i ? { ...y, [f]: v } : y))); P.aiToggle().then(() => toast.success(`${f} ${v ? 'enabled' : 'disabled'} for ${P.tenantName(row.tenantId)} — ${OPERATOR.short} and hospital admin notified`)) }} /></Td>
              ))}
            </tr>
          ))}
        </Table>
      </Card>
      <TypedConfirm open={!!rb} onClose={() => setRb(null)} title={rb ? `Roll back ${name[rb.modelId]} to ${rb.from}?` : ''} phrase={rb ? `rollback ${rb.modelId}` : ''} confirmLabel="Roll back now"
        body={rb && <>All {rb.tenants.length} hospitals return to <b>{rb.from}</b> within 2 minutes. Drafts already in review are not changed. Clinicians see no interruption; {OPERATOR.short} CSMs and hospital CMIOs get an automatic notice.</>}
        onConfirm={async () => { if (!rb) return; await P.rollbackModel(rb.modelId); onRolledBack(rb.modelId); toast.success(`${name[rb.modelId]} rolled back to ${rb.from}`) }} />
      <p className="flex items-center gap-1.5 text-[12px] text-muted"><RotateCcw className="size-3.5" /> Rollback is pre-staged: previous version stays warm for 14 days after each promotion.</p>
    </div>
  )
}
