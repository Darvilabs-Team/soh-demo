// Patient health library — the reading surface for the hospital's health content.
//
// Posts are ranked against what the member is actually managing, so a heart-failure
// patient opens this page to heart-failure writing rather than a generic blog index.
// Everything a reader does here feeds back: reading depth, saves, shares and the
// appointment or message that follows.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, Bookmark, BookOpenText, Check, CheckCircle2, Clock, Eye, FileText, Heart, Info, Link2, MessageSquareText,
  Printer, Search, Share2, Sparkles, Stethoscope, ThumbsUp, TriangleAlert, Users,
} from '../../components/icons'
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, Input, PageHeader, Segmented, Skeleton, Stat } from '../../components/ui'
import { ArticleBody } from '../../components/ArticleBody'
import { PortalHero, usePortalMember } from '../../components/PatientShell'
import { useAsync, useToast } from '../../lib/hooks'
import { ago, cn, fmtDate } from '../../lib/utils'
import { AiLangSwitch, ListenButton, type SpeechLang } from '../../lib/mock/portal3'
import { CATEGORIES, authorOf, categoryLabel, contentApi, reviewerOf, type Article, type Block, type CategoryId } from '../../lib/mock/content'

const first = (n: string) => n.split(' ')[0]

export default function PLearn() {
  const [params, setParams] = useSearchParams()
  const openId = params.get('post')
  const { member } = usePortalMember()
  const feed = useAsync(() => contentApi.feed(member.id), [member.id])

  const open = (id: string | null) => {
    if (id) setParams({ post: id }, { replace: false })
    else setParams({}, { replace: false })
  }

  if (openId) return <Reader id={openId} memberId={member.id} onBack={() => open(null)} onOpen={open} />

  return <Library feed={feed} memberId={member.id} memberName={member.name} isSelf={member.relation === 'Self'} onOpen={open} />
}

// ---------------------------------------------------------------------------
// Library
// ---------------------------------------------------------------------------
type FeedData = Awaited<ReturnType<typeof contentApi.feed>>

