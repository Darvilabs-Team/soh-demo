// Branding → Content: the health blog / patient education authoring surface.
//
// A post carries a provider byline (so it builds that clinician's authority and links
// back to their public profile), SEO metadata, condition targeting that decides whose
// portal feed it lands in, and a push notification on publish. AI drafting is assistive
// only — every suggestion goes through accept / edit / reject before it reaches a reader.

import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  ArrowDown, ArrowRight, ArrowUp, Bell, BookOpenText, MessageSquareText, Check, CheckCircle2, Clock, Eye, FileText, Globe, Languages, ListChecks,
  ExternalLink, Megaphone, Pencil, Plus, Search, Send, ShieldCheck, Sparkles, Stethoscope, Trash2, TrendingUp, TriangleAlert, Users,
} from '../../../components/icons'
import {
  AIBadge, Avatar, Badge, Button, Card, CardHeader, Checkbox, Confidence, Drawer, EmptyState, Field, HumanReviewNote, Input, Modal,
  Progress, Segmented, Select, Skeleton, SkeletonRows, StatusBadge, Stat, Table, Tabs, Td, Textarea, Toggle,
} from '../../../components/ui'
import { useAsync, useBrand, useToast } from '../../../lib/hooks'
import { PROVIDERS } from '../../../lib/data'
import { ago, cn, fmtDate } from '../../../lib/utils'
import {
  CATEGORIES, CONTENT_TRAFFIC, SEARCH_QUERIES, approvalState, authorOf, categoryLabel, contentApi, contentHash, hasUnpublishedEdits, reviewerOf, wordCount,
  type Article, type ArticleStatus, type Block, type CategoryId,
} from '../../../lib/mock/content'

const TARGET_CONDITIONS = [
  'Heart failure', 'Hypertension', 'Coronary artery disease', 'Post-MI', 'Diabetes mellitus type 2', 'Prediabetes',
  'Hypothyroidism', 'COPD', 'Asthma', 'Obesity', 'Pregnancy', 'Chronic kidney disease',
]
const LANGS = [{ id: 'en', label: 'English' }, { id: 'ne', label: 'नेपाली' }, { id: 'hi', label: 'हिन्दी' }] as const
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 60)
const BLOCK_LABEL: Record<Block['kind'], string> = { para: 'Paragraph', h2: 'Heading', list: 'List', callout: 'Safety callout', quote: 'Pull quote' }

const tooltipBox = ({ active, payload, label }: { active?: boolean; payload?: { value: number; name: string; color: string }[]; label?: string }) =>
  active && payload?.length ? (
    <div className="rounded-xl bg-surface shadow-pop border border-line px-3 py-2 text-[12px]">
      <div className="font-semibold mb-1">{label}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <span className="size-2 rounded-full" style={{ background: p.color }} />{p.name}: <span className="font-semibold tabular-nums">{p.value.toLocaleString()}</span>
        </div>
      ))}
    </div>
  ) : null

