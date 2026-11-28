// Management / executive insights — fictional but internally consistent data.
// Everything is derived from one MTD base model (1–27 Nov 2026) so totals agree
// across the home briefing, the insight dashboards and the report library.
import { ORG, PLANS, PROVIDERS } from '../data'
import { sleep } from '../utils'

// ---------------------------------------------------------------------------
// Basics
// ---------------------------------------------------------------------------
export type Period = 'mtd' | 'qtd' | 'ytd'
export type LocId = 'all' | 'loc1' | 'loc2' | 'loc3'
export type PayerId = 'self' | 'corporate' | 'insurance' | 'government'
export type ChannelId = 'video' | 'inPerson' | 'text' | 'rpm' | 'packages'
export type Filters = { period: Period; loc: LocId; dept: string; payer: 'all' | PayerId }
export const DEFAULT_FILTERS: Filters = { period: 'mtd', loc: 'all', dept: 'all', payer: 'all' }

export const PERIODS: Record<Period, { label: string; long: string; range: string; days: number; prior: string }> = {
  mtd: { label: 'MTD', long: 'Month to date', range: '1–27 Nov 2026', days: 27, prior: '1–27 Oct 2026' },
  qtd: { label: 'QTD', long: 'Quarter to date', range: 'Q2 FY 2083/84 · 18 Oct – 27 Nov 2026', days: 41, prior: 'Q1 same days' },
  ytd: { label: 'YTD', long: 'Fiscal year to date', range: 'FY 2083/84 · 17 Jul – 27 Nov 2026', days: 134, prior: 'FY 2082/83 same days' },
}
export const FISCAL_NOTE = 'Fiscal year 2083/84 runs 1 Shrawan – end Asar (17 Jul 2026 – 15 Jul 2027). Q2 = Kartik–Poush.'
export const AS_OF = '27 Nov 2026, 06:00 NPT'

export const LOCS = ORG.locations.map((l) => ({ id: l.id as Exclude<LocId, 'all'>, name: l.name, short: l.name.replace('Meridian ', ''), beds: l.beds }))
export const locName = (id: LocId) => (id === 'all' ? 'All locations' : LOCS.find((l) => l.id === id)!.name)

export const CHANNELS: { id: ChannelId; name: string; color: string }[] = [
  { id: 'inPerson', name: 'In-person (digitally booked)', color: '#94a3b8' },
  { id: 'video', name: 'Video consults', color: 'var(--brand)' },
  { id: 'text', name: 'Text consults', color: '#f5a524' },
  { id: 'rpm', name: 'RPM programmes', color: '#6d5dfc' },
  { id: 'packages', name: 'Health packages', color: '#0ea5e9' },
]
export const CH_SHORT: Record<ChannelId, string> = { inPerson: 'In-person', video: 'Video', text: 'Text', rpm: 'RPM', packages: 'Packages' }

export const PAYERS: { id: PayerId; name: string; share: number; ncr: number; arDays: number; writeOff: number; color: string }[] = [
  { id: 'self', name: 'Self-pay', share: 0.46, ncr: 99.2, arDays: 4, writeOff: 0.3, color: 'var(--brand)' },
  { id: 'corporate', name: 'Corporate contracts', share: 0.18, ncr: 97.1, arDays: 41, writeOff: 0.6, color: '#6d5dfc' },
  { id: 'insurance', name: 'Insurance / TPA', share: 0.24, ncr: 93.8, arDays: 62, writeOff: 1.4, color: '#f5a524' },
  { id: 'government', name: 'Govt. schemes (HIB / SSF)', share: 0.12, ncr: 88.6, arDays: 118, writeOff: 2.9, color: '#94a3b8' },
]

// Departments and their share of digital revenue (sums to 1)
export const DEPTS: { name: string; short: string; share: number; util: number; nps: number; ai: number; clinicians: number }[] = [
  { name: 'Cardiology', short: 'Cardiology', share: 0.27, util: 92, nps: 77, ai: 94, clinicians: 21 },
  { name: 'Internal Medicine', short: 'Internal Med', share: 0.16, util: 88, nps: 71, ai: 86, clinicians: 24 },
  { name: 'Endocrinology', short: 'Endocrine', share: 0.11, util: 81, nps: 74, ai: 91, clinicians: 9 },
  { name: 'Obstetrics & Gynecology', short: 'OBGYN', share: 0.1, util: 79, nps: 73, ai: 72, clinicians: 14 },
  { name: 'Pediatrics', short: 'Pediatrics', share: 0.09, util: 76, nps: 75, ai: 68, clinicians: 13 },
  { name: 'Orthopedics', short: 'Ortho', share: 0.09, util: 71, nps: 66, ai: 61, clinicians: 12 },
  { name: 'Neurology', short: 'Neurology', share: 0.07, util: 84, nps: 70, ai: 79, clinicians: 8 },
  { name: 'Dermatology', short: 'Derm', share: 0.05, util: 64, nps: 68, ai: 83, clinicians: 7 },
  { name: 'Pulmonology', short: 'Pulmonology', share: 0.04, util: 73, nps: 69, ai: 64, clinicians: 6 },
  { name: 'Psychiatry', short: 'Psychiatry', share: 0.02, util: 87, nps: 76, ai: 52, clinicians: 4 },
]
// 118 clinicians on digital rosters (128 provider seats incl. visiting consultants)

// Per-location, per-channel MTD volumes and average realised fee (gross).
// Consult totals per location: Central 9,820 · Lakeside 2,260 · Heart 3,410 = 15,490.
const BASE: Record<Exclude<LocId, 'all'>, Record<ChannelId, [number, number]>> = {
  loc1: { video: [4310, 1320], inPerson: [4620, 1180], text: [890, 800], rpm: [418, 3500], packages: [402, 9800] },
  loc2: { video: [960, 1050], inPerson: [1010, 980], text: [290, 800], rpm: [96, 3500], packages: [128, 6500] },
  loc3: { video: [1570, 1720], inPerson: [1585, 1640], text: [255, 950], rpm: [612, 3500], packages: [82, 18500] },
}
const DISCOUNT_RATE: Record<ChannelId, number> = { video: 0.032, inPerson: 0.028, text: 0.015, rpm: 0.02, packages: 0.086 }
const REFUND_RATE: Record<ChannelId, number> = { video: 0.009, inPerson: 0.004, text: 0.006, rpm: 0.003, packages: 0.007 }
// Channel-specific department weights (RPM is cardio/endocrine heavy; packages are internal-medicine led)
const CH_DEPT_W: Record<ChannelId, number[]> = {
  video: [0.25, 0.17, 0.13, 0.09, 0.1, 0.06, 0.07, 0.07, 0.04, 0.02],
  inPerson: [0.26, 0.15, 0.09, 0.13, 0.1, 0.14, 0.07, 0.03, 0.03, 0],
  text: [0.18, 0.22, 0.17, 0.11, 0.09, 0.03, 0.04, 0.1, 0.03, 0.03],
  rpm: [0.52, 0.08, 0.31, 0.04, 0, 0, 0.01, 0, 0.04, 0],
  packages: [0.24, 0.34, 0.06, 0.12, 0.06, 0.07, 0.05, 0.02, 0.03, 0.01],
}

// Full-month gross digital revenue, Dec 2025 → Oct 2026 (Rs.). Oct dips with Dashain closures.
const MONTHS = ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov']
const MONTHLY_GROSS = [21800000, 22400000, 22100000, 23900000, 24600000, 25200000, 25800000, 27100000, 28300000, 29000000, 27400000]
const BASE_GROSS = sumAll((l, c) => BASE[l][c][0] * BASE[l][c][1])
const PERIOD_K: Record<Period, number> = {
  mtd: 1,
  qtd: (MONTHLY_GROSS[10] * 14 / 31 + BASE_GROSS) / BASE_GROSS,
  ytd: (MONTHLY_GROSS[7] * 15 / 31 + MONTHLY_GROSS[8] + MONTHLY_GROSS[9] + MONTHLY_GROSS[10] + BASE_GROSS) / BASE_GROSS,
}
export const periodK = (p: Period) => PERIOD_K[p]

function sumAll(f: (l: Exclude<LocId, 'all'>, c: ChannelId) => number) {
  let s = 0
  for (const l of ['loc1', 'loc2', 'loc3'] as const) for (const c of CHANNELS) s += f(l, c.id)
  return s
}
/** Largest-remainder integer split so parts always sum to the total. */
export function split(total: number, weights: number[]) {
  const t = Math.round(total)
  const w = weights.reduce((a, b) => a + b, 0) || 1
  const raw = weights.map((x) => (t * x) / w)
  const out = raw.map(Math.floor)
  let rest = t - out.reduce((a, b) => a + b, 0)
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0])
  for (let i = 0; rest > 0 && i < order.length; i++, rest--) out[order[i][1]]++
  return out
}
function seeded(seed: string) {
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296 }
}
const r1 = (n: number) => Math.round(n * 10) / 10
const locsOf = (loc: LocId) => (loc === 'all' ? (['loc1', 'loc2', 'loc3'] as const) : ([loc] as const))
const deptIdx = (dept: string) => DEPTS.findIndex((d) => d.name === dept)
const payerShare = (payer: Filters['payer']) => (payer === 'all' ? 1 : PAYERS.find((p) => p.id === payer)!.share)
const lakhs = (n: number) => (n >= 10000000 ? `Rs. ${(n / 10000000).toFixed(2)} Cr` : n >= 100000 ? `Rs. ${(n / 100000).toFixed(1)} L` : `Rs. ${Math.round(n).toLocaleString('en-IN')}`)
export const fmtRs = lakhs

// ---------------------------------------------------------------------------
// Core scoped model
// ---------------------------------------------------------------------------
type ChannelRow = { id: ChannelId; name: string; count: number; avgFee: number; gross: number; discounts: number; refunds: number; net: number }
export type Scoped = ReturnType<typeof scope>
export function scope(f: Filters) {
  const k = PERIOD_K[f.period] * payerShare(f.payer)
  const di = deptIdx(f.dept)
  const locs = locsOf(f.loc)
  const channels: ChannelRow[] = CHANNELS.map((c) => {
    let count = 0, gross = 0
    for (const l of locs) {
      const [n, fee] = BASE[l][c.id]
      const dShare = di < 0 ? 1 : CH_DEPT_W[c.id][di]
      count += n * k * dShare
      gross += n * fee * k * dShare
    }
    count = Math.round(count); gross = Math.round(gross)
    const discounts = Math.round(gross * DISCOUNT_RATE[c.id])
    const refunds = Math.round(gross * REFUND_RATE[c.id])
    return { id: c.id, name: c.name, count, avgFee: count ? Math.round(gross / count) : 0, gross, discounts, refunds, net: 0 }
  })
  const gross = channels.reduce((a, c) => a + c.gross, 0)
  const payers = f.payer === 'all' ? PAYERS : PAYERS.filter((p) => p.id === f.payer)
  const pw = payers.reduce((a, p) => a + p.share, 0)
  const writeOffRate = payers.reduce((a, p) => a + p.share * p.writeOff, 0) / pw / 100
  const writeOffs = Math.round(gross * writeOffRate)
  const woSplit = split(writeOffs, channels.map((c) => c.gross))
  channels.forEach((c, i) => { c.net = c.gross - c.discounts - c.refunds - woSplit[i] })
  const discounts = channels.reduce((a, c) => a + c.discounts, 0)
  const refunds = channels.reduce((a, c) => a + c.refunds, 0)
  const net = gross - discounts - refunds - writeOffs
  const consults = channels.filter((c) => c.id === 'video' || c.id === 'inPerson' || c.id === 'text').reduce((a, c) => a + c.count, 0)
  const ncr = r1(payers.reduce((a, p) => a + p.share * p.ncr, 0) / pw + (f.loc === 'loc2' ? -0.8 : f.loc === 'loc3' ? 0.4 : 0) + (f.period === 'ytd' ? 0.3 : 0))
  const arDays = r1(payers.reduce((a, p) => a + p.share * p.arDays, 0) / pw + (f.loc === 'loc3' ? 2.6 : f.loc === 'loc2' ? -3.1 : 0))
  return { f, k, channels, gross, discounts, refunds, writeOffs, net, consults, ncr, arDays, payers, deptIndex: di }
}
const scopedMTD = () => scope(DEFAULT_FILTERS)

// ---------------------------------------------------------------------------
// KPI targets (editable; shared by home + insights)
// ---------------------------------------------------------------------------
export type KpiId = 'revenue' | 'consults' | 'ncr' | 'arDays' | 'wait' | 'nps' | 'docHours' | 'readmit'
export type KpiTarget = { id: KpiId; label: string; unit: string; better: 'up' | 'down'; target: number; owner: string; note: string }
let TARGETS: KpiTarget[] = [
  { id: 'revenue', label: 'Net digital revenue', unit: 'Rs. / month', better: 'up', target: 31000000, owner: 'CFO · Bikash Adhikari', note: 'Board-approved FY 2083/84 budget, monthly phasing' },
  { id: 'consults', label: 'Consultations', unit: '/ month', better: 'up', target: 16800, owner: 'COO · Rekha Gurung', note: 'Video + in-person (digitally booked) + text' },
  { id: 'ncr', label: 'Net collection rate', unit: '%', better: 'up', target: 97, owner: 'CFO · Bikash Adhikari', note: 'Payments ÷ (charges − contractual adjustments)' },
  { id: 'arDays', label: 'AR days', unit: 'days', better: 'down', target: 35, owner: 'Revenue cycle · Manoj Pillai', note: 'Outstanding receivables ÷ average daily net revenue' },
  { id: 'wait', label: 'Average wait (virtual)', unit: 'min', better: 'down', target: 5, owner: 'COO · Rekha Gurung', note: 'Check-in to clinician admit, virtual waiting room' },
  { id: 'nps', label: 'Net Promoter Score', unit: 'pts', better: 'up', target: 70, owner: 'Patient experience · Nisha Rai', note: 'Post-visit survey, 30-day rolling' },
  { id: 'docHours', label: 'Documentation hours saved', unit: 'h / month', better: 'up', target: 900, owner: 'CMIO · Dr. Meera Iyer', note: 'AI Scribe minutes saved vs. 2025 manual baseline' },
  { id: 'readmit', label: 'RPM-cohort 30-day readmissions', unit: '%', better: 'down', target: 10, owner: 'Medical director · Dr. Ananya Sharma', note: 'All-cause, enrolled ≥ 30 days; baseline 14.9%' },
]
export async function getTargets() { await sleep(350); return TARGETS.map((t) => ({ ...t })) }
export async function saveTargets(t: KpiTarget[]) { await sleep(800); TARGETS = t.map((x) => ({ ...x })); return TARGETS }
const tgt = (id: KpiId) => TARGETS.find((t) => t.id === id)!.target

