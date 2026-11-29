import { useState } from 'react'
import { ArrowUpRight, BadgeCheck, CalendarClock, Check, CheckCircle2, Crown, Gift, HeartPulse, PiggyBank, RefreshCw, ShieldCheck, Sparkles, Users } from 'lucide-react'
import {
  Avatar, Badge, Button, Card, CardHeader, Modal, PageHeader, PhaseBadge, Progress, Segmented, Skeleton, Toggle,
} from '../../components/ui'
import { usePortalMember } from '../../components/PatientShell'
import { api } from '../../lib/api'
import { PLANS } from '../../lib/data'
import { useAsync, useToast } from '../../lib/hooks'
import { cn, deepTone, fmtDate, money } from '../../lib/utils'
import * as M from '../../lib/mock/portal2'

type Plan = (typeof PLANS)[number]

export default function PMembership() {
  const { member } = usePortalMember()
  const { data: plans, loading } = useAsync(() => api.plans(), [])
  const [auto, setAuto] = useState(M.MEMBERSHIP.autoRenew)
  const [checkout, setCheckout] = useState<Plan | null>(null)
  const [current, setCurrent] = useState(M.MEMBERSHIP.plan)
  const toast = useToast()
  const m = M.MEMBERSHIP
  const cur = plans?.find((p) => p.name === current)

  return (
    <div>
      <PageHeader eyebrow={<span className="inline-flex items-center gap-2">Membership <PhaseBadge /></span>} title="Your membership"
        subtitle={`Benefits, savings and plan options${member.relation !== 'Self' ? ` · viewing ${member.name.split(' ')[0]}` : ''}.`}
        actions={<Button variant="secondary" icon={<Gift className="size-4" />} onClick={() => toast.success('Invite link copied — friends get 1 month free, you get Rs. 1,000 credit')}>Refer a friend</Button>} />

      <div className="grid lg:grid-cols-[1.15fr_1fr] gap-6">
        <div className="space-y-4">
          <MemberCard plan={current} color={cur?.color ?? '#e5484d'} number={m.number} since={m.since} renews={m.renews} />
          <Card className="p-5 animate-fade-up">
            <Toggle checked={auto} onChange={(v) => { setAuto(v); toast.info(v ? 'Auto-renew on · next charge ' + fmtDate(m.renews) : 'Auto-renew off · plan ends ' + fmtDate(m.renews)) }} label="Auto-renew" description={auto ? `Renews ${fmtDate(m.renews)} · ${money(cur?.price ?? m.price)} from Card •• 4021` : `Your plan ends on ${fmtDate(m.renews)}. Benefits stop after that date.`} />
          </Card>
          <Card className="p-5 animate-fade-up">
            <div className="flex items-center gap-2 font-semibold text-[15px]"><Users className="size-4 text-brand" /> Members covered</div>
            <div className="mt-3 flex items-center gap-3">
              {m.covered.map((c) => <div key={c} className="flex items-center gap-2.5"><Avatar name={c} size={34} /><div><div className="text-sm font-medium">{c}</div><div className="text-[12px] text-muted">Primary member</div></div></div>)}
            </div>
            <p className="text-[12.5px] text-muted mt-3">Heart Care Plus is an individual plan. Kamala and Aarohi are covered by your Family Care plan.</p>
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
      {checkout && <Checkout plan={checkout} from={cur} onClose={() => setCheckout(null)} onDone={(n) => setCurrent(n)} />}
    </div>
  )
}

function MemberCard({ plan, color, number, since, renews }: { plan: string; color: string; number: string; since: string; renews: string }) {
  return (
    <div className="relative rounded-3xl p-6 md:p-7 text-white overflow-hidden shadow-pop animate-fade-up min-h-[230px] md:min-h-[270px] w-full flex flex-col" style={{ background: `linear-gradient(135deg, #0b1d26 0%, ${deepTone(color)} 140%)` }}>
      <div className="absolute -right-16 -top-20 size-72 rounded-full opacity-30 blur-2xl" style={{ background: color }} />
      <div className="absolute right-6 bottom-6 opacity-10"><HeartPulse className="size-40" /></div>
      <div className="absolute inset-0 bg-[linear-gradient(115deg,transparent_40%,rgba(255,255,255,0.12)_50%,transparent_60%)]" />
      <div className="relative flex items-center justify-between">
        <span className="flex items-center gap-2 text-[12px] uppercase tracking-[0.18em] text-white/70 font-semibold"><Crown className="size-4 text-amber-300" /> Meridian Member</span>
        <span className="text-[12px] text-white/70">Since {fmtDate(since, { month: 'short', year: 'numeric' })}</span>
      </div>
      <div className="relative mt-auto">
        <div className="font-display text-[32px] md:text-[38px] leading-none">{plan}</div>
        <div className="mt-4 text-[17px] md:text-[19px] tabular-nums tracking-[0.18em] text-white/90">{number}</div>
        <div className="mt-3 flex items-end justify-between text-[12px] text-white/70">
          <div><div className="uppercase tracking-wider text-[10px] text-white/50">Member</div><div className="text-white font-medium text-[13px]">RAJESH K SHRESTHA</div></div>
          <div className="text-right"><div className="uppercase tracking-wider text-[10px] text-white/50">Renews</div><div className="text-white font-medium text-[13px]">{fmtDate(renews, { day: '2-digit', month: '2-digit', year: '2-digit' })}</div></div>
        </div>
      </div>
    </div>
  )
}

function Checkout({ plan, from, onClose, onDone }: { plan: Plan; from?: Plan; onClose: () => void; onDone: (name: string) => void }) {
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
    <Modal open onClose={stage === 'processing' ? () => {} : onClose} title={stage === 'done' ? 'You’re upgraded' : `Switch to ${plan.name}`} subtitle={stage === 'review' ? 'Benefits start immediately' : undefined}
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
