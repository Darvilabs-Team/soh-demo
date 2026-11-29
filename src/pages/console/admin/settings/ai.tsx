import { useState } from 'react'
import { BrainCircuit, OctagonPause, Play } from '../../../../components/icons'
import { AIBadge, Badge, Button, Confidence, HumanReviewNote, Segmented, Select, Table, Td, Textarea, Toggle } from '../../../../components/ui'
import { setAiOutage } from '../../../../lib/hooks'
import { cn } from '../../../../lib/utils'
import { LANG_NAME, type AIControls, type Lang } from '../../../../lib/mock/settings'
import { Chips, FieldError, LockedOn, NumberInput, Panel, Row, SectionShell, TemplateNote, TypedConfirm, inRange, useBrandText, useSettingsForm, type Errors } from './kit'

const MODELS: Record<AIControls['channel'], string[]> = {
  stable: ['soh-clinical-2026.10', 'soh-clinical-2026.07'],
  'early-access': ['soh-clinical-2026.12-rc2', 'soh-clinical-2026.10'],
}

function validate(d: AIControls): Errors {
  const e: Errors = {}
  d.features.forEach((f) => {
    const floor = f.audience === 'Patient' ? 0.8 : 0.6
    if (!inRange(f.minConfidence, floor, 0.99)) e[`f.${f.id}`] = `${f.audience === 'Patient' ? 'Patient-facing' : 'Clinician'} features need ${Math.round(floor * 100)}–99%`
  })
  if (!d.languages.includes('en')) e.languages = 'English must stay enabled (fallback language)'
  d.languages.forEach((l) => { if (!d.disclaimers[l]?.trim()) e[`disc.${l}`] = `Disclaimer in ${LANG_NAME[l]} is required while the language is enabled` })
  if (!MODELS[d.channel].includes(d.pinned)) e.pinned = 'Pick a model available on this channel'
  if (!inRange(d.promptRetentionDays, 0, 90)) e.retention = '0–90 days'
  return e
}

