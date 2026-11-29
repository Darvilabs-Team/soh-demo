import { useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Download, FileCode2, KeyRound, MonitorSmartphone, Plus, RefreshCw, RotateCw, Trash2, Upload, Wifi } from '../../../../components/icons'
import { Badge, Button, Checkbox, Input, Modal, Segmented, Select, Table, Td, Toggle } from '../../../../components/ui'
import { useBrand, useToast } from '../../../../lib/hooks'
import { ago, cn, fmtDate } from '../../../../lib/utils'
import { rotateScimToken, runScimSync, testSso, type Identity, type StepResult } from '../../../../lib/mock/settings'
import { Chips, CopyField, FieldError, ManagedElsewhere, NumberInput, Panel, Row, SecretValue, SectionShell, StepList, TypedConfirm, inRange, useSettingsForm, type Errors } from './kit'

const CURRENT_IP = '103.69.124.57'
const COUNTRIES = [
  { id: 'NP', label: 'Nepal' }, { id: 'IN', label: 'India' }, { id: 'BD', label: 'Bangladesh' }, { id: 'BT', label: 'Bhutan' }, { id: 'AE', label: 'UAE' },
  { id: 'QA', label: 'Qatar' }, { id: 'GB', label: 'United Kingdom' }, { id: 'US', label: 'United States' }, { id: 'AU', label: 'Australia' }, { id: 'MY', label: 'Malaysia' },
]

export function parseCidr(s: string): { ok: true; base: number; bits: number } | { ok: false; msg: string } {
  const m = s.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/)
  if (!m) return { ok: false, msg: 'Use IPv4 CIDR notation, e.g. 203.0.113.0/24' }
  const oct = m.slice(1, 5).map(Number)
  const bits = Number(m[5])
  if (oct.some((o) => o > 255)) return { ok: false, msg: 'Each octet must be 0–255' }
  if (bits > 32) return { ok: false, msg: 'Prefix length must be 0–32' }
  if (bits < 8) return { ok: false, msg: 'Prefixes wider than /8 are not allowed' }
  const ip = ((oct[0] << 24) >>> 0) + (oct[1] << 16) + (oct[2] << 8) + oct[3]
  const maskN = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0
  if (((ip & maskN) >>> 0) !== ip) {
    const n = (ip & maskN) >>> 0
    return { ok: false, msg: `Host bits are set — did you mean ${[n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255].join('.')}/${bits}?` }
  }
  return { ok: true, base: ip, bits }
}
function ipIn(ip: string, cidr: string) {
  const p = parseCidr(cidr)
  if (!p.ok) return false
  const o = ip.split('.').map(Number)
  const n = (((o[0] << 24) >>> 0) + (o[1] << 16) + (o[2] << 8) + o[3]) >>> 0
  const maskN = p.bits === 0 ? 0 : (0xffffffff << (32 - p.bits)) >>> 0
  return ((n & maskN) >>> 0) === p.base
}

