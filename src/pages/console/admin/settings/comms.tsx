import { useRef, useState } from 'react'
import { Bell, CheckCircle2, Mail, MessageCircle, MessagesSquare, PenLine, Send, Smartphone } from '../../../../components/icons'
import { Badge, Button, Checkbox, Drawer, Input, Segmented, Textarea, Toggle } from '../../../../components/ui'
import { useBrand, useToast } from '../../../../lib/hooks'
import { cn, fmtDate } from '../../../../lib/utils'
import { sendTestMessage, LANG_NAME, type Comms, type Lang, type Template } from '../../../../lib/mock/settings'
import { FieldError, Panel, Row, SectionShell, TemplateNote, useSettingsForm, validTime, type Errors } from './kit'

type Channel = Template['channels'][number]
const CH: Record<Channel, { label: string; icon: React.ReactNode }> = {
  sms: { label: 'SMS', icon: <Smartphone className="size-3.5" /> }, email: { label: 'Email', icon: <Mail className="size-3.5" /> },
  whatsapp: { label: 'WhatsApp', icon: <MessageCircle className="size-3.5" /> }, push: { label: 'Push', icon: <Bell className="size-3.5" /> },
}
const VARS = ['patient.first_name', 'appointment.type', 'appointment.date', 'appointment.time', 'appointment.relative', 'provider.name', 'invoice.number', 'invoice.amount', 'report.name', 'reading.type', 'reading.value', 'otp.code', 'otp.minutes', 'link.manage', 'link.pay', 'link.records', 'hospital.short']
const SAMPLE: Record<string, string> = {
  'patient.first_name': 'Rajesh', 'appointment.type': 'video consult', 'appointment.date': '29 Nov', 'appointment.time': '10:30 AM', 'appointment.relative': 'tomorrow',
  'provider.name': 'Dr. Ananya Sharma', 'invoice.number': 'MMH-CC/2083-84/018422', 'invoice.amount': 'Rs. 1,500', 'report.name': 'Lipid profile', 'reading.type': 'blood pressure',
  'reading.value': '182/110', 'otp.code': '482913', 'otp.minutes': '5', 'link.manage': 'mrd.health/a/7Hq2', 'link.pay': 'mrd.health/p/K81x', 'link.records': 'mrd.health/r/9Lm4',
}

function validate(d: Comms): Errors {
  const e: Errors = {}
  if (!/^[A-Z0-9]{3,11}$/.test(d.sms.senderId)) e['sms.sender'] = 'Sender ID: 3–11 capital letters or digits (NTA)'
  if (d.sms.dltEntityId && !/^\d{19}$/.test(d.sms.dltEntityId)) e['sms.dlt'] = 'DLT principal entity ID is 19 digits'
  if (d.sms.dltHeader && !/^[A-Z]{6}$/.test(d.sms.dltHeader)) e['sms.header'] = 'TRAI header is exactly 6 letters'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.fromAddress)) e['email.from'] = 'Enter a valid email'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.replyTo)) e['email.reply'] = 'Enter a valid email'
  d.templates.forEach((t) => {
    if (!t.body.en.trim()) e[`tpl.${t.id}`] = 'English body is required'
    const unknown = Object.values(t.body).join(' ').match(/\{\{([^}]+)\}\}/g)?.map((m) => m.slice(2, -2).trim()).filter((v) => !VARS.includes(v))
    if (unknown?.length) e[`tpl.${t.id}`] = `Unknown variable {{${unknown[0]}}}`
    if (t.channels.includes('sms') && t.dltTemplateId && !/^\d{19}$/.test(t.dltTemplateId)) e[`tpl.${t.id}`] = 'DLT template ID must be 19 digits'
  })
  if (!validTime(d.quiet.start) || !validTime(d.quiet.end)) e.quiet = 'Use 24-hour HH:MM'
  if (!d.optOut.keywords.trim()) e.optout = 'At least one keyword is required'
  return e
}

