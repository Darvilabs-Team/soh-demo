// Shared building blocks for the Settings & configuration hub.
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertTriangle, ArrowRight, Check, CheckCircle2, ClipboardCopy, Clock3, Eye, EyeOff, History, KeyRound, Loader2, Lock, ShieldAlert, Users, XCircle } from '../../../../components/icons'
import { Badge, Button, Card, Input, Modal, Skeleton, Textarea } from '../../../../components/ui'
import { useAsync, useBrand, useSession, useToast, ROLE_USER } from '../../../../lib/hooks'
import { ago, cn } from '../../../../lib/utils'
import {
  approvalReason, diffValues, fmtValue, getSection, saveSection, verifyReauth,
  type Change, type FormSection, type SectionMeta, type SectionState, type StepResult,
} from '../../../../lib/mock/settings'

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T

// ---------------------------------------------------------------------------
// Context — lets the hub know whether the open section has unsaved changes
// ---------------------------------------------------------------------------
export const SettingsCtx = createContext<{ setDirty: (d: boolean) => void }>({ setDirty: () => {} })

export function useActor() {
  const { role } = useSession()
  return ROLE_USER[role ?? 'admin']?.name ?? 'Anil Basnet'
}

/** Replace {{hospital.name}} / {{hospital.short}} with the live white-label brand. */
export function useBrandText() {
  const { brand } = useBrand()
  return (s: string) => s.replace(/\{\{hospital\.name\}\}/g, brand.name).replace(/\{\{hospital\.short\}\}/g, brand.short)
}

export type Errors = Record<string, string>

