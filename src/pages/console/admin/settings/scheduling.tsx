import { CalendarClock, Plus, Trash2 } from '../../../../components/icons'
import { Button, Checkbox, Input, Segmented, Select, Table, Td, Textarea, Toggle } from '../../../../components/ui'
import { money } from '../../../../lib/utils'
import type { Scheduling } from '../../../../lib/mock/settings'
import { FieldError, ManagedElsewhere, NumberInput, Panel, Row, SectionShell, inRange, useSettingsForm, validTime, type Errors } from './kit'

function validate(d: Scheduling): Errors {
  const e: Errors = {}
  const b = d.booking
  if (!inRange(b.minNoticeHours, 0, 72)) e['b.notice'] = '0–72 hours'
  if (!inRange(b.maxAdvanceDays, 7, 365)) e['b.advance'] = '7–365 days'
  if (Number.isFinite(b.minNoticeHours) && Number.isFinite(b.maxAdvanceDays) && b.minNoticeHours / 24 >= b.maxAdvanceDays) e['b.advance'] = 'Must be later than the minimum notice'
  if (!validTime(b.sameDayCutoff)) e['b.cutoff'] = 'Use 24-hour HH:MM'
  if (![5, 10, 15, 20, 30, 45, 60].includes(b.defaultSlotMin)) e['b.slot'] = 'Choose a supported slot length'
  if (!inRange(b.bufferMin, 0, 30)) e['b.buffer'] = '0–30 minutes'
  if (b.doubleBooking === 'overbook-limit' && !inRange(b.maxOverbookPerDay, 1, 10)) e['b.overbook'] = '1–10 per provider per day'
  if (!inRange(b.rescheduleLimit, 0, 10)) e['b.resched'] = '0–10'
  const c = d.cancellation
  if (!inRange(c.freeWindowHours, 0, 168)) e['c.window'] = '0–168 hours'
  if (!inRange(c.lateFeePct, 0, 100)) e['c.fee'] = '0–100%'
  if (!inRange(c.noShowFee, 0, 10000)) e['c.noshow'] = 'Rs. 0–10,000'
  if (!inRange(c.noShowAfterMin, 5, 60)) e['c.after'] = '5–60 minutes'
  if (!inRange(c.blockAfterNoShows, 0, 10)) e['c.block'] = '0 (never) – 10'
  const hrs = d.reminders.map((r) => r.hoursBefore)
  d.reminders.forEach((r) => {
    if (!inRange(r.hoursBefore, 1, 336)) e[`rem.${r.id}`] = '1–336 hours before'
    else if (hrs.indexOf(r.hoursBefore) !== hrs.lastIndexOf(r.hoursBefore)) e[`rem.${r.id}`] = 'Duplicate reminder time'
    else if (!r.sms && !r.email && !r.whatsapp && !r.push) e[`rem.${r.id}`] = 'Pick at least one channel'
  })
  const w = d.waiting
  if (!inRange(w.notifyProviderAfterMin, 1, 30)) e['w.notify'] = '1–30 minutes'
  if (!inRange(w.escalateAfterMin, 2, 60)) e['w.esc'] = '2–60 minutes'
  else if (w.escalateAfterMin <= w.notifyProviderAfterMin) e['w.esc'] = 'Must be after the provider notification'
  if (!inRange(w.earlyJoinMin, 0, 30)) e['w.early'] = '0–30 minutes'
  const v = d.video
  if (!inRange(v.maxParticipants, 2, 12)) e['v.max'] = '2–12 participants'
  if (!inRange(v.minKbps, 100, 2000)) e['v.kbps'] = '100–2000 kbps'
  if (!inRange(v.guestLinkHours, 1, 168)) e['v.guest'] = '1–168 hours'
  d.textSla.forEach((s) => {
    if (!inRange(s.firstResponseMin, 5, 2880)) e[`sla.${s.id}`] = 'First response 5–2880 min'
    else if (!inRange(s.resolveHours, 1, 168)) e[`sla.${s.id}`] = 'Resolution 1–168 h'
    else if (s.firstResponseMin / 60 > s.resolveHours) e[`sla.${s.id}`] = 'First response must come before resolution'
  })
  if (!validTime(d.afterHours.start) || !validTime(d.afterHours.end)) e['ah.time'] = 'Use 24-hour HH:MM'
  if (!d.afterHours.autoReply.trim()) e['ah.reply'] = 'Auto-reply text is required'
  return e
}