// ---------------------------------------------------------------------------
// Headline KPIs + executive briefing
// ---------------------------------------------------------------------------
export type Kpi = { id: KpiId; label: string; value: number; display: string; target: number; targetDisplay: string; variance: number; varianceDisplay: string; good: boolean; better: 'up' | 'down'; spark: number[]; hint: string; tab: string }
const RATE_BY_PERIOD: Record<Period, { wait: number; nps: number; readmit: number }> = {
  mtd: { wait: 6.0, nps: 72, readmit: 8.7 }, qtd: { wait: 6.3, nps: 71, readmit: 9.0 }, ytd: { wait: 6.9, nps: 70, readmit: 9.6 },
}
const NOTES_PER_CONSULT = 0.59 // share of consults with AI Scribe drafts
const MIN_SAVED_PER_NOTE = 6.2
export function scribeImpact(s: Scoped) {
  const notes = Math.round(s.consults * NOTES_PER_CONSULT)
  const hours = Math.round((notes * MIN_SAVED_PER_NOTE) / 60)
  return { notes, hours, value: hours * 2400, slots: Math.round((hours * 60) / 15) }
}
export function headlineKpis(period: Period): Kpi[] {
  const s = scope({ ...DEFAULT_FILTERS, period })
  const pr = (full: number) => (period === 'mtd' ? (full * 27) / 30 : full * (PERIODS[period].days / 30.4))
  const rates = RATE_BY_PERIOD[period]
  const sc = scribeImpact(s)
  const mk = (id: KpiId, value: number, display: string, target: number, targetDisplay: string, spark: number[], hint: string, tab: string, abs = false): Kpi => {
    const t = TARGETS.find((x) => x.id === id)!
    const variance = abs ? value - target : ((value - target) / target) * 100
    const good = t.better === 'up' ? value >= target : value <= target
    const vd = abs ? `${variance >= 0 ? '+' : '−'}${Math.abs(r1(variance))}${t.unit === '%' ? ' pts' : t.unit === 'min' ? ' min' : t.unit === 'days' ? ' d' : ' pts'}` : `${variance >= 0 ? '+' : '−'}${Math.abs(r1(variance))}%`
    return { id, label: t.label, value, display, target, targetDisplay, variance, varianceDisplay: vd, good, better: t.better, spark, hint, tab }
  }
  const revSpark = [...MONTHLY_GROSS.map((g) => g * 0.948), (s.net / PERIOD_K[period]) * (30 / 27)].map((v) => Math.round(v / 100000))
  return [
    mk('revenue', s.net, lakhs(s.net), pr(tgt('revenue')), lakhs(pr(tgt('revenue'))), revSpark, `Gross ${lakhs(s.gross)} · ${PERIODS[period].label}`, 'finance'),
    mk('consults', s.consults, s.consults.toLocaleString('en-IN'), Math.round(pr(tgt('consults'))), Math.round(pr(tgt('consults'))).toLocaleString('en-IN'), [11820, 12140, 11960, 12880, 13210, 13540, 13900, 14460, 15020, 15310, 14180, 17210], `${Math.round((s.channels[1].count / s.consults) * 100)}% video`, 'operations'),
    mk('ncr', s.ncr, `${s.ncr}%`, tgt('ncr'), `${tgt('ncr')}%`, [95.1, 95.4, 95.2, 95.8, 96.0, 95.9, 96.3, 96.1, 96.6, 96.4, 95.7, s.ncr], 'Govt. schemes 88.6%', 'finance', true),
    mk('arDays', s.arDays, `${s.arDays} d`, tgt('arDays'), `≤ ${tgt('arDays')} d`, [41.2, 40.6, 40.9, 39.8, 39.1, 38.6, 37.9, 37.2, 36.8, 37.4, 38.9, s.arDays], 'HIB claims at 118 d', 'finance', true),
    mk('wait', rates.wait, `${rates.wait} min`, tgt('wait'), `≤ ${tgt('wait')} min`, [8.4, 8.1, 7.9, 7.6, 7.4, 7.1, 6.9, 6.6, 6.4, 6.2, 6.9, rates.wait], 'Lakeside 9 min', 'operations', true),
    mk('nps', rates.nps, String(rates.nps), tgt('nps'), String(tgt('nps')), [63, 64, 64, 66, 67, 67, 68, 69, 70, 71, 69, rates.nps], '4,812 responses', 'experience', true),
    mk('docHours', sc.hours, `${sc.hours.toLocaleString('en-IN')} h`, Math.round(pr(tgt('docHours'))), `${Math.round(pr(tgt('docHours'))).toLocaleString('en-IN')} h`, [212, 288, 341, 420, 486, 551, 612, 688, 760, 812, 741, Math.round(sc.hours / PERIOD_K[period] * 30 / 27)], `≈ ${sc.slots.toLocaleString('en-IN')} appointment slots`, 'workforce'),
    mk('readmit', rates.readmit, `${rates.readmit}%`, tgt('readmit'), `≤ ${tgt('readmit')}%`, [14.6, 14.1, 13.2, 12.6, 11.9, 11.4, 10.8, 10.1, 9.7, 9.3, 9.0, rates.readmit], 'Baseline 14.9% pre-RPM', 'clinical', true),
  ]
}

export type LeagueRow = { id: string; name: string; sub: string; revenue: number; target: number; consults: number; util: number; nps: number; wait: number; arDays: number; ai: number }
export function leagueTable(period: Period, by: 'location' | 'department'): LeagueRow[] {
  const prt = period === 'mtd' ? 27 / 30 : PERIODS[period].days / 30.4
  if (by === 'location') {
    const meta: Record<string, { util: number; nps: number; wait: number; ai: number; tShare: number }> = {
      loc1: { util: 86, nps: 71, wait: 6, ai: 81, tShare: 0.57 }, loc2: { util: 74, nps: 69, wait: 9, ai: 72, tShare: 0.13 }, loc3: { util: 91, nps: 78, wait: 4, ai: 93, tShare: 0.3 },
    }
    return LOCS.map((l) => {
      const s = scope({ ...DEFAULT_FILTERS, period, loc: l.id })
      const m = meta[l.id]
      return { id: l.id, name: l.name, sub: `${l.beds} beds`, revenue: s.net, target: Math.round(tgt('revenue') * prt * m.tShare), consults: s.consults, util: m.util, nps: m.nps, wait: m.wait, arDays: s.arDays, ai: m.ai }
    }).sort((a, b) => b.revenue / b.target - a.revenue / a.target)
  }
  const s = scope({ ...DEFAULT_FILTERS, period })
  const waits = [4.6, 6.8, 5.4, 6.1, 5.2, 7.9, 6.6, 5.8, 7.2, 3.9]
  return DEPTS.map((d, i) => {
    const sd = scope({ ...DEFAULT_FILTERS, period, dept: d.name })
    return { id: d.name, name: d.name, sub: `${d.clinicians} clinicians`, revenue: sd.net, target: Math.round(tgt('revenue') * prt * d.share * (i % 3 === 1 ? 1.04 : 0.97)), consults: sd.consults, util: d.util, nps: d.nps, wait: waits[i], arDays: r1(s.arDays + (i % 4) - 1.5), ai: d.ai }
  }).sort((a, b) => b.revenue - a.revenue)
}

export const REPORT_SOURCES = [
  'Revenue by service line & channel', 'Gross-to-net reconciliation', 'AR ageing by payer', 'HIB & SSF claim status',
  'Slot utilisation & no-shows', 'Virtual waiting-room times', 'Referral leakage', 'RPM programme outcomes',
  '30-day readmissions (RPM cohort)', 'AI Scribe usage & overrides', 'NPS & complaints', 'Review sentiment themes',
  'Corporate contract utilisation', 'Budget vs actual (FY 2083/84)',
]
export async function getBriefing(period: Period) {
  await sleep(650)
  const s = scope({ ...DEFAULT_FILTERS, period })
  const kpis = headlineKpis(period)
  const rev = kpis[0]
  const sc = scribeImpact(s)
  const ar = arAgeing(s)
  const govt90 = ar.byPayer.find((p) => p.id === 'government')!
  const leak = referralLeakage(s)
  const hf = Math.round(412 * Math.min(PERIOD_K[period], 3))
  const avoided = Math.round(hf * (0.149 - RATE_BY_PERIOD[period].readmit / 100))
  const video = s.channels.find((c) => c.id === 'video')!
  return {
    kpis,
    summary: {
      generatedAt: '27 Nov 2026, 06:12',
      reviewedBy: 'Anil Basnet, Practice Administrator',
      reviewedAt: '27 Nov 2026, 08:40',
      confidence: 0.92,
      sources: REPORT_SOURCES,
      headline: `${PERIODS[period].long} net digital revenue is ${rev.display}, ${rev.good ? 'ahead of' : 'behind'} the pro-rated budget by ${rev.varianceDisplay.replace('+', '').replace('−', '')}. Clinical and productivity indicators are strong; cash conversion from government-scheme claims is the main drag.`,
      wins: [
        { title: `Revenue ${rev.varianceDisplay} vs budget`, body: `${video.count.toLocaleString('en-IN')} video consults (${lakhs(video.net)} net) led growth as volumes recovered after Dashain–Tihar. Health packages contributed ${lakhs(s.channels[4].net)}.` },
        { title: `RPM readmissions ${RATE_BY_PERIOD[period].readmit}% vs 14.9% baseline`, body: `About ${avoided} heart-failure readmissions avoided in the enrolled cohort — the strongest evidence yet for the value-based corporate and HIB proposals.` },
        { title: `${sc.hours.toLocaleString('en-IN')} clinician hours returned by AI Scribe`, body: `${sc.notes.toLocaleString('en-IN')} notes drafted at 6.2 min saved each — equivalent to ${sc.slots.toLocaleString('en-IN')} 15-minute slots or ${lakhs(sc.value)} of clinician time. Every note was clinician-signed.` },
      ],
      risks: [
        { title: `AR days ${s.arDays} vs ≤ 35 target`, body: `Government-scheme (HIB/SSF) receivables average 118 days; ${lakhs(govt90.over90)} is older than 90 days. 212 HIB claims are awaiting resubmission after document queries.` },
        { title: 'Lakeside Clinic under-utilised', body: 'Utilisation 74% against 85% target, with a 9-minute average virtual wait and 8.7% in-person no-shows. Two Saturday OPD blocks run below 50% fill.' },
        { title: `Referral leakage ${leak.externalPct}%`, body: `${leak.external.toLocaleString('en-IN')} referrals went to external facilities, an estimated ${lakhs(leak.lostRevenue)} of revenue not retained. Neurosurgery and oncology account for 58% of leakage.` },
      ],
      decisions: [
        { title: 'Senior-citizen discount 10% → 15%', body: 'Est. −Rs. 4.2 L/month gross; modelled +6% repeat visits in the 60+ cohort. Awaiting your approval.', action: 'a1' },
        { title: 'Cardiac rehab tele-package pricing', body: '12-week programme at Rs. 14,500; break-even at 38 enrolments/month. Pricing committee recommends approval.', action: 'a2' },
        { title: 'HIB claims recovery cell (2 FTE)', body: `Cost Rs. 1.9 L/month against ${lakhs(govt90.over90)} aged receivables. Finance recommends a 6-month pilot.`, action: null },
      ],
    },
    league: { location: leagueTable(period, 'location'), department: leagueTable(period, 'department') },
  }
}
export async function regenerateSummary() { await sleep(2400); return { generatedAt: new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) } }

export type Approval = { id: string; kind: 'Discount policy' | 'Service pricing' | 'Data export'; title: string; requestedBy: string; role: string; submitted: string; impact: string; detail: { label: string; value: string }[]; risk: 'low' | 'moderate' | 'high'; status: 'pending' | 'approved' | 'rejected' }
let APPROVALS: Approval[] = [
  { id: 'a1', kind: 'Discount policy', title: 'Senior-citizen discount 10% → 15% (all OPD & video consults)', requestedBy: 'Anil Basnet', role: 'Practice Administrator', submitted: '2 days ago', impact: '−Rs. 4.2 L / month gross', risk: 'moderate', status: 'pending',
    detail: [{ label: 'Applies to', value: 'Patients aged 60+, OPD + video + text consults' }, { label: 'Current policy', value: '10% (since Shrawan 2081)' }, { label: 'Eligible visits / month', value: '2,940 (19% of consults)' }, { label: 'Revenue impact', value: '−Rs. 4.2 L / month gross, −Rs. 50.4 L / year' }, { label: 'Modelled upside', value: '+6% repeat visits in 60+ cohort (+Rs. 2.6 L / month)' }, { label: 'Effective from', value: '1 Poush 2083 (16 Dec 2026)' }] },
  { id: 'a2', kind: 'Service pricing', title: 'New service: Cardiac rehab tele-package (12 weeks)', requestedBy: 'Dr. Ananya Sharma', role: 'Medical Director · Cardiology', submitted: 'Yesterday', impact: '+Rs. 5.5 L / month at 38 enrolments', risk: 'low', status: 'pending',
    detail: [{ label: 'Price', value: 'Rs. 14,500 (VAT-exempt health service; 5% HST applies)' }, { label: 'Includes', value: '12 video sessions, RPM kit loan, dietitian & physio chat, exit echo' }, { label: 'Direct cost', value: 'Rs. 9,200 per enrolment' }, { label: 'Break-even', value: '38 enrolments / month' }, { label: 'Benchmark', value: 'In-person rehab Rs. 18,000; competitors Rs. 15,000–21,000' }] },
  { id: 'a3', kind: 'Data export', title: 'De-identified research export — HF RPM cohort (18,240 records)', requestedBy: 'Dr. Meera Iyer', role: 'CMIO · Research cell', submitted: '5 hours ago', impact: 'Above 10,000-record threshold', risk: 'high', status: 'pending',
    detail: [{ label: 'Dataset', value: 'RPM readings + outcomes, Jan 2025 – Oct 2026' }, { label: 'Records', value: '18,240 rows · 1,126 patients' }, { label: 'De-identification', value: 'Safe-harbour, dates shifted, MRN tokenised' }, { label: 'Purpose', value: 'NHRC-approved study ERB-2083-114' }, { label: 'Destination', value: 'Encrypted SFTP · research.meridianhospital.health' }, { label: 'Retention', value: '24 months, then destroyed' }] },
]
export async function getApprovals() { await sleep(450); return APPROVALS.map((a) => ({ ...a })) }
export async function decideApproval(id: string, decision: 'approved' | 'rejected') { await sleep(900); APPROVALS = APPROVALS.map((a) => (a.id === id ? { ...a, status: decision } : a)); return APPROVALS.find((a) => a.id === id)! }