export function useSettingsForm<K extends FormSection>(key: K, validate?: (v: SectionState[K]) => Errors) {
  const { setDirty } = useContext(SettingsCtx)
  const toast = useToast()
  const actor = useActor()
  const { data, loading, setData } = useAsync(() => getSection(key), [key])
  const [draft, setDraft] = useState<SectionState[K] | null>(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => { if (data) setDraft(clone(data.value)) }, [data])
  const changes = useMemo<Change[]>(() => (data && draft ? diffValues(data.value, draft) : []), [data, draft])
  const errors = useMemo<Errors>(() => (draft && validate ? validate(draft) : {}), [draft]) // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = changes.length > 0
  useEffect(() => { setDirty(dirty) }, [dirty, setDirty])
  useEffect(() => () => setDirty(false), [setDirty])
  useEffect(() => {
    if (!dirty) return
    const h = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  const set = (fn: (d: SectionState[K]) => void) => setDraft((prev) => { if (!prev) return prev; const n = clone(prev); fn(n); return n })
  const discard = () => { if (data) setDraft(clone(data.value)) }

  const save = async (reason: string) => {
    if (!draft) return
    setSaving(true)
    try {
      const r = await saveSection(key, draft, reason, actor)
      setData({ value: r.value, meta: r.meta })
      if (r.version.status === 'pending') toast.info(`v${r.version.number} submitted — a second administrator must approve before it takes effect`)
      else toast.success(`Saved as configuration v${r.version.number}`)
      return r.version
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save settings')
    } finally { setSaving(false) }
  }

  /** Immediate operational change (connector toggle, kill switch…) — applied and versioned at once, keeping any unsaved draft edits. */
  const commit = async (mutate: (d: SectionState[K]) => void, reason: string, success: string) => {
    if (!data) return
    const next = clone(data.value)
    mutate(next)
    try {
      const r = await saveSection(key, next, reason, actor, { immediate: true })
      setData({ value: r.value, meta: r.meta })
      setDraft((d) => { const n = clone(d ?? r.value); mutate(n); return n })
      toast.success(`${success} · v${r.version.number}`)
      return true
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not apply change')
      return false
    }
  }

  /** Reflect a change the server already made (token rotation, sync) without marking the form dirty. */
  const applyServer = (mutate: (d: SectionState[K]) => void) => {
    setData((prev) => { if (!prev) return prev; const n = clone(prev.value); mutate(n); return { ...prev, value: n } })
    setDraft((prev) => { if (!prev) return prev; const n = clone(prev); mutate(n); return n })
  }

  return { key, base: data?.value, applyServer, meta: data?.meta, draft, loading: loading || !draft, set, discard, save, commit, saving, changes, errors, dirty, actor }
}
export type SettingsForm<K extends FormSection> = ReturnType<typeof useSettingsForm<K>>

// ---------------------------------------------------------------------------
// Section shell: header, pending banner, save bar + review modal
// ---------------------------------------------------------------------------
export function SectionShell<K extends FormSection>({ form, title, subtitle, icon, actions, children, noSave }: { form: SettingsForm<K>; title: string; subtitle: ReactNode; icon: ReactNode; actions?: ReactNode; children: (d: SectionState[K]) => ReactNode; noSave?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-5">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="size-11 shrink-0 rounded-2xl bg-brand-50 text-brand grid place-items-center [&>svg]:size-5">{icon}</div>
          <div className="min-w-0">
            <h2 className="text-[22px] font-semibold tracking-tight leading-tight">{title}</h2>
            <p className="text-sm text-muted mt-1 max-w-2xl">{subtitle}</p>
            <MetaLine meta={form.meta} section={form.key} />
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>
      {form.meta && form.meta.pending > 0 && (
        <Link to={`?section=history&status=pending&filter=${form.key}`} className="mb-5 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13.5px] text-amber-900 hover:bg-amber-100/70 transition animate-fade-up">
          <Users className="size-4 shrink-0" />
          <span className="flex-1"><b>{form.meta.pending} change{form.meta.pending > 1 ? 's' : ''} awaiting second-admin approval</b> in this section. Values below show what is live now.</span>
          <span className="font-medium whitespace-nowrap hidden sm:inline">Review <ArrowRight className="inline size-3.5" /></span>
        </Link>
      )}
      {form.loading || !form.draft ? <SectionSkeleton /> : <div className="space-y-5 animate-fade-up">{children(form.draft)}</div>}
      {!noSave && <SaveBar form={form} />}
    </div>
  )
}

function MetaLine({ meta, section }: { meta?: SectionMeta; section: string }) {
  if (!meta) return <Skeleton className="h-3.5 w-64 mt-2.5" />
  const v = meta.last
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted">
      {v ? (
        <>
          <span><span className="font-mono text-[11.5px] px-1.5 py-0.5 rounded-md bg-stone-100 text-ink/70 mr-1.5">v{v.number}</span>Last changed by <b className="font-medium text-ink/80">{v.author}</b> · {ago(v.at)}</span>
        </>
      ) : <span>No changes recorded yet</span>}
      <Link to={`?section=history&filter=${section}`} className="inline-flex items-center gap-1 text-brand font-medium hover:underline"><History className="size-3.5" /> History</Link>
    </div>
  )
}

export function SectionSkeleton() {
  return (
    <div className="space-y-5">
      {[0, 1, 2].map((i) => (
        <Card key={i} className="p-5 md:p-6 space-y-4">
          <Skeleton className="h-4 w-48" /><Skeleton className="h-3 w-80 max-w-full" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2"><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
        </Card>
      ))}
    </div>
  )
}

function SaveBar<K extends FormSection>({ form }: { form: SettingsForm<K> }) {
  const [review, setReview] = useState(false)
  const toast = useToast()
  const errCount = Object.keys(form.errors).length
  if (!form.dirty) return null
  return (
    <>
      <div className="sticky bottom-3 z-20 mt-6 animate-fade-up">
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-panel text-white pl-4 pr-2 py-2 shadow-pop ring-1 ring-white/10">
          <span className="size-2 rounded-full bg-amber-400 shrink-0" />
          <span className="text-[13.5px] flex-1 min-w-[150px]">
            <b className="font-semibold">{form.changes.length} unsaved change{form.changes.length > 1 ? 's' : ''}</b>
            {errCount > 0 && <span className="text-rose-300"> · {errCount} to fix</span>}
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <Button size="sm" variant="ghost" className="text-white/75 hover:text-white hover:bg-white/10" onClick={form.discard}>Discard</Button>
            <Button size="sm" onClick={() => { if (errCount) { toast.error(`Fix ${errCount} validation error${errCount > 1 ? 's' : ''} before saving`); document.querySelector('[data-invalid="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return } setReview(true) }}>Save changes</Button>
          </div>
        </div>
      </div>
      <ReviewModal open={review} onClose={() => setReview(false)} form={form} />
    </>
  )
}

function ReviewModal<K extends FormSection>({ open, onClose, form }: { open: boolean; onClose: () => void; form: SettingsForm<K> }) {
  const [reason, setReason] = useState('')
  useEffect(() => { if (open) setReason('') }, [open])
  const flagged = form.changes.map((c) => approvalReason(form.key, c))
  const needsApproval = flagged.some(Boolean)
  const valid = reason.trim().length >= 8
  return (
    <Modal open={open} onClose={onClose} size="lg" title="Review changes" subtitle="Every configuration change is versioned, attributed to you and can be reverted from Change history."
      footer={<>
        <Button variant="secondary" onClick={onClose}>Back to editing</Button>
        <Button loading={form.saving} disabled={!valid} icon={needsApproval ? <Users className="size-4" /> : <Check className="size-4" />} onClick={async () => { const v = await form.save(reason.trim()); if (v) onClose() }}>
          {needsApproval ? 'Submit for approval' : 'Save & apply'}
        </Button>
      </>}>
      <div className="rounded-2xl border border-line divide-y divide-line max-h-[38vh] overflow-y-auto scroll-thin">
        {form.changes.map((c, i) => <ChangeRow key={c.path} c={c} flag={flagged[i]} />)}
      </div>
      {needsApproval && (
        <div className="mt-4 flex gap-3 rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-[13px] text-amber-900">
          <ShieldAlert className="size-4.5 shrink-0 mt-0.5" />
          <p><b>Four-eyes approval required.</b> Flagged changes stay inactive until another administrator (Information Security Officer or CMIO) approves them. Unflagged changes in this save are held with them so the version applies as one unit.</p>
        </div>
      )}
      <label className="block mt-4">
        <span className="block text-[13px] font-medium text-ink/80 mb-1.5">Reason for change <span className="text-rose-600">*</span></span>
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Audit finding IA-07 — shorter idle timeout on shared ward workstations" className="min-h-[76px]" />
        <span className="block text-[12px] text-muted mt-1">Recorded in the audit trail with your name, time and IP. At least 8 characters.</span>
      </label>
    </Modal>
  )
}

export function ChangeRow({ c, flag }: { c: Change; flag?: string | null }) {
  return (
    <div className="px-4 py-3 text-[13px]">
      <div className="flex items-start justify-between gap-3">
        <span className="font-medium text-ink/85 break-words min-w-0">{c.label}</span>
        {flag && <Badge tone="warning" className="shrink-0">{flag}</Badge>}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[12px]">
        <span className="px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-700 line-through decoration-rose-300 break-all">{fmtValue(c.before)}</span>
        <ArrowRight className="size-3.5 text-muted shrink-0" />
        <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 break-all">{fmtValue(c.after)}</span>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Layout primitives
// ---------------------------------------------------------------------------
export function Panel({ id, title, hint, action, children, className, badge, template }: { id?: string; title: ReactNode; hint?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; badge?: ReactNode; template?: 'locked' | 'override' }) {
  const [params] = useSearchParams()
  const ref = useRef<HTMLDivElement>(null)
  const [flash, setFlash] = useState(false)
  const focus = params.get('focus')
  useEffect(() => {
    if (!id || focus !== id) return
    const t = setTimeout(() => { ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); setFlash(true) }, 150)
    const t2 = setTimeout(() => setFlash(false), 2400)
    return () => { clearTimeout(t); clearTimeout(t2) }
  }, [id, focus])
  return (
    <Card className={cn('p-5 md:p-6 scroll-mt-24 transition-shadow duration-500', flash && 'ring-4 ring-brand/25', className)}>
      <div ref={ref} id={id} className="scroll-mt-24" />
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-5">
        <div className="min-w-0">
          <h3 className="font-semibold text-[15.5px] tracking-tight flex flex-wrap items-center gap-2">{title}{badge}</h3>
          {hint && <p className="text-[13px] text-muted mt-1 max-w-2xl">{hint}</p>}
          {template && <TemplateNote locked={template === 'locked'} />}
        </div>
        {action && <fieldset disabled={template === 'locked'} className="flex flex-wrap items-center gap-2 shrink-0 min-w-0">{action}</fieldset>}
      </div>
      {template === 'locked' ? <fieldset disabled className="min-w-0 [&_button]:cursor-not-allowed">{children}</fieldset> : children}
    </Card>
  )
}

/** Label + help on the left, control on the right (stacks on mobile). */
export function Row({ label, help, children, error, className }: { label: ReactNode; help?: ReactNode; children: ReactNode; error?: string; className?: string }) {
  return (
    <div data-invalid={error ? 'true' : undefined} className={cn('grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,320px)] gap-2 md:gap-6 py-3.5 border-t border-line first:border-t-0 first:pt-0 last:pb-0', className)}>
      <div className="min-w-0">
        <div className="text-[13.5px] font-medium text-ink">{label}</div>
        {help && <div className="text-[12.5px] text-muted mt-0.5 leading-relaxed">{help}</div>}
      </div>
      <div className="min-w-0 md:justify-self-end w-full">
        {children}
        {error && <FieldError>{error}</FieldError>}
      </div>
    </div>
  )
}
export const FieldError = ({ children }: { children: ReactNode }) => <p className="mt-1.5 text-[12px] text-rose-600 flex items-center gap-1"><AlertTriangle className="size-3.5 shrink-0" />{children}</p>

export function NumberInput({ value, onChange, min, max, step = 1, suffix, prefix, className, invalid }: { value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; suffix?: string; prefix?: string; className?: string; invalid?: boolean }) {
  return (
    <div className={cn('flex items-center h-10 rounded-xl border bg-surface transition focus-within:ring-4 focus-within:ring-brand/10', invalid ? 'border-rose-400 focus-within:border-rose-500' : 'border-line focus-within:border-brand', className)}>
      {prefix && <span className="pl-3 text-[13px] text-muted whitespace-nowrap">{prefix}</span>}
      <input type="number" inputMode="decimal" value={Number.isFinite(value) ? value : ''} min={min} max={max} step={step} onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))} className="flex-1 min-w-0 h-full px-3 bg-transparent text-sm tabular-nums outline-none" />
      {suffix && <span className="pr-3 text-[13px] text-muted whitespace-nowrap">{suffix}</span>}
    </div>
  )
}

export function Chips<T extends string>({ options, value, onChange }: { options: { id: T; label: ReactNode }[]; value: T[]; onChange: (v: T[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o.id)
        return (
          <button key={o.id} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== o.id) : [...value, o.id])}
            className={cn('h-8 px-3 rounded-lg text-[13px] font-medium border transition cursor-pointer inline-flex items-center gap-1.5', on ? 'bg-brand-50 border-brand-200 text-brand-700' : 'bg-surface border-line text-ink/65 hover:border-stone-300')}>
            {on && <Check className="size-3.5" />}{o.label}
          </button>
        )
      })}
    </div>
  )
}

