import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, Award, Bug, CheckCircle2, Download, FileCheck2, FileSignature, GraduationCap, KeyRound, Lock, RefreshCw, ScanSearch, ShieldAlert, ShieldCheck, Siren, UserCheck } from '../../../components/icons'
import { Badge, Button, Card, CardHeader, Modal, PageHeader, Progress, Select, Skeleton, Stat, Table, Tabs, Td } from '../../../components/ui'
import { OPERATOR, VENDOR, useAsync, useToast } from '../../../lib/hooks'
import { cn, fmtDate } from '../../../lib/utils'
import * as P from '../../../lib/mock/platform'
import { AXIS, C2, C3, C4, GRID, NoPhiNote, TenantCell, chartTip, downloadCsv } from './kit'

type Tab = 'posture' | 'vulns' | 'keys' | 'vendors' | 'privacy'
const certTone = (s: string) => (s === 'certified' || s === 'attested' ? 'success' : s === 'aligned' ? 'info' : 'warning') as 'success' | 'info' | 'warning'
const sevBadge = (s: P.Finding['severity']) => <Badge tone={s === 'critical' || s === 'high' ? 'danger' : s === 'medium' ? 'warning' : 'neutral'}>{s}</Badge>

export default function PlatformSecurity() {
  const toast = useToast()
  const s = useAsync(() => P.security())
  const [tab, setTab] = useState<Tab>('posture')
  const [pack, setPack] = useState(false)
  const [drill, setDrill] = useState(false)
  const d = s.data
  const openFindings = d?.findings.filter((f) => f.status === 'open' || f.status === 'in-progress') ?? []
  const trained = d ? d.training.reduce((a, t) => a + t.done, 0) / d.training.reduce((a, t) => a + t.staff, 0) : 0

  return (
    <>
      <PageHeader eyebrow={`${VENDOR.name} · Security & compliance`} title="Security & compliance" subtitle={`Certifications, controls and evidence, findings with remediation SLAs, keys and secrets, sub-processors and agreements — for ${OPERATOR.name} and every hospital it serves.`}
        actions={<>
          <Button variant="secondary" icon={<Siren className="size-4" />} onClick={() => setDrill(true)}>Breach playbook</Button>
          <Button icon={<Download className="size-4" />} onClick={() => setPack(true)}>Trust pack</Button>
        </>} />

      <div className="grid grid-cols-2 xl:grid-cols-5 gap-4 mb-6">
        {!d ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-[124px] rounded-2xl" />) : <>
          <Stat label="Certifications current" value={`${d.certs.filter((c) => c.status === 'certified' || c.status === 'attested').length} / ${d.certs.length}`} icon={<Award />} tone="success" hint="ISO 27001 surveillance in 41 d" />
          <Stat label="Controls passing" value={`${Math.round((d.controls.reduce((a, c) => a + c.pass, 0) / d.controls.reduce((a, c) => a + c.pass + c.fail, 0)) * 100)}%`} icon={<ShieldCheck />} tone="success" hint={`${d.controls.reduce((a, c) => a + c.fail, 0)} failing of ${d.controls.reduce((a, c) => a + c.pass + c.fail, 0)}`} />
          <Stat label="Open findings" value={openFindings.length} icon={<Bug />} tone="warning" hint={`${openFindings.filter((f) => f.severity === 'high').length} high · 0 critical`} />
          <Stat label="Secrets expiring < 14 d" value={d.secrets.filter((x) => P.daysUntil(x.expires) <= 14).length} icon={<KeyRound />} tone="danger" hint="ABDM, Sparrow SMS" />
          <Stat label="Security training" value={`${Math.round(trained * 100)}%`} icon={<GraduationCap />} tone="brand" hint={`${VENDOR.short} staff, annual`} />
        </>}
      </div>

      <Tabs value={tab} onChange={setTab} className="mb-5" tabs={[{ id: 'posture', label: 'Posture & evidence' }, { id: 'vulns', label: 'Findings & scans', count: openFindings.length }, { id: 'keys', label: 'Keys & secrets' }, { id: 'vendors', label: 'Sub-processors & agreements' }, { id: 'privacy', label: 'People & privacy' }]} />

      {!d ? <Card className="p-5"><Skeleton className="h-72" /></Card> : <div className="animate-fade-up">
        {tab === 'posture' && <div className="space-y-6">
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {d.certs.map((c) => (
              <Card key={c.id} className="p-5">
                <div className="flex items-start justify-between gap-2"><span className={cn('size-10 rounded-xl grid place-items-center [&>svg]:size-5', c.status === 'in-progress' ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600')}><Award /></span><Badge tone={certTone(c.status)} dot>{c.status === 'in-progress' ? 'In progress' : c.status[0].toUpperCase() + c.status.slice(1)}</Badge></div>
                <div className="mt-3 font-semibold">{c.name}</div>
                <p className="text-[12.5px] text-muted mt-0.5 min-h-[36px]">{c.scope}</p>
                <p className="text-[12px] mt-2">{c.body}</p>
                <div className="mt-3 flex items-center gap-3"><Progress value={c.score} tone={c.score === 100 ? 'success' : 'warning'} className="flex-1 h-1.5" /><span className="text-[12px] font-semibold tabular-nums">{c.score}%</span></div>
                <div className="mt-2 flex justify-between text-[11.5px] text-muted"><span>{c.next}: {fmtDate(c.nextDate, { day: 'numeric', month: 'short' })}</span><span>Valid to {fmtDate(c.expires, { month: 'short', year: 'numeric' })}</span></div>
              </Card>
            ))}
          </div>
          <div className="grid xl:grid-cols-2 gap-6">
            <Card>
              <CardHeader icon={<ShieldCheck />} title="Control status by domain" subtitle="ISO 27001 Annex A mapped to SOC 2 TSC — continuous monitoring" />
              <div className="h-64 px-2 pb-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={d.controls} layout="vertical" margin={{ top: 4, right: 12, left: 40, bottom: 0 }} barSize={14}>
                    <CartesianGrid horizontal={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
                    <XAxis type="number" {...AXIS} />
                    <YAxis type="category" dataKey="domain" {...AXIS} width={120} tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} />
                    <Tooltip cursor={{ fill: 'rgba(11,29,38,0.03)' }} content={chartTip()} />
                    <Bar dataKey="pass" name="Pass" stackId="a" fill="var(--brand)" />
                    <Bar dataKey="fail" name="Fail" stackId="a" fill={C3} />
                    <Bar dataKey="na" name="N/A" stackId="a" fill={C4} radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card>
              <CardHeader icon={<FileCheck2 />} title="Evidence collection" subtitle="Next audit: ISO 27001 surveillance" />
              <Table head={['Control', 'Evidence', 'Owner', 'Due', 'Status']}>
                {d.evidence.map((e) => (
                  <tr key={e.id}>
                    <Td className="text-[12.5px] min-w-[140px]"><div className="font-mono text-[11.5px] text-muted">{e.id}</div>{e.control}</Td>
                    <Td className="text-[12.5px] min-w-[200px]">{e.item}</Td>
                    <Td className="text-[12.5px]">{e.owner}</Td>
                    <Td className="text-[12.5px] whitespace-nowrap">{fmtDate(e.due, { day: 'numeric', month: 'short' })}</Td>
                    <Td><Badge tone={e.status === 'collected' ? 'success' : e.status === 'overdue-risk' ? 'danger' : e.status === 'in-progress' ? 'info' : 'neutral'} dot>{e.status === 'overdue-risk' ? 'At risk' : e.status.replace('-', ' ')}</Badge></Td>
                  </tr>
                ))}
              </Table>
            </Card>
          </div>
        </div>}

        {tab === 'vulns' && <Findings findings={d.findings} vulns={d.vulns} onChange={(f) => s.setData((x) => x && { ...x, findings: x.findings.map((y) => (y.id === f.id ? f : y)) })} />}

        {tab === 'keys' && <div className="grid xl:grid-cols-[1.3fr_1fr] gap-6">
          <KeysCard keys={d.keys} />
          <Card>
            <CardHeader icon={<Lock />} title="Secrets expiry" subtitle="Third-party credentials in the vault" />
            <div className="px-5 pb-5 space-y-2.5">
              {[...d.secrets].sort((a, b) => +new Date(a.expires) - +new Date(b.expires)).map((x) => {
                const days = P.daysUntil(x.expires)
                return (
                  <div key={x.name} className={cn('rounded-xl border p-3 flex items-center gap-3', days <= 7 ? 'border-rose-200 bg-rose-50/50' : days <= 30 ? 'border-amber-200 bg-amber-50/40' : 'border-line')}>
                    <div className="flex-1 min-w-0"><div className="text-[13px] font-medium">{x.name}</div><div className="text-[11.5px] text-muted">{x.owner} · {x.vault}</div></div>
                    <span className={cn('text-[12.5px] tabular-nums whitespace-nowrap', days <= 7 ? 'text-rose-600 font-semibold' : days <= 30 ? 'text-amber-700' : 'text-muted')}>{days} d</span>
                    {days <= 30 && <Button size="sm" variant="secondary" onClick={() => toast.success(`Rotation ticket SEC-${700 + days} assigned to ${x.owner}`)}>Rotate</Button>}
                  </div>
                )
              })}
            </div>
          </Card>
        </div>}

        {tab === 'vendors' && <div className="space-y-6">
          <Card>
            <CardHeader icon={<FileSignature />} title={`${VENDOR.short} sub-processors`} subtitle={`Published to ${OPERATOR.short} and hospitals; 30 days' notice before any change`} action={<Button size="sm" variant="secondary" icon={<Download className="size-3.5" />} onClick={() => { downloadCsv('arclight-subprocessors.csv', ['name', 'purpose', 'regions', 'dpa', 'soc2', 'processes_phi'], d.subprocessors.map((x) => [x.name, x.purpose, x.regions, x.dpa, x.soc2, x.phi])); toast.success('Sub-processor list exported') }}>Export</Button>} />
            <Table head={['Sub-processor', 'Purpose', 'Data location', 'DPA', 'SOC 2', 'PHI']}>
              {d.subprocessors.map((x) => (
                <tr key={x.name}>
                  <Td className="font-medium min-w-[160px]">{x.name}</Td>
                  <Td className="text-[12.5px] min-w-[220px]">{x.purpose}</Td>
                  <Td className="text-[12.5px]">{x.regions}</Td>
                  <Td>{x.dpa === 'signed' ? <Badge tone="success" dot>Signed</Badge> : x.dpa === 'pending' ? <Badge tone="warning" dot>Pending</Badge> : <Badge>N/A</Badge>}</Td>
                  <Td>{x.soc2 ? <CheckCircle2 className="size-4 text-emerald-600" /> : <span className="text-muted text-[12px]">—</span>}</Td>
                  <Td>{x.phi ? <Badge tone="danger">Yes</Badge> : <Badge>No</Badge>}</Td>
                </tr>
              ))}
            </Table>
          </Card>
          <Card>
            <CardHeader icon={<FileCheck2 />} title="Agreements per hospital" subtitle={`Hospital (controller) ↔ ${OPERATOR.short} (processor) DPA, with ${VENDOR.short} flow-down as sub-processor. BAA where the hospital requires HIPAA terms.`} />
            <Table head={['Hospital', 'DPA', 'Version', 'BAA', 'Residency', 'Signed']}>
              {d.agreements.map((a) => (
                <tr key={a.tenantId}>
                  <Td className="min-w-[200px]"><TenantCell id={a.tenantId} /></Td>
                  <Td>{a.dpa === 'signed' ? <Badge tone="success" dot>Signed</Badge> : <Badge tone="warning" dot>Pending</Badge>}</Td>
                  <Td className={cn('font-mono text-[12px]', a.dpaVersion !== 'v3.0' && 'text-amber-700')}>{a.dpaVersion}{a.dpaVersion !== 'v3.0' && ' (re-paper)'}</Td>
                  <Td>{a.baa === 'n/a' ? <span className="text-[12px] text-muted">Not required</span> : <Badge tone={a.baa === 'signed' ? 'success' : 'warning'} dot>{a.baa}</Badge>}</Td>
                  <Td className="font-mono text-[12px]">{a.residency}</Td>
                  <Td className="text-[12.5px] whitespace-nowrap">{fmtDate(a.signed)}</Td>
                </tr>
              ))}
            </Table>
          </Card>
        </div>}

        {tab === 'privacy' && <div className="grid xl:grid-cols-2 gap-6">
          <Card>
            <CardHeader icon={<GraduationCap />} title="Security & privacy training" subtitle={`${VENDOR.short} staff · HIPAA, GDPR/DPDP, phishing, secure coding`} action={<Button size="sm" variant="secondary" onClick={() => toast.success('Reminder sent to 6 staff with overdue modules')}>Nudge overdue</Button>} />
            <div className="px-5 pb-5 space-y-3">
              {d.training.map((t) => (
                <div key={t.team}>
                  <div className="flex justify-between text-[13px]"><span>{t.team}</span><span className={cn('tabular-nums', t.done < t.staff ? 'text-amber-700' : 'text-muted')}>{t.done} / {t.staff}</span></div>
                  <Progress value={(t.done / t.staff) * 100} tone={t.done === t.staff ? 'success' : 'warning'} className="mt-1.5 h-1.5" />
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <CardHeader icon={<UserCheck />} title="Data subject requests (counts only)" subtitle="Raised by patients with their hospital, fulfilled with platform tooling · last 90 days" />
            <div className="h-56 px-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={d.dsr.map((x) => ({ ...x, name: P.tenantName(x.tenantId) }))} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid {...GRID} />
                  <XAxis dataKey="name" {...AXIS} interval={0} tick={{ fontSize: 10.5, fill: 'var(--chart-axis)' }} />
                  <YAxis {...AXIS} allowDecimals={false} />
                  <Tooltip cursor={{ fill: 'rgba(11,29,38,0.03)' }} content={chartTip()} />
                  <Bar dataKey="access" name="Access" stackId="a" fill="var(--brand)" />
                  <Bar dataKey="correction" name="Correction" stackId="a" fill={C2} />
                  <Bar dataKey="erasure" name="Erasure" stackId="a" fill={C3} />
                  <Bar dataKey="portability" name="Portability" stackId="a" fill={C4} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="px-5 pb-5 pt-2">
              {d.dsr.some((x) => x.overdue) && <p className="text-[12.5px] text-amber-700 flex items-center gap-1.5"><AlertTriangle className="size-3.5" /> 1 access request at Narayani MCTH past its 30-day deadline — hospital DPO notified.</p>}
              <NoPhiNote className="mt-2">Counts only; request contents stay with the hospital.</NoPhiNote>
            </div>
          </Card>
          <Card className="xl:col-span-2">
            <CardHeader icon={<Siren />} title="Breach notification playbook" subtitle="Roles across vendor, operator and hospital — rehearsed twice a year (last tabletop 44 days ago)" action={<Button size="sm" variant="secondary" onClick={() => setDrill(true)}>Run tabletop</Button>} />
            <ol className="px-5 pb-5 grid md:grid-cols-2 xl:grid-cols-3 gap-3">
              {d.playbook.map((p, i) => (
                <li key={p.step} className="rounded-xl border border-line p-3.5">
                  <div className="flex items-center gap-2"><span className="size-6 rounded-full bg-panel text-white grid place-items-center text-[12px] font-semibold">{i + 1}</span><span className="text-sm font-semibold">{p.step}</span><Badge className="ml-auto">{p.within}</Badge></div>
                  <p className="text-[12.5px] text-muted mt-2 leading-relaxed">{p.detail}</p>
                  <div className="text-[11.5px] mt-2"><b>Owner:</b> {p.owner}</div>
                </li>
              ))}
            </ol>
          </Card>
        </div>}
      </div>}

      <Modal open={pack} onClose={() => setPack(false)} title="Trust pack" subtitle={`For ${OPERATOR.short} and hospital procurement / IT security reviews`} footer={<><Button variant="ghost" onClick={() => setPack(false)}>Close</Button><Button icon={<Download className="size-4" />} onClick={() => { setPack(false); toast.success('Trust pack (7 documents, watermarked “Second Option Health — confidential”) download started') }}>Download</Button></>}>
        <ul className="space-y-2 text-[13.5px]">
          {['ISO 27001 certificate & Statement of Applicability', 'SOC 2 Type II report (NDA)', 'Penetration test executive summary (CREST, 19 days ago)', 'Sub-processor list & DPA template v3.0', 'HIPAA BAA template v3', 'Data residency & encryption whitepaper', 'Completed CAIQ v4 questionnaire'].map((x) => <li key={x} className="flex gap-2"><FileCheck2 className="size-4 text-brand shrink-0 mt-0.5" />{x}</li>)}
        </ul>
      </Modal>
      <Modal open={drill} onClose={() => setDrill(false)} title="Breach tabletop" subtitle="Simulated scenario — nothing is sent outside the exercise" size="lg" footer={<><Button variant="ghost" onClick={() => setDrill(false)}>Cancel</Button><Button icon={<ShieldAlert className="size-4" />} onClick={() => { setDrill(false); toast.success('Tabletop TT-2026-04 scheduled with SOH DPO, CISO and 2 hospital DPOs') }}>Schedule tabletop</Button></>}>
        <div className="space-y-3 text-[13.5px]">
          <p><b>Scenario:</b> a support engineer’s laptop is stolen with a cached admin session for one hospital (config scope, no PHI). Walk through steps 1–6 with timings against GDPR Art. 33, India DPDP and Nepal Individual Privacy Act obligations.</p>
          <p className="text-muted">Participants: {VENDOR.short} CISO & on-call, {OPERATOR.short} DPO & CSM, hospital DPO. Output: timed log, gaps, and an evidence pack for ISO 27001 A.5.26.</p>
        </div>
      </Modal>
    </>
  )
}

function Findings({ findings, vulns, onChange }: { findings: P.Finding[]; vulns: typeof P.VULNS; onChange: (f: P.Finding) => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const [scan, setScan] = useState(false)
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader icon={<Bug />} title="Pen-test & bug-bounty findings" subtitle="SLA: critical 7 d · high 30 d · medium 60 d · low 90 d" />
        <Table head={['Finding', 'Severity', 'Source', 'Asset', 'SLA', 'Status']}>
          {findings.map((f) => {
            const left = f.slaDays - Math.round((Date.now() - new Date(f.found).getTime()) / 864e5)
            return (
              <tr key={f.id}>
                <Td className="min-w-[280px]"><div className="font-mono text-[11.5px] text-muted">{f.id}</div><div className="text-[13px]">{f.title}</div></Td>
                <Td>{sevBadge(f.severity)}</Td>
                <Td className="text-[12.5px] min-w-[150px]">{f.source}</Td>
                <Td className="text-[12.5px] min-w-[140px]">{f.asset}</Td>
                <Td className={cn('tabular-nums whitespace-nowrap text-[12.5px]', f.status !== 'fixed' && f.status !== 'risk-accepted' && left <= 10 && 'text-rose-600 font-semibold')}>{f.status === 'fixed' ? 'Met' : f.status === 'risk-accepted' ? 'Accepted' : `${left} d left`}</Td>
                <Td className="min-w-[150px]">
                  <Select value={f.status} disabled={busy === f.id} onChange={async (e) => { const st = e.target.value as P.Finding['status']; setBusy(f.id); await P.updateFinding(f.id, st); onChange({ ...f, status: st }); setBusy(null); toast.success(`${f.id} → ${st}`) }} className="h-8 text-[12.5px]" aria-label={`Status of ${f.id}`}>
                    {['open', 'in-progress', 'fixed', 'risk-accepted'].map((s) => <option key={s} value={s}>{s}</option>)}
                  </Select>
                </Td>
              </tr>
            )
          })}
        </Table>
      </Card>
      <Card>
        <CardHeader icon={<ScanSearch />} title="Vulnerability scans" subtitle="Continuous; criticals block release" action={<Button size="sm" variant="secondary" icon={<RefreshCw className="size-3.5" />} loading={scan} onClick={async () => { setScan(true); await P.fakeCall(2200); setScan(false); toast.success('Rescan complete — no new critical or high findings') }}>Rescan</Button>} />
        <Table head={['Asset', 'Critical', 'High', 'Medium', 'Low', 'Tool', 'Scanned']}>
          {vulns.map((v) => (
            <tr key={v.asset}>
              <Td className="font-medium min-w-[200px]">{v.asset}</Td>
              <Td className="tabular-nums">{v.critical}</Td>
              <Td className={cn('tabular-nums', v.high > 0 && 'text-rose-600 font-semibold')}>{v.high}</Td>
              <Td className="tabular-nums">{v.medium}</Td>
              <Td className="tabular-nums text-muted">{v.low}</Td>
              <Td className="text-[12.5px]">{v.tool}</Td>
              <Td className="text-[12.5px] whitespace-nowrap">{fmtDate(v.scanned, { day: 'numeric', month: 'short' })}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  )
}

function KeysCard({ keys }: { keys: typeof P.KEYS }) {
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  return (
    <Card>
      <CardHeader icon={<KeyRound />} title="Key rotation schedule" subtitle="Customer-managed (BYOK) keys are rotated by the hospital; we monitor and alert" />
      <Table head={['Key', 'Type', 'Rotation', 'Last', 'Next', '']}>
        {keys.map((k) => {
          const byok = k.name.startsWith('BYOK')
          return (
            <tr key={k.name}>
              <Td className="font-medium min-w-[200px]">{k.name}<div className="text-[11.5px] text-muted font-normal">{k.owner}</div></Td>
              <Td className="text-[12.5px] min-w-[160px]">{k.type}</Td>
              <Td className="text-[12.5px] min-w-[140px]">{k.rotation}</Td>
              <Td className="text-[12.5px] whitespace-nowrap">{fmtDate(k.last, { day: 'numeric', month: 'short' })}</Td>
              <Td className={cn('text-[12.5px] whitespace-nowrap', P.daysUntil(k.next) <= 30 && 'text-amber-700 font-semibold')}>{fmtDate(k.next, { day: 'numeric', month: 'short' })}</Td>
              <Td>{byok ? <Badge tone="info">Customer</Badge> : <Button size="sm" variant="secondary" loading={busy === k.name} onClick={async () => { setBusy(k.name); await P.rotateKey(); setBusy(null); toast.success(`${k.name} rotated — previous version kept for decrypt-only for 30 d`) }}>Rotate now</Button>}</Td>
            </tr>
          )
        })}
      </Table>
    </Card>
  )
}