// ---------------------------------------------------------------------------
export default function ContentTab() {
  const nav = useNavigate()
  const posts = useAsync(() => contentApi.articles(), [])
  const [editing, setEditing] = useState<Article | null>(null)
  const [filter, setFilter] = useState<'all' | ArticleStatus>('all')
  const [q, setQ] = useState('')
  const toast = useToast()
  const { brand } = useBrand()

  const all = posts.data ?? []
  const live = all.filter((a) => a.status === 'published')
  const rows = all
    .filter((a) => filter === 'all' || a.status === filter)
    .filter((a) => !q || (a.title + a.tags.join(' ') + categoryLabel(a.category)).toLowerCase().includes(q.toLowerCase()))

  const readers = live.reduce((n, a) => n + a.metrics.views, 0)
  const bookings = live.reduce((n, a) => n + a.metrics.bookings, 0)
  const depth = live.length ? Math.round(live.reduce((n, a) => n + a.metrics.avgReadPct, 0) / live.length) : 0

  const openNew = async () => {
    const a = await contentApi.create()
    posts.reload()
    setEditing(a)
  }

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Stat label="Published posts" value={live.length} icon={<BookOpenText />} hint={`on ${brand.domain}/blog`} />
        <Stat label="Readers, last 30 days" value={readers.toLocaleString('en-IN')} delta={{ value: '+18%', up: true, good: true }} icon={<Eye />} tone="success" />
        <Stat label="Average read depth" value={`${depth}%`} icon={<TrendingUp />} hint="Share of the article actually read" />
        <Stat label="Appointments attributed" value={bookings.toLocaleString('en-IN')} delta={{ value: '+24', up: true, good: true }} icon={<Stethoscope />} tone="success" hint="Booked within 7 days of reading" />
      </div>

      <Card>
        <CardHeader
          icon={<TrendingUp />}
          title="Where readers come from"
          subtitle="Organic search on your own domain, and in-app reading in the patient portal"
          action={
            <Button size="sm" icon={<ExternalLink className="size-3.5" />} onClick={() => nav('/blog')}>
              Open live blog
            </Button>
          }
        />
        <div className="px-2 pb-2">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={CONTENT_TRAFFIC} margin={{ top: 5, right: 10, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="cOrg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--brand)" stopOpacity={0.25} /><stop offset="100%" stopColor="var(--brand)" stopOpacity={0} /></linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} interval={5} />
                <YAxis tick={{ fontSize: 12, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
                <Tooltip content={(pr) => tooltipBox(pr as unknown as Parameters<typeof tooltipBox>[0])} />
                <Area type="monotone" dataKey="organic" name="Organic search" stroke="var(--brand)" strokeWidth={2} fill="url(#cOrg)" />
                <Area type="monotone" dataKey="inApp" name="In-app readers" stroke="#6d5dfc" strokeWidth={2} fill="transparent" />
                <Area type="monotone" dataKey="bookings" name="Bookings" stroke="#f5a524" strokeWidth={2} fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap items-center gap-4 px-3 pb-3 text-[12px] text-muted">
            <span className="inline-flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: 'var(--brand)' }} />Organic search</span>
            <span className="inline-flex items-center gap-2"><span className="size-2 rounded-full bg-ai" />In-app readers</span>
            <span className="inline-flex items-center gap-2"><span className="size-2 rounded-full bg-amber-500" />Appointments booked</span>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          icon={<FileText />}
          title="Posts"
          subtitle={`${all.length} posts · ${all.filter((a) => a.status === 'draft' || a.status === 'in-review').length} awaiting publication`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Input icon={<Search />} placeholder="Search posts" value={q} onChange={(e) => setQ(e.target.value)} className="w-full sm:w-52" />
              <Button size="sm" icon={<Plus className="size-4" />} onClick={openNew}>New post</Button>
            </div>
          }
        />
        <div className="px-5 pb-3">
          <Segmented
            value={filter}
            onChange={setFilter}
            options={[
              { id: 'all', label: `All ${all.length}` },
              { id: 'published', label: `Live ${all.filter((a) => a.status === 'published').length}` },
              { id: 'scheduled', label: `Scheduled ${all.filter((a) => a.status === 'scheduled').length}` },
              { id: 'in-review', label: `In review ${all.filter((a) => a.status === 'in-review').length}` },
              { id: 'draft', label: `Drafts ${all.filter((a) => a.status === 'draft').length}` },
            ]}
          />
        </div>
        {posts.loading ? (
          <SkeletonRows rows={6} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<BookOpenText />}
            title={q ? 'No posts match that search' : 'Nothing here yet'}
            body={q ? 'Try a different title, tag or category.' : 'Write your first patient education post — it publishes to your own domain and to every patient’s portal.'}
            action={!q ? <Button icon={<Plus className="size-4" />} onClick={openNew}>New post</Button> : undefined}
          />
        ) : (
          <Table head={['Post', 'Byline', 'Status', 'Readers', 'Read depth', 'Bookings', '']}>
            {rows.map((a) => {
              const author = authorOf(a)
              return (
                <tr key={a.id} className="border-b border-line last:border-0 hover:bg-ink/[0.02] cursor-pointer" onClick={() => setEditing(a)}>
                  <Td>
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="mt-0.5 size-8 shrink-0 rounded-lg bg-brand-50 text-brand grid place-items-center [&>svg]:size-4"><BookOpenText /></div>
                      <div className="min-w-0">
                        <div className="font-medium text-[13.5px] leading-snug line-clamp-2 max-w-[22rem]">{a.title}</div>
                        <div className="text-[12px] text-muted mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>{categoryLabel(a.category)}</span>
                          <span aria-hidden>·</span>
                          <span className="tabular-nums">{a.readMins} min read</span>
                          {a.featured && <><span aria-hidden>·</span><Badge tone="brand" className="h-5">Featured</Badge></>}
                          {a.languages.length > 1 && <><span aria-hidden>·</span><span className="inline-flex items-center gap-1"><Languages className="size-3" />{a.languages.length} languages</span></>}
                        </div>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <div className="flex items-center gap-2 whitespace-nowrap">
                      <Avatar name={author.name} size={26} />
                      <span className="text-[12.5px]">{author.name}</span>
                    </div>
                  </Td>
                  <Td>
                    <div className="space-y-1">
                      <StatusBadge status={a.status === 'published' ? 'active' : a.status === 'in-review' ? 'pending' : a.status} />
                      <div className="text-[11.5px] text-muted whitespace-nowrap">
                        {a.status === 'published' && a.publishedAt ? ago(a.publishedAt)
                          : a.status === 'scheduled' && a.scheduledFor ? `Goes live ${fmtDate(a.scheduledFor, { day: 'numeric', month: 'short' })}`
                            : `Edited ${ago(a.updatedAt)}`}
                      </div>
                    </div>
                  </Td>
                  <Td className="tabular-nums">{a.metrics.views ? a.metrics.views.toLocaleString('en-IN') : '—'}</Td>
                  <Td>
                    {a.metrics.avgReadPct ? (
                      <div className="w-24"><Progress value={a.metrics.avgReadPct} tone={a.metrics.avgReadPct >= 70 ? 'success' : 'brand'} /><span className="text-[11.5px] text-muted tabular-nums">{a.metrics.avgReadPct}%</span></div>
                    ) : <span className="text-muted">—</span>}
                  </Td>
                  <Td className="tabular-nums">{a.metrics.bookings || '—'}</Td>
                  <Td><Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={(e) => { e.stopPropagation(); setEditing(a) }}>Edit</Button></Td>
                </tr>
              )
            })}
          </Table>
        )}
      </Card>

      <Card>
        <CardHeader
          icon={<Search />}
          title="Search performance"
          subtitle="Queries bringing new patients to your domain — each one is a post doing acquisition work"
          action={<Button size="sm" variant="ghost" onClick={() => toast.info('Search Console export queued — you will get a CSV by email')}>Export</Button>}
        />
        <Table head={['Query', 'Position', 'Clicks', 'Impressions', 'Landing post']}>
          {SEARCH_QUERIES.map((s) => {
            const a = all.find((x) => x.id === s.article)
            return (
              <tr key={s.q} className="border-b border-line last:border-0">
                <Td><span className="text-[13px]">{s.q}</span></Td>
                <Td><Badge tone={s.position <= 3 ? 'success' : s.position <= 6 ? 'warning' : 'neutral'} className="tabular-nums">#{s.position}</Badge></Td>
                <Td className="tabular-nums">{s.clicks.toLocaleString('en-IN')}</Td>
                <Td className="tabular-nums text-muted">{s.impressions.toLocaleString('en-IN')}</Td>
                <Td>
                  {a ? (
                    <button className="text-[12.5px] text-brand hover:underline text-left line-clamp-1 max-w-[16rem] cursor-pointer" onClick={() => setEditing(a)}>{a.title}</button>
                  ) : <span className="text-muted">—</span>}
                </Td>
              </tr>
            )
          })}
        </Table>
      </Card>

      {editing && <Editor article={editing} onClose={() => setEditing(null)} onSaved={() => posts.reload()} />}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Editor
// ---------------------------------------------------------------------------
type EditTab = 'content' | 'seo' | 'publish'

function Editor({ article, onClose, onSaved }: { article: Article; onClose: () => void; onSaved: () => void }) {
  const nav = useNavigate()
  const toast = useToast()
  const { brand } = useBrand()
  const [a, setA] = useState<Article>(article)
  const [tab, setTab] = useState<EditTab>('content')
  const [saving, setSaving] = useState(false)
  const [outline, setOutline] = useState(false)
  const [lint, setLint] = useState<Awaited<ReturnType<typeof contentApi.aiReview>> | null>(null)
  const [linting, setLinting] = useState(false)
  const upd = (p: Partial<Article>) => setA((x) => ({ ...x, ...p }))
  const words = wordCount(a)

  const save = async () => {
    setSaving(true)
    const next = await contentApi.save({ ...a, slug: a.slug || slugify(a.title), readMins: Math.max(1, Math.round(words / 200)) })
    setA(next)
    setSaving(false)
    onSaved()
    toast.success('Post saved')
  }

  const runLint = async () => {
    setLinting(true)
    setLint(await contentApi.aiReview(a))
    setLinting(false)
  }

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        width={760}
        title={a.title || 'Untitled post'}
        subtitle={<span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <StatusBadge status={a.status === 'published' ? 'active' : a.status === 'in-review' ? 'pending' : a.status} />
          <span className="text-muted">·</span>
          {a.status === 'published' && a.slug ? (
            <button type="button" onClick={() => nav(`/blog/${a.slug}`)} className="font-mono text-[12px] text-brand hover:underline cursor-pointer inline-flex items-center gap-1">
              {brand.domain}/blog/{a.slug}<ExternalLink className="size-3" />
            </button>
          ) : (
            <span className="font-mono text-[12px] text-muted">{brand.domain}/blog/{a.slug || slugify(a.title) || 'untitled'}</span>
          )}
        </span>}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <span className="text-[12px] text-muted tabular-nums">{words} words · about {Math.max(1, Math.round(words / 200))} min to read</span>
            <div className="flex items-center gap-2">
              <Button variant="ghost" onClick={onClose}>Close</Button>
              <Button loading={saving} onClick={save}>Save post</Button>
            </div>
          </div>
        }
      >
        <Tabs<EditTab>
          className="mb-5"
          value={tab}
          onChange={setTab}
          tabs={[{ id: 'content', label: 'Content' }, { id: 'seo', label: 'SEO & targeting' }, { id: 'publish', label: 'Publish' }]}
        />

        {tab === 'content' && (
          <div className="space-y-5">
            <Field label="Title" hint="This is the headline on your site, in search results and in the push notification.">
              <Input value={a.title} onChange={(e) => upd({ title: e.target.value })} placeholder="What question does this post answer?" />
            </Field>
            <Field label="URL slug" hint={`${brand.domain}/blog/${a.slug || slugify(a.title) || '…'}`}>
              <Input value={a.slug} onChange={(e) => upd({ slug: slugify(e.target.value) })} placeholder={slugify(a.title) || 'auto-generated-from-title'} className="font-mono text-[13px]" />
            </Field>
            <Field label="Excerpt" hint="Shown on the blog index and in the patient portal card. Two sentences at most.">
              <Textarea value={a.excerpt} onChange={(e) => upd({ excerpt: e.target.value })} rows={2} />
            </Field>

            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Byline — provider" hint="The post carries this clinician's name and links to their profile.">
                <Select value={a.authorId} onChange={(e) => upd({ authorId: e.target.value })}>
                  {PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.name} — {p.specialty}</option>)}
                </Select>
              </Field>
              <Field label="Clinically reviewed by" hint="Optional second clinician, shown under the byline.">
                <Select value={a.reviewerId ?? ''} onChange={(e) => upd({ reviewerId: e.target.value || undefined })}>
                  <option value="">No separate reviewer</option>
                  {PROVIDERS.filter((p) => p.id !== a.authorId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </Field>
            </div>

            <div className="rounded-2xl border ai-border bg-ai-50/50 p-4">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 size-7.5 shrink-0 rounded-md bg-ai-50 text-ai grid place-items-center [&>svg]:size-4"><Sparkles /></span>
                  <div>
                    <div className="flex items-center gap-2"><h4 className="font-semibold text-[13.5px]">Writing assistance</h4><AIBadge /></div>
                    <p className="text-[12.5px] text-muted mt-0.5 max-w-md">Draft a structured outline from a topic, or lint this draft for reading level, safety guidance and SEO. Suggestions never publish on their own.</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="ai" icon={<Sparkles className="size-3.5" />} onClick={() => setOutline(true)}>Draft outline</Button>
                  <Button size="sm" variant="secondary" loading={linting} icon={<ListChecks className="size-3.5" />} onClick={runLint}>Check draft</Button>
                </div>
              </div>
              {lint && (
                <div className="mt-4 pt-4 border-t ai-border space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12.5px] font-medium">{lint.readingLevel}</span>
                    <Confidence value={lint.confidence} />
                  </div>
                  {lint.findings.map((f, i) => (
                    <div key={i} className="flex items-start gap-2 text-[12.5px]">
                      <span className={cn('mt-0.5 shrink-0 [&>svg]:size-3.5', f.kind === 'ok' ? 'text-emerald-700' : 'text-amber-700')}>
                        {f.kind === 'ok' ? <CheckCircle2 /> : <TriangleAlert />}
                      </span>
                      <span className={f.kind === 'ok' ? 'text-muted' : 'text-ink'}>{f.text}</span>
                    </div>
                  ))}
                  <p className="text-[11.5px] text-muted pt-1">{lint.model}</p>
                </div>
              )}
            </div>

            <BlockEditor blocks={a.body} onChange={(body) => upd({ body })} />
          </div>
        )}

        {tab === 'seo' && (
          <div className="space-y-5">
            <Card className="p-4">
              <div className="text-[12px] font-medium text-muted uppercase tracking-wider mb-2.5">Search result preview</div>
              <div className="rounded-xl bg-stone-50 border border-line p-3.5">
                <div className="text-[12px] text-muted">{brand.domain} › blog › {a.slug || slugify(a.title) || '…'}</div>
                <div className="text-[16px] text-brand-700 font-medium mt-0.5 line-clamp-1">{a.seo.title || a.title || 'Untitled post'}</div>
                <div className="text-[12.5px] text-ink/70 mt-1 line-clamp-2">{a.seo.description || a.excerpt || 'Add a meta description so search engines show the right summary.'}</div>
              </div>
            </Card>

            <Field label="Meta title" hint={`${a.seo.title.length} characters — aim for 50–60`}>
              <Input value={a.seo.title} onChange={(e) => upd({ seo: { ...a.seo, title: e.target.value } })} placeholder={a.title} />
            </Field>
            <Field label="Meta description" hint={`${a.seo.description.length} characters — aim for 110–165`}>
              <Textarea value={a.seo.description} onChange={(e) => upd({ seo: { ...a.seo, description: e.target.value } })} rows={3} />
            </Field>
            <Field label="Target keywords" hint="Comma separated. These are what patients actually type.">
              <Input value={a.seo.keywords.join(', ')} onChange={(e) => upd({ seo: { ...a.seo, keywords: e.target.value.split(',').map((k) => k.trim()).filter(Boolean) } })} />
            </Field>

            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Category">
                <Select value={a.category} onChange={(e) => upd({ category: e.target.value as CategoryId })}>
                  {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </Select>
              </Field>
              <Field label="Tags" hint="Used for related-post suggestions.">
                <Input value={a.tags.join(', ')} onChange={(e) => upd({ tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })} />
              </Field>
            </div>

            <Card className="p-4">
              <div className="flex items-start gap-2.5 mb-3">
                <span className="mt-0.5 size-7.5 shrink-0 rounded-md bg-stone-100 text-ink/75 grid place-items-center [&>svg]:size-4"><Users /></span>
                <div>
                  <h4 className="font-semibold text-[13.5px]">Who sees this in their portal</h4>
                  <p className="text-[12.5px] text-muted mt-0.5">Patients with a matching condition get this post at the top of their health library, and in the push notification when it publishes. Leave empty for general browse only.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {TARGET_CONDITIONS.map((c) => {
                  const on = a.targets.includes(c)
                  return (
                    <button
                      key={c}
                      onClick={() => upd({ targets: on ? a.targets.filter((x) => x !== c) : [...a.targets, c] })}
                      className={cn('inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-[12.5px] font-medium ring-1 ring-inset transition-colors cursor-pointer',
                        on ? 'bg-brand-50 text-brand-700 ring-brand-200' : 'bg-surface text-ink/70 ring-line hover:bg-ink/[0.03]')}
                    >
                      {on && <Check className="size-3.5" />}{c}
                    </button>
                  )
                })}
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-start gap-2.5 mb-3">
                <span className="mt-0.5 size-7.5 shrink-0 rounded-md bg-stone-100 text-ink/75 grid place-items-center [&>svg]:size-4"><Languages /></span>
                <div>
                  <h4 className="font-semibold text-[13.5px]">Published languages</h4>
                  <p className="text-[12.5px] text-muted mt-0.5">Patients read in their chosen portal language. Translations are drafted by the content team and reviewed by a clinician who speaks it.</p>
                </div>
              </div>
              <div className="space-y-2.5">
                {LANGS.map((l) => (
                  <Checkbox
                    key={l.id}
                    checked={a.languages.includes(l.id)}
                    onChange={(v) => upd({ languages: v ? [...a.languages, l.id] : a.languages.filter((x) => x !== l.id) })}
                    label={l.label}
                  />
                ))}
              </div>
            </Card>
          </div>
        )}

        {tab === 'publish' && <PublishTab a={a} upd={upd} onSaved={(next) => { setA(next); onSaved() }} />}
      </Drawer>

      {outline && <OutlineModal category={a.category} onClose={() => setOutline(false)} onAccept={(blocks, seo, tags) => { upd({ body: [...a.body, ...blocks], seo: a.seo.title ? a.seo : seo, tags: a.tags.length ? a.tags : tags }); setOutline(false); toast.success('Outline inserted — edit it before publishing') }} />}
    </>
  )
}

// ---------------------------------------------------------------------------
function PublishTab({ a, upd, onSaved }: { a: Article; upd: (p: Partial<Article>) => void; onSaved: (next: Article) => void }) {
  const toast = useToast()
  const nav = useNavigate()
  const [busy, setBusy] = useState<'publish' | 'schedule' | 'review' | 'unpublish' | null>(null)
  const [when, setWhen] = useState(a.scheduledFor?.slice(0, 10) ?? '')
  const [askReview, setAskReview] = useState(false)
  const author = authorOf(a)
  const reviewer = reviewerOf(a)
  const ready = a.title.trim().length > 5 && a.excerpt.trim().length > 10 && a.body.length > 0
  const gate = approvalState(a)
  const pendingReview = !!a.review && !a.review.decision

  const doPublish = async () => {
    setBusy('publish')
    try {
      const r = await contentApi.publish(a.id, { push: a.pushOnPublish })
      onSaved(r.article)
      toast.success(r.pushed ? `Published — push sent to ${r.reach.toLocaleString('en-IN')} patients` : 'Published to your website and the patient portal')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not publish')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-5">
      <Card className="p-4">
        <div className="flex items-start gap-3">
          <Avatar name={author.name} size={44} />
          <div className="min-w-0">
            <div className="font-semibold text-[14px]">{author.name}</div>
            <div className="text-[12.5px] text-muted">{author.specialty} · {author.department}</div>
            {reviewer && <div className="text-[12px] text-muted mt-1">Clinically reviewed by {reviewer.name}</div>}
            <Button size="sm" variant="ghost" className="mt-2 -ml-2" onClick={() => nav(`/doctors/${author.id}`)}>View public profile <ArrowRight className="size-3.5" /></Button>
          </div>
        </div>
      </Card>

      {!ready && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-2.5">
          <span className="mt-0.5 text-amber-700 [&>svg]:size-4 shrink-0"><TriangleAlert /></span>
          <div className="text-[12.5px] text-amber-800">
            <span className="font-medium">Not ready to publish.</span> A post needs a title, an excerpt and at least one content block before it can go live.
          </div>
        </div>
      )}

      <ApprovalCard a={a} />

      {hasUnpublishedEdits(a) && (
        <div className="rounded-2xl border border-line bg-stone-50 p-4 flex items-start gap-2.5">
          <span className="mt-0.5 text-muted [&>svg]:size-4 shrink-0"><Eye /></span>
          <div className="text-[12.5px] text-ink/75 leading-relaxed">
            <span className="font-medium text-ink">Readers still see the approved version.</span> Your edits are saved here but are not
            public — the blog and the patient portal keep serving the words {a.review?.decidedBy ?? 'the reviewer'} signed off until a new
            approval is republished.
          </div>
        </div>
      )}

      <Card className="p-4 space-y-4">
        <Toggle
          checked={a.pushOnPublish}
          onChange={(v) => upd({ pushOnPublish: v })}
          label="Notify patients when this publishes"
          description={a.targets.length
            ? `Push and in-app notification to patients with ${a.targets.join(', ')}, plus anyone following ${categoryLabel(a.category)}.`
            : 'Push and in-app notification to patients following this category. Add condition targeting on the SEO tab to reach the right people.'}
        />
        <Toggle checked={!!a.featured} onChange={(v) => upd({ featured: v })} label="Feature on the blog homepage" description="Pinned to the top of the index and the portal health library." />
        {a.pushSentAt && (
          <div className="flex items-center gap-2 text-[12px] text-muted pt-1">
            <Bell className="size-3.5" />Last push sent {ago(a.pushSentAt)}
          </div>
        )}
      </Card>

      <div className="grid sm:grid-cols-2 gap-3">
        <Button disabled={!ready || !gate.ok} loading={busy === 'publish'} icon={<Megaphone className="size-4" />} onClick={doPublish}>
          {a.status === 'published' ? 'Republish now' : 'Publish now'}
        </Button>
        <Button
          variant="secondary"
          disabled={!ready || pendingReview}
          loading={busy === 'review'}
          icon={<Eye className="size-4" />}
          onClick={() => setAskReview(true)}
        >
          {pendingReview ? 'Awaiting clinical review' : 'Send for clinical review'}
        </Button>
      </div>

      <Card className="p-4">
        <div className="text-[13px] font-medium mb-2.5">Schedule instead</div>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Go live on" className="flex-1 min-w-[12rem]">
            <Input type="date" value={when} onChange={(e) => setWhen(e.target.value)} />
          </Field>
          <Button
            variant="outline"
            disabled={!when || !ready || !gate.ok}
            loading={busy === 'schedule'}
            icon={<Clock className="size-4" />}
            onClick={async () => { setBusy('schedule'); const n = await contentApi.schedule(a.id, new Date(when).toISOString()); setBusy(null); onSaved(n); toast.success(`Scheduled for ${fmtDate(n.scheduledFor!)}`) }}
          >
            Schedule
          </Button>
        </div>
      </Card>

      {a.status === 'published' && (
        <Card className="p-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
            {([['Readers', a.metrics.views], ['Shares', a.metrics.shares], ['Saved', a.metrics.saves], ['Bookings', a.metrics.bookings]] as const).map(([l, v]) => (
              <div key={l}>
                <div className="font-display text-[22px] font-semibold tabular-nums leading-none">{v.toLocaleString('en-IN')}</div>
                <div className="text-[12px] text-muted mt-1">{l}</div>
              </div>
            ))}
          </div>
          <Button
            variant="ghost"
            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 -ml-2"
            loading={busy === 'unpublish'}
            onClick={async () => { setBusy('unpublish'); const n = await contentApi.unpublish(a.id); setBusy(null); onSaved(n); toast.info('Unpublished — back to draft, and removed from patient feeds') }}
          >
            Unpublish
          </Button>
        </Card>
      )}

      <RequestReviewModal
        open={askReview}
        a={a}
        onClose={() => setAskReview(false)}
        onSent={(n) => { setAskReview(false); onSaved(n) }}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
/** Where this article stands with its reviewing clinician — the gate on publishing. */
function ApprovalCard({ a }: { a: Article }) {
  const gate = approvalState(a)
  const r = a.review
  const reviewer = r ? PROVIDERS.find((p) => p.id === r.reviewerId) : undefined

  if (!r) {
    return (
      <Card className="p-4 flex items-start gap-3">
        <span className="mt-0.5 size-8 shrink-0 rounded-xl bg-stone-100 text-ink/70 grid place-items-center [&>svg]:size-4"><ShieldCheck /></span>
        <div className="min-w-0">
          <h4 className="font-semibold text-[13.5px]">No clinical approval yet</h4>
          <p className="text-[12.5px] text-muted mt-1 leading-relaxed">
            Patient-facing clinical content has to be signed off by the clinician whose name it carries before it can publish.
          </p>
        </div>
      </Card>
    )
  }

  if (!r.decision) {
    return (
      <Card className="p-4 flex items-start gap-3 border-amber-200 bg-amber-50">
        <span className="mt-0.5 size-8 shrink-0 rounded-xl bg-amber-100 text-amber-700 grid place-items-center [&>svg]:size-4"><Clock /></span>
        <div className="min-w-0">
          <h4 className="font-semibold text-[13.5px] text-amber-800">Waiting on {reviewer?.name ?? 'the reviewer'}</h4>
          <p className="text-[12.5px] text-amber-800/80 mt-1 leading-relaxed">
            Sent {ago(r.requestedAt)} by {r.requestedBy}. It appears in their console under Content review.
          </p>
        </div>
      </Card>
    )
  }

  if (r.decision === 'approved' && gate.ok) {
    return (
      <Card className="p-4 border-emerald-200 bg-emerald-50">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 size-8 shrink-0 rounded-xl bg-emerald-100 text-emerald-700 grid place-items-center [&>svg]:size-4"><ShieldCheck /></span>
          <div className="min-w-0">
            <h4 className="font-semibold text-[13.5px] text-emerald-800">Approved by {r.decidedBy}</h4>
            <p className="text-[12.5px] text-emerald-800/80 mt-1">
              {r.decidedAt && fmtDate(r.decidedAt)} · version <span className="font-mono">{r.contentHash}</span>
            </p>
            {r.attestation && <p className="text-[12px] text-emerald-900/75 mt-2 italic leading-relaxed">“{r.attestation}”</p>}
            {r.decisionNote && <p className="text-[12px] text-emerald-900/75 mt-1.5">Note: {r.decisionNote}</p>}
          </div>
        </div>
      </Card>
    )
  }

  // Approved, but the words have moved on since.
  return (
    <Card className="p-4 border-rose-200 bg-rose-50 flex items-start gap-3">
      <span className="mt-0.5 size-8 shrink-0 rounded-xl bg-rose-100 text-rose-700 grid place-items-center [&>svg]:size-4"><TriangleAlert /></span>
      <div className="min-w-0">
        <h4 className="font-semibold text-[13.5px] text-rose-800">
          {r.decision === 'approved' ? 'Approval no longer valid' : r.decision === 'changes-requested' ? 'Changes requested' : 'Rejected'}
        </h4>
        <p className="text-[12.5px] text-rose-800/80 mt-1 leading-relaxed">{gate.reason}</p>
        {r.decisionNote && <p className="text-[12px] text-rose-900/75 mt-1.5">{r.decidedBy}: “{r.decisionNote}”</p>}
      </div>
    </Card>
  )
}

function RequestReviewModal({ open, a, onClose, onSent }: {
  open: boolean
  a: Article
  onClose: () => void
  onSent: (n: Article) => void
}) {
  const toast = useToast()
  const [reviewerId, setReviewerId] = useState(a.reviewerId ?? a.authorId)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const reviewer = PROVIDERS.find((p) => p.id === reviewerId)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Send for clinical review"
      subtitle="The clinician reads this version and either approves it under their own name or sends it back. Nothing publishes without that."
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            loading={busy}
            icon={<Send className="size-4" />}
            onClick={async () => {
              setBusy(true)
              const n = await contentApi.requestReview(a.id, reviewerId, note.trim() || undefined)
              setBusy(false)
              onSent(n)
              toast.success(`Sent to ${reviewer?.name ?? 'the reviewer'} for clinical review`)
            }}
          >
            Send for review
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="Reviewing clinician" hint="Normally the clinician whose byline the article carries.">
          <Select value={reviewerId} onChange={(e) => setReviewerId(e.target.value)}>
            {PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.name} — {p.specialty}</option>)}
          </Select>
        </Field>
        <Field label="Note for the reviewer" hint="Optional — what you would like them to look at.">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="e.g. please check the dosing paragraph and the red-flag list" />
        </Field>
        <div className="rounded-xl bg-stone-50 border border-line p-3.5 text-[12.5px] text-muted leading-relaxed">
          This review is pinned to the current version (<span className="font-mono">{contentHash(a)}</span>). If the article is edited
          afterwards, the approval stops applying and it has to come back here.
        </div>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
function BlockEditor({ blocks, onChange }: { blocks: Block[]; onChange: (b: Block[]) => void }) {
  const set = (i: number, p: Partial<Block>) => onChange(blocks.map((b, j) => (j === i ? { ...b, ...p } : b)))
  const add = (kind: Block['kind']) => onChange([...blocks, kind === 'list' ? { kind, items: [''] } : { kind, text: '' }])
  const move = (i: number, d: -1 | 1) => {
    const j = i + d
    if (j < 0 || j >= blocks.length) return
    const next = [...blocks]
    ;[next[i], next[j]] = [next[j], next[i]]
    onChange(next)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-[13px] font-semibold uppercase tracking-wider text-muted">Body</h4>
        <div className="flex flex-wrap items-center gap-1.5">
          {(['para', 'h2', 'list', 'callout', 'quote'] as const).map((k) => (
            <Button key={k} size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => add(k)}>{BLOCK_LABEL[k]}</Button>
          ))}
        </div>
      </div>

      {blocks.length === 0 ? (
        <Card><EmptyState icon={<FileText />} title="Empty post" body="Add a paragraph to start, or use the AI outline above to lay out the structure first." /></Card>
      ) : (
        blocks.map((b, i) => (
          <Card key={i} className="p-3.5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <Badge tone={b.kind === 'callout' ? 'warning' : b.kind === 'h2' ? 'brand' : 'neutral'}>
                {b.kind === 'callout' ? <TriangleAlert className="size-3" /> : b.kind === 'quote' ? <MessageSquareText className="size-3" /> : null}
                {BLOCK_LABEL[b.kind]}
              </Badge>
              <div className="flex items-center gap-0.5">
                <Button size="sm" variant="ghost" onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="size-3.5" /></Button>
                <Button size="sm" variant="ghost" onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="size-3.5" /></Button>
                <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => onChange(blocks.filter((_, j) => j !== i))} aria-label="Delete block"><Trash2 className="size-3.5" /></Button>
              </div>
            </div>
            {b.kind === 'list' ? (
              <div className="space-y-2">
                {(b.items ?? []).map((it, k) => (
                  <div key={k} className="flex items-center gap-2">
                    <span className="size-1.5 rounded-full bg-brand shrink-0" />
                    <Input
                      value={it}
                      placeholder="A single, actionable point"
                      onChange={(e) => set(i, { items: (b.items ?? []).map((x, m) => (m === k ? e.target.value : x)) })}
                    />
                    <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => set(i, { items: (b.items ?? []).filter((_, m) => m !== k) })} aria-label="Remove item"><Trash2 className="size-3.5" /></Button>
                  </div>
                ))}
                <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => set(i, { items: [...(b.items ?? []), ''] })}>Add item</Button>
              </div>
            ) : b.kind === 'h2' ? (
              <Input value={b.text ?? ''} onChange={(e) => set(i, { text: e.target.value })} placeholder="Section heading" className="font-semibold" />
            ) : (
              <Textarea
                value={b.text ?? ''}
                onChange={(e) => set(i, { text: e.target.value })}
                rows={b.kind === 'quote' ? 2 : 4}
                placeholder={b.kind === 'callout' ? 'When to call us, and what not to do at home.' : b.kind === 'quote' ? 'A line in the clinician’s own voice.' : 'Write in plain language. Short sentences.'}
              />
            )}
          </Card>
        ))
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
function OutlineModal({ category, onClose, onAccept }: {
  category: CategoryId
  onClose: () => void
  onAccept: (blocks: Block[], seo: Article['seo'], tags: string[]) => void
}) {
  const [topic, setTopic] = useState('')
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<Awaited<ReturnType<typeof contentApi.aiOutline>> | null>(null)

  const run = async () => {
    setBusy(true)
    setRes(await contentApi.aiOutline(topic, category))
    setBusy(false)
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={<span className="flex items-center gap-2">Draft an outline <AIBadge /></span>}
      subtitle="Describe the patient question. You get a structure to edit — nothing is written for you, and nothing publishes without your review."
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>{res ? 'Reject' : 'Cancel'}</Button>
          {res
            ? <Button variant="ai" icon={<Check className="size-4" />} onClick={() => onAccept(res.blocks, res.seo, res.tags)}>Insert into draft</Button>
            : <Button variant="ai" loading={busy} disabled={topic.trim().length < 3} icon={<Sparkles className="size-4" />} onClick={run}>Generate outline</Button>}
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="Topic" hint="Write it the way a patient would ask it.">
          <Input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. why my ankles swell in the evening" onKeyDown={(e) => { if (e.key === 'Enter' && topic.trim().length >= 3 && !res) run() }} />
        </Field>

        {busy && (
          <Card className="p-4 space-y-3">
            <div className="flex items-center gap-2 text-[13px] text-ai"><Sparkles className="size-4 animate-pulse" />Drafting a structure for {categoryLabel(category)}…</div>
            <Skeleton className="h-4 w-3/4" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-5/6" />
          </Card>
        )}

        {res && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12.5px] text-muted">{res.model}</span>
              <Confidence value={res.confidence} />
            </div>
            <Card className="p-4">
              <div className="text-[12px] font-medium text-muted uppercase tracking-wider mb-2">Suggested headlines</div>
              <ul className="space-y-1.5">
                {res.titles.map((t) => <li key={t} className="text-[13px] flex items-start gap-2"><span className="mt-1.5 size-1.5 rounded-full bg-ai shrink-0" />{t}</li>)}
              </ul>
            </Card>
            <Card className="p-4">
              <div className="text-[12px] font-medium text-muted uppercase tracking-wider mb-2.5">Structure</div>
              <div className="space-y-2.5">
                {res.blocks.map((b, i) => (
                  <div key={i} className="flex items-start gap-2.5">
                    <Badge tone={b.kind === 'callout' ? 'warning' : b.kind === 'h2' ? 'brand' : 'neutral'} className="shrink-0 mt-0.5">{BLOCK_LABEL[b.kind]}</Badge>
                    <div className="text-[12.5px] text-ink/80 min-w-0">
                      {b.text}
                      {b.items && <ul className="mt-1 space-y-0.5">{b.items.map((it) => <li key={it} className="flex items-start gap-1.5"><span className="mt-1.5 size-1 rounded-full bg-stone-400 shrink-0" />{it}</li>)}</ul>}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
            <HumanReviewNote />
          </>
        )}
      </div>
    </Modal>
  )
}
