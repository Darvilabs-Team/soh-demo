import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity, AlertTriangle, ArrowLeft, ArrowRight, Check, ChevronRight, Globe, Info, Layers, Mic, Phone, RotateCcw, Send, Share2, ShieldAlert, Stethoscope, User, Watch,
} from '../../components/icons'
import { AIBadge, Avatar, Badge, Button, Card, Confidence, PageHeader } from '../../components/ui'
import { usePortalMember } from '../../components/PatientShell'
import { useTwinStore } from '../../lib/mock/bodyTwin'
import { api } from '../../lib/api'
import { fromAiLang, toAiLang, useAction, useAiOutage, useBrand, useLang } from '../../lib/hooks'
import { cn } from '../../lib/utils'
import { shareSymptomReport, transcribeVoice } from '../../lib/mock/portal1'
import { ListenButton, symptomSpeech } from '../../lib/mock/portal3'

type Lang = 'en' | 'ne' | 'hi'
type Result = Awaited<ReturnType<typeof api.symptomCheck>>

const MAIN = ['Chest pain', 'Fever', 'Cough', 'Headache', 'Rash', 'Breathlessness', 'Stomach pain', 'Dizziness', 'Joint pain', 'Sore throat']
const DURATION = ['Less than 24 hours', '1–3 days', '4–7 days', '1–4 weeks', 'More than a month']
const ASSOC = ['Sweating', 'Nausea', 'Pain spreading to arm/jaw', 'Swelling in legs', 'Cough', 'Fever', 'Palpitations', 'Fainting', 'Vomiting', 'None of these']
const RISK = ['Heart disease', 'High blood pressure', 'Diabetes', 'Smoker', 'Over 60', 'Pregnant', 'Kidney disease', 'None']