export const BOARD_MEETING = {
  title: 'Board of Directors — Q2 review',
  date: 'Thu 11 Dec 2026', time: '10:00–13:00 NPT', bs: '25 Mangsir 2083',
  place: 'Board room, Central Campus · hybrid (video link sent)',
  attendees: 9,
  agenda: ['Q2 financial performance & FY forecast', 'Digital health programme: RPM outcomes', 'AI governance & safety report', 'Capital request: Lakeside Clinic refurbishment', 'HIB receivables recovery plan'],
  packSections: ['Executive summary', 'Financial performance', 'Revenue cycle & AR', 'Operations & capacity', 'Clinical quality & safety', 'Patient experience', 'Workforce & AI ROI', 'Growth & contracts', 'Risks & decisions log'],
}
export async function buildBoardPack(sections: string[]) { await sleep(2600); return { slides: sections.length * 3 + 2, file: `Board-pack-Q2-FY2083-84.pptx` } }

// ---------------------------------------------------------------------------
// Finance
// ---------------------------------------------------------------------------
export function arAgeing(s: Scoped) {
  // AR is a balance, not a flow: always uses the MTD daily run-rate for the scope.
  const mtd = scope({ ...s.f, period: 'mtd' })
  const perDay = mtd.net / 27
  const bucketsW: Record<PayerId, number[]> = { self: [0.94, 0.05, 0.01, 0], corporate: [0.55, 0.3, 0.1, 0.05], insurance: [0.44, 0.27, 0.16, 0.13], government: [0.24, 0.2, 0.18, 0.38] }
  const byPayer = s.payers.map((p) => {
    const bal = Math.round(perDay * (p.share / s.payers.reduce((a, x) => a + x.share, 0)) * p.arDays)
    const [b0, b1, b2, b3] = split(bal, bucketsW[p.id])
    return { id: p.id, name: p.name, total: bal, b0, b1, b2, over90: b3 }
  })
  const buckets = [
    { id: 'b0', label: '0–30 days', value: byPayer.reduce((a, p) => a + p.b0, 0) },
    { id: 'b1', label: '31–60 days', value: byPayer.reduce((a, p) => a + p.b1, 0) },
    { id: 'b2', label: '61–90 days', value: byPayer.reduce((a, p) => a + p.b2, 0) },
    { id: 'b3', label: '90+ days', value: byPayer.reduce((a, p) => a + p.over90, 0) },
  ]
  return { total: buckets.reduce((a, b) => a + b.value, 0), buckets, byPayer }
}
export async function getFinance(f: Filters) {
  await sleep(600)
  const s = scope(f)
  const di = s.deptIndex
  const depts = di < 0 ? DEPTS.map((d, i) => ({ d, i })) : [{ d: DEPTS[di], i: di }]
  // service line × channel matrix (net)
  const chSplit = Object.fromEntries(s.channels.map((c) => [c.id, split(c.net, depts.map(({ i }) => (di < 0 ? CH_DEPT_W[c.id][i] : 1)))])) as Record<ChannelId, number[]>
  const serviceLines = depts.map(({ d }, j) => {
    const row = { name: d.short, full: d.name, video: chSplit.video[j], inPerson: chSplit.inPerson[j], text: chSplit.text[j], rpm: chSplit.rpm[j], packages: chSplit.packages[j], total: 0 }
    row.total = row.video + row.inPerson + row.text + row.rpm + row.packages
    return row
  }).sort((a, b) => b.total - a.total)
  const payerMix = s.payers.map((p, i, arr) => ({ id: p.id, name: p.name, color: p.color, value: split(s.net, arr.map((x) => x.share))[i], ncr: p.ncr, arDays: p.arDays }))
  const collected = Math.round(s.net * s.ncr / 100)
  const refundReasons = split(s.refunds, [0.38, 0.24, 0.21, 0.17]).map((v, i) => ({ reason: ['Video session failed / dropped', 'Clinician-cancelled appointment', 'Duplicate payment (gateway)', 'Package service not rendered'][i], value: v, count: Math.max(1, Math.round(v / [1320, 1250, 1100, 9800][i])) }))
  const costToServe = [
    { channel: 'Text consult', cost: 141, fee: s.channels[2].avgFee }, { channel: 'Video consult', cost: 318, fee: s.channels[1].avgFee }, { channel: 'In-person (digital)', cost: 552, fee: s.channels[0].avgFee }, { channel: 'RPM (per patient-month)', cost: 1870, fee: 3500 },
  ]
  const clinHours = Math.round((s.channels[1].count * 14.2 + s.channels[0].count * 17.5 + s.channels[2].count * 6) / 60)
  const consultNet = s.channels.filter((c) => c.id !== 'rpm' && c.id !== 'packages').reduce((a, c) => a + c.net, 0)
  const locScale = f.loc === 'all' ? 1 : scope({ ...f, period: 'mtd' }).gross / scope({ ...DEFAULT_FILTERS, dept: f.dept, payer: f.payer }).gross
  const dScale = (di < 0 ? 1 : DEPTS[di].share) * payerShare(f.payer) * locScale
  const fyMonths = ['Jul*', 'Aug', 'Sep', 'Oct', 'Nov (MTD)']
  const fyGross = [MONTHLY_GROSS[7] * 15 / 31, MONTHLY_GROSS[8], MONTHLY_GROSS[9], MONTHLY_GROSS[10], BASE_GROSS]
  const budget = [14900000, 29600000, 29900000, 27000000, 27900000]
  const budgetVsActual = fyMonths.map((m, i) => ({ month: m, actual: Math.round(fyGross[i] * 0.948 * dScale), budget: Math.round(budget[i] * dScale) }))
  // Forecast: Nov full month → Jul (FY end), with widening confidence band
  const novFull = (s.net / PERIOD_K[f.period]) * (30 / 27)
  const histNet = MONTHLY_GROSS.map((g) => Math.round(g * 0.948 * dScale))
  const forecast = [
    ...MONTHS.slice(0, 11).map((m, i) => ({ month: m, actual: histNet[i], forecast: null as number | null, band: null as [number, number] | null })),
    { month: 'Nov', actual: null, forecast: Math.round(novFull), band: [Math.round(novFull * 0.97), Math.round(novFull * 1.03)] as [number, number] },
    ...['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul'].map((m, i) => {
      const v = novFull * (1 + 0.018 * (i + 1)) * (m === 'Jan' ? 0.96 : 1)
      const w = 0.04 + 0.018 * (i + 1)
      return { month: m, actual: null, forecast: Math.round(v), band: [Math.round(v * (1 - w)), Math.round(v * (1 + w))] as [number, number] }
    }),
  ]
  forecast[10].forecast = forecast[10].actual
  const fyForecast = budgetVsActual.reduce((a, b) => a + b.actual, 0) - budgetVsActual[4].actual + Math.round(novFull) + forecast.slice(12).reduce((a, b) => a + (b.forecast ?? 0), 0) - Math.round(forecast[19].forecast! * 0.5)
  return {
    s, serviceLines, payerMix, collected, ar: arAgeing(s), refundReasons, costToServe, clinHours, revPerClinHour: Math.round(consultNet / Math.max(1, clinHours)),
    budgetVsActual, forecast, fyForecast, fyBudget: Math.round(351000000 * dScale),
  }
}

// ---------------------------------------------------------------------------
// Operations
// ---------------------------------------------------------------------------
export async function getOperations(f: Filters) {
  await sleep(550)
  const s = scope(f)
  const locMeta = { loc1: { util: 86, fill: 89.6, wait: 6.0, noShow: 6.4 }, loc2: { util: 74, fill: 78.2, wait: 9.0, noShow: 9.1 }, loc3: { util: 91, fill: 93.1, wait: 4.0, noShow: 5.2 } }
  const byLoc = LOCS.map((l) => ({ id: l.id, name: l.short, ...locMeta[l.id], consults: scope({ ...f, loc: l.id }).consults }))
  const sel = f.loc === 'all' ? null : locMeta[f.loc]
  const pAdj = f.period === 'ytd' ? 0.9 : f.period === 'qtd' ? 0.3 : 0
  const avgWait = r1((sel?.wait ?? 6.0) + pAdj)
  const slotFill = r1((sel?.fill ?? 88.4) - pAdj)
  const noShow = r1((sel?.noShow ?? 6.8) + pAdj * 0.4)
  const deptUtil = DEPTS.map((d) => ({ name: d.short, full: d.name, util: d.util + (f.loc === 'loc2' ? -9 : f.loc === 'loc3' ? 3 : 0) })).filter((d) => s.deptIndex < 0 || d.full === f.dept).map((d) => ({ ...d, util: Math.max(40, Math.min(99, d.util)) }))
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const hours = Array.from({ length: 13 }, (_, i) => i + 8)
  const rnd = seeded(`heat-${f.loc}-${f.dept}`)
  const heat = days.map((d, di) => ({
    day: d,
    cells: hours.map((h) => {
      const base = h >= 10 && h <= 13 ? 0.93 : h >= 16 && h <= 18 ? 0.86 : h === 8 || h === 20 ? 0.48 : 0.72
      const dayK = d === 'Sat' ? 0.42 : d === 'Fri' ? 0.84 : d === 'Sun' ? 1.04 : 1
      return { hour: h, v: Math.max(8, Math.min(100, Math.round((base * dayK + (rnd() - 0.5) * 0.1) * 100 - (f.loc === 'loc2' ? 10 : 0)))) , di }
    }),
  }))
  const waitByHour = hours.map((h) => ({ hour: `${h > 12 ? h - 12 : h}${h >= 12 ? 'p' : 'a'}`, wait: r1(avgWait * (h >= 10 && h <= 12 ? 1.45 : h >= 17 && h <= 18 ? 1.3 : h === 8 ? 0.6 : 0.85)) }))
  const leak = referralLeakage(s)
  const beds = LOCS.filter((l) => f.loc === 'all' || l.id === f.loc).map((l) => ({ name: l.short, beds: l.beds, occupied: Math.round(l.beds * ({ loc1: 0.82, loc2: 0.64, loc3: 0.88 }[l.id])), alos: { loc1: 3.9, loc2: 2.6, loc3: 4.4 }[l.id] }))
  return {
    s, byLoc, deptUtil, avgWait, slotFill, noShow, lateCancel: r1(3.1 + pAdj * 0.2), noShowByChannel: [{ ch: 'Video', v: r1(noShow - 1.9) }, { ch: 'In-person', v: r1(noShow + 1.9) }, { ch: 'Text', v: 0 }],
    duration: [{ ch: 'Video', median: 14.2, p90: 24 }, { ch: 'In-person', median: 17.5, p90: 31 }, { ch: 'Text (clinician time)', median: 6.0, p90: 11 }],
    textSla: { target: '4 business hours', met: r1(91.6 - pAdj), median: '1 h 48 m', breached: Math.round(s.channels[2].count * (1 - (91.6 - pAdj) / 100)), afterHours: 17 },
    heat, waitByHour, leak, beds, contact: contactCentre(s),
  }
}
/** Shared contact centre run by the platform operator on this hospital's behalf. */
export function contactCentre(s: Scoped) {
  const k = s.k * (s.f.loc === 'all' ? 1 : s.f.loc === 'loc1' ? 0.62 : s.f.loc === 'loc2' ? 0.17 : 0.21) * (s.deptIndex < 0 ? 1 : DEPTS[s.deptIndex].share * 2.4)
  const calls = Math.round(18420 * k)
  const answered = Math.round(calls * 0.951)
  const inSla = Math.round(answered * 0.863)
  const bookings = Math.round(3960 * k)
  const avgFee = Math.round((s.channels[0].avgFee * 0.55 + s.channels[1].avgFee * 0.45) || 1250)
  const whatsapp = Math.round(calls * 0.38)
  return {
    operator: ORG.platform, calls, answered, abandoned: calls - answered, inSla, slaPct: answered ? r1((inSla / answered) * 100) : 0, slaTarget: '80% answered within 20 s',
    asa: 14, bookings, conversion: answered ? r1((bookings / answered) * 100) : 0, revenue: bookings * avgFee, whatsapp, languages: 'English · नेपाली · हिन्दी', hours: '24 × 7',
  }
}
export function referralLeakage(s: Scoped) {
  const total = Math.round(1184 * s.k * (s.f.loc === 'all' ? 1 : s.f.loc === 'loc1' ? 0.61 : s.f.loc === 'loc2' ? 0.22 : 0.17) * (s.deptIndex < 0 ? 1 : DEPTS[s.deptIndex].share * 3.2))
  const internal = Math.round(total * 0.711)
  const external = total - internal
  const specs = ['Neurosurgery', 'Oncology', 'Cardiac surgery', 'Radiology (MRI)', 'Nephrology / dialysis', 'Other']
  const ext = split(external, [0.33, 0.25, 0.14, 0.12, 0.09, 0.07])
  const val = [86000, 112000, 240000, 9500, 42000, 18000]
  const bySpecialty = specs.map((n, i) => ({ name: n, external: ext[i], value: ext[i] * val[i] }))
  return { total, internal, external, externalPct: total ? r1((external / total) * 100) : 0, retainedRevenue: Math.round(internal * 31500), lostRevenue: bySpecialty.reduce((a, b) => a + b.value, 0), bySpecialty }
}

