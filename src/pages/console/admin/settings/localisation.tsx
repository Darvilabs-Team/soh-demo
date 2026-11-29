import { Globe2 } from '../../../../components/icons'
import { Badge, Segmented, Select, Table, Td } from '../../../../components/ui'
import { LANG_NAME, type Lang, type Localisation } from '../../../../lib/mock/settings'
import { Chips, ManagedElsewhere, Panel, Row, SectionShell, useSettingsForm, type Errors } from './kit'

const TZ = ['Asia/Kathmandu (UTC+05:45)', 'Asia/Kolkata (UTC+05:30)', 'Asia/Dhaka (UTC+06:00)', 'Asia/Thimphu (UTC+06:00)', 'Asia/Dubai (UTC+04:00)']
const NE_DIGITS = '०१२३४५६७८९'

function validate(d: Localisation): Errors {
  const e: Errors = {}
  if (!d.languages.includes('en')) e.languages = 'English must stay enabled (fallback for untranslated text)'
  d.locations.forEach((l) => { if (!d.languages.includes(l.language)) e[`loc.${l.id}`] = `${LANG_NAME[l.language]} is not enabled` })
  if (d.currency === 'INR' && (d.currencySymbol === 'रू' || d.currencySymbol === 'NPR')) e.symbol = 'Symbol does not match INR'
  if (d.currency === 'NPR' && d.currencySymbol === '₹') e.symbol = 'Symbol does not match NPR'
  return e
}

function fmtNumber(n: number, f: Localisation['numberFormat']) {
  return f === 'south-asian' ? n.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : n.toLocaleString('en-US', { minimumFractionDigits: 2 })
}
function fmtDate(f: Localisation['dateFormat']) {
  return { 'DD/MM/YYYY': '27/11/2026', 'MM/DD/YYYY': '11/27/2026', 'YYYY-MM-DD': '2026-11-27', 'D MMM YYYY': '27 Nov 2026' }[f]
}

