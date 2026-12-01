import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Building2, CalendarCheck2, Check, Clock, Crown, Headset, Search, Sparkles, Stethoscope, UserPlus, UserRound, Wallet } from '../../../components/icons'
import { AIBadge, Avatar, Badge, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Segmented, Select, Skeleton } from '../../../components/ui'
import { at, type Mode } from '../../../lib/data'
import { useToast } from '../../../lib/hooks'
import {
  CC_PATIENTS, LIVE, PLAYBOOKS, PROFILES, canTakeCalls, ccApi, fee, hospitalNow, maskPhone, slotIso, slotsFor, type CcDoctor, type CcPatient, type SearchHit,
} from '../../../lib/mock/callcentre'
import { assignOrderSlot, getDoctorOpsRule, useHospitalOps, type ConsultationOrder } from '../../../lib/mock/hospitalOps'
import { NETWORK, hospitalById } from '../../../lib/mock/network'
import { HospitalMark } from '../../../components/HospitalLogo'
import { ago, cn, fmtDate, fmtDay, fmtTime, money } from '../../../lib/utils'
import { bookAppointment, smsPreview, type BookResult } from './booking'
import { BookDone } from './CallModals'
import { HospitalTag } from './shared'

const STEPS = ['Hospital', 'Department', 'Doctor', 'Patient', 'Slot & mode', 'Payment', 'Confirm'] as const
const dayLabel = (d: number) => (d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : new Date(Date.now() + d * 864e5).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }))
const MODE_LABEL: Record<Mode, string> = { 'in-person': 'In person', video: 'Video', text: 'Text' }
const EXAMPLES = ['Cardiologist tomorrow, Nepali-speaking, Pokhara or Kathmandu', 'Paediatrician today in Lalitpur', 'Hindi-speaking cardiologist tomorrow', 'Orthopaedic doctor in Pokhara']

type NewPatient = { name: string; phone: string; age: string; sex: 'F' | 'M'; language: string }