function Library({ feed, memberId, memberName, isSelf, onOpen }: {
  feed: { data: FeedData | undefined; loading: boolean; reload: () => void }
  memberId: string
  memberName: string
  isSelf: boolean
  onOpen: (id: string) => void
}) {
  const toast = useToast()
  const [cat, setCat] = useState<CategoryId | 'all' | 'saved'>('all')
  const [q, setQ] = useState('')

  const items = feed.data?.items ?? []
  const conditions = feed.data?.conditions ?? []
  const forYou = items.filter((i) => i.score > 0).slice(0, 3)
  const continueReading = items.filter((i) => i.read && i.read.pct > 10 && i.read.pct < 95)
  const saved = items.filter((i) => i.saved)

  const browse = items
    .filter((i) => (cat === 'all' ? true : cat === 'saved' ? i.saved : i.article.category === cat))
    .filter((i) => !q || (i.article.title + i.article.excerpt + i.article.tags.join(' ')).toLowerCase().includes(q.toLowerCase()))

  const toggleSave = async (id: string) => {
    const r = await contentApi.toggleSave(memberId, id)
    feed.reload()
    toast.success(r.saved ? 'Saved to your library' : 'Removed from saved')
  }

  return (
    <div>
      <PageHeader
        eyebrow="Patient education"
        title="Health library"
        subtitle={isSelf
          ? 'Written and reviewed by the doctors you see here. Short, practical, and matched to what you’re managing.'
          : `Reading for ${first(memberName)}, matched to the conditions you manage on their behalf.`}
        actions={<Badge tone="brand" className="h-7 px-2.5"><Stethoscope className="size-3.5" />Clinician reviewed</Badge>}
      />

      {feed.loading ? (
        <div className="space-y-6">
          <Skeleton className="h-52 rounded-2xl" />
          <div className="grid md:grid-cols-3 gap-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-56 rounded-2xl" />)}</div>
        </div>
      ) : (
        <div className="space-y-10">
          {forYou.length > 0 && (
            <section className="animate-fade-up">
              <div className="flex flex-wrap items-end justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-[13px] font-semibold uppercase tracking-wider text-muted">For {isSelf ? 'you' : first(memberName)}</h2>
                  {conditions.length > 0 && (
                    <p className="text-[12.5px] text-muted mt-1">Chosen for {conditions.join(', ').toLowerCase()}</p>
                  )}
                </div>
              </div>

              <FeaturedCard item={forYou[0]} onOpen={onOpen} onSave={toggleSave} />

              {forYou.length > 1 && (
                <div className="grid sm:grid-cols-2 gap-4 mt-4">
                  {forYou.slice(1).map((i) => <PostCard key={i.article.id} item={i} onOpen={onOpen} onSave={toggleSave} />)}
                </div>
              )}
            </section>
          )}

          {continueReading.length > 0 && (
            <section className="animate-fade-up">
              <h2 className="text-[13px] font-semibold uppercase tracking-wider text-muted mb-4">Continue reading</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                {continueReading.map((i) => (
                  <Card key={i.article.id} className="p-4 cursor-pointer hover:shadow-pop transition-shadow" onClick={() => onOpen(i.article.id)}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-medium text-[14px] leading-snug line-clamp-2">{i.article.title}</div>
                        <div className="text-[12px] text-muted mt-1.5 tabular-nums">{i.read!.pct}% read · {ago(i.read!.at)}</div>
                      </div>
                      <span className="shrink-0 size-9 rounded-xl bg-brand-50 text-brand grid place-items-center [&>svg]:size-4"><BookOpenText /></span>
                    </div>
                    <div className="mt-3 h-1.5 rounded-full bg-stone-100 overflow-hidden">
                      <div className="h-full rounded-full bg-brand" style={{ width: `${i.read!.pct}%` }} />
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          )}

          <section className="animate-fade-up">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="text-[13px] font-semibold uppercase tracking-wider text-muted">Browse</h2>
              <Input icon={<Search />} placeholder="Search the library" value={q} onChange={(e) => setQ(e.target.value)} className="w-full sm:w-64" />
            </div>

            <div className="flex gap-2 overflow-x-auto scroll-thin pb-3 -mx-1 px-1">
              {([{ id: 'all' as const, label: 'All' }, ...(saved.length ? [{ id: 'saved' as const, label: `Saved ${saved.length}` }] : []), ...CATEGORIES.map((c) => ({ id: c.id, label: c.label }))]).map((c) => (
                <button
                  key={c.id}
                  onClick={() => setCat(c.id)}
                  className={cn('shrink-0 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-[13px] font-medium ring-1 ring-inset transition-colors cursor-pointer',
                    cat === c.id ? 'bg-brand-50 text-brand-700 ring-brand-200' : 'bg-surface text-ink/70 ring-line hover:bg-ink/[0.03]')}
                >
                  {c.id === 'saved' && <Bookmark className="size-3.5" />}{c.label}
                </button>
              ))}
            </div>

            {browse.length === 0 ? (
              <Card className="mt-2">
                <EmptyState
                  icon={cat === 'saved' ? <Bookmark /> : <BookOpenText />}
                  title={cat === 'saved' ? 'Nothing saved yet' : q ? 'No articles match that search' : 'Nothing in this category yet'}
                  body={cat === 'saved' ? 'Tap the bookmark on any article to keep it here for later.' : 'Try another category, or clear the search.'}
                />
              </Card>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-2">
                {browse.map((i) => <PostCard key={i.article.id} item={i} onOpen={onOpen} onSave={toggleSave} />)}
              </div>
            )}
          </section>

          <Card className="p-5 animate-fade-up">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 size-8 shrink-0 rounded-xl bg-stone-100 text-ink/70 grid place-items-center [&>svg]:size-4"><Info /></span>
              <p className="text-[12.5px] text-muted leading-relaxed">
                Everything in this library is written or reviewed by clinicians at this hospital. It is general education, not a diagnosis
                or a prescription — it cannot take account of your particular history. Never start, stop or change a medicine on the strength
                of an article. If something here does not match what your own doctor has told you, go with your doctor and ask us about the difference.
              </p>
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}

type Item = FeedData['items'][number]

function FeaturedCard({ item, onOpen, onSave }: { item: Item; onOpen: (id: string) => void; onSave: (id: string) => void }) {
  const a = item.article
  const author = authorOf(a)
  return (
    <PortalHero className="p-6 sm:p-7 cursor-pointer" >
      <div onClick={() => onOpen(a.id)}>
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <Badge tone="brand" className="h-6">{categoryLabel(a.category)}</Badge>
          {item.because.length > 0 && (
            <span className="inline-flex items-center gap-1.5 h-6 px-2 rounded-md text-[12px] font-medium bg-white/10 text-white/80 ring-1 ring-inset ring-white/15">
              <Heart className="size-3" />Because of your {item.because[0].toLowerCase()}
            </span>
          )}
        </div>
        <h3 className="font-display text-[22px] sm:text-[26px] font-semibold leading-tight max-w-2xl">{a.title}</h3>
        <p className="text-[13.5px] text-white/70 mt-2.5 max-w-2xl leading-relaxed">{a.excerpt}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mt-5">
          <div className="flex items-center gap-2">
            <Avatar name={author.name} size={32} />
            <div className="text-[12.5px]">
              <div className="font-medium">{author.name}</div>
              <div className="text-white/60">{author.specialty}</div>
            </div>
          </div>
          <span className="text-white/30" aria-hidden>·</span>
          <span className="text-[12.5px] text-white/60 tabular-nums inline-flex items-center gap-1.5"><Clock className="size-3.5" />{a.readMins} min read</span>
        </div>
      </div>
      <div className="flex items-center gap-2 mt-5">
        <Button variant="dark" onClick={() => onOpen(a.id)}>Read this <ArrowRight className="size-4" /></Button>
        <Button variant="ghost" className="text-white/80 hover:bg-white/10 hover:text-white" onClick={(e) => { e.stopPropagation(); onSave(a.id) }}>
          <Bookmark className={cn('size-4', item.saved && 'fill-current')} />{item.saved ? 'Saved' : 'Save'}
        </Button>
      </div>
    </PortalHero>
  )
}

function PostCard({ item, onOpen, onSave }: { item: Item; onOpen: (id: string) => void; onSave: (id: string) => void }) {
  const a = item.article
  const author = authorOf(a)
  return (
    <Card className="p-4.5 flex flex-col cursor-pointer hover:shadow-pop transition-shadow" onClick={() => onOpen(a.id)}>
      <div className="flex items-start justify-between gap-2">
        <Badge tone="neutral">{categoryLabel(a.category)}</Badge>
        <button
          className="shrink-0 size-8 -mr-1 -mt-1 rounded-lg grid place-items-center text-muted hover:bg-ink/5 hover:text-brand cursor-pointer"
          aria-label={item.saved ? 'Remove from saved' : 'Save for later'}
          onClick={(e) => { e.stopPropagation(); onSave(a.id) }}
        >
          <Bookmark className={cn('size-4', item.saved && 'fill-current text-brand')} />
        </button>
      </div>
      <h3 className="font-semibold text-[14.5px] leading-snug mt-2.5 line-clamp-3">{a.title}</h3>
      <p className="text-[12.5px] text-muted mt-1.5 line-clamp-2 leading-relaxed flex-1">{a.excerpt}</p>
      {item.because.length > 0 && (
        <div className="mt-3">
          <span className="inline-flex items-center gap-1.5 h-6 px-2 rounded-md text-[11.5px] font-medium bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200">
            <Heart className="size-3" />For your {item.because[0].toLowerCase()}
          </span>
        </div>
      )}
      <div className="flex items-center gap-2 mt-4 pt-3.5 border-t border-line">
        <Avatar name={author.name} size={24} />
        <span className="text-[12px] text-muted truncate flex-1">{author.name}</span>
        <span className="text-[12px] text-muted tabular-nums shrink-0">{a.readMins} min</span>
        {item.read?.pct === 100 && <CheckCircle2 className="size-3.5 text-emerald-700 shrink-0" />}
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Reader
// ---------------------------------------------------------------------------
function Reader({ id, memberId, onBack, onOpen }: { id: string; memberId: string; onBack: () => void; onOpen: (id: string) => void }) {
  const nav = useNavigate()
  const toast = useToast()
  const art = useAsync(() => contentApi.articleForReader(id), [id])
  const rel = useAsync(() => contentApi.related(id, memberId), [id, memberId])
  const st = useAsync(() => contentApi.memberState(memberId), [memberId, id])
  const [lang, setLang] = useState<SpeechLang>('en')
  const [progress, setProgress] = useState(0)
  const [helpful, setHelpful] = useState<boolean | null>(null)
  const [saved, setSaved] = useState<boolean | null>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const reported = useRef(0)

  const a = art.data
  const isSaved = saved ?? (st.data?.saved.includes(id) ?? false)

  // Reading progress — reported back so the console can show real read depth.
  useEffect(() => {
    const el = bodyRef.current
    if (!el || !a) return
    const onScroll = () => {
      const r = el.getBoundingClientRect()
      const total = r.height - window.innerHeight * 0.4
      const pct = total <= 0 ? 100 : Math.min(100, Math.max(0, Math.round((-r.top + window.innerHeight * 0.6) / total * 100)))
      setProgress(pct)
      if (pct >= reported.current + 25 || pct === 100) {
        reported.current = pct
        void contentApi.markRead(memberId, id, pct)
      }
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll) }
  }, [a, id, memberId])

  useEffect(() => { window.scrollTo({ top: 0 }) }, [id])

  const plain = useMemo(() => {
    if (!a) return ''
    return [a.title, a.excerpt, ...a.body.map((b) => b.text ?? (b.items ?? []).join('. '))].filter(Boolean).join('. ')
  }, [a])

  if (art.loading) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <Skeleton className="h-9 w-32" /><Skeleton className="h-12 w-full" /><Skeleton className="h-5 w-48" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    )
  }
  if (!a) {
    return <Card><EmptyState icon={<FileText />} title="Article not found" body="It may have been unpublished." action={<Button onClick={onBack}>Back to the library</Button>} /></Card>
  }

  const author = authorOf(a)
  const reviewer = reviewerOf(a)

  const share = async (channel: 'link' | 'whatsapp' | 'print') => {
    await contentApi.share(a.id, channel)
    if (channel === 'print') { toast.info('Opening a print-friendly version'); return }
    if (channel === 'whatsapp') { toast.success('Ready to send on WhatsApp'); return }
    toast.success('Link copied — safe to share, it contains nothing about you')
  }

  const doSave = async () => {
    const r = await contentApi.toggleSave(memberId, a.id)
    setSaved(r.saved)
    toast.success(r.saved ? 'Saved to your library' : 'Removed from saved')
  }

  return (
    <div>
      <div className="fixed top-0 inset-x-0 h-0.5 bg-transparent z-40" aria-hidden>
        <div className="h-full bg-brand transition-[width] duration-150" style={{ width: `${progress}%` }} />
      </div>

      <div className="max-w-3xl mx-auto">
        <Button variant="ghost" className="-ml-2 mb-4" onClick={onBack}><ArrowLeft className="size-4" />Health library</Button>

        <article>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <Badge tone="brand">{categoryLabel(a.category)}</Badge>
            {a.languages.length > 1 && <Badge tone="neutral">{a.languages.length} languages</Badge>}
          </div>

          <h1 className="font-display text-[28px] sm:text-[34px] font-semibold leading-[1.15] tracking-tight">{a.title}</h1>
          <p className="text-[15px] text-muted mt-3.5 leading-relaxed">{a.excerpt}</p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 mt-6 pb-6 border-b border-line">
            <button className="flex items-center gap-2.5 text-left cursor-pointer group" onClick={() => nav(`/portal/providers/${author.id}`)}>
              <Avatar name={author.name} size={40} />
              <span className="text-[13px]">
                <span className="block font-medium group-hover:text-brand">{author.name}</span>
                <span className="block text-muted text-[12.5px]">{author.specialty}</span>
              </span>
            </button>
            <div className="text-[12.5px] text-muted">
              {a.publishedAt && <div>{fmtDate(a.publishedAt)}</div>}
              <div className="tabular-nums inline-flex items-center gap-1.5"><Clock className="size-3.5" />{a.readMins} min read</div>
            </div>
            {reviewer && (
              <Badge tone="success"><CheckCircle2 className="size-3.5" />Reviewed by {reviewer.name}</Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 py-4">
            <ListenButton text={plain} lang={lang} />
            <AiLangSwitch value={lang} onChange={setLang} />
            <span className="flex-1" />
            <Button variant="ghost" size="sm" onClick={doSave}><Bookmark className={cn('size-4', isSaved && 'fill-current text-brand')} />{isSaved ? 'Saved' : 'Save'}</Button>
            <Button variant="ghost" size="sm" onClick={() => share('link')}><Link2 className="size-4" />Copy link</Button>
            <Button variant="ghost" size="sm" onClick={() => share('whatsapp')}><Share2 className="size-4" />Share</Button>
            <Button variant="ghost" size="sm" onClick={() => share('print')} aria-label="Print"><Printer className="size-4" /></Button>
          </div>

          <div ref={bodyRef} className="pt-2">
            <ArticleBody blocks={a.body} />
          </div>
        </article>

        <Card className="mt-8 p-5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 size-8 shrink-0 rounded-xl bg-amber-50 text-amber-700 grid place-items-center [&>svg]:size-4"><TriangleAlert /></span>
            <p className="text-[12.5px] text-muted leading-relaxed">
              General health education, reviewed by a clinician at this hospital. It is not a diagnosis and not a prescription. Do not change
              any medicine on the strength of this article — message your care team instead. If you have chest pain, severe breathlessness,
              weakness on one side, or you feel this is an emergency, call emergency services or go to the nearest emergency department.
            </p>
          </div>
        </Card>

        <Card className="mt-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-[13.5px] font-medium">Was this useful?</div>
            {helpful === null ? (
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={async () => { setHelpful(true); await contentApi.markHelpful(memberId, a.id, true); toast.success('Thank you — this helps us write better') }}>
                  <ThumbsUp className="size-4" />Yes
                </Button>
                <Button variant="ghost" size="sm" onClick={async () => { setHelpful(false); await contentApi.markHelpful(memberId, a.id, false); toast.info('Noted — tell your care team what was missing') }}>
                  Not really
                </Button>
              </div>
            ) : (
              <Badge tone="success"><Check className="size-3.5" />Thanks for the feedback</Badge>
            )}
          </div>
        </Card>

        <Card className="mt-4 p-5">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 size-7.5 shrink-0 rounded-md bg-stone-100 text-ink/75 grid place-items-center [&>svg]:size-4"><Stethoscope /></span>
            <div className="min-w-0">
              <h3 className="font-semibold text-[14.5px] tracking-tight">Questions about this for {author.name}?</h3>
              <p className="text-[12.5px] text-muted mt-1 leading-relaxed">
                Ask in a text consultation, or book a visit. Your care team sees what you have been reading, so you will not have to start from the beginning.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 mt-4">
            <Button icon={<MessageSquareText className="size-4" />} onClick={() => nav('/portal/messages')}>Ask a question</Button>
            <Button variant="secondary" onClick={() => nav(`/portal/providers/${author.id}`)}>Book with {author.name.replace('Dr. ', 'Dr ')}</Button>
          </div>
        </Card>

        {(rel.data ?? []).length > 0 && (
          <section className="mt-10">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-muted mb-4">Read next</h2>
            <div className="grid sm:grid-cols-3 gap-4">
              {(rel.data ?? []).map((r) => (
                <Card key={r.id} className="p-4 cursor-pointer hover:shadow-pop transition-shadow" onClick={() => onOpen(r.id)}>
                  <Badge tone="neutral" className="mb-2">{categoryLabel(r.category)}</Badge>
                  <h3 className="font-medium text-[13.5px] leading-snug line-clamp-3">{r.title}</h3>
                  <div className="text-[12px] text-muted mt-2 tabular-nums">{r.readMins} min read</div>
                </Card>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
