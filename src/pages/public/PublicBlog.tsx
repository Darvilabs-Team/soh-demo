// Public health blog — the hospital's own domain, no sign-in.
//
// This is the acquisition end of the content module: a stranger arrives from search,
// reads a clinician-bylined article, and leaves either as a booking or a registration.
// The same posts appear to signed-in patients at /portal/learn, personalised.

import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowRight, BookOpenText, CalendarCheck, Clock, Globe, Search, ShieldCheck, Stethoscope, TrendingUp, UserPlus,
} from '../../components/icons'
import { Avatar, Badge, Button, Card, EmptyState, Input, Skeleton } from '../../components/ui'
import { PublicHeader } from './PublicDoctors'
import { useAsync, useBrand } from '../../lib/hooks'
import { cn, fmtDate } from '../../lib/utils'
import { CATEGORIES, authorOf, categoryLabel, contentApi, type Article, type CategoryId } from '../../lib/mock/content'

export default function PublicBlog() {
  const nav = useNavigate()
  const { brand } = useBrand()
  const [params, setParams] = useSearchParams()
  const posts = useAsync(() => contentApi.publicList(), [])
  const [q, setQ] = useState(params.get('q') ?? '')

  const cat = (params.get('category') as CategoryId | null) ?? 'all'
  const setCat = (c: CategoryId | 'all') => {
    const next = new URLSearchParams(params)
    if (c === 'all') next.delete('category')
    else next.set('category', c)
    setParams(next, { replace: true })
  }

  const all = posts.data ?? []
  const filtered = useMemo(
    () => all
      .filter((a) => cat === 'all' || a.category === cat)
      .filter((a) => !q || (a.title + a.excerpt + a.tags.join(' ') + categoryLabel(a.category)).toLowerCase().includes(q.toLowerCase())),
    [all, cat, q],
  )
  const [lead, ...rest] = filtered
  const popular = useMemo(() => [...all].sort((x, y) => y.metrics.views - x.metrics.views).slice(0, 5), [all])
  const liveCategories = CATEGORIES.filter((c) => all.some((a) => a.category === c.id))

  return (
    <div className="min-h-full bg-canvas flex flex-col">
      <PublicHeader scope="tenant" />

      <section className="bg-panel text-white grain border-b border-white/10">
        <div className="max-w-[1280px] mx-auto px-4 md:px-6 py-8 md:py-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 text-[12px] font-medium text-white/75 border border-white/15 bg-white/[0.05] px-3 py-1 rounded-md mb-3">
                <Globe className="size-3.5 text-emerald-400" />
                {brand.name} · Health library
              </div>
              <h1 className="font-display text-[30px] sm:text-[36px] md:text-[42px] leading-[1.08] font-semibold tracking-tight">
                Health guidance, written by the doctors who treat you.
              </h1>
              <p className="mt-2.5 text-[14.5px] text-white/70 leading-relaxed">
                Practical, plain-language articles from {brand.short} consultants — reviewed by our clinical team, free to read,
                and written for life in Nepal rather than translated from somewhere else.
              </p>
            </div>
            <div className="shrink-0 lg:text-right">
              <div className="font-display text-[34px] font-semibold leading-none tabular-nums">{all.length}</div>
              <div className="text-[12.5px] text-white/60 mt-1">articles · {liveCategories.length} specialties</div>
            </div>
          </div>

          <div className="mt-6 max-w-xl">
            <Input
              icon={<Search />}
              placeholder="Search health topics — diabetes, blood pressure, fever…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="[&>input]:bg-white/10 [&>input]:border-white/15 [&>input]:text-white [&>input]:placeholder:text-white/45"
            />
          </div>
        </div>
      </section>

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 md:px-6 py-7">
        <div className="flex gap-2 overflow-x-auto scroll-thin pb-4 -mx-1 px-1">
          {[{ id: 'all' as const, label: `All articles` }, ...liveCategories.map((c) => ({ id: c.id, label: c.label }))].map((c) => (
            <button
              key={c.id}
              onClick={() => setCat(c.id)}
              className={cn(
                'shrink-0 h-9 px-3.5 rounded-full text-[13px] font-medium whitespace-nowrap border transition cursor-pointer',
                cat === c.id ? 'bg-panel text-white border-panel' : 'bg-surface text-ink/75 border-line hover:border-stone-300 hover:text-ink',
              )}
            >
              {c.label}
            </button>
          ))}
        </div>

        {posts.loading ? (
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-5"><Skeleton className="h-64 rounded-2xl" /><Skeleton className="h-40 rounded-2xl" /></div>
            <Skeleton className="h-80 rounded-2xl" />
          </div>
        ) : filtered.length === 0 ? (
          <Card>
            <EmptyState
              icon={<BookOpenText />}
              title="Nothing published here yet"
              body={q ? 'No article matches that search. Try a broader term, or browse another specialty.' : 'Articles in this specialty are on the way.'}
              action={<Button variant="secondary" onClick={() => { setQ(''); setCat('all') }}>Show all articles</Button>}
            />
          </Card>
        ) : (
          <div className="grid lg:grid-cols-3 gap-6 items-start">
            <div className="lg:col-span-2 space-y-5 min-w-0">
              {lead && <LeadCard a={lead} />}
              <div className="grid sm:grid-cols-2 gap-5">
                {rest.map((a) => <PostCard key={a.id} a={a} />)}
              </div>
            </div>

            <aside className="space-y-5 min-w-0 lg:sticky lg:top-20">
              <Card className="p-5">
                <div className="flex items-center gap-2 mb-3.5">
                  <span className="size-7.5 rounded-md bg-stone-100 text-ink/75 grid place-items-center [&>svg]:size-4"><TrendingUp /></span>
                  <h2 className="font-semibold text-[14px]">Most read</h2>
                </div>
                <ol className="space-y-3.5">
                  {popular.map((a, i) => (
                    <li key={a.id}>
                      <Link to={`/blog/${a.slug}`} className="flex items-start gap-3 group">
                        <span className="font-display text-[18px] font-semibold text-stone-300 tabular-nums leading-none mt-0.5 w-5 shrink-0">{i + 1}</span>
                        <span className="min-w-0">
                          <span className="block text-[13px] font-medium leading-snug line-clamp-2 group-hover:text-brand">{a.title}</span>
                          <span className="block text-[11.5px] text-muted mt-1 tabular-nums">{a.metrics.views.toLocaleString('en-IN')} readers</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </Card>

              <Card className="p-5 bg-brand-50 border-brand-200">
                <div className="flex items-center gap-2 mb-2">
                  <span className="size-7.5 rounded-md bg-brand text-white grid place-items-center [&>svg]:size-4"><Stethoscope /></span>
                  <h2 className="font-semibold text-[14px] text-brand-700">Need to speak to a doctor?</h2>
                </div>
                <p className="text-[12.5px] text-ink/70 leading-relaxed">
                  Book a {brand.short} consultant in person or by video — no account needed to see availability.
                </p>
                <div className="flex flex-wrap gap-2 mt-4">
                  <Button size="sm" icon={<CalendarCheck className="size-3.5" />} onClick={() => nav('/doctors?scope=tenant')}>Find a doctor</Button>
                  <Button size="sm" variant="secondary" icon={<UserPlus className="size-3.5" />} onClick={() => nav('/register')}>Register</Button>
                </div>
              </Card>
            </aside>
          </div>
        )}
      </main>

      <footer className="border-t border-line bg-surface mt-12">
        <div className="max-w-[1280px] mx-auto px-4 md:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-[12.5px] text-muted">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-emerald-600" />
            <span>Health information published by <b className="text-ink">{brand.name}</b> · reviewed by our clinical team · not a substitute for consultation</span>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/doctors?scope=tenant" className="hover:text-ink">Find a doctor</Link>
            <Link to="/" className="hover:text-ink">Sign in</Link>
            <Link to="/register" className="hover:text-ink">Register</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}

function LeadCard({ a }: { a: Article }) {
  const author = authorOf(a)
  return (
    <Card className="overflow-hidden">
      <Link to={`/blog/${a.slug}`} className="block p-6 group">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <Badge tone="brand">{categoryLabel(a.category)}</Badge>
          {a.featured && <Badge tone="neutral">Editor’s pick</Badge>}
        </div>
        <h2 className="font-display text-[24px] sm:text-[28px] font-semibold leading-tight tracking-tight group-hover:text-brand">{a.title}</h2>
        <p className="text-[14px] text-muted mt-3 leading-relaxed max-w-2xl">{a.excerpt}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mt-5">
          <div className="flex items-center gap-2.5">
            <Avatar name={author.name} size={34} />
            <span className="text-[12.5px]">
              <span className="block font-medium">{author.name}</span>
              <span className="block text-muted">{author.specialty}</span>
            </span>
          </div>
          <span className="text-stone-300" aria-hidden>·</span>
          {a.publishedAt && <span className="text-[12.5px] text-muted">{fmtDate(a.publishedAt)}</span>}
          <span className="text-stone-300" aria-hidden>·</span>
          <span className="text-[12.5px] text-muted tabular-nums inline-flex items-center gap-1.5"><Clock className="size-3.5" />{a.readMins} min read</span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-brand mt-5">Read the article <ArrowRight className="size-4" /></span>
      </Link>
    </Card>
  )
}

function PostCard({ a }: { a: Article }) {
  const author = authorOf(a)
  return (
    <Card className="flex flex-col">
      <Link to={`/blog/${a.slug}`} className="flex flex-col flex-1 p-4.5 group">
        <Badge tone="neutral" className="self-start">{categoryLabel(a.category)}</Badge>
        <h3 className="font-semibold text-[14.5px] leading-snug mt-2.5 line-clamp-3 group-hover:text-brand">{a.title}</h3>
        <p className="text-[12.5px] text-muted mt-1.5 line-clamp-2 leading-relaxed flex-1">{a.excerpt}</p>
        <div className="flex items-center gap-2 mt-4 pt-3.5 border-t border-line">
          <Avatar name={author.name} size={24} />
          <span className="text-[12px] text-muted truncate flex-1">{author.name}</span>
          <span className="text-[12px] text-muted tabular-nums shrink-0">{a.readMins} min</span>
        </div>
      </Link>
    </Card>
  )
}