export default function CommsSection() {
  const form = useSettingsForm('comms', validate)
  const [editing, setEditing] = useState<string | null>(null)
  const e = form.errors
  const set = form.set
  return (
    <SectionShell form={form} icon={<MessagesSquare />} title="Communications" subtitle="Message providers and sender registrations, the multilingual template library, quiet hours and opt-outs.">
      {(d) => {
        const t = d.templates.find((x) => x.id === editing)
        return (
          <>
            <Panel id="providers" title="Providers & sender registration" hint="Registrations are required by Nepal Telecom Authority (sender IDs) and TRAI DLT in India (entity, header and template IDs).">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <ProviderCard icon={<Smartphone />} title="SMS" sub={d.sms.provider} ok={d.sms.status === 'verified'}>
                  <L label="Sender ID (Nepal)" err={e['sms.sender']}><Input value={d.sms.senderId} onChange={(ev) => set((x) => { x.sms.senderId = ev.target.value.toUpperCase() })} className="font-mono h-9" /></L>
                  <L label="NTA registration ref."><Input value={d.sms.ntaRef} onChange={(ev) => set((x) => { x.sms.ntaRef = ev.target.value })} className="font-mono h-9" /></L>
                  <L label="DLT principal entity ID (India)" err={e['sms.dlt']}><Input value={d.sms.dltEntityId} onChange={(ev) => set((x) => { x.sms.dltEntityId = ev.target.value.replace(/\D/g, '') })} className="font-mono h-9" /></L>
                  <L label="DLT header" err={e['sms.header']}><Input value={d.sms.dltHeader} onChange={(ev) => set((x) => { x.sms.dltHeader = ev.target.value.toUpperCase() })} className="font-mono h-9" /></L>
                </ProviderCard>
                <ProviderCard icon={<Mail />} title="Email" sub={d.email.provider} ok={d.email.dkim && d.email.spf}>
                  <L label="From name"><Input value={d.email.fromName} onChange={(ev) => set((x) => { x.email.fromName = ev.target.value })} className="h-9" /></L>
                  <L label="From address" err={e['email.from']}><Input value={d.email.fromAddress} onChange={(ev) => set((x) => { x.email.fromAddress = ev.target.value })} className="h-9" /></L>
                  <L label="Reply-to" err={e['email.reply']}><Input value={d.email.replyTo} onChange={(ev) => set((x) => { x.email.replyTo = ev.target.value })} className="h-9" /></L>
                  <div className="flex flex-wrap gap-1.5 self-end"><Badge tone="success">DKIM ✓</Badge><Badge tone="success">SPF ✓</Badge><Badge tone="info">DMARC {d.email.dmarc}</Badge></div>
                </ProviderCard>
                <ProviderCard icon={<MessageCircle />} title="WhatsApp Business" sub={d.whatsapp.provider} ok>
                  <L label="Business number"><Input value={d.whatsapp.number} readOnly className="h-9 bg-stone-50" /></L>
                  <L label="Display name"><Input value={d.whatsapp.displayName} onChange={(ev) => set((x) => { x.whatsapp.displayName = ev.target.value })} className="h-9" /></L>
                  <div className="text-[12.5px]"><div className="text-muted">Quality rating</div><Badge tone="success" dot>{d.whatsapp.quality}</Badge></div>
                  <div className="text-[12.5px]"><div className="text-muted">Messaging limit</div><div className="font-medium mt-0.5">{d.whatsapp.tier}</div></div>
                </ProviderCard>
                <ProviderCard icon={<Bell />} title="Push notifications" sub="Patient app (iOS & Android)" ok={d.push.fcm && d.push.apns}>
                  <div className="col-span-2 space-y-3">
                    <Toggle checked={d.push.fcm} onChange={(v) => set((x) => { x.push.fcm = v })} label="Firebase Cloud Messaging (Android)" />
                    <Toggle checked={d.push.apns} onChange={(v) => set((x) => { x.push.apns = v })} label="Apple Push Notification service" description={`Auth key expires ${fmtDate(d.push.apnsExpiry)}`} />
                  </div>
                </ProviderCard>
              </div>
            </Panel>

            <Panel id="templates" template="override" title="Template library" hint="One template per event, in each enabled language. Variables are filled at send time; missing translations fall back to English.">
              <div className="divide-y divide-line -my-2">
                {d.templates.map((x) => (
                  <div key={x.id} className="py-3 flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-[14px] flex flex-wrap items-center gap-2">{x.name}<Badge tone={x.category === 'OTP' ? 'ai' : x.category === 'Transactional' ? 'info' : 'neutral'}>{x.category}</Badge></div>
                      <div className="text-[12.5px] text-muted mt-0.5 font-mono truncate">{x.event}</div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        {x.channels.map((c) => <span key={c} className="inline-flex items-center gap-1 h-6 px-2 rounded-md bg-stone-100 text-[12px] text-ink/70">{CH[c].icon}{CH[c].label}</span>)}
                        <span className="text-[12px] text-muted ml-1">{(['en', 'ne', 'hi'] as Lang[]).filter((l) => x.body[l]?.trim()).map((l) => l.toUpperCase()).join(' · ')}</span>
                      </div>
                      {e[`tpl.${x.id}`] && <FieldError>{e[`tpl.${x.id}`]}</FieldError>}
                    </div>
                    <Button size="sm" variant="secondary" icon={<PenLine className="size-3.5" />} onClick={() => setEditing(x.id)}>Edit & preview</Button>
                  </div>
                ))}
              </div>
            </Panel>

            <Panel id="quiet" title="Quiet hours" hint="Reminders and marketing are held until quiet hours end, in the patient's own time zone.">
              <Row label="Enable quiet hours"><Toggle checked={d.quiet.enabled} onChange={(v) => set((x) => { x.quiet.enabled = v })} /></Row>
              <Row label="From – to" error={e.quiet}><div className="grid grid-cols-2 gap-2"><Input value={d.quiet.start} onChange={(ev) => set((x) => { x.quiet.start = ev.target.value })} className="font-mono" aria-label="From" /><Input value={d.quiet.end} onChange={(ev) => set((x) => { x.quiet.end = ev.target.value })} className="font-mono" aria-label="To" /></div></Row>
              <Row label="Always deliver" help="Time-critical messages bypass quiet hours.">
                <div className="flex flex-wrap gap-4"><Checkbox checked={d.quiet.allowOtp} onChange={(v) => set((x) => { x.quiet.allowOtp = v })} label="OTP codes" /><Checkbox checked={d.quiet.allowCritical} onChange={(v) => set((x) => { x.quiet.allowCritical = v })} label="Critical RPM alerts" /></div>
              </Row>
            </Panel>

            <Panel id="optout" title="Opt-out handling" hint="Inbound replies are matched case-insensitively across SMS and WhatsApp.">
              <Row label="Opt-out keywords" help="Comma-separated, any language." error={e.optout}><Input value={d.optOut.keywords} onChange={(ev) => set((x) => { x.optOut.keywords = ev.target.value })} /></Row>
              <Row label="Honour within" help="TRAI requires 24 hours; NTA 72 hours."><Input value={`${d.optOut.honourHours} hours`} readOnly className="bg-stone-50" /></Row>
              <Row label="Keep sending transactional & clinical messages" help="Appointment changes, OTPs and clinical alerts are not marketing and continue after opt-out."><Toggle checked={d.optOut.transactionalExempt} onChange={(v) => set((x) => { x.optOut.transactionalExempt = v })} /></Row>
              <div className="pt-3"><span className="block text-[13px] font-medium text-ink/80 mb-1.5">Confirmation reply</span><Textarea value={d.optOut.confirmation} onChange={(ev) => set((x) => { x.optOut.confirmation = ev.target.value })} className="min-h-[70px]" /></div>
            </Panel>

            <Drawer open={!!t} onClose={() => setEditing(null)} width={720} title={t?.name ?? ''} subtitle={t ? `${t.event} · updated ${fmtDate(t.updated)}` : ''} footer={<Button onClick={() => setEditing(null)}>Done</Button>}>
              {t && <TemplateEditor key={t.id} t={t} onChange={(n) => set((x) => { const i = x.templates.findIndex((y) => y.id === t.id); x.templates[i] = n })} />}
            </Drawer>
          </>
        )
      }}
    </SectionShell>
  )
}

