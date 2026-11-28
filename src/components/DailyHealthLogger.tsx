import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight, Brain, Camera, Check, Coffee, Droplets, Dumbbell, Flame, HeartPulse,
  Moon, Plus, Smile, Stethoscope, Trash2, Utensils,
} from 'lucide-react'
import { Badge, Button, Card, Field, Input, Progress } from './ui'
import { useT } from './PatientShell'
import {
  computeDailyWellness,
  FOOD_PRESETS,
  LOG_PRESETS,
  ORGAN_LIST,
  ORGANS,
  STRESS_TRIGGERS,
  twinApi,
  useTwinStore,
  type LogDomain,
  type OrganId,
} from '../lib/mock/bodyTwin'
import { useAiOutage, useToast } from '../lib/hooks'
import { cn } from '../lib/utils'

export const DOMAIN_META: Record<LogDomain, { label: string; short: string; icon: ReactNode; chipCls: string }> = {
  food: { label: 'Food & nutrition', short: 'Food', icon: <Utensils className="size-3.5" />, chipCls: 'bg-stone-100 text-ink/80 ring-stone-200' },
  stress: { label: 'Stress & mood', short: 'Stress', icon: <Brain className="size-3.5" />, chipCls: 'bg-stone-100 text-ink/80 ring-stone-200' },
  hydration: { label: 'Hydration', short: 'Water', icon: <Droplets className="size-3.5" />, chipCls: 'bg-stone-100 text-ink/80 ring-stone-200' },
  sleep: { label: 'Sleep & rest', short: 'Sleep', icon: <Moon className="size-3.5" />, chipCls: 'bg-stone-100 text-ink/80 ring-stone-200' },
  activity: { label: 'Activity & move', short: 'Activity', icon: <Dumbbell className="size-3.5" />, chipCls: 'bg-stone-100 text-ink/80 ring-stone-200' },
  symptom: { label: 'Symptoms & pain', short: 'Symptom', icon: <Stethoscope className="size-3.5" />, chipCls: 'bg-rose-50 text-rose-800 ring-rose-200' },
}

const MOOD_ITEMS = [
  { val: 1, emoji: '😣', label: 'Stressed' },
  { val: 2, emoji: '😕', label: 'Tense' },
  { val: 3, emoji: '😐', label: 'Okay' },
  { val: 4, emoji: '🙂', label: 'Calm' },
  { val: 5, emoji: '😄', label: 'Great' },
]

