import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Camera, CameraOff, Clock, FileText, Lock, LogOut, MessageSquare, Mic, MicOff, PhoneOff, ShieldCheck, Signal, Users, Video, Wifi } from '../components/icons'
import { Avatar, Badge, Button, Checkbox, Field, Input, Progress, Select, ThemeToggle } from '../components/ui'
import { BrandMark } from '../components/ConsoleShell'
import { useBrand, useSession } from '../lib/hooks'
import { cn, sleep } from '../lib/utils'
import { webcamFeedFor } from '../lib/media'

type Stage = 'invite' | 'check' | 'waiting' | 'call' | 'ended'

export default function GuestJoin() {
  const { code } = useParams()
  const { brand } = useBrand()
  const { setRole } = useSession()
  const nav = useNavigate()
  const [stage, setStage] = useState<Stage>('invite')
  const [name, setName] = useState('Dr. Nikhil Batra')
  const [org, setOrg] = useState('Electrophysiology · Meridian Heart Institute')
  const [agree, setAgree] = useState(true)
  const [checks, setChecks] = useState({ cam: 0, mic: 0, net: 0 })
  const [mic, setMic] = useState(true)
  const [cam, setCam] = useState(true)
  const [secs, setSecs] = useState(0)
  const [chatOpen, setChatOpen] = useState(true)
  const [msgs, setMsgs] = useState([{ who: 'Dr. Ananya Sharma', text: 'Thanks for joining, Nikhil. Summary and latest echo are shared in the panel.' }])
  const [draft, setDraft] = useState('')

  useEffect(() => {
    if (stage !== 'check') return
    let alive = true
    ;(async () => {
      for (const k of ['cam', 'mic', 'net'] as const) {
        for (let p = 0; p <= 100; p += 20) { if (!alive) return; setChecks((c) => ({ ...c, [k]: p })); await sleep(110) }
      }
    })()
    return () => { alive = false }
  }, [stage])
  useEffect(() => {
    if (stage === 'waiting') { const t = setTimeout(() => setStage('call'), 3200); return () => clearTimeout(t) }
    if (stage === 'call') { const t = setInterval(() => setSecs((s) => s + 1), 1000); return () => clearInterval(t) }
  }, [stage])

  const allOk = checks.cam === 100 && checks.mic === 100 && checks.net === 100
  const timer = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`

  if (stage === 'call') {
    return (
      <div className="fixed inset-0 bg-[#071319] text-white flex flex-col">
        <div className="h-14 px-5 flex items-center gap-3 border-b border-white/10">
          <BrandMark dark size={30} />
          <span className="text-sm font-semibold">Case consult · Rajesh K. Shrestha</span>
          <Badge tone="dark" className="bg-white/10 ring-white/10"><Lock className="size-3" /> End-to-end encrypted</Badge>
          <span className="flex-1" />
          <span className="text-[13px] text-white/60 tabular-nums flex items-center gap-1.5"><span className="size-2 rounded-full bg-rose-500 animate-pulse" /> {timer}</span>
          <Badge tone="warning" className="hidden sm:inline-flex"><Clock className="size-3" /> Guest access ends in 44 min</Badge>
        </div>
        <div className="flex-1 min-h-0 flex">
          <div className="flex-1 p-4 grid gap-3 md:grid-cols-2 auto-rows-fr">
            {[{ n: 'Dr. Ananya Sharma', r: 'Host · Cardiology', speaking: true }, { n: 'Rajesh Kumar Shrestha', r: 'Patient' }, { n: name, r: 'Guest · You', self: true }].map((p) => {
              const feed = (!p.self || cam) ? webcamFeedFor(p.n) : undefined
              return (
                <div key={p.n} className={cn('relative rounded-2xl overflow-hidden bg-gradient-to-br from-panel-2 to-panel-3 grid place-items-center min-h-40', p.speaking && 'ring-2 ring-brand')}>
                  {feed ? (
                    <>
                      <img src={feed} alt={p.n} className="absolute inset-0 size-full object-cover object-top" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/15" />
                    </>
                  ) : (
                    <Avatar name={p.n} size={84} className={cn(p.speaking && 'animate-pulse-ring')} />
                  )}
                  {p.self && !cam && <span className="absolute top-3 right-3"><CameraOff className="size-4 text-white/60" /></span>}
                  <div className="absolute left-3 bottom-3 flex items-center gap-2 px-2.5 h-7 rounded-lg bg-black/50 backdrop-blur text-[12.5px]">
                    {p.self && !mic ? <MicOff className="size-3.5 text-rose-400" /> : <Mic className="size-3.5" />}
                    <span className="font-medium">{p.n}</span><span className="text-white/65">· {p.r}</span>
                  </div>
                  <Signal className="absolute right-3 bottom-3 size-4 text-emerald-400" />
                </div>
              )
            })}
            <div className="rounded-2xl border border-dashed border-white/15 grid place-items-center text-center p-6">
              <div><ShieldCheck className="size-7 text-emerald-400 mx-auto" /><p className="text-[13px] text-white/60 mt-2 max-w-xs">You can see only what the host has shared. No access to the full chart. Every action is logged.</p></div>
            </div>
          </div>
          {chatOpen && (
            <aside className="hidden lg:flex w-[360px] flex-col border-l border-white/10 bg-white/[0.02]">
              <div className="p-4 border-b border-white/10">
                <div className="text-[11px] uppercase tracking-wider text-white/60 font-semibold mb-2">Shared with you</div>
                {['Referral summary — ICD evaluation', 'Echocardiogram (EF 35%)', 'Medication list', 'RPM trend — 30 days'].map((d) => (
                  <div key={d} className="flex items-center gap-2.5 py-2 text-[13px]"><FileText className="size-4 text-brand-200" />{d}<span className="flex-1" /><span className="text-[11px] text-white/60">view only</span></div>
                ))}
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {msgs.map((m, i) => (
                  <div key={i} className={cn('max-w-[85%]', m.who === name && 'ml-auto')}>
                    <div className="text-[11px] text-white/60 mb-1">{m.who}</div>
                    <div className={cn('rounded-2xl px-3.5 py-2.5 text-[13.5px]', m.who === name ? 'bg-brand text-white' : 'bg-white/[0.07]')}>{m.text}</div>
                  </div>
                ))}
              </div>
              <form className="p-3 border-t border-white/10 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) { setMsgs((m) => [...m, { who: name, text: draft }]); setDraft('') } }}>
                <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Message participants…" className="flex-1 h-10 px-3 rounded-xl bg-white/[0.07] outline-none text-sm placeholder:text-white/30" />
                <Button type="submit" size="md">Send</Button>
              </form>
            </aside>
          )}
        </div>
        <div className="h-20 flex items-center justify-center gap-3">
          {[
            { on: mic, set: () => setMic((m) => !m), icon: mic ? <Mic /> : <MicOff />, label: 'Mic' },
            { on: cam, set: () => setCam((c) => !c), icon: cam ? <Camera /> : <CameraOff />, label: 'Camera' },
            { on: chatOpen, set: () => setChatOpen((c) => !c), icon: <MessageSquare />, label: 'Chat' },
          ].map((b) => (
            <button key={b.label} onClick={b.set} aria-label={b.label} className={cn('size-12 rounded-full grid place-items-center transition cursor-pointer [&>svg]:size-5', b.on ? 'bg-white/10 hover:bg-white/15' : 'bg-rose-500/90 hover:bg-rose-500')}>{b.icon}</button>
          ))}
          <button onClick={() => setStage('ended')} className="h-12 px-6 rounded-full bg-rose-600 hover:bg-rose-700 inline-flex items-center gap-2 font-medium cursor-pointer"><PhoneOff className="size-5" /> Leave</button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-full bg-canvas flex flex-col">
      <header className="h-16 px-6 flex items-center justify-between bg-surface border-b border-line">
        <div className="flex items-center gap-2.5"><BrandMark size={32} /><span className="font-semibold">{brand.short}</span><Badge tone="neutral">Guest access</Badge></div>
        <div className="flex items-center gap-2"><span className="text-[13px] text-muted hidden sm:flex items-center gap-1.5"><Lock className="size-3.5" /> Secure invite · {code}</span><ThemeToggle /></div>
      </header>
      <div className="flex-1 grid place-items-center p-5">
        <div className="w-full max-w-[560px] bg-surface rounded-3xl border border-line shadow-card p-7 md:p-9 animate-fade-up">
          {stage === 'invite' && (
            <>
              <div className="flex items-center gap-3">
                <Avatar name="Dr. Ananya Sharma" size={48} />
                <div>
                  <div className="text-sm text-muted">Dr. Ananya Sharma invited you to a</div>
                  <div className="font-semibold">Multidisciplinary case consult</div>
                </div>
              </div>
              <div className="mt-6 grid grid-cols-3 gap-3 text-center">
                {[['Today', 'Live now'], ['45 min', 'Access window'], ['View-only', 'Shared files']].map(([a, b]) => (
                  <div key={b} className="rounded-2xl bg-stone-50 border border-line p-3"><div className="font-semibold">{a}</div><div className="text-[12px] text-muted">{b}</div></div>
                ))}
              </div>
              <div className="grid gap-4 mt-6">
                <Field label="Your name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
                <Field label="Role / organisation"><Input value={org} onChange={(e) => setOrg(e.target.value)} /></Field>
                <Checkbox checked={agree} onChange={setAgree} label={<span className="text-[13px]">I agree to keep patient information confidential. This session is audited and may be recorded with patient consent.</span>} />
              </div>
              <Button size="lg" className="w-full mt-6" disabled={!agree || !name} onClick={() => setStage('check')}>Continue to device check</Button>
            </>
          )}
          {stage === 'check' && (
            <>
              <h1 className="font-display text-[28px] font-semibold">Device check</h1>
              <div className="mt-5 aspect-video rounded-2xl bg-gradient-to-br from-panel-2 to-panel grid place-items-center relative overflow-hidden">
                <Avatar name={name} size={88} />
                <span className="absolute left-3 bottom-3 text-[12px] text-white/70 bg-black/30 px-2 py-1 rounded-lg">Preview · FaceTime HD Camera</span>
              </div>
              <div className="mt-5 space-y-3.5">
                {([['cam', 'Camera', <Video className="size-4" />], ['mic', 'Microphone', <Mic className="size-4" />], ['net', 'Network · 38 Mbps, 24 ms', <Wifi className="size-4" />]] as const).map(([k, l, icon]) => (
                  <div key={k}>
                    <div className="flex items-center justify-between text-[13px] mb-1.5"><span className="flex items-center gap-2 font-medium">{icon}{l}</span><span className={checks[k] === 100 ? 'text-emerald-600 font-medium' : 'text-muted'}>{checks[k] === 100 ? 'Ready' : 'Testing…'}</span></div>
                    <Progress value={checks[k]} tone={checks[k] === 100 ? 'success' : 'brand'} />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3 mt-5">
                <Select defaultValue="cam"><option value="cam">FaceTime HD Camera</option><option>External USB camera</option></Select>
                <Select defaultValue="mic"><option value="mic">MacBook Pro Microphone</option><option>AirPods Pro</option></Select>
              </div>
              <Button size="lg" className="w-full mt-6" disabled={!allOk} onClick={() => setStage('waiting')}>Join waiting room</Button>
            </>
          )}
          {stage === 'waiting' && (
            <div className="text-center py-6">
              <div className="mx-auto size-20 rounded-full bg-brand-50 grid place-items-center animate-pulse-ring"><Users className="size-8 text-brand" /></div>
              <h1 className="font-display text-[26px] font-semibold mt-6">Waiting for the host to admit you</h1>
              <p className="text-muted mt-2">Dr. Ananya Sharma has been notified that you're here.</p>
            </div>
          )}
          {stage === 'ended' && (
            <div className="text-center py-6">
              <div className="mx-auto size-16 rounded-2xl bg-stone-100 grid place-items-center"><LogOut className="size-7 text-muted" /></div>
              <h1 className="font-display text-[26px] font-semibold mt-6">You've left the consult</h1>
              <p className="text-muted mt-2 max-w-sm mx-auto">Your guest access and shared documents have been revoked. Thank you for collaborating on Rajesh's care.</p>
              <Button variant="secondary" className="mt-6" onClick={() => { setRole(null); nav('/') }}>Back to sign in</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
