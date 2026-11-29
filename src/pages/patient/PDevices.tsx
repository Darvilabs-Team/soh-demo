import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity, ArrowRight, BatteryCharging, Check, CircleDot, Droplet, Gauge, HeartPulse,
  Layers, Link2, Plus, RefreshCw, ShieldCheck, SlidersHorizontal, Stethoscope, Watch, Wifi,
} from '../../components/icons'
import {
  Badge, Button, Card, Modal, PageHeader, Toggle,
} from '../../components/ui'
import { usePortalMember } from '../../components/PatientShell'
import {
  computeTwinState,
  ORGANS,
  twinApi,
  useTwinStore,
  type DeviceIconKind,
  type LinkedFeatureId,
  type OrganId,
  type WearableDevice,
} from '../../lib/mock/bodyTwin'
import { useToast } from '../../lib/hooks'
import { cn } from '../../lib/utils'

export const DEVICE_KIND_ICON: Record<DeviceIconKind, ReactNode> = {
  watch: <Watch className="size-5" />,
  'bp-scale': <Gauge className="size-5" />,
  band: <Activity className="size-5" />,
  ring: <CircleDot className="size-5" />,
  cgm: <Droplet className="size-5" />,
}

const FEATURE_META: Record<LinkedFeatureId, { label: string; short: string; to: string; desc: string; icon: ReactNode }> = {
  twin: {
    label: '3D Body Twin',
    short: '3D Twin',
    to: '/portal/body-map',
    desc: 'Updates organ strain scores & cross-organ pathways',
    icon: <Layers className="size-4 text-brand" />,
  },
  health: {
    label: 'My Health & RPM',
    short: 'My Health',
    to: '/portal/health',
    desc: 'Feeds remote monitoring trackers & nurse threshold alerts',
    icon: <HeartPulse className="size-4 text-brand" />,
  },
  triage: {
    label: 'Symptom Triage',
    short: 'Triage',
    to: '/portal/symptoms',
    desc: 'Attaches current HR, SpO₂ & BP context during check-ins',
    icon: <Activity className="size-4 text-brand" />,
  },
  careteam: {
    label: 'Clinician Chart',
    short: 'Care Team',
    to: '/portal/appointments',
    desc: 'Streams verified home vitals into your care team chart',
    icon: <Stethoscope className="size-4 text-brand" />,
  },
}