export function CopyField({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  const toast = useToast()
  const [copied, setCopied] = useState(false)
  return (
    <div className="min-w-0">
      <div className="text-[12px] font-medium text-muted mb-1">{label}</div>
      <div className="flex items-center gap-2 h-10 rounded-xl border border-line bg-stone-50 pl-3 pr-1">
        <span className={cn('flex-1 min-w-0 truncate text-[13px] text-ink/85', mono && 'font-mono text-[12.5px]')} title={value}>{value}</span>
        <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(value) } catch { /* clipboard blocked */ } setCopied(true); toast.success(`${label} copied`); setTimeout(() => setCopied(false), 1500) }}
          className="h-8 px-2.5 rounded-lg text-[12.5px] font-medium text-ink/70 hover:bg-surface hover:text-ink border border-transparent hover:border-line inline-flex items-center gap-1.5 cursor-pointer shrink-0">
          {copied ? <Check className="size-3.5 text-emerald-600" /> : <ClipboardCopy className="size-3.5" />}{copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </div>
  )
}

const mask = (v: string) => (v.length <= 6 ? '••••••' : `${'•'.repeat(Math.min(16, v.length - 4))}${v.slice(-4)}`)

/** Masked credential — reveal requires a fresh authenticator code. */
export function SecretValue({ value, label }: { value: string; label: string }) {
  const [shown, setShown] = useState(false)
  const [auth, setAuth] = useState(false)
  const reauthed = useReauthState()
  useEffect(() => { if (!shown) return; const t = setTimeout(() => setShown(false), 30000); return () => clearTimeout(t) }, [shown])
  return (
    <div className="flex items-center gap-2 min-w-0">
      <span className="font-mono text-[12.5px] text-ink/80 truncate min-w-0" title={shown ? value : 'Hidden'}>{shown ? value : mask(value)}</span>
      <button type="button" aria-label={shown ? `Hide ${label}` : `Reveal ${label}`} onClick={() => { if (shown) setShown(false); else if (reauthed.ok) setShown(true); else setAuth(true) }} className="shrink-0 size-7 grid place-items-center rounded-lg text-muted hover:text-ink hover:bg-stone-100 cursor-pointer">
        {shown ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
      </button>
      <ReauthModal open={auth} onClose={() => setAuth(false)} purpose={`reveal the ${label.toLowerCase()}`} onOk={() => { reauthed.mark(); setShown(true) }} />
    </div>
  )
}

// Re-auth is remembered for 5 minutes across the hub.
let reauthUntil = 0
function useReauthState() { return { ok: Date.now() < reauthUntil, mark: () => { reauthUntil = Date.now() + 5 * 60000 } } }

export function ReauthModal({ open, onClose, purpose, onOk }: { open: boolean; onClose: () => void; purpose: string; onOk: () => void }) {
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const actor = useActor()
  useEffect(() => { if (open) { setCode(''); setErr('') } }, [open])
  const submit = async () => {
    setBusy(true); setErr('')
    try { await verifyReauth(code); onOk(); onClose() } catch (e) { setErr(e instanceof Error ? e.message : 'Verification failed') } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Confirm it's you" subtitle={`Re-authentication is required to ${purpose}. Access is logged.`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={code.length !== 6} icon={<KeyRound className="size-4" />} onClick={submit}>Verify</Button></>}>
      <div className="flex items-center gap-3 rounded-2xl bg-stone-50 border border-line p-3 mb-4 text-[13px]">
        <Lock className="size-4 text-brand shrink-0" /><span>Signed in as <b>{actor}</b> · Microsoft Authenticator</span>
      </div>
      <label className="block">
        <span className="block text-[13px] font-medium text-ink/80 mb-1.5">6-digit authenticator code</span>
        <Input autoFocus inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => { if (e.key === 'Enter' && code.length === 6) submit() }} placeholder="••••••" className="font-mono tracking-[0.4em] text-center text-base" />
      </label>
      {err && <FieldError>{err}</FieldError>}
      <p className="text-[12px] text-muted mt-3">Revealed values hide again after 30 seconds. For this demo any 6 digits verify.</p>
    </Modal>
  )
}

