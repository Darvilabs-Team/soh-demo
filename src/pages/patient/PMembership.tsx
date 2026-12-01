import { useState } from 'react'
import {
  ArrowUpRight, BadgeCheck, CalendarClock, Check, CheckCircle2, Crown, FileText, Gift, HeartPulse, Package, Pause, PiggyBank, Play, Receipt, RefreshCw, ShieldCheck, Sparkles,
  UserPlus, Users, X,
} from '../../components/icons'
import {
  Avatar, Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, PageHeader, PhaseBadge, Progress, Segmented, Select, Skeleton, StatusBadge, Textarea, Toggle,
} from '../../components/ui'
import { usePortalMember } from '../../components/PatientShell'
import { api } from '../../lib/api'
import { PLANS } from '../../lib/data'
import { useAction, useAsync, useToast } from '../../lib/hooks'
import { cn, deepTone, fmtDate, money } from '../../lib/utils'
import { memberships, memberships2, type CoveredPerson, type MemberDetail } from '../../lib/mock/commerce'
import { purchaseHealthcareBundle, useHospitalOps, type HealthcareBundle } from '../../lib/mock/hospitalOps'
import * as M from '../../lib/mock/portal2'
import { Mounted } from '../../components/motion'

type Plan = (typeof PLANS)[number]
/** Rajesh is member mb1 in the practice's membership ledger. */
const ME = 'mb1'