export default function LocalisationSection() {
  const form = useSettingsForm('localisation', validate)
  const e = form.errors
  const set = form.set
  return (
    <SectionShell form={form} icon={<Globe2 />} title="Localisation" subtitle="Languages, calendars, time zones and number formats for staff screens, patient apps, messages and documents.">
      {(d) => {
        const money = `${d.currencySymbol}${d.currencySymbol.length > 1 ? ' ' : ''}${fmtNumber(1234567.5, d.numberFormat)}`
        const time = d.timeFormat === '12h' ? '2:45 PM' : '14:45'
        return (
          <>
            <Panel id="languages" template="override" title="Languages" hint="Languages offered to patients and staff. Untranslated strings fall back to English.">
              <Row label="Enabled languages" error={e.languages}>
                <Chips options={(['en', 'ne', 'hi'] as Lang[]).map((l) => ({ id: l, label: LANG_NAME[l] }))} value={d.languages} onChange={(v) => set((x) => { x.languages = v })} />
              </Row>
              <div className="mt-3"><ManagedElsewhere to="/app/branding" title="Portal translations" detail="Patient portal wording per language — Branding → Languages" /></div>
            </Panel>

            <Panel id="locations" title="Per location" hint="Default language for kiosks, printed documents and new patients registered at the location. Appointment times always show in the location's zone.">
              <div className="-mx-5 md:-mx-6">
                <Table head={['Location', 'Default language', 'Time zone']}>
                  {d.locations.map((l) => (
                    <tr key={l.id}>
                      <Td className="font-medium whitespace-nowrap">{l.name}</Td>
                      <Td className="min-w-[150px]"><Select className="h-9" value={l.language} onChange={(ev) => set((x) => { x.locations.find((y) => y.id === l.id)!.language = ev.target.value as Lang })}>{(['en', 'ne', 'hi'] as Lang[]).map((g) => <option key={g} value={g}>{LANG_NAME[g]}</option>)}</Select>{e[`loc.${l.id}`] && <p className="text-[12px] text-rose-600 mt-1" data-invalid="true">{e[`loc.${l.id}`]}</p>}</Td>
                      <Td className="min-w-[230px]"><Select className="h-9" value={l.timezone} onChange={(ev) => set((x) => { x.locations.find((y) => y.id === l.id)!.timezone = ev.target.value })}>{TZ.map((t) => <option key={t}>{t}</option>)}</Select></Td>
                    </tr>
                  ))}
                </Table>
              </div>
            </Panel>

            <Panel id="formats" title="Formats" hint="Applies to the console, patient apps, messages and PDFs.">
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-6">
                <div>
                  <Row label="Date format"><Select value={d.dateFormat} onChange={(ev) => set((x) => { x.dateFormat = ev.target.value as Localisation['dateFormat'] })}>{(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'D MMM YYYY'] as const).map((f) => <option key={f}>{f}</option>)}</Select></Row>
                  <Row label="Calendar" help="Bikram Sambat (BS) is the official calendar in Nepal. Dates are stored in AD; BS is a display layer.">
                    <Segmented value={d.calendar} onChange={(v) => set((x) => { x.calendar = v })} options={[{ id: 'ad', label: 'AD' }, { id: 'bs', label: 'BS' }, { id: 'both', label: 'Both' }]} />
                  </Row>
                  <Row label="Time"><Segmented value={d.timeFormat} onChange={(v) => set((x) => { x.timeFormat = v })} options={[{ id: '12h', label: '12-hour' }, { id: '24h', label: '24-hour' }]} /></Row>
                  <Row label="Number grouping" help="South Asian grouping shows lakh and crore."><Segmented value={d.numberFormat} onChange={(v) => set((x) => { x.numberFormat = v })} options={[{ id: 'south-asian', label: '12,34,567' }, { id: 'international', label: '1,234,567' }]} /></Row>
                  <Row label="Currency" error={e.symbol}>
                    <div className="grid grid-cols-2 gap-2">
                      <Select value={d.currency} onChange={(ev) => set((x) => { x.currency = ev.target.value as Localisation['currency']; x.currencySymbol = x.currency === 'INR' ? '₹' : 'Rs.' })}><option value="NPR">NPR</option><option value="INR">INR</option></Select>
                      <Select value={d.currencySymbol} onChange={(ev) => set((x) => { x.currencySymbol = ev.target.value as Localisation['currencySymbol'] })} aria-label="Symbol">{(d.currency === 'INR' ? ['₹', 'Rs.'] : ['Rs.', 'रू', 'NPR']).map((s) => <option key={s}>{s}</option>)}</Select>
                    </div>
                  </Row>
                  <Row label="Week starts on"><Segmented value={d.weekStart} onChange={(v) => set((x) => { x.weekStart = v })} options={[{ id: 'sunday', label: 'Sunday' }, { id: 'monday', label: 'Monday' }]} /></Row>
                </div>
                <div className="rounded-2xl bg-stone-50 border border-line p-4 self-start lg:sticky lg:top-4">
                  <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-3">Preview</div>
                  <dl className="space-y-3 text-[13.5px]">
                    <div><dt className="text-[12px] text-muted">Appointment</dt><dd className="font-medium tabular-nums">
                      {d.calendar !== 'bs' && <span>{fmtDate(d.dateFormat)}</span>}
                      {d.calendar === 'both' && <span className="text-muted"> · </span>}
                      {d.calendar !== 'ad' && <span>११ मंसिर २०८३</span>}
                      <span className="text-muted">, {time}</span>
                    </dd></div>
                    <div><dt className="text-[12px] text-muted">Invoice total</dt><dd className="font-medium tabular-nums">{money}</dd></div>
                    <div><dt className="text-[12px] text-muted">In Nepali numerals</dt><dd className="font-medium">{'1234567'.replace(/\d/g, (x) => NE_DIGITS[Number(x)])}</dd></div>
                    <div><dt className="text-[12px] text-muted">Week view</dt><dd className="flex gap-1 mt-1">{(d.weekStart === 'sunday' ? ['S', 'M', 'T', 'W', 'T', 'F', 'S'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S']).map((x, i) => <span key={i} className="size-6 rounded-md bg-surface border border-line grid place-items-center text-[11px]">{x}</span>)}</dd></div>
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-1.5">{d.languages.map((l) => <Badge key={l} tone="brand">{LANG_NAME[l]}</Badge>)}</div>
                </div>
              </div>
            </Panel>
          </>
        )
      }}
    </SectionShell>
  )
}