function validate(d: Identity): Errors {
  const e: Errors = {}
  if (d.sso.enabled) {
    if (d.sso.protocol === 'saml' && !/^https:\/\/\S+$/.test(d.sso.idpSsoUrl)) e['sso.idpSsoUrl'] = 'IdP sign-on URL must be an https:// URL'
    if (d.sso.protocol === 'saml' && !d.sso.idpEntityId.trim()) e['sso.idpEntityId'] = 'IdP entity ID is required'
    if (d.sso.protocol === 'oidc' && !/^https:\/\/\S+$/.test(d.sso.oidcIssuer)) e['sso.oidcIssuer'] = 'Issuer must be an https:// URL'
    if (d.sso.protocol === 'oidc' && !d.sso.oidcClientId.trim()) e['sso.oidcClientId'] = 'Client ID is required'
  }
  d.sso.attributes.forEach((a) => { if (a.required && !a.claim.trim()) e[`attr.${a.id}`] = `${a.label} is required — enter the claim name` })
  d.mfa.roles.forEach((r) => { if (r.required && !r.totp && !r.passkey && !r.sms) e[`mfa.${r.id}`] = `${r.label}: choose at least one method` })
  if (!inRange(d.mfa.rememberDays, 0, 30)) e['mfa.rememberDays'] = '0–30 days'
  if (!inRange(d.password.minLength, 8, 64)) e['password.minLength'] = 'Minimum length must be between 8 and 64'
  if (!inRange(d.password.rotationDays, 0, 365)) e['password.rotationDays'] = '0 (never) to 365 days'
  if (!inRange(d.password.history, 0, 24)) e['password.history'] = '0–24 previous passwords'
  if (!inRange(d.password.lockoutThreshold, 3, 20)) e['password.lockoutThreshold'] = '3–20 attempts'
  if (!inRange(d.password.lockoutMinutes, 1, 1440)) e['password.lockoutMinutes'] = '1–1440 minutes'
  if (![d.password.upper, d.password.lower, d.password.number, d.password.symbol].some(Boolean)) e['password.complexity'] = 'Require at least one character class'
  d.sessions.roles.forEach((r) => {
    if (!inRange(r.idleMinutes, 1, 240)) e[`sess.${r.id}.idle`] = 'Idle timeout 1–240 min'
    if (!inRange(r.absoluteHours, 1, 2160)) e[`sess.${r.id}.abs`] = 'Lifetime 1–2160 h'
  })
  if (!inRange(d.sessions.sharedWorkstationMinutes, 1, 30)) e['sessions.shared'] = '1–30 minutes'
  if (!inRange(d.sessions.concurrent, 1, 10)) e['sessions.concurrent'] = '1–10 sessions'
  d.network.cidrs.forEach((c) => { const p = parseCidr(c.cidr); if (!p.ok) e[`cidr.${c.id}`] = p.msg })
  const dup = d.network.cidrs.map((c) => c.cidr.trim()).find((c, i, a) => a.indexOf(c) !== i)
  if (dup) e['cidr.dup'] = `${dup} is listed twice`
  if (d.network.allowlistEnabled && !d.network.cidrs.some((c) => ipIn(CURRENT_IP, c.cidr))) e['network.lockout'] = `Your current IP ${CURRENT_IP} is not in the allowlist — saving would lock you out`
  if (d.network.geoMode === 'allow' && !d.network.countries.length) e['network.countries'] = 'Select at least one country'
  return e
}