export default function PDevices() {
  const nav = useNavigate()
  const toast = useToast()
  const { member } = usePortalMember()
  const store = useTwinStore(member.id)

  const [syncingId, setSyncingId] = useState<string | null>(null)
  const [syncingAll, setSyncingAll] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [pairTarget, setPairTarget] = useState<WearableDevice | null>(null)
  const [permTargetId, setPermTargetId] = useState<string | null>(null)
  const [catalogOpen, setCatalogOpen] = useState(false)

  const computed = useMemo(() => computeTwinState(store, 0), [store])
  const connectedDevices = store.devices.filter((d) => d.connected)
  const disconnectedDevices = store.devices.filter((d) => !d.connected)
  const activeWearableSignals = computed.activeSignals.filter((s) => s.source === 'wearable').length

  const topOrgan = useMemo(() => {
    const sorted = Object.values(computed.organs).sort((a, b) => b.score - a.score)
    return sorted[0]
  }, [computed])

  const permDevice = permTargetId ? store.devices.find((d) => d.id === permTargetId) ?? null : null
  const first = member.name.split(' ')[0]

  const handleToggle = async (d: WearableDevice) => {
    setTogglingId(d.id)
    await twinApi.toggleDevice(d.id)
    setTogglingId(null)
    toast.info(
      d.connected
        ? `${d.name} disconnected · paused from 3D Twin & My Health`
        : `${d.name} connected · streaming into 3D Twin & My Health`,
    )
  }

  const handleSync = async (d: WearableDevice) => {
    setSyncingId(d.id)
    await twinApi.syncDevice(d.id)
    setSyncingId(null)
    toast.success(`${d.name} synced · linked features updated`)
  }

  const handleSyncAll = async () => {
    setSyncingAll(true)
    await twinApi.syncAllDevices()
    setSyncingAll(false)
    toast.success(`Synced ${connectedDevices.length} connected ${connectedDevices.length === 1 ? 'device' : 'devices'} across all features`)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Remote telemetry & wearables"
        title={member.relation === 'Self' ? 'Connected devices' : `${first}'s connected devices`}
        subtitle="Manage home medical sensors and wearables synced with your clinical monitoring plan, symptom triage, and 3D Body Twin."
        actions={
          <>
            <Button
              variant="secondary"
              loading={syncingAll}
              disabled={connectedDevices.length === 0}
              icon={<RefreshCw className="size-4" />}
              onClick={handleSyncAll}
            >
              Sync all ({connectedDevices.length})
            </Button>
            <Button icon={<Plus className="size-4" />} onClick={() => setCatalogOpen(true)}>
              Pair device
            </Button>
          </>
        }
      />

      {/* Crisp Operational Telemetry Status Bar */}
      <Card className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-stone-50/70">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge tone={connectedDevices.length > 0 ? 'success' : 'neutral'} dot={connectedDevices.length > 0}>
              {connectedDevices.length} of {store.devices.length} active
            </Badge>
            <span className="text-[13.5px] font-semibold text-ink">
              {connectedDevices.length > 0
                ? `${activeWearableSignals} live physiological ${activeWearableSignals === 1 ? 'signal' : 'signals'} streaming`
                : 'Telemetry paused'}
            </span>
            <span className="inline-flex items-center gap-1 text-[12px] text-muted">
              <Wifi className="size-3.5" /> HealthKit · Health Connect · BLE 5.3
            </span>
          </div>
          <p className="text-[12.5px] text-muted">
            {connectedDevices.length > 0
              ? `Receiving readings from ${connectedDevices.map((d) => d.name).join(' & ')}.`
              : 'Enable a paired sensor below or pair a new device to resume automatic vitals syncing.'}
          </p>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3 pt-3 lg:pt-0 border-t lg:border-t-0 border-line">
          <div className="text-left sm:text-right">
            <div className="text-[11.5px] text-muted">Systemic index {computed.overallStress}/100</div>
            <div className="text-[13px] font-semibold text-ink">
              Primary load: {topOrgan.meta.name.split(' & ')[0]} <span className="tabular-nums text-muted">({topOrgan.score}/100)</span>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => nav(`/portal/body-map?organ=${topOrgan.id}`)}>
            Open 3D Twin <ArrowRight className="size-3.5" />
          </Button>
        </div>
      </Card>

      {/* Main Devices Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-[16px]">Paired sensors ({store.devices.length})</h2>
          <span className="text-[12px] text-muted">Toggle any switch to pause or resume live streaming</span>
        </div>

        <div className="grid lg:grid-cols-2 gap-4">
          {store.devices.map((d) => {
            const busySync = syncingId === d.id
            const busyToggle = togglingId === d.id
            const affectedOrgans = Array.from(
              new Set(d.signals.flatMap((s) => Object.keys(s.organImpacts) as OrganId[])),
            )

            return (
              <Card
                key={d.id}
                className={cn(
                  'p-5 transition-colors flex flex-col justify-between',
                  d.connected ? 'border-brand/40 bg-surface' : 'border-line bg-stone-50/40',
                )}
              >
                <div>
                  {/* Card Top Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={cn(
                          'size-10 rounded-lg grid place-items-center shrink-0 transition',
                          d.connected ? 'bg-brand text-white' : 'bg-stone-200/70 text-muted',
                        )}
                      >
                        {DEVICE_KIND_ICON[d.iconKind]}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-semibold text-[15px] truncate">{d.name}</h3>
                          <span className="inline-flex items-center gap-1 text-[11px] text-muted bg-stone-50 border border-line px-1.5 py-0.5 rounded tabular-nums">
                            <BatteryCharging className="size-3 text-emerald-600" />
                            {d.battery}%
                          </span>
                        </div>
                        <div className="text-[12px] text-muted mt-0.5">
                          {d.brand} · {d.lastSync} · <span className="text-ink/70">{d.syncMode}</span>
                        </div>
                      </div>
                    </div>

                    <div className={cn(busyToggle && 'opacity-60 pointer-events-none')}>
                      <Toggle checked={d.connected} onChange={() => handleToggle(d)} />
                    </div>
                  </div>

                  {/* Metrics 2x2 Grid */}
                  <div className="grid grid-cols-2 gap-2 mt-4">
                    {d.metrics.map((m) => (
                      <div key={m.label} className="rounded-lg bg-stone-50/70 border border-line px-3 py-2">
                        <div className="text-[11.5px] text-muted">{m.label}</div>
                        <div className="flex items-baseline justify-between gap-1.5 mt-0.5">
                          <span className="text-[14.5px] font-semibold tabular-nums">{m.value}</span>
                          {m.delta && (
                            <span
                              className={cn(
                                'text-[11px] font-semibold tabular-nums',
                                m.status === 'alert'
                                  ? 'text-rose-600'
                                  : m.status === 'watch'
                                    ? 'text-amber-700'
                                    : 'text-emerald-700',
                              )}
                            >
                              {m.delta}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Linked Features + Affected 3D Organs */}
                  <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-muted mr-0.5">Destinations:</span>
                    {d.linkedFeatures.map((fid) => (
                      <button
                        key={fid}
                        onClick={() => nav(FEATURE_META[fid].to)}
                        className="px-2 h-5 rounded bg-stone-100 hover:bg-stone-200/70 text-[11px] font-medium text-ink/80 cursor-pointer transition inline-flex items-center"
                      >
                        {FEATURE_META[fid].short}
                      </button>
                    ))}
                    {affectedOrgans.length > 0 && <span className="text-stone-300 mx-0.5">·</span>}
                    {affectedOrgans.map((oid) => (
                      <button
                        key={oid}
                        onClick={() => nav(`/portal/body-map?organ=${oid}`)}
                        title={`Inspect ${ORGANS[oid].name} in 3D Body Twin`}
                        className="px-2 h-5 rounded bg-surface border border-line hover:border-brand text-[11px] font-medium text-ink/80 hover:text-brand-700 cursor-pointer transition inline-flex items-center"
                      >
                        {ORGANS[oid].name.split(' & ')[0]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Card Footer */}
                <div className="mt-4 pt-3 border-t border-line/70 flex items-center justify-between gap-2 text-[12.5px]">
                  {d.connected ? (
                    <>
                      <span className="text-emerald-700 font-medium inline-flex items-center gap-1.5">
                        <span className="size-1.5 rounded-full bg-emerald-600" />
                        Connected
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => setPermTargetId(d.id)}
                          className="inline-flex items-center gap-1 text-muted hover:text-ink font-medium cursor-pointer"
                        >
                          <SlidersHorizontal className="size-3.5" /> Permissions
                        </button>
                        <button
                          disabled={busySync}
                          onClick={() => handleSync(d)}
                          className="inline-flex items-center gap-1 text-brand font-semibold hover:underline cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={cn('size-3.5', busySync && 'animate-spin')} />
                          {busySync ? 'Syncing…' : 'Sync now'}
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="text-muted">Disconnected</span>
                      <button
                        onClick={() => setPairTarget(d)}
                        className="inline-flex items-center gap-1 text-brand font-semibold hover:underline cursor-pointer"
                      >
                        Pair & configure <ArrowRight className="size-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      </section>

      {/* Linked Ecosystem Strip — Where Device Streams Flow */}
      <section className="space-y-2.5">
        <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
          <Link2 className="size-3.5 text-brand" /> Connected clinical workflows
        </div>
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {(['twin', 'health', 'triage', 'careteam'] as LinkedFeatureId[]).map((fid) => {
            const f = FEATURE_META[fid]
            const count = connectedDevices.filter((d) => d.linkedFeatures.includes(fid)).length
            return (
              <button
                key={fid}
                onClick={() => nav(f.to)}
                className="group text-left bg-surface rounded-xl border border-line hover:border-brand p-3.5 transition cursor-pointer flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="size-8 rounded-lg bg-stone-100 grid place-items-center shrink-0">
                    {f.icon}
                  </span>
                  <Badge tone={count > 0 ? 'success' : 'neutral'} dot={count > 0}>
                    {count} active
                  </Badge>
                </div>
                <div>
                  <div className="font-semibold text-[14px] group-hover:text-brand-700 flex items-center justify-between">
                    {f.label}
                    <ArrowRight className="size-3.5 text-muted group-hover:text-brand transition" />
                  </div>
                  <p className="text-[12px] text-muted mt-0.5 leading-snug">{f.desc}</p>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* Privacy & Clinical Consent Strip */}
      <Card className="p-4 bg-stone-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="size-8 rounded-lg bg-stone-200/70 text-ink/75 grid place-items-center shrink-0 mt-0.5">
            <ShieldCheck className="size-4" />
          </span>
          <div>
            <div className="text-[13.5px] font-semibold">Sensor & data-sharing permissions</div>
            <p className="text-[12px] text-muted mt-0.5">
              Pausing a device immediately stops new readings from entering your 3D Body Twin, symptom triage, and remote monitoring chart.
            </p>
          </div>
        </div>
        <Button variant="secondary" size="sm" className="shrink-0" onClick={() => nav('/portal/profile')}>
          Privacy settings
        </Button>
      </Card>

      {/* Guided Pairing Modal */}
      <GuidedPairModal
        device={pairTarget}
        onClose={() => setPairTarget(null)}
        onPaired={async (dev, perms) => {
          await twinApi.connectDevice(dev.id, perms)
          toast.success(`${dev.name} paired · now streaming into 3D Body Twin & My Health`)
        }}
      />

      {/* Device Catalog Modal ("+ Pair device") */}
      <Modal
        open={catalogOpen}
        onClose={() => setCatalogOpen(false)}
        title="Pair a wearable or home medical device"
        subtitle="Select a device to authorise via Bluetooth BLE, Apple HealthKit, or Google Health Connect"
      >
        <div className="space-y-2.5">
          {disconnectedDevices.length > 0 ? (
            disconnectedDevices.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-3 rounded-xl border border-line p-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="size-9 rounded-lg bg-stone-100 text-ink/80 grid place-items-center shrink-0">
                    {DEVICE_KIND_ICON[d.iconKind]}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-sm truncate">{d.name}</div>
                    <div className="text-[12px] text-muted truncate">{d.protocol} · {d.category}</div>
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={() => {
                    setCatalogOpen(false)
                    setPairTarget(d)
                  }}
                >
                  Pair
                </Button>
              </div>
            ))
          ) : (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900 flex items-center gap-2.5">
              <Check className="size-5 text-emerald-600 shrink-0" />
              All supported sensors in this profile are connected and active.
            </div>
          )}
        </div>
      </Modal>

      {/* Per-Device Permissions Modal */}
      <Modal
        open={!!permDevice}
        onClose={() => setPermTargetId(null)}
        size="sm"
        title={permDevice ? `${permDevice.name} permissions` : 'Permissions'}
        subtitle={permDevice ? `${permDevice.protocol} · ${permDevice.syncMode}` : undefined}
        footer={<Button onClick={() => setPermTargetId(null)}>Done</Button>}
      >
        {permDevice && (
          <div className="space-y-3">
            <p className="text-[13px] text-muted">
              Choose which telemetry streams {permDevice.name} shares with your 3D Body Twin and care team:
            </p>
            {permDevice.permissions.map((p) => (
              <div key={p.id} className="rounded-xl border border-line px-4 py-3">
                <Toggle
                  checked={p.enabled}
                  onChange={async (v) => {
                    await twinApi.setDevicePermission(permDevice.id, p.id, v)
                    toast.info(`${p.label} ${v ? 'enabled' : 'paused'}`)
                  }}
                  label={p.label}
                />
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  )
}

function GuidedPairModal({
  device,
  onClose,
  onPaired,
}: {
  device: WearableDevice | null
  onClose: () => void
  onPaired: (d: WearableDevice, perms: Record<string, boolean>) => Promise<void>
}) {
  const [stage, setStage] = useState<0 | 1 | 2 | 3>(0)
  const [perms, setPerms] = useState<Record<string, boolean>>({})

  if (!device) return null

  const getPerm = (id: string, fallback: boolean) => perms[id] ?? fallback

  const startPairing = async () => {
    setStage(1)
    setTimeout(() => setStage(2), 700)
    await onPaired(device, perms)
    setStage(3)
  }

  const resetAndClose = () => {
    setStage(0)
    setPerms({})
    onClose()
  }

  const stageLabels = [
    '',
    device.protocol.includes('BLE') ? 'Scanning Bluetooth BLE 5.3 nearby…' : `Connecting to ${device.brand}…`,
    'Importing 30-day history & calibrating 3D Body Twin…',
    'Connected & streaming live',
  ]

  return (
    <Modal
      open
      onClose={resetAndClose}
      size="sm"
      title={`Connect ${device.name}`}
      subtitle={stage === 0 ? `${device.protocol} · ${device.category}` : undefined}
      footer={
        stage === 0 ? (
          <>
            <Button variant="ghost" onClick={resetAndClose}>Cancel</Button>
            <Button onClick={startPairing}>Authorise & connect</Button>
          </>
        ) : stage === 3 ? (
          <Button onClick={resetAndClose}>Done</Button>
        ) : undefined
      }
    >
      {stage === 0 ? (
        <div className="space-y-3">
          <p className="text-[13px] text-muted">
            Select the metrics {device.name} should stream into your 3D Body Twin, My Health trackers, and clinician chart:
          </p>
          {device.permissions.map((p) => (
            <div key={p.id} className="rounded-xl border border-line px-4 py-3">
              <Toggle
                checked={getPerm(p.id, p.enabled)}
                onChange={(v) => setPerms((prev) => ({ ...prev, [p.id]: v }))}
                label={p.label}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="py-6 text-center">
          <div className="relative mx-auto size-20 grid place-items-center">
            {stage < 3 && <span className="absolute inset-0 rounded-full bg-brand/15 animate-ping" />}
            <span
              className={cn(
                'relative size-14 rounded-full grid place-items-center text-white transition-all duration-300',
                stage === 3 ? 'bg-emerald-600' : 'bg-brand',
              )}
            >
              {stage === 3 ? <Check className="size-7" /> : DEVICE_KIND_ICON[device.iconKind]}
            </span>
          </div>
          <p className="mt-4 font-semibold text-[14px]">{stageLabels[stage]}</p>
          <div className="mt-3 flex justify-center gap-1.5">
            {[1, 2, 3].map((s) => (
              <span key={s} className={cn('h-1.5 rounded-full transition-all', stage >= s ? 'w-7 bg-brand' : 'w-4 bg-stone-200')} />
            ))}
          </div>
        </div>
      )}
    </Modal>
  )
}