type Strings = { [K in 'hello' | 'who' | 'main' | 'mainHint' | 'duration' | 'severity' | 'assoc' | 'risk' | 'next' | 'back' | 'analyse' | 'speak' | 'listening' | 'type' | 'mild' | 'severe' | 'someone' | 'step' | 'of' | 'disclaimer']: string } & { chips: Record<string, string> }
const T: Record<Lang, Strings> = {
  en: {
    hello: 'Hi, I’m Meridian’s AI health assistant. I’ll ask a few short questions to understand what’s going on and suggest the safest next step.',
    who: 'Who are these symptoms for?', main: 'What’s the main symptom bothering you?', mainHint: 'Choose one, or describe it in your own words',
    duration: 'How long has this been going on?', severity: 'How severe is it right now?', assoc: 'Are you also experiencing any of these?', risk: 'Do any of these apply?',
    next: 'Continue', back: 'Back', analyse: 'Check my symptoms', speak: 'Speak', listening: 'Listening…', type: 'Or type here…', mild: 'Mild', severe: 'Worst imaginable',
    someone: 'Someone else', step: 'Step', of: 'of', disclaimer: 'This AI symptom checker gives general guidance only and is not a medical diagnosis. If you think you are having an emergency, call 102 immediately.',
    chips: {},
  },
  ne: {
    hello: 'नमस्ते, म मेरिडियनको एआई स्वास्थ्य सहायक हुँ। के भइरहेको छ बुझ्न केही छोटा प्रश्न सोध्छु र सबैभन्दा सुरक्षित अर्को कदम सुझाउँछु।',
    who: 'यी लक्षणहरू कसका लागि हुन्?', main: 'तपाईंलाई सबैभन्दा बढी के समस्या छ?', mainHint: 'एउटा छान्नुहोस्, वा आफ्नै शब्दमा लेख्नुहोस्',
    duration: 'यो कति समयदेखि भइरहेको छ?', severity: 'अहिले कति गम्भीर छ?', assoc: 'के तपाईंलाई यीमध्ये कुनै पनि छ?', risk: 'के यीमध्ये कुनै लागू हुन्छ?',
    next: 'अगाडि बढ्नुहोस्', back: 'पछाडि', analyse: 'मेरा लक्षणहरू जाँच्नुहोस्', speak: 'बोल्नुहोस्', listening: 'सुनिँदैछ…', type: 'वा यहाँ टाइप गर्नुहोस्…', mild: 'हल्का', severe: 'अत्यन्त गम्भीर',
    someone: 'अरू कोही', step: 'चरण', of: 'मध्ये', disclaimer: 'यो एआई लक्षण जाँचकले सामान्य मार्गदर्शन मात्र दिन्छ, यो चिकित्सा निदान होइन। आपतकालीन अवस्था लागेमा तुरुन्त १०२ मा फोन गर्नुहोस्।',
    chips: { 'Chest pain': 'छाती दुख्ने', Fever: 'ज्वरो', Cough: 'खोकी', Headache: 'टाउको दुख्ने', Rash: 'छालामा बिमिरा', Breathlessness: 'सास फेर्न गाह्रो', 'Stomach pain': 'पेट दुख्ने', Dizziness: 'रिंगटा', 'Joint pain': 'जोर्नी दुख्ने', 'Sore throat': 'घाँटी दुख्ने' },
  },
  hi: {
    hello: 'नमस्ते, मैं मेरिडियन का एआई स्वास्थ्य सहायक हूँ। क्या हो रहा है यह समझने के लिए मैं कुछ छोटे सवाल पूछूँगा और सबसे सुरक्षित अगला कदम सुझाऊँगा।',
    who: 'ये लक्षण किसके लिए हैं?', main: 'आपको सबसे ज़्यादा कौन-सा लक्षण परेशान कर रहा है?', mainHint: 'एक चुनें, या अपने शब्दों में बताएँ',
    duration: 'यह कब से हो रहा है?', severity: 'अभी यह कितना गंभीर है?', assoc: 'क्या आपको इनमें से कुछ और भी हो रहा है?', risk: 'क्या इनमें से कुछ आप पर लागू होता है?',
    next: 'आगे बढ़ें', back: 'पीछे', analyse: 'मेरे लक्षण जाँचें', speak: 'बोलें', listening: 'सुन रहा हूँ…', type: 'या यहाँ लिखें…', mild: 'हल्का', severe: 'असहनीय',
    someone: 'कोई और', step: 'चरण', of: 'में से', disclaimer: 'यह एआई लक्षण जाँचक केवल सामान्य मार्गदर्शन देता है, यह चिकित्सीय निदान नहीं है। आपात स्थिति लगे तो तुरंत 102 पर कॉल करें।',
    chips: { 'Chest pain': 'सीने में दर्द', Fever: 'बुखार', Cough: 'खाँसी', Headache: 'सिरदर्द', Rash: 'चकत्ते', Breathlessness: 'साँस फूलना', 'Stomach pain': 'पेट दर्द', Dizziness: 'चक्कर', 'Joint pain': 'जोड़ों में दर्द', 'Sore throat': 'गले में खराश' },
  },
}
// Answer options and the triage result, translated. Values sent to the API stay in English.
const OPTS: Record<Lang, Record<string, string>> = { en: {}, ne: { 'Less than 24 hours': '२४ घण्टाभन्दा कम', '1–3 days': '१–३ दिन', '4–7 days': '४–७ दिन', '1–4 weeks': '१–४ हप्ता', 'More than a month': 'एक महिनाभन्दा बढी', 'Sweating': 'पसिना आउने', 'Nausea': 'वाकवाकी', 'Pain spreading to arm/jaw': 'हात/बङ्गारातिर फैलिने दुखाइ', 'Swelling in legs': 'खुट्टा सुन्निने', 'Palpitations': 'मुटु धड्किने', 'Fainting': 'बेहोस हुने', 'Vomiting': 'बान्ता', 'None of these': 'यीमध्ये कुनै छैन', 'Heart disease': 'मुटुरोग', 'High blood pressure': 'उच्च रक्तचाप', 'Diabetes': 'मधुमेह', 'Smoker': 'धूम्रपान गर्ने', 'Over 60': '६० वर्षभन्दा माथि', 'Pregnant': 'गर्भवती', 'Kidney disease': 'मृगौला रोग', 'None': 'कुनै छैन' }, hi: { 'Less than 24 hours': '24 घंटे से कम', '1–3 days': '1–3 दिन', '4–7 days': '4–7 दिन', '1–4 weeks': '1–4 हफ़्ते', 'More than a month': 'एक महीने से ज़्यादा', 'Sweating': 'पसीना आना', 'Nausea': 'मतली', 'Pain spreading to arm/jaw': 'बाँह/जबड़े तक फैलता दर्द', 'Swelling in legs': 'पैरों में सूजन', 'Palpitations': 'धड़कन तेज़ होना', 'Fainting': 'बेहोशी', 'Vomiting': 'उल्टी', 'None of these': 'इनमें से कोई नहीं', 'Heart disease': 'हृदय रोग', 'High blood pressure': 'उच्च रक्तचाप', 'Diabetes': 'मधुमेह', 'Smoker': 'धूम्रपान करते हैं', 'Over 60': '60 वर्ष से अधिक', 'Pregnant': 'गर्भवती', 'Kidney disease': 'किडनी रोग', 'None': 'कोई नहीं' } }
type ResultText = { title: string; summary: string; conditions: string[]; next: string[] }
const RESULT_T: Record<'ne' | 'hi', Record<Result['urgency'], ResultText>> = {
  ne: {
    emergency: { title: 'तुरुन्त आपतकालीन उपचार लिनुहोस्', summary: 'सास फेर्न गाह्रो हुँदै छाती दुख्नु मुटुको गम्भीर समस्याको संकेत हुन सक्छ।', conditions: ['तीव्र कोरोनरी सिन्ड्रोम', 'हृदयघात (हार्ट फेलियर) बिग्रिनु', 'चिन्ता / प्यानिक अट्याक'], next: ['आपतकालीन सेवामा फोन गर्नुहोस् वा नजिकको आकस्मिक विभागमा जानुहोस्', 'आफैं गाडी नचलाउनुहोस्', 'आपतकालीन सेवाले भनेअनुसार गर्नुहोस्; उनीहरूले नभनेसम्म नयाँ औषधि नखानुहोस्'] },
    consult: { title: '२४ घण्टाभित्र परामर्श बुक गर्नुहोस्', summary: 'तपाईंका लक्षणहरू आफैं निको हुने भाइरल रोगसँग बढी मिल्छन्, तर डाक्टरले हेर्नुपर्छ।', conditions: ['भाइरल माथिल्लो श्वासप्रश्वास संक्रमण', 'एलर्जिक राइनाइटिस', 'तीव्र साइनुसाइटिस'], next: ['इन्टरनल मेडिसिनसँग भिडियो परामर्श (आज १४:४५ मा अर्को समय)', 'आराम, झोल पदार्थ, ज्वरोका लागि पारासिटामोल', 'सास फेर्न गाह्रो भए वा ३ दिनभन्दा बढी ज्वरो आए फेरि सम्पर्क गर्नुहोस्'] },
  },
  hi: {
    emergency: { title: 'तुरंत आपातकालीन इलाज लें', summary: 'साँस फूलने के साथ सीने में दर्द दिल की गंभीर समस्या का संकेत हो सकता है।', conditions: ['एक्यूट कोरोनरी सिंड्रोम', 'हार्ट फ़ेलियर का बिगड़ना', 'चिंता / पैनिक अटैक'], next: ['आपातकालीन सेवा को कॉल करें या नज़दीकी इमरजेंसी विभाग जाएँ', 'ख़ुद गाड़ी न चलाएँ', 'आपातकालीन सेवा के निर्देशों का पालन करें; उनके कहे बिना कोई नई दवा न लें'] },
    consult: { title: '24 घंटे के अंदर परामर्श बुक करें', summary: 'आपके लक्षण अपने-आप ठीक होने वाले वायरल संक्रमण से सबसे ज़्यादा मिलते हैं, पर डॉक्टर को देखना चाहिए।', conditions: ['वायरल ऊपरी श्वसन संक्रमण', 'एलर्जिक राइनाइटिस', 'एक्यूट साइनसाइटिस'], next: ['इंटरनल मेडिसिन के साथ वीडियो परामर्श (आज 14:45 पर अगला स्लॉट)', 'आराम, तरल पदार्थ, बुख़ार के लिए पैरासिटामोल', 'साँस में तकलीफ़ हो या 3 दिन से ज़्यादा बुख़ार रहे तो फिर संपर्क करें'] },
  },
}
const LBL: Record<Lang, Record<string, string>> = {
  en: {},
  ne: { 'Urgency: Emergency': 'प्राथमिकता: आपतकालीन', 'Urgency: See a doctor': 'प्राथमिकता: डाक्टरलाई देखाउनुहोस्', 'Possible causes': 'सम्भावित कारणहरू', 'Recommended next steps': 'सिफारिस गरिएका अर्का कदमहरू', 'Likelihoods are estimates from your answers, not a diagnosis.': 'सम्भावनाहरू तपाईंका जवाफबाट अनुमान गरिएका हुन्, निदान होइनन्।', 'Call 102 now': 'अहिले १०२ मा फोन गर्नुहोस्', 'Book recommended visit': 'सिफारिस गरिएको भेट बुक गर्नुहोस्', 'Book cardiology follow-up': 'मुटुरोग फलो-अप बुक गर्नुहोस्', 'Share with my doctor': 'मेरो डाक्टरलाई पठाउनुहोस्', 'Text a doctor': 'डाक्टरलाई सन्देश', 'Start over': 'फेरि सुरु गर्नुहोस्' },
  hi: { 'Urgency: Emergency': 'प्राथमिकता: आपातकालीन', 'Urgency: See a doctor': 'प्राथमिकता: डॉक्टर को दिखाएँ', 'Possible causes': 'संभावित कारण', 'Recommended next steps': 'सुझाए गए अगले कदम', 'Likelihoods are estimates from your answers, not a diagnosis.': 'संभावनाएँ आपके जवाबों से अनुमान हैं, निदान नहीं।', 'Call 102 now': 'अभी 102 पर कॉल करें', 'Book recommended visit': 'सुझाई गई विज़िट बुक करें', 'Book cardiology follow-up': 'कार्डियोलॉजी फ़ॉलो-अप बुक करें', 'Share with my doctor': 'मेरे डॉक्टर को भेजें', 'Text a doctor': 'डॉक्टर को संदेश', 'Start over': 'फिर से शुरू करें' },
}
const LANGS: { id: Lang; label: string }[] = [{ id: 'en', label: 'English' }, { id: 'ne', label: 'नेपाली' }, { id: 'hi', label: 'हिन्दी' }]
const STEP_KEYS = ['who', 'main', 'duration', 'severity', 'assoc', 'risk'] as const
const ANALYSE_STEPS = ['Reading your answers', 'Comparing with 2,400+ clinical conditions', 'Considering age, history & risk factors', 'Assessing urgency with safety rules']

