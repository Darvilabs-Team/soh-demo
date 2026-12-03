import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BadgeCheck, CalendarOff, Check, Clock, Crown, Eraser, ExternalLink, Eye, Globe, GripVertical, Headset, KeyRound, Languages, Lock, Mail, MapPin, MessageSquare, PenLine, Plus, RotateCcw,
  Search, ShieldCheck, Star, Trash2, Upload, UserPlus, Users, Video, Building2, GraduationCap, X, ArrowUpDown, Stethoscope,
} from '../../components/icons'
import {
  Avatar, Badge, Button, Card, CardHeader, Checkbox, Drawer, EmptyState, Field, Input, Modal, PageHeader, Segmented, Select, Skeleton, SkeletonRows,
  Stat, StatusBadge, Table, Tabs, Td, Textarea, Toggle,
} from '../../components/ui'
import { api } from '../../lib/api'
import { DEPARTMENTS, ORG, type Provider } from '../../lib/data'
import { useAction, useAsync, useToast } from '../../lib/hooks'
import { adminApi, PERMISSIONS, WEEKDAYS, type PermissionId, type ProviderProfile } from '../../lib/mock/admin'
import { getDoctorOpsRule, TIER_PRESETS, updateDoctorOpsRule, useHospitalOps, type DoctorSeatTier } from '../../lib/mock/hospitalOps'
import { getProviderPublicSettings, updateProviderPublicSettings, usePublicDirectory } from '../../lib/mock/publicDirectory'
import { ago, cn, money } from '../../lib/utils'

type TabId = 'providers' | 'users' | 'roles' | 'signature'

const modeIcon = { video: <Video className="size-3.5" />, 'in-person': <Building2 className="size-3.5" />, text: <MessageSquare className="size-3.5" /> }
const modeLabel = { video: 'Video', 'in-person': 'In-person', text: 'Text' }

export default function Team() {
  const nav = useNavigate()
  const [tab, setTab] = useState<TabId>('providers')
  const [inviteOpen, setInviteOpen] = useState(false)
  const providers = useAsync(() => api.providers())
  const team = useAsync(() => api.team())
  usePublicDirectory()

  const totalProviders = providers.data?.length ?? 0
  const publicCount = providers.data?.filter((p) => getProviderPublicSettings(p.id).isPublic).length ?? 0
  const online = providers.data?.filter((p) => p.online).length ?? 0
  const twofa = team.data ? Math.round((team.data.filter((t) => t.twofa).length / team.data.length) * 100) : 0

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Team & providers"
        subtitle="Manage clinicians, public SaaS directory visibility, staff accounts, access control and signing."
        actions={<>
          <Button variant="secondary" icon={<Globe className="size-4" />} onClick={() => nav('/doctors')}>Open guest directory</Button>
          <Button icon={<UserPlus className="size-4" />} onClick={() => setInviteOpen(true)}>Invite member</Button>
        </>}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6 animate-fade-up">
        <Stat label="Public profiles" value={totalProviders ? `${publicCount} / ${totalProviders}` : '—'} icon={<Globe />} hint={`${totalProviders - publicCount} internal-only`} />
        <Stat label="Online now" value={online} icon={<span className="size-2.5 rounded-full bg-emerald-500 animate-pulse" />} tone="success" hint="available for instant video" />
        <Stat label="Staff accounts" value={team.data?.length ?? '—'} icon={<Users />} hint={`${team.data?.filter((t) => t.status === 'invited').length ?? 0} pending invite`} />
        <Stat label="2FA coverage" value={`${twofa}%`} icon={<ShieldCheck />} tone={twofa === 100 ? 'success' : 'warning'} hint="policy: required" />
      </div>

      <Tabs<TabId>
        className="mb-6"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'providers', label: 'Providers', count: providers.data?.length },
          { id: 'users', label: 'Team users', count: team.data?.length },
          { id: 'roles', label: 'Roles & permissions' },
          { id: 'signature', label: 'Document signature' },
        ]}
      />

      {tab === 'providers' && <ProvidersTab providers={providers.data} loading={providers.loading} />}
      {tab === 'users' && <UsersTab team={team.data} loading={team.loading} onInvite={() => setInviteOpen(true)} />}
      {tab === 'roles' && <RolesTab />}
      {tab === 'signature' && <SignatureTab />}

      <InviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} onDone={(t) => { team.setData(t); setTab('users') }} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Providers
