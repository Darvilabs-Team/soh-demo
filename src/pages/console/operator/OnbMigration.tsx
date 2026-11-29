import { useRef, useState } from 'react'
import { AlertTriangle, ArrowRight, Check, CheckCircle2, Database, Download, FileSpreadsheet, RotateCcw, Upload, XCircle } from '../../../components/icons'
import { Badge, Button, Card, CardHeader, Progress, Segmented, Select, Table, Td, Toggle } from '../../../components/ui'
import { useToast } from '../../../lib/hooks'
import { cn } from '../../../lib/utils'
import { H, op, type MigrationRun, type Project } from '../../../lib/mock/operator'
import { MiniStat, fmtD } from './kit'

type Dataset = MigrationRun['dataset']
type Target = { id: string; label: string; required: boolean }
const TARGETS: Record<Dataset, Target[]> = {
  patients: [
    { id: 'mrn', label: 'Hospital MRN', required: true }, { id: 'given', label: 'Given name', required: true }, { id: 'family', label: 'Family name', required: true },
    { id: 'dob', label: 'Date of birth', required: true }, { id: 'sex', label: 'Sex', required: true }, { id: 'phone', label: 'Mobile (E.164)', required: true },
    { id: 'email', label: 'Email', required: false }, { id: 'address', label: 'Address line', required: false }, { id: 'blood', label: 'Blood group', required: false }, { id: 'nid', label: 'National ID / Aadhaar / NID', required: false },
  ],
  providers: [
    { id: 'code', label: 'Provider code', required: true }, { id: 'name', label: 'Full name', required: true }, { id: 'specialty', label: 'Specialty', required: true }, { id: 'dept', label: 'Department', required: true },
    { id: 'council', label: 'Medical council reg. no.', required: true }, { id: 'phone', label: 'Mobile', required: false }, { id: 'email', label: 'Work email', required: true }, { id: 'fee', label: 'Consult fee', required: false },
  ],
  'price list': [
    { id: 'code', label: 'Service code', required: true }, { id: 'name', label: 'Service name', required: true }, { id: 'dept', label: 'Department', required: true }, { id: 'price', label: 'Price', required: true },
    { id: 'tax', label: 'Tax category', required: true }, { id: 'duration', label: 'Duration (min)', required: false }, { id: 'online', label: 'Online bookable', required: false },
  ],
}
const SAMPLE: Record<Dataset, { file: string; rows: number; cols: string[]; sample: string[] }> = {
  patients: { file: 'patient_master_export_2026-11-26.csv', rows: 48640, cols: ['HOSP_NO', 'FIRST_NAME', 'LAST_NAME', 'DOB', 'GENDER', 'MOBILE_NO', 'EMAIL_ID', 'ADDRESS1', 'BLOOD_GRP', 'NATIONAL_ID', 'REG_DATE'], sample: ['CK-0048211', 'Mary', 'Varghese', '14/03/1961', 'F', '9847012345', 'mary.v@gmail.com', 'Kaloor, Kochi', 'B+', 'XXXX-XXXX-4412', '02/01/2019'] },
  providers: { file: 'doctor_roster.csv', rows: 64, cols: ['DR_CODE', 'DOCTOR_NAME', 'SPECIALITY', 'DEPT', 'REG_NO', 'MOBILE', 'EMAIL', 'OPD_FEE'], sample: ['D-031', 'Dr. Thomas Kurian', 'Nephrology', 'Nephrology', 'TCMC 41522', '9846123456', 'thomas.k@coastalkidney.in', '800'] },
  'price list': { file: 'hospital_tariff_2026.csv', rows: 812, cols: ['SERVICE_CODE', 'SERVICE_DESC', 'DEPARTMENT', 'RATE', 'GST_CAT', 'DURATION', 'WEB_BOOKING'], sample: ['NEPH-HD-01', 'Haemodialysis session (4 h)', 'Nephrology', '2400', 'EXEMPT-HC', '240', 'N'] },
}
const AUTO: Record<string, string> = {
  HOSP_NO: 'mrn', FIRST_NAME: 'given', LAST_NAME: 'family', DOB: 'dob', GENDER: 'sex', MOBILE_NO: 'phone', EMAIL_ID: 'email', ADDRESS1: 'address', BLOOD_GRP: 'blood', NATIONAL_ID: 'nid',
  DR_CODE: 'code', DOCTOR_NAME: 'name', SPECIALITY: 'specialty', DEPT: 'dept', REG_NO: 'council', MOBILE: 'phone', EMAIL: 'email', OPD_FEE: 'fee',
  SERVICE_CODE: 'code', SERVICE_DESC: 'name', DEPARTMENT: 'dept', RATE: 'price', GST_CAT: 'tax', DURATION: 'duration', WEB_BOOKING: 'online',
}
const ISSUES: Record<Dataset, { row: number; col: string; value: string; msg: string; level: 'error' | 'warning' }[]> = {
  patients: [
    { row: 1184, col: 'DOB', value: '31/02/1978', msg: 'Invalid date', level: 'error' },
    { row: 2207, col: 'MOBILE_NO', value: '98470', msg: 'Phone too short — cannot send OTP', level: 'error' },
    { row: 4410, col: 'HOSP_NO', value: 'CK-0031177', msg: 'Duplicate MRN (also row 4409) — merge decision needed', level: 'error' },
    { row: 7731, col: 'GENDER', value: 'U', msg: 'Unknown sex value — mapped to “unknown”', level: 'warning' },
    { row: 9012, col: 'EMAIL_ID', value: 'na', msg: 'Not an email — field left blank', level: 'warning' },
    { row: 12054, col: 'MOBILE_NO', value: '9847012345', msg: 'Same phone as 3 other patients (family) — will link as family members', level: 'warning' },
    { row: 15520, col: 'DOB', value: '01/01/1900', msg: 'Placeholder DOB — age will show as unknown', level: 'warning' },
    { row: 21877, col: 'FIRST_NAME', value: '', msg: 'Given name missing', level: 'error' },
    { row: 30311, col: 'NATIONAL_ID', value: '4412-88', msg: 'Malformed ID — field dropped (non-blocking)', level: 'warning' },
  ],
  providers: [
    { row: 17, col: 'REG_NO', value: 'TCMC 4152', msg: 'Council number not found in register — verify before activation', level: 'error' },
    { row: 22, col: 'EMAIL', value: 'drjoseph@gmail.com', msg: 'Personal email domain — SSO will not apply', level: 'warning' },
    { row: 41, col: 'OPD_FEE', value: '', msg: 'Fee blank — department default applied', level: 'warning' },
    { row: 58, col: 'SPECIALITY', value: 'Uro', msg: 'Mapped to “Urology”', level: 'warning' },
  ],
  'price list': [
    { row: 88, col: 'RATE', value: '1,200.00/-', msg: 'Non-numeric price', level: 'error' },
    { row: 214, col: 'SERVICE_CODE', value: 'LAB-CRT-02', msg: 'Duplicate service code', level: 'error' },
    { row: 507, col: 'GST_CAT', value: 'GST5', msg: 'Unknown tax category — expected EXEMPT-HC, GST18', level: 'error' },
    { row: 611, col: 'DEPARTMENT', value: 'Nephro', msg: 'Mapped to “Nephrology”', level: 'warning' },
    { row: 702, col: 'DURATION', value: '0', msg: 'Zero duration — default 15 min used', level: 'warning' },
  ],
}