export default function SchedulingSection() {
  const form = useSettingsForm('scheduling', validate)
  const e = form.errors
  const set = form.set
  return (
    <SectionShell form={form} icon={<CalendarClock />} title="Scheduling & visits" subtitle="Booking rules, cancellation and no-show policy, reminders, waiting room, video, text consult SLAs and after-hours routing.">
      {(d) => (
        <>
          <Panel id="booking" template="override" title="Booking rules" hint="Applies to patient self-booking in the portal and app. Front desk can override with a reason.">
            <Row label="Minimum notice" help="How soon before the slot a patient can book online." error={e['b.notice']}><NumberInput value={d.booking.minNoticeHours} onChange={(n) => set((x) => { x.booking.minNoticeHours = n })} suffix="hours" invalid={!!e['b.notice']} /></Row>
            <Row label="Book up to" help="Furthest date open for booking." error={e['b.advance']}><NumberInput value={d.booking.maxAdvanceDays} onChange={(n) => set((x) => { x.booking.maxAdvanceDays = n })} suffix="days ahead" invalid={!!e['b.advance']} /></Row>
            <Row label="Same-day booking closes at" help="Local time of each location." error={e['b.cutoff']}><Input value={d.booking.sameDayCutoff} onChange={(ev) => set((x) => { x.booking.sameDayCutoff = ev.target.value })} placeholder="17:00" className="font-mono" /></Row>
            <Row label="Default slot length" help="Providers can set their own in their schedule template." error={e['b.slot']}>
              <Select value={d.booking.defaultSlotMin} onChange={(ev) => set((x) => { x.booking.defaultSlotMin = Number(ev.target.value) })}>{[5, 10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} minutes</option>)}</Select>
            </Row>
            <Row label="Buffer between appointments" help="Time for notes and room turnover. Not bookable." error={e['b.buffer']}><NumberInput value={d.booking.bufferMin} onChange={(n) => set((x) => { x.booking.bufferMin = n })} suffix="minutes" invalid={!!e['b.buffer']} /></Row>
            <Row label="Double-booking" help="Overbooking is only ever done by staff, never by patients." error={e['b.overbook']}>
              <div className="space-y-2">
                <Select value={d.booking.doubleBooking} onChange={(ev) => set((x) => { x.booking.doubleBooking = ev.target.value as Scheduling['booking']['doubleBooking'] })}>
                  <option value="never">Never allow</option><option value="overbook-limit">Allow up to a daily limit</option><option value="provider-choice">Provider decides per session</option>
                </Select>
                {d.booking.doubleBooking === 'overbook-limit' && <NumberInput value={d.booking.maxOverbookPerDay} onChange={(n) => set((x) => { x.booking.maxOverbookPerDay = n })} suffix="per provider / day" invalid={!!e['b.overbook']} />}
              </div>
            </Row>
            <Row label="Patients can reschedule themselves" help="Within the free-cancellation window." error={e['b.resched']}>
              <div className="flex items-center gap-3"><Toggle checked={d.booking.patientReschedule} onChange={(v) => set((x) => { x.booking.patientReschedule = v })} />{d.booking.patientReschedule && <NumberInput className="flex-1" value={d.booking.rescheduleLimit} onChange={(n) => set((x) => { x.booking.rescheduleLimit = n })} suffix="times max" invalid={!!e['b.resched']} />}</div>
            </Row>
          </Panel>

          <Panel id="cancellation" title="Cancellation & no-show policy" hint="Shown to patients at booking and in the confirmation message. Fees are added to the next invoice, never charged silently.">
            <Row label="Free cancellation until" error={e['c.window']}><NumberInput value={d.cancellation.freeWindowHours} onChange={(n) => set((x) => { x.cancellation.freeWindowHours = n })} suffix="hours before" invalid={!!e['c.window']} /></Row>
            <Row label="Late cancellation fee" help="Percentage of the consultation fee." error={e['c.fee']}><NumberInput value={d.cancellation.lateFeePct} onChange={(n) => set((x) => { x.cancellation.lateFeePct = n })} suffix="%" invalid={!!e['c.fee']} /></Row>
            <Row label="No-show fee" error={e['c.noshow']}><NumberInput value={d.cancellation.noShowFee} onChange={(n) => set((x) => { x.cancellation.noShowFee = n })} prefix="Rs." invalid={!!e['c.noshow']} /></Row>
            <Row label="Mark as no-show after" help="Minutes after the start time with no check-in or video join." error={e['c.after']}><NumberInput value={d.cancellation.noShowAfterMin} onChange={(n) => set((x) => { x.cancellation.noShowAfterMin = n })} suffix="minutes" invalid={!!e['c.after']} /></Row>
            <Row label="Require staff booking after" help="Online booking is paused for patients with repeated no-shows in 12 months. 0 = never." error={e['c.block']}><NumberInput value={d.cancellation.blockAfterNoShows} onChange={(n) => set((x) => { x.cancellation.blockAfterNoShows = n })} suffix="no-shows" invalid={!!e['c.block']} /></Row>
            <Row label="Waive fees for follow-ups & RPM patients"><Toggle checked={d.cancellation.waiveFollowUps} onChange={(v) => set((x) => { x.cancellation.waiveFollowUps = v })} /></Row>
            <div className="mt-3 rounded-2xl bg-stone-50 border border-line p-4 text-[13px] leading-relaxed">
              <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-1">Patient sees</div>
              Free cancellation up to {Number.isFinite(d.cancellation.freeWindowHours) ? d.cancellation.freeWindowHours : '—'} hours before your appointment. Later cancellations are charged {Number.isFinite(d.cancellation.lateFeePct) ? d.cancellation.lateFeePct : '—'}% of the fee; missed appointments {Number.isFinite(d.cancellation.noShowFee) ? money(d.cancellation.noShowFee) : '—'}.{d.cancellation.waiveFollowUps && ' Follow-up visits are exempt.'}
            </div>
          </Panel>

          <Panel id="reminders" template="override" title="Reminder cadence" hint="Sent in the patient's preferred language through the templates in Communications. Quiet hours apply."
            action={<Button size="sm" variant="secondary" icon={<Plus className="size-3.5" />} disabled={d.reminders.length >= 5} onClick={() => set((x) => { x.reminders.push({ id: 'r' + Date.now(), hoursBefore: 48, sms: false, email: true, whatsapp: true, push: false }) })}>Add reminder</Button>}>
            <div className="-mx-5 md:-mx-6">
              <Table head={['When', 'SMS', 'Email', 'WhatsApp', 'Push', '']}>
                {[...d.reminders].sort((a, b) => (b.hoursBefore || 0) - (a.hoursBefore || 0)).map((r) => (
                  <tr key={r.id}>
                    <Td className="min-w-[180px]"><NumberInput value={r.hoursBefore} onChange={(n) => set((x) => { x.reminders.find((y) => y.id === r.id)!.hoursBefore = n })} suffix="h before" invalid={!!e[`rem.${r.id}`]} />{e[`rem.${r.id}`] && <FieldError>{e[`rem.${r.id}`]}</FieldError>}</Td>
                    {(['sms', 'email', 'whatsapp', 'push'] as const).map((ch) => <Td key={ch}><Checkbox checked={r[ch]} onChange={(v) => set((x) => { x.reminders.find((y) => y.id === r.id)![ch] = v })} /></Td>)}
                    <Td><Button size="sm" variant="ghost" aria-label="Remove reminder" disabled={d.reminders.length <= 1} onClick={() => set((x) => { x.reminders = x.reminders.filter((y) => y.id !== r.id) })}><Trash2 className="size-4" /></Button></Td>
                  </tr>
                ))}
              </Table>
            </div>
          </Panel>

          <Panel id="waiting" title="Virtual waiting room" hint="What happens while a patient waits for a video consult.">
            <Row label="Notify the provider after" help="Desktop and mobile push: “Rajesh has been waiting 5 min”." error={e['w.notify']}><NumberInput value={d.waiting.notifyProviderAfterMin} onChange={(n) => set((x) => { x.waiting.notifyProviderAfterMin = n })} suffix="minutes" invalid={!!e['w.notify']} /></Row>
            <Row label="Escalate after" error={e['w.esc']} help="Also see Notifications & escalation for multi-step rules.">
              <div className="space-y-2"><NumberInput value={d.waiting.escalateAfterMin} onChange={(n) => set((x) => { x.waiting.escalateAfterMin = n })} suffix="minutes" invalid={!!e['w.esc']} />
                <Select value={d.waiting.escalateTo} onChange={(ev) => set((x) => { x.waiting.escalateTo = ev.target.value })}>{['Department coordinator', 'Duty medical officer', 'Care concierge desk', 'Nurse in charge'].map((o) => <option key={o} value={o}>to {o}</option>)}</Select></div>
            </Row>
            <Row label="Patients can join early" error={e['w.early']}><NumberInput value={d.waiting.earlyJoinMin} onChange={(n) => set((x) => { x.waiting.earlyJoinMin = n })} suffix="min before" invalid={!!e['w.early']} /></Row>
            <Row label="Show queue position to patients"><Toggle checked={d.waiting.showQueuePosition} onChange={(v) => set((x) => { x.waiting.showQueuePosition = v })} /></Row>
          </Panel>

          <Panel id="video" template="override" title="Video consultations" hint="Peer-to-peer where possible, relayed through in-region TURN servers otherwise. Encrypted end to end.">
            <Row label="Maximum participants" help="Patient, clinicians, interpreter, family and guest specialists." error={e['v.max']}><NumberInput value={d.video.maxParticipants} onChange={(n) => set((x) => { x.video.maxParticipants = n })} suffix="people" invalid={!!e['v.max']} /></Row>
            <Row label="Record by default" help="Kept off. Recording also requires consent (see Privacy)."><Toggle checked={d.video.recordingDefault} onChange={(v) => set((x) => { x.video.recordingDefault = v })} /></Row>
            <Row label="Poor connection fallback" help="Triggered when bandwidth stays below the threshold for 10 seconds." error={e['v.kbps']}>
              <div className="space-y-2"><Segmented value={d.video.fallback} onChange={(v) => set((x) => { x.video.fallback = v })} options={[{ id: 'audio-only', label: 'Audio only' }, { id: 'low-res', label: 'Low-res video' }, { id: 'none', label: 'None' }]} />
                <NumberInput value={d.video.minKbps} onChange={(n) => set((x) => { x.video.minKbps = n })} prefix="below" suffix="kbps" invalid={!!e['v.kbps']} /></div>
            </Row>
            <Row label="Guest link expiry" help="Links for external specialists and family. Single-use, tied to one consult." error={e['v.guest']}><NumberInput value={d.video.guestLinkHours} onChange={(n) => set((x) => { x.video.guestLinkHours = n })} suffix="hours" invalid={!!e['v.guest']} /></Row>
            <Row label="Guests wait in a lobby" help="The clinician admits each guest."><Toggle checked={d.video.guestLobby} onChange={(v) => set((x) => { x.video.guestLobby = v })} /></Row>
            <Row label="Background blur on by default" help="Protects other patients visible behind the clinician."><Toggle checked={d.video.blurBackground} onChange={(v) => set((x) => { x.video.blurBackground = v })} /></Row>
          </Panel>

          <Panel id="textsla" title="Text consult SLAs" hint="Clocks pause outside clinic hours for Routine and Administrative. Breaches trigger the escalation rules.">
            <div className="-mx-5 md:-mx-6">
              <Table head={['Priority', 'First response', 'Resolve within']}>
                {d.textSla.map((s) => (
                  <tr key={s.id}>
                    <Td className="font-medium">{s.label}{e[`sla.${s.id}`] && <FieldError>{e[`sla.${s.id}`]}</FieldError>}</Td>
                    <Td className="min-w-[150px]"><NumberInput value={s.firstResponseMin} onChange={(n) => set((x) => { x.textSla.find((y) => y.id === s.id)!.firstResponseMin = n })} suffix="min" invalid={!!e[`sla.${s.id}`]} /></Td>
                    <Td className="min-w-[150px]"><NumberInput value={s.resolveHours} onChange={(n) => set((x) => { x.textSla.find((y) => y.id === s.id)!.resolveHours = n })} suffix="hours" invalid={!!e[`sla.${s.id}`]} /></Td>
                  </tr>
                ))}
              </Table>
            </div>
          </Panel>

          <Panel id="afterhours" title="After-hours routing" hint="Messages and callback requests outside clinic hours.">
            <Row label="After hours" help="Each location's local time." error={e['ah.time']}>
              <div className="grid grid-cols-2 gap-2"><Input value={d.afterHours.start} onChange={(ev) => set((x) => { x.afterHours.start = ev.target.value })} className="font-mono" aria-label="Start" /><Input value={d.afterHours.end} onChange={(ev) => set((x) => { x.afterHours.end = ev.target.value })} className="font-mono" aria-label="End" /></div>
            </Row>
            <Row label="Route urgent messages to">
              <Select value={d.afterHours.routing} onChange={(ev) => set((x) => { x.afterHours.routing = ev.target.value as Scheduling['afterHours']['routing'] })}><option value="on-call">On-call doctor (department roster)</option><option value="nurse-line">24×7 nurse line</option><option value="next-day">Queue for next morning</option></Select>
            </Row>
            <Row label="Emergency banner" help="“If this is an emergency call 102” pinned in chat after hours."><Toggle checked={d.afterHours.emergencyBanner} onChange={(v) => set((x) => { x.afterHours.emergencyBanner = v })} /></Row>
            <div className="pt-3">
              <span className="block text-[13px] font-medium text-ink/80 mb-1.5">Auto-reply</span>
              <Textarea value={d.afterHours.autoReply} onChange={(ev) => set((x) => { x.afterHours.autoReply = ev.target.value })} />
              {e['ah.reply'] && <FieldError>{e['ah.reply']}</FieldError>}
            </div>
          </Panel>

          <ManagedElsewhere to="/app/organization" title="Services, durations and prices" detail="Visit types and fees are managed in Organisation & services" />
        </>
      )}
    </SectionShell>
  )
}