// ---------------------------------------------------------------------------
// Clinical quality & safety
// ---------------------------------------------------------------------------
export async function getClinical(f: Filters) {
  await sleep(600)
  const s = scope(f)
  const locK = f.loc === 'all' ? 1 : f.loc === 'loc1' ? 418 / 1126 : f.loc === 'loc2' ? 96 / 1126 : 612 / 1126
  const programmes = [
    { name: 'Heart failure', enrolled: 412, adherence: 87.2, readmit: 8.1, baseline: 15.8 },
    { name: 'Hypertension', enrolled: 386, adherence: 83.9, readmit: 4.2, baseline: 6.1 },
    { name: 'Diabetes (CGM)', enrolled: 248, adherence: 81.4, readmit: 5.6, baseline: 8.9 },
    { name: 'COPD', enrolled: 80, adherence: 79.0, readmit: 13.8, baseline: 21.3 },
  ].map((p) => ({ ...p, enrolled: Math.round(p.enrolled * locK) }))
  const enrolled = programmes.reduce((a, p) => a + p.enrolled, 0)
  const patientDays = Math.round(enrolled * PERIODS[f.period].days * 0.97)
  const alerts = Math.round(patientDays * 0.034)
  const readmitTrend = MONTHS.map((m, i) => ({ month: m, cohort: [14.6, 14.1, 13.2, 12.6, 11.9, 11.4, 10.8, 10.1, 9.7, 9.3, 9.0, 8.7][i], baseline: 14.9 }))
  const incidents = [
    { cat: 'Medication', nearMiss: 9, noHarm: 6, low: 2, moderate: 0 },
    { cat: 'Identification', nearMiss: 4, noHarm: 2, low: 0, moderate: 0 },
    { cat: 'Telehealth technical', nearMiss: 7, noHarm: 5, low: 1, moderate: 0 },
    { cat: 'Delayed follow-up', nearMiss: 3, noHarm: 3, low: 2, moderate: 1 },
    { cat: 'Falls (in-person)', nearMiss: 1, noHarm: 2, low: 1, moderate: 0 },
    { cat: 'Lab / result handling', nearMiss: 5, noHarm: 1, low: 0, moderate: 0 },
  ].map((r) => {
    const sc = Math.min(1, s.k * (f.loc === 'all' ? 1 : 0.4)) * (f.period === 'mtd' ? 1 : 1)
    const k = f.period === 'mtd' ? 1 : PERIOD_K[f.period]
    const m = (n: number) => Math.round(n * k * (f.loc === 'all' ? 1 : sc + 0.2))
    return { cat: r.cat, nearMiss: m(r.nearMiss), noHarm: m(r.noHarm), low: m(r.low), moderate: m(r.moderate) }
  })
  const sc = scribeImpact(s)
  return {
    s,
    rpm: { enrolled, patientDays, adherence: 84.3, alerts, alertsPer100: 3.4, ttaMedian: 11, ttaCritical: 4, escalations: Math.round(alerts * 0.041), erVisits: Math.round(alerts * 0.009), readmit: RATE_BY_PERIOD[f.period].readmit, baseline: 14.9 },
    programmes, readmitTrend,
    careGaps: [
      { gap: 'HbA1c in last 90 days (diabetes)', eligible: 3120, closed: 2621 }, { gap: 'BP < 140/90 (hypertension)', eligible: 4410, closed: 3219 },
      { gap: 'Statin for ASCVD', eligible: 1860, closed: 1618 }, { gap: 'Influenza vaccine, 65+', eligible: 2240, closed: 1366 },
      { gap: 'Diabetic retinal screening (annual)', eligible: 3120, closed: 1841 }, { gap: 'HF on GDMT (≥ 3 pillars)', eligible: 412, closed: 309 },
    ].map((g) => ({ ...g, eligible: Math.round(g.eligible * (f.loc === 'all' ? 1 : locK)), closed: Math.round(g.closed * (f.loc === 'all' ? 1 : locK)) })),
    incidents,
    aiSafety: { outputs: sc.notes + Math.round(s.consults * 0.31), reviewed: 100, accepted: 87.0, modified: 11.2, rejected: 1.8, triageSessions: Math.round(4820 * s.k), underTriageReviewed: Math.round(14 * s.k), underTriageConfirmed: Math.max(1, Math.round(2 * s.k)), harm: 0, overTriage: 9.4 },
    documentation: { signed24h: 97.1, signed72h: 99.6, complete: 95.8, coded: 93.4, addenda: 2.1 },
    rxSafety: [
      { type: 'Drug–drug interaction', count: 182, accepted: 164 }, { type: 'Dose range', count: 64, accepted: 59 },
      { type: 'Drug–allergy', count: 37, accepted: 37 }, { type: 'Renal dose adjustment', count: 29, accepted: 24 }, { type: 'Duplicate therapy', count: 51, accepted: 41 },
    ].map((r) => ({ ...r, count: Math.round(r.count * s.k / (f.payer === 'all' ? 1 : payerShare(f.payer)) * (f.loc === 'all' ? 1 : 0.4)), accepted: Math.round(r.accepted * s.k / (f.payer === 'all' ? 1 : payerShare(f.payer)) * (f.loc === 'all' ? 1 : 0.4)) })),
  }
}

// ---------------------------------------------------------------------------
// Patient experience
// ---------------------------------------------------------------------------
export async function getExperience(f: Filters) {
  await sleep(550)
  const s = scope(f)
  const nps = f.loc === 'loc1' ? 71 : f.loc === 'loc2' ? 69 : f.loc === 'loc3' ? 78 : RATE_BY_PERIOD[f.period].nps
  const responses = Math.round(s.consults * 0.31)
  const promoters = Math.round(responses * (nps + 100) / 200 * 0.98 + responses * 0.01)
  const detractors = Math.round((promoters - (nps / 100) * responses))
  const k = f.period === 'mtd' ? 1 : PERIOD_K[f.period]
  const lk = f.loc === 'all' ? 1 : f.loc === 'loc1' ? 0.6 : f.loc === 'loc2' ? 0.18 : 0.22
  const complaints = [
    { cat: 'Waiting time', count: 41, days: 2.1 }, { cat: 'Billing & charges', count: 33, days: 4.8 }, { cat: 'Appointment changes', count: 27, days: 1.6 },
    { cat: 'Video / app technical', count: 22, days: 1.2 }, { cat: 'Staff communication', count: 14, days: 3.4 }, { cat: 'Clinical care', count: 6, days: 9.5 },
  ].map((c) => ({ ...c, count: Math.max(1, Math.round(c.count * k * lk)) }))
  return {
    s, contact: contactCentre(s), nps, responses, promoters, detractors, passives: responses - promoters - detractors,
    npsTrend: MONTHS.map((m, i) => ({ month: m, nps: [63, 64, 64, 66, 67, 67, 68, 69, 70, 71, 69, nps][i], target: tgt('nps') })),
    drivers: [
      { driver: 'Doctor explained clearly', impact: 0.31, score: 4.7 }, { driver: 'Video quality & ease of joining', impact: 0.18, score: 4.5 },
      { driver: 'Booking convenience', impact: 0.16, score: 4.6 }, { driver: 'Waiting time', impact: -0.21, score: 3.6 },
      { driver: 'Billing clarity', impact: -0.14, score: 3.9 }, { driver: 'Follow-up after visit', impact: 0.11, score: 4.2 },
    ],
    csat: [{ ch: 'RPM', v: 4.7 }, { ch: 'Video', v: 4.6 }, { ch: 'Text', v: 4.5 }, { ch: 'In-person', v: 4.4 }, { ch: 'Packages', v: 4.3 }],
    complaints,
    themes: [
      { theme: 'Doctors take time to explain, even on video', sentiment: 'positive' as const, mentions: 412, quote: 'Dr. Sharma explained my echo report line by line.' },
      { theme: 'Easy to book and pay from the app', sentiment: 'positive' as const, mentions: 287, quote: 'Booked for my father in Pokhara in two minutes.' },
      { theme: 'Waiting room delays at Lakeside evenings', sentiment: 'negative' as const, mentions: 96, quote: 'Waited 25 minutes after my slot time.' },
      { theme: 'Package bills hard to understand', sentiment: 'negative' as const, mentions: 71, quote: 'Not clear which tests were included.' },
      { theme: 'RPM nurses call quickly when readings change', sentiment: 'positive' as const, mentions: 158, quote: 'Nurse called within 10 minutes of my BP reading.' },
    ],
    adoption: { registrations: Math.round(6120 * k * lk), mau: Math.round(28400 * lk), mauGrowth: 9.4, digitalBooking: 71.2, ePayment: 83.5, languages: [{ lang: 'English', pct: 58 }, { lang: 'नेपाली', pct: 36 }, { lang: 'हिन्दी', pct: 6 }] },
    access: [
      { label: 'Screen-reader sessions', value: Math.round(312 * k * lk).toLocaleString('en-IN') }, { label: 'Large-text mode users', value: Math.round(2140 * lk).toLocaleString('en-IN') },
      { label: 'Family / proxy accounts', value: Math.round(5860 * lk).toLocaleString('en-IN') }, { label: 'Interpreter-assisted video', value: Math.round(84 * k * lk).toLocaleString('en-IN') },
      { label: 'WCAG 2.2 AA audit', value: '98% pass' }, { label: 'Low-bandwidth (audio-only) fallback', value: `${Math.round(6.1 * 10) / 10}% of calls` },
    ],
  }
}

// ---------------------------------------------------------------------------
// Workforce & AI ROI
// ---------------------------------------------------------------------------
export async function getWorkforce(f: Filters) {
  await sleep(550)
  const s = scope(f)
  const sc = scribeImpact(s)
  const k = PERIOD_K[f.period]
  const deptRows = DEPTS.filter((d) => s.deptIndex < 0 || d.name === f.dept).map((d) => {
    const sd = scope({ ...f, dept: d.name })
    const cons = sd.consults
    const clin = Math.max(1, Math.round(d.clinicians * (f.loc === 'all' ? 1 : f.loc === 'loc1' ? 0.6 : f.loc === 'loc2' ? 0.15 : 0.25)))
    const hours = Math.round(cons * 0.27)
    const net = sd.channels.filter((c) => c.id !== 'packages' && c.id !== 'rpm').reduce((a, c) => a + c.net, 0)
    return { dept: d.short, full: d.name, clinicians: clin, consultsPerDay: r1(cons / clin / (PERIODS[f.period].days * 0.86)), revPerHour: Math.round(net / Math.max(1, hours)), ai: d.ai, afterHours: Math.round(34 - d.ai * 0.2 + (d.name === 'Orthopedics' ? 6 : 0)) }
  })
  return {
    s, sc, deptRows,
    scribe: { ...sc, minutesPerNote: MIN_SAVED_PER_NOTE, accepted: 87, edits: 1.4, clinicianRate: 2400, monthly: MONTHS.map((m, i) => ({ month: m, hours: [212, 288, 341, 420, 486, 551, 612, 688, 760, 812, 741, Math.round((sc.hours / k) * 30 / 27)][i] })) },
    afterHoursTrend: MONTHS.map((m, i) => ({ month: m, minutes: [41, 40, 38, 35, 33, 30, 28, 26, 23, 21, 22, 18][i] })),
    licences: [
      { name: 'Provider seats', used: 128, total: 150, active: 119 }, { name: 'AI Scribe minutes', used: 41200, total: 60000, active: 0 },
      { name: 'Concurrent video rooms (peak)', used: 58, total: 80, active: 0 }, { name: 'RPM device licences', used: 1126, total: 1400, active: 1061 },
      { name: 'SMS & WhatsApp credits', used: 182000, total: 250000, active: 0 },
    ],
    roi: { annualLicence: 18600000, annualValue: Math.round((sc.value / k) * 12 * 30 / 27 + 1.9e7) },
    burnout: { afterHours: 18, inboxPerDay: 23, overtime: 6.2, wellbeing: 3.9 },
  }
}

// ---------------------------------------------------------------------------
// Growth
// ---------------------------------------------------------------------------
export async function getGrowth(f: Filters) {
  await sleep(550)
  const s = scope(f)
  const k = PERIOD_K[f.period]
  const lk = f.loc === 'all' ? 1 : f.loc === 'loc1' ? 0.6 : f.loc === 'loc2' ? 0.17 : 0.23
  const newShare = 0.286
  const newVsReturning = MONTHS.map((m, i) => {
    const total = [11820, 12140, 11960, 12880, 13210, 13540, 13900, 14460, 15020, 15310, 14180, s.consults / k][i] * (i < 11 ? lk : 1)
    const nw = Math.round(total * (newShare - 0.004 * (11 - i) * 0.5))
    return { month: m, new: nw, returning: Math.round(total) - nw }
  })
  const districts = [
    { d: 'Kathmandu', p: 'Bagmati', w: 0.41 }, { d: 'Lalitpur', p: 'Bagmati', w: 0.14 }, { d: 'Bhaktapur', p: 'Bagmati', w: 0.07 }, { d: 'Kaski (Pokhara)', p: 'Gandaki', w: 0.12 },
    { d: 'Chitwan', p: 'Bagmati', w: 0.06 }, { d: 'Kavrepalanchok', p: 'Bagmati', w: 0.04 }, { d: 'Morang', p: 'Koshi', w: 0.04 }, { d: 'Rupandehi', p: 'Lumbini', w: 0.04 },
    { d: 'Other districts', p: '—', w: 0.05 }, { d: 'Outside Nepal (diaspora)', p: '—', w: 0.03 },
  ]
  const patients = Math.round(s.consults * 0.82)
  const catch_ = split(patients, districts.map((x) => x.w)).map((v, i) => ({ ...districts[i], patients: v, revenue: Math.round((s.net * v) / patients), growth: [6.1, 8.4, 5.2, 14.8, 11.2, 7.4, 18.6, 16.2, 9.1, 22.4][i] }))
  const contracts = [
    { name: 'Annapurna Hydropower Ltd.', lives: 2400, util: 31, revenue: 1840000, renewal: '15 Jan 2027', status: 'active' },
    { name: 'Himal Cement Industries', lives: 1850, util: 27, revenue: 1220000, renewal: '30 Mar 2027', status: 'active' },
    { name: 'Kantipur Textiles Pvt. Ltd.', lives: 1120, util: 22, revenue: 640000, renewal: '16 Dec 2026', status: 'due' },
    { name: 'Gandaki Software Park', lives: 760, util: 38, revenue: 590000, renewal: '14 Jul 2027', status: 'active' },
    { name: 'Trishuli Logistics', lives: 540, util: 19, revenue: 280000, renewal: '28 Feb 2027', status: 'active' },
    { name: 'Bagmati Teachers’ Cooperative', lives: 3200, util: 12, revenue: 410000, renewal: 'In negotiation', status: 'priority' },
  ].map((c) => ({ ...c, revenue: Math.round(c.revenue * k * lk) }))
  const campaigns = [
    { ch: 'Google search', leads: 3820, bookings: 1240, revenue: 1710000, spend: 310000 }, { ch: 'Facebook & Instagram', leads: 5210, bookings: 980, revenue: 1190000, spend: 285000 },
    { ch: 'WhatsApp re-engagement', leads: 2140, bookings: 1120, revenue: 1420000, spend: 42000 }, { ch: 'Corporate HR campaigns', leads: 860, bookings: 540, revenue: 1360000, spend: 95000 },
    { ch: 'Doctor referrals (external)', leads: 690, bookings: 610, revenue: 1580000, spend: 0 }, { ch: 'SMS recall (care gaps)', leads: 1930, bookings: 870, revenue: 980000, spend: 38000 },
  ].map((c) => ({ ...c, leads: Math.round(c.leads * k * lk), bookings: Math.round(c.bookings * k * lk), revenue: Math.round(c.revenue * k * lk), spend: Math.round(c.spend * k * lk) }))
  const memberships = PLANS.map((p) => ({ name: p.name, members: Math.round(p.members * lk), price: p.price, period: p.period, color: p.color, churn: { m1: 2.1, m2: 1.4, m3: 1.8, m4: 0.6, m5: 0 }[p.id as 'm1'] ?? 1.5, mrr: Math.round(p.members * lk * (p.period === 'month' ? p.price : p.period === 'year' ? p.price / 12 : p.price / 10)) }))
  return { s, newVsReturning, newPatients: Math.round(s.consults * newShare), catchment: catch_, contracts, campaigns, memberships }
}

