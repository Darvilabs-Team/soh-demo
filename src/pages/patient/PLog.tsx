import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity, ArrowRight, Droplets, Trash2, Utensils, Watch,
} from '../../components/icons'
import { Badge, Button, Card, PageHeader } from '../../components/ui'
import { usePortalMember } from '../../components/PatientShell'
import {
  DailyWellnessTiles,
  DOMAIN_META,
  HealthLogComposer,
} from '../../components/DailyHealthLogger'
import {
  computeDailyWellness,
  computeTwinState,
  ORGANS,
  twinApi,
  useTwinStore,
  type LogDomain,
  type OrganId,
} from '../../lib/mock/bodyTwin'
import { useToast } from '../../lib/hooks'
import { cn } from '../../lib/utils'

export default function PLog() {
  const nav = useNavigate()
  const toast = useToast()
  const { member } = usePortalMember()
  const store = useTwinStore(member.id)

  const [domain, setDomain] = useState<LogDomain>('food')
  const [filter, setFilter] = useState<'all' | LogDomain>('all')

  const wellness = useMemo(() => computeDailyWellness(store, member.id), [store, member.id])
  const computed = useMemo(() => computeTwinState(store, 0), [store])
  const topOrgan = useMemo(
    () => Object.values(computed.organs).sort((a, b) => b.score - a.score)[0],
    [computed],
  )

  const filteredLogs = useMemo(
    () => (filter === 'all' ? store.logs : store.logs.filter((l) => (l.logDomain ?? 'symptom') === filter)),
    [store.logs, filter],
  )

  const first = member.name.split(' ')[0]
  const liveDevices = store.devices.filter((d) => d.connected).length

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Patient health journal"
        title={member.relation === 'Self' ? 'Daily health & lifestyle log' : `${first}'s daily health log`}
        subtitle="Record nutrition & sodium, hydration, stress, sleep, movement, and symptoms."
        actions={
          <>
            <Button
              variant="secondary"
              icon={<Droplets className="size-4 text-brand" />}
              onClick={async () => {
                await twinApi.quickHydrate(250, 'Water')
                toast.success('+250 mL water logged')
              }}
            >
              +250 mL water
            </Button>
            <Button variant="secondary" icon={<Activity className="size-4 text-brand" />} onClick={() => nav('/portal/body-map')}>
              3D Body Twin
            </Button>
          </>
        }
      />

      {/* Compact Clinical Daily Summary Bar */}
      <Card className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 bg-stone-50/70">
        <div className="flex flex-wrap items-center gap-3 text-[13px]">
          <Badge tone="success" dot>{store.logs.length} entries synced</Badge>
          <span className="text-ink font-medium">
            {wellness.sodiumMg > wellness.sodiumLimitMg * 0.8
              ? `Sodium watch: ${wellness.sodiumMg.toLocaleString()} / ${wellness.sodiumLimitMg.toLocaleString()} mg`
              : `Intake today: ${wellness.calories.toLocaleString()} kcal · ${wellness.waterMl.toLocaleString()} mL`}
          </span>
          <span className="text-muted hidden sm:inline">·</span>
          <button
            onClick={() => nav('/portal/devices')}
            className="inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-ink cursor-pointer"
          >
            <Watch className="size-3.5 text-brand" /> {liveDevices} {liveDevices === 1 ? 'wearable' : 'wearables'} active
          </button>
        </div>

        <button
          onClick={() => nav(`/portal/body-map?organ=${topOrgan.id}`)}
          className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-brand hover:underline cursor-pointer"
        >
          <span>Primary organ load: {topOrgan.meta.name.split(' & ')[0]} ({topOrgan.score}/100)</span>
          <ArrowRight className="size-3.5" />
        </button>
      </Card>

      {/* 5 Interactive Daily Wellness Tiles */}
      <DailyWellnessTiles activeDomain={domain} onSelectDomain={setDomain} subjectId={member.id} />

      {/* Main 2-Column Workspace: Left = Multi-Domain Logger, Right = Filterable Timeline */}
      <div className="grid xl:grid-cols-[1.12fr_1fr] gap-5 items-start">
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="size-9 rounded-lg bg-stone-100 text-ink/80 grid place-items-center">
                <Utensils className="size-4" />
              </span>
              <div>
                <h3 className="font-semibold text-[15.5px]">New journal entry</h3>
                <p className="text-[12px] text-muted">Food, stress & mood, hydration, sleep, activity or symptoms</p>
              </div>
            </div>
          </div>

          <HealthLogComposer domain={domain} onDomainChange={setDomain} />
        </Card>

        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3 className="font-semibold text-[15.5px]">Recorded timeline ({filteredLogs.length})</h3>
              <p className="text-[12px] text-muted">Shared with your care team and 3D physiological model</p>
            </div>
            <Badge tone="neutral">Synced</Badge>
          </div>

          {/* Domain Filter Chips */}
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setFilter('all')}
              className={cn(
                'h-7 px-2.5 rounded-lg text-[11.5px] font-semibold border cursor-pointer transition',
                filter === 'all' ? 'bg-panel text-white border-panel' : 'bg-surface border-line text-muted hover:text-ink',
              )}
            >
              All ({store.logs.length})
            </button>
            {(['food', 'stress', 'hydration', 'sleep', 'activity', 'symptom'] as LogDomain[]).map((d) => {
              const cnt = store.logs.filter((l) => (l.logDomain ?? 'symptom') === d).length
              return (
                <button
                  key={d}
                  onClick={() => setFilter(d)}
                  className={cn(
                    'h-7 px-2.5 rounded-lg text-[11.5px] font-semibold border cursor-pointer transition',
                    filter === d ? 'bg-brand text-white border-brand' : 'bg-surface border-line text-muted hover:text-ink',
                  )}
                >
                  {DOMAIN_META[d].short} ({cnt})
                </button>
              )
            })}
          </div>

          {/* Entries Feed */}
          <div className="space-y-2.5 max-h-[560px] overflow-y-auto scroll-thin pr-1">
            {filteredLogs.map((l) => {
              const dMeta = DOMAIN_META[l.logDomain ?? 'symptom']
              const impacts = Object.entries(l.organImpacts) as [OrganId, number][]
              return (
                <div key={l.id} className="rounded-xl border border-line bg-stone-50/40 p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={cn('inline-flex items-center gap-1 px-2 h-5 rounded-md text-[11px] font-semibold ring-1 ring-inset', dMeta.chipCls)}>
                        {dMeta.icon}
                        {dMeta.short}
                      </span>
                      {l.metaChip && (
                        <span className="px-2 h-5 rounded-md bg-surface border border-line text-[11px] font-semibold tabular-nums inline-flex items-center">
                          {l.metaChip}
                        </span>
                      )}
                      <span className="text-[11px] text-muted">· {l.timestamp}</span>
                    </div>
                    <button
                      onClick={async () => { await twinApi.removeLog(l.id); toast.info('Log removed · 3D Twin updated') }}
                      className="p-1 rounded-md text-muted hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      aria-label="Delete entry"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>

                  <div>
                    <div className="text-[13.5px] font-semibold text-ink">{l.label}</div>
                    <p className="text-[12px] text-muted leading-snug mt-0.5">{l.detail}</p>
                  </div>

                  {impacts.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[10.5px] font-medium text-muted">Organ impact:</span>
                      {impacts.map(([oid, pts]) => (
                        <button
                          key={oid}
                          onClick={() => nav(`/portal/body-map?organ=${oid}`)}
                          className={cn(
                            'px-2 py-0.5 rounded-md text-[11px] font-semibold border cursor-pointer transition',
                            pts < 0
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-surface border-line text-ink/80 hover:border-brand',
                          )}
                        >
                          {ORGANS[oid].name.split(' & ')[0]} {pts > 0 ? `+${pts}` : pts}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </Card>
      </div>
    </div>
  )
}