type Step = 1 | 2 | 3 | 4
export default function OnbMigration({ p, onChange }: { p: Project; onChange: (p: Project) => void }) {
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [ds, setDs] = useState<Dataset>('patients')
  const [step, setStep] = useState<Step>(1)
  const [file, setFile] = useState<{ name: string; rows: number; cols: string[]; sample: string[] } | null>(null)
  const [map, setMap] = useState<Record<string, string>>({})
  const [validating, setValidating] = useState(false)
  const [result, setResult] = useState<{ rows: number; ok: number; warnings: number; errors: number } | null>(null)
  const [skipErr, setSkipErr] = useState(true)
  const [mode, setMode] = useState<'dry-run' | 'import'>('dry-run')
  const [progress, setProgress] = useState<number | null>(null)
  const [finished, setFinished] = useState<MigrationRun | null>(null)

  const reset = (d: Dataset = ds) => { setDs(d); setStep(1); setFile(null); setMap({}); setResult(null); setProgress(null); setFinished(null) }
  const load = (f: { name: string; rows: number; cols: string[]; sample: string[] }) => {
    setFile(f)
    const m: Record<string, string> = {}
    f.cols.forEach((c) => { const k = AUTO[c.toUpperCase().replace(/\s+/g, '_')]; if (k && TARGETS[ds].some((t) => t.id === k)) m[c] = k })
    setMap(m); setStep(2)
    toast.info(`${f.name}: ${f.rows.toLocaleString('en-IN')} rows, ${f.cols.length} columns — ${Object.keys(m).length} auto-mapped`)
  }
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fl = e.target.files?.[0]; if (!fl) return
    const text = await fl.text()
    const lines = text.split(/\r?\n/).filter((l) => l.trim())
    if (lines.length < 2) { toast.error('The file has no data rows'); return }
    const split = (l: string) => l.split(',').map((x) => x.replace(/^"|"$/g, '').trim())
    load({ name: fl.name, rows: lines.length - 1, cols: split(lines[0]), sample: split(lines[1]) })
    e.target.value = ''
  }
  const missing = TARGETS[ds].filter((t) => t.required && !Object.values(map).includes(t.id))
  const validate = async () => {
    if (!file) return
    setValidating(true)
    const r = await op.validateMigration(ds, file.rows)
    setValidating(false); setResult(r); setStep(3)
  }
  const run = async () => {
    if (!file || !result) return
    setStep(4); setProgress(0)
    const target = skipErr ? result.rows - result.errors : result.rows
    for (let i = 1; i <= 20; i++) { await new Promise((r) => setTimeout(r, 120 + Math.random() * 120)); setProgress(Math.round((i / 20) * target)) }
    const item = await op.recordMigration(p.hospitalId, { dataset: ds, file: file.name, rows: result.rows, ok: result.ok, warnings: result.warnings, errors: result.errors, mode, status: 'completed' })
    onChange({ ...p, migrations: [item, ...p.migrations] })
    setFinished(item)
    toast.success(mode === 'dry-run' ? `Dry run complete — nothing written to ${H(p.hospitalId).short}'s live tenant` : `${target.toLocaleString('en-IN')} ${ds} imported into ${H(p.hospitalId).short}`)
  }
  const downloadErrors = () => {
    const rows = [['row', 'column', 'value', 'level', 'message'], ...ISSUES[ds].map((i) => [i.row, i.col, i.value, i.level, i.msg])]
    const blob = new Blob([rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${p.hospitalId}_${ds.replace(' ', '_')}_error_report.csv`; a.click(); URL.revokeObjectURL(a.href)
    toast.success('Error report downloaded')
  }

  const STEPS = ['Upload CSV', 'Map columns', 'Validate', 'Import']
  return (
    <div className="space-y-6">
      <Card className="animate-fade-up">
        <CardHeader title="Data migration" subtitle="Upload a CSV extract, map columns to the platform model, validate, then dry-run or import" icon={<Database />}
          action={<Segmented value={ds} onChange={(v) => reset(v)} options={[{ id: 'patients', label: 'Patients' }, { id: 'providers', label: 'Providers' }, { id: 'price list', label: 'Price list' }]} />} />
        <div className="px-5 pb-5">
          <ol className="flex flex-wrap items-center gap-2 mb-5">
            {STEPS.map((s, i) => (
              <li key={s} className="flex items-center gap-2">
                <span className={cn('inline-flex items-center gap-2 h-8 px-3 rounded-lg text-[13px] font-medium', step > i + 1 ? 'bg-brand-50 text-brand-700' : step === i + 1 ? 'bg-panel text-white' : 'bg-stone-100 text-muted')}>
                  {step > i + 1 ? <Check className="size-3.5" /> : <span className="tabular-nums">{i + 1}</span>}{s}
                </span>
                {i < STEPS.length - 1 && <ArrowRight className="size-3.5 text-stone-300" />}
              </li>
            ))}
          </ol>

          {step === 1 && (
            <div className="rounded-2xl border-2 border-dashed border-stone-300 p-8 text-center">
              <FileSpreadsheet className="size-10 mx-auto text-stone-400" />
              <div className="mt-3 font-semibold">Upload the {ds} extract</div>
              <p className="text-[13px] text-muted mt-1 max-w-md mx-auto">UTF-8 CSV with a header row. Files are encrypted at rest in the {H(p.hospitalId).country === 'UAE' ? 'me-central-1' : 'ap-south-1'} staging bucket and deleted 14 days after go-live.</p>
              <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={onFile} />
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <Button icon={<Upload className="size-4" />} onClick={() => fileRef.current?.click()}>Choose CSV file</Button>
                <Button variant="secondary" onClick={() => load({ name: SAMPLE[ds].file, rows: SAMPLE[ds].rows, cols: SAMPLE[ds].cols, sample: SAMPLE[ds].sample })}>Use latest file from hospital SFTP</Button>
              </div>
            </div>
          )}

          {step === 2 && file && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div className="text-[13.5px]"><span className="font-medium">{file.name}</span> <span className="text-muted">· {file.rows.toLocaleString('en-IN')} rows · {file.cols.length} columns</span></div>
                {missing.length > 0 ? <Badge tone="danger">{missing.length} required field{missing.length > 1 ? 's' : ''} unmapped: {missing.map((m) => m.label).join(', ')}</Badge> : <Badge tone="success" dot>All required fields mapped</Badge>}
              </div>
              <div className="rounded-xl border border-line overflow-hidden">
                <Table head={['Source column', 'Sample value', 'Maps to', '']}>
                  {file.cols.map((c, i) => (
                    <tr key={c}>
                      <Td className="font-mono text-[12.5px] whitespace-nowrap">{c}</Td>
                      <Td className="text-[13px] text-muted whitespace-nowrap max-w-[220px] truncate">{file.sample[i] ?? ''}</Td>
                      <Td className="min-w-[220px]">
                        <Select value={map[c] ?? ''} onChange={(e) => setMap((m) => { const n = { ...m }; if (e.target.value) n[c] = e.target.value; else delete n[c]; return n })} className="h-9">
                          <option value="">— Ignore column —</option>
                          {TARGETS[ds].map((t) => <option key={t.id} value={t.id}>{t.label}{t.required ? ' *' : ''}</option>)}
                        </Select>
                      </Td>
                      <Td>{map[c] ? (AUTO[c.toUpperCase()] === map[c] ? <Badge tone="ai">Auto</Badge> : <Badge tone="brand">Manual</Badge>) : <span className="text-[12px] text-muted">Ignored</span>}</Td>
                    </tr>
                  ))}
                </Table>
              </div>
              <div className="flex flex-wrap justify-between gap-2 mt-4">
                <Button variant="ghost" icon={<RotateCcw className="size-4" />} onClick={() => reset()}>Start over</Button>
                <Button disabled={missing.length > 0} loading={validating} onClick={validate}>Validate {file.rows.toLocaleString('en-IN')} rows</Button>
              </div>
            </>
          )}

          {step >= 3 && result && file && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                <MiniStat label="Rows in file" value={result.rows.toLocaleString('en-IN')} />
                <MiniStat label="Valid" value={result.ok.toLocaleString('en-IN')} tone="success" hint={`${((result.ok / result.rows) * 100).toFixed(1)}%`} />
                <MiniStat label="Warnings" value={result.warnings.toLocaleString('en-IN')} tone="warning" hint="Imported with fixes" />
                <MiniStat label="Errors" value={result.errors.toLocaleString('en-IN')} tone="danger" hint={skipErr ? 'Will be skipped' : 'Will block import'} />
              </div>
              {step === 3 && <>
                <div className="rounded-xl border border-line overflow-hidden mb-4">
                  <div className="flex items-center justify-between px-4 py-2.5 bg-stone-50 border-b border-line text-[13px]"><span className="font-medium">Issues (first {ISSUES[ds].length} shown)</span><Button size="sm" variant="ghost" icon={<Download className="size-3.5" />} onClick={downloadErrors}>Error report CSV</Button></div>
                  <Table head={['Row', 'Column', 'Value', 'Issue']}>
                    {ISSUES[ds].map((i) => (
                      <tr key={i.row + i.col}>
                        <Td className="tabular-nums font-mono text-[12.5px]">{i.row.toLocaleString('en-IN')}</Td>
                        <Td className="font-mono text-[12.5px] whitespace-nowrap">{i.col}</Td>
                        <Td className="text-[13px] whitespace-nowrap">{i.value || <span className="text-muted italic">empty</span>}</Td>
                        <Td className="text-[13px] min-w-[260px]"><span className={cn('inline-flex items-start gap-1.5', i.level === 'error' ? 'text-rose-700' : 'text-amber-700')}>{i.level === 'error' ? <XCircle className="size-3.5 mt-0.5 shrink-0" /> : <AlertTriangle className="size-3.5 mt-0.5 shrink-0" />}{i.msg}</span></Td>
                      </tr>
                    ))}
                  </Table>
                </div>
                <div className="grid sm:grid-cols-2 gap-4 items-start">
                  <Toggle checked={skipErr} onChange={setSkipErr} label="Skip rows with errors" description={`${result.errors} rows go to the error report for the hospital to fix and re-send`} />
                  <div className="sm:justify-self-end"><Segmented value={mode} onChange={setMode} options={[{ id: 'dry-run', label: 'Dry run (no writes)' }, { id: 'import', label: 'Import to tenant' }]} /></div>
                </div>
                <div className="flex flex-wrap justify-between gap-2 mt-4">
                  <Button variant="ghost" onClick={() => setStep(2)}>Back to mapping</Button>
                  <Button disabled={!skipErr && result.errors > 0} onClick={run} variant={mode === 'import' ? 'primary' : 'secondary'}>{mode === 'dry-run' ? 'Start dry run' : `Import ${(skipErr ? result.rows - result.errors : result.rows).toLocaleString('en-IN')} rows`}</Button>
                </div>
              </>}
              {step === 4 && progress !== null && (
                <div className="rounded-2xl border border-line p-5">
                  <div className="flex items-center justify-between text-[13.5px] mb-2"><span className="font-medium">{finished ? (mode === 'dry-run' ? 'Dry run complete' : 'Import complete') : mode === 'dry-run' ? 'Running dry run…' : 'Importing…'}</span><span className="tabular-nums text-muted">{progress.toLocaleString('en-IN')} / {(skipErr ? result.rows - result.errors : result.rows).toLocaleString('en-IN')}</span></div>
                  <Progress value={(progress / (skipErr ? result.rows - result.errors : result.rows)) * 100} tone={finished ? 'success' : 'brand'} />
                  {finished && (
                    <div className="mt-4 grid sm:grid-cols-3 gap-3 text-[13px]">
                      <div className="rounded-xl bg-emerald-50 ring-1 ring-emerald-200 p-3 flex gap-2"><CheckCircle2 className="size-4 text-emerald-600 mt-0.5" /><div><div className="font-medium">Reconciliation</div><div className="text-muted">Source {result.rows.toLocaleString('en-IN')} = written {(result.rows - result.errors).toLocaleString('en-IN')} + rejected {result.errors}</div></div></div>
                      <div className="rounded-xl bg-stone-50 ring-1 ring-line p-3"><div className="font-medium">{ds === 'patients' ? 'Family links created' : ds === 'providers' ? 'Pending council check' : 'Services online-bookable'}</div><div className="text-muted tabular-nums">{ds === 'patients' ? '1,904 households' : ds === 'providers' ? '1 provider' : '214 services'}</div></div>
                      <div className="rounded-xl bg-stone-50 ring-1 ring-line p-3"><div className="font-medium">Run ID</div><div className="text-muted font-mono">{finished.id} · {finished.mode}</div></div>
                      <div className="sm:col-span-3 flex justify-end"><Button variant="secondary" onClick={() => reset()}>New upload</Button></div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </Card>

      <Card className="animate-fade-up">
        <CardHeader title="Migration history" subtitle="Dry runs and imports for this project" icon={<FileSpreadsheet />} />
        {p.migrations.length ? (
          <Table head={['Run', 'Dataset', 'File', 'Mode', 'Rows', 'OK', 'Warnings', 'Errors', 'When']}>
            {p.migrations.map((m) => (
              <tr key={m.id}>
                <Td className="font-mono text-[12.5px]">{m.id}</Td>
                <Td className="capitalize whitespace-nowrap">{m.dataset}</Td>
                <Td className="font-mono text-[12px] whitespace-nowrap">{m.file}</Td>
                <Td><Badge tone={m.mode === 'import' ? 'brand' : 'neutral'}>{m.mode}</Badge></Td>
                <Td className="tabular-nums">{m.rows.toLocaleString('en-IN')}</Td>
                <Td className="tabular-nums text-emerald-700">{m.ok.toLocaleString('en-IN')}</Td>
                <Td className="tabular-nums text-amber-700">{m.warnings}</Td>
                <Td className="tabular-nums text-rose-700">{m.errors}</Td>
                <Td className="whitespace-nowrap text-muted">{fmtD(m.at)} · {m.by}</Td>
              </tr>
            ))}
          </Table>
        ) : <div className="px-5 pb-6 text-[13.5px] text-muted">No migration runs yet. Patient extracts are usually received in the Data migration stage (week 3–4).</div>}
      </Card>
    </div>
  )
}