// ---------------------------------------------------------------------------
// Drill-down (click a bar → breakdown drawer)
// ---------------------------------------------------------------------------
export type DrillRow = { label: string; sub?: string; value: number }
export type Drill = { title: string; subtitle: string; unit: 'money' | 'count' | 'pct'; rows: DrillRow[]; note?: string }
export async function drill(kind: string, key: string, f: Filters): Promise<Drill> {
  await sleep(500)
  const s = scope(f)
  const provs = (dept: string) => PROVIDERS.filter((p) => p.department === dept)
  if (kind === 'serviceLine') {
    const d = DEPTS.find((x) => x.short === key || x.name === key)!
    const sd = scope({ ...f, dept: d.name })
    const named = provs(d.name)
    const others = Math.max(1, d.clinicians - named.length)
    const w = [...named.map((_, i) => 0.22 - i * 0.04), 1 - named.reduce((a, _, i) => a + 0.22 - i * 0.04, 0)]
    const parts = split(sd.net, w)
    return { title: `${d.name} — net revenue`, subtitle: `${PERIODS[f.period].range} · ${locName(f.loc)}`, unit: 'money', rows: [...named.map((p, i) => ({ label: p.name, sub: `${p.specialty} · ${p.location.replace('Meridian ', '')}`, value: parts[i] })), { label: `${others} other clinicians`, sub: 'Consultants & visiting faculty', value: parts[named.length] }], note: `Channels: ${sd.channels.map((c) => `${CH_SHORT[c.id]} ${lakhs(c.net)}`).join(' · ')}` }
  }
  if (kind === 'channel') {
    const c = s.channels.find((x) => x.id === key)!
    const di = s.deptIndex
    const rows = (di < 0 ? DEPTS.map((d, i) => ({ d, i })) : [{ d: DEPTS[di], i: di }])
    const parts = split(c.net, rows.map(({ i }) => (di < 0 ? CH_DEPT_W[c.id][i] : 1)))
    return { title: `${c.name} — by department`, subtitle: `${c.count.toLocaleString('en-IN')} ${c.id === 'rpm' ? 'patient-months' : c.id === 'packages' ? 'packages' : 'consults'} · avg ${lakhs(c.avgFee)}`, unit: 'money', rows: rows.map(({ d }, j) => ({ label: d.name, value: parts[j] })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value) }
  }
  if (kind === 'ar') {
    const ar = arAgeing(s)
    const idx = ['0–30 days', '31–60 days', '61–90 days', '90+ days'].indexOf(key)
    const field = (['b0', 'b1', 'b2', 'over90'] as const)[idx]
    return { title: `AR ${key} — by payer`, subtitle: `Balance as of ${AS_OF}`, unit: 'money', rows: ar.byPayer.map((p) => ({ label: p.name, sub: `${PAYERS.find((x) => x.id === p.id)!.arDays} avg AR days`, value: p[field] })).sort((a, b) => b.value - a.value), note: idx >= 2 ? 'HIB claims older than 60 days: 212 awaiting resubmission after document queries (discharge summary, referral slip).' : undefined }
  }
  if (kind === 'payer') {
    const p = PAYERS.find((x) => x.id === key)!
    const sub = key === 'insurance' ? ['Sagarmatha General TPA', 'Himalayan Life TPA', 'Nepal Medi-Claim Services', 'Other insurers'] : key === 'government' ? ['Health Insurance Board (HIB)', 'Social Security Fund (SSF)', 'Bipanna Nagarik (impoverished citizens)', 'Senior citizen free care'] : key === 'corporate' ? ['Annapurna Hydropower', 'Himal Cement', 'Kantipur Textiles', 'Other contracts'] : ['Card / wallet (eSewa, Khalti)', 'ConnectIPS / bank', 'Cash at counter', 'International cards']
    const v = split(Math.round(s.net * p.share / s.payers.reduce((a, x) => a + x.share, 0)), [0.46, 0.27, 0.17, 0.1])
    return { title: `${p.name} — net revenue`, subtitle: `NCR ${p.ncr}% · ${p.arDays} AR days`, unit: 'money', rows: sub.map((l, i) => ({ label: l, value: v[i] })) }
  }
  if (kind === 'util') {
    const d = DEPTS.find((x) => x.short === key)!
    const named = provs(d.name)
    const rnd = seeded(key)
    return { title: `${d.name} — utilisation by clinician`, subtitle: 'Booked ÷ available slot-minutes', unit: 'pct', rows: [...named.map((p) => ({ label: p.name, sub: p.location.replace('Meridian ', ''), value: Math.min(99, Math.round(d.util + (rnd() - 0.3) * 12)) })), { label: 'Department average', value: d.util }] }
  }
  if (kind === 'location') {
    const l = LOCS.find((x) => x.short === key || x.id === key)!
    const sl = scope({ ...f, loc: l.id })
    return { title: `${l.name} — consults by channel`, subtitle: PERIODS[f.period].range, unit: 'count', rows: sl.channels.filter((c) => c.id !== 'rpm' && c.id !== 'packages').map((c) => ({ label: c.name, value: c.count })) }
  }
  if (kind === 'leak') {
    const leak = referralLeakage(s)
    const r = leak.bySpecialty.find((x) => x.name === key)!
    const parts = split(r.external, [0.42, 0.31, 0.18, 0.09])
    return { title: `${key} — external referrals`, subtitle: `${r.external} referrals · est. ${lakhs(r.value)} not retained`, unit: 'count', rows: ['Patient preference / proximity', 'Service not offered in-network', 'Insurance network restriction', 'No slot within 7 days'].map((l, i) => ({ label: l, value: parts[i] })) }
  }
  if (kind === 'complaint') {
    const parts = split(Number(key.split('|')[1]), [0.5, 0.3, 0.2])
    return { title: `${key.split('|')[0]} complaints`, subtitle: 'By location', unit: 'count', rows: LOCS.map((l, i) => ({ label: l.name, value: parts[i] })) }
  }
  if (kind === 'district') {
    const parts = split(Number(key.split('|')[1]), [0.44, 0.31, 0.25])
    return { title: `${key.split('|')[0]} — patients by channel`, subtitle: PERIODS[f.period].range, unit: 'count', rows: ['Video', 'In-person', 'Text & RPM'].map((l, i) => ({ label: l, value: parts[i] })) }
  }
  if (kind === 'month') {
    const total = Number(key.split('|')[1])
    const parts = split(total, CHANNELS.map((c) => s.channels.find((x) => x.id === c.id)!.net))
    return { title: `${key.split('|')[0]} — by channel`, subtitle: 'Net revenue', unit: 'money', rows: CHANNELS.map((c, i) => ({ label: c.name, value: parts[i] })) }
  }
  const d = DEPTS.find((x) => x.short === key)
  return { title: key, subtitle: PERIODS[f.period].range, unit: 'count', rows: d ? provs(d.name).map((p) => ({ label: p.name, value: 1 })) : [] }
}

export async function exportDashboard(fmt: 'PDF' | 'PPT', tab: string) { await sleep(1800); return { file: `${ORG.short}-${tab}-insights-${new Date().toISOString().slice(0, 10)}.${fmt === 'PDF' ? 'pdf' : 'pptx'}`, pages: fmt === 'PDF' ? 6 : 9 } }
export async function scheduleDashboard(cfg: { freq: string; recipients: string[] }) { await sleep(900); return cfg }

// ===========================================================================
// REPORT LIBRARY
// ===========================================================================
export type Fmt = 'CSV' | 'XLSX' | 'PDF'
export type ParamKey = 'period' | 'location' | 'department' | 'payer' | 'channel' | 'provider' | 'month'
export type MeasureKind = 'money' | 'int' | 'pct' | 'dec' | 'min' | 'days'
export type Measure = { key: string; label: string; kind: MeasureKind; base: number; agg?: 'sum' | 'avg' }
export type ReportDef = {
  id: string; name: string; cat: string; owner: string; desc: string; params: ParamKey[]; formats: Fmt[]; lastRun: string
  phi?: boolean; phase2?: boolean; statutory?: string; dim: string; rows: string[]; weights?: number[]; measures: Measure[]; custom?: boolean; sharedWith?: string[]
}
export const REPORT_CATS = ['Finance', 'Revenue cycle', 'Operations', 'Clinical', 'RPM', 'AI & documentation', 'Patient experience', 'Compliance & audit', 'Workforce', 'Pharmacy & lab', 'Regulatory / statutory'] as const
const DEPT_ROWS = DEPTS.map((d) => d.name)
const DEPT_W = DEPTS.map((d) => d.share)
const LOC_ROWS = LOCS.map((l) => l.name)
const LOC_W = [0.58, 0.17, 0.25]
const PAYER_ROWS = PAYERS.map((p) => p.name)
const PAYER_W = PAYERS.map((p) => p.share)
const CH_ROWS = ['Video consults', 'In-person (digital)', 'Text consults', 'RPM programmes', 'Health packages']
const MTD = scopedMTD()
const CH_W = MTD.channels.map((c) => c.net)
const PROV_ROWS = PROVIDERS.map((p) => p.name)
const MONTH_ROWS = ['Shrawan', 'Bhadra', 'Asoj', 'Kartik', 'Mangsir (to date)']
const MONTH_W = [0.104, 0.212, 0.217, 0.205, 0.224]
const m = (key: string, label: string, kind: MeasureKind, base: number, agg: 'sum' | 'avg' = kind === 'money' || kind === 'int' ? 'sum' : 'avg'): Measure => ({ key, label, kind, base, agg })
const NET = MTD.net, GROSS = MTD.gross, CONS = MTD.consults
const R = (o: Omit<ReportDef, 'formats'> & { formats?: Fmt[] }): ReportDef => ({ formats: ['CSV', 'XLSX', 'PDF'], ...o })