export function DailyWellnessTiles({
  activeDomain,
  onSelectDomain,
  subjectId,
}: {
  activeDomain?: LogDomain
  onSelectDomain?: (d: LogDomain) => void
  subjectId?: string
}) {
  const toast = useToast()
  const store = useTwinStore(subjectId)
  const [addingWater, setAddingWater] = useState(false)
  const w = useMemo(() => computeDailyWellness(store, subjectId), [store, subjectId])
  const moodObj = MOOD_ITEMS.find((m) => m.val === w.mood) ?? MOOD_ITEMS[2]
  const sodiumOver = w.sodiumMg > w.sodiumLimitMg * 0.85

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
      {/* 1. Nutrition & Sodium */}
      <div
        onClick={() => onSelectDomain?.('food')}
        className={cn(
          'rounded-2xl border p-3.5 bg-surface transition flex flex-col justify-between',
          onSelectDomain && 'cursor-pointer hover:border-brand',
          activeDomain === 'food' ? 'border-brand ring-2 ring-brand/15 bg-brand-50/20' : 'border-line',
        )}
      >
        <div className="flex items-center justify-between gap-1">
          <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted">
            <Utensils className="size-3.5 text-emerald-600" /> Food & Na⁺
          </span>
          {sodiumOver && <span className="size-2 rounded-full bg-amber-500" title="Near daily sodium limit" />}
        </div>
        <div className="mt-2">
          <div className="text-[18px] font-semibold tabular-nums leading-tight">
            {w.calories.toLocaleString()} <span className="text-[11.5px] font-normal text-muted">kcal</span>
          </div>
          <div className={cn('text-[11.5px] font-medium tabular-nums mt-0.5', sodiumOver ? 'text-amber-700' : 'text-muted')}>
            {w.sodiumMg.toLocaleString()} / {w.sodiumLimitMg.toLocaleString()} mg Na
          </div>
        </div>
        <Progress
          value={(w.sodiumMg / w.sodiumLimitMg) * 100}
          tone={w.sodiumMg > w.sodiumLimitMg ? 'danger' : sodiumOver ? 'warning' : 'success'}
          className="mt-2.5 h-1.5"
        />
      </div>

      {/* 2. Hydration with 1-tap +250mL */}
      <div
        onClick={() => onSelectDomain?.('hydration')}
        className={cn(
          'rounded-2xl border p-3.5 bg-surface transition flex flex-col justify-between',
          onSelectDomain && 'cursor-pointer hover:border-brand',
          activeDomain === 'hydration' ? 'border-brand ring-2 ring-brand/15 bg-brand-50/20' : 'border-line',
        )}
      >
        <div className="flex items-center justify-between gap-1">
          <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted">
            <Droplets className="size-3.5 text-sky-600" /> Hydration
          </span>
          <button
            disabled={addingWater}
            onClick={async (e) => {
              e.stopPropagation()
              setAddingWater(true)
              await twinApi.quickHydrate(250, 'Water')
              setAddingWater(false)
              toast.success('+250 mL water logged')
            }}
            className="h-5 px-1.5 rounded-md bg-sky-50 hover:bg-sky-100 text-sky-700 text-[10.5px] font-semibold cursor-pointer transition"
          >
            +250 mL
          </button>
        </div>
        <div className="mt-2">
          <div className="text-[18px] font-semibold tabular-nums leading-tight">
            {w.waterMl.toLocaleString()} <span className="text-[11.5px] font-normal text-muted">/ {w.waterTargetMl} mL</span>
          </div>
          <div className="text-[11.5px] text-muted mt-0.5">
            {Math.round(w.waterMl / 250)} glasses · fluid target
          </div>
        </div>
        <Progress
          value={(w.waterMl / w.waterTargetMl) * 100}
          tone={w.waterMl > w.waterTargetMl + 150 ? 'warning' : 'brand'}
          className="mt-2.5 h-1.5"
        />
      </div>

      {/* 3. Stress & Mood */}
      <div
        onClick={() => onSelectDomain?.('stress')}
        className={cn(
          'rounded-2xl border p-3.5 bg-surface transition flex flex-col justify-between',
          onSelectDomain && 'cursor-pointer hover:border-brand',
          activeDomain === 'stress' ? 'border-brand ring-2 ring-brand/15 bg-brand-50/20' : 'border-line',
        )}
      >
        <div className="flex items-center justify-between gap-1">
          <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted">
            <Brain className="size-3.5 text-violet-600" /> Stress & mood
          </span>
          <span className="text-base leading-none">{moodObj.emoji}</span>
        </div>
        <div className="mt-2">
          <div className="text-[18px] font-semibold tabular-nums leading-tight">
            {w.stressScore}<span className="text-[12px] font-normal text-muted">/10</span>{' '}
            <span className="text-[12.5px] font-medium text-ink/80">· {moodObj.label}</span>
          </div>
          <div className="text-[11.5px] text-muted mt-0.5">
            {w.stressScore >= 7 ? 'Elevated autonomic load' : w.stressScore >= 4 ? 'Moderate load' : 'Calm & balanced'}
          </div>
        </div>
        <Progress
          value={w.stressScore * 10}
          tone={w.stressScore >= 7 ? 'danger' : w.stressScore >= 5 ? 'warning' : 'success'}
          className="mt-2.5 h-1.5"
        />
      </div>

      {/* 4. Sleep */}
      <div
        onClick={() => onSelectDomain?.('sleep')}
        className={cn(
          'rounded-2xl border p-3.5 bg-surface transition flex flex-col justify-between',
          onSelectDomain && 'cursor-pointer hover:border-brand',
          activeDomain === 'sleep' ? 'border-brand ring-2 ring-brand/15 bg-brand-50/20' : 'border-line',
        )}
      >
        <div className="flex items-center justify-between gap-1">
          <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted">
            <Moon className="size-3.5 text-indigo-600" /> Last sleep
          </span>
        </div>
        <div className="mt-2">
          <div className="text-[18px] font-semibold tabular-nums leading-tight">
            {w.sleepHrs.toFixed(1)} <span className="text-[11.5px] font-normal text-muted">/ {w.sleepTargetHrs} hrs</span>
          </div>
          <div className="text-[11.5px] text-muted mt-0.5">
            {w.sleepHrs < 6 ? 'Below recovery target' : 'Restorative window'}
          </div>
        </div>
        <Progress
          value={(w.sleepHrs / w.sleepTargetHrs) * 100}
          tone={w.sleepHrs < 6 ? 'warning' : 'success'}
          className="mt-2.5 h-1.5"
        />
      </div>

      {/* 5. Activity */}
      <div
        onClick={() => onSelectDomain?.('activity')}
        className={cn(
          'rounded-2xl border p-3.5 bg-surface transition flex flex-col justify-between col-span-2 sm:col-span-1',
          onSelectDomain && 'cursor-pointer hover:border-brand',
          activeDomain === 'activity' ? 'border-brand ring-2 ring-brand/15 bg-brand-50/20' : 'border-line',
        )}
      >
        <div className="flex items-center justify-between gap-1">
          <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted">
            <Flame className="size-3.5 text-teal-600" /> Active move
          </span>
        </div>
        <div className="mt-2">
          <div className="text-[18px] font-semibold tabular-nums leading-tight">
            {w.activeMin} <span className="text-[11.5px] font-normal text-muted">/ {w.activeTargetMin} min</span>
          </div>
          <div className="text-[11.5px] text-muted mt-0.5">
            Daily gentle movement
          </div>
        </div>
        <Progress value={(w.activeMin / w.activeTargetMin) * 100} tone="success" className="mt-2.5 h-1.5" />
      </div>
    </div>
  )
}