export default function AISection() {
  const form = useSettingsForm('ai', validate)
  const brandText = useBrandText()
  const [lang, setLang] = useState<Lang>('en')
  const [stop, setStop] = useState(false)
  const [resume, setResume] = useState(false)
  const e = form.errors
  const set = form.set
  const live = form.base
  return (
    <SectionShell form={form} icon={<BrainCircuit />} title="AI controls" subtitle="Which AI features run, how confident they must be, which model version, what patients are told — and an emergency stop. Clinicians always review AI output before it reaches a patient."
      actions={live && (live.killSwitch
        ? <Button variant="primary" icon={<Play className="size-4" />} onClick={() => setResume(true)}>Resume AI features</Button>
        : <Button variant="danger" icon={<OctagonPause className="size-4" />} onClick={() => setStop(true)}>Emergency stop</Button>)}>
      {(d) => (
        <>
          {live?.killSwitch && (
            <div id="kill" className="rounded-2xl bg-rose-600 text-white p-5 flex flex-col sm:flex-row sm:items-center gap-4 animate-fade-up">
              <OctagonPause className="size-8 shrink-0" />
              <div className="flex-1"><div className="font-semibold text-[15px]">All AI features are paused for every user</div><p className="text-[13px] text-white/85 mt-0.5">Scribe, drafting, symptom checker and anomaly detection are off. Clinical workflows continue manually. The console header shows the AI status.</p></div>
              <Button variant="secondary" onClick={() => setResume(true)}>Resume</Button>
            </div>
          )}

          <Panel id="features" title="Features" badge={<AIBadge>AI</AIBadge>} hint="Outputs below the confidence threshold are not shown — the clinician sees “No suggestion” instead.">
            <div className="-mx-5 md:-mx-6">
              <Table head={['Feature', 'Audience', 'Minimum confidence', '30-day use', 'Enabled']}>
                {d.features.map((f) => (
                  <tr key={f.id} className={cn(live?.killSwitch && 'opacity-50')}>
                    <Td className="min-w-[220px]"><div className="font-medium">{f.label}</div><div className="text-[12.5px] text-muted">{f.description}</div></Td>
                    <Td><Badge tone={f.audience === 'Patient' ? 'warning' : f.audience === 'Staff' ? 'neutral' : 'brand'}>{f.audience}</Badge></Td>
                    <Td className="min-w-[210px]">
                      <div className="flex items-center gap-3">
                        <input type="range" min={0.5} max={0.99} step={0.01} value={f.minConfidence} aria-label={`${f.label} minimum confidence`} onChange={(ev) => set((x) => { x.features.find((y) => y.id === f.id)!.minConfidence = Number(ev.target.value) })} className="w-24 accent-[var(--brand)]" />
                        <Confidence value={f.minConfidence} />
                      </div>
                      {e[`f.${f.id}`] && <FieldError>{e[`f.${f.id}`]}</FieldError>}
                    </Td>
                    <Td className="tabular-nums text-muted whitespace-nowrap">{f.usage30d.toLocaleString('en-IN')}</Td>
                    <Td><Toggle checked={f.enabled} onChange={(v) => set((x) => { x.features.find((y) => y.id === f.id)!.enabled = v })} /></Td>
                  </tr>
                ))}
              </Table>
            </div>
            <p className="text-[12.5px] text-muted mt-4">Lowering a threshold needs a second administrator's approval. Patient-facing features cannot go below 80%.</p>
          </Panel>

          <Panel id="guardrails" title="Guardrails" hint="Clinical safety and contractual commitments.">
            <div className="space-y-3">
              <LockedOn label="Mandatory human review" description="Every AI draft — notes, codes, replies, report explanations — needs a clinician to accept, edit or reject before it is saved or sent." why="Required by the platform's clinical safety case and the client specification (Appendix A). It cannot be turned off for any hospital." />
              <LockedOn label="Do not use our data for model training" description="Patient data, transcripts and prompts are never used to train or fine-tune any model, ours or a sub-processor's." why={<>Contractual: Data Processing Agreement §7.3 with Second Option Health and zero-retention terms with model providers.</>} />
              <TemplateNote locked />
              <div className="pt-2">
                <Row label="Redact PHI in AI logs" help="Names, MRNs, phone numbers and dates are masked in prompt/response logs used for quality review."><Toggle checked={d.phiRedaction} onChange={(v) => set((x) => { x.phiRedaction = v })} /></Row>
                <Row label="Keep redacted prompt logs for" help="For incident review. 0 = do not keep." error={e.retention}><NumberInput value={d.promptRetentionDays} onChange={(n) => set((x) => { x.promptRetentionDays = n })} suffix="days" invalid={!!e.retention} /></Row>
              </div>
            </div>
          </Panel>

          <Panel id="models" template="override" title="Models & languages" hint="Pin a model version so behaviour only changes when you choose. New versions are validated by the platform's clinical safety team first.">
            <Row label="Release channel" help={d.channel === 'early-access' ? <span className="text-amber-700">Early access models are validated but have less real-world use. Recommended for pilot departments only.</span> : 'Stable models have at least 60 days in production across hospitals.'}>
              <Segmented value={d.channel} onChange={(v) => set((x) => { x.channel = v; if (!MODELS[v].includes(x.pinned)) x.pinned = MODELS[v][0] })} options={[{ id: 'stable', label: 'Stable' }, { id: 'early-access', label: 'Early access' }]} />
            </Row>
            <Row label="Pinned model version" error={e.pinned}>
              <Select value={d.pinned} onChange={(ev) => set((x) => { x.pinned = ev.target.value })}>{MODELS[d.channel].map((m) => <option key={m} value={m}>{m}{m === MODELS[d.channel][0] ? ' (latest)' : ''}</option>)}</Select>
            </Row>
            <Row label="Languages" help="Scribe, drafting and patient tools in these languages. Others fall back to English." error={e.languages}>
              <Chips options={(['en', 'ne', 'hi'] as Lang[]).map((l) => ({ id: l, label: LANG_NAME[l] }))} value={d.languages} onChange={(v) => set((x) => { x.languages = v })} />
            </Row>
          </Panel>

          <Panel id="disclaimers" title="Patient-facing disclaimers" hint="Shown above every AI answer in the symptom checker and smart reports.">
            <Segmented value={lang} onChange={setLang} options={(['en', 'ne', 'hi'] as Lang[]).map((l) => ({ id: l, label: LANG_NAME[l] }))} className="mb-3" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Textarea lang={lang} value={d.disclaimers[lang]} onChange={(ev) => set((x) => { x.disclaimers[lang] = ev.target.value })} className="min-h-[130px]" />
                {e[`disc.${lang}`] && <FieldError>{e[`disc.${lang}`]}</FieldError>}
                <p className="text-[12px] text-muted mt-1">Use <span className="font-mono">{'{{hospital.name}}'}</span> — it follows your white-label name.</p>
              </div>
              <div className="rounded-2xl bg-canvas border border-line p-4">
                <div className="text-[12px] font-semibold uppercase tracking-wide text-muted mb-2">Preview</div>
                <div className="rounded-2xl bg-surface shadow-card p-4">
                  <AIBadge>AI guidance</AIBadge>
                  <p lang={lang} className="text-[13px] leading-relaxed mt-2 text-ink/80">{brandText(d.disclaimers[lang] || d.disclaimers.en)}</p>
                </div>
                <HumanReviewNote className="mt-3" />
              </div>
            </div>
          </Panel>

          <TypedConfirm open={stop} onClose={() => setStop(false)} title="Stop all AI features?" phrase="STOP AI" confirmLabel="Stop all AI now"
            body={<>Every AI feature turns off immediately for all users of this hospital. In-progress scribe sessions stop drafting; clinicians continue manually. Use this for a suspected model safety issue or data incident.</>}
            onConfirm={async (reason) => { const ok = await form.commit((x) => { x.killSwitch = true }, reason, 'All AI features paused'); if (ok) setAiOutage(true) }} />
          <TypedConfirm open={resume} onClose={() => setResume(false)} title="Resume AI features?" phrase="RESUME" confirmLabel="Resume" danger={false}
            body="Features return to their individual enabled state above."
            onConfirm={async (reason) => { const ok = await form.commit((x) => { x.killSwitch = false }, reason, 'AI features resumed'); if (ok) setAiOutage(false) }} />
        </>
      )}
    </SectionShell>
  )
}
