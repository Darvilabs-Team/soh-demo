// Content review — the clinician's side of the health library.
//
// An article carrying a doctor's byline cannot reach patients until that doctor has
// read it and attested to it here. The attestation is stored verbatim against the
// exact version reviewed, and every decision is written to the audit trail.

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight, BookOpenText, Check, CheckCircle2, Clock, ExternalLink, Eye, FileText, MessageSquareText,
  Pencil, ShieldCheck, TriangleAlert, X,
} from '../../components/icons'
import {
  Avatar, Badge, Button, Card, CardHeader, Checkbox, Drawer, EmptyState, Field, PageHeader, Segmented,
  Skeleton, Stat, Textarea,
} from '../../components/ui'
import { ArticleBody } from '../../components/ArticleBody'
import { useAsync, useSession, useToast } from '../../lib/hooks'
import { PROVIDERS } from '../../lib/data'
import { ago, cn, fmtDate } from '../../lib/utils'
import {
  ATTESTATION, authorOf, categoryLabel, contentApi, wordCount, type Article, type ReviewDecision,
} from '../../lib/mock/content'

/** The signed-in clinician. Dr. Ananya Sharma is the demo's provider. */
const ME = 'p1'

type Scope = 'mine' | 'all'

export default function ContentReview() {
  const { role } = useSession()
  const isClinician = role === 'provider'
  const queue = useAsync(() => contentApi.reviewQueue(ME), [])
  const [scope, setScope] = useState<Scope>(isClinician ? 'mine' : 'all')
  const [open, setOpen] = useState<Article | null>(null)

  const mine = queue.data?.mine ?? []
  const all = queue.data?.all ?? []
  const rows = scope === 'mine' ? mine : all
  const me = PROVIDERS.find((p) => p.id === ME)!
  const oldest = [...all].sort((a, b) => a.review!.requestedAt.localeCompare(b.review!.requestedAt))[0]

  return (
    <div>
      <PageHeader
        eyebrow="Patient education"
        title="Content review"
        subtitle={isClinician
          ? 'Articles waiting for your sign-off. Nothing published under your name reaches a patient until you have read it here.'
          : 'Clinical sign-off queue for the health library. Only the reviewing clinician can approve an article.'}
        actions={<Badge tone="brand" className="h-7 px-2.5"><ShieldCheck className="size-3.5" />Human-in-the-loop</Badge>}
      />

      <div className="grid sm:grid-cols-3 gap-4 mb-6">
        <Stat label={isClinician ? 'Waiting on you' : `Waiting on ${me.name}`} value={mine.length} icon={<Clock />} tone={mine.length ? 'warning' : 'brand'} hint={isClinician ? me.name : 'You cannot sign off on their behalf'} />
        <Stat label="Open across the hospital" value={all.length} icon={<BookOpenText />} />
        <Stat
          label="Longest waiting"
          value={oldest ? ago(oldest.review!.requestedAt).replace(' ago', '') : '—'}
          icon={<TriangleAlert />}
          tone={oldest ? 'warning' : 'brand'}
          hint={oldest ? oldest.title.slice(0, 40) + '…' : 'Nothing outstanding'}
        />
      </div>

      <Segmented
        className="mb-5"
        value={scope}
        onChange={setScope}
        options={[{ id: 'mine', label: `Assigned to me ${mine.length}` }, { id: 'all', label: `All open ${all.length}` }]}
      />

      {queue.loading ? (
        <div className="space-y-4">{[0, 1].map((i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}</div>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CheckCircle2 />}
            title={scope === 'mine' ? 'Nothing waiting on you' : 'No articles in review'}
            body={scope === 'mine'
              ? 'When the content team sends an article out under your byline, it lands here for your sign-off.'
              : 'Every article is either still in draft or already approved.'}
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {rows.map((a) => <QueueCard key={a.id} a={a} mine={isClinician && a.review!.reviewerId === ME} onOpen={() => setOpen(a)} />)}
        </div>
      )}

      {open && (
        <ReviewDrawer
          a={open}
          canDecide={isClinician && open.review!.reviewerId === ME}
          onClose={() => setOpen(null)}
          onDecided={() => { setOpen(null); queue.reload() }}
        />
      )}
    </div>
  )
}

function QueueCard({ a, mine, onOpen }: { a: Article; mine: boolean; onOpen: () => void }) {
  const author = authorOf(a)
  const reviewer = PROVIDERS.find((p) => p.id === a.review!.reviewerId)
  const waited = Math.round((Date.now() - new Date(a.review!.requestedAt).getTime()) / 86400000)

  return (
    <Card className="p-5 cursor-pointer hover:shadow-pop transition-shadow" onClick={onOpen}>
      <div className="flex flex-col sm:flex-row sm:items-start gap-4">
        <span className="size-10 shrink-0 rounded-xl bg-brand-50 text-brand grid place-items-center [&>svg]:size-5"><BookOpenText /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <Badge tone="neutral">{categoryLabel(a.category)}</Badge>
            {mine ? <Badge tone="warning" dot>Your sign-off</Badge> : <Badge tone="neutral">For {reviewer?.name}</Badge>}
            {waited >= 2 && <Badge tone="danger">Waiting {waited} days</Badge>}
          </div>
          <h3 className="font-semibold text-[15px] leading-snug">{a.title}</h3>
          <p className="text-[13px] text-muted mt-1.5 line-clamp-2 leading-relaxed">{a.excerpt}</p>

          {a.review!.note && (
            <div className="mt-3 rounded-xl bg-stone-50 border border-line p-3 flex items-start gap-2.5">
              <MessageSquareText className="size-4 text-muted shrink-0 mt-0.5" />
              <p className="text-[12.5px] text-ink/75 leading-relaxed">{a.review!.note}</p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mt-3.5 text-[12px] text-muted">
            <span className="inline-flex items-center gap-1.5"><Avatar name={author.name} size={20} />Byline {author.name}</span>
            <span aria-hidden>·</span>
            <span>Sent by {a.review!.requestedBy} {ago(a.review!.requestedAt)}</span>
            <span aria-hidden>·</span>
            <span className="tabular-nums">{wordCount(a)} words · {a.readMins} min</span>
          </div>
        </div>
        <Button size="sm" variant={mine ? 'primary' : 'secondary'} className="shrink-0" onClick={(e) => { e.stopPropagation(); onOpen() }}>
          {mine ? 'Review' : 'Read'} <ArrowRight className="size-3.5" />
        </Button>
      </div>
    </Card>
  )
}

function ReviewDrawer({ a, canDecide, onClose, onDecided }: {
  a: Article
  canDecide: boolean
  onClose: () => void
  onDecided: () => void
}) {
  const nav = useNavigate()
  const toast = useToast()
  const [attested, setAttested] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState<ReviewDecision | null>(null)
  const author = authorOf(a)

  const decide = async (decision: ReviewDecision) => {
    if (decision !== 'approved' && !note.trim()) {
      toast.error('Say what needs changing — the content team only sees what you write here.')
      return
    }
    setBusy(decision)
    try {
      await contentApi.decideReview(a.id, decision, { note: note.trim() || undefined, attested })
      toast.success(
        decision === 'approved' ? `Approved — published under your name once the content team releases it`
          : decision === 'changes-requested' ? 'Sent back with your notes'
            : 'Rejected — returned to draft',
      )
      onDecided()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not record the decision')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      width={760}
      title={a.title}
      subtitle={
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Badge tone="neutral">{categoryLabel(a.category)}</Badge>
          <span className="text-muted">·</span>
          <span className="text-muted">Byline {author.name}</span>
          <span className="text-muted">·</span>
          <span className="text-muted font-mono text-[12px]">version {a.review!.contentHash}</span>
        </span>
      }
      footer={
        canDecide ? (
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <Button
              variant="ghost"
              className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
              loading={busy === 'rejected'}
              icon={<X className="size-4" />}
              onClick={() => decide('rejected')}
            >
              Reject
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="secondary" loading={busy === 'changes-requested'} icon={<Pencil className="size-4" />} onClick={() => decide('changes-requested')}>
                Request changes
              </Button>
              <Button disabled={!attested} loading={busy === 'approved'} icon={<Check className="size-4" />} onClick={() => decide('approved')}>
                Approve & sign
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 w-full">
            <span className="text-[12.5px] text-muted">Only {PROVIDERS.find((p) => p.id === a.review!.reviewerId)?.name} can approve this.</span>
            <Button variant="ghost" onClick={onClose}>Close</Button>
          </div>
        )
      }
    >
      <div className="space-y-5">
        {a.review!.note && (
          <Card className="p-4 bg-stone-50">
            <div className="text-[12px] font-medium text-muted uppercase tracking-wider mb-1.5">From {a.review!.requestedBy}</div>
            <p className="text-[13px] leading-relaxed">{a.review!.note}</p>
          </Card>
        )}

        <Card className="p-4">
          <div className="flex flex-wrap items-center gap-4 text-[12.5px]">
            <span className="inline-flex items-center gap-2"><Avatar name={author.name} size={28} />{author.name}</span>
            <span className="text-muted">{wordCount(a)} words · {a.readMins} min read</span>
            <span className="text-muted">Edited by {a.lastEditedBy} {ago(a.updatedAt)}</span>
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => nav(`/blog/${a.slug}`)}>
              Preview <ExternalLink className="size-3.5" />
            </Button>
          </div>
          {a.targets.length > 0 && (
            <div className="mt-3 pt-3 border-t border-line">
              <div className="text-[12px] text-muted mb-1.5">Will be pushed to patients with</div>
              <div className="flex flex-wrap gap-1.5">
                {a.targets.map((t) => <Badge key={t} tone="brand">{t}</Badge>)}
              </div>
            </div>
          )}
        </Card>

        <div className="rounded-2xl border border-line bg-surface p-5">
          <div className="text-[12px] font-medium text-muted uppercase tracking-wider mb-3">The article, as it would publish</div>
          <h1 className="font-display text-[22px] font-semibold leading-tight tracking-tight">{a.title}</h1>
          <p className="text-[14px] text-muted mt-2.5 leading-relaxed">{a.excerpt}</p>
          <div className="mt-5"><ArticleBody blocks={a.body} /></div>
        </div>

        {a.reviewHistory.length > 0 && (
          <Card>
            <CardHeader icon={<FileText />} title="Earlier reviews" subtitle="The editorial record for this article" />
            <div className="px-5 pb-5 space-y-3">
              {[...a.reviewHistory].reverse().map((r) => (
                <div key={r.id + (r.decidedAt ?? '')} className="flex items-start gap-2.5 text-[12.5px]">
                  <span className={cn('mt-0.5 shrink-0 [&>svg]:size-3.5', r.decision === 'approved' ? 'text-emerald-700' : 'text-amber-700')}>
                    {r.decision === 'approved' ? <CheckCircle2 /> : <TriangleAlert />}
                  </span>
                  <div>
                    <span className="font-medium">{r.decidedBy}</span>
                    <span className="text-muted"> — {r.decision} {r.decidedAt && `on ${fmtDate(r.decidedAt)}`} · version <span className="font-mono">{r.contentHash}</span></span>
                    {r.decisionNote && <div className="text-muted mt-0.5">“{r.decisionNote}”</div>}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {canDecide && (
          <Card className="p-5 ai-border">
            <div className="flex items-start gap-2.5 mb-4">
              <span className="mt-0.5 size-7.5 shrink-0 rounded-md bg-brand-50 text-brand grid place-items-center [&>svg]:size-4"><ShieldCheck /></span>
              <div>
                <h4 className="font-semibold text-[13.5px]">Your decision</h4>
                <p className="text-[12.5px] text-muted mt-0.5 leading-relaxed">
                  Recorded against version <span className="font-mono">{a.review!.contentHash}</span> and written to the audit trail.
                  If the article is edited afterwards, your approval stops applying.
                </p>
              </div>
            </div>

            <Field label="Note" hint="Required when requesting changes or rejecting. Shown to the content team.">
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="e.g. the paracetamol dose needs to be by weight, not by age" />
            </Field>

            <label className="flex items-start gap-3 mt-4 p-3.5 rounded-xl bg-stone-50 border border-line cursor-pointer">
              <span className="mt-0.5"><Checkbox checked={attested} onChange={setAttested} /></span>
              <span className="text-[12.5px] leading-relaxed text-ink/80">{ATTESTATION}</span>
            </label>
            {!attested && (
              <p className="text-[12px] text-muted mt-2 flex items-center gap-1.5">
                <Eye className="size-3.5" />Approval stays disabled until you confirm you have read it.
              </p>
            )}
          </Card>
        )}
      </div>
    </Drawer>
  )
}