export default function PMembership() {
  const { member } = usePortalMember()
  const ops = useHospitalOps()
  const { data: plans, loading } = useAsync(() => api.plans(), [])
  const [catalog, setCatalog] = useState<'membership' | 'bundles'>('membership')
  const [buyingBundle, setBuyingBundle] = useState<HealthcareBundle | null>(null)
  const [auto, setAuto] = useState(M.MEMBERSHIP.autoRenew)
  const [checkout, setCheckout] = useState<Plan | null>(null)
  const [current, setCurrent] = useState(M.MEMBERSHIP.plan)
  const [pausing, setPausing] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [adding, setAdding] = useState(false)
  const [paused, setPaused] = useState<string | null>(null)
  const [ended, setEnded] = useState(false)
  const toast = useToast()
  const m = M.MEMBERSHIP
  const cur = plans?.find((p) => p.name === current)
  const detail = useAsync<MemberDetail>(() => memberships2.detail(ME, current, cur?.price ?? m.price), [current, cur?.price])
  const seats = cur ? memberships.benefits(cur.id).maxMembers : 1
  const covered = detail.data?.covered ?? []
  const renews = paused ?? m.renews

  const addCovered = async (c: Omit<CoveredPerson, 'usedCredits'>) => {
    const next = await memberships2.addCovered(ME, c)
    detail.setData((x) => (x ? { ...x, covered: next } : x))
    toast.success(`${c.name.split(' ')[0]} is now covered by your ${current} plan`)
  }

  return (
    <div>
      <PageHeader eyebrow={<span className="inline-flex items-center gap-2">Membership &amp; Bundles <PhaseBadge /></span>} title="Plans &amp; healthcare bundles"
        subtitle={`Recurring care plans and fixed-price diagnostic & recovery bundle packages${member.relation !== 'Self' ? ` · viewing ${member.name.split(' ')[0]}` : ''}.`}
        actions={<Button variant="secondary" icon={<Gift className="size-4" />} onClick={() => toast.success('Invite link copied — friends get 1 month free, you get Rs. 1,000 credit')}>Refer a friend</Button>} />

      <div className="mb-6">
        <Segmented
          value={catalog}
          onChange={setCatalog}
          options={[
            { id: 'membership', label: <><Crown className="size-3.5" /> Subscription membership</> },
            { id: 'bundles', label: <><Package className="size-3.5" /> Healthcare bundle packages ({ops.bundles.length})</> },
          ]}
        />
      </div>

      {catalog === 'bundles' ? (
        <div className="space-y-6 animate-fade-up">
          {ops.bundlePurchases.length > 0 && (
            <Card className="p-5 border-emerald-200 bg-emerald-50/40">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="font-semibold text-[15px] flex items-center gap-2">
                  <BadgeCheck className="size-4.5 text-emerald-700" /> Your active bundle package vouchers
                </div>
                <Badge tone="success" dot>{ops.bundlePurchases.length} active</Badge>
              </div>
              <div className="grid md:grid-cols-2 gap-3">
                {ops.bundlePurchases.map((bp) => (
                  <div key={bp.id} className="rounded-2xl bg-surface border border-line p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[14px]">{bp.bundleName}</span>
                      <span className="font-mono text-[12px] font-semibold text-brand">{bp.voucherCode}</span>
                    </div>
                    <div className="text-[12px] text-muted">
                      For <b className="text-ink">{bp.patientName}</b> · Valid until {fmtDate(bp.expiresAt)}
                    </div>
                    <div className="pt-1">
                      <div className="flex justify-between text-[12px] mb-1">
                        <span className="text-muted">Included services redeemed</span>
                        <span className="font-semibold tabular-nums">{bp.itemsUsed} / {bp.itemsTotal}</span>
                      </div>
                      <Progress value={(bp.itemsUsed / bp.itemsTotal) * 100} tone="success" />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <div className="grid md:grid-cols-2 gap-4">
            {ops.bundles.map((b) => {
              const savePct = Math.round(((b.mrp - b.price) / b.mrp) * 100)
              return (
                <Card key={b.id} className="overflow-hidden flex flex-col hover:shadow-pop transition">
                  <div className="p-5 text-white" style={{ background: `linear-gradient(135deg, ${deepTone(b.color)}, color-mix(in oklab, ${deepTone(b.color)} 55%, #0b1d26))` }}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider bg-white/15 px-2.5 py-0.5 rounded-md">{b.department}</span>
                      {b.popular && <span className="text-[11px] font-semibold bg-amber-400 text-ink px-2 py-0.5 rounded-md">Popular package</span>}
                    </div>
                    <h3 className="font-display text-[22px] font-semibold leading-snug mt-3">{b.name}</h3>
                    <p className="text-[12.5px] text-white/75 mt-1">{b.tagline}</p>
                    <div className="mt-4 flex items-baseline gap-2">
                      <span className="font-display text-[28px] font-semibold tabular-nums">{money(b.price)}</span>
                      <span className="text-[13px] text-white/60 line-through tabular-nums">{money(b.mrp)}</span>
                      <span className="text-[11.5px] font-semibold bg-emerald-400/20 text-emerald-200 px-2 py-0.5 rounded-md">Save {savePct}%</span>
                    </div>
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <ul className="space-y-2 text-[13px]">
                      {b.includes.map((inc) => (
                        <li key={inc.label} className="flex items-start justify-between gap-2">
                          <span className="flex items-start gap-2">
                            <Check className="size-4 shrink-0 mt-0.5" style={{ color: b.color }} />
                            <span>{inc.label}</span>
                          </span>
                          <Badge tone="neutral">{inc.qty}</Badge>
                        </li>
                      ))}
                    </ul>
                    <div className="pt-3 border-t border-line flex items-center justify-between gap-3">
                      <span className="text-[12px] text-muted">Valid for {b.validityDays} days · family transferable</span>
                      <Button size="sm" onClick={() => setBuyingBundle(b)}>Buy package</Button>
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>
        </div>
      ) : (
        <>

      {(paused || ended) && (
        <div className={cn('rounded-2xl border px-5 py-4 mb-6 flex flex-wrap items-center gap-3 animate-fade-up', ended ? 'border-stone-300 bg-stone-50' : 'border-amber-200 bg-amber-50')}>
          <span className={cn('size-10 rounded-xl grid place-items-center shrink-0', ended ? 'bg-stone-200 text-ink/60' : 'bg-amber-100 text-amber-700')}>{ended ? <X className="size-5" /> : <Pause className="size-5" />}</span>
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-[14.5px]">{ended ? 'Your membership is ending' : 'Your plan is paused'}</div>
            <div className="text-[13px] text-muted">{ended ? `Benefits stay active until ${fmtDate(m.renews)}. Your records and care team stay exactly as they are.` : `Billing is on hold until ${fmtDate(paused!)}. Your remote monitoring keeps running — safety is never paused.`}</div>
          </div>
          <Button variant={ended ? 'primary' : 'secondary'} icon={ended ? <RefreshCw className="size-4" /> : <Play className="size-4" />} onClick={async () => { if (ended) { setEnded(false); setAuto(true); await memberships2.setStatus(ME, 'active'); toast.success('Welcome back — your membership continues') } else { setPaused(null); await memberships2.pause(ME, 0); toast.success('Plan resumed · benefits active again') } }}>
            {ended ? 'Keep my plan' : 'Resume now'}
          </Button>
        </div>
      )}

      <div className="grid lg:grid-cols-[1.15fr_1fr] gap-6">
        <div className="space-y-4">
          <MemberCard plan={current} color={cur?.color ?? '#e5484d'} number={m.number} since={m.since} renews={renews} paused={Boolean(paused)} />
          <Card className="p-5 animate-fade-up">
            <Toggle checked={auto && !ended} onChange={(v) => { setAuto(v); setEnded(false); toast.info(v ? 'Auto-renew on · next charge ' + fmtDate(renews) : 'Auto-renew off · plan ends ' + fmtDate(renews)) }} label="Auto-renew" description={auto && !ended ? `Renews ${fmtDate(renews)} · ${money(cur?.price ?? m.price)} from Card •• 4021` : `Your plan ends on ${fmtDate(m.renews)}. Benefits stop after that date.`} />
            <div className="mt-4 pt-4 border-t border-line flex flex-wrap gap-2">
              {!paused && !ended && <Button size="sm" variant="secondary" icon={<Pause className="size-3.5" />} onClick={() => setPausing(true)}>Pause my plan</Button>}
              {!ended && <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" icon={<X className="size-3.5" />} onClick={() => setCancelling(true)}>Cancel membership</Button>}
            </div>
          </Card>
          <Card className="p-5 animate-fade-up">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-semibold text-[15px]"><Users className="size-4 text-brand" /> Members covered</div>
              <span className="text-[12.5px] text-muted tabular-nums">{covered.length + 1} of {seats} seat{seats > 1 ? 's' : ''}</span>
            </div>
            <div className="mt-3 space-y-2.5">
              <div className="flex items-center gap-2.5"><Avatar name={m.covered[0]} size={34} /><div className="flex-1 min-w-0"><div className="text-sm font-medium">{m.covered[0]}</div><div className="text-[12px] text-muted">Primary member</div></div><Badge tone="brand">You</Badge></div>
              {covered.map((c) => (
                <div key={c.name} className="flex items-center gap-2.5"><Avatar name={c.name} size={34} /><div className="flex-1 min-w-0"><div className="text-sm font-medium truncate">{c.name}</div><div className="text-[12px] text-muted">{c.relation} · {c.age} yrs</div></div><Badge tone="success">Covered</Badge></div>
              ))}
            </div>
            {seats > covered.length + 1 ? (
              <Button size="sm" variant="secondary" className="mt-4 w-full" icon={<UserPlus className="size-3.5" />} onClick={() => setAdding(true)}>Add a family member</Button>
            ) : (
              <p className="text-[12.5px] text-muted mt-3">{current} covers {seats === 1 ? 'one person' : `${seats} people`}. Kamala and Aarohi are covered by the household's Family Care plan — switch below to bring everyone onto one plan.</p>
            )}
          </Card>
          <Card className="animate-fade-up">
            <CardHeader title="Membership billing" subtitle="Every charge on this plan" icon={<Receipt />} />
            <div className="divide-y divide-line">
              {detail.loading ? <div className="p-5 space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10 rounded-xl" />)}</div>
                : detail.data?.invoices.length === 0 ? <div className="px-5 pb-5"><EmptyState icon={<Receipt />} title="No charges yet" body="Your first membership invoice appears here after the plan renews." /></div>
                : detail.data?.invoices.map((inv) => (
                  <div key={inv.id} className="px-5 py-3 flex items-center gap-3">
                    <span className="size-9 rounded-lg bg-stone-100 grid place-items-center text-ink/60 shrink-0"><FileText className="size-4" /></span>
                    <div className="flex-1 min-w-0"><div className="text-[13px] font-medium">{fmtDate(inv.date)}</div><div className="text-[12px] text-muted truncate">{inv.period} · {inv.method}</div></div>
                    <div className="text-[13px] tabular-nums font-medium">{money(inv.amount)}</div>
                    <StatusBadge status={inv.status} />
                  </div>
                ))}
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="animate-fade-up">
            <CardHeader title="Benefits used" subtitle="Resets on the 1st of each month" icon={<HeartPulse />} />
            <div className="px-5 pb-5 space-y-4">
              {m.usage.map((u) => (
                <div key={u.label}>
                  <div className="flex justify-between text-[13.5px] mb-1.5"><span>{u.label}</span><span className="tabular-nums"><b>{u.used}</b><span className="text-muted"> / {u.total} {u.unit}</span></span></div>
                  <Progress value={(u.used / u.total) * 100} tone={u.used >= u.total ? 'warning' : 'brand'} />
                </div>
              ))}
              <div className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-100 px-3.5 py-2.5 text-[13.5px]"><span className="flex items-center gap-2 text-emerald-800"><BadgeCheck className="size-4" /> RPM with cardiac nurse</span><Badge tone="success" dot>Active</Badge></div>
              <div className="flex items-center justify-between rounded-xl bg-stone-50 border border-line px-3.5 py-2.5 text-[13.5px]"><span>Quarterly echo</span><b className="text-brand-700">30% off · due next month</b></div>
            </div>
          </Card>
          <Card className="p-5 animate-fade-up">
            <div className="flex items-center justify-between"><span className="text-[13px] font-medium text-muted">Saved this year</span><span className="size-8 rounded-lg bg-emerald-50 text-emerald-600 grid place-items-center"><PiggyBank className="size-4" /></span></div>
            <div className="font-display text-[38px] tabular-nums leading-tight mt-1">{money(m.savings.total)}</div>
            <p className="text-[12.5px] text-muted">That’s {((m.savings.total / (m.price * 7)) * 100).toFixed(0)}% of what you’ve paid for the plan so far.</p>
            <div className="mt-4 flex h-3 rounded-full overflow-hidden">
              {m.savings.breakdown.map((b, i) => <div key={b.label} style={{ width: `${(b.value / m.savings.total) * 100}%`, background: ['var(--brand)', '#6d5dfc', '#f5a524', '#94a3b8'][i] }} />)}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {m.savings.breakdown.map((b, i) => <div key={b.label} className="flex items-center gap-2 text-[12.5px]"><span className="size-2.5 rounded-full shrink-0" style={{ background: ['var(--brand)', '#6d5dfc', '#f5a524', '#94a3b8'][i] }} /><span className="text-muted truncate">{b.label}</span><b className="ml-auto tabular-nums">{money(b.value)}</b></div>)}
            </div>
          </Card>
        </div>
      </div>

      <section className="mt-8">
        <div className="flex items-end justify-between mb-4"><div><h2 className="font-display text-[24px]">Compare plans</h2><p className="text-[13.5px] text-muted">Switch any time — we’ll pro-rate the difference.</p></div></div>
        <div className="grid sm:grid-cols-2 xl:grid-cols-5 gap-4">
          {loading || !plans ? [0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-80 rounded-2xl" />) : plans.map((p, i) => {
            const isCur = p.name === current
            return (
              <Card key={p.id} className={cn('p-5 flex flex-col animate-fade-up relative overflow-hidden', isCur && 'ring-2')} style={{ animationDelay: `${i * 50}ms`, ...(isCur ? { ['--tw-ring-color' as string]: p.color } : {}) }}>
                <span className="absolute inset-x-0 top-0 h-1" style={{ background: p.color }} />
                <div className="flex items-center justify-between"><span className="font-semibold">{p.name}</span>{isCur ? <Badge tone="dark">Current</Badge> : p.family ? <Badge tone="info">Family</Badge> : null}</div>
                <div className="mt-3"><span className="text-[26px] font-semibold tabular-nums">{money(p.price)}</span><span className="text-[13px] text-muted"> / {p.period}</span></div>
                <ul className="mt-4 space-y-2 flex-1">{p.perks.map((k) => <li key={k} className="text-[13px] flex gap-2"><Check className="size-4 shrink-0 mt-0.5" style={{ color: p.color }} />{k}</li>)}</ul>
                <Button className="mt-5 w-full" variant={isCur ? 'secondary' : 'primary'} disabled={isCur} onClick={() => setCheckout(p)} icon={isCur ? <CheckCircle2 className="size-4" /> : <ArrowUpRight className="size-4" />}>{isCur ? 'Your plan' : p.price > (cur?.price ?? 0) ? 'Upgrade' : 'Switch'}</Button>
              </Card>
            )
          })}
        </div>
      </section>
        </>
      )}
      <Mounted value={buyingBundle}>{(b, isOpen) => (
        <Modal
          open={isOpen}
          onClose={() => setBuyingBundle(null)}
          size="sm"
          title={`Buy ${b.name}`}
          subtitle={`One-time clinical bundle for ${member.name} · valid ${b.validityDays} days`}
          footer={
            <>
              <Button variant="ghost" onClick={() => setBuyingBundle(null)}>Cancel</Button>
              <Button
                icon={<ShieldCheck className="size-4" />}
                onClick={async () => {
                  const p = await purchaseHealthcareBundle({ bundle: b, memberId: member.id, patientName: member.name })
                  toast.success(`Voucher ${p.voucherCode} issued · ready at OPD, Lab & Radiology`)
                  setBuyingBundle(null)
                }}
              >
                Pay {money(b.price)} &amp; issue voucher
              </Button>
            </>
          }
        >
          <div className="space-y-3 text-[13px]">
            <div className="rounded-xl bg-stone-50 border border-line p-3.5 space-y-1.5">
              {b.includes.map((inc) => (
                <div key={inc.label} className="flex justify-between gap-2">
                  <span>{inc.label}</span>
                  <span className="text-muted font-medium">{inc.qty}</span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between pt-1 font-semibold text-[14.5px]">
              <span>Bundle total (saves {money(b.mrp - b.price)})</span>
              <span className="tabular-nums">{money(b.price)}</span>
            </div>
          </div>
        </Modal>
      )}</Mounted>
      <Mounted value={checkout}>{(checkout, isOpen) => <Checkout open={isOpen} plan={checkout} from={cur} onClose={() => setCheckout(null)} onDone={(n) => { setCurrent(n); setEnded(false); setAuto(true) }} />}</Mounted>
      <PauseModal open={pausing} renews={m.renews} onClose={() => setPausing(false)} onDone={(until) => { setPaused(until); setPausing(false) }} />
      <CancelModal open={cancelling} plan={current} renews={m.renews} saved={m.savings.total} onClose={() => setCancelling(false)} onDone={() => { setEnded(true); setAuto(false); setCancelling(false) }} />
      <AddMemberModal open={adding} plan={current} onClose={() => setAdding(false)} onAdd={async (c) => { await addCovered(c); setAdding(false) }} />
    </div>
  )
}

// ---------------------------------------------------------------------------
function PauseModal({ open, renews, onClose, onDone }: { open: boolean; renews: string; onClose: () => void; onDone: (until: string) => void }) {
  const [months, setMonths] = useState(2)
  const [run, pending] = useAction(memberships2.pause, { success: (r) => `Plan paused · billing resumes ${fmtDate(r.until)}` })
  const until = new Date(Date.now() + months * 30 * 864e5).toISOString()
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Pause your plan" subtitle="Keep your membership without paying while you are away"
      footer={<><Button variant="ghost" onClick={onClose}>Not now</Button><Button loading={pending} onClick={async () => { const r = await run(ME, months); onDone(r.until) }}>Pause for {months} month{months > 1 ? 's' : ''}</Button></>}>
      <div className="space-y-4">
        <Segmented value={String(months)} onChange={(v) => setMonths(Number(v))} className="w-full [&>button]:flex-1 [&>button]:justify-center" options={[{ id: '1', label: '1 month' }, { id: '2', label: '2 months' }, { id: '3', label: '3 months' }]} />
        <ul className="space-y-2 text-[13px]">
          <li className="flex gap-2"><Check className="size-4 text-emerald-600 shrink-0 mt-0.5" />Your remote monitoring and alerts keep running.</li>
          <li className="flex gap-2"><Check className="size-4 text-emerald-600 shrink-0 mt-0.5" />Your member number and records are untouched.</li>
          <li className="flex gap-2"><Check className="size-4 text-emerald-600 shrink-0 mt-0.5" />You can resume any time, from this page.</li>
        </ul>
        <div className="rounded-xl bg-stone-50 border border-line px-4 py-3 text-[13px] space-y-1">
          <div className="flex justify-between"><span className="text-muted">No charge on</span><span>{fmtDate(renews)}</span></div>
          <div className="flex justify-between font-semibold"><span>Billing resumes</span><span>{fmtDate(until)}</span></div>
        </div>
        <p className="text-[12px] text-muted">Consultation credits do not carry over across a pause.</p>
      </div>
    </Modal>
  )
}

function CancelModal({ open, plan, renews, saved, onClose, onDone }: { open: boolean; plan: string; renews: string; saved: number; onClose: () => void; onDone: () => void }) {
  const REASONS = ['It costs too much', "I'm not using the benefits", "I'm moving away", 'My employer now covers my care', 'Something else']
  const [step, setStep] = useState<'offer' | 'reason'>('offer')
  const [reason, setReason] = useState(REASONS[0])
  const [note, setNote] = useState('')
  const toast = useToast()
  const [run, pending] = useAction(memberships2.setStatus, { success: 'Membership cancelled · benefits run to the end of your paid period' })
  const close = () => { setStep('offer'); onClose() }
  return (
    <Modal open={open} onClose={close} title={step === 'offer' ? 'Before you go' : 'Cancel membership'} subtitle={step === 'offer' ? `You have saved ${money(saved)} on ${plan} so far` : 'Tell us why, so we can do better'}
      footer={step === 'offer'
        ? <><Button variant="ghost" onClick={() => setStep('reason')}>Continue to cancel</Button><Button icon={<Pause className="size-4" />} onClick={() => { close(); toast.info('Use “Pause my plan” to keep your membership without paying') }}>Pause instead</Button></>
        : <><Button variant="ghost" onClick={close}>Keep my plan</Button><Button variant="danger" loading={pending} onClick={async () => { await run(ME, 'cancelled', note || reason); onDone() }}>Cancel membership</Button></>}>
      {step === 'offer' ? (
        <div className="space-y-4">
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4">
            <div className="flex items-center gap-2 text-[12px] uppercase tracking-wider font-semibold text-emerald-800"><PiggyBank className="size-3.5" />What you would give up</div>
            <div className="font-display text-[30px] tabular-nums text-emerald-900 mt-1">{money(saved)}</div>
            <p className="text-[13px] text-emerald-800">saved so far on consultations, lab tests and medicines.</p>
          </div>
          <ul className="space-y-2 text-[13px]">
            <li className="flex gap-2"><HeartPulse className="size-4 text-brand shrink-0 mt-0.5" />Your cardiac nurse stops reviewing your daily readings.</li>
            <li className="flex gap-2"><Sparkles className="size-4 text-brand shrink-0 mt-0.5" />Pharmacy and lab discounts stop applying at checkout.</li>
            <li className="flex gap-2"><ShieldCheck className="size-4 text-brand shrink-0 mt-0.5" />Your records, prescriptions and care team stay exactly as they are.</li>
          </ul>
        </div>
      ) : (
        <div className="space-y-4">
          <Field label="Why are you leaving?"><Select value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map((r) => <option key={r}>{r}</option>)}</Select></Field>
          <Field label="Anything else?" hint="Optional — it goes straight to the care team"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <div className="rounded-xl bg-stone-50 border border-line px-4 py-3 text-[13px]">Benefits stay active until <b>{fmtDate(renews)}</b>. You will not be charged again.</div>
        </div>
      )}
    </Modal>
  )
}

function AddMemberModal({ open, plan, onClose, onAdd }: { open: boolean; plan: string; onClose: () => void; onAdd: (c: Omit<CoveredPerson, 'usedCredits'>) => Promise<void> }) {
  const [f, setF] = useState({ name: '', relation: 'Spouse', age: '52' })
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Add a family member" subtitle={`They share every benefit of ${plan}`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!f.name.trim() || !(Number(f.age) > 0)} onClick={async () => { setBusy(true); await onAdd({ name: f.name.trim(), relation: f.relation, age: Number(f.age) }); setBusy(false); setF({ name: '', relation: 'Spouse', age: '52' }) }}>Add to my plan</Button></>}>
      <div className="space-y-3">
        <Field label="Full name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Kamala Shrestha" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Relationship"><Select value={f.relation} onChange={(e) => setF({ ...f, relation: e.target.value })}>{['Spouse', 'Son', 'Daughter', 'Father', 'Mother', 'Other dependant'].map((r) => <option key={r}>{r}</option>)}</Select></Field>
          <Field label="Age"><Input type="number" value={f.age} onChange={(e) => setF({ ...f, age: e.target.value })} /></Field>
        </div>
        <p className="text-[12.5px] text-muted">They get a portal invite by SMS. Nothing in your record is shared with them, and nothing in theirs with you, unless you both agree.</p>
      </div>
    </Modal>
  )
}

function MemberCard({ plan, color, number, since, renews, paused }: { plan: string; color: string; number: string; since: string; renews: string; paused?: boolean }) {
  return (
    <div className="relative rounded-3xl p-6 md:p-7 text-white overflow-hidden shadow-pop animate-fade-up min-h-[230px] md:min-h-[270px] w-full flex flex-col" style={{ background: `linear-gradient(135deg, #0b1d26 0%, ${deepTone(color)} 140%)` }}>
      <div className="absolute -right-16 -top-20 size-72 rounded-full opacity-30 blur-2xl" style={{ background: color }} />
      <div className="absolute right-6 bottom-6 opacity-10"><HeartPulse className="size-40" /></div>
      <div className="absolute inset-0 bg-[linear-gradient(115deg,transparent_40%,rgba(255,255,255,0.12)_50%,transparent_60%)]" />
      <div className="relative flex items-center justify-between">
        <span className="flex items-center gap-2 text-[12px] uppercase tracking-[0.18em] text-white/70 font-semibold"><Crown className="size-4 text-amber-300" /> Meridian Member{paused && <span className="normal-case tracking-normal rounded-md bg-white/20 px-2 py-0.5 text-[11px] font-medium text-white">Paused</span>}</span>
        <span className="text-[12px] text-white/70">Since {fmtDate(since, { month: 'short', year: 'numeric' })}</span>
      </div>
      <div className="relative mt-auto">
        <div className="font-display text-[32px] md:text-[38px] leading-none">{plan}</div>
        <div className="mt-4 text-[17px] md:text-[19px] tabular-nums tracking-[0.18em] text-white/90">{number}</div>
        <div className="mt-3 flex items-end justify-between text-[12px] text-white/70">
          <div><div className="uppercase tracking-wider text-[10px] text-white/50">Member</div><div className="text-white font-medium text-[13px]">RAJESH K SHRESTHA</div></div>
          <div className="text-right"><div className="uppercase tracking-wider text-[10px] text-white/50">{paused ? 'Resumes' : 'Renews'}</div><div className="text-white font-medium text-[13px]">{fmtDate(renews, { day: '2-digit', month: '2-digit', year: '2-digit' })}</div></div>
        </div>
      </div>
    </div>
  )
}

function Checkout({ open, plan, from, onClose, onDone }: { open: boolean; plan: Plan; from?: Plan; onClose: () => void; onDone: (name: string) => void }) {
  const [method, setMethod] = useState<'card' | 'esewa' | 'khalti'>('card')
  const [stage, setStage] = useState<'review' | 'processing' | 'done'>('review')
  const [memNo, setMemNo] = useState('')
  const toast = useToast()
  const monthly = plan.period === 'month' ? plan.price : plan.period === 'year' ? plan.price / 12 : plan.price
  const credit = from && plan.period === 'month' ? Math.round(from.price * 0.4) : 0
  const due = Math.max(0, plan.price - credit)
  const go = async () => {
    setStage('processing')
    const r = await M.upgradePlan(plan.id, method)
    setMemNo(r.memberNo); setStage('done'); onDone(plan.name)
    toast.success(`Welcome to ${plan.name}!`)
  }
  return (
    <Modal open={open} onClose={stage === 'processing' ? () => {} : onClose} title={stage === 'done' ? 'You’re upgraded' : `Switch to ${plan.name}`} subtitle={stage === 'review' ? 'Benefits start immediately' : undefined}
      footer={stage === 'review' ? <><Button variant="ghost" onClick={onClose}>Cancel</Button><Button icon={<ShieldCheck className="size-4" />} onClick={go}>Pay {money(due)} & switch</Button></> : stage === 'done' ? <Button onClick={onClose}>Done</Button> : undefined}>
      {stage === 'review' && (
        <div className="space-y-4">
          <div className="rounded-2xl p-4 text-white" style={{ background: `linear-gradient(135deg,#0b1d26, ${deepTone(plan.color)})` }}>
            <div className="text-[12px] uppercase tracking-wider text-white/60">New plan</div>
            <div className="font-display text-2xl">{plan.name}</div>
            <div className="text-[13px] text-white/75">{money(plan.price)} / {plan.period}{plan.period !== 'month' ? ` · ≈ ${money(monthly)}/month` : ''}</div>
          </div>
          <ul className="grid sm:grid-cols-2 gap-1.5">{plan.perks.map((k) => <li key={k} className="text-[13px] flex gap-2"><Sparkles className="size-4 text-brand shrink-0" />{k}</li>)}</ul>
          <div className="rounded-2xl bg-stone-50 border border-line p-4 space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted">{plan.name}</span><span className="tabular-nums">{money(plan.price)}</span></div>
            {credit > 0 && <div className="flex justify-between text-emerald-700"><span>Unused {from?.name} (pro-rated)</span><span className="tabular-nums">− {money(credit)}</span></div>}
            <div className="h-px bg-line" />
            <div className="flex justify-between font-semibold"><span>Due today</span><span className="tabular-nums">{money(due)}</span></div>
          </div>
          <div><div className="text-[13px] font-medium text-ink/80 mb-2">Pay with</div><Segmented value={method} onChange={setMethod} options={[{ id: 'card', label: 'Card •• 4021' }, { id: 'esewa', label: 'eSewa' }, { id: 'khalti', label: 'Khalti' }]} /></div>
          <p className="text-[12px] text-muted flex items-center gap-1.5"><RefreshCw className="size-3.5" /> Renews automatically. Cancel any time from this page.</p>
        </div>
      )}
      {stage === 'processing' && <div className="py-12 text-center"><div className="mx-auto size-14 rounded-full border-4 border-brand border-t-transparent animate-spin" /><p className="mt-4 font-medium">Activating your plan…</p></div>}
      {stage === 'done' && (
        <div className="text-center py-4">
          <div className="mx-auto size-16 rounded-full bg-emerald-50 text-emerald-600 grid place-items-center animate-fade-up"><CheckCircle2 className="size-9" /></div>
          <h3 className="font-display text-2xl mt-4">Welcome to {plan.name}</h3>
          <p className="text-sm text-muted mt-1">Member no. <b className="text-ink tabular-nums">{memNo}</b> · benefits are active now</p>
          <p className="text-[12.5px] text-muted mt-3 flex items-center justify-center gap-1.5"><CalendarClock className="size-4" /> Your care concierge will call to set up new benefits.</p>
        </div>
      )}
    </Modal>
  )
}