export const REPORTS: ReportDef[] = [
  // Finance
  R({ id: 'fin-01', name: 'Revenue by service line & channel', cat: 'Finance', owner: 'Bikash Adhikari (CFO)', desc: 'Gross and net digital revenue by department with channel split.', params: ['period', 'location', 'channel'], lastRun: '27 Nov, 06:00', dim: 'Department', rows: DEPT_ROWS, weights: DEPT_W, measures: [m('cons', 'Consults', 'int', CONS), m('gross', 'Gross', 'money', GROSS), m('net', 'Net', 'money', NET)] }),
  R({ id: 'fin-02', name: 'Gross-to-net reconciliation', cat: 'Finance', owner: 'Bikash Adhikari (CFO)', desc: 'Gross charges to net revenue: discounts, refunds and write-offs by channel.', params: ['period', 'location'], lastRun: '27 Nov, 06:00', dim: 'Channel', rows: CH_ROWS, weights: CH_W, measures: [m('gross', 'Gross', 'money', GROSS), m('disc', 'Discounts', 'money', MTD.discounts), m('ref', 'Refunds', 'money', MTD.refunds), m('wo', 'Write-offs', 'money', MTD.writeOffs), m('net', 'Net', 'money', NET)] }),
  R({ id: 'fin-03', name: 'Budget vs actual — FY 2083/84', cat: 'Finance', owner: 'Bikash Adhikari (CFO)', desc: 'Monthly net revenue against the board-approved budget, Nepali fiscal months.', params: ['location', 'department'], lastRun: '26 Nov, 18:30', dim: 'Month (BS)', rows: MONTH_ROWS, weights: MONTH_W, measures: [m('budget', 'Budget', 'money', 125300000), m('actual', 'Actual', 'money', 121040000), m('var', 'Variance %', 'pct', -3.4)] }),
  R({ id: 'fin-04', name: 'Payer mix', cat: 'Finance', owner: 'Bikash Adhikari (CFO)', desc: 'Net revenue, collection rate and AR days by payer class.', params: ['period', 'location', 'department'], lastRun: '25 Nov, 09:12', dim: 'Payer', rows: PAYER_ROWS, weights: PAYER_W, measures: [m('net', 'Net revenue', 'money', NET), m('ncr', 'NCR', 'pct', MTD.ncr), m('ar', 'AR days', 'days', MTD.arDays)] }),
  R({ id: 'fin-05', name: 'Cost-to-serve per consult', cat: 'Finance', owner: 'Sabina Thapa (Costing)', desc: 'Fully-loaded cost per consult by channel: clinician time, platform, gateway fees, overheads.', params: ['period', 'location'], lastRun: '20 Nov, 11:40', dim: 'Channel', rows: CH_ROWS.slice(0, 3), measures: [m('cost', 'Cost / consult', 'money', 337, 'avg'), m('fee', 'Avg fee', 'money', 1270, 'avg'), m('margin', 'Contribution %', 'pct', 73)] }),
  R({ id: 'fin-06', name: 'Revenue per clinician hour', cat: 'Finance', owner: 'Sabina Thapa (Costing)', desc: 'Consult revenue divided by scheduled clinician hours, by department.', params: ['period', 'location', 'department'], lastRun: '24 Nov, 08:00', dim: 'Department', rows: DEPT_ROWS, weights: DEPT_W, measures: [m('hours', 'Clinician hours', 'int', 3870), m('rph', 'Revenue / hour', 'money', 4940, 'avg')] }),
  R({ id: 'fin-07', name: 'Discounts & concessions register', cat: 'Finance', owner: 'Anil Basnet (Practice admin)', desc: 'Every discount scheme with uses, value and approver.', params: ['period', 'location'], lastRun: '27 Nov, 07:15', dim: 'Scheme', rows: ['Senior citizen (10%)', 'Staff & dependants', 'Corporate contract rate', 'Health-camp voucher', 'Bipanna Nagarik', 'Promo code — WINTER26'], weights: [0.31, 0.12, 0.27, 0.08, 0.14, 0.08], measures: [m('uses', 'Uses', 'int', 3940), m('value', 'Value', 'money', MTD.discounts)] }),
  R({ id: 'fin-08', name: 'Refunds register', cat: 'Finance', owner: 'Manoj Pillai (Billing)', desc: 'Refunds by reason, gateway and turnaround time.', params: ['period', 'location', 'channel'], lastRun: '27 Nov, 07:15', dim: 'Reason', rows: ['Video session failed / dropped', 'Clinician-cancelled appointment', 'Duplicate payment (gateway)', 'Package service not rendered'], weights: [0.38, 0.24, 0.21, 0.17], measures: [m('count', 'Refunds', 'int', 172), m('value', 'Value', 'money', MTD.refunds), m('tat', 'Avg TAT (days)', 'days', 2.4)] }),
  R({ id: 'fin-09', name: 'Daily cash & gateway settlement', cat: 'Finance', owner: 'Manoj Pillai (Billing)', desc: 'Collections by gateway (eSewa, Khalti, ConnectIPS, cards) vs bank settlement.', params: ['period', 'location'], formats: ['CSV', 'XLSX'], lastRun: '27 Nov, 06:00', dim: 'Gateway', rows: ['eSewa', 'Khalti', 'ConnectIPS', 'Visa / Mastercard', 'Cash at counter'], weights: [0.29, 0.18, 0.21, 0.19, 0.13], measures: [m('coll', 'Collected', 'money', Math.round(NET * 0.46)), m('settled', 'Settled', 'money', Math.round(NET * 0.452)), m('fees', 'Gateway fees', 'money', Math.round(NET * 0.46 * 0.012))] }),
  R({ id: 'fin-10', name: 'Revenue forecast with confidence band', cat: 'Finance', owner: 'Bikash Adhikari (CFO)', desc: 'Rolling forecast to fiscal year-end (Asar) with P10/P90 range.', params: ['location', 'department'], lastRun: '27 Nov, 06:05', dim: 'Month (BS)', rows: ['Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra', 'Baisakh', 'Jestha', 'Asar'], measures: [m('p50', 'Forecast (P50)', 'money', 266000000), m('p10', 'P10', 'money', 244000000), m('p90', 'P90', 'money', 289000000)] }),
  // Revenue cycle
  R({ id: 'rc-01', name: 'AR ageing by payer', cat: 'Revenue cycle', owner: 'Manoj Pillai (Billing)', desc: 'Outstanding receivables in 0–30 / 31–60 / 61–90 / 90+ buckets.', params: ['location', 'payer'], lastRun: '27 Nov, 06:00', dim: 'Payer', rows: PAYER_ROWS, weights: [0.05, 0.19, 0.39, 0.37], measures: [m('b0', '0–30', 'money', 18500000), m('b1', '31–60', 'money', 8100000), m('b2', '61–90', 'money', 5200000), m('b3', '90+', 'money', 7900000)] }),
  R({ id: 'rc-02', name: 'Net collection rate trend', cat: 'Revenue cycle', owner: 'Manoj Pillai (Billing)', desc: 'Monthly NCR by payer class against the 97% target.', params: ['location', 'payer'], lastRun: '26 Nov, 06:00', dim: 'Month (BS)', rows: MONTH_ROWS, measures: [m('ncr', 'NCR', 'pct', 96.2), m('coll', 'Collected', 'money', 120800000)] , weights: MONTH_W }),
  R({ id: 'rc-03', name: 'Claim denials & resubmissions', cat: 'Revenue cycle', owner: 'Manoj Pillai (Billing)', desc: 'Denied insurance and scheme claims by reason, with resubmission status.', params: ['period', 'payer'], lastRun: '27 Nov, 06:00', dim: 'Denial reason', rows: ['Missing discharge summary', 'Referral slip absent (HIB)', 'Package ceiling exceeded', 'Eligibility lapsed', 'Coding mismatch', 'Duplicate claim'], weights: [0.27, 0.24, 0.16, 0.14, 0.12, 0.07], measures: [m('cl', 'Claims', 'int', 386), m('val', 'Value', 'money', 3480000), m('resub', 'Resubmitted %', 'pct', 62)] }),
  R({ id: 'rc-04', name: 'Unbilled encounters', cat: 'Revenue cycle', owner: 'Manoj Pillai (Billing)', desc: 'Completed consults without a finalised invoice after 48 hours.', params: ['period', 'location', 'department'], lastRun: '27 Nov, 07:00', dim: 'Department', rows: DEPT_ROWS, weights: DEPT_W, measures: [m('enc', 'Encounters', 'int', 214), m('val', 'Est. value', 'money', 289000)] }),
  R({ id: 'rc-05', name: 'Corporate contract billing', cat: 'Revenue cycle', owner: 'Rabin Shakya (Corporate sales)', desc: 'Monthly invoicing per corporate client: lives, utilisation, invoiced and paid.', params: ['period'], lastRun: '25 Nov, 10:00', dim: 'Client', rows: ['Annapurna Hydropower Ltd.', 'Himal Cement Industries', 'Kantipur Textiles Pvt. Ltd.', 'Gandaki Software Park', 'Trishuli Logistics', 'Bagmati Teachers’ Cooperative'], weights: [0.37, 0.24, 0.13, 0.12, 0.06, 0.08], measures: [m('inv', 'Invoiced', 'money', 4980000), m('paid', 'Paid', 'money', 3920000), m('util', 'Utilisation %', 'pct', 25)] }),
  // Operations
  R({ id: 'op-01', name: 'Slot utilisation & fill rate', cat: 'Operations', owner: 'Rekha Gurung (COO)', desc: 'Booked vs available slot-minutes by department and location.', params: ['period', 'location', 'department'], lastRun: '27 Nov, 06:00', dim: 'Department', rows: DEPT_ROWS, measures: [m('util', 'Utilisation', 'pct', 82), m('fill', 'Fill rate', 'pct', 88.4), m('slots', 'Slots offered', 'int', 17520)], weights: DEPT_W }),
  R({ id: 'op-02', name: 'No-shows & late cancellations', cat: 'Operations', owner: 'Rekha Gurung (COO)', desc: 'No-show and < 2 h cancellation rates by channel and department.', params: ['period', 'location', 'channel'], lastRun: '26 Nov, 06:00', dim: 'Department', rows: DEPT_ROWS, weights: DEPT_W, measures: [m('ns', 'No-shows', 'int', 1053), m('nsr', 'No-show %', 'pct', 6.8), m('lc', 'Late-cancel %', 'pct', 3.1)] }),
  R({ id: 'op-03', name: 'Virtual waiting-room times', cat: 'Operations', owner: 'Rekha Gurung (COO)', desc: 'Check-in to admit times; p50 / p90 by location and hour.', params: ['period', 'location', 'department'], lastRun: '27 Nov, 06:00', dim: 'Location', rows: LOC_ROWS, weights: LOC_W, measures: [m('p50', 'Median wait (min)', 'min', 6.0), m('p90', 'p90 wait (min)', 'min', 17), m('n', 'Visits', 'int', 6840)] }),
  R({ id: 'op-04', name: 'Text-consult response SLA', cat: 'Operations', owner: 'Rekha Gurung (COO)', desc: 'First clinician response within 4 business hours, by department.', params: ['period', 'department'], lastRun: '27 Nov, 06:00', dim: 'Department', rows: DEPT_ROWS.slice(0, 8), measures: [m('n', 'Consults', 'int', 1435), m('met', 'SLA met', 'pct', 91.6), m('med', 'Median response (min)', 'min', 108)] }),
  R({ id: 'op-05', name: 'Referral leakage', cat: 'Operations', owner: 'Sunita Maharjan (Care concierge)', desc: 'Internal vs external referrals and estimated revenue not retained.', params: ['period', 'location', 'department'], lastRun: '24 Nov, 14:20', dim: 'Specialty', rows: ['Neurosurgery', 'Oncology', 'Cardiac surgery', 'Radiology (MRI)', 'Nephrology / dialysis', 'Other'], weights: [0.33, 0.25, 0.14, 0.12, 0.09, 0.07], measures: [m('ext', 'External referrals', 'int', 342), m('val', 'Revenue not retained', 'money', 32500000)] }),
  R({ id: 'op-06', name: 'Bed occupancy & ALOS', cat: 'Operations', owner: 'Rekha Gurung (COO)', desc: 'Inpatient occupancy and average length of stay by campus.', params: ['period', 'location'], lastRun: '27 Nov, 00:05', dim: 'Location', rows: LOC_ROWS, measures: [m('beds', 'Beds', 'int', 620), m('occ', 'Occupancy', 'pct', 82.3), m('alos', 'ALOS (days)', 'days', 3.9)], weights: [420, 60, 140] }),
  R({ id: 'op-07', name: 'Video call quality', cat: 'Operations', owner: 'IT · Suman K.C.', desc: 'Drop rate, reconnects, audio-only fallbacks and average bitrate.', params: ['period', 'location'], lastRun: '27 Nov, 06:00', dim: 'Location', rows: LOC_ROWS, weights: LOC_W, measures: [m('calls', 'Calls', 'int', 6840), m('drop', 'Drop rate', 'pct', 1.9), m('audio', 'Audio-only fallback', 'pct', 6.1)] }),
  // Clinical
  R({ id: 'cl-01', name: 'Care-gap closure', cat: 'Clinical', owner: 'Dr. Ananya Sharma (Medical director)', desc: 'Open vs closed preventive and chronic-care gaps by measure.', params: ['period', 'location', 'department'], lastRun: '26 Nov, 05:00', dim: 'Measure', rows: ['HbA1c in 90 days', 'BP < 140/90', 'Statin for ASCVD', 'Flu vaccine 65+', 'Retinal screening', 'HF on GDMT'], measures: [m('elig', 'Eligible', 'int', 15162), m('closed', 'Closed', 'int', 10974), m('rate', 'Closure %', 'pct', 72.4)], weights: [3120, 4410, 1860, 2240, 3120, 412] }),
  R({ id: 'cl-02', name: 'Clinical incidents', cat: 'Clinical', owner: 'Quality & safety · Bina Lama', desc: 'Incidents by category and harm level, with RCA status.', params: ['period', 'location'], lastRun: '27 Nov, 07:30', dim: 'Category', rows: ['Medication', 'Identification', 'Telehealth technical', 'Delayed follow-up', 'Falls (in-person)', 'Lab / result handling'], weights: [17, 6, 13, 9, 4, 6], measures: [m('n', 'Incidents', 'int', 55), m('harm', 'With harm', 'int', 7), m('rca', 'RCA closed %', 'pct', 81)] }),
  R({ id: 'cl-03', name: 'Patient-level care-gap worklist', cat: 'Clinical', owner: 'Dr. Ananya Sharma (Medical director)', desc: 'Named patients with open gaps for outreach. Row-level PHI.', params: ['location', 'department'], lastRun: '27 Nov, 05:00', phi: true, dim: 'Patient', rows: ['Rajesh K. Shrestha', 'Gita Poudel', 'Mohan B. Karki', 'Laxmi Tamang', 'Hari P. Adhikari', 'Sarita Gurung'], measures: [m('gaps', 'Open gaps', 'int', 14), m('days', 'Days overdue', 'days', 46)] }),
  R({ id: 'cl-04', name: 'Prescription safety interventions', cat: 'Clinical', owner: 'Pharmacy · Ramesh Bhatta', desc: 'Interaction, allergy and dose alerts and how prescribers responded.', params: ['period', 'department'], lastRun: '27 Nov, 06:00', dim: 'Alert type', rows: ['Drug–drug interaction', 'Dose range', 'Drug–allergy', 'Renal dose adjustment', 'Duplicate therapy'], weights: [182, 64, 37, 29, 51], measures: [m('n', 'Alerts', 'int', 363), m('acc', 'Accepted', 'int', 325), m('rate', 'Acceptance %', 'pct', 89.5)] }),
  R({ id: 'cl-05', name: 'Documentation completeness', cat: 'Clinical', owner: 'HIM · Prakash Rijal', desc: 'Notes signed within 24 h / 72 h and required-field completeness.', params: ['period', 'department', 'provider'], lastRun: '27 Nov, 06:00', dim: 'Department', rows: DEPT_ROWS, measures: [m('notes', 'Notes', 'int', 15490), m('s24', 'Signed ≤ 24 h', 'pct', 97.1), m('comp', 'Complete', 'pct', 95.8)], weights: DEPT_W }),
  // RPM
  R({ id: 'rpm-01', name: 'RPM programme outcomes', cat: 'RPM', owner: 'Dr. Ananya Sharma (Medical director)', desc: 'Enrolment, adherence, alerts and readmissions by programme.', params: ['period', 'location'], lastRun: '27 Nov, 06:00', dim: 'Programme', rows: ['Heart failure', 'Hypertension', 'Diabetes (CGM)', 'COPD'], weights: [412, 386, 248, 80], measures: [m('enr', 'Enrolled', 'int', 1126), m('adh', 'Adherence', 'pct', 84.3), m('readm', '30-day readmit', 'pct', 8.7)] }),
  R({ id: 'rpm-02', name: 'Alert response times', cat: 'RPM', owner: 'Grace Thomas (Nurse lead)', desc: 'Time to acknowledge and escalate RPM alerts by severity.', params: ['period', 'location'], lastRun: '27 Nov, 06:00', dim: 'Severity', rows: ['Critical', 'Warning', 'Informational'], weights: [0.12, 0.51, 0.37], measures: [m('n', 'Alerts', 'int', 1004), m('tta', 'Median TTA (min)', 'min', 11), m('esc', 'Escalated', 'int', 41)] }),
  R({ id: 'rpm-03', name: '30-day readmissions — RPM vs baseline', cat: 'RPM', owner: 'Quality & safety · Bina Lama', desc: 'All-cause readmissions in enrolled patients vs matched pre-RPM cohort.', params: ['location', 'department'], lastRun: '25 Nov, 05:00', dim: 'Month (BS)', rows: MONTH_ROWS, measures: [m('cohort', 'RPM cohort', 'pct', 9.2), m('base', 'Baseline', 'pct', 14.9)] }),
  R({ id: 'rpm-04', name: 'Device adherence by patient', cat: 'RPM', owner: 'Grace Thomas (Nurse lead)', desc: 'Per-patient reading days and gaps — for nurse outreach. Row-level PHI.', params: ['location'], lastRun: '27 Nov, 06:00', phi: true, dim: 'Patient', rows: ['Rajesh K. Shrestha', 'Bishnu Maya Rai', 'Kiran Joshi', 'Durga Bhandari', 'Prem Lama'], measures: [m('days', 'Reading days (30)', 'int', 104), m('gap', 'Longest gap (days)', 'days', 4.2)] }),
  // AI & documentation
  R({ id: 'ai-01', name: 'AI Scribe usage & time saved', cat: 'AI & documentation', owner: 'Dr. Meera Iyer (CMIO)', desc: 'Notes drafted, acceptance, edits and minutes saved by department.', params: ['period', 'location', 'department'], lastRun: '27 Nov, 06:00', dim: 'Department', rows: DEPT_ROWS, weights: DEPTS.map((d) => d.share * d.ai), measures: [m('notes', 'Notes drafted', 'int', Math.round(CONS * NOTES_PER_CONSULT)), m('acc', 'Accepted', 'pct', 87), m('hrs', 'Hours saved', 'int', Math.round(CONS * NOTES_PER_CONSULT * 6.2 / 60))] }),
  R({ id: 'ai-02', name: 'AI human-review overrides', cat: 'AI & documentation', owner: 'AI governance committee', desc: 'Accepted / modified / rejected AI outputs by feature and clinician group.', params: ['period', 'department'], lastRun: '27 Nov, 06:00', dim: 'AI feature', rows: ['Scribe SOAP note', 'ICD/CPT suggestions', 'Text-consult reply drafts', 'RPM deterioration flags', 'Symptom checker triage'], weights: [0.48, 0.22, 0.14, 0.09, 0.07], measures: [m('n', 'Outputs', 'int', 13940), m('mod', 'Modified', 'pct', 11.2), m('rej', 'Rejected', 'pct', 1.8)] }),
  R({ id: 'ai-03', name: 'Under-triage case review', cat: 'AI & documentation', owner: 'AI governance committee', desc: 'Symptom-checker sessions later escalated; clinician-reviewed outcomes.', params: ['period'], lastRun: '22 Nov, 16:00', dim: 'Outcome', rows: ['Reviewed — appropriate', 'Reviewed — under-triaged, no harm', 'Pending review'], weights: [12, 2, 0], measures: [m('n', 'Cases', 'int', 14)] }),
  R({ id: 'ai-04', name: 'Coding accuracy (AI-suggested)', cat: 'AI & documentation', owner: 'HIM · Prakash Rijal', desc: 'AI code suggestions vs final coder-signed codes.', params: ['period', 'department'], lastRun: '26 Nov, 06:00', dim: 'Department', rows: DEPT_ROWS.slice(0, 8), measures: [m('n', 'Encounters', 'int', 9140), m('acc', 'Exact match', 'pct', 91.3)], weights: DEPT_W.slice(0, 8) }),
  // Patient experience
  R({ id: 'px-01', name: 'NPS & CSAT by channel', cat: 'Patient experience', owner: 'Nisha Rai (Patient experience)', desc: 'NPS, CSAT and response counts by channel and location.', params: ['period', 'location'], lastRun: '27 Nov, 06:00', dim: 'Channel', rows: CH_ROWS, weights: [0.44, 0.38, 0.08, 0.06, 0.04], measures: [m('resp', 'Responses', 'int', 4812), m('nps', 'NPS', 'dec', 72), m('csat', 'CSAT (5)', 'dec', 4.5)] }),
  R({ id: 'px-02', name: 'Complaints & resolution', cat: 'Patient experience', owner: 'Nisha Rai (Patient experience)', desc: 'Complaints by category with median days to resolution.', params: ['period', 'location'], lastRun: '27 Nov, 08:00', dim: 'Category', rows: ['Waiting time', 'Billing & charges', 'Appointment changes', 'Video / app technical', 'Staff communication', 'Clinical care'], weights: [41, 33, 27, 22, 14, 6], measures: [m('n', 'Complaints', 'int', 143), m('days', 'Median days to resolve', 'days', 2.6)] }),
  R({ id: 'px-03', name: 'Review sentiment themes (AI)', cat: 'Patient experience', owner: 'Nisha Rai (Patient experience)', desc: 'AI-clustered themes from Google reviews, app store and surveys.', params: ['period', 'location'], lastRun: '26 Nov, 22:00', dim: 'Theme', rows: ['Clear explanations', 'Easy booking & payment', 'Lakeside evening waits', 'Package billing clarity', 'Fast RPM nurse calls'], weights: [412, 287, 96, 71, 158], measures: [m('n', 'Mentions', 'int', 1024), m('pos', 'Positive %', 'pct', 83)] }),
  R({ id: 'px-04', name: 'Digital adoption', cat: 'Patient experience', owner: 'Digital · Ashish Pradhan', desc: 'Portal registrations, app MAU, digital booking and e-payment share; language mix.', params: ['period', 'location'], lastRun: '27 Nov, 06:00', dim: 'Language', rows: ['English', 'नेपाली', 'हिन्दी'], weights: [58, 36, 6], measures: [m('reg', 'Registrations', 'int', 6120), m('mau', 'App MAU', 'int', 28400)] }),
  // Compliance & audit
  R({ id: 'ca-01', name: 'PHI access audit', cat: 'Compliance & audit', owner: 'Compliance · Deepak Ghimire', desc: 'Who accessed which patient records, break-glass events and exports.', params: ['period', 'location'], lastRun: '27 Nov, 06:00', phi: true, dim: 'Event type', rows: ['Chart view', 'Record export', 'Break-glass access', 'Guest link opened', 'Bulk download'], weights: [0.86, 0.06, 0.01, 0.05, 0.02], measures: [m('n', 'Events', 'int', 48210), m('users', 'Distinct users', 'int', 312)] }),
  R({ id: 'ca-02', name: 'Consent register', cat: 'Compliance & audit', owner: 'Compliance · Deepak Ghimire', desc: 'Telemedicine, recording and data-sharing consents captured and withdrawn.', params: ['period'], lastRun: '26 Nov, 06:00', dim: 'Consent', rows: ['Telemedicine', 'AI Scribe recording', 'Health ID data exchange', 'Research use'], weights: [0.48, 0.3, 0.14, 0.08], measures: [m('cap', 'Captured', 'int', 16820), m('wd', 'Withdrawn', 'int', 41)] }),
  R({ id: 'ca-03', name: 'Access review & 2FA coverage', cat: 'Compliance & audit', owner: 'IT security · Suman K.C.', desc: 'Quarterly user-access recertification and two-factor coverage by role.', params: ['location'], lastRun: '15 Nov, 10:00', dim: 'Role', rows: ['Providers', 'Nurses', 'Front desk', 'Billing', 'Administrators'], weights: [128, 96, 54, 18, 9], measures: [m('users', 'Users', 'int', 305), m('mfa', '2FA enabled', 'pct', 97)] }),
  // Workforce
  R({ id: 'wf-01', name: 'Clinician productivity', cat: 'Workforce', owner: 'HR · Anjali Shrestha', desc: 'Consults per clinician-day, revenue per hour and utilisation by clinician.', params: ['period', 'department', 'location'], lastRun: '27 Nov, 06:00', dim: 'Clinician', rows: PROV_ROWS, measures: [m('cons', 'Consults', 'int', 3240), m('cpd', 'Consults / day', 'dec', 13.2), m('rph', 'Revenue / hour', 'money', 5100, 'avg')], weights: [1.4, 1.1, 1.2, 0.8, 0.9, 1.3, 0.7, 1.0] }),
  R({ id: 'wf-02', name: 'After-hours charting (burnout proxy)', cat: 'Workforce', owner: 'Dr. Meera Iyer (CMIO)', desc: 'Minutes of EHR activity after 20:00 per clinician-day.', params: ['period', 'department'], lastRun: '26 Nov, 06:00', dim: 'Department', rows: DEPT_ROWS, measures: [m('min', 'Minutes / day', 'min', 18)] }),
  R({ id: 'wf-03', name: 'Licence utilisation', cat: 'Workforce', owner: 'Anil Basnet (Practice admin)', desc: 'Assigned vs active seats, AI minutes and video room peaks.', params: ['period'], lastRun: '27 Nov, 06:00', dim: 'Licence', rows: ['Provider seats', 'AI Scribe minutes', 'Video rooms (peak)', 'RPM devices'], measures: [m('used', 'Used', 'int', 42512), m('cap', 'Capacity', 'int', 61630)], weights: [128, 41200, 58, 1126] }),
  // Pharmacy & lab (Phase 2)
  R({ id: 'pl-01', name: 'e-Prescription fulfilment', cat: 'Pharmacy & lab', owner: 'Pharmacy · Ramesh Bhatta', desc: 'e-Rx routed to in-house and partner pharmacies; fill and delivery times.', params: ['period', 'location'], lastRun: '27 Nov, 06:00', phase2: true, dim: 'Pharmacy', rows: ['Central Campus pharmacy', 'Heart Institute pharmacy', 'MedPlus partner network', 'Home delivery'], weights: [0.42, 0.21, 0.22, 0.15], measures: [m('rx', 'Prescriptions', 'int', 8420), m('fill', 'Filled in-network', 'pct', 78)] }),
  R({ id: 'pl-02', name: 'Lab orders & turnaround', cat: 'Pharmacy & lab', owner: 'Laboratory · Dr. Sanjay Pandey', desc: 'Orders, home sample collection and result TAT by test panel.', params: ['period', 'location'], lastRun: '27 Nov, 06:00', phase2: true, dim: 'Panel', rows: ['CBC', 'Lipid profile', 'HbA1c', 'NT-proBNP', 'Thyroid panel', 'Renal function'], weights: [0.24, 0.19, 0.17, 0.08, 0.15, 0.17], measures: [m('n', 'Orders', 'int', 6210), m('tat', 'Median TAT (h)', 'dec', 5.8)] }),
  // Regulatory / statutory
  R({ id: 'rg-01', name: 'HMIS monthly hospital report (DHIS2)', cat: 'Regulatory / statutory', owner: 'HIM · Prakash Rijal', desc: 'Ministry of Health and Population HMIS monthly reporting: OPD, emergency, inpatient, telemedicine.', params: ['month', 'location'], lastRun: '15 Nov, 09:00', statutory: 'MoHP · due 7th of following BS month', dim: 'Indicator', rows: ['OPD new visits — female', 'OPD new visits — male', 'OPD follow-up visits', 'Emergency visits', 'Inpatient admissions', 'Telemedicine consultations', 'Referred out', 'Deaths (inpatient)'], weights: [0.17, 0.15, 0.31, 0.07, 0.05, 0.22, 0.03, 0.0012], measures: [m('n', 'Count', 'int', 41680)] }),
  R({ id: 'rg-02', name: 'VAT, HST & TDS summary for IRD', cat: 'Regulatory / statutory', owner: 'Bikash Adhikari (CFO)', desc: 'Exempt health services, 13% VAT-able sales, 5% Health Service Tax and TDS for IRD filing.', params: ['month'], lastRun: '24 Nov, 15:00', statutory: 'IRD · VAT return by 25th of following month', dim: 'Line', rows: ['Exempt health services', 'Taxable sales (13% VAT)', 'Health Service Tax collected (5%)', 'TDS on visiting consultant fees (15%)', 'TDS on rent & contracts'], weights: [0.86, 0.04, 0.045, 0.045, 0.01], measures: [m('base', 'Taxable / base amount', 'money', 33200000), m('tax', 'Tax amount', 'money', 1890000)] }),
  R({ id: 'rg-03', name: 'Health Insurance Board claims', cat: 'Regulatory / statutory', owner: 'Manoj Pillai (Billing)', desc: 'HIB claims submitted, approved, rejected and pending with amounts (openIMIS).', params: ['month', 'location'], lastRun: '26 Nov, 11:00', statutory: 'HIB · claims within 15 days of service', dim: 'Status', rows: ['Submitted', 'Approved', 'Rejected', 'Pending — document query', 'Pending — under review'], weights: [0, 0.58, 0.07, 0.19, 0.16], measures: [m('n', 'Claims', 'int', 1120), m('amt', 'Amount', 'money', 2860000)] }),
  R({ id: 'rg-04', name: 'SSF medical claims', cat: 'Regulatory / statutory', owner: 'Manoj Pillai (Billing)', desc: 'Social Security Fund medical-benefit claims for contributors.', params: ['month'], lastRun: '25 Nov, 11:00', statutory: 'SSF · monthly', dim: 'Status', rows: ['Approved', 'Rejected', 'Pending'], weights: [0.71, 0.06, 0.23], measures: [m('n', 'Claims', 'int', 384), m('amt', 'Amount', 'money', 940000)] }),
  R({ id: 'rg-05', name: 'Notifiable disease surveillance (EWARS)', cat: 'Regulatory / statutory', owner: 'Infection control · Sabita KC', desc: 'Weekly EWARS counts for notifiable conditions seen across channels.', params: ['period', 'location'], lastRun: '24 Nov, 09:00', statutory: 'EDCD · weekly', dim: 'Condition', rows: ['Acute gastroenteritis', 'Dengue (suspected)', 'Influenza-like illness', 'Severe acute respiratory infection', 'Enteric fever'], weights: [0.31, 0.12, 0.38, 0.08, 0.11], measures: [m('n', 'Cases', 'int', 286)] }),
]
export const PHI_COLUMN_NOTE = 'Row-level patient data is restricted. Management receives an aggregate version (counts by department, minimum cell size 10).'