/** Typed confirmation for risky actions. */
export function TypedConfirm({ open, onClose, title, body, phrase, confirmLabel, onConfirm, danger = true, withReason = true }: { open: boolean; onClose: () => void; title: string; body: ReactNode; phrase: string; confirmLabel: string; onConfirm: (reason: string) => Promise<unknown>; danger?: boolean; withReason?: boolean }) {
  const [typed, setTyped] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) { setTyped(''); setReason('') } }, [open])
  const ok = typed.trim() === phrase && (!withReason || reason.trim().length >= 8)
  return (
    <Modal open={open} onClose={onClose} size="sm" title={title}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} disabled={!ok} loading={busy} onClick={async () => { setBusy(true); try { await onConfirm(reason.trim()); onClose() } finally { setBusy(false) } }}>{confirmLabel}</Button></>}>
      <div className="text-[13.5px] text-ink/80 leading-relaxed">{body}</div>
      {withReason && (
        <label className="block mt-4">
          <span className="block text-[13px] font-medium text-ink/80 mb-1.5">Reason (audit trail)</span>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-[64px]" placeholder="Why is this needed?" />
        </label>
      )}
      <label className="block mt-4">
        <span className="block text-[13px] font-medium text-ink/80 mb-1.5">Type <span className="font-mono px-1.5 py-0.5 rounded bg-stone-100 text-rose-700">{phrase}</span> to confirm</span>
        <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} className="font-mono" />
      </label>
    </Modal>
  )
}