export default function CcBookings() {
  const toast = useToast()
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [hid, setHid] = useState<string>('')
  const [dept, setDept] = useState<string>('')
  const [doc, setDoc] = useState<CcDoctor | null>(null)
  const [patient, setPatient] = useState<CcPatient | null>(null)
  const [np, setNp] = useState<NewPatient | null>(null)
  const [lookup, setLookup] = useState('')
  const [day, setDay] = useState(1)
  const [slot, setSlot] = useState('')
  const [mode, setMode] = useState<Mode>('in-person')
  const [pay, setPay] = useState<'later' | 'link'>('later')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<BookResult | null>(null)
  const [history, setHistory] = useState<BookResult[]>([])
  const [q, setQ] = useState(EXAMPLES[0])
  const [search, setSearch] = useState<{ hits: SearchHit[]; parsed: string[] } | null>(null)
  const [searching, setSearching] = useState(false)

  const h = hid ? hospitalById(hid) : undefined
  const prof = hid ? PROFILES[hid] : undefined
  const depts = useMemo(() => (prof ? [...new Set(prof.doctors.map((d) => d.department))] : []), [prof])
  const docs = prof ? prof.doctors.filter((d) => !dept || d.department === dept) : []
  const patients = CC_PATIENTS.filter((p) => p.hospitalId === hid && (!lookup || `${p.name} ${p.mrn} ${p.phone}`.toLowerCase().includes(lookup.toLowerCase().trim())))
  const patientName = patient?.name ?? np?.name ?? ''
  const lang = patient?.language ?? np?.language ?? 'English'
  const payAllowed = hid ? PLAYBOOKS[hid].permissions.find((p) => p.key === 'payments')?.allowed : false
  const videoAllowed = hid ? PLAYBOOKS[hid].permissions.find((p) => p.key === 'video')?.allowed : false

  const reset = () => { setStep(0); setHid(''); setDept(''); setDoc(null); setPatient(null); setNp(null); setLookup(''); setDay(1); setSlot(''); setMode('in-person'); setPay('later'); setReason(''); setDone(null) }
  const canNext = [!!hid, !!dept, !!doc, !!patient || !!(np && np.name.trim().length > 2 && np.phone.replace(/\D/g, '').length >= 9), !!slot, true, true][step]
  const runSearch = async (text = q) => {
    setSearching(true)
    try { setSearch(await ccApi.crossSearch(text)) } finally { setSearching(false) }
  }
  const pickHit = (hit: SearchHit, s: string) => {
    setHid(hit.hospital.id); setDept(hit.doctor.department); setDoc(hit.doctor); setDay(hit.day); setSlot(s); setPatient(null); setNp(null); setDone(null); setStep(3)
    toast.info(`${hit.doctor.name} · ${dayLabel(hit.day)} ${s} held for 5 minutes. Now identify the patient.`)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const confirm = async () => {
    if (!h || !doc || !slot) return
    setBusy(true)
    try {
      const r = await bookAppointment({ hospitalId: h.id, doctor: doc, apiPatientId: patient?.apiPatientId, patientName, day, slot, mode, pay, reason })
      setDone(r); setHistory((x) => [r, ...x])
      toast.success(r.inSchedule ? `Booked ${r.ref} · visible in ${h.short}'s schedule` : `Booked ${r.ref} at ${h.short}`)
    } finally { setBusy(false) }
  }
  const preview: BookResult | null = h && doc && slot ? { ref: 'REF-PENDING', start: slotIso(day, slot), inSchedule: hid === 'h-meridian', hospitalId: h.id, doctor: doc, mode, pay, patientName: patientName || 'Patient' } : null

  return (
    <div>
      <PageHeader eyebrow="Second Option Health · Contact centre" title="Book for any hospital" subtitle="Book into any live hospital in the network, on that hospital's behalf — and assign exact visiting slots for VIP Consultation Orders."
        actions={<Button variant="secondary" icon={<Headset className="size-4" />} onClick={() => nav('/app/agent-desk')}>Back to agent desk</Button>} />

      {/* VIP Consultation Orders Queue (Order-mode visiting doctors) */}
      <VipConsultationOrdersQueue className="mb-5" />

      {/* cross-hospital search */}
      <Card className="mb-5 animate-fade-up overflow-hidden">
        <div className="p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-2"><span className="font-semibold text-[15px]">Search across hospitals</span><AIBadge>Natural language</AIBadge></div>
          <form className="flex flex-col sm:flex-row gap-2" onSubmit={(e) => { e.preventDefault(); runSearch() }}>
            <Input className="flex-1" icon={<Search />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Cardiologist tomorrow, Nepali-speaking, Pokhara or Kathmandu" aria-label="Search across hospitals" />
            <Button type="submit" loading={searching} icon={<Sparkles className="size-4" />}>Find slots</Button>
          </form>
          <div className="mt-2 flex gap-1.5 overflow-x-auto scroll-thin pb-1">{EXAMPLES.map((e) => <button key={e} type="button" onClick={() => { setQ(e); runSearch(e) }} className="shrink-0 text-[12px] h-7 px-2.5 rounded-lg border border-line hover:border-brand-200 cursor-pointer">{e}</button>)}</div>
        </div>
        {(searching || search) && (
          <div className="border-t border-line">
            {searching ? <div className="p-4 grid md:grid-cols-2 gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div> : search && (
              <div className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-1.5 mb-3 text-[12.5px]"><span className="text-muted">Understood as</span>{search.parsed.map((p) => <Badge key={p} tone="ai">{p}</Badge>)}<span className="ml-auto text-muted">{search.hits.length} doctors · {new Set(search.hits.map((x) => x.hospital.id)).size} hospitals</span></div>
                {search.hits.length ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {search.hits.map((hit) => (
                      <div key={hit.doctor.id} className="min-w-0 rounded-2xl border border-line p-3.5">
                        <div className="flex items-start gap-3">
                          <Avatar name={hit.doctor.name} size={36} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2"><span className="font-semibold text-[14px] truncate">{hit.doctor.name}</span><span className="text-[13px] font-semibold tabular-nums">{fee(hit.hospital, hit.doctor.fee)}</span></div>
                            <div className="text-[12.5px] text-muted truncate">{hit.doctor.specialty} · speaks {hit.doctor.languages.join(', ')}</div>
                            <div className="mt-1"><HospitalTag h={hit.hospital} /> <span className="text-[12px] text-muted">· {hit.hospital.city}</span></div>
                          </div>
                        </div>
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5"><span className="text-[11.5px] text-muted mr-1">{dayLabel(hit.day)}</span>{hit.slots.map((s) => <button key={s} type="button" onClick={() => pickHit(hit, s)} className="h-7 px-2 rounded-lg border border-line text-[12.5px] tabular-nums hover:bg-brand hover:text-white hover:border-brand cursor-pointer">{s}</button>)}</div>
                      </div>
                    ))}
                  </div>
                ) : <EmptyState icon={<Search />} title="No matching doctors" body="Try another day, drop the language filter or widen the city." />}
              </div>
            )}
          </div>
        )}
      </Card>

      <div className="grid xl:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start">
        <Card className="animate-fade-up overflow-hidden">
          {/* stepper */}
          <div className="px-4 sm:px-5 py-3 border-b border-line flex gap-1 overflow-x-auto scroll-thin">
            {STEPS.map((s, i) => (
              <button key={s} type="button" disabled={i > step || !!done} onClick={() => setStep(i)} className={cn('shrink-0 inline-flex items-center gap-2 h-8 px-2.5 rounded-lg text-[12.5px] font-medium cursor-pointer disabled:cursor-default', i === step && !done ? 'bg-panel text-white' : i < step || done ? 'text-ink' : 'text-muted')}>
                <span className={cn('size-5 rounded-full grid place-items-center text-[11px]', i < step || done ? 'bg-emerald-500 text-white' : i === step ? 'bg-white/20' : 'bg-stone-100')}>{i < step || done ? <Check className="size-3" /> : i + 1}</span>{s}
              </button>
            ))}
          </div>
          <div className="p-4 sm:p-5 min-h-[380px]">
            {done ? (
              <div className="space-y-5">
                <BookDone r={done} lang={lang} />
                <div className="flex flex-wrap gap-2"><Button onClick={reset} icon={<CalendarCheck2 className="size-4" />}>Book another</Button><Button variant="secondary" onClick={() => { setDone(null); setSlot(''); setStep(4) }}>Same patient, another slot</Button></div>
              </div>
            ) : (
              <>
                {step === 0 && (
                  <div className="grid sm:grid-cols-2 2xl:grid-cols-3 gap-3">
                    {NETWORK.map((x) => {
                      const ok = canTakeCalls(x)
                      return (
                        <button key={x.id} type="button" disabled={!ok} onClick={() => { setHid(x.id); setDept(''); setDoc(null); setPatient(null); setNp(null); setSlot(''); setStep(1) }} className={cn('text-left rounded-2xl border p-3.5 transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-55', hid === x.id ? 'border-brand ring-2 ring-brand/15' : 'border-line hover:border-stone-300')}>
                          <div className="flex items-center gap-2.5"><HospitalMark id={x.id} brandColor={x.brand} shortName={x.short} size={32} rounded="lg" /><div className="min-w-0"><div className="font-semibold text-[13.5px] truncate">{x.short}</div><div className="text-[12px] text-muted">{x.city} · {hospitalNow(x)}</div></div></div>
                          <div className="mt-2 flex flex-wrap gap-1">{ok ? <><Badge tone="success" dot>{x.status === 'pilot' ? 'Pilot' : 'Live'}</Badge><Badge>{PROFILES[x.id].doctors.length} doctors</Badge></> : <Badge tone={x.status === 'onboarding' ? 'warning' : 'neutral'}>{x.status === 'onboarding' ? 'Onboarding: not bookable yet' : 'Suspended'}</Badge>}</div>
                        </button>
                      )
                    })}
                  </div>
                )}
                {step === 1 && prof && (
                  <div>
                    <p className="text-sm text-muted mb-3">Departments at {h?.short} with doctors bookable through the contact centre.</p>
                    <div className="grid sm:grid-cols-2 gap-2">
                      {depts.map((d) => {
                        const n = prof.doctors.filter((x) => x.department === d).length
                        return <button key={d} type="button" onClick={() => { setDept(d); setDoc(null); setStep(2) }} className={cn('flex items-center gap-3 p-3 rounded-xl border text-left cursor-pointer', dept === d ? 'border-brand bg-brand-50/50' : 'border-line hover:border-stone-300')}><Stethoscope className="size-4 text-brand" /><span className="flex-1 text-sm font-medium">{d}</span><span className="text-[12px] text-muted">{n} doctor{n > 1 ? 's' : ''}</span></button>
                      })}
                    </div>
                  </div>
                )}
                {step === 2 && h && (
                  <div className="grid md:grid-cols-2 gap-3">
                    {docs.map((d) => {
                      const next = [...slotsFor(d.id, 0).map((s) => `Today ${s}`), ...slotsFor(d.id, 1).map((s) => `Tomorrow ${s}`)].slice(0, 3)
                      return (
                        <button key={d.id} type="button" onClick={() => { setDoc(d); setMode('in-person'); setStep(3) }} className={cn('text-left rounded-2xl border p-3.5 cursor-pointer', doc?.id === d.id ? 'border-brand ring-2 ring-brand/15' : 'border-line hover:border-stone-300')}>
                          <div className="flex items-start gap-3"><Avatar name={d.name} size={38} /><div className="min-w-0 flex-1"><div className="flex justify-between gap-2"><span className="font-semibold text-[14px]">{d.name}</span><span className="font-semibold tabular-nums text-[13px]">{fee(h, d.fee)}</span></div><div className="text-[12.5px] text-muted">{d.specialty} · {d.days} {d.hours}</div></div></div>
                          <div className="mt-2 flex flex-wrap gap-1">{d.languages.map((l) => <Badge key={l}>{l}</Badge>)}{d.modes.map((m) => <Badge key={m} tone="info">{MODE_LABEL[m]}</Badge>)}</div>
                          <div className="mt-2 text-[12px] text-muted">Next: {next.join(' · ') || 'fully booked for 2 days'}</div>
                        </button>
                      )
                    })}
                  </div>
                )}
                {step === 3 && h && (
                  <div className="space-y-4">
                    <Segmented value={np ? 'new' : 'find'} onChange={(v) => { if (v === 'new') { setPatient(null); setNp({ name: '', phone: '', age: '', sex: 'F', language: h.country === 'India' ? 'Hindi' : 'Nepali' }) } else setNp(null) }} options={[{ id: 'find', label: <><UserRound className="size-3.5" /> Find patient</> }, { id: 'new', label: <><UserPlus className="size-3.5" /> Quick register</> }]} />
                    {!np ? (
                      <div>
                        <Input icon={<Search />} value={lookup} onChange={(e) => setLookup(e.target.value)} placeholder={`Search ${h.short} patients by phone, MRN or name`} />
                        <div className="mt-3 space-y-2">
                          {patients.map((p) => (
                            <button key={p.id} type="button" onClick={() => setPatient(p)} className={cn('w-full flex items-center gap-3 p-3 rounded-xl border text-left cursor-pointer', patient?.id === p.id ? 'border-brand bg-brand-50/50' : 'border-line hover:border-stone-300')}>
                              <Avatar name={p.name} size={34} />
                              <div className="min-w-0 flex-1"><div className="text-sm font-medium truncate">{p.name}</div><div className="text-[12px] text-muted">{p.mrn} · {p.age} y · {maskPhone(p.phone)} · prefers {p.language}</div></div>
                              {patient?.id === p.id && <Check className="size-4 text-brand" />}
                            </button>
                          ))}
                          {!patients.length && <p className="text-sm text-muted py-6 text-center">No {h.short} patient matches “{lookup}”. Use quick register.</p>}
                        </div>
                        <p className="mt-3 text-[12px] text-muted">Only {h.short}'s own patient register is searched. Other hospitals' patients are never visible here.</p>
                      </div>
                    ) : (
                      <div className="grid sm:grid-cols-2 gap-3">
                        <Field label="Full name"><Input value={np.name} onChange={(e) => setNp({ ...np, name: e.target.value })} placeholder="As on citizenship / Aadhaar" /></Field>
                        <Field label="Mobile"><Input value={np.phone} onChange={(e) => setNp({ ...np, phone: e.target.value.replace(/[^\d+ ]/g, '') })} placeholder={h.country === 'India' ? '+91 98xxx xxxxx' : '+977 98xxx xxxxx'} inputMode="tel" /></Field>
                        <Field label="Age"><Input value={np.age} onChange={(e) => setNp({ ...np, age: e.target.value.replace(/\D/g, '').slice(0, 3) })} inputMode="numeric" /></Field>
                        <Field label="Sex"><Segmented value={np.sex} onChange={(v) => setNp({ ...np, sex: v })} options={[{ id: 'F', label: 'Female' }, { id: 'M', label: 'Male' }]} /></Field>
                        <Field label="Preferred language (for SMS)"><Select value={np.language} onChange={(e) => setNp({ ...np, language: e.target.value })}>{['Nepali', 'Hindi', 'English'].map((l) => <option key={l}>{l}</option>)}</Select></Field>
                        <p className="sm:col-span-2 text-[12px] text-muted">Creates a provisional registration at {h.short}; the MRN is issued at the OPD counter on arrival.</p>
                      </div>
                    )}
                  </div>
                )}
                {step === 4 && h && doc && (
                  <div className="space-y-4">
                    <div>
                      <div className="text-[13px] font-medium text-ink/80 mb-1.5">Day <span className="text-muted font-normal">· {h.short} time ({h.timezone})</span></div>
                      <div className="flex gap-1.5 overflow-x-auto scroll-thin pb-1">{[0, 1, 2, 3, 4, 5, 6].map((d) => <button key={d} type="button" onClick={() => { setDay(d); setSlot('') }} className={cn('shrink-0 h-9 px-3 rounded-lg text-[13px] font-medium border cursor-pointer', day === d ? 'bg-panel text-white border-panel' : 'border-line hover:border-stone-300')}>{dayLabel(d)}</button>)}</div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">{slotsFor(doc.id, day).map((s) => <button key={s} type="button" onClick={() => setSlot(s)} className={cn('h-9 px-3 rounded-lg text-[13px] tabular-nums border cursor-pointer', slot === s ? 'bg-brand text-white border-brand' : 'border-line hover:border-brand-200')}>{s}</button>)}{!slotsFor(doc.id, day).length && <span className="text-sm text-muted">No slots left on this day.</span>}</div>
                    <Field label="Mode"><Segmented value={mode} onChange={setMode} options={doc.modes.filter((m) => m === 'in-person' || videoAllowed).map((m) => ({ id: m, label: MODE_LABEL[m] }))} /></Field>
                    <Field label="Reason for visit"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Chest discomfort on exertion, review of reports" /></Field>
                  </div>
                )}
                {step === 5 && h && doc && (
                  <div className="space-y-3">
                    {([['later', 'Pay at hospital', `Pay ${fee(h, doc.fee)} at the OPD counter on arrival`], ['link', 'Send payment link', payAllowed ? `${fee(h, doc.fee)} by ${h.country === 'Nepal' ? 'eSewa / Khalti / Fonepay' : h.country === 'India' ? 'UPI / card' : 'card'}; slot confirmed on payment` : `${h.short} does not allow payment links via the contact centre`]] as const).map(([id, l, d]) => (
                      <button key={id} type="button" disabled={id === 'link' && !payAllowed} onClick={() => setPay(id)} className={cn('w-full flex items-start gap-3 p-3.5 rounded-xl border text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed', pay === id ? 'border-brand bg-brand-50/50' : 'border-line')}>
                        <Wallet className="size-4 mt-0.5 text-brand" /><div><div className="text-sm font-medium">{l}</div><div className="text-[12.5px] text-muted">{d}</div></div>{pay === id && <Check className="size-4 text-brand ml-auto" />}
                      </button>
                    ))}
                    <p className="text-[12px] text-muted">Refunds cannot be processed by the contact centre for any hospital.</p>
                  </div>
                )}
                {step === 6 && h && doc && (
                  <div className="space-y-3 text-sm">
                    {[['Hospital', h.name], ['Doctor', `${doc.name} · ${doc.specialty}`], ['Patient', `${patientName}${patient ? ` · ${patient.mrn}` : ' · new registration'}`], ['When', `${dayLabel(day)} ${slot} (${h.timezone})`], ['Mode', MODE_LABEL[mode]], ['Fee', `${fee(h, doc.fee)} · ${pay === 'link' ? 'payment link' : 'pay at hospital'}`], ['Reason', reason || '—']].map(([k, v]) => (
                      <div key={k} className="flex gap-4 py-1.5 border-b border-line last:border-0"><span className="w-24 shrink-0 text-muted">{k}</span><span className="font-medium min-w-0">{v}</span></div>
                    ))}
                    {hid === 'h-meridian' && <p className="text-[12.5px] text-muted">Booked directly into Meridian's scheduling system; it appears in the doctor's Schedule immediately.</p>}
                  </div>
                )}
              </>
            )}
          </div>
          {!done && (
            <div className="px-4 sm:px-5 py-3 border-t border-line flex items-center gap-2">
              <Button variant="ghost" disabled={step === 0} onClick={() => setStep((s) => s - 1)} icon={<ArrowLeft className="size-4" />}>Back</Button>
              <div className="flex-1" />
              {step < 6 ? <Button disabled={!canNext} onClick={() => setStep((s) => s + 1)}>Continue <ArrowRight className="size-4" /></Button> : <Button loading={busy} onClick={confirm} icon={<CalendarCheck2 className="size-4" />}>Confirm booking</Button>}
            </div>
          )}
        </Card>

        <div className="space-y-5">
          <Card className="animate-fade-up overflow-hidden">
            {h && <div className="h-1.5" style={{ background: h.brand }} />}
            <CardHeader title="Booking summary" icon={<Building2 />} subtitle={h ? h.name : 'Choose a hospital to start'} />
            <div className="px-5 pb-5 space-y-3 text-[13px]">
              {h ? (
                <>
                  <div className="flex flex-wrap gap-1.5">{dept && <Badge>{dept}</Badge>}{doc && <Badge tone="brand">{doc.name}</Badge>}{slot && <Badge tone="info">{dayLabel(day)} {slot}</Badge>}{patientName && <Badge tone="success">{patientName.split(' ')[0]}</Badge>}</div>
                  <div className="rounded-xl bg-stone-50 p-3 text-[12.5px] space-y-1">
                    <div><span className="text-muted">OPD:</span> {prof?.opd}</div>
                    <div><span className="text-muted">Insurance:</span> {prof?.insurance.slice(0, 3).join(', ')}</div>
                    <div><span className="text-muted">Allowed:</span> {PLAYBOOKS[h.id].permissions.filter((p) => p.allowed).length} of {PLAYBOOKS[h.id].permissions.length} actions</div>
                  </div>
                  {preview && (
                    <div>
                      <div className="text-[11.5px] font-semibold uppercase tracking-wide text-muted mb-1.5">Confirmation SMS preview · {lang}</div>
                      <div className="rounded-2xl rounded-tl-md bg-stone-100 px-3.5 py-2.5 text-[13px] leading-relaxed">{smsPreview(lang, done ?? preview)}</div>
                    </div>
                  )}
                </>
              ) : <p className="text-muted">Pick a hospital, or use the search above to find a slot across the network.</p>}
            </div>
          </Card>
          <Card className="animate-fade-up">
            <CardHeader title="Booked this session" subtitle="Across all hospitals" icon={<CalendarCheck2 />} />
            <div className="px-5 pb-5">
              {history.length ? (
                <ul className="divide-y divide-line">
                  {history.map((r) => (
                    <li key={r.ref} className="py-2.5 text-[13px]">
                      <div className="flex items-center justify-between gap-2"><HospitalTag id={r.hospitalId} /><span className="font-mono text-[12px]">{r.ref}</span></div>
                      <div className="text-muted mt-0.5">{r.doctor.name} · {fmtDate(r.start, { day: 'numeric', month: 'short' })} {fmtTime(r.start)}{r.inSchedule && ' · in schedule'}</div>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-[13px] text-muted">Nothing booked yet. Bookings made here and on calls show up for the hospital's staff instantly.</p>}
              <div className="mt-3 text-[12px] text-muted">{LIVE.length} hospitals bookable · {NETWORK.length - LIVE.length} not yet live</div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}

const VISITING_SLOTS = ['14:00', '14:20', '14:40', '15:00', '15:20', '11:30']

export function VipConsultationOrdersQueue({ className, compact }: { className?: string; compact?: boolean }) {
  const ops = useHospitalOps()
  const toast = useToast()
  const [filter, setFilter] = useState<'pending' | 'all'>('pending')
  const [pickedTime, setPickedTime] = useState<Record<string, string>>({})
  const [assigningId, setAssigningId] = useState<string | null>(null)

  const pending = ops.consultOrders.filter((o) => o.status === 'pending-slot')
  const visible = filter === 'pending' ? pending : ops.consultOrders

  if (compact && pending.length === 0) return null

  return (
    <Card className={cn('p-4 sm:p-5 border-amber-200/80 bg-amber-50/35 animate-fade-up', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="size-8 rounded-xl bg-amber-100 text-amber-800 grid place-items-center shrink-0">
            <Crown className="size-4" />
          </span>
          <div>
            <div className="font-semibold text-[14.5px] flex items-center gap-2">
              VIP Consultation Orders Queue
              <Badge tone={pending.length ? 'warning' : 'success'} dot>
                {pending.length ? `${pending.length} awaiting slot` : 'All slotted'}
              </Badge>
            </div>
            <div className="text-[12px] text-muted">
              Patients place orders for visiting specialists whose direct clock slots are disabled — assign an exact slot inside their fixed OPD window.
            </div>
          </div>
        </div>
        {!compact && (
          <Segmented
            value={filter}
            onChange={setFilter}
            options={[
              { id: 'pending', label: `Pending (${pending.length})` },
              { id: 'all', label: `All (${ops.consultOrders.length})` },
            ]}
          />
        )}
      </div>

      {visible.length === 0 ? (
        <p className="text-[13px] text-muted py-2">All consultation orders have been assigned exact slots and notified via SMS/WhatsApp.</p>
      ) : (
        <div className={cn('grid gap-3', compact ? 'lg:grid-cols-2' : 'md:grid-cols-2')}>
          {visible.slice(0, compact ? 2 : 8).map((ord: ConsultationOrder) => {
            const rule = getDoctorOpsRule(ord.providerId)
            const chosen = pickedTime[ord.id] ?? rule.clinic.fixedStart ?? '14:00'
            const prefIso = at(ord.preferredDayOffset, '12:00')
            return (
              <div key={ord.id} className="rounded-2xl bg-surface border border-line p-3.5 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-mono text-[12px] font-semibold text-amber-800">{ord.orderRef}</span>
                    <HospitalTag id={ord.hospitalId} />
                    <Badge tone={ord.status === 'scheduled' ? 'success' : 'warning'}>
                      {ord.status === 'scheduled' ? `Confirmed · ${fmtTime(ord.assignedTime!)}` : 'Awaiting slot'}
                    </Badge>
                  </div>
                  <div className="mt-2 flex items-center gap-2.5">
                    <Avatar name={ord.providerName} size={34} />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-[13.5px] truncate">{ord.providerName} · <span className="font-normal text-muted">{ord.specialty}</span></div>
                      <div className="text-[11.5px] text-muted truncate">
                        Fixed block: <b className="text-ink">{rule.clinic.daysLabel} {rule.clinic.fixedStart}–{rule.clinic.fixedEnd}</b> ({rule.clinic.room})
                      </div>
                    </div>
                  </div>
                  <div className="mt-2.5 rounded-xl bg-stone-50 border border-line/70 px-3 py-2 text-[12px] space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-ink">{ord.patientName}</span>
                      <span className="text-muted tabular-nums">{ord.phone} · {ago(ord.createdAt)}</span>
                    </div>
                    <div className="text-muted">
                      Prefers <b className="text-ink">{fmtDay(prefIso)} · {ord.preferredWindow}</b> · {MODE_LABEL[ord.mode]} · {money(ord.fee)} {ord.paid ? '(Paid)' : '(Pay at clinic)'}
                    </div>
                    <div className="text-ink/80 truncate">Reason: {ord.reason}</div>
                  </div>
                </div>

                {ord.status === 'pending-slot' ? (
                  <div className="pt-1 space-y-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Clock className="size-3.5 text-muted" />
                      {VISITING_SLOTS.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setPickedTime((m) => ({ ...m, [ord.id]: t }))}
                          className={cn(
                            'h-7 px-2 rounded-lg text-[12px] font-medium tabular-nums border transition cursor-pointer',
                            chosen === t ? 'bg-brand text-white border-brand' : 'border-line hover:border-brand/60',
                          )}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                    <Button
                      size="sm"
                      className="w-full"
                      loading={assigningId === ord.id}
                      icon={<CalendarCheck2 className="size-3.5" />}
                      onClick={async () => {
                        setAssigningId(ord.id)
                        await assignOrderSlot(ord.id, chosen)
                        setAssigningId(null)
                        toast.success(`${ord.orderRef} slotted at ${chosen} (${fmtDay(prefIso)}) · SMS & WhatsApp sent to ${ord.patientName}`)
                      }}
                    >
                      Assign {chosen} slot & notify patient
                    </Button>
                  </div>
                ) : (
                  <div className="text-[12px] text-emerald-700 font-medium flex items-center gap-1.5">
                    <Check className="size-3.5" /> Assigned {fmtDay(ord.assignedTime!)}, {fmtTime(ord.assignedTime!)} by {ord.assignedBy}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}