// Report preview generation -------------------------------------------------
export type Preview = { columns: { key: string; label: string; kind: MeasureKind | 'text' }[]; rows: Record<string, string | number>[]; totals: Record<string, string | number>; rowsCount: number; ms: number; aggregate: boolean }
const PARAM_K: Record<string, number> = { mtd: 1, qtd: PERIOD_K.qtd, ytd: PERIOD_K.ytd, last: 1.08 }
export async function runReport(def: ReportDef, params: Record<string, string>, opts: { aggregate: boolean }): Promise<Preview> {
  const t0 = performance.now()
  await sleep(900 + Math.min(1400, def.rows.length * 90))
  let rows = def.rows
  let weights = def.weights ?? def.rows.map(() => 1)
  let dimLabel = def.dim
  if (def.phi && opts.aggregate) { rows = DEPT_ROWS.slice(0, 6); weights = DEPT_W.slice(0, 6); dimLabel = 'Department (aggregate)' }
  const k = (PARAM_K[params.period ?? 'mtd'] ?? 1) * (params.location && params.location !== 'all' ? LOC_W[LOCS.findIndex((l) => l.id === params.location)] ?? 1 : 1)
  const rnd = seeded(def.id + JSON.stringify(params))
  const columns = [{ key: 'dim', label: dimLabel, kind: 'text' as const }, ...def.measures.map((x) => ({ key: x.key, label: x.label, kind: x.kind }))]
  const sums = def.measures.map((x) => (x.agg === 'sum' ? split(x.base * k, weights) : null))
  const out = rows.map((r, i) => {
    const row: Record<string, string | number> = { dim: r }
    def.measures.forEach((x, j) => {
      if (sums[j]) row[x.key] = sums[j]![i]
      else row[x.key] = Math.round(x.base * (1 + (rnd() - 0.5) * 0.18) * 10) / 10
    })
    return row
  })
  const totals: Record<string, string | number> = { dim: 'Total' }
  const wsum = weights.reduce((a, b) => a + b, 0) || 1
  def.measures.forEach((x) => {
    totals[x.key] = x.agg === 'sum' ? out.reduce((a, r) => a + Number(r[x.key]), 0) : Math.round((out.reduce((a, r, i) => a + Number(r[x.key]) * weights[i], 0) / wsum) * 10) / 10
  })
  return { columns, rows: out, totals, rowsCount: out.length, ms: Math.round(performance.now() - t0), aggregate: !!(def.phi && opts.aggregate) }
}