/** A control that is fixed on, with the reason. */
export function LockedOn({ label, description, why }: { label: ReactNode; description: ReactNode; why: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-2xl border border-line bg-stone-50/70 p-4">
      <div className="min-w-0">
        <div className="text-sm font-medium flex flex-wrap items-center gap-2">{label}<Badge tone="dark"><Lock className="size-3" /> Locked on</Badge></div>
        <p className="text-[13px] text-muted mt-1">{description}</p>
        <p className="text-[12.5px] text-ink/70 mt-2 flex gap-1.5"><ShieldAlert className="size-3.5 mt-0.5 shrink-0 text-brand" /><span>{why}</span></p>
      </div>
      <span role="switch" aria-checked="true" aria-disabled="true" className="relative shrink-0 h-6 w-11 rounded-full bg-brand/60 cursor-not-allowed" title="Cannot be turned off">
        <span className="absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow translate-x-5 grid place-items-center"><Lock className="size-2.5 text-brand" /></span>
      </span>
    </div>
  )
}

export function ManagedElsewhere({ to, title, detail }: { to: string; title: string; detail: string }) {
  return (
    <Link to={to} className="group flex items-center gap-3 rounded-2xl border border-dashed border-line bg-surface/60 px-4 py-3 hover:border-brand-200 hover:bg-brand-50/40 transition">
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-medium">{title}</div>
        <div className="text-[12.5px] text-muted">{detail}</div>
      </div>
      <span className="text-[12.5px] font-medium text-brand whitespace-nowrap inline-flex items-center gap-1">Open <ArrowRight className="size-3.5 group-hover:translate-x-0.5 transition" /></span>
    </Link>
  )
}