export function HealthLogComposer({
  domain,
  onDomainChange,
  compact = false,
  onLoggedOrgan,
}: {
  domain: LogDomain
  onDomainChange: (d: LogDomain) => void
  compact?: boolean
  onLoggedOrgan?: (organ: OrganId) => void
}) {
  const toast = useToast()
  const [aiDown] = useAiOutage()
  const [saving, setSaving] = useState(false)
  const [scanningMeal, setScanningMeal] = useState(false)

  // Food state
  const [mealSlot, setMealSlot] = useState<'Breakfast' | 'Lunch' | 'Dinner' | 'Snack'>('Dinner')
  const [selectedFoodId, setSelectedFoodId] = useState<string>(FOOD_PRESETS[0].id)
  const [customFood, setCustomFood] = useState('')
  const [customKcal, setCustomKcal] = useState('540')
  const [sodiumTier, setSodiumTier] = useState<'low' | 'mod' | 'high'>('mod')

  // Stress & Mood state
  const [mood, setMood] = useState(2)
  const [stressScore, setStressScore] = useState(7)
  const [triggers, setTriggers] = useState<string[]>(['Work deadline'])
  const [stressNote, setStressNote] = useState('')

  // Sleep state
  const [sleepHrs, setSleepHrs] = useState(6.5)
  const [sleepQual, setSleepQual] = useState<'Restorative' | 'Interrupted' | 'Woke breathless'>('Interrupted')

  // Activity state
  const [actType, setActType] = useState('Gentle walk')
  const [actMin, setActMin] = useState(25)
  const [actEffort, setActEffort] = useState<'Light' | 'Moderate' | 'Vigorous'>('Light')

  // Symptom state
  const symptomPresets = useMemo(() => LOG_PRESETS.filter((p) => p.domain === 'symptom'), [])
  const [symPresetId, setSymPresetId] = useState(symptomPresets[0]?.id ?? 'ankle')
  const [customSym, setCustomSym] = useState('')
  const [symOrgan, setSymOrgan] = useState<OrganId>('heart')
  const [symSev, setSymSev] = useState(7)

  const handleSaveFood = async () => {
    setSaving(true)
    const preset = FOOD_PRESETS.find((f) => f.id === selectedFoodId)!
    const isCustom = customFood.trim().length > 0
    const kcal = isCustom ? Math.max(50, Number(customKcal) || 480) : preset.calories
    const na = isCustom ? (sodiumTier === 'high' ? 1150 : sodiumTier === 'mod' ? 580 : 210) : preset.sodiumMg
    const name = isCustom ? customFood.trim() : preset.name
    const impacts: Partial<Record<OrganId, number>> = isCustom
      ? sodiumTier === 'high'
        ? { kidneys: 14, heart: 12, vascular: 8 }
        : sodiumTier === 'low'
          ? { heart: -5, gut: -4 }
          : { gut: 4, liver: 4 }
      : preset.impacts

    const primaryOrgan = (Object.entries(impacts).sort((a, b) => Math.abs(b[1] ?? 0) - Math.abs(a[1] ?? 0))[0]?.[0] as OrganId) ?? 'gut'

    await twinApi.addHealthLog({
      sourceLabel: `Food Log · ${mealSlot}`,
      logDomain: 'food',
      mealSlot,
      calories: kcal,
      sodiumMg: na,
      metaChip: `${kcal} kcal · ${na.toLocaleString()} mg Na`,
      label: `${name} (${mealSlot})`,
      detail: isCustom
        ? `${mealSlot} logged (${kcal} kcal, ~${na} mg sodium) — correlated with metabolic & fluid balance.`
        : preset.detail,
      organImpacts: impacts,
      severity: na >= 950 ? 'high' : na >= 500 ? 'moderate' : 'info',
    })
    setSaving(false)
    setCustomFood('')
    toast.success(`Logged ${name} · updated Nutrition & 3D Body Twin`)
    onLoggedOrgan?.(primaryOrgan)
  }

  const handleAiPhotoMeal = async () => {
    if (aiDown) {
      toast.info('Photo estimate unavailable while AI services are degraded — enter meal manually below')
      return
    }
    setScanningMeal(true)
    await new Promise((r) => setTimeout(r, 950))
    setScanningMeal(false)
    setCustomFood('Photo scan: Tandoori chicken, jeera rice, dal & pickle')
    setCustomKcal('690')
    setSodiumTier('high')
    toast.info('Estimated 690 kcal & 980 mg Na — review & tap Log meal')
  }

  const handleSaveStress = async () => {
    setSaving(true)
    const moodObj = MOOD_ITEMS.find((m) => m.val === mood) ?? MOOD_ITEMS[2]
    const calming = stressScore <= 3 || triggers.some((t) => t.includes('breathing') || t.includes('meditation'))
    const impacts: Partial<Record<OrganId, number>> = calming && stressScore <= 4
      ? { brain: -8, heart: -6, gut: -4 }
      : {
          brain: Math.round(stressScore * 2.4),
          heart: Math.round(stressScore * 1.3),
          gut: Math.round(stressScore * 1.0),
        }

    await twinApi.addHealthLog({
      sourceLabel: 'Stress & Mood Check-in',
      logDomain: 'stress',
      stressScore,
      mood,
      metaChip: `Stress ${stressScore}/10 · ${moodObj.emoji} ${moodObj.label}`,
      label: calming && stressScore <= 4
        ? `Calm recovery check-in (${stressScore}/10 · ${moodObj.label})`
        : `Stress level ${stressScore}/10 · ${moodObj.label}${triggers.length ? ` (${triggers.join(', ')})` : ''}`,
      detail: stressNote.trim() || (calming && stressScore <= 4
        ? 'Parasympathetic recovery check-in — eases autonomic & cardiovascular workload.'
        : `Logged mood (${moodObj.label}) with triggers: ${triggers.join(', ') || 'General tension'}.`),
      organImpacts: impacts,
      severity: stressScore >= 7 ? 'high' : stressScore >= 5 ? 'moderate' : 'info',
    })
    setSaving(false)
    setStressNote('')
    toast.success(`Stress & mood (${stressScore}/10) logged · synced to 3D Brain & Heart axis`)
    onLoggedOrgan?.('brain')
  }

  const handleSaveSleep = async () => {
    setSaving(true)
    const poor = sleepHrs < 6 || sleepQual !== 'Restorative'
    const impacts: Partial<Record<OrganId, number>> = !poor
      ? { brain: -7, heart: -5 }
      : sleepQual === 'Woke breathless'
        ? { lungs: 20, heart: 14, brain: 14 }
        : { brain: 16, heart: 8 }

    await twinApi.addHealthLog({
      sourceLabel: 'Sleep & Recovery Log',
      logDomain: 'sleep',
      sleepHrs,
      metaChip: `${sleepHrs.toFixed(1)} hrs · ${sleepQual}`,
      label: `Sleep ${sleepHrs.toFixed(1)} hrs (${sleepQual})`,
      detail: sleepQual === 'Woke breathless'
        ? 'Nocturnal breathlessness reported — flagged for Heart Failure & Pulmonary correlation.'
        : !poor
          ? 'Restorative sleep duration supports autonomic HRV & cognitive recovery.'
          : 'Short or fragmented sleep increases sympathetic & metabolic load today.',
      organImpacts: impacts,
      severity: sleepQual === 'Woke breathless' ? 'high' : poor ? 'moderate' : 'info',
    })
    setSaving(false)
    toast.success(`Sleep (${sleepHrs.toFixed(1)} hrs) logged`)
    onLoggedOrgan?.(sleepQual === 'Woke breathless' ? 'lungs' : 'brain')
  }

  const handleSaveActivity = async () => {
    setSaving(true)
    const vigorousStrain = actEffort === 'Vigorous' && actMin >= 35
    const impacts: Partial<Record<OrganId, number>> = vigorousStrain
      ? { heart: 10, joints: 12, lungs: 8 }
      : { heart: -5, vascular: -6, joints: -5, liver: -4 }

    await twinApi.addHealthLog({
      sourceLabel: 'Activity & Exercise Log',
      logDomain: 'activity',
      activeMin: actMin,
      metaChip: `${actMin} min · ${actEffort}`,
      label: `${actType} (${actMin} min · ${actEffort})`,
      detail: vigorousStrain
        ? 'High-exertion session — monitor heart-rate recovery and joint comfort.'
        : 'Steady aerobic movement improves peripheral circulation, glycemic uptake & joint mobility.',
      organImpacts: impacts,
      severity: vigorousStrain ? 'moderate' : 'info',
    })
    setSaving(false)
    toast.success(`${actType} (${actMin} min) logged · circulation & mobility updated`)
    onLoggedOrgan?.('vascular')
  }

  const handleSaveSymptom = async () => {
    setSaving(true)
    const preset = symptomPresets.find((p) => p.id === symPresetId) ?? LOG_PRESETS[0]
    const isCustom = customSym.trim().length > 0
    const impacts = isCustom ? { [symOrgan]: 24 } : preset.impacts
    const primary = (Object.entries(impacts).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0]?.[0] as OrganId) ?? 'heart'

    await twinApi.addLog({
      label: isCustom ? customSym.trim() : preset.label,
      category: 'Symptom',
      logDomain: 'symptom',
      severity: symSev,
      detail: isCustom ? `Patient-logged symptom affecting ${ORGANS[symOrgan].name}.` : preset.detail,
      impacts,
    })
    setSaving(false)
    setCustomSym('')
    toast.ai(`Symptom logged → correlated with ${ORGANS[primary].name}`)
    onLoggedOrgan?.(primary)
  }

  return (
    <div className="space-y-4">
      {/* Category Selector Pills */}
      <div className="flex flex-wrap gap-1.5">
        {(['food', 'stress', 'hydration', 'sleep', 'activity', 'symptom'] as LogDomain[]).map((d) => {
          const m = DOMAIN_META[d]
          const active = domain === d
          return (
            <button
              key={d}
              onClick={() => onDomainChange(d)}
              className={cn(
                'h-9 px-3 rounded-xl text-[12.5px] font-semibold inline-flex items-center gap-1.5 border transition cursor-pointer',
                active ? 'bg-panel text-white border-panel shadow-xs' : 'bg-surface border-line text-ink/75 hover:border-stone-300 hover:text-ink',
              )}
            >
              {m.icon}
              <span>{compact ? m.short : m.label}</span>
            </button>
          )
        })}
      </div>

      {/* ---------------- 1. FOOD & MEALS ---------------- */}
      {domain === 'food' && (
        <div className="rounded-2xl border border-line bg-stone-50/50 p-4 space-y-3.5 animate-fade-up">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex p-0.5 rounded-xl bg-surface border border-line">
              {(['Breakfast', 'Lunch', 'Dinner', 'Snack'] as const).map((slot) => (
                <button
                  key={slot}
                  onClick={() => setMealSlot(slot)}
                  className={cn(
                    'h-7 px-2.5 rounded-lg text-[12px] font-medium transition cursor-pointer',
                    mealSlot === slot ? 'bg-brand text-white' : 'text-muted hover:text-ink',
                  )}
                >
                  {slot}
                </button>
              ))}
            </div>
            <Button size="sm" variant="secondary" disabled={aiDown} loading={scanningMeal} icon={<Camera className="size-3.5" />} onClick={handleAiPhotoMeal}>
              {aiDown ? 'Photo scan offline' : 'Photo estimate'}
            </Button>
          </div>

          <div>
            <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-1.5">Quick meals (with sodium & metabolic tags)</div>
            <div className="grid sm:grid-cols-2 gap-2">
              {FOOD_PRESETS.slice(0, compact ? 4 : 6).map((f) => {
                const on = selectedFoodId === f.id && !customFood
                return (
                  <button
                    key={f.id}
                    onClick={() => { setSelectedFoodId(f.id); setMealSlot(f.slot); setCustomFood('') }}
                    className={cn(
                      'text-left rounded-xl border p-2.5 transition cursor-pointer',
                      on ? 'border-brand bg-brand-50/60 ring-1 ring-brand/30' : 'border-line bg-surface hover:border-stone-300',
                    )}
                  >
                    <div className="text-[13px] font-semibold truncate">{f.name}</div>
                    <div className="flex items-center justify-between text-[11px] mt-0.5">
                      <span className="text-muted tabular-nums">{f.calories} kcal</span>
                      <span className={cn('font-semibold tabular-nums', f.sodiumMg >= 900 ? 'text-rose-600' : f.sodiumMg <= 300 ? 'text-emerald-700' : 'text-amber-700')}>
                        {f.sodiumMg} mg Na
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid sm:grid-cols-[1fr_110px_170px] gap-2.5 items-end">
            <Field label="Or custom meal / dish">
              <Input value={customFood} onChange={(e) => setCustomFood(e.target.value)} placeholder="e.g. Grilled roti, dal & achar" />
            </Field>
            <Field label="Calories">
              <Input type="number" value={customKcal} onChange={(e) => setCustomKcal(e.target.value)} />
            </Field>
            <Field label="Salt / sodium">
              <div className="grid grid-cols-3 gap-1 h-10 p-1 rounded-xl border border-line bg-surface">
                {([['low', 'Low'], ['mod', 'Med'], ['high', 'High']] as const).map(([id, lbl]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSodiumTier(id)}
                    className={cn('rounded-lg text-[11.5px] font-semibold cursor-pointer', sodiumTier === id ? 'bg-panel text-white' : 'text-muted')}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </Field>
          </div>

          <div className="flex justify-end">
            <Button loading={saving} icon={<Plus className="size-4" />} onClick={handleSaveFood}>
              Log {mealSlot.toLowerCase()}
            </Button>
          </div>
        </div>
      )}

      {/* ---------------- 2. STRESS & MOOD ---------------- */}
      {domain === 'stress' && (
        <div className="rounded-2xl border border-line bg-stone-50/50 p-4 space-y-3.5 animate-fade-up">
          <div className="grid sm:grid-cols-2 gap-4 items-center">
            <div>
              <div className="text-[12px] font-semibold text-ink/80 mb-2">How is your mood right now?</div>
              <div className="flex justify-between gap-1.5">
                {MOOD_ITEMS.map((m) => (
                  <button
                    key={m.val}
                    onClick={() => {
                      setMood(m.val)
                      if (m.val >= 4 && stressScore > 4) setStressScore(3)
                      if (m.val <= 2 && stressScore < 6) setStressScore(8)
                    }}
                    className={cn(
                      'flex-1 py-2 rounded-xl border text-center transition cursor-pointer',
                      mood === m.val ? 'border-brand bg-brand-50 ring-1 ring-brand/30' : 'border-line bg-surface hover:bg-stone-50',
                    )}
                  >
                    <div className="text-xl leading-none">{m.emoji}</div>
                    <div className="text-[10.5px] font-medium text-muted mt-1">{m.label}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[12.5px] mb-1.5">
                <span className="font-semibold text-ink/80">Stress level</span>
                <span className={cn('font-bold tabular-nums', stressScore >= 7 ? 'text-rose-600' : stressScore >= 4 ? 'text-amber-600' : 'text-emerald-600')}>
                  {stressScore} / 10
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={stressScore}
                onChange={(e) => setStressScore(Number(e.target.value))}
                className="w-full accent-[var(--brand)] cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-muted mt-0.5">
                <span>1 · Deeply calm</span>
                <span>10 · Overwhelmed</span>
              </div>
            </div>
          </div>

          <div>
            <div className="text-[11.5px] font-semibold uppercase tracking-wider text-muted mb-1.5">Triggers or recovery habits</div>
            <div className="flex flex-wrap gap-1.5">
              {STRESS_TRIGGERS.map((tr) => {
                const on = triggers.includes(tr)
                return (
                  <button
                    key={tr}
                    onClick={() => setTriggers((prev) => (on ? prev.filter((x) => x !== tr) : [...prev, tr]))}
                    className={cn(
                      'h-7 px-2.5 rounded-full text-[12px] font-medium border transition cursor-pointer',
                      on ? 'bg-panel text-white border-panel' : 'bg-surface border-line text-ink/75 hover:border-stone-300',
                    )}
                  >
                    {tr}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
            <Input
              className="flex-1"
              value={stressNote}
              onChange={(e) => setStressNote(e.target.value)}
              placeholder="Optional note — what happened or how your body feels…"
            />
            <Button loading={saving} icon={<Smile className="size-4" />} onClick={handleSaveStress}>
              Log stress & mood
            </Button>
          </div>
        </div>
      )}

      {/* ---------------- 3. HYDRATION ---------------- */}
      {domain === 'hydration' && (
        <div className="rounded-2xl border border-line bg-stone-50/50 p-4 space-y-3 animate-fade-up">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[13px] font-medium text-ink/85">Tap to log fluid intake (Heart Failure daily allowance: <b>1,750 mL</b>)</span>
            <Badge tone="info">Paced hydration</Badge>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {([
              [250, 'Glass of water', <Droplets key="w" className="size-4 text-sky-600" />],
              [500, 'Water bottle', <Droplets key="b" className="size-4 text-brand" />],
              [200, 'Unsweetened tea', <Coffee key="t" className="size-4 text-amber-700" />],
              [250, 'Electrolyte / broth', <HeartPulse key="e" className="size-4 text-rose-600" />],
            ] as const).map(([ml, label, ic]) => (
              <button
                key={label}
                onClick={async () => {
                  await twinApi.quickHydrate(ml, label)
                  toast.success(`Logged +${ml} mL (${label})`)
                  onLoggedOrgan?.('kidneys')
                }}
                className="rounded-xl border border-line bg-surface hover:border-brand hover:bg-brand-50/30 p-3 text-left transition cursor-pointer"
              >
                <div className="flex items-center justify-between">{ic}<span className="text-[12px] font-bold text-brand tabular-nums">+{ml} mL</span></div>
                <div className="text-[12.5px] font-semibold mt-1.5">{label}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ---------------- 4. SLEEP ---------------- */}
      {domain === 'sleep' && (
        <div className="rounded-2xl border border-line bg-stone-50/50 p-4 space-y-3.5 animate-fade-up">
          <div className="grid sm:grid-cols-2 gap-4 items-center">
            <div>
              <div className="flex items-center justify-between text-[13px] mb-1.5">
                <span className="font-semibold">Duration slept</span>
                <span className="font-bold tabular-nums text-indigo-700">{sleepHrs.toFixed(1)} hours</span>
              </div>
              <input
                type="range"
                min={3}
                max={10}
                step={0.5}
                value={sleepHrs}
                onChange={(e) => setSleepHrs(Number(e.target.value))}
                className="w-full accent-[var(--brand)] cursor-pointer"
              />
            </div>
            <div>
              <div className="text-[12px] font-semibold text-muted mb-1.5">Sleep quality</div>
              <div className="flex flex-wrap gap-1.5">
                {(['Restorative', 'Interrupted', 'Woke breathless'] as const).map((q) => (
                  <button
                    key={q}
                    onClick={() => setSleepQual(q)}
                    className={cn(
                      'h-8 px-3 rounded-xl text-[12px] font-semibold border cursor-pointer transition',
                      sleepQual === q ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-surface border-line text-ink/80',
                    )}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="flex justify-end">
            <Button loading={saving} icon={<Moon className="size-4" />} onClick={handleSaveSleep}>
              Log sleep
            </Button>
          </div>
        </div>
      )}

      {/* ---------------- 5. ACTIVITY ---------------- */}
      {domain === 'activity' && (
        <div className="rounded-2xl border border-line bg-stone-50/50 p-4 space-y-3.5 animate-fade-up">
          <div className="flex flex-wrap gap-1.5">
            {['Gentle walk', 'Brisk walk', 'Yoga & breathing', 'Stairs', 'Physiotherapy'].map((a) => (
              <button
                key={a}
                onClick={() => setActType(a)}
                className={cn(
                  'h-8 px-3 rounded-full text-[12px] font-semibold border cursor-pointer transition',
                  actType === a ? 'bg-brand text-white border-brand' : 'bg-surface border-line text-ink/80',
                )}
              >
                {a}
              </button>
            ))}
          </div>
          <div className="grid sm:grid-cols-[1fr_auto_auto] gap-3 items-center">
            <div>
              <div className="flex justify-between text-[12.5px] mb-1">
                <span className="font-medium">Duration</span>
                <span className="font-bold tabular-nums">{actMin} min</span>
              </div>
              <input type="range" min={10} max={90} step={5} value={actMin} onChange={(e) => setActMin(Number(e.target.value))} className="w-full accent-[var(--brand)] cursor-pointer" />
            </div>
            <div className="inline-flex p-0.5 rounded-xl bg-surface border border-line">
              {(['Light', 'Moderate', 'Vigorous'] as const).map((ef) => (
                <button
                  key={ef}
                  onClick={() => setActEffort(ef)}
                  className={cn('h-8 px-2.5 rounded-lg text-[12px] font-medium cursor-pointer', actEffort === ef ? 'bg-panel text-white' : 'text-muted')}
                >
                  {ef}
                </button>
              ))}
            </div>
            <Button loading={saving} icon={<Check className="size-4" />} onClick={handleSaveActivity}>
              Log activity
            </Button>
          </div>
        </div>
      )}

      {/* ---------------- 6. SYMPTOMS ---------------- */}
      {domain === 'symptom' && (
        <div className="rounded-2xl border border-line bg-stone-50/50 p-4 space-y-3.5 animate-fade-up">
          <div className="flex flex-wrap gap-1.5">
            {symptomPresets.map((p) => (
              <button
                key={p.id}
                onClick={() => { setSymPresetId(p.id); setSymSev(p.defaultSeverity); setCustomSym('') }}
                className={cn(
                  'h-8 px-3 rounded-full text-[12px] font-medium border cursor-pointer transition',
                  symPresetId === p.id && !customSym ? 'bg-rose-600 text-white border-rose-600' : 'bg-surface border-line text-ink/80',
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="grid sm:grid-cols-[1fr_170px_140px] gap-2.5 items-end">
            <Field label="Or custom symptom">
              <Input value={customSym} onChange={(e) => setCustomSym(e.target.value)} placeholder="e.g. Palpitations after tea" />
            </Field>
            <Field label="Body system">
              <select
                value={symOrgan}
                onChange={(e) => setSymOrgan(e.target.value as OrganId)}
                className="w-full h-10 px-2.5 rounded-xl border border-line bg-surface text-[13px] outline-none"
              >
                {ORGAN_LIST.map((id) => <option key={id} value={id}>{ORGANS[id].name.split(' & ')[0]}</option>)}
              </select>
            </Field>
            <Field label={`Severity: ${symSev}/10`}>
              <input type="range" min={1} max={10} value={symSev} onChange={(e) => setSymSev(Number(e.target.value))} className="w-full h-10 accent-[var(--brand)] cursor-pointer" />
            </Field>
          </div>
          <div className="flex justify-end">
            <Button loading={saving} icon={<Plus className="size-4" />} onClick={handleSaveSymptom}>
              Log symptom
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

export function DashboardHealthLogCard({ memberName, memberId }: { memberName: string; memberId?: string }) {
  const nav = useNavigate()
  const toast = useToast()
  const t = useT()
  const store = useTwinStore(memberId)
  const [domain, setDomain] = useState<LogDomain>('food')
  const [composerOpen, setComposerOpen] = useState(false)

  const recentLogs = store.logs.slice(0, 3)

  return (
    <Card className="p-5 space-y-4 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="size-8 rounded-md bg-stone-100 text-ink/75 grid place-items-center shrink-0 mt-0.5">
            <Utensils className="size-4" />
          </span>
          <div>
            <h2 className="font-semibold text-[15px] tracking-tight">{t('Daily health & lifestyle log')}</h2>
            <p className="text-[12.5px] text-muted mt-0.5">
              Tap any tracker below to log meals, water, stress, sleep or symptoms for {memberName.split(' ')[0]}.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button size="sm" variant={composerOpen ? 'ghost' : 'primary'} onClick={() => setComposerOpen((o) => !o)}>
            {composerOpen ? 'Close' : '+ Log entry'}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => nav('/portal/log')}>
            Journal ({store.logs.length}) <ArrowRight className="size-3.5" />
          </Button>
        </div>
      </div>

      {/* 5 Wellness & Clinical Daily Trackers */}
      <DailyWellnessTiles
        subjectId={memberId}
        activeDomain={composerOpen ? domain : undefined}
        onSelectDomain={(d) => { setDomain(d); setComposerOpen(true) }}
      />

      {/* Multi-Category Quick Logger — expands cleanly on demand */}
      {composerOpen && (
        <HealthLogComposer
          domain={domain}
          onDomainChange={setDomain}
          compact
        />
      )}

      {/* Compact Recent Entries List */}
      <div className="pt-3 border-t border-line">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11.5px] font-medium text-muted">Recent entries</span>
          <button onClick={() => nav('/portal/body-map')} className="text-[12px] font-medium text-brand-700 hover:underline cursor-pointer">
            View organ correlation →
          </button>
        </div>
        <div className="divide-y divide-line">
          {recentLogs.map((l) => {
            const dMeta = DOMAIN_META[l.logDomain ?? 'symptom']
            const organs = Object.entries(l.organImpacts) as [OrganId, number][]
            return (
              <div key={l.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0 flex items-center gap-2.5 flex-1">
                  <span className={cn('inline-flex items-center px-2 h-5 rounded text-[11px] font-medium ring-1 ring-inset shrink-0', dMeta.chipCls)}>
                    {dMeta.short}
                  </span>
                  <span className="text-[13px] font-medium text-ink truncate">{l.label}</span>
                  {l.metaChip && <span className="text-[11.5px] text-muted tabular-nums hidden sm:inline">· {l.metaChip}</span>}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {organs.slice(0, 2).map(([oid, pts]) => (
                    <button
                      key={oid}
                      onClick={() => nav(`/portal/body-map?organ=${oid}`)}
                      className={cn(
                        'px-1.5 py-0.5 rounded text-[11px] font-medium border cursor-pointer transition',
                        pts < 0
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-stone-50 border-line text-ink/75 hover:border-stone-300',
                      )}
                    >
                      {ORGANS[oid].name.split(' & ')[0]} {pts > 0 ? `+${pts}` : pts}
                    </button>
                  ))}
                  <button
                    onClick={async () => { await twinApi.removeLog(l.id); toast.info('Entry removed') }}
                    className="p-1 rounded text-muted hover:text-rose-600 cursor-pointer"
                    aria-label="Delete log"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </Card>
  )
}
