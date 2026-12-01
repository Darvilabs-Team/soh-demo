// Renders a health article's body blocks. Shared by the patient portal reader
// (/portal/learn) and the public blog (/blog/:slug) so an article reads identically
// whether or not the reader is signed in.

import { TriangleAlert } from './icons'
import type { Block } from '../lib/mock/content'

export function ArticleBody({ blocks }: { blocks: Block[] }) {
  return (
    <div className="space-y-5">
      {blocks.map((b, i) => <BlockView key={i} b={b} />)}
    </div>
  )
}

function BlockView({ b }: { b: Block }) {
  if (b.kind === 'h2') return <h2 className="font-display text-[20px] font-semibold tracking-tight pt-4">{b.text}</h2>
  if (b.kind === 'list')
    return (
      <ul className="space-y-2.5">
        {(b.items ?? []).map((it, i) => (
          <li key={i} className="flex items-start gap-2.5 text-[15px] leading-relaxed">
            <span className="mt-2 size-1.5 rounded-full bg-brand shrink-0" />
            <span>{it}</span>
          </li>
        ))}
      </ul>
    )
  if (b.kind === 'callout')
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4.5 flex items-start gap-3">
        <span className="mt-0.5 size-7 shrink-0 rounded-lg bg-amber-100 text-amber-700 grid place-items-center [&>svg]:size-4"><TriangleAlert /></span>
        <p className="text-[14px] text-amber-800 leading-relaxed">{b.text}</p>
      </div>
    )
  if (b.kind === 'quote')
    return (
      <blockquote className="border-l-2 border-brand pl-4.5 py-1">
        <p className="font-display text-[18px] leading-snug text-ink/85 italic">{b.text}</p>
      </blockquote>
    )
  return <p className="text-[15px] leading-relaxed text-ink/85">{b.text}</p>
}

/** Standing medical disclaimer shown at the foot of every article, signed in or not. */
export function ArticleDisclaimer() {
  return (
    <div className="rounded-2xl bg-surface border border-line shadow-card p-5 flex items-start gap-3">
      <span className="mt-0.5 size-8 shrink-0 rounded-xl bg-amber-50 text-amber-700 grid place-items-center [&>svg]:size-4"><TriangleAlert /></span>
      <p className="text-[12.5px] text-muted leading-relaxed">
        General health education, reviewed by a clinician at this hospital. It is not a diagnosis and not a prescription. Do not change
        any medicine on the strength of this article — speak to your own doctor instead. If you have chest pain, severe breathlessness,
        weakness on one side, or you feel this is an emergency, call emergency services or go to the nearest emergency department.
      </p>
    </div>
  )
}