const L = ({ label, children, err }: { label: string; children: React.ReactNode; err?: string }) => (
  <label className="block min-w-0"><span className="block text-[12px] font-medium text-muted mb-1">{label}</span>{children}{err && <FieldError>{err}</FieldError>}</label>
)
function ProviderCard({ icon, title, sub, ok, children }: { icon: React.ReactNode; title: string; sub: string; ok: boolean; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-line p-4">
      <div className="flex items-center gap-3 mb-4">
        <span className="size-9 rounded-xl bg-brand-50 text-brand grid place-items-center [&>svg]:size-4">{icon}</span>
        <div className="min-w-0 flex-1"><div className="font-medium text-[14px]">{title}</div><div className="text-[12.5px] text-muted truncate">{sub}</div></div>
        {ok ? <Badge tone="success" dot>Verified</Badge> : <Badge tone="warning" dot>Check</Badge>}
      </div>
      <div className="grid grid-cols-2 gap-3">{children}</div>
    </div>
  )
}

function TemplateEditor({ t, onChange }: { t: Template; onChange: (t: Template) => void }) {
  const { brand } = useBrand()
  const toast = useToast()
  const [lang, setLang] = useState<Lang>('en')
  const [ch, setCh] = useState<Channel>(t.channels[0] ?? 'sms')
  const [to, setTo] = useState('+977 98')
  const [sending, setSending] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)
  const body = t.body[lang] ?? ''
  const render = (s: string) => s.replace(/\{\{([^}]+)\}\}/g, (_, k: string) => (k === 'hospital.short' ? brand.short : SAMPLE[k.trim()] ?? `{{${k}}}`))
  const text = render(body.trim() ? body : t.body.en)
  const unicode = /[^\u0000-\u007f]/.test(text)
  const segLen = unicode ? 70 : 160
  const segs = Math.max(1, Math.ceil(text.length / (text.length > segLen ? segLen - (unicode ? 3 : 7) : segLen)))
  const update = (b: string) => onChange({ ...t, body: { ...t.body, [lang]: b }, updated: new Date().toISOString() })
  const insert = (v: string) => {
    const el = ref.current
    const token = `{{${v}}}`
    if (!el) { update(body + token); return }
    const s = el.selectionStart, en = el.selectionEnd
    update(body.slice(0, s) + token + body.slice(en))
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + token.length, s + token.length) })
  }
  return (
    <div className="space-y-5">
      <TemplateNote />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented value={lang} onChange={setLang} options={(['en', 'ne', 'hi'] as Lang[]).map((l) => ({ id: l, label: <>{LANG_NAME[l]}{!t.body[l]?.trim() && <span className="size-1.5 rounded-full bg-amber-500" />}</> }))} />
        <div className="flex flex-wrap gap-3">{(Object.keys(CH) as Channel[]).map((c) => <Checkbox key={c} checked={t.channels.includes(c)} onChange={(v) => onChange({ ...t, channels: v ? [...t.channels, c] : t.channels.filter((x) => x !== c) })} label={CH[c].label} />)}</div>
      </div>
      <div>
        <textarea ref={ref} lang={lang} value={body} onChange={(ev) => update(ev.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-line bg-surface text-ink placeholder:text-stone-400 outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10 resize-y leading-relaxed min-h-[120px] font-mono text-[13px]" placeholder={lang === 'en' ? 'Required' : 'Empty — English is sent to patients in this language'} />
        <div className="flex flex-wrap gap-1.5 mt-2">{VARS.map((v) => <button key={v} type="button" onClick={() => insert(v)} className="h-6 px-2 rounded-md bg-brand-50 text-brand-700 text-[11.5px] font-mono hover:bg-brand-100 cursor-pointer">{`{{${v}}}`}</button>)}</div>
      </div>
      {t.channels.includes('sms') && (
        <label className="block"><span className="block text-[12px] font-medium text-muted mb-1">DLT template ID (India)</span><Input value={t.dltTemplateId} onChange={(ev) => onChange({ ...t, dltTemplateId: ev.target.value.replace(/\D/g, '') })} className="font-mono h-9" /></label>
      )}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="text-[12px] font-semibold uppercase tracking-wide text-muted">Live preview · sample data</div>
          <Segmented value={ch} onChange={setCh} options={t.channels.map((c) => ({ id: c, label: CH[c].label }))} />
        </div>
        <div className="rounded-3xl bg-canvas border border-line p-4 md:p-6">
          {ch === 'sms' && <div className="max-w-xs"><div className="text-[11px] text-muted mb-1">{brand.short.toUpperCase().slice(0, 6)} · now</div><div className="rounded-2xl rounded-tl-md bg-stone-200/80 px-3.5 py-2.5 text-[13.5px] leading-snug" lang={lang}>{text}</div><div className="text-[11.5px] text-muted mt-2 tabular-nums">{text.length} chars · {unicode ? 'Unicode (UCS-2)' : 'GSM-7'} · {segs} segment{segs > 1 ? 's' : ''}</div></div>}
          {ch === 'whatsapp' && <div className="max-w-xs rounded-2xl p-3 bg-[var(--wa-canvas)]"><div className="rounded-xl rounded-tl-sm bg-[var(--wa-in)] text-[var(--wa-ink)] px-3 py-2 text-[13.5px] leading-snug shadow-sm" lang={lang}><div className="text-[12px] font-semibold text-emerald-700 mb-0.5">{brand.name}</div>{text}<div className="text-right text-[10.5px] text-[var(--wa-meta)] mt-1">10:02</div></div></div>}
          {ch === 'email' && <div className="rounded-2xl bg-surface shadow-card overflow-hidden max-w-md"><div className="h-1.5 bg-brand" /><div className="p-4"><div className="text-[12px] text-muted">From {brand.name} &lt;care@{brand.domain.replace(/^care\./, '')}&gt;</div><div className="font-semibold mt-1">{t.name}</div><p className="text-[13.5px] mt-2 leading-relaxed" lang={lang}>{text}</p></div></div>}
          {ch === 'push' && <div className="max-w-xs rounded-2xl bg-surface/90 backdrop-blur shadow-card p-3 flex gap-3"><span className="size-9 rounded-xl bg-brand text-white grid place-items-center font-semibold shrink-0">{brand.logoText}</span><div className="min-w-0"><div className="text-[13px] font-semibold">{brand.short}</div><p className="text-[12.5px] leading-snug line-clamp-3" lang={lang}>{text}</p></div></div>}
        </div>
      </div>
      <div className="rounded-2xl border border-line p-4">
        <div className="font-medium text-[14px] mb-2">Send a test</div>
        <div className="flex flex-col sm:flex-row gap-2">
          <Input value={to} onChange={(ev) => setTo(ev.target.value)} placeholder={ch === 'email' ? 'you@hospital.org' : '+977 98…'} className="flex-1" />
          <Button variant="secondary" loading={sending} icon={<Send className="size-4" />} onClick={async () => { setSending(true); try { const r = await sendTestMessage(ch, to); toast.success(`Test ${CH[ch].label} queued (${r.id}) — marked TEST, not billed`) } catch (err) { toast.error(err instanceof Error ? err.message : 'Send failed') } finally { setSending(false) } }}>Send {CH[ch].label} test</Button>
        </div>
        <p className="text-[12px] text-muted mt-2 flex items-center gap-1.5"><CheckCircle2 className={cn('size-3.5', 'text-emerald-600')} />Uses sample data, never a real patient's.</p>
      </div>
    </div>
  )
}