// Schedules -------------------------------------------------------------------
export type Schedule = { id: string; reportId: string; name: string; freq: 'Daily' | 'Weekly' | 'Monthly' | 'Fiscal quarter'; day: string; time: string; recipients: string[]; format: Fmt; delivery: 'Email' | 'SFTP'; password: boolean; nextRun: string; status: 'active' | 'paused'; owner: string }
let SCHEDULES: Schedule[] = [
  { id: 's1', reportId: 'fin-01', name: 'Revenue by service line & channel', freq: 'Daily', day: '—', time: '06:30', recipients: ['ceo@meridian.health', 'cfo@meridian.health'], format: 'PDF', delivery: 'Email', password: false, nextRun: 'Tomorrow, 06:30', status: 'active', owner: 'Dr. Sarita Koirala' },
  { id: 's2', reportId: 'rc-01', name: 'AR ageing by payer', freq: 'Weekly', day: 'Sunday', time: '08:00', recipients: ['cfo@meridian.health', 'manoj.p@meridian.health'], format: 'XLSX', delivery: 'Email', password: true, nextRun: 'Sun 30 Nov, 08:00', status: 'active', owner: 'Bikash Adhikari' },
  { id: 's3', reportId: 'rg-01', name: 'HMIS monthly hospital report (DHIS2)', freq: 'Monthly', day: '3rd (BS month)', time: '09:00', recipients: ['him@meridian.health'], format: 'XLSX', delivery: 'SFTP', password: false, nextRun: '3 Poush (18 Dec), 09:00', status: 'active', owner: 'Prakash Rijal' },
  { id: 's4', reportId: 'rpm-01', name: 'RPM programme outcomes', freq: 'Monthly', day: '1st', time: '07:00', recipients: ['ceo@meridian.health', 'ananya.sharma@meridian.health'], format: 'PDF', delivery: 'Email', password: false, nextRun: 'Mon 1 Dec, 07:00', status: 'active', owner: 'Dr. Sarita Koirala' },
  { id: 's5', reportId: 'fin-03', name: 'Budget vs actual — FY 2083/84', freq: 'Fiscal quarter', day: 'Day 5 after quarter close', time: '10:00', recipients: ['board@meridian.health', 'cfo@meridian.health'], format: 'PDF', delivery: 'Email', password: true, nextRun: '20 Jan 2027, 10:00', status: 'active', owner: 'Dr. Sarita Koirala' },
  { id: 's6', reportId: 'px-02', name: 'Complaints & resolution', freq: 'Weekly', day: 'Friday', time: '16:00', recipients: ['nisha.r@meridian.health'], format: 'CSV', delivery: 'Email', password: false, nextRun: '—', status: 'paused', owner: 'Nisha Rai' },
]
export async function getSchedules() { await sleep(400); return SCHEDULES.map((s) => ({ ...s })) }
export async function saveSchedule(s: Omit<Schedule, 'id' | 'nextRun' | 'status' | 'owner'> & { id?: string }, owner: string) {
  await sleep(850)
  const nextRun = s.freq === 'Daily' ? `Tomorrow, ${s.time}` : s.freq === 'Weekly' ? `${s.day.slice(0, 3)} next week, ${s.time}` : s.freq === 'Monthly' ? `${s.day} Dec, ${s.time}` : `20 Jan 2027, ${s.time}`
  if (s.id) { SCHEDULES = SCHEDULES.map((x) => (x.id === s.id ? { ...x, ...s, id: x.id, nextRun } : x)); return SCHEDULES.find((x) => x.id === s.id)! }
  const n: Schedule = { ...s, id: `s${Date.now()}`, nextRun, status: 'active', owner }
  SCHEDULES = [n, ...SCHEDULES]
  return n
}
export async function setScheduleStatus(id: string, status: 'active' | 'paused') { await sleep(450); SCHEDULES = SCHEDULES.map((s) => (s.id === id ? { ...s, status, nextRun: status === 'paused' ? '—' : 'Tomorrow, ' + s.time } : s)); return SCHEDULES }
export async function deleteSchedule(id: string) { await sleep(500); SCHEDULES = SCHEDULES.filter((s) => s.id !== id); return SCHEDULES }

// Run history -------------------------------------------------------------
export type RunRec = { id: string; reportId: string; name: string; by: string; role: string; at: string; params: string; rows: number; ms: number; status: 'completed' | 'failed' | 'running'; format: Fmt | '—' }
let HISTORY: RunRec[] = [
  { id: 'h1', reportId: 'fin-01', name: 'Revenue by service line & channel', by: 'Scheduler', role: 'System', at: '27 Nov, 06:30', params: 'MTD · All locations', rows: 10, ms: 1840, status: 'completed', format: 'PDF' },
  { id: 'h2', reportId: 'rc-01', name: 'AR ageing by payer', by: 'Manoj Pillai', role: 'Billing', at: '27 Nov, 08:12', params: 'As of today · Insurance / TPA', rows: 4, ms: 2210, status: 'completed', format: 'XLSX' },
  { id: 'h3', reportId: 'ai-01', name: 'AI Scribe usage & time saved', by: 'Dr. Meera Iyer', role: 'CMIO', at: '26 Nov, 17:45', params: 'QTD · All departments', rows: 10, ms: 2650, status: 'completed', format: 'CSV' },
  { id: 'h4', reportId: 'ca-01', name: 'PHI access audit', by: 'Deepak Ghimire', role: 'Compliance', at: '26 Nov, 15:02', params: 'Last 30 days · Central Campus', rows: 5, ms: 4120, status: 'completed', format: 'PDF' },
  { id: 'h5', reportId: 'rg-03', name: 'Health Insurance Board claims', by: 'Manoj Pillai', role: 'Billing', at: '26 Nov, 11:00', params: 'Kartik 2083', rows: 5, ms: 1930, status: 'completed', format: 'XLSX' },
  { id: 'h6', reportId: 'rg-01', name: 'HMIS monthly hospital report (DHIS2)', by: 'Scheduler', role: 'System', at: '25 Nov, 09:00', params: 'Kartik 2083 · All locations', rows: 8, ms: 0, status: 'failed', format: 'XLSX' },
  { id: 'h7', reportId: 'fin-03', name: 'Budget vs actual — FY 2083/84', by: 'Dr. Sarita Koirala', role: 'CEO', at: '24 Nov, 19:20', params: 'YTD · All departments', rows: 5, ms: 1620, status: 'completed', format: 'PDF' },
  { id: 'h8', reportId: 'px-01', name: 'NPS & CSAT by channel', by: 'Nisha Rai', role: 'Patient experience', at: '24 Nov, 10:41', params: 'MTD · Lakeside Clinic', rows: 5, ms: 1380, status: 'completed', format: 'CSV' },
  { id: 'h9', reportId: 'op-05', name: 'Referral leakage', by: 'Sunita Maharjan', role: 'Care concierge', at: '24 Nov, 14:20', params: 'QTD · Neurology', rows: 6, ms: 1710, status: 'completed', format: 'PDF' },
  { id: 'h10', reportId: 'rg-02', name: 'VAT, HST & TDS summary for IRD', by: 'Bikash Adhikari', role: 'CFO', at: '24 Nov, 15:00', params: 'Kartik 2083', rows: 5, ms: 1490, status: 'completed', format: 'XLSX' },
  { id: 'h11', reportId: 'rpm-02', name: 'Alert response times', by: 'Grace Thomas', role: 'Nurse lead', at: '23 Nov, 08:05', params: 'Last 7 days · Heart Institute', rows: 3, ms: 1120, status: 'completed', format: 'CSV' },
  { id: 'h12', reportId: 'wf-01', name: 'Clinician productivity', by: 'Anjali Shrestha', role: 'HR', at: '22 Nov, 12:30', params: 'MTD · All departments', rows: 8, ms: 2040, status: 'completed', format: 'XLSX' },
]
export async function getHistory() { await sleep(400); return HISTORY.map((h) => ({ ...h })) }
export function logRun(r: Omit<RunRec, 'id'>) { HISTORY = [{ ...r, id: `h${Date.now()}` }, ...HISTORY]; return HISTORY }
export const HISTORY_ERRORS: Record<string, string> = { h6: 'DHIS2 endpoint returned 503 (MoHP server maintenance). Auto-retry succeeded 25 Nov, 11:00 — see next run.' }

// Custom report builder -------------------------------------------------------
export type Source = 'appointments' | 'invoices' | 'consults' | 'rpm' | 'referrals'
export const SOURCES: Record<Source, { label: string; desc: string; records: number; dims: { key: string; label: string; values: string[]; w?: number[] }[]; measures: { key: string; label: string; kind: MeasureKind; base: number; agg: 'sum' | 'avg' }[] }> = {
  appointments: { label: 'Appointments', desc: 'Every booked slot across channels', records: 17520, dims: [
    { key: 'location', label: 'Location', values: LOC_ROWS, w: LOC_W }, { key: 'department', label: 'Department', values: DEPT_ROWS, w: DEPT_W }, { key: 'channel', label: 'Channel', values: ['Video', 'In-person', 'Text'], w: [6840, 7215, 1435] },
    { key: 'weekday', label: 'Weekday', values: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], w: [1.04, 1, 1, 1, 1, 0.84, 0.42] }, { key: 'status', label: 'Status', values: ['Completed', 'No-show', 'Cancelled < 2 h', 'Cancelled'], w: [0.84, 0.068, 0.031, 0.061] }],
    measures: [{ key: 'count', label: 'Appointments', kind: 'int', base: 17520, agg: 'sum' }, { key: 'fill', label: 'Fill rate %', kind: 'pct', base: 88.4, agg: 'avg' }, { key: 'noshow', label: 'No-show %', kind: 'pct', base: 6.8, agg: 'avg' }, { key: 'wait', label: 'Avg wait (min)', kind: 'min', base: 6.0, agg: 'avg' }] },
  invoices: { label: 'Invoices', desc: 'Billed charges, discounts and payments', records: 16302, dims: [
    { key: 'location', label: 'Location', values: LOC_ROWS, w: LOC_W }, { key: 'department', label: 'Department', values: DEPT_ROWS, w: DEPT_W }, { key: 'payer', label: 'Payer', values: PAYER_ROWS, w: PAYER_W }, { key: 'channel', label: 'Channel', values: CH_ROWS, w: CH_W }],
    measures: [{ key: 'gross', label: 'Gross', kind: 'money', base: GROSS, agg: 'sum' }, { key: 'net', label: 'Net', kind: 'money', base: NET, agg: 'sum' }, { key: 'disc', label: 'Discounts', kind: 'money', base: MTD.discounts, agg: 'sum' }, { key: 'ncr', label: 'NCR %', kind: 'pct', base: MTD.ncr, agg: 'avg' }] },
  consults: { label: 'Consults', desc: 'Completed clinical encounters with notes', records: CONS, dims: [
    { key: 'department', label: 'Department', values: DEPT_ROWS, w: DEPT_W }, { key: 'channel', label: 'Channel', values: ['Video', 'In-person', 'Text'], w: [6840, 7215, 1435] }, { key: 'provider', label: 'Clinician', values: PROV_ROWS }, { key: 'location', label: 'Location', values: LOC_ROWS, w: [9820, 2260, 3410] }],
    measures: [{ key: 'count', label: 'Consults', kind: 'int', base: CONS, agg: 'sum' }, { key: 'dur', label: 'Median duration (min)', kind: 'min', base: 14.8, agg: 'avg' }, { key: 'ai', label: 'AI Scribe used %', kind: 'pct', base: 59, agg: 'avg' }, { key: 'csat', label: 'CSAT (5)', kind: 'dec', base: 4.5, agg: 'avg' }] },
  rpm: { label: 'RPM readings', desc: 'Device readings, alerts and acknowledgements', records: 412860, dims: [
    { key: 'programme', label: 'Programme', values: ['Heart failure', 'Hypertension', 'Diabetes (CGM)', 'COPD'], w: [412, 386, 248, 80] }, { key: 'metric', label: 'Metric', values: ['Weight', 'Blood pressure', 'Glucose', 'SpO₂', 'Heart rate'], w: [0.18, 0.31, 0.27, 0.1, 0.14] }, { key: 'location', label: 'Location', values: LOC_ROWS, w: [418, 96, 612] }],
    measures: [{ key: 'readings', label: 'Readings', kind: 'int', base: 412860, agg: 'sum' }, { key: 'alerts', label: 'Alerts', kind: 'int', base: 1004, agg: 'sum' }, { key: 'adh', label: 'Adherence %', kind: 'pct', base: 84.3, agg: 'avg' }, { key: 'tta', label: 'Median TTA (min)', kind: 'min', base: 11, agg: 'avg' }] },
  referrals: { label: 'Referrals', desc: 'Internal and external referrals with outcomes', records: 1184, dims: [
    { key: 'specialty', label: 'To specialty', values: ['Cardiology', 'Neurosurgery', 'Oncology', 'Radiology (MRI)', 'Orthopedics', 'Nephrology'], w: [0.24, 0.17, 0.15, 0.18, 0.14, 0.12] }, { key: 'dest', label: 'Destination', values: ['Internal', 'External'], w: [0.711, 0.289] }, { key: 'location', label: 'From location', values: LOC_ROWS, w: [0.61, 0.22, 0.17] }],
    measures: [{ key: 'count', label: 'Referrals', kind: 'int', base: 1184, agg: 'sum' }, { key: 'conv', label: 'Booked within 7 d %', kind: 'pct', base: 68, agg: 'avg' }, { key: 'rev', label: 'Revenue retained', kind: 'money', base: 26520000, agg: 'sum' }] },
}
export function builderPreview(src: Source, dimKey: string, measureKeys: string[], filterLoc: string, period: Period) {
  const S = SOURCES[src]
  const dim = S.dims.find((d) => d.key === dimKey) ?? S.dims[0]
  const ms = S.measures.filter((x) => measureKeys.includes(x.key))
  const w = dim.w ?? dim.values.map(() => 1)
  const locK = filterLoc === 'all' || dim.key === 'location' ? 1 : LOC_W[LOCS.findIndex((l) => l.id === filterLoc)] ?? 1
  const k = PERIOD_K[period] * locK
  const rnd = seeded(src + dimKey + filterLoc)
  const sums = ms.map((x) => (x.agg === 'sum' ? split(x.base * k, w) : null))
  const rows = dim.values.map((v, i) => {
    const r: Record<string, string | number> = { dim: v }
    ms.forEach((x, j) => { r[x.key] = sums[j] ? sums[j]![i] : Math.round(x.base * (1 + (rnd() - 0.5) * 0.2) * 10) / 10 })
    return r
  }).filter((r) => dim.key !== 'location' || filterLoc === 'all' || r.dim === locName(filterLoc as LocId))
  return { dim, measures: ms, rows }
}
export async function saveCustomReport(r: { name: string; src: Source; dim: string; measures: string[]; roles: string[]; chart: string }) {
  await sleep(900)
  const S = SOURCES[r.src]
  const dim = S.dims.find((d) => d.key === r.dim)!
  const def: ReportDef = {
    id: `cu-${Date.now()}`, name: r.name, cat: 'My reports', owner: 'Dr. Sarita Koirala', desc: `Custom · ${S.label} by ${dim.label.toLowerCase()} · ${r.chart} chart`, params: ['period', 'location'], formats: ['CSV', 'XLSX', 'PDF'], lastRun: 'Never', dim: dim.label, rows: dim.values, weights: dim.w,
    measures: S.measures.filter((x) => r.measures.includes(x.key)).map((x) => ({ ...x })), custom: true, sharedWith: r.roles,
  }
  REPORTS.unshift(def)
  return def
}