export default function PSymptomChecker() {
  const nav = useNavigate()
  const { brand } = useBrand()
  const { member, members } = usePortalMember()
  const langCtx = useLang()
  const lang: Lang = toAiLang(langCtx.ai)
  const setLang = (l: Lang) => langCtx.setAi(fromAiLang(l))
  const t = T[lang]
  const chip = (s: string) => t.chips[s] ?? s
  const opt = (s: string) => OPTS[lang][s] ?? t.chips[s] ?? s
  const [step, setStep] = useState(0)
  const [who, setWho] = useState<string>('')
  const [main, setMain] = useState('')
  const [text, setText] = useState('')
  const [duration, setDuration] = useState('')
  const [severity, setSeverity] = useState(5)
  const [assoc, setAssoc] = useState<string[]>([])
  const [risk, setRisk] = useState<string[]>([])
  const [listening, setListening] = useState(false)
  const [phase, setPhase] = useState<'ask' | 'analysing' | 'result'>('ask')
  const [aStep, setAStep] = useState(0)
  const [result, setResult] = useState<Result | null>(null)
  const endRef = useRef<HTMLDivElement>(null)

  const mounted = useRef(false)
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return }
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [step, phase])

  const answers = (): Record<string, string> => ({ who, main, description: text, duration, severity: `${severity}/10`, associated: assoc.join(', '), risk: risk.join(', ') })
  const valid = [!!who, !!main || text.trim().length > 3, !!duration, true, assoc.length > 0, risk.length > 0][step]

  const voice = async () => {
    setListening(true)
    const tx = await transcribeVoice(lang)
    setText(tx)
    setMain('Chest pain')
    setListening(false)
  }

  const analyse = async () => {
    setPhase('analysing')
    setAStep(0)
    const iv = setInterval(() => setAStep((s) => Math.min(ANALYSE_STEPS.length - 1, s + 1)), 650)
    const r = await api.symptomCheck(answers())
    clearInterval(iv)
    setAStep(ANALYSE_STEPS.length)
    await new Promise((res) => setTimeout(res, 350))
    setResult(r)
    setPhase('result')
  }
  const restart = () => { setStep(0); setWho(''); setMain(''); setText(''); setDuration(''); setSeverity(5); setAssoc([]); setRisk([]); setResult(null); setPhase('ask') }
  const toggle = (list: string[], set: (v: string[]) => void, v: string, none: string) => {
    if (v === none) return set(list.includes(none) ? [] : [none])
    const next = list.filter((x) => x !== none)
    set(next.includes(v) ? next.filter((x) => x !== v) : [...next, v])
  }

  const people = [...members.map((m) => ({ id: m.name, label: m.relation === 'Self' ? (lang === 'en' ? 'Myself' : lang === 'ne' ? 'म आफैं' : 'मैं ख़ुद') : m.name.split(' ')[0], sub: `${m.relation} · ${m.age}`, name: m.name })), { id: 'Someone else', label: t.someone, sub: '', name: '' }]
  const answered: { q: string; a: ReactNode }[] = [
    { q: t.who, a: people.find((p) => p.id === who)?.label },
    { q: t.main, a: [main && chip(main), text && `“${text}”`].filter(Boolean).join(' · ') },
    { q: t.duration, a: duration },
    { q: t.severity, a: `${severity}/10` },
    { q: t.assoc, a: assoc.join(', ') },
    { q: t.risk, a: risk.join(', ') },
  ]
  const pct = phase === 'result' ? 100 : phase === 'analysing' ? 96 : (step / STEP_KEYS.length) * 100

  const store = useTwinStore(member.id)
  const [aiDown] = useAiOutage()
  const connectedDevices = store.devices.filter((d) => d.connected)

  return (
    <div>
      <PageHeader eyebrow="Clinical symptom triage" title={member.relation === 'Self' ? 'How are you feeling today?' : `How is ${member.name.split(' ')[0]} feeling?`}
        subtitle="Structured intake & urgency guidance in English, Nepali and Hindi. Takes about 2 minutes."
        actions={
          <div className="inline-flex p-1 rounded-lg bg-surface border border-line shadow-xs">
            <Globe className="size-4 text-muted self-center mx-2" />
            {LANGS.map((l) => <button key={l.id} onClick={() => setLang(l.id)} className={cn('h-7 px-3 rounded-md text-[13px] font-medium transition cursor-pointer', lang === l.id ? 'bg-panel text-white' : 'text-muted hover:text-ink')}>{l.label}</button>)}
          </div>
        } />

      {aiDown && (
        <Card className="p-4 mb-5 border-amber-300 bg-amber-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-[13px] text-amber-950">
            <ShieldAlert className="size-4 shrink-0 mt-0.5 text-amber-700" />
            <div>
              <div className="font-semibold">Automated symptom triage is temporarily unavailable</div>
              <div className="text-amber-900/80">Please book a clinician consultation directly, message the care team, or call 102 for urgent symptoms.</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => nav('/portal/support')}>Message nurse</Button>
            <Button size="sm" onClick={() => nav('/portal/find')}>Book clinician</Button>
          </div>
        </Card>
      )}

      {/* Live Connected Devices Context Strip */}
      <Card className="p-3.5 sm:px-4 sm:py-3 mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
            <Watch className="size-4 text-brand" />
            Connected vitals:
          </span>
          {connectedDevices.length > 0 ? (
            connectedDevices.map((d) => (
              <Badge key={d.id} tone="success" dot>
                {d.name}: {d.metrics.slice(0, 2).map((m) => `${m.label} ${m.value}`).join(' · ')}
              </Badge>
            ))
          ) : (
            <span className="text-muted">No wearables connected — connect devices to auto-include live vitals</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={() => nav('/portal/body-map')}>
            <Layers className="size-3.5 text-brand" /> 3D Twin
          </Button>
          <Button size="sm" variant="secondary" onClick={() => nav('/portal/devices')}>
            Manage devices <ArrowRight className="size-3.5" />
          </Button>
        </div>
      </Card>

      <div className="grid lg:grid-cols-[1fr_320px] gap-6 items-start">
        <Card className="overflow-hidden animate-fade-up">
          <div className="px-5 py-3 bg-amber-50 border-b border-amber-200 text-[12.5px] text-amber-900 flex gap-2"><ShieldAlert className="size-4 shrink-0 mt-0.5" />{t.disclaimer}</div>
          <div className="h-1 bg-stone-100"><div className="h-full ai-gradient transition-all duration-700" style={{ width: `${pct}%` }} /></div>

          <div className="p-5 md:p-6 space-y-4 min-h-[480px]">
            <Bubble>{t.hello.replace(/Meridian|मेरिडियन/g, brand.short)}</Bubble>
            {answered.slice(0, phase === 'ask' ? step : 6).map((x, i) => (
              <div key={i} className="space-y-3">
                <Bubble>{x.q}</Bubble>
                <div className="flex justify-end"><button onClick={() => phase === 'ask' && setStep(i)} className="max-w-[80%] rounded-2xl rounded-br-md bg-brand text-white px-4 py-2.5 text-[14px] text-left cursor-pointer hover:brightness-105">{x.a}</button></div>
              </div>
            ))}

            {phase === 'ask' && (
              <div key={`${step}-${lang}`} className="space-y-3 animate-fade-up">
                <Bubble>
                  {t[STEP_KEYS[step]]}
                  {step === 1 && <span className="block text-[12.5px] text-muted mt-0.5">{t.mainHint}</span>}
                </Bubble>
                <div className="pl-0 sm:pl-11">
                  {step === 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {people.map((p) => (
                        <button key={p.id} onClick={() => setWho(p.id)} className={cn('flex items-center gap-2.5 p-3 rounded-2xl border-2 text-left transition cursor-pointer', who === p.id ? 'border-brand bg-brand-50/60' : 'border-line hover:border-stone-300')}>
                          {p.name ? <Avatar name={p.name} size={32} /> : <span className="size-8 rounded-full bg-stone-100 grid place-items-center"><User className="size-4 text-muted" /></span>}
                          <span className="min-w-0"><span className="block text-[13.5px] font-medium truncate">{p.label}</span>{p.sub && <span className="block text-[11.5px] text-muted">{p.sub}</span>}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {step === 1 && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap gap-2">{MAIN.map((s) => <Pill key={s} on={main === s} onClick={() => setMain(main === s ? '' : s)} danger={s === 'Chest pain'}>{chip(s)}</Pill>)}</div>
                      <div className="flex items-center gap-2">
                        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t.type} className="flex-1 h-11 px-4 rounded-xl border border-line bg-surface text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/10" />
                        <button onClick={voice} disabled={listening} className={cn('h-11 px-4 rounded-xl inline-flex items-center gap-2 text-sm font-medium transition cursor-pointer', listening ? 'bg-rose-500 text-white' : 'ai-gradient text-white hover:brightness-110')}>
                          {listening ? <span className="flex items-center gap-0.5 h-4">{[0, 1, 2, 3].map((i) => <span key={i} className="wave-bar w-0.5 h-full bg-surface rounded-full" style={{ animationDelay: `${i * 0.12}s` }} />)}</span> : <Mic className="size-4" />}
                          {listening ? t.listening : t.speak}
                        </button>
                      </div>
                      {listening && <div className="text-[12.5px] text-muted flex items-center gap-1.5 animate-fade-up"><span className="size-2 rounded-full bg-rose-500 animate-pulse" />Speech recognition · {LANGS.find((l) => l.id === lang)?.label} — speak naturally</div>}
                    </div>
                  )}
                  {step === 2 && <div className="flex flex-wrap gap-2">{DURATION.map((d) => <Pill key={d} on={duration === d} onClick={() => setDuration(d)}>{opt(d)}</Pill>)}</div>}
                  {step === 3 && (
                    <div className="rounded-2xl border border-line p-5">
                      <div className="flex items-end justify-between">
                        <span className={cn('font-display text-[44px] font-semibold leading-none tabular-nums', severity >= 8 ? 'text-rose-600' : severity >= 5 ? 'text-amber-600' : 'text-emerald-600')}>{severity}<span className="text-[18px] text-muted">/10</span></span>
                        <span className="text-[13px] font-medium text-muted">{severity <= 3 ? t.mild : severity >= 8 ? t.severe : '—'}</span>
                      </div>
                      <input type="range" min={1} max={10} value={severity} onChange={(e) => setSeverity(Number(e.target.value))} className="w-full mt-4" />
                      <div className="flex justify-between text-[11.5px] text-muted mt-1"><span>{t.mild}</span><span>{t.severe}</span></div>
                    </div>
                  )}
                  {step === 4 && <div className="flex flex-wrap gap-2">{ASSOC.map((s) => <Pill key={s} on={assoc.includes(s)} onClick={() => toggle(assoc, setAssoc, s, 'None of these')}>{opt(s)}</Pill>)}</div>}
                  {step === 5 && <div className="flex flex-wrap gap-2">{RISK.map((s) => <Pill key={s} on={risk.includes(s)} onClick={() => toggle(risk, setRisk, s, 'None')}>{opt(s)}</Pill>)}</div>}

                  <div className="mt-5 flex items-center gap-2">
                    {step > 0 && <Button variant="ghost" onClick={() => setStep(step - 1)} icon={<ArrowLeft className="size-4" />}>{t.back}</Button>}
                    <div className="flex-1" />
                    {step < STEP_KEYS.length - 1
                      ? <Button disabled={!valid} onClick={() => setStep(step + 1)}>{t.next}<ChevronRight className="size-4" /></Button>
                      : <Button disabled={!valid || aiDown} onClick={analyse} icon={<Stethoscope className="size-4" />}>{t.analyse}</Button>}
                  </div>
                </div>
              </div>
            )}

            {phase === 'analysing' && <Analysing step={aStep} />}
            {phase === 'result' && result && <Results r={result} lang={lang} answers={answers()} onRestart={restart} onMessage={() => nav('/portal/messages')} onBook={() => nav(`/portal/find?dept=${encodeURIComponent(result.urgency === 'emergency' ? 'Cardiology' : 'Internal Medicine')}`)} />}
            <div ref={endRef} />
          </div>
        </Card>

        <aside className="space-y-4 lg:sticky lg:top-32">
          <Card className="p-5 animate-fade-up">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">{t.step} {Math.min(step + 1, 6)} {t.of} 6</div>
            <ol className="mt-3 space-y-2.5">
              {STEP_KEYS.map((k, i) => {
                const done = phase !== 'ask' || i < step
                return (
                  <li key={k} className="flex items-center gap-2.5 text-[13px]">
                    <span className={cn('size-6 rounded-full grid place-items-center text-[11px] font-semibold shrink-0 transition', done ? 'bg-emerald-500 text-white' : i === step ? 'ai-gradient text-white' : 'bg-stone-100 text-muted')}>{done ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}</span>
                    <span className={cn('leading-snug', i === step && phase === 'ask' ? 'font-medium' : done ? 'text-ink/80' : 'text-muted')}>{t[k]}</span>
                  </li>
                )
              })}
            </ol>
          </Card>
          <Card className="p-5 bg-rose-50/60 border-rose-200 animate-fade-up">
            <div className="flex items-center gap-2 font-semibold text-rose-700 text-[14px]"><AlertTriangle className="size-4" />Emergency warning signs</div>
            <ul className="mt-2 space-y-1 text-[12.5px] text-rose-900/80 list-disc pl-4">
              <li>Severe chest pain or pressure</li><li>Sudden weakness, face drooping, slurred speech</li><li>Severe difficulty breathing</li><li>Fainting or confusion</li>
            </ul>
            <Button variant="danger" size="sm" className="w-full mt-3" icon={<Phone className="size-4" />} onClick={() => { window.location.href = 'tel:102' }}>Call 102 ambulance</Button>
          </Card>
          <p className="text-[11.5px] text-muted px-1 flex gap-1.5"><Info className="size-3.5 shrink-0 mt-0.5" />Your answers are private and only shared with a clinician if you choose to.</p>
        </aside>
      </div>
    </div>
  )
}

function Bubble({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 animate-fade-up">
      <span className="size-8 rounded-lg bg-brand-50 text-brand border border-brand-200 grid place-items-center shrink-0"><Stethoscope className="size-4" /></span>
      <div className="max-w-[85%] rounded-xl rounded-tl-sm bg-stone-100 px-4 py-2.5 text-[14px] leading-relaxed">{children}</div>
    </div>
  )
}
function Pill({ on, onClick, children, danger }: { on: boolean; onClick: () => void; children: ReactNode; danger?: boolean }) {
  return (
    <button onClick={onClick} className={cn('h-10 px-4 rounded-full border-2 text-[13.5px] font-medium transition cursor-pointer active:scale-95', on ? (danger ? 'bg-rose-600 border-rose-600 text-white' : 'bg-brand border-brand text-white') : 'border-line bg-surface hover:border-stone-300')}>
      {on && <Check className="inline size-3.5 mr-1 -mt-0.5" strokeWidth={3} />}{children}
    </button>
  )
}

function Analysing({ step }: { step: number }) {
  return (
    <div className="rounded-2xl ai-border p-6 animate-fade-up">
      <style>{`@keyframes soh-orb{0%{transform:rotate(0) scale(1)}50%{transform:rotate(180deg) scale(1.08)}100%{transform:rotate(360deg) scale(1)}}`}</style>
      <div className="flex flex-col sm:flex-row items-center gap-6">
        <div className="relative size-24 shrink-0">
          <div className="absolute inset-0 rounded-[38%] ai-gradient opacity-80 blur-[2px]" style={{ animation: 'soh-orb 3s linear infinite' }} />
          <div className="absolute inset-3 rounded-full bg-white/90 grid place-items-center"><Activity className="size-8 text-ai" /></div>
        </div>
        <div className="flex-1 w-full">
          <div className="font-semibold">Analysing your symptoms…</div>
          <ul className="mt-3 space-y-2">
            {ANALYSE_STEPS.map((s, i) => (
              <li key={s} className={cn('flex items-center gap-2 text-[13.5px] transition', i <= step ? 'opacity-100' : 'opacity-35')}>
                {i < step ? <Check className="size-4 text-emerald-600" strokeWidth={3} /> : i === step ? <span className="size-4 rounded-full border-2 border-ai border-t-transparent animate-spin" /> : <span className="size-4 rounded-full border-2 border-stone-200" />}
                {s}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

function Results({ r, lang, answers, onRestart, onBook, onMessage }: { r: Result; lang: Lang; answers: Record<string, string>; onRestart: () => void; onBook: () => void; onMessage: () => void }) {
  const emergency = r.urgency === 'emergency'
  const tx = lang === 'en' ? null : RESULT_T[lang][r.urgency]
  const L = (k: string) => LBL[lang][k] ?? k
  const [share, sharing] = useAction(() => shareSymptomReport(answers, 'Dr. Ananya Sharma'), { success: (x) => `Report ${x.ref} shared with your doctor` })
  return (
    <div className="space-y-4 animate-fade-up">
      <div className={cn('rounded-2xl p-5 md:p-6 text-white relative overflow-hidden', emergency ? 'bg-rose-600' : 'bg-panel grain')}>
        {emergency && <span className="absolute -right-10 -top-10 size-40 rounded-full bg-white/10 animate-ping" style={{ animationDuration: '2.5s' }} />}
        <div className="relative flex flex-col md:flex-row md:items-center gap-4">
          <span className={cn('size-14 rounded-2xl grid place-items-center shrink-0', emergency ? 'bg-white text-[#e11d48]' : 'bg-brand text-white')}>{emergency ? <AlertTriangle className="size-7" /> : <Stethoscope className="size-7" />}</span>
          <div className="flex-1">
            <div className="text-[11.5px] font-semibold uppercase tracking-[0.14em] opacity-80">{L(emergency ? 'Urgency: Emergency' : 'Urgency: See a doctor')}</div>
            <h2 className="font-display text-[26px] md:text-[30px] font-semibold leading-tight mt-1">{tx?.title ?? r.title}</h2>
            <p className="opacity-85 text-[14px] mt-1">{tx?.summary ?? r.summary}</p>
            <ListenButton text={symptomSpeech(r, lang)} lang={lang} tone="dark" className="mt-3" />
          </div>
          {emergency
            ? <Button size="lg" className="bg-white !text-[#be123c] hover:bg-white/90 shadow-lg" icon={<Phone className="size-5" />} onClick={() => { window.location.href = 'tel:102' }}>{L('Call 102 now')}</Button>
            : <Button size="lg" onClick={onBook} icon={<Stethoscope className="size-4" />}>{L('Book recommended visit')}</Button>}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-line p-5">
          <div className="flex items-center justify-between"><h3 className="font-semibold text-[15px]">{L('Possible causes')}</h3><AIBadge /></div>
          <div className="mt-4 space-y-4">
            {r.conditions.map((c, i) => (
              <div key={c.name}>
                <div className="flex items-center justify-between text-[14px]"><span className="font-medium">{tx?.conditions[i] ?? c.name}</span><Confidence value={c.likelihood} /></div>
                <div className="mt-1.5 h-2 rounded-full bg-stone-100 overflow-hidden"><div className={cn('h-full rounded-full', i === 0 ? (emergency ? 'bg-rose-500' : 'ai-gradient') : 'bg-stone-300')} style={{ width: `${c.likelihood * 100}%`, transition: 'width 1s cubic-bezier(.2,.7,.2,1)' }} /></div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[11.5px] text-muted">{L('Likelihoods are estimates from your answers, not a diagnosis.')}</p>
        </div>
        <div className="rounded-2xl border border-line p-5">
          <h3 className="font-semibold text-[15px]">{L('Recommended next steps')}</h3>
          <ol className="mt-4 space-y-3">
            {r.next.map((n, i) => (
              <li key={n} className="flex gap-3 text-[14px]"><span className={cn('size-6 rounded-full grid place-items-center text-[12px] font-semibold shrink-0', emergency && i === 0 ? 'bg-rose-600 text-white' : 'bg-brand-50 text-brand-700')}>{i + 1}</span>{tx?.next[i] ?? n}</li>
            ))}
          </ol>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {emergency && <Button variant="secondary" onClick={onBook} icon={<Stethoscope className="size-4" />}>{L('Book cardiology follow-up')}</Button>}
        <Button variant="secondary" loading={sharing} onClick={() => share()} icon={<Share2 className="size-4" />}>{L('Share with my doctor')}</Button>
        <Button variant="secondary" onClick={onMessage} icon={<Send className="size-4" />}>{L('Text a doctor')}</Button>
        <Button variant="ghost" onClick={onRestart} icon={<RotateCcw className="size-4" />}>{L('Start over')}</Button>
      </div>
      <p className="text-[12px] text-muted flex gap-1.5 leading-relaxed"><ShieldAlert className="size-4 shrink-0 text-amber-600" />AI-generated triage guidance — not a medical diagnosis. It does not replace assessment by a qualified clinician. If symptoms get worse, seek care immediately.</p>
    </div>
  )
}