export function StepList({ steps, running, total = 5 }: { steps: StepResult[] | null; running: boolean; total?: number }) {
  if (!steps && !running) return null
  return (
    <ol className="rounded-2xl border border-line divide-y divide-line overflow-hidden">
      {running && !steps && Array.from({ length: total }).map((_, i) => (
        <li key={i} className="flex items-center gap-3 px-4 py-3">
          {i === 0 ? <Loader2 className="size-4 animate-spin text-brand" /> : <Clock3 className="size-4 text-stone-300" />}
          <Skeleton className="h-3 w-40" />
        </li>
      ))}
      {steps?.map((s, i) => (
        <li key={i} className={cn('flex items-start gap-3 px-4 py-3 animate-fade-up', !s.ok && 'bg-rose-50/60')} style={{ animationDelay: `${i * 70}ms` }}>
          {s.ok ? <CheckCircle2 className="size-4 text-emerald-600 mt-0.5 shrink-0" /> : <XCircle className="size-4 text-rose-600 mt-0.5 shrink-0" />}
          <div className="flex-1 min-w-0">
            <div className="text-[13.5px] font-medium">{s.label}</div>
            <div className={cn('text-[12.5px] break-words', s.ok ? 'text-muted' : 'text-rose-700')}>{s.detail}</div>
          </div>
          <span className="text-[11.5px] tabular-nums text-muted shrink-0">{s.ms >= 1000 ? `${(s.ms / 1000).toFixed(1)} s` : `${s.ms} ms`}</span>
        </li>
      ))}
    </ol>
  )
}

export const validTime = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)
export const inRange = (n: number, lo: number, hi: number) => Number.isFinite(n) && n >= lo && n <= hi

/** Operator (Second Option Health) configuration-template provenance, as seen by the hospital admin. */
export const OPERATOR_TEMPLATE = 'Second Option Health template v3.2'
export function TemplateNote({ locked, className }: { locked?: boolean; className?: string }) {
  return (
    <p className={cn('mt-1.5 inline-flex flex-wrap items-center gap-1.5 text-[12px]', locked ? 'text-ink/70' : 'text-muted', className)} title={locked ? 'Your platform operator has locked this setting for all hospitals on this template. Contact them to request an exception.' : 'Default comes from the operator template; this hospital may override it. Overrides are versioned here.'}>
      {locked ? <Lock className="size-3 text-ink/70" /> : <span className="size-1.5 rounded-full bg-brand/60" />}
      Set by {OPERATOR_TEMPLATE} · {locked ? <b className="font-medium">locked</b> : 'local override allowed'}
    </p>
  )
}