// ---------------------------------------------------------------------------
function ProvidersTab({ providers, loading }: { providers?: Provider[]; loading: boolean }) {
  const toast = useToast()
  usePublicDirectory()
  useHospitalOps()
  const order = useAsync(() => adminApi.providerOrder())
  const [list, setList] = useState<Provider[]>([])
  const [reorder, setReorder] = useState(false)
  const [dragId, setDragId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [dept, setDept] = useState('')
  const [vis, setVis] = useState<'all' | 'public' | 'internal'>('all')
  const [open, setOpen] = useState<Provider | null>(null)
  const [saveOrder, saving] = useAction((ids: string[]) => adminApi.saveProviderOrder(ids), { success: 'Directory order published to the patient portal' })

  useEffect(() => {
    if (!providers || !order.data) return
    const idx = new Map(order.data.map((id, i) => [id, i]))
    setList([...providers].sort((a, b) => (idx.get(a.id) ?? 99) - (idx.get(b.id) ?? 99)))
  }, [providers, order.data])

  const shown = reorder
    ? list
    : list.filter((p) => {
        const isPub = getProviderPublicSettings(p.id).isPublic
        if (vis === 'public' && !isPub) return false
        if (vis === 'internal' && isPub) return false
        return (!q || (p.name + p.specialty).toLowerCase().includes(q.toLowerCase())) && (!dept || p.department === dept)
      })

  const move = (from: string, to: string) => {
    if (from === to) return
    setList((l) => {
      const a = [...l]
      const fi = a.findIndex((x) => x.id === from)
      const [item] = a.splice(fi, 1)
      a.splice(a.findIndex((x) => x.id === to), 0, item)
      return a
    })
  }

  if (loading || !order.data) return (
    <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">{Array.from({ length: 8 }).map((_, i) => <Card key={i} className="p-5 space-y-3"><Skeleton className="size-14 rounded-2xl" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/2" /><Skeleton className="h-8 w-full" /></Card>)}</div>
  )

  return (
    <div className="animate-fade-up">
      <div className="flex flex-col md:flex-row md:items-center gap-3 mb-4">
        {!reorder ? (
          <>
            <Input icon={<Search />} placeholder="Search providers or specialty" value={q} onChange={(e) => setQ(e.target.value)} className="md:w-72" />
            <Select value={dept} onChange={(e) => setDept(e.target.value)} className="md:w-52">
              <option value="">All departments</option>
              {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
            </Select>
            <Segmented<'all' | 'public' | 'internal'>
              value={vis}
              onChange={setVis}
              options={[
                { id: 'all', label: 'All' },
                { id: 'public', label: 'Public' },
                { id: 'internal', label: 'Internal only' },
              ]}
            />
          </>
        ) : (
          <div className="flex items-center gap-3 px-4 h-10 rounded-xl bg-brand-50 text-brand-700 text-sm font-medium ring-1 ring-inset ring-brand-200">
            <GripVertical className="size-4" /> Drag cards to set the order patients see in “Find a doctor”
          </div>
        )}
        <div className="flex-1" />
        {reorder ? (
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => { setReorder(false); order.reload() }}>Cancel</Button>
            <Button loading={saving} icon={<Check className="size-4" />} onClick={async () => { await saveOrder(list.map((p) => p.id)); order.setData(list.map((p) => p.id)); setReorder(false) }}>Publish order</Button>
          </div>
        ) : (
          <Button variant="secondary" icon={<ArrowUpDown className="size-4" />} onClick={() => setReorder(true)}>Reorder directory</Button>
        )}
      </div>

      {!shown.length ? (
        <Card><EmptyState icon={<Search />} title="No providers match" body="Try another name, specialty or department." action={<Button variant="secondary" onClick={() => { setQ(''); setDept('') }}>Clear filters</Button>} /></Card>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {shown.map((p, i) => {
            const pub = getProviderPublicSettings(p.id)
            const rule = getDoctorOpsRule(p.id)
            return (
            <div
              key={p.id}
              draggable={reorder}
              onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', p.id); setDragId(p.id) }}
              onDragOver={(e) => { if (!reorder) return; e.preventDefault(); setOverId(p.id); if (dragId) move(dragId, p.id) }}
              onDragEnd={() => { setDragId(null); setOverId(null) }}
              onClick={() => !reorder && setOpen(p)}
              className={cn(
                'group relative bg-surface rounded-2xl border border-line shadow-card p-5 transition-all',
                reorder ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer hover:-translate-y-0.5 hover:shadow-pop hover:border-brand-200',
                dragId === p.id && 'opacity-50 scale-[0.98] ring-2 ring-brand',
                overId === p.id && dragId !== p.id && 'ring-2 ring-brand-200',
              )}
            >
              <div className="flex items-start justify-between">
                <div className="relative">
                  <ProviderPhoto name={p.name} size={56} />
                  <span className={cn('absolute -bottom-0.5 -right-0.5 size-4 rounded-full ring-[3px] ring-surface', p.online ? 'bg-emerald-500' : 'bg-stone-300')} />
                </div>
                {reorder ? (
                  <span className="flex items-center gap-1.5 text-[12px] font-semibold text-muted tabular-nums"><span className="size-6 grid place-items-center rounded-md bg-stone-100">{i + 1}</span><GripVertical className="size-4" /></span>
                ) : (
                  <button
                    type="button"
                    title={pub.isPublic ? 'Click to hide from public directory' : 'Click to set profile as public'}
                    onClick={async (e) => {
                      e.stopPropagation()
                      const next = !pub.isPublic
                      await updateProviderPublicSettings(p.id, { isPublic: next, marketplaceListed: next }, true)
                      toast.success(next ? `${p.name} is now public in guest search` : `${p.name} set to internal-only`)
                    }}
                    className={cn(
                      'h-6 px-2 rounded-md text-[11.5px] font-medium inline-flex items-center gap-1 ring-1 ring-inset transition cursor-pointer',
                      pub.isPublic
                        ? 'bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100'
                        : 'bg-stone-100 text-stone-700 ring-stone-200 hover:bg-stone-200',
                    )}
                  >
                    {pub.isPublic ? <Globe className="size-3" /> : <Lock className="size-3" />}
                    {pub.isPublic ? 'Public' : 'Internal'}
                  </button>
                )}
              </div>
              <div className="mt-4">
                <div className="font-semibold text-[15px] tracking-tight truncate">{p.name}</div>
                <div className="text-[13px] text-muted truncate">{p.specialty}</div>
              </div>
              <div className="mt-3 space-y-1.5 text-[12.5px] text-ink/75">
                <div className="flex items-center gap-1.5 truncate"><MapPin className="size-3.5 text-muted shrink-0" />{p.location.replace('Meridian ', '')} · {rule.clinic.fixedStart}–{rule.clinic.fixedEnd}</div>
                <div className="flex items-center gap-1.5"><Star className="size-3.5 fill-amber-400 text-amber-400" /><span className="font-semibold tabular-nums">{p.rating}</span><span className="text-muted tabular-nums">({p.reviews.toLocaleString()})</span><span className="text-muted">· {p.years} yrs</span></div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge tone={TIER_PRESETS[rule.seatTier].badgeTone}>
                  {rule.seatTier === 'Flagship VIP' && <Crown className="size-3" />}
                  {rule.seatTier}
                </Badge>
                {rule.slotMode === 'order' ? (
                  <Badge tone="warning"><Headset className="size-3" /> Order mode</Badge>
                ) : (
                  <Badge tone="neutral"><Clock className="size-3" /> Direct slots</Badge>
                )}
              </div>
              <div className="mt-3.5 pt-3.5 border-t border-line flex items-center justify-between gap-2">
                <div className="flex gap-1">
                  {p.modes.map((m) => <span key={m} title={modeLabel[m]} className="size-7 grid place-items-center rounded-lg bg-brand-50 text-brand">{modeIcon[m]}</span>)}
                </div>
                <span className="text-[13px] font-semibold tabular-nums">{money(pub.feeOverride ?? p.fee)}</span>
              </div>
            </div>
          )})}
        </div>
      )}

      {open && <ProviderDrawer provider={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function ProviderPhoto({ name, size }: { name: string; size: number }) {
  return (
    <span className="relative block rounded-2xl overflow-hidden" style={{ width: size, height: size }}>
      <Avatar name={name} size={size} className="!rounded-2xl" />
      <span className="absolute inset-0 bg-gradient-to-t from-black/15 to-white/10 pointer-events-none" />
    </span>
  )
}

function ProviderDrawer({ provider, onClose }: { provider: Provider; onClose: () => void }) {
  const nav = useNavigate()
  const toast = useToast()
  usePublicDirectory()
  useHospitalOps()
  const pubCfg = getProviderPublicSettings(provider.id)
  const docRule = getDoctorOpsRule(provider.id)
  const { data, loading, setData } = useAsync(() => adminApi.providerProfile(provider.id), [provider.id])
  const [isPublic, setIsPublic] = useState(pubCfg.isPublic)
  const [marketplaceListed, setMarketplaceListed] = useState(pubCfg.marketplaceListed)
  const [guestBookingEnabled, setGuestBookingEnabled] = useState(pubCfg.guestBookingEnabled)
  const [acceptingNew, setAcceptingNew] = useState(pubCfg.acceptingNewPatients)
  const [seatTier, setSeatTier] = useState<DoctorSeatTier>(docRule.seatTier)
  const [exposeSlots, setExposeSlots] = useState(docRule.slotMode === 'slots')
  const [visitingNote, setVisitingNote] = useState(docRule.visitingNote ?? `${docRule.clinic.daysLabel} · ${docRule.clinic.fixedStart}–${docRule.clinic.fixedEnd} (front-desk coordinated)`)
  const [ent, setEnt] = useState(docRule.entitlements)
  const [preview, setPreview] = useState(false)
  const [lang, setLang] = useState('')
  const [edu, setEdu] = useState('')
  const [un, setUn] = useState({ from: '', to: '', reason: '' })
  const [save, saving] = useAction(async (p: ProviderProfile) => {
    await updateProviderPublicSettings(provider.id, {
      isPublic,
      marketplaceListed: isPublic ? marketplaceListed : false,
      guestBookingEnabled,
      acceptingNewPatients: acceptingNew,
      registration: p.registration,
      bioOverride: p.bio,
      feeOverride: p.fee,
      languagesOverride: p.languages,
      educationOverride: p.education,
    }, true)
    await updateDoctorOpsRule(provider.id, {
      seatTier,
      slotMode: exposeSlots ? 'slots' : 'order',
      visitingNote: exposeSlots ? undefined : visitingNote,
      entitlements: ent,
    }, true)
    return adminApi.saveProviderProfile({ ...p, listed: isPublic })
  }, { success: `${provider.name}'s profile, seat tier & slot mode saved` })
  const set = (patch: Partial<ProviderProfile>) => data && setData({ ...data, ...patch })
  const setLoc = (i: number, patch: Partial<ProviderProfile['locations'][number]>) => data && set({ locations: data.locations.map((l, j) => (j === i ? { ...l, ...patch } : l)) })

  return (
    <Drawer
      open
      onClose={onClose}
      width={680}
      title={<span className="flex items-center gap-3"><ProviderPhoto name={provider.name} size={40} /><span><span className="block">{provider.name}</span><span className="block text-[13px] font-normal text-muted">{provider.title} · {provider.specialty}</span></span></span>}
      footer={<>
        <Button variant="ghost" icon={<ExternalLink className="size-4" />} onClick={() => nav(`/doctors/${provider.id}`)}>Open guest page</Button>
        <Button variant="secondary" icon={<Eye className="size-4" />} onClick={() => setPreview(true)} disabled={!data}>Preview modal</Button>
        <Button loading={saving} disabled={!data} onClick={() => data && save(data)}>Save profile</Button>
      </>}
    >
      {loading || !data ? <SkeletonRows rows={6} /> : (
        <div className="space-y-8">
          <section className="rounded-2xl border border-line bg-stone-50/70 p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-[14.5px]">
                <Globe className="size-4 text-brand" />
                Public profile & SaaS guest visibility
              </div>
              {isPublic ? <Badge tone="success" dot>Public</Badge> : <Badge tone="neutral"><Lock className="size-3" /> Internal only</Badge>}
            </div>
            <Toggle
              checked={isPublic}
              onChange={(v) => {
                setIsPublic(v)
                if (v && !marketplaceListed) setMarketplaceListed(true)
              }}
              label="Set profile as public"
              description={`Show ${provider.name} to unauthenticated guests on ${ORG.domain}/doctors`}
            />
            {isPublic && (
              <div className="pt-3 border-t border-line grid sm:grid-cols-2 gap-3">
                <Toggle
                  checked={marketplaceListed}
                  onChange={setMarketplaceListed}
                  label="Second Option Health network"
                  description="Syndicate into multi-hospital SaaS search"
                />
                <Toggle
                  checked={guestBookingEnabled}
                  onChange={setGuestBookingEnabled}
                  label="Guest online booking"
                  description="Allow SMS-OTP booking without prior account"
                />
                <Toggle
                  checked={acceptingNew}
                  onChange={setAcceptingNew}
                  label="Accepting new patients"
                  description="Highlight availability for first-time visits"
                />
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-line bg-surface p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-[14.5px]">
                <Crown className="size-4 text-ai" />
                Per-doctor SaaS plan, limits & time-slot mode
              </div>
              <Badge tone={TIER_PRESETS[seatTier].badgeTone}>{seatTier}</Badge>
            </div>

            <div className="grid sm:grid-cols-3 gap-2">
              {(['Standard', 'Pro Clinical', 'Flagship VIP'] as DoctorSeatTier[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setSeatTier(t)
                    setEnt({ ...TIER_PRESETS[t].entitlements })
                  }}
                  className={cn(
                    'rounded-xl border p-3 text-left transition cursor-pointer',
                    seatTier === t ? 'border-brand bg-brand-50/70 ring-1 ring-brand/25' : 'border-line hover:border-stone-300',
                  )}
                >
                  <div className="flex items-center justify-between text-[13px] font-semibold">
                    <span>{t}</span>
                    <span className="text-[11px] text-muted tabular-nums">
                      {TIER_PRESETS[t].monthlyAddonNpr ? `+${money(TIER_PRESETS[t].monthlyAddonNpr)}/mo` : 'Base'}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-muted mt-1 leading-snug">{TIER_PRESETS[t].summary}</p>
                </button>
              ))}
            </div>

            <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-line">
              <Checkbox
                checked={ent.aiScribeMinutesLimit === 'unlimited'}
                onChange={(v) => setEnt({ ...ent, aiScribeMinutesLimit: v ? 'unlimited' : 3000 })}
                label="Unlimited AI Scribe minutes"
              />
              <Checkbox
                checked={ent.nurseAssistedVideo}
                onChange={(v) => setEnt({ ...ent, nurseAssistedVideo: v })}
                label="4-party Nurse + Carer video room"
              />
              <Checkbox
                checked={ent.priorityOrderDesk}
                onChange={(v) => setEnt({ ...ent, priorityOrderDesk: v })}
                label="Priority consultation-order desk (front desk)"
              />
              <Checkbox
                checked={ent.sohFeaturedSpotlight}
                onChange={(v) => setEnt({ ...ent, sohFeaturedSpotlight: v })}
                label="SOH network featured doctor spotlight"
              />
            </div>

            <div className="rounded-xl bg-stone-50 border border-line p-3.5 space-y-3">
              <Toggle
                checked={exposeSlots}
                onChange={setExposeSlots}
                label="Expose exact time slots to patients & guests"
                description={
                  exposeSlots
                    ? 'Users pick exact clock times directly (standard OPD doctors).'
                    : 'Slots hidden — users place a Consultation Order and the hospital front desk assigns the exact time.'
                }
              />
              {!exposeSlots && (
                <Field label="Visiting clinic window note (shown to patients & the front desk)">
                  <Input value={visitingNote} onChange={(e) => setVisitingNote(e.target.value)} />
                </Field>
              )}
              <div className="text-[12px] text-muted flex items-center gap-1.5">
                <Clock className="size-3.5 text-brand" />
                Fixed OPD clinic block: <b className="text-ink">{docRule.clinic.daysLabel} · {docRule.clinic.fixedStart}–{docRule.clinic.fixedEnd}</b> ({docRule.clinic.room}, managed by {docRule.clinic.managedByNurse})
              </div>
            </div>
          </section>

          <section>
            <SectionTitle icon={<PenLine />} title="Professional profile" />
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Consultation fee" hint="Default — can be overridden per service"><Input type="number" value={data.fee} onChange={(e) => set({ fee: Number(e.target.value) })} /></Field>
              <Field label="Medical council registration"><Input value={data.registration} onChange={(e) => set({ registration: e.target.value })} /></Field>
              <Field label="Bio" className="sm:col-span-2" hint={`${data.bio.length}/600 characters · shown on the public profile`}><Textarea value={data.bio} maxLength={600} onChange={(e) => set({ bio: e.target.value })} /></Field>
            </div>
            <div className="grid sm:grid-cols-2 gap-6 mt-5">
              <div>
                <div className="text-[13px] font-medium text-ink/80 mb-2 flex items-center gap-1.5"><GraduationCap className="size-4 text-muted" /> Education & training</div>
                <ul className="space-y-1.5">
                  {data.education.map((e, i) => (
                    <li key={i} className="group flex items-center gap-2 text-[13px] px-3 py-2 rounded-lg bg-stone-50 border border-line">
                      <span className="flex-1">{e}</span>
                      <button className="opacity-0 group-hover:opacity-100 text-muted hover:text-rose-600 cursor-pointer" onClick={() => set({ education: data.education.filter((_, j) => j !== i) })}><X className="size-3.5" /></button>
                    </li>
                  ))}
                </ul>
                <form className="flex gap-2 mt-2" onSubmit={(e) => { e.preventDefault(); if (edu.trim()) { set({ education: [...data.education, edu.trim()] }); setEdu('') } }}>
                  <Input placeholder="e.g. FACC — American College of Cardiology" value={edu} onChange={(e) => setEdu(e.target.value)} />
                  <Button variant="secondary" type="submit" icon={<Plus className="size-4" />} />
                </form>
              </div>
              <div>
                <div className="text-[13px] font-medium text-ink/80 mb-2 flex items-center gap-1.5"><Languages className="size-4 text-muted" /> Languages spoken</div>
                <div className="flex flex-wrap gap-1.5">
                  {data.languages.map((l) => (
                    <span key={l} className="inline-flex items-center gap-1 h-7 pl-2.5 pr-1.5 rounded-lg bg-brand-50 text-brand-700 text-[12.5px] font-medium ring-1 ring-inset ring-brand-200">
                      {l}<button className="hover:text-rose-600 cursor-pointer" onClick={() => set({ languages: data.languages.filter((x) => x !== l) })}><X className="size-3" /></button>
                    </span>
                  ))}
                </div>
                <form className="flex gap-2 mt-2" onSubmit={(e) => { e.preventDefault(); if (lang.trim() && !data.languages.includes(lang.trim())) { set({ languages: [...data.languages, lang.trim()] }); setLang('') } }}>
                  <Input placeholder="Add language" value={lang} onChange={(e) => setLang(e.target.value)} />
                  <Button variant="secondary" type="submit" icon={<Plus className="size-4" />} />
                </form>
              </div>
            </div>
          </section>

          <section>
            <SectionTitle icon={<MapPin />} title="Services & availability by location" subtitle="Each location keeps its own services, fees and weekly hours." />
            <div className="space-y-4">
              {data.locations.map((l, i) => {
                const loc = ORG.locations.find((x) => x.id === l.locationId)!
                return (
                  <div key={l.locationId} className={cn('rounded-2xl border transition', l.enabled ? 'border-line bg-surface' : 'border-dashed border-line bg-stone-50/60')}>
                    <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="size-9 rounded-xl bg-brand-50 text-brand grid place-items-center shrink-0"><Building2 className="size-4" /></span>
                        <div className="min-w-0"><div className="text-sm font-semibold truncate">{loc.name}</div><div className="text-[12px] text-muted truncate">{loc.address}</div></div>
                      </div>
                      <Toggle checked={l.enabled} onChange={(v) => setLoc(i, { enabled: v })} />
                    </div>
                    {l.enabled && (
                      <div className="px-4 pb-4 space-y-4 border-t border-line pt-4">
                        <div className="flex flex-wrap items-center gap-3">
                          <div className="flex gap-1">
                            {WEEKDAYS.map((d) => {
                              const on = l.days.includes(d)
                              return <button key={d} onClick={() => setLoc(i, { days: on ? l.days.filter((x) => x !== d) : [...l.days, d] })} className={cn('h-8 w-10 rounded-lg text-[12px] font-semibold transition cursor-pointer', on ? 'bg-brand text-white' : 'bg-stone-100 text-muted hover:text-ink')}>{d}</button>
                            })}
                          </div>
                          <Input value={l.hours} onChange={(e) => setLoc(i, { hours: e.target.value })} className="!w-36 tabular-nums" />
                        </div>
                        <div className="divide-y divide-line rounded-xl border border-line overflow-hidden">
                          {l.services.map((s, si) => (
                            <div key={si} className="flex items-center gap-3 px-3 py-2.5 bg-surface">
                              <span className="size-7 rounded-lg bg-stone-100 text-ink/70 grid place-items-center">{modeIcon[s.mode]}</span>
                              <div className="flex-1 min-w-0"><div className="text-[13px] font-medium truncate">{s.name}</div><div className="text-[11.5px] text-muted">{s.duration ? `${s.duration} min` : 'Async · 24h SLA'} · {modeLabel[s.mode]}</div></div>
                              <Input type="number" value={s.fee} onChange={(e) => setLoc(i, { services: l.services.map((x, k) => (k === si ? { ...x, fee: Number(e.target.value) } : x)) })} className="!w-24 !h-8 text-[13px] tabular-nums" />
                              <Toggle checked={s.enabled} onChange={(v) => setLoc(i, { services: l.services.map((x, k) => (k === si ? { ...x, enabled: v } : x)) })} />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>

          <section>
            <SectionTitle icon={<CalendarOff />} title="Unavailability" subtitle="Blocks booking across every location and notifies affected patients." />
            {data.unavailability.length ? (
              <div className="space-y-2 mb-3">
                {data.unavailability.map((u) => (
                  <div key={u.id} className="flex items-center gap-3 px-4 py-3 rounded-xl bg-amber-50/70 ring-1 ring-inset ring-amber-200">
                    <CalendarOff className="size-4 text-amber-700" />
                    <div className="flex-1"><div className="text-[13px] font-medium">{u.reason}</div><div className="text-[12px] text-muted tabular-nums">{u.from} → {u.to}</div></div>
                    <button className="text-muted hover:text-rose-600 cursor-pointer" onClick={() => set({ unavailability: data.unavailability.filter((x) => x.id !== u.id) })}><Trash2 className="size-4" /></button>
                  </div>
                ))}
              </div>
            ) : <p className="text-[13px] text-muted mb-3">No upcoming leave scheduled.</p>}
            <div className="grid grid-cols-2 sm:grid-cols-[1fr_1fr_1.4fr_auto] gap-2">
              <Input type="date" value={un.from} onChange={(e) => setUn({ ...un, from: e.target.value })} />
              <Input type="date" value={un.to} onChange={(e) => setUn({ ...un, to: e.target.value })} />
              <Input placeholder="Reason (internal)" value={un.reason} onChange={(e) => setUn({ ...un, reason: e.target.value })} className="col-span-2 sm:col-span-1" />
              <Button variant="secondary" icon={<Plus className="size-4" />} className="col-span-2 sm:col-span-1" onClick={() => {
                if (!un.from || !un.to) return toast.error('Choose a start and end date')
                set({ unavailability: [...data.unavailability, { id: 'un' + Date.now(), ...un, reason: un.reason || 'Leave' }] })
                setUn({ from: '', to: '', reason: '' })
                toast.info('Leave added — 4 booked appointments will be offered a reschedule on save')
              }}>Add</Button>
            </div>
          </section>
        </div>
      )}

      {data && (
        <Modal open={preview} onClose={() => setPreview(false)} size="lg" title="Public profile preview" subtitle={`As patients see it on ${ORG.domain}/doctors`}>
          <div className="rounded-2xl border border-line overflow-hidden">
            <div className="grain bg-panel text-white p-6 flex flex-col sm:flex-row gap-5 items-start">
              <ProviderPhoto name={provider.name} size={88} />
              <div className="flex-1">
                <div className="flex items-center gap-2"><h3 className="font-display text-2xl font-semibold">{provider.name}</h3><BadgeCheck className="size-5 text-sky-300" /></div>
                <p className="text-white/70 text-sm mt-1">{provider.title} · {provider.specialty}</p>
                <div className="flex flex-wrap gap-4 mt-3 text-[13px] text-white/80">
                  <span className="flex items-center gap-1.5"><Star className="size-4 fill-amber-400 text-amber-400" />{provider.rating} · {provider.reviews.toLocaleString()} reviews</span>
                  <span>{provider.years} years experience</span>
                  <span className="flex items-center gap-1.5"><Languages className="size-4" />{data.languages.join(', ')}</span>
                </div>
              </div>
              <div className="text-right"><div className="text-[12px] text-white/60">From</div><div className="text-2xl font-semibold tabular-nums">{money(data.fee)}</div></div>
            </div>
            <div className="p-6 grid md:grid-cols-[1.4fr_1fr] gap-6">
              <div>
                <h4 className="font-semibold text-sm mb-2">About</h4>
                <p className="text-[14px] text-ink/80 leading-relaxed">{data.bio}</p>
                <h4 className="font-semibold text-sm mt-5 mb-2">Education</h4>
                <ul className="space-y-1.5 text-[13.5px] text-ink/80">{data.education.map((e) => <li key={e} className="flex gap-2"><GraduationCap className="size-4 text-brand mt-0.5 shrink-0" />{e}</li>)}</ul>
              </div>
              <div className="space-y-3">
                {data.locations.filter((l) => l.enabled).map((l) => (
                  <div key={l.locationId} className="rounded-xl border border-line p-4">
                    <div className="text-sm font-semibold">{ORG.locations.find((x) => x.id === l.locationId)?.name}</div>
                    <div className="text-[12.5px] text-muted mt-0.5">{l.days.join(' · ')} · {l.hours}</div>
                    <div className="flex flex-wrap gap-1.5 mt-3">{l.services.filter((s) => s.enabled).map((s) => <Badge key={s.name} tone="brand">{s.name}</Badge>)}</div>
                  </div>
                ))}
                <Button className="w-full" icon={<Video className="size-4" />}>Book appointment</Button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </Drawer>
  )
}

function SectionTitle({ icon, title, subtitle }: { icon: React.ReactNode; title: string; subtitle?: string }) {
  return (
    <div className="flex items-start gap-2.5 mb-4">
      <span className="mt-0.5 text-brand [&>svg]:size-4">{icon}</span>
      <div><h3 className="font-semibold text-[15px] tracking-tight">{title}</h3>{subtitle && <p className="text-[13px] text-muted">{subtitle}</p>}</div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------
type TeamMember = Awaited<ReturnType<typeof api.team>>[number]
function UsersTab({ team, loading, onInvite }: { team?: TeamMember[]; loading: boolean; onInvite: () => void }) {
  const toast = useToast()
  const [q, setQ] = useState('')
  const [role, setRole] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const rows = (team ?? []).filter((t) => (!q || (t.name + t.email + t.dept).toLowerCase().includes(q.toLowerCase())) && (!role || t.role === role))
  const roles = [...new Set((team ?? []).map((t) => t.role))]

  const act = async (key: string, fn: () => Promise<unknown>, msg: string) => {
    setBusy(key)
    try { await fn(); toast.success(msg) } finally { setBusy(null) }
  }

  return (
    <Card className="animate-fade-up overflow-hidden">
      <div className="flex flex-col md:flex-row md:items-center gap-3 p-5 border-b border-line">
        <Input icon={<Search />} placeholder="Search name, email or department" value={q} onChange={(e) => setQ(e.target.value)} className="md:w-80" />
        <Select value={role} onChange={(e) => setRole(e.target.value)} className="md:w-48"><option value="">All roles</option>{roles.map((r) => <option key={r}>{r}</option>)}</Select>
        <div className="flex-1" />
        <span className="text-[12.5px] text-muted flex items-center gap-1.5"><Lock className="size-3.5" /> SSO: Azure AD (SAML) · SCIM provisioning on</span>
        <Button size="sm" icon={<UserPlus className="size-4" />} onClick={onInvite}>Invite</Button>
      </div>
      {loading ? <SkeletonRows rows={6} /> : !rows.length ? <EmptyState icon={<Users />} title="No team members found" body="Adjust your search or invite someone new." /> : (
        <Table head={['Member', 'Role', 'Department', '2FA', 'Last active', 'Status', '']}>
          {rows.map((t) => (
            <tr key={t.email} className="hover:bg-stone-50/60 transition">
              <Td><div className="flex items-center gap-3"><Avatar name={t.name} size={34} /><div className="min-w-0"><div className="font-medium truncate">{t.name}</div><div className="text-[12px] text-muted truncate">{t.email}</div></div></div></Td>
              <Td><Badge tone={t.role === 'Provider' ? 'brand' : t.role === 'Practice admin' ? 'dark' : 'neutral'}>{t.role}</Badge></Td>
              <Td className="text-ink/80 whitespace-nowrap">{t.dept}</Td>
              <Td>{t.twofa ? <span className="inline-flex items-center gap-1.5 text-[13px] text-emerald-700 font-medium"><ShieldCheck className="size-4" /> Enabled</span> : <span className="inline-flex items-center gap-1.5 text-[13px] text-amber-700 font-medium"><KeyRound className="size-4" /> Not set up</span>}</Td>
              <Td className="text-muted whitespace-nowrap tabular-nums">{t.last ? ago(t.last) : '—'}</Td>
              <Td><StatusBadge status={t.status} /></Td>
              <Td className="text-right whitespace-nowrap">
                {t.status === 'invited' ? (
                  <Button size="sm" variant="ghost" loading={busy === t.email + 'r'} icon={<Mail className="size-3.5" />} onClick={() => act(t.email + 'r', () => adminApi.resendInvite(t.email), `Invite re-sent to ${t.email}`)}>Resend</Button>
                ) : !t.twofa ? (
                  <Button size="sm" variant="ghost" loading={busy === t.email + 'n'} icon={<Mail className="size-3.5" />} onClick={() => act(t.email + 'n', () => adminApi.resendInvite(t.email), `2FA enrolment reminder sent to ${t.name}`)}>Nudge 2FA</Button>
                ) : (
                  <Button size="sm" variant="ghost" loading={busy === t.email + '2'} icon={<RotateCcw className="size-3.5" />} onClick={() => act(t.email + '2', () => adminApi.reset2fa(t.email), `2FA reset for ${t.name} — re-enrol on next sign-in`)}>Reset 2FA</Button>
                )}
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </Card>
  )
}

function InviteModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (t: TeamMember[]) => void }) {
  const [f, setF] = useState({ name: '', email: '', role: 'Nurse', dept: 'Cardiology' })
  const [err, setErr] = useState('')
  const [run, pending] = useAction((v: typeof f) => api.invite(v), { success: `Invitation sent to ${f.email}` })
  useEffect(() => { if (open) { setF({ name: '', email: '', role: 'Nurse', dept: 'Cardiology' }); setErr('') } }, [open])
  const submit = async () => {
    if (!f.name.trim()) return setErr('Enter a full name')
    if (!/^\S+@\S+\.\S+$/.test(f.email)) return setErr('Enter a valid work email')
    const t = await run(f)
    onDone(t)
    onClose()
  }
  return (
    <Modal open={open} onClose={onClose} title="Invite a team member" subtitle="They'll receive a secure link valid for 72 hours and must enrol 2FA on first sign-in."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={pending} icon={<Mail className="size-4" />} onClick={submit}>Send invite</Button></>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Full name"><Input autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Ritu Lama" /></Field>
        <Field label="Work email"><Input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="name@meridian.health" /></Field>
        <Field label="Role"><Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{['Provider', 'Nurse', 'Concierge', 'Front desk', 'Billing', 'Practice admin'].map((r) => <option key={r}>{r}</option>)}</Select></Field>
        <Field label="Department"><Select value={f.dept} onChange={(e) => setF({ ...f, dept: e.target.value })}>{[...DEPARTMENTS, 'Care coordination', 'Administration', 'Finance', 'Reception'].map((d) => <option key={d}>{d}</option>)}</Select></Field>
      </div>
      <div className="mt-4 p-3.5 rounded-xl bg-stone-50 border border-line text-[13px] text-muted flex gap-2.5"><ShieldCheck className="size-4 text-brand shrink-0 mt-0.5" />Permissions follow the <span className="font-medium text-ink">{f.role}</span> role. You can fine-tune them under Roles & permissions.</div>
      {err && <p className="mt-3 text-[13px] text-rose-600">{err}</p>}
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Roles & permissions
// ---------------------------------------------------------------------------
function RolesTab() {
  const { data, loading, setData } = useAsync(() => adminApi.roles())
  const [dirty, setDirty] = useState(false)
  const [save, saving] = useAction((r: NonNullable<typeof data>) => adminApi.saveRoles(r), { success: 'Permissions updated — changes apply at next session refresh' })
  const toggle = (ri: number, p: PermissionId) => {
    if (!data) return
    setData(data.map((r, i) => (i === ri ? { ...r, perms: { ...r.perms, [p]: !r.perms[p] } } : r)))
    setDirty(true)
  }
  return (
    <Card className="animate-fade-up overflow-hidden">
      <CardHeader icon={<KeyRound />} title="Role-based access control" subtitle="Least-privilege by default. Every change is written to the immutable audit log." action={
        <div className="flex items-center gap-2">
          {dirty && <span className="text-[12.5px] text-amber-700 font-medium hidden sm:inline">Unsaved changes</span>}
          <Button size="sm" loading={saving} disabled={!dirty} onClick={async () => { if (data) { await save(data); setDirty(false) } }}>Save changes</Button>
        </div>
      } />
      {loading || !data ? <SkeletonRows rows={6} /> : (
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full text-sm min-w-[880px]">
            <thead>
              <tr className="border-y border-line bg-stone-50/60">
                <th className="text-left px-5 py-3 text-[12px] uppercase tracking-wide text-muted font-medium sticky left-0 bg-stone-50">Role</th>
                {PERMISSIONS.map((p) => <th key={p.id} className="px-3 py-3 text-center" title={p.hint}><div className="text-[12px] font-semibold text-ink/80 whitespace-nowrap">{p.label}</div><div className="text-[11px] text-muted font-normal whitespace-nowrap">{p.hint.split(',')[0]}</div></th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.map((r, ri) => (
                <tr key={r.role} className="hover:bg-stone-50/50">
                  <td className="px-5 py-3.5 sticky left-0 bg-surface">
                    <div className="font-medium flex items-center gap-2">{r.role}{r.system && <Badge className="!h-5 text-[10.5px]">System</Badge>}</div>
                    <div className="text-[12px] text-muted tabular-nums">{r.users} users</div>
                  </td>
                  {PERMISSIONS.map((p) => (
                    <td key={p.id} className="text-center px-3 py-3.5">
                      <button onClick={() => toggle(ri, p.id)} aria-label={`${r.role}: ${p.label}`} className={cn('size-7 rounded-lg inline-grid place-items-center transition cursor-pointer', r.perms[p.id] ? 'bg-brand text-white shadow-sm shadow-brand/30' : 'bg-surface ring-1 ring-inset ring-line hover:ring-brand-200 text-transparent')}>
                        <Check className="size-4" />
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="px-5 py-3.5 border-t border-line text-[12.5px] text-muted flex flex-wrap gap-x-6 gap-y-1">
        <span className="flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-emerald-600" /> Break-glass PHI access requires a reason and alerts the privacy officer</span>
        <span className="flex items-center gap-1.5"><Lock className="size-3.5" /> Export permission requires 2FA step-up</span>
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Signature
// ---------------------------------------------------------------------------
const DOC_TYPES: { id: string; label: string; hint: string }[] = [
  { id: 'prescriptions', label: 'e-Prescriptions', hint: 'Required by pharmacy regulation' },
  { id: 'soap', label: 'SOAP / encounter notes', hint: 'Locks the note after signing' },
  { id: 'referrals', label: 'Referral letters', hint: 'Shared via Health ID exchange' },
  { id: 'sickNotes', label: 'Medical certificates', hint: 'Fitness & sick-leave notes' },
  { id: 'labOrders', label: 'Lab & imaging orders', hint: 'Optional for internal labs' },
  { id: 'discharge', label: 'Discharge summaries', hint: 'Day-care & admissions' },
  { id: 'consent', label: 'Procedure consent forms', hint: 'Countersigned by patient' },
  { id: 'invoices', label: 'Invoices', hint: 'Finance-signed only' },
]

function SignatureTab() {
  const { data, loading, setData } = useAsync(() => adminApi.signatureSettings())
  const [mode, setMode] = useState<'typed' | 'drawn' | 'uploaded'>('typed')
  const [uploaded, setUploaded] = useState<string | null>(null)
  const [hasInk, setHasInk] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [save, saving] = useAction((d: NonNullable<typeof data>) => adminApi.saveSignature(d), { success: 'Signature settings saved' })

  useEffect(() => { if (data) setMode(data.style) }, [data?.style]) // eslint-disable-line react-hooks/exhaustive-deps

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * e.currentTarget.width, ((e.clientY - r.top) / r.height) * e.currentTarget.height] as const
  }
  const ctx = () => {
    const c = canvas.current?.getContext('2d')
    if (c) { c.lineWidth = 3; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = '#0b1d26' }
    return c
  }
  const clear = () => { const c = canvas.current; c?.getContext('2d')?.clearRect(0, 0, c.width, c.height); setHasInk(false) }
  const required = useMemo(() => (data ? Object.values(data.docs).filter(Boolean).length : 0), [data])

  if (loading || !data) return <div className="grid lg:grid-cols-2 gap-6"><Card><SkeletonRows rows={4} /></Card><Card><SkeletonRows rows={4} /></Card></div>

  return (
    <div className="grid lg:grid-cols-[1.1fr_1fr] gap-6 animate-fade-up">
      <Card>
        <CardHeader icon={<PenLine />} title="Your signature" subtitle="Applied to signed documents with a tamper-evident certificate (PAdES-B)." action={<Segmented value={mode} onChange={setMode} options={[{ id: 'typed', label: 'Type' }, { id: 'drawn', label: 'Draw' }, { id: 'uploaded', label: 'Upload' }]} />} />
        <div className="px-5 pb-5">
          <div className="relative rounded-2xl border border-line bg-[repeating-linear-gradient(0deg,transparent,transparent_31px,var(--color-line)_32px)] h-48 overflow-hidden">
            {mode === 'typed' && (
              <div className="absolute inset-0 grid place-items-center px-6">
                <input value={data.name} onChange={(e) => setData({ ...data, name: e.target.value })} className="w-full text-center bg-transparent outline-none text-[42px] text-ink" style={{ fontFamily: '"Brush Script MT", "Segoe Script", "Snell Roundhand", cursive' }} />
              </div>
            )}
            {mode === 'drawn' && (
              <>
                <canvas ref={canvas} width={1000} height={384} className="absolute inset-0 w-full h-full touch-none cursor-crosshair"
                  onPointerDown={(e) => { drawing.current = true; e.currentTarget.setPointerCapture(e.pointerId); const c = ctx(); const [x, y] = pos(e); c?.beginPath(); c?.moveTo(x, y) }}
                  onPointerMove={(e) => { if (!drawing.current) return; const c = ctx(); const [x, y] = pos(e); c?.lineTo(x, y); c?.stroke(); setHasInk(true) }}
                  onPointerUp={() => { drawing.current = false }} />
                {!hasInk && <div className="absolute inset-0 grid place-items-center pointer-events-none text-sm text-stone-400">Sign here with mouse, trackpad or stylus</div>}
                <button onClick={clear} className="absolute top-3 right-3 inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-surface border border-line text-[12.5px] text-muted hover:text-ink cursor-pointer"><Eraser className="size-3.5" /> Clear</button>
              </>
            )}
            {mode === 'uploaded' && (
              <div className="absolute inset-0 grid place-items-center">
                {uploaded ? <img src={uploaded} alt="Uploaded signature" className="max-h-36 object-contain" /> : (
                  <button onClick={() => fileRef.current?.click()} className="flex flex-col items-center gap-2 text-sm text-muted hover:text-ink cursor-pointer">
                    <span className="size-11 rounded-xl bg-brand-50 text-brand grid place-items-center"><Upload className="size-5" /></span>
                    Upload a PNG or JPG with a transparent or white background
                  </button>
                )}
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setUploaded(URL.createObjectURL(f)) }} />
              </div>
            )}
            <div className="absolute left-6 right-6 bottom-10 border-b border-dashed border-stone-300 pointer-events-none" />
            <span className="absolute left-6 bottom-4 text-[11px] text-stone-400 uppercase tracking-wider pointer-events-none">Signed electronically</span>
          </div>
          <div className="mt-4 flex items-center justify-between text-[12.5px] text-muted">
            <span className="flex items-center gap-1.5"><ShieldCheck className="size-4 text-emerald-600" /> Certificate: Meridian CA · valid to Mar 2027</span>
            {mode === 'uploaded' && uploaded && <button className="text-brand font-medium cursor-pointer" onClick={() => setUploaded(null)}>Replace</button>}
          </div>
          <div className="mt-5 pt-5 border-t border-line">
            <Toggle checked={data.pin} onChange={(v) => setData({ ...data, pin: v })} label="Require PIN or biometric to sign" description="Step-up authentication each time a document is signed." />
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader icon={<BadgeCheck />} title="Documents requiring signature" subtitle={`${required} of ${DOC_TYPES.length} document types are signature-gated`} />
        <div className="px-5 pb-2 divide-y divide-line">
          {DOC_TYPES.map((d) => (
            <div key={d.id} className="py-3">
              <Toggle checked={!!data.docs[d.id]} onChange={(v) => setData({ ...data, docs: { ...data.docs, [d.id]: v } })} label={d.label} description={d.hint} />
            </div>
          ))}
        </div>
        <div className="px-5 py-4 border-t border-line flex justify-end gap-2">
          <Button loading={saving} onClick={() => save({ ...data, style: mode })}>Save signature settings</Button>
        </div>
      </Card>
    </div>
  )
}
