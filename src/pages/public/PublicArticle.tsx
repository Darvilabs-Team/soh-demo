// Public article page — /blog/:slug, readable with no account.
//
// The anonymous counterpart of the portal reader. Same body, same disclaimer, but the
// personal affordances (save, listen in your language, "ask my doctor") are replaced by
// the two things a stranger can actually do: book the author, or register.

import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, CalendarCheck, CheckCircle2, Clock, FileText, Link2, Printer, Share2, Stethoscope, UserPlus,
} from '../../components/icons'
import { Avatar, Badge, Button, Card, EmptyState, Skeleton } from '../../components/ui'
import { ArticleBody, ArticleDisclaimer } from '../../components/ArticleBody'
import { PublicHeader } from './PublicDoctors'
import { useAsync, useBrand, useToast } from '../../lib/hooks'
import { fmtDate } from '../../lib/utils'
import { authorOf, categoryLabel, contentApi, reviewerOf } from '../../lib/mock/content'

export default function PublicArticle() {
  const { slug = '' } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const { brand } = useBrand()
  const art = useAsync(() => contentApi.publicBySlug(slug), [slug])
  const rel = useAsync(() => contentApi.publicRelated(slug), [slug])
  const [progress, setProgress] = useState(0)
  const bodyRef = useRef<HTMLDivElement>(null)
  const counted = useRef('')

  const a = art.data

  useEffect(() => { window.scrollTo({ top: 0 }) }, [slug])

  useEffect(() => {
    if (!a || counted.current === a.slug) return
    counted.current = a.slug
    void contentApi.publicView(a.slug)
  }, [a])

  useEffect(() => {
    const el = bodyRef.current
    if (!el || !a) return
    const onScroll = () => {
      const r = el.getBoundingClientRect()
      const total = r.height - window.innerHeight * 0.4
      setProgress(total <= 0 ? 100 : Math.min(100, Math.max(0, Math.round((-r.top + window.innerHeight * 0.6) / total * 100))))
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll) }
  }, [a])

  const share = async (channel: 'link' | 'whatsapp' | 'print') => {
    if (!a) return
    await contentApi.share(a.id, channel)
    if (channel === 'print') { toast.info('Opening a print-friendly version'); return }
    if (channel === 'whatsapp') { toast.success('Ready to send on WhatsApp'); return }
    toast.success('Link copied')
  }

  return (
    <div className="min-h-full bg-canvas flex flex-col">
      <PublicHeader scope="tenant" />

      <div className="fixed top-0 inset-x-0 h-0.5 bg-transparent z-40" aria-hidden>
        <div className="h-full bg-brand transition-[width] duration-150" style={{ width: `${progress}%` }} />
      </div>

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 md:px-6 py-7">
        {art.loading ? (
          <div className="max-w-3xl mx-auto space-y-4">
            <Skeleton className="h-8 w-40" /><Skeleton className="h-14 w-full" /><Skeleton className="h-5 w-56" />
            <Skeleton className="h-72 w-full rounded-2xl" />
          </div>
        ) : !a ? (
          <Card className="max-w-2xl mx-auto">
            <EmptyState
              icon={<FileText />}
              title="That article isn’t available"
              body="It may have been unpublished, or the address may be wrong."
              action={<Button onClick={() => nav('/blog')}>Browse the health library</Button>}
            />
          </Card>
        ) : (
          <>
            <div className="max-w-3xl mx-auto">
              <Link to="/blog" className="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink mb-5">
                <ArrowLeft className="size-4" />Health library
              </Link>

              <article>
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <Link to={`/blog?category=${a.category}`}><Badge tone="brand">{categoryLabel(a.category)}</Badge></Link>
                </div>

                <h1 className="font-display text-[28px] sm:text-[36px] font-semibold leading-[1.12] tracking-tight">{a.title}</h1>
                <p className="text-[15px] text-muted mt-3.5 leading-relaxed">{a.excerpt}</p>

                <Byline a={a} />

                <div className="flex flex-wrap items-center gap-2 py-4 border-b border-line">
                  <Button variant="ghost" size="sm" onClick={() => share('link')}><Link2 className="size-4" />Copy link</Button>
                  <Button variant="ghost" size="sm" onClick={() => share('whatsapp')}><Share2 className="size-4" />Share</Button>
                  <Button variant="ghost" size="sm" onClick={() => share('print')} aria-label="Print"><Printer className="size-4" /></Button>
                  <span className="flex-1" />
                  <span className="text-[12px] text-muted hidden sm:block">Free to read · no account needed</span>
                </div>

                <div ref={bodyRef} className="pt-6">
                  <ArticleBody blocks={a.body} />
                </div>
              </article>

              <div className="mt-8"><ArticleDisclaimer /></div>

              <AuthorCta a={a} />

              <Card className="mt-4 p-5 bg-brand-50 border-brand-200">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-[14.5px] text-brand-700">Become a {brand.short} patient</h3>
                    <p className="text-[12.5px] text-ink/70 mt-1 leading-relaxed max-w-md">
                      Registered patients get this library matched to their own conditions, plus records, prescriptions,
                      video visits and home monitoring in one place.
                    </p>
                  </div>
                  <Button icon={<UserPlus className="size-4" />} onClick={() => nav('/register')}>Create an account</Button>
                </div>
              </Card>

              {(rel.data ?? []).length > 0 && (
                <section className="mt-10">
                  <h2 className="text-[13px] font-semibold uppercase tracking-wider text-muted mb-4">Read next</h2>
                  <div className="grid sm:grid-cols-3 gap-4">
                    {(rel.data ?? []).map((r) => (
                      <Card key={r.id}>
                        <Link to={`/blog/${r.slug}`} className="block p-4 group">
                          <Badge tone="neutral" className="mb-2">{categoryLabel(r.category)}</Badge>
                          <h3 className="font-medium text-[13.5px] leading-snug line-clamp-3 group-hover:text-brand">{r.title}</h3>
                          <div className="text-[12px] text-muted mt-2 tabular-nums">{r.readMins} min read</div>
                        </Link>
                      </Card>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </>
        )}
      </main>

      <footer className="border-t border-line bg-surface mt-12">
        <div className="max-w-[1280px] mx-auto px-4 md:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-[12.5px] text-muted">
          <span>Published by <b className="text-ink">{brand.name}</b> · reviewed by our clinical team</span>
          <div className="flex items-center gap-4">
            <Link to="/blog" className="hover:text-ink">Health library</Link>
            <Link to="/doctors?scope=tenant" className="hover:text-ink">Find a doctor</Link>
            <Link to="/register" className="hover:text-ink">Register</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}

function Byline({ a }: { a: NonNullable<Awaited<ReturnType<typeof contentApi.publicBySlug>>> }) {
  const author = authorOf(a)
  const reviewer = reviewerOf(a)
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 mt-6 pb-5">
      <Link to={`/doctors/${author.id}`} className="flex items-center gap-2.5 group">
        <Avatar name={author.name} size={40} />
        <span className="text-[13px]">
          <span className="block font-medium group-hover:text-brand">{author.name}</span>
          <span className="block text-muted text-[12.5px]">{author.specialty}</span>
        </span>
      </Link>
      <div className="text-[12.5px] text-muted">
        {a.publishedAt && <div>{fmtDate(a.publishedAt)}</div>}
        <div className="tabular-nums inline-flex items-center gap-1.5"><Clock className="size-3.5" />{a.readMins} min read</div>
      </div>
      {reviewer && <Badge tone="success"><CheckCircle2 className="size-3.5" />Reviewed by {reviewer.name}</Badge>}
    </div>
  )
}

function AuthorCta({ a }: { a: NonNullable<Awaited<ReturnType<typeof contentApi.publicBySlug>>> }) {
  const nav = useNavigate()
  const author = authorOf(a)
  const yrs = useMemo(() => `${author.years} years in ${author.department.toLowerCase()}`, [author])
  return (
    <Card className="mt-4 p-5">
      <div className="flex flex-col sm:flex-row sm:items-start gap-4">
        <Avatar name={author.name} size={56} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-[15px]">{author.name}</h3>
            <Badge tone="neutral">{author.title}</Badge>
          </div>
          <div className="text-[12.5px] text-muted mt-0.5">{author.specialty} · {author.location} · {yrs}</div>
          <p className="text-[13px] text-ink/75 mt-2.5 leading-relaxed">{author.bio}</p>
          <div className="flex flex-wrap gap-2 mt-4">
            <Button size="sm" icon={<CalendarCheck className="size-4" />} onClick={() => nav(`/doctors/${author.id}`)}>
              Book a consultation
            </Button>
            <Button size="sm" variant="secondary" icon={<Stethoscope className="size-4" />} onClick={() => nav('/doctors?scope=tenant')}>
              All {author.department} doctors <ArrowRight className="size-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </Card>
  )
}