export default function IdentitySection() {
  const form = useSettingsForm('identity', validate)
  const { brand } = useBrand()
  const toast = useToast()
  const [testing, setTesting] = useState(false)
  const [steps, setSteps] = useState<StepResult[] | null>(null)
  const [rotate, setRotate] = useState(false)
  const [newToken, setNewToken] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [revoke, setRevoke] = useState<Identity['devices'][number] | null>(null)
  const [cidrDraft, setCidrDraft] = useState({ cidr: '', label: '' })
  const [cidrErr, setCidrErr] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const e = form.errors
  const set = form.set
  const spBase = `https://${brand.domain}`

  return (
    <SectionShell form={form} icon={<KeyRound />} title="Identity & access" subtitle="How staff and patients sign in: single sign-on, provisioning, MFA, password and session policy, network restrictions and trusted devices.">
      {(d) => {
        const certDays = Math.round((new Date(d.sso.certExpiry).getTime() - Date.now()) / 86400000)
        return (
          <>
            <Panel id="sso" title="Single sign-on" hint="Staff sign in with your hospital identity provider. Patients continue to use phone OTP or passkeys."
              badge={d.sso.enabled ? <Badge tone="success" dot>Active</Badge> : <Badge>Off</Badge>}
              action={<Toggle checked={d.sso.enabled} onChange={(v) => set((x) => { x.sso.enabled = v })} />}>
              <div className={cn('space-y-5', !d.sso.enabled && 'opacity-50 pointer-events-none')}>
                <div className="flex flex-col md:flex-row md:items-center gap-3 justify-between">
                  <Segmented value={d.sso.protocol} onChange={(v) => set((x) => { x.sso.protocol = v })} options={[{ id: 'saml', label: 'SAML 2.0' }, { id: 'oidc', label: 'OpenID Connect' }]} />
                  <div className="grid grid-cols-3 gap-2">
                    {([['azure', 'Entra ID', 'Azure AD'], ['okta', 'Okta', 'Workforce'], ['google', 'Google', 'Workspace']] as const).map(([id, n, sub]) => (
                      <button key={id} type="button" onClick={() => set((x) => { x.sso.provider = id })} className={cn('rounded-xl border px-3 py-2 text-left transition cursor-pointer', d.sso.provider === id ? 'border-brand bg-brand-50/60 ring-2 ring-brand/15' : 'border-line hover:border-stone-300')}>
                        <div className="text-[13px] font-semibold leading-tight">{n}</div><div className="text-[11.5px] text-muted">{sub}</div>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rounded-2xl bg-stone-50 border border-line p-4">
                  <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-3">Give these to your identity provider</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {d.sso.protocol === 'saml' ? (
                      <>
                        <CopyField label="Entity ID (Audience URI)" value={`${spBase}/saml/metadata`} />
                        <CopyField label="ACS URL (Reply URL)" value={`${spBase}/saml/acs`} />
                        <CopyField label="Single logout URL" value={`${spBase}/saml/slo`} />
                        <CopyField label="NameID format" value="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress" />
                      </>
                    ) : (
                      <>
                        <CopyField label="Redirect URI" value={`${spBase}/oidc/callback`} />
                        <CopyField label="Post-logout redirect URI" value={`${spBase}/signed-out`} />
                        <CopyField label="Scopes" value="openid profile email offline_access" />
                        <CopyField label="Grant type" value="authorization_code + PKCE (S256)" />
                      </>
                    )}
                  </div>
                  {d.sso.protocol === 'saml' && (
                    <Button size="sm" variant="secondary" className="mt-3" icon={<Download className="size-3.5" />} onClick={() => {
                      const xml = `<?xml version="1.0"?>\n<md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${spBase}/saml/metadata">\n  <md:SPSSODescriptor AuthnRequestsSigned="true" WantAssertionsSigned="true" protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">\n    <md:NameIDFormat>urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress</md:NameIDFormat>\n    <md:AssertionConsumerService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" Location="${spBase}/saml/acs" index="0"/>\n  </md:SPSSODescriptor>\n</md:EntityDescriptor>\n`
                      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([xml], { type: 'application/xml' })); a.download = 'sp-metadata.xml'; a.click(); URL.revokeObjectURL(a.href)
                    }}>Download SP metadata</Button>
                  )}
                </div>
                {d.sso.protocol === 'saml' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">IdP entity ID</span><Input value={d.sso.idpEntityId} onChange={(ev) => set((x) => { x.sso.idpEntityId = ev.target.value })} className="font-mono text-[12.5px]" />{e['sso.idpEntityId'] && <FieldError>{e['sso.idpEntityId']}</FieldError>}</label>
                    <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">IdP sign-on URL</span><Input value={d.sso.idpSsoUrl} onChange={(ev) => set((x) => { x.sso.idpSsoUrl = ev.target.value })} className="font-mono text-[12.5px]" />{e['sso.idpSsoUrl'] && <FieldError>{e['sso.idpSsoUrl']}</FieldError>}</label>
                    <div className="rounded-2xl border border-line p-4 flex items-start gap-3">
                      <FileCode2 className="size-5 text-brand shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-medium truncate">{d.sso.metadataFile}</div>
                        <div className="text-[12.5px] text-muted">Uploaded {fmtDate(d.sso.metadataUploaded)} · signed, schema-valid</div>
                      </div>
                      <input ref={fileRef} type="file" accept=".xml,application/xml,text/xml" className="hidden" onChange={(ev) => {
                        const f = ev.target.files?.[0]; if (!f) return
                        if (!/\.xml$/i.test(f.name)) { toast.error('IdP metadata must be an .xml file'); return }
                        set((x) => { x.sso.metadataFile = f.name; x.sso.metadataUploaded = new Date().toISOString(); x.sso.certExpiry = new Date(Date.now() + 3 * 365 * 86400000).toISOString() })
                        toast.success(`${f.name} parsed — certificate valid for 3 years`); ev.target.value = ''
                      }} />
                      <Button size="sm" variant="secondary" icon={<Upload className="size-3.5" />} onClick={() => fileRef.current?.click()}>Replace</Button>
                    </div>
                    <div className={cn('rounded-2xl border p-4 flex items-start gap-3', certDays < 60 ? 'border-amber-200 bg-amber-50/70' : 'border-line')}>
                      {certDays < 60 ? <AlertTriangle className="size-5 text-amber-600 shrink-0 mt-0.5" /> : <CheckCircle2 className="size-5 text-emerald-600 shrink-0 mt-0.5" />}
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-medium">Signing certificate {certDays < 60 ? `expires in ${certDays} days` : 'valid'}</div>
                        <div className="text-[12.5px] text-muted break-words">{d.sso.certSubject} · expires {fmtDate(d.sso.certExpiry)}</div>
                        {certDays < 60 && <div className="text-[12.5px] text-amber-800 mt-1">Ask your IdP admin to roll over the certificate, then upload the new metadata. Admins get reminders at 30, 14 and 3 days.</div>}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">Issuer URL</span><Input value={d.sso.oidcIssuer} onChange={(ev) => set((x) => { x.sso.oidcIssuer = ev.target.value })} className="font-mono text-[12.5px]" />{e['sso.oidcIssuer'] && <FieldError>{e['sso.oidcIssuer']}</FieldError>}</label>
                    <label className="block"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">Client ID</span><Input value={d.sso.oidcClientId} onChange={(ev) => set((x) => { x.sso.oidcClientId = ev.target.value })} className="font-mono text-[12.5px]" />{e['sso.oidcClientId'] && <FieldError>{e['sso.oidcClientId']}</FieldError>}</label>
                    <div className="md:col-span-2 rounded-2xl border border-line px-4 py-3 flex flex-wrap items-center gap-3 justify-between">
                      <div className="min-w-0"><div className="text-[12px] font-medium text-muted">Client secret</div><SecretValue label="Client secret" value="Zq8~vN2.kT5wR9xL1mB7cH4pJ0sD6fG3" /></div>
                      <span className="text-[12.5px] text-muted">Expires {fmtDate(new Date(Date.now() + 210 * 86400000).toISOString())}</span>
                    </div>
                  </div>
                )}
                <div className="grid gap-4">
                  <Toggle checked={d.sso.enforce} onChange={(v) => set((x) => { x.sso.enforce = v })} label="Require SSO for all staff" description="Password sign-in is disabled for staff accounts. Turning this off needs a second admin's approval." />
                  <Toggle checked={d.sso.breakGlass} onChange={(v) => set((x) => { x.sso.breakGlass = v })} label="Keep two break-glass admin accounts" description="Local accounts with hardware keys, sealed credentials in the IT safe — for when the IdP is down. Every use alerts the security officer." />
                  <Toggle checked={d.sso.jit} onChange={(v) => set((x) => { x.sso.jit = v })} label="Just-in-time provisioning" description="Create the user on first SSO sign-in if SCIM has not provisioned them yet (role from group claim)." />
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Button variant="secondary" loading={testing} icon={<Wifi className="size-4" />} onClick={async () => { setTesting(true); setSteps(null); try { setSteps(await testSso(d.sso.provider, d.sso.protocol)); toast.success('SSO connection test passed') } finally { setTesting(false) } }}>Test SSO connection</Button>
                  <span className="text-[12.5px] text-muted">Runs a real sign-in round-trip with a test assertion. No session is created.</span>
                </div>
                <StepList steps={steps} running={testing} total={6} />
              </div>
            </Panel>

            <Panel id="attributes" title="Attribute mapping" hint="Map identity provider claims to user profile fields. Required claims must be present or sign-in is refused.">
              <div className="-mx-5 md:-mx-6">
                <Table head={['Profile field', 'IdP claim', 'Required']}>
                  {d.sso.attributes.map((a) => (
                    <tr key={a.id}>
                      <Td className="font-medium whitespace-nowrap">{a.label}</Td>
                      <Td className="min-w-[280px]">
                        <Input value={a.claim} onChange={(ev) => set((x) => { x.sso.attributes.find((y) => y.id === a.id)!.claim = ev.target.value })} className="font-mono text-[12px] h-9" />
                        {e[`attr.${a.id}`] && <FieldError>{e[`attr.${a.id}`]}</FieldError>}
                      </Td>
                      <Td><Checkbox checked={a.required} onChange={(v) => set((x) => { x.sso.attributes.find((y) => y.id === a.id)!.required = v })} /></Td>
                    </tr>
                  ))}
                </Table>
              </div>
            </Panel>

            <Panel id="scim" title="SCIM 2.0 user provisioning" hint="Your IdP creates, updates and suspends accounts automatically. Leavers lose access within minutes of HR offboarding."
              badge={d.scim.enabled ? <Badge tone="success" dot>Syncing</Badge> : <Badge>Off</Badge>}
              action={<Toggle checked={d.scim.enabled} onChange={(v) => set((x) => { x.scim.enabled = v })} />}>
              <div className={cn('space-y-4', !d.scim.enabled && 'opacity-50 pointer-events-none')}>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <CopyField label="SCIM base URL" value="https://api.soh.health/scim/v2/tnt_mrd_7741" />
                  <div>
                    <div className="text-[12px] font-medium text-muted mb-1">Bearer token</div>
                    <div className="flex items-center gap-2 h-10 rounded-xl border border-line bg-stone-50 pl-3 pr-1">
                      <span className="flex-1 font-mono text-[12.5px] truncate">scim_••••••••••••{d.scim.tokenLast4}</span>
                      <span className="text-[12px] text-muted hidden sm:inline">created {ago(d.scim.tokenCreated)}</span>
                      <Button size="sm" variant="ghost" icon={<RotateCw className="size-3.5" />} onClick={() => setRotate(true)}>Rotate</Button>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line p-3.5">
                  <CheckCircle2 className="size-4 text-emerald-600" />
                  <span className="text-[13px] flex-1 min-w-[200px]">Last sync <b>{ago(d.scim.lastSync)}</b> · {d.scim.lastSyncResult}</span>
                  <Button size="sm" variant="secondary" loading={syncing} icon={<RefreshCw className="size-3.5" />} onClick={async () => { setSyncing(true); try { const r = await runScimSync(); form.applyServer((x) => { x.scim.lastSync = r.at; x.scim.lastSyncResult = r.result }); toast.success(`SCIM sync complete — ${r.result}`) } finally { setSyncing(false) } }}>Sync now</Button>
                </div>
                <Row label="When a user is removed in the IdP" help="Suspend keeps the account so signed notes stay attributable. Delete is only allowed for accounts with no clinical activity.">
                  <Segmented value={d.scim.deprovision} onChange={(v) => set((x) => { x.scim.deprovision = v })} options={[{ id: 'suspend', label: 'Suspend' }, { id: 'delete', label: 'Delete' }]} />
                </Row>
                <Row label="Map IdP groups to roles" help={<>Group names like <span className="font-mono">SOH-Cardiology-Providers</span> set role and department. Roles themselves are defined in Team.</>}>
                  <Toggle checked={d.scim.groupMapping} onChange={(v) => set((x) => { x.scim.groupMapping = v })} />
                </Row>
              </div>
            </Panel>

            <Panel id="mfa" template="override" title="Multi-factor authentication" hint="Required methods by role. Turning MFA off for any role needs a second administrator's approval.">
              <div className="-mx-5 md:-mx-6">
                <Table head={['Role', 'Required', 'Authenticator', 'Passkey', 'SMS']}>
                  {d.mfa.roles.map((r) => (
                    <tr key={r.id} className={cn(e[`mfa.${r.id}`] && 'bg-rose-50/50')}>
                      <Td className="font-medium whitespace-nowrap">{r.label}{e[`mfa.${r.id}`] && <FieldError>{e[`mfa.${r.id}`]}</FieldError>}</Td>
                      <Td><Toggle checked={r.required} onChange={(v) => set((x) => { x.mfa.roles.find((y) => y.id === r.id)!.required = v })} /></Td>
                      <Td><Checkbox checked={r.totp} onChange={(v) => set((x) => { x.mfa.roles.find((y) => y.id === r.id)!.totp = v })} /></Td>
                      <Td><Checkbox checked={r.passkey} onChange={(v) => set((x) => { x.mfa.roles.find((y) => y.id === r.id)!.passkey = v })} /></Td>
                      <Td><Checkbox checked={r.sms} onChange={(v) => set((x) => { x.mfa.roles.find((y) => y.id === r.id)!.sms = v })} /></Td>
                    </tr>
                  ))}
                </Table>
              </div>
              <div className="mt-4">
                <Row label="Allow SMS as a fallback" help="If a user loses their authenticator, an SMS code to their verified number unlocks a one-time recovery. Not allowed for administrators."><Toggle checked={d.mfa.smsFallback} onChange={(v) => set((x) => { x.mfa.smsFallback = v })} /></Row>
                <Row label="Remember a device for" help="Skip MFA on a trusted personal device. Shared ward workstations are never remembered." error={e['mfa.rememberDays']}><NumberInput value={d.mfa.rememberDays} onChange={(n) => set((x) => { x.mfa.rememberDays = n })} min={0} max={30} suffix="days" invalid={!!e['mfa.rememberDays']} /></Row>
                <Row label="Step-up MFA for bulk exports" help="Re-verify before exporting patient lists, reports or audit logs."><Toggle checked={d.mfa.stepUpForExports} onChange={(v) => set((x) => { x.mfa.stepUpForExports = v })} /></Row>
              </div>
            </Panel>

            <Panel id="password" template="override" title="Password policy" hint="Applies to break-glass accounts and to patients who choose a password. Staff on SSO follow your IdP's policy.">
              <Row label="Minimum length" help={d.password.minLength < 12 && Number.isFinite(d.password.minLength) ? <span className="text-amber-700">Below the 12-character baseline recommended for privileged users.</span> : 'Long passphrases beat complexity rules.'} error={e['password.minLength']}>
                <NumberInput value={d.password.minLength} onChange={(n) => set((x) => { x.password.minLength = n })} min={8} max={64} suffix="characters" invalid={!!e['password.minLength']} />
              </Row>
              <Row label="Character classes" help="Require at least one of each selected class." error={e['password.complexity']}>
                <Chips options={[{ id: 'upper', label: 'A–Z' }, { id: 'lower', label: 'a–z' }, { id: 'number', label: '0–9' }, { id: 'symbol', label: '!@#' }]}
                  value={(['upper', 'lower', 'number', 'symbol'] as const).filter((k) => d.password[k])}
                  onChange={(v) => set((x) => { x.password.upper = v.includes('upper'); x.password.lower = v.includes('lower'); x.password.number = v.includes('number'); x.password.symbol = v.includes('symbol') })} />
              </Row>
              <Row label="Force rotation every" help="0 disables forced rotation (NIST SP 800-63B recommends rotating only on compromise)." error={e['password.rotationDays']}><NumberInput value={d.password.rotationDays} onChange={(n) => set((x) => { x.password.rotationDays = n })} min={0} max={365} suffix="days" invalid={!!e['password.rotationDays']} /></Row>
              <Row label="Password history" help="Users cannot reuse this many previous passwords." error={e['password.history']}><NumberInput value={d.password.history} onChange={(n) => set((x) => { x.password.history = n })} min={0} max={24} suffix="passwords" invalid={!!e['password.history']} /></Row>
              <Row label="Lock account after" error={e['password.lockoutThreshold'] ?? e['password.lockoutMinutes']} help="Failed attempts within 15 minutes, then locked for the duration.">
                <div className="grid grid-cols-2 gap-2"><NumberInput value={d.password.lockoutThreshold} onChange={(n) => set((x) => { x.password.lockoutThreshold = n })} suffix="tries" invalid={!!e['password.lockoutThreshold']} /><NumberInput value={d.password.lockoutMinutes} onChange={(n) => set((x) => { x.password.lockoutMinutes = n })} suffix="min" invalid={!!e['password.lockoutMinutes']} /></div>
              </Row>
              <Row label="Block breached passwords" help="Checked against 850M+ known-breached passwords using k-anonymity (only a hash prefix leaves the platform)."><Toggle checked={d.password.breachedCheck} onChange={(v) => set((x) => { x.password.breachedCheck = v })} /></Row>
            </Panel>

            <Panel id="sessions" template="override" title="Sessions" hint="Clinicians on shared ward workstations get a much shorter idle timeout; tapping a badge or entering a PIN resumes.">
              <div className="-mx-5 md:-mx-6">
                <Table head={['Audience', 'Idle timeout', 'Max session']}>
                  {d.sessions.roles.map((r) => (
                    <tr key={r.id}>
                      <Td className="font-medium min-w-[200px]">{r.label}</Td>
                      <Td className="min-w-[150px]"><NumberInput value={r.idleMinutes} onChange={(n) => set((x) => { x.sessions.roles.find((y) => y.id === r.id)!.idleMinutes = n })} suffix="min" invalid={!!e[`sess.${r.id}.idle`]} />{e[`sess.${r.id}.idle`] && <FieldError>{e[`sess.${r.id}.idle`]}</FieldError>}</Td>
                      <Td className="min-w-[150px]"><NumberInput value={r.absoluteHours} onChange={(n) => set((x) => { x.sessions.roles.find((y) => y.id === r.id)!.absoluteHours = n })} suffix="hours" invalid={!!e[`sess.${r.id}.abs`]} />{e[`sess.${r.id}.abs`] && <FieldError>{e[`sess.${r.id}.abs`]}</FieldError>}</Td>
                    </tr>
                  ))}
                </Table>
              </div>
              <div className="mt-4">
                <Row label="Shared workstation screen lock" help="Blur the screen and require PIN after this long without input — patient data is never visible on an unattended screen." error={e['sessions.shared']}><NumberInput value={d.sessions.sharedWorkstationMinutes} onChange={(n) => set((x) => { x.sessions.sharedWorkstationMinutes = n })} suffix="min" invalid={!!e['sessions.shared']} /></Row>
                <Row label="Concurrent sessions per user" error={e['sessions.concurrent']} help="Across browsers and devices.">
                  <div className="flex flex-col gap-2"><NumberInput value={d.sessions.concurrent} onChange={(n) => set((x) => { x.sessions.concurrent = n })} suffix="sessions" invalid={!!e['sessions.concurrent']} />
                    <Select value={d.sessions.concurrentAction} onChange={(ev) => set((x) => { x.sessions.concurrentAction = ev.target.value as Identity['sessions']['concurrentAction'] })}><option value="sign-out-oldest">When exceeded: sign out the oldest</option><option value="block-new">When exceeded: block the new sign-in</option></Select></div>
                </Row>
              </div>
            </Panel>

            <Panel id="network" title="Network restrictions" hint="Limit where the console can be reached from. Patient apps are never IP-restricted.">
              <Row label="Enforce IP allowlist" help="Requests from other networks are refused with a clear message and logged." error={e['network.lockout']}><Toggle checked={d.network.allowlistEnabled} onChange={(v) => set((x) => { x.network.allowlistEnabled = v })} /></Row>
              <Row label="Apply to administrators only" help="Clinicians can still work from home with MFA; admin and finance must be on a hospital network or VPN."><Toggle checked={d.network.adminOnly} onChange={(v) => set((x) => { x.network.adminOnly = v })} /></Row>
              <div className="mt-3 rounded-2xl border border-line divide-y divide-line">
                {d.network.cidrs.map((c) => {
                  const mine = ipIn(CURRENT_IP, c.cidr)
                  return (
                    <div key={c.id} className="p-3 grid sm:grid-cols-[180px_1fr_auto] gap-2 items-start">
                      <div><Input value={c.cidr} onChange={(ev) => set((x) => { x.network.cidrs.find((y) => y.id === c.id)!.cidr = ev.target.value })} className={cn('font-mono text-[12.5px] h-9', e[`cidr.${c.id}`] && 'border-rose-400')} />{e[`cidr.${c.id}`] && <FieldError>{e[`cidr.${c.id}`]}</FieldError>}</div>
                      <div className="flex items-center gap-2 min-w-0"><Input value={c.label} onChange={(ev) => set((x) => { x.network.cidrs.find((y) => y.id === c.id)!.label = ev.target.value })} className="h-9" />{mine && <Badge tone="brand" className="shrink-0">You</Badge>}</div>
                      <Button size="sm" variant="ghost" aria-label={`Remove ${c.cidr}`} onClick={() => set((x) => { x.network.cidrs = x.network.cidrs.filter((y) => y.id !== c.id) })}><Trash2 className="size-4" /></Button>
                    </div>
                  )
                })}
                <div className="p-3 grid sm:grid-cols-[180px_1fr_auto] gap-2 items-start bg-stone-50/60 rounded-b-2xl">
                  <div><Input placeholder="203.0.113.0/24" value={cidrDraft.cidr} onChange={(ev) => { setCidrDraft({ ...cidrDraft, cidr: ev.target.value }); setCidrErr('') }} className="font-mono text-[12.5px] h-9" />{cidrErr && <FieldError>{cidrErr}</FieldError>}</div>
                  <Input placeholder="Label, e.g. Biratnagar clinic" value={cidrDraft.label} onChange={(ev) => setCidrDraft({ ...cidrDraft, label: ev.target.value })} className="h-9" />
                  <Button size="sm" variant="secondary" icon={<Plus className="size-3.5" />} onClick={() => {
                    const p = parseCidr(cidrDraft.cidr)
                    if (!p.ok) { setCidrErr(p.msg); return }
                    if (d.network.cidrs.some((c) => c.cidr.trim() === cidrDraft.cidr.trim())) { setCidrErr('Already in the allowlist'); return }
                    set((x) => { x.network.cidrs.push({ id: 'c' + Date.now(), cidr: cidrDraft.cidr.trim(), label: cidrDraft.label.trim() || 'Unlabelled range' }) })
                    setCidrDraft({ cidr: '', label: '' })
                  }}>Add range</Button>
                </div>
              </div>
              {e['cidr.dup'] && <FieldError>{e['cidr.dup']}</FieldError>}
              <p className="text-[12.5px] text-muted mt-2">Your current IP is <span className="font-mono">{CURRENT_IP}</span>. The platform refuses to save an allowlist that would lock you out.</p>
              <div className="mt-5">
                <Row label="Geo restriction" help="Sign-ins from other countries are blocked and alerted, even with valid credentials." error={e['network.countries']}>
                  <Segmented value={d.network.geoMode} onChange={(v) => set((x) => { x.network.geoMode = v })} options={[{ id: 'off', label: 'Off' }, { id: 'allow', label: 'Allow listed countries' }]} />
                </Row>
                {d.network.geoMode === 'allow' && <Chips options={COUNTRIES} value={d.network.countries} onChange={(v) => set((x) => { x.network.countries = v })} />}
              </div>
            </Panel>

            <Panel id="devices" title="Trusted devices" hint="Devices that skip MFA under the remember-device rule. Revoking takes effect immediately and is versioned.">
              <div className="-mx-5 md:-mx-6">
                <Table head={['User', 'Device', 'Location', 'Last seen', 'Trusted until', '']}>
                  {(form.base?.devices ?? d.devices).map((v) => (
                    <tr key={v.id}>
                      <Td className="font-medium whitespace-nowrap">{v.user}</Td>
                      <Td className="whitespace-nowrap"><span className="inline-flex items-center gap-2"><MonitorSmartphone className="size-4 text-muted" />{v.device}</span></Td>
                      <Td className="whitespace-nowrap text-muted">{v.location}</Td>
                      <Td className="whitespace-nowrap text-muted">{ago(v.lastSeen)}</Td>
                      <Td className="whitespace-nowrap text-muted">{fmtDate(v.trustedUntil)}</Td>
                      <Td><Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => setRevoke(v)}>Revoke</Button></Td>
                    </tr>
                  ))}
                </Table>
              </div>
            </Panel>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <ManagedElsewhere to="/app/team" title="Roles & permissions" detail="Who can see and do what — managed in Team" />
              <ManagedElsewhere to="/app/branding" title="API keys" detail="Server-to-server keys — managed in Branding → API access" />
            </div>

            <TypedConfirm open={rotate} onClose={() => setRotate(false)} title="Rotate SCIM token?" phrase="ROTATE"
              body={<>The current token stops working immediately. Provisioning pauses until you paste the new token into {d.sso.provider === 'azure' ? 'Entra ID → Enterprise apps → Provisioning' : d.sso.provider === 'okta' ? 'Okta → Applications → Provisioning' : 'Google Admin → Apps → Auto-provisioning'}.</>}
              confirmLabel="Rotate token" onConfirm={async () => { const r = await rotateScimToken(); form.applyServer((x) => { x.scim.tokenLast4 = r.last4; x.scim.tokenCreated = r.created }); setNewToken(r.token) }} />
            <Modal open={!!newToken} onClose={() => setNewToken(null)} title="New SCIM token" subtitle="Copy it now — it will not be shown again." footer={<Button onClick={() => setNewToken(null)}>I've stored it</Button>}>
              {newToken && <CopyField label="Bearer token" value={newToken} />}
            </Modal>
            <TypedConfirm open={!!revoke} onClose={() => setRevoke(null)} title="Revoke trusted device?" phrase="REVOKE"
              body={revoke && <><b>{revoke.user}</b> will be asked for MFA next time on <b>{revoke.device}</b>, and any open session on it is signed out.</>}
              confirmLabel="Revoke device" onConfirm={async (reason) => { if (revoke) await form.commit((x) => { x.devices = x.devices.filter((y) => y.id !== revoke.id) }, reason, `Device revoked for ${revoke.user}`) }} />
          </>
        )
      }}
    </SectionShell>
  )
}
