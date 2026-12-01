// Health content & patient education — mock data and fake calls.
//
// Two surfaces share this module:
//   • Branding → Content (staff): authoring, SEO, provider byline, publish → push, per-article analytics
//   • /portal/learn (patient): a reading surface targeted at the member's conditions and care plan
//
// Everything is fictional. In-memory, persistent for the session.

import { PROVIDERS } from '../data'
import { sleep } from '../utils'
import { currentActor, pushAudit } from './auditx'

const lat = (min = 300, max = 800) => sleep(min + Math.random() * (max - min))
const aiLat = () => sleep(1500 + Math.random() * 1400)
const clone = <T,>(v: T): T => structuredClone(v)
const rid = (p: string) => `${p}${Math.random().toString(36).slice(2, 8)}`
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString()
const daysAhead = (n: number) => new Date(Date.now() + n * 86400000).toISOString()

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export type ArticleStatus = 'draft' | 'in-review' | 'approved' | 'scheduled' | 'published'
export type ReviewDecision = 'approved' | 'changes-requested' | 'rejected'

/**
 * A clinical review of one version of an article.
 *
 * `contentHash` pins the review to the words that were actually read. Editing an
 * approved article invalidates the approval, so nothing can be approved in a safe
 * form and then quietly changed before it reaches patients.
 */
export interface ReviewRequest {
  id: string
  requestedBy: string
  requestedAt: string
  /** The clinician who must act. Normally the byline author. */
  reviewerId: string
  note?: string
  contentHash: string
  decision?: ReviewDecision
  decidedAt?: string
  decidedBy?: string
  decisionNote?: string
  /** Stored verbatim, as the clinician's own attestation. */
  attestation?: string
}

export const ATTESTATION =
  'I have read this article in full. It is clinically accurate, safe for a patient to act on without supervision, '
  + 'and I am content for it to be published under my name.'

/** Cheap content fingerprint — changes whenever the words a reviewer read change. */
export function contentHash(a: Pick<Article, 'title' | 'excerpt' | 'body' | 'targets'>) {
  const src = a.title + '\u0000' + a.excerpt + '\u0000' + a.targets.join(',') + '\u0000'
    + a.body.map((b) => `${b.kind}:${b.text ?? ''}:${(b.items ?? []).join('|')}`).join('\u0000')
  let h = 0x811c9dc5
  for (let i = 0; i < src.length; i++) { h ^= src.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return (h >>> 0).toString(16).padStart(8, '0')
}

/** The approved snapshot that readers get, regardless of later edits in the console. */
export const snapshotOf = (a: Article): NonNullable<Article['live']> => ({
  title: a.title, excerpt: a.excerpt, body: structuredClone(a.body), readMins: a.readMins,
  contentHash: contentHash(a), publishedAt: a.publishedAt ?? new Date().toISOString(),
})

/** What a patient or a visitor sees: the live snapshot if there is one, else the article. */
export const readerView = (a: Article): Article => (a.live ? { ...a, ...a.live, publishedAt: a.live.publishedAt } : a)

/** True when the console copy has moved ahead of what readers are being served. */
export const hasUnpublishedEdits = (a: Article) => !!a.live && a.live.contentHash !== contentHash(a)

/** An article may only go live on a version a clinician actually signed off. */
export function approvalState(a: Article): { ok: boolean; reason: string } {
  const r = a.review
  if (!r || r.decision !== 'approved') return { ok: false, reason: 'No clinical approval on record for this article.' }
  if (r.contentHash !== contentHash(a)) return { ok: false, reason: 'Edited since approval — the approved version is no longer what would publish.' }
  return { ok: true, reason: `Approved by ${PROVIDERS.find((p) => p.id === r.reviewerId)?.name ?? 'a clinician'}` }
}
export type BlockKind = 'para' | 'h2' | 'list' | 'callout' | 'quote'
export interface Block {
  kind: BlockKind
  text?: string
  items?: string[]
}
export interface Article {
  id: string
  title: string
  slug: string
  category: CategoryId
  excerpt: string
  body: Block[]
  /** Provider byline — the post builds the clinician's authority and links to their profile. */
  authorId: string
  /** Reviewed-by clinician, where the author is the content team rather than a doctor. */
  reviewerId?: string
  status: ArticleStatus
  publishedAt?: string
  scheduledFor?: string
  updatedAt: string
  readMins: number
  tags: string[]
  /** Conditions this post is written for — drives the patient feed. */
  targets: string[]
  languages: ('en' | 'ne' | 'hi')[]
  featured?: boolean
  seo: { title: string; description: string; keywords: string[] }
  pushOnPublish: boolean
  pushSentAt?: string
  metrics: { views: number; avgReadPct: number; shares: number; bookings: number; saves: number }
  /**
   * The approved words that are actually being served to patients and the public.
   * Editing the article changes the working copy above; readers keep seeing this
   * snapshot until a clinician approves the new version and it is republished.
   */
  live?: { title: string; excerpt: string; body: Block[]; readMins: number; contentHash: string; publishedAt: string }
  /** The review currently attached to this article, decided or not. */
  review?: ReviewRequest
  /** Every earlier review, newest last — the editorial record for this article. */
  reviewHistory: ReviewRequest[]
  /** Who last changed the words, for the console's own accountability column. */
  lastEditedBy: string
}

export type CategoryId = 'heart' | 'diabetes' | 'nutrition' | 'womens' | 'child' | 'mind' | 'prevention' | 'living'
export const CATEGORIES: { id: CategoryId; label: string; blurb: string }[] = [
  { id: 'heart', label: 'Heart health', blurb: 'Blood pressure, cholesterol, heart failure and recovery' },
  { id: 'diabetes', label: 'Diabetes', blurb: 'Sugar control, insulin, monitoring and complications' },
  { id: 'nutrition', label: 'Food & nutrition', blurb: 'Everyday Nepali and Indian cooking, made healthier' },
  { id: 'womens', label: "Women's health", blurb: 'Pregnancy, thyroid, bone health and screening' },
  { id: 'child', label: 'Child health', blurb: 'Growth, vaccination, fever and common childhood illness' },
  { id: 'mind', label: 'Mind & sleep', blurb: 'Stress, low mood, sleep and the heart–mind link' },
  { id: 'prevention', label: 'Checks & prevention', blurb: 'Screening, vaccines and knowing your numbers' },
  { id: 'living', label: 'Living with a condition', blurb: 'Medicines, monitoring and daily routine' },
]
export const categoryLabel = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)?.label ?? id

// ---------------------------------------------------------------------------
// Seed content
// ---------------------------------------------------------------------------
const p = (text: string): Block => ({ kind: 'para', text })
const h = (text: string): Block => ({ kind: 'h2', text })
const li = (...items: string[]): Block => ({ kind: 'list', items })
const note = (text: string): Block => ({ kind: 'callout', text })
const quote = (text: string): Block => ({ kind: 'quote', text })

type Seed = Omit<Article, 'review' | 'reviewHistory' | 'lastEditedBy'>
const SEED: Seed[] = [
  {
    id: 'a1',
    title: 'Weighing yourself every morning: the simplest heart failure check there is',
    slug: 'daily-weight-heart-failure',
    category: 'heart',
    excerpt: 'If your heart is holding on to fluid, the scales notice days before you feel breathless. Here is how to use that, and the number that should make you call us.',
    authorId: 'p1',
    status: 'published',
    publishedAt: daysAgo(3),
    updatedAt: daysAgo(3),
    readMins: 4,
    tags: ['heart failure', 'fluid', 'monitoring', 'daily weight'],
    targets: ['Heart failure', 'Hypertension'],
    languages: ['en', 'ne', 'hi'],
    featured: true,
    pushOnPublish: true,
    pushSentAt: daysAgo(3),
    seo: {
      title: 'Daily weight monitoring in heart failure | Meridian Heart Institute',
      description: 'Why a bathroom scale is one of the most useful tools in heart failure, how to weigh yourself correctly, and the weight gain that means you should call your care team.',
      keywords: ['heart failure daily weight', 'fluid retention symptoms', 'heart failure monitoring Nepal'],
    },
    metrics: { views: 8420, avgReadPct: 74, shares: 212, bookings: 63, saves: 318 },
    body: [
      p('When the heart is not emptying well, the body starts to hold salt and water. That fluid collects long before it makes you breathless — first in the tissues, where you cannot see it, and only later in the lungs and ankles, where you can. A bathroom scale picks up that early fluid as weight, which is why the humblest piece of equipment in your house is also one of the most useful.'),
      h('How to weigh yourself so the number means something'),
      li(
        'Same time every morning, after passing urine and before breakfast.',
        'Same clothes, or none. A wet towel or a kurta is easily half a kilo.',
        'Same scale, on a hard floor — not on a rug or a bathmat.',
        'Write it down, or let the app record it. One reading on its own tells you very little; the trend over three days tells you a great deal.',
      ),
      h('The numbers that matter'),
      p('Day-to-day wobbles of two or three hundred grams are normal and not worth a second thought. What we are watching for is a steady climb.'),
      li(
        'Up 1 kg in a day, or 2 kg over three days — message your care team the same day.',
        'Up 2 kg in a day — call us, do not wait for the next appointment.',
        'Weight climbing together with tighter shoes, a swollen abdomen, or needing an extra pillow at night — call us.',
      ),
      note('If you are enrolled in a monitoring programme, your readings come to us automatically and the system flags a rising trend before it becomes a problem. You do not have to decide on your own whether a number is worrying — that is our job.'),
      h('Why we would rather hear from you early'),
      p('A rising weight caught on day two is usually a conversation and a small change to your diuretic. The same fluid caught on day ten is often a hospital admission. In our heart failure clinic the patients who do best are not the ones with the strongest hearts — they are the ones who call early.'),
      quote('I tell every patient the same thing: the scale is not about your waistline. It is an early warning system, and it costs you fifteen seconds a day.'),
      h('Keeping salt in check at the same time'),
      p('Fluid follows salt. Most of the salt in a Nepali or north Indian kitchen does not come from the shaker on the table — it comes from pickles, papad, instant noodles, packet soups, processed cheese and tinned food. Cutting those does more for your weight trend than cooking blandly ever will.'),
      li(
        'Achar and papad: treat as an occasional taste, not a daily side.',
        'Instant noodles: one packet can carry most of a day\'s sodium.',
        'Read labels for "sodium" rather than "salt", and compare per 100 g.',
        'Cook with cumin, coriander, garlic, ginger, lime and black pepper — flavour without sodium.',
      ),
    ],
  },
  {
    id: 'a2',
    title: 'Blood pressure at home: how to measure it so the number is actually right',
    slug: 'home-blood-pressure-correctly',
    category: 'heart',
    excerpt: 'Most home readings are wrong, and almost always wrong in the same direction. Six things to fix before you believe your monitor.',
    authorId: 'p6',
    reviewerId: 'p1',
    status: 'published',
    publishedAt: daysAgo(9),
    updatedAt: daysAgo(8),
    readMins: 5,
    tags: ['blood pressure', 'hypertension', 'home monitoring', 'cuff'],
    targets: ['Hypertension', 'Heart failure', 'Diabetes mellitus type 2'],
    languages: ['en', 'ne', 'hi'],
    featured: true,
    pushOnPublish: true,
    pushSentAt: daysAgo(9),
    seo: {
      title: 'How to measure blood pressure at home correctly | Meridian',
      description: 'A step-by-step guide to accurate home blood pressure readings: cuff position, resting, arm support, timing, and how many readings to take.',
      keywords: ['home blood pressure monitor', 'how to measure BP at home', 'correct cuff position'],
    },
    metrics: { views: 12960, avgReadPct: 68, shares: 486, bookings: 144, saves: 721 },
    body: [
      p('We change medicines based on your home readings, so it is worth a few minutes to make sure those readings are telling the truth. In clinic we see the same handful of mistakes over and over, and they all push the number in the same direction — upwards.'),
      h('Sit still for five minutes first'),
      p('Walking in from the street, climbing stairs, or arguing with a taxi driver will all add to your reading. Sit quietly, back supported, feet flat on the floor, for a full five minutes before the cuff goes on. No phone, no conversation.'),
      h('Get the cuff in the right place'),
      li(
        'Bare upper arm — not over a sleeve.',
        'Lower edge of the cuff about 2 cm above the elbow crease.',
        'Snug enough that two fingers slide under with a little effort.',
        'Arm resting on a table so the cuff sits level with your heart. An arm hanging down can read 10 mmHg too high.',
      ),
      h('Use the right size cuff'),
      p('A cuff that is too small for your arm is the single most common cause of a falsely high reading, and it is easy to miss because the cuff still fastens. If your upper arm is larger than about 32 cm around, ask us about a large cuff. Wrist monitors are convenient and consistently less reliable; we do not recommend them for treatment decisions.'),
      h('Take more than one reading'),
      p('Take two readings a minute apart and record both. If they differ by more than about 10 mmHg, take a third. The first reading of a session is usually the highest — that is normal, not a reason to panic.'),
      note('Do not adjust your own medicines based on a single high reading. One number is a snapshot; we treat patterns. If readings stay above 180/110, or you have chest pain, severe headache, weakness on one side or trouble speaking, treat it as an emergency.'),
      h('When to measure'),
      li(
        'Morning: before medicines and before breakfast.',
        'Evening: before dinner.',
        'Avoid within 30 minutes of tea, coffee, tobacco or exercise.',
        'A full tea-glass of water is fine; a full bladder is not — it adds a few points.',
      ),
      h('What we do with your numbers'),
      p('If your monitor is paired in the app, readings arrive in your record on their own and sit alongside your weight, pulse and medicines. Your doctor sees the trend at your next visit — and if a reading crosses the threshold we have set for you, the care team sees it the same day.'),
    ],
  },
  {
    id: 'a3',
    title: 'Dal, bhat, tarkari — and a blood sugar that behaves',
    slug: 'dal-bhat-blood-sugar',
    category: 'nutrition',
    excerpt: 'You do not have to give up rice. You do have to change the order you eat it in, and what sits next to it on the plate.',
    authorId: 'p2',
    status: 'published',
    publishedAt: daysAgo(14),
    updatedAt: daysAgo(12),
    readMins: 6,
    tags: ['diabetes', 'diet', 'rice', 'blood sugar', 'nepali food'],
    targets: ['Diabetes mellitus type 2', 'Prediabetes', 'Obesity'],
    languages: ['en', 'ne', 'hi'],
    pushOnPublish: true,
    pushSentAt: daysAgo(14),
    seo: {
      title: 'Diabetes diet with dal bhat: rice, portions and sugar control | Meridian',
      description: 'A practical diabetes diet guide for Nepali and Indian households — how to keep rice on the plate, meal sequencing, portion sizes and swaps that lower post-meal sugar.',
      keywords: ['diabetes diet nepal', 'rice and blood sugar', 'dal bhat diabetes', 'low GI nepali food'],
    },
    metrics: { views: 21400, avgReadPct: 81, shares: 1340, bookings: 287, saves: 1890 },
    body: [
      p('The first thing most people hear after a diabetes diagnosis is "stop eating rice". It is unhelpful advice, because almost nobody follows it, and it is not actually necessary. What matters far more than removing rice is what you eat alongside it and in what order.'),
      h('Eat in this order and your post-meal sugar falls'),
      p('The same meal, eaten in a different sequence, produces a measurably lower sugar spike. Start with the vegetables and the protein, finish with the rice.'),
      li(
        'First: tarkari, saag, salad — the fibre.',
        'Second: dal, meat, fish, egg, paneer or soybean — the protein.',
        'Last: bhat, roti or dhido — the carbohydrate.',
      ),
      p('Fibre and protein slow the stomach down, so the rice that follows is absorbed more gently. This costs nothing and requires no new food.'),
      h('Get the proportions right'),
      p('Picture your thal in quarters. Half of it should be vegetables, a quarter protein, a quarter rice or roti. Most plates we see are three-quarters rice with a spoon of dal, and that is the real problem — not the grain itself.'),
      h('Swaps that genuinely help'),
      li(
        'Cool the rice. Cooked and cooled rice forms resistant starch, so leftover bhat raises sugar less than fresh. Reheating is fine.',
        'Choose coarser grains — brown rice, red rice, millet, barley — at least some of the time. Dhido is better than bhat.',
        'Add a protein to breakfast. Chiura with milk tea alone is a sugar spike; add an egg or roasted soybean and it is a meal.',
        'Whole fruit instead of juice. An orange is fine; a glass of orange juice is four oranges with the fibre removed.',
        'Swap sugary tea for tea without sugar, or with a little cinnamon. Six cups a day at two spoons each is 60 g of sugar.',
      ),
      note('If you take insulin or a sulfonylurea, do not cut your carbohydrates sharply without telling us. Your dose is matched to how you eat now, and a sudden change can cause a low. Message your doctor and we will adjust it together.'),
      h('Festival season, honestly'),
      p('Dashain and Tihar are not the moment for perfect discipline, and pretending otherwise just means people stop telling their doctor the truth. Eat the sel roti. Then walk for twenty minutes, keep your medicines on time, test a little more often than usual, and go back to your routine the next day. A single festival does not undo a year of good control.'),
      quote('I would rather a patient enjoyed Tihar and told me about it than skipped it and stopped coming to clinic.'),
      h('What to watch after a meal'),
      p('If you monitor at home, a reading two hours after your largest meal tells you more than a fasting number alone. Log it in the app — the pattern across a week is what we use to decide whether your treatment needs changing.'),
    ],
  },
  {
    id: 'a4',
    title: 'Your child has a fever. Here is when it matters and when it does not',
    slug: 'child-fever-when-to-worry',
    category: 'child',
    excerpt: 'Fever is a response, not a disease. What we actually look at is how the child looks and behaves — and there is a short list of things that mean come in now.',
    authorId: 'p3',
    status: 'published',
    publishedAt: daysAgo(21),
    updatedAt: daysAgo(21),
    readMins: 5,
    tags: ['fever', 'children', 'paracetamol', 'emergency'],
    targets: [],
    languages: ['en', 'ne'],
    pushOnPublish: false,
    seo: {
      title: 'Child fever: when to worry and when to wait | Meridian Paediatrics',
      description: 'A paediatrician explains how to assess fever in children, correct paracetamol dosing by weight, the myths about sponging and the warning signs that need urgent care.',
      keywords: ['child fever when to worry', 'paracetamol dose by weight child', 'febrile convulsion'],
    },
    metrics: { views: 18220, avgReadPct: 77, shares: 2140, bookings: 398, saves: 1240 },
    body: [
      p('Parents are usually watching the thermometer. I am usually watching the child. A child with 39°C who is drinking, playing between spikes and making eye contact worries me much less than a child with 38°C who is floppy, refusing fluids and hard to rouse.'),
      h('Come in now if'),
      li(
        'Your baby is under three months old and has any fever at all.',
        'The child is drowsy, floppy, or difficult to wake.',
        'Breathing is fast, laboured, or you can see the ribs drawing in.',
        'There is a rash that does not fade when you press a glass against it.',
        'Lips or tongue are dry, there are no tears, or there has been no urine for eight hours or more.',
        'A fit or convulsion, or a stiff neck with light hurting the eyes.',
        'Fever has lasted more than five days.',
      ),
      h('Dose paracetamol by weight, not by age'),
      p('Age-based dosing on the packet is a rough average and often under-doses a bigger child. The right dose is 15 mg for every kilogram the child weighs, up to four times in 24 hours, at least four hours apart. If you know your child\'s weight, write the dose down once and keep it on the fridge.'),
      note('Never give aspirin to a child. If you are giving both paracetamol and ibuprofen, write down the time of each dose — in a tired household at 2 am, double-dosing is genuinely common.'),
      h('Things that do not help'),
      li(
        'Cold water or ice sponging — it causes shivering, which raises the core temperature.',
        'Wrapping a feverish child in blankets.',
        'Antibiotics for a viral fever. They do nothing for viruses and will upset the gut.',
        'Chasing the thermometer. The goal is a comfortable child, not a specific number.',
      ),
      h('What does help'),
      p('Light clothing, a room that is not hot, and fluids offered little and often — water, diluted juice, soup, breast milk, oral rehydration solution. A child who is drinking and passing urine is a child who is coping.'),
      h('Febrile convulsions'),
      p('They are frightening to watch and usually harmless. Lay the child on their side, move anything hard out of the way, do not put anything in the mouth, and time it. If it lasts more than five minutes, call an ambulance. Either way, tell us it happened.'),
    ],
  },
  {
    id: 'a5',
    title: 'After a heart attack: what the first six weeks actually look like',
    slug: 'after-heart-attack-six-weeks',
    category: 'heart',
    excerpt: 'Walking, driving, going back to work, sex, and the medicines you will be on for life. The honest version, week by week.',
    authorId: 'p1',
    status: 'published',
    publishedAt: daysAgo(31),
    updatedAt: daysAgo(30),
    readMins: 8,
    tags: ['heart attack', 'recovery', 'cardiac rehab', 'stent'],
    targets: ['Coronary artery disease', 'Heart failure', 'Post-MI'],
    languages: ['en', 'ne', 'hi'],
    pushOnPublish: true,
    pushSentAt: daysAgo(31),
    seo: {
      title: 'Recovery after a heart attack: the first six weeks | Meridian Heart Institute',
      description: 'A cardiologist\'s week-by-week guide to recovery after a heart attack or stent — activity, driving, work, intimacy, cardiac rehabilitation and lifelong medicines.',
      keywords: ['recovery after heart attack', 'after stent what to expect', 'cardiac rehabilitation nepal'],
    },
    metrics: { views: 9870, avgReadPct: 85, shares: 390, bookings: 211, saves: 980 },
    body: [
      p('Most people leave hospital after a heart attack with a bag of medicines and very little sense of what the next month holds. This is what we tell our own patients.'),
      h('Week 1: gentle, and at home'),
      p('Short walks on the flat, inside the house or the compound. Five to ten minutes, two or three times a day. No lifting anything heavier than a full kettle, especially if you had a stent through the wrist or groin. Sleep when you are tired — the fatigue after a heart attack surprises people, and it is normal.'),
      h('Weeks 2–3: further, not faster'),
      p('Build the length of your walk before you build the pace. A reasonable target is 20 to 30 minutes of continuous walking by the end of week three. You should be able to hold a conversation while you walk. If you cannot, slow down.'),
      li(
        'Stop and rest for chest discomfort, unusual breathlessness, dizziness or palpitations.',
        'If chest pain comes on at rest, or does not settle with rest and your GTN spray, call an ambulance.',
        'Avoid very hot showers immediately after exertion.',
      ),
      h('Weeks 4–6: back to ordinary life'),
      p('Most people are driving a private car again after four weeks, provided recovery has been uncomplicated and you have no symptoms — commercial licences are different and need assessment. Desk work typically resumes between four and six weeks; heavy physical work needs a conversation with us first. Sexual activity is usually safe once you can climb two flights of stairs without symptoms, which is generally around week three or four. It is a question almost every patient has and almost nobody asks.'),
      note('If you were prescribed a GTN spray, carry it. One spray under the tongue, sit down, repeat after five minutes if needed. If pain persists after two sprays and ten minutes, call an ambulance — do not drive yourself to hospital and do not wait to see if it passes.'),
      h('Cardiac rehabilitation is not optional extra'),
      p('A supervised rehabilitation programme reduces the chance of another event and of dying from heart disease, by a margin that would make any drug a blockbuster. It is exercise, education and support, usually twice a week for six to eight weeks. Our programme runs at the Heart Institute and has a monitored at-home option if travel is difficult.'),
      h('The medicines, and why you stay on them'),
      p('You will typically go home on a statin, one or two antiplatelets, a beta blocker and often an ACE inhibitor. They are not treating symptoms — most of them you will not feel at all. They are keeping the stent open and the heart muscle from remodelling.'),
      li(
        'Do not stop your antiplatelet for any procedure — dental work included — without asking your cardiologist first.',
        'Muscle aches on a statin: tell us. There are alternatives. Stopping on your own is the thing we want to avoid.',
        'A dry cough on an ACE inhibitor is common and easily swapped.',
        'Keep a current list of your medicines on your phone, and in the app.',
      ),
      quote('The riskiest thing most of my patients do in year one is quietly stop a tablet because they feel fine. Feeling fine is the medicine working.'),
      h('Warning signs, for the fridge door'),
      li(
        'Chest pain at rest, or not relieved by GTN.',
        'Breathlessness lying flat, or waking you at night.',
        'Weight up 2 kg in a day, or swelling of the ankles or abdomen.',
        'Fainting, or a racing heart that will not settle.',
      ),
    ],
  },
  {
    id: 'a6',
    title: 'Thyroid in women: why so many of us are on levothyroxine',
    slug: 'thyroid-in-women',
    category: 'womens',
    excerpt: 'Tiredness, weight, hair, cold hands, periods, pregnancy. What the thyroid actually controls, what the tests mean, and why the dose changes.',
    authorId: 'p2',
    status: 'published',
    publishedAt: daysAgo(42),
    updatedAt: daysAgo(40),
    readMins: 6,
    tags: ['thyroid', 'hypothyroidism', 'levothyroxine', 'TSH'],
    targets: ['Hypothyroidism'],
    languages: ['en', 'ne', 'hi'],
    pushOnPublish: false,
    seo: {
      title: 'Hypothyroidism in women: symptoms, TSH tests and levothyroxine | Meridian',
      description: 'An endocrinologist explains underactive thyroid in women — symptoms, what TSH and T4 results mean, how to take levothyroxine correctly, and thyroid in pregnancy.',
      keywords: ['hypothyroidism symptoms women', 'TSH normal range', 'levothyroxine empty stomach', 'thyroid pregnancy'],
    },
    metrics: { views: 15310, avgReadPct: 72, shares: 640, bookings: 302, saves: 1410 },
    body: [
      p('The thyroid sets the speed of almost everything — heart rate, gut, temperature, mood, periods, how quickly you burn energy. When it slows down, the symptoms are so general that they get attributed to a busy life for years before anyone checks a TSH.'),
      h('What an underactive thyroid feels like'),
      li(
        'Tiredness that sleep does not fix.',
        'Feeling cold when others are comfortable.',
        'Weight creeping up despite no change in eating.',
        'Dry skin, hair thinning, brittle nails.',
        'Constipation, heavy or irregular periods, low mood, fuzzy thinking.',
      ),
      h('Reading your report'),
      p('TSH is the pituitary\'s instruction to the thyroid, so it moves in the opposite direction to what you might expect: a high TSH means an underactive thyroid. Free T4 is the hormone itself. We treat based on the pair, your symptoms and whether you are pregnant or planning to be — not on TSH alone.'),
      note('A single mildly abnormal TSH is not a diagnosis. It moves with illness, pregnancy, time of day and some medicines. We usually repeat it, often with thyroid antibodies, before starting treatment for life.'),
      h('Taking levothyroxine so it works'),
      li(
        'Empty stomach, same time every morning, 30 to 60 minutes before food or tea.',
        'Calcium and iron block its absorption — keep them at least four hours apart.',
        'Antacids, soy and high-fibre supplements interfere too.',
        'Do not switch brands without telling us; the absorption is not always identical.',
        'Missed a dose? Take it when you remember the same day. Do not double up the next day.',
      ),
      h('Why the dose keeps changing'),
      p('Requirements shift with weight, age, pregnancy, menopause and other medicines. That is why we recheck a TSH six to eight weeks after any change, then annually once you are stable. It is not a sign that something is going wrong.'),
      h('Thyroid and pregnancy'),
      p('This is the part that matters most. An underactive thyroid in early pregnancy affects the baby\'s brain development, and requirements rise by about a quarter to a third as soon as you conceive. If you are on levothyroxine and planning a pregnancy, tell us before you stop contraception — we will get your TSH into the right range first and recheck it every four weeks once you are pregnant.'),
    ],
  },
  {
    id: 'a7',
    title: 'Monsoon season: dengue, typhoid and the water you drink',
    slug: 'monsoon-dengue-typhoid',
    category: 'prevention',
    excerpt: 'Three illnesses arrive with the rain every year in Kathmandu. Two are preventable at home, and one has a warning sign most people miss.',
    authorId: 'p6',
    status: 'published',
    publishedAt: daysAgo(58),
    updatedAt: daysAgo(58),
    readMins: 5,
    tags: ['dengue', 'typhoid', 'monsoon', 'water', 'prevention'],
    targets: [],
    languages: ['en', 'ne'],
    pushOnPublish: true,
    pushSentAt: daysAgo(58),
    seo: {
      title: 'Monsoon illness in Nepal: dengue, typhoid and safe water | Meridian',
      description: 'How to prevent dengue and typhoid during the Nepali monsoon — mosquito breeding sites, safe drinking water, vaccination, and the dengue warning signs that need hospital care.',
      keywords: ['dengue prevention kathmandu', 'typhoid vaccine nepal', 'monsoon water safety', 'dengue warning signs'],
    },
    metrics: { views: 24100, avgReadPct: 66, shares: 3120, bookings: 176, saves: 890 },
    body: [
      p('Every year the rain brings the same three to our clinics: dengue, typhoid and ordinary gastroenteritis. The waiting room fills with the same conversations, and most of it is avoidable.'),
      h('Dengue: the mosquito breeds in your own house'),
      p('Aedes aegypti does not come from the river or the jungle. It breeds in clean, still water within a few metres of where it bites — and it bites during the day, not at night. Which means the mosquito that infects you almost certainly hatched on your own property.'),
      li(
        'Empty and scrub water containers weekly — the eggs stick to the sides, so tipping out is not enough.',
        'Check plant pot trays, old tyres, discarded cups, roof gutters, air-cooler trays and the dish under the fridge.',
        'Cover stored water. Put mesh on overhead tanks.',
        'Use repellent during the day, and wear long sleeves in the late afternoon.',
      ),
      note('Dengue warning signs, usually on days 3 to 6 as the fever falls: severe abdominal pain, repeated vomiting, bleeding from gums or nose, black stools, restlessness or extreme lethargy. The dangerous phase is often as the fever is settling, which is exactly when people assume they are getting better. Come in.'),
      p('For fever that might be dengue, take paracetamol only. Avoid ibuprofen, diclofenac and aspirin — they increase bleeding risk. Drink more than you feel like drinking.'),
      h('Typhoid: it comes from food and water'),
      p('Typhoid is faecal–oral, which in practice means street water, ice, cut fruit, salads washed in untreated water and food handled by someone who did not wash their hands. A prolonged stepwise fever with headache and abdominal discomfort, lasting more than three or four days, should be tested rather than treated blindly with antibiotics.'),
      li(
        'Typhoid conjugate vaccine gives several years of protection and is worth having in Kathmandu.',
        'Boil water for one minute at a rolling boil, or filter and then treat it.',
        'Skip ice in drinks outside the house during monsoon.',
        'Eat food that is hot and freshly cooked; be wary of cut fruit and cold salads from stalls.',
      ),
      h('And ordinary gastroenteritis'),
      p('Most of it settles in a few days, and the treatment is fluid rather than medicine. Oral rehydration solution, taken in small sips frequently, does more than anything else. Come in for blood in the stool, a fever above 39°C, signs of dehydration, or if you cannot keep fluids down at all.'),
    ],
  },
  {
    id: 'a8',
    title: 'Sleep, stress and your blood pressure are the same conversation',
    slug: 'sleep-stress-blood-pressure',
    category: 'mind',
    excerpt: 'Six hours a night raises your blood pressure as reliably as salt does. Why cardiologists ask about your sleep, and what actually helps.',
    authorId: 'p1',
    reviewerId: 'p6',
    status: 'published',
    publishedAt: daysAgo(6),
    updatedAt: daysAgo(5),
    readMins: 6,
    tags: ['sleep', 'stress', 'blood pressure', 'apnoea'],
    targets: ['Hypertension', 'Heart failure', 'Obesity'],
    languages: ['en', 'ne', 'hi'],
    featured: true,
    pushOnPublish: true,
    pushSentAt: daysAgo(6),
    seo: {
      title: 'Sleep, stress and blood pressure: the link | Meridian Heart Institute',
      description: 'Why short sleep and chronic stress raise blood pressure and cardiac risk, how to recognise sleep apnoea, and evidence-based steps that lower both.',
      keywords: ['sleep and blood pressure', 'sleep apnoea symptoms', 'stress hypertension', 'snoring heart risk'],
    },
    metrics: { views: 6740, avgReadPct: 79, shares: 298, bookings: 94, saves: 512 },
    body: [
      p('Blood pressure is supposed to fall by 10 to 20 per cent while you sleep. If you are sleeping six hours or less, or sleeping badly, that nightly dip does not happen properly — and a pressure that never comes down is a pressure that remodels arteries and thickens the heart muscle. This is why I ask about sleep in a cardiology clinic.'),
      h('The snoring question'),
      p('Obstructive sleep apnoea is common, under-diagnosed here, and one of the most treatable causes of blood pressure that will not come down despite three medicines. Ask whoever sleeps near you about the second point on this list — patients almost never know.'),
      li(
        'Loud snoring, most nights.',
        'Pauses in breathing, then a gasp or a snort.',
        'Waking unrefreshed, with a dry mouth or a morning headache.',
        'Falling asleep in the afternoon, in meetings, or at traffic lights.',
        'Needing to pass urine two or three times a night.',
      ),
      note('If several of those apply, tell us. A home sleep study is straightforward, and treating apnoea often drops blood pressure more than adding another tablet would.'),
      h('What actually improves sleep'),
      p('Sleep hygiene advice gets dismissed as soft, which is a shame, because the effect size on blood pressure is real.'),
      li(
        'A fixed wake time, seven days a week. The wake time anchors the rhythm; the bedtime follows.',
        'No screens for the last hour. The content is worse than the light.',
        'No caffeine after 2 pm — it has a six-hour half-life, so an evening tea is still working at midnight.',
        'Alcohol puts you to sleep and then fragments the second half of the night.',
        'Cool, dark, quiet. If you cannot sleep after 20 minutes, get up, sit somewhere dim, and go back when drowsy.',
      ),
      h('Stress, specifically'),
      p('Short-term stress raises pressure transiently; chronic stress keeps it up and changes behaviour — more salt, more tobacco, less exercise, worse adherence to medicines. Slow breathing for ten minutes a day, at about six breaths a minute, lowers blood pressure modestly and reliably. It is free, there are no side effects, and it works best when it is boring and routine.'),
      quote('I have had more success getting a resistant hypertensive under control by treating their apnoea than by adding a fourth drug.'),
    ],
  },
  {
    id: 'a9',
    title: 'Knowing your numbers: the five checks every adult should have',
    slug: 'know-your-numbers',
    category: 'prevention',
    excerpt: 'Blood pressure, sugar, cholesterol, weight and kidney function. What to check, how often, and what the result should be.',
    authorId: 'p6',
    status: 'scheduled',
    scheduledFor: daysAhead(2),
    updatedAt: daysAgo(1),
    readMins: 5,
    tags: ['screening', 'prevention', 'cholesterol', 'health check'],
    targets: [],
    languages: ['en', 'ne'],
    pushOnPublish: true,
    seo: {
      title: 'Five health checks every adult should have | Meridian',
      description: 'A simple screening guide for adults: blood pressure, fasting glucose or HbA1c, lipid profile, BMI and waist, and kidney function — with target ranges and how often to test.',
      keywords: ['adult health screening', 'know your numbers', 'HbA1c target', 'lipid profile normal range'],
    },
    metrics: { views: 0, avgReadPct: 0, shares: 0, bookings: 0, saves: 0 },
    body: [
      p('Most of what shortens life in this part of the world is silent for years and cheap to detect. Five numbers cover the majority of it.'),
      h('1. Blood pressure'),
      p('Every adult, at least once a year, and at home if you have ever had a high reading. Target is under 130/80 for most people; your doctor may set a different number for you.'),
      h('2. Blood sugar'),
      p('A fasting glucose or an HbA1c every one to three years from age 30 — earlier and more often with a family history, a large waist, or a history of gestational diabetes. HbA1c under 5.7 per cent is normal; 5.7 to 6.4 is prediabetes, which is the most useful warning you will ever get.'),
      h('3. Cholesterol'),
      p('A lipid profile every five years from age 25, more often if it is abnormal or you have other risk factors. LDL is the number that matters, and the target depends on your overall risk rather than a single cut-off.'),
      h('4. Weight and waist'),
      p('Waist circumference matters more than weight for South Asians, and the thresholds are lower than Western ones: above 90 cm for men and 80 cm for women carries real metabolic risk even at a normal BMI.'),
      h('5. Kidney function'),
      p('Creatinine with eGFR, and urine for protein, if you have diabetes, high blood pressure, or a family history of kidney disease. Early kidney disease has no symptoms at all.'),
      note('All five are included in our annual health check, and results land in your health record in the app with a plain-language explanation alongside the lab reference ranges.'),
    ],
  },
  {
    id: 'a10',
    title: 'Winter and the heart: why heart attacks cluster in the cold months',
    slug: 'winter-heart-risk',
    category: 'heart',
    excerpt: 'Admissions rise every winter, and it is not only the weather. A short piece on what changes in the cold and what to do about it.',
    authorId: 'p1',
    status: 'in-review',
    updatedAt: daysAgo(0),
    readMins: 4,
    tags: ['winter', 'heart attack', 'cold', 'prevention'],
    targets: ['Coronary artery disease', 'Heart failure', 'Hypertension'],
    languages: ['en'],
    pushOnPublish: true,
    seo: {
      title: 'Winter heart risk: why cardiac events rise in cold weather | Meridian',
      description: 'Cold weather raises blood pressure, constricts arteries and increases cardiac events. Practical precautions for people with heart disease during the Kathmandu winter.',
      keywords: ['winter heart attack risk', 'cold weather blood pressure', 'heart disease winter precautions'],
    },
    metrics: { views: 0, avgReadPct: 0, shares: 0, bookings: 0, saves: 0 },
    body: [
      p('Our cardiology admissions are reliably higher in December and January than in any other month, and the pattern holds across countries and climates.'),
      h('What the cold does'),
      li(
        'Blood vessels constrict to conserve heat, so blood pressure rises — often by 5 to 10 mmHg.',
        'Blood becomes slightly more prone to clotting.',
        'Respiratory infections rise, and infection is itself a trigger for cardiac events.',
        'Physical activity drops, and diets get heavier.',
      ),
      h('Sensible precautions'),
      li(
        'Dress in layers and cover the head and hands — heat loss there is substantial.',
        'Warm up indoors before going out to exercise, and avoid sudden heavy exertion in the cold. Shovelling snow is the classic trigger; here it is an early-morning uphill walk in January.',
        'Have the influenza and pneumococcal vaccines if you have heart disease.',
        'Keep monitoring blood pressure at home — winter is when doses often need a small adjustment.',
        'Be careful with alcohol as a way of warming up; it dilates skin vessels and loses core heat.',
      ),
      note('Draft note for review: add a line on indoor air quality and biomass cooking smoke, and a local reference for the winter AQI peak in the valley. — Dr. Sharma',
      ),
    ],
  },
  {
    id: 'a11',
    title: 'Pregnancy and gestational diabetes: what the test is for',
    slug: 'gestational-diabetes-test',
    category: 'womens',
    excerpt: 'Why we ask every pregnant woman to drink that glucose solution at 24 to 28 weeks, and what happens if the result is high.',
    authorId: 'p2',
    reviewerId: 'p3',
    status: 'draft',
    updatedAt: daysAgo(4),
    readMins: 5,
    tags: ['pregnancy', 'gestational diabetes', 'OGTT'],
    targets: ['Pregnancy'],
    languages: ['en'],
    pushOnPublish: false,
    seo: {
      title: 'Gestational diabetes screening: the glucose tolerance test | Meridian',
      description: 'What the oral glucose tolerance test at 24-28 weeks is for, how to prepare, what the numbers mean and how gestational diabetes is managed.',
      keywords: ['gestational diabetes test', 'OGTT pregnancy', 'GDM diet nepal'],
    },
    metrics: { views: 0, avgReadPct: 0, shares: 0, bookings: 0, saves: 0 },
    body: [
      p('Gestational diabetes has no symptoms, which is the whole reason we screen for it rather than wait for someone to feel unwell.'),
      h('Outline — to be expanded'),
      li(
        'Why South Asian women are screened at a lower threshold.',
        'How to prepare for the OGTT, and why you must not fast longer than asked.',
        'What the three numbers mean.',
        'Diet first, then metformin or insulin if needed.',
        'Why it matters after the pregnancy too — the 6-week and annual follow-up.',
      ),
    ],
  },
]

// Anything already live was signed off by its byline clinician before it went out —
// that is the record the console and the audit trail read back.
const CONTENT_EDITOR = 'Anil Basnet'
const articles: Article[] = SEED.map((s) => {
  const base: Article = { ...s, reviewHistory: [], lastEditedBy: CONTENT_EDITOR }
  const hash = contentHash(base)
  if (s.status === 'published' || s.status === 'scheduled') {
    const decidedAt = s.publishedAt ?? s.scheduledFor ?? s.updatedAt
    const requestedAt = new Date(new Date(decidedAt).getTime() - 2 * 86400000).toISOString()
    base.review = {
      id: `rv-${s.id}`,
      requestedBy: CONTENT_EDITOR,
      requestedAt,
      reviewerId: s.reviewerId ?? s.authorId,
      contentHash: hash,
      decision: 'approved',
      decidedAt: new Date(new Date(decidedAt).getTime() - 3600000).toISOString(),
      decidedBy: PROVIDERS.find((p) => p.id === (s.reviewerId ?? s.authorId))?.name ?? 'Clinical reviewer',
      attestation: ATTESTATION,
      decisionNote: s.id === 'a4' ? 'Added the under-three-months line to the red flags before approving.' : undefined,
    }
    base.reviewHistory = [base.review]
    if (s.status === 'published') base.live = snapshotOf(base)
  }
  if (s.status === 'in-review') {
    base.review = {
      id: `rv-${s.id}`,
      requestedBy: CONTENT_EDITOR,
      requestedAt: daysAgo(1),
      reviewerId: s.authorId,
      contentHash: hash,
      note: 'Winter piece for the December newsletter — needs your eye on the exertion advice before it goes out.',
    }
  }
  return base
})

// Patient-side state (per member): what has been read, saved, reacted to.
type MemberState = { read: Record<string, { at: string; pct: number }>; saved: string[]; helpful: string[] }
const memberState: Record<string, MemberState> = {
  'm-rajesh': {
    read: { a2: { at: daysAgo(8), pct: 100 }, a5: { at: daysAgo(26), pct: 62 } },
    saved: ['a1', 'a5'],
    helpful: ['a2'],
  },
}
const stateFor = (id: string): MemberState => (memberState[id] ??= { read: {}, saved: [], helpful: [] })

// ---------------------------------------------------------------------------
// Targeting — what a member should see first
// ---------------------------------------------------------------------------
/** Conditions we know about per portal member. Drives feed ranking. */
const MEMBER_CONDITIONS: Record<string, string[]> = {
  'm-rajesh': ['Heart failure', 'Hypertension', 'Diabetes mellitus type 2'],
  u1: ['Heart failure', 'Hypertension', 'Diabetes mellitus type 2'],
  'm-kamala': ['Hypothyroidism'],
  'm-aarohi': [],
  'm-hari': ['COPD', 'Hypertension'],
}

export function relevance(a: Article, memberId: string) {
  const mine = MEMBER_CONDITIONS[memberId] ?? []
  const hits = a.targets.filter((t) => mine.some((c) => c.toLowerCase() === t.toLowerCase()))
  return { score: hits.length, because: hits }
}

// ---------------------------------------------------------------------------
// Analytics series
// ---------------------------------------------------------------------------
export const CONTENT_TRAFFIC = Array.from({ length: 30 }, (_, i) => {
  const d = new Date(Date.now() - (29 - i) * 86400000)
  const base = 1150 + Math.round(Math.sin(i / 3.2) * 240) + i * 22
  return {
    day: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
    organic: base,
    inApp: Math.round(base * 0.52 + Math.sin(i / 2) * 60),
    bookings: Math.round(base * 0.021),
  }
})

export const SEARCH_QUERIES = [
  { q: 'dal bhat diabetes diet', position: 2, clicks: 3180, impressions: 41200, article: 'a3' },
  { q: 'dengue warning signs nepal', position: 1, clicks: 2940, impressions: 28600, article: 'a7' },
  { q: 'how to measure bp at home', position: 4, clicks: 1870, impressions: 39400, article: 'a2' },
  { q: 'child fever paracetamol dose weight', position: 3, clicks: 1640, impressions: 24900, article: 'a4' },
  { q: 'heart failure weight gain 2 kg', position: 2, clicks: 1120, impressions: 11800, article: 'a1' },
  { q: 'levothyroxine empty stomach how long', position: 6, clicks: 890, impressions: 22100, article: 'a6' },
  { q: 'after stent when can i drive', position: 5, clicks: 760, impressions: 14300, article: 'a5' },
  { q: 'snoring high blood pressure', position: 8, clicks: 410, impressions: 18700, article: 'a8' },
]

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------
export const contentApi = {
  async articles() {
    await lat()
    return clone(articles)
  },
  /** The console's working copy — what an editor is working on. */
  async article(id: string) {
    await lat(200, 450)
    const a = articles.find((x) => x.id === id)
    return a ? clone(a) : null
  },

  /** What a patient reading it would get: the approved snapshot. */
  async articleForReader(id: string) {
    await lat(200, 450)
    const a = articles.find((x) => x.id === id)
    return a ? clone(readerView(a)) : null
  },
  async save(a: Article) {
    await lat(500, 900)
    const i = articles.findIndex((x) => x.id === a.id)
    const prev = i >= 0 ? articles[i] : undefined
    const next: Article = { ...clone(a), updatedAt: new Date().toISOString(), lastEditedBy: currentActor().actor }
    // Editing past an approval drops the article back to draft: the signed-off words no
    // longer match what would publish, so it has to go round the reviewer again.
    const wasApproved = prev?.review?.decision === 'approved'
    const changed = !prev || contentHash(prev) !== contentHash(next)
    if (wasApproved && changed) {
      // A not-yet-live article falls back to draft. A live one stays up, but keeps serving
      // the approved snapshot — the edit is not public until it has been approved again.
      const wasPending = next.status === 'approved' || next.status === 'scheduled'
      if (wasPending) next.status = 'draft'
      pushAudit({
        cat: 'admin',
        action: 'Edited an approved article — approval invalidated',
        resource: `Health library · ${next.title}`,
        outcome: 'modified',
        detail: `Approval by ${prev!.review!.decidedBy} no longer applies (version ${prev!.review!.contentHash} → ${contentHash(next)}). `
          + (wasPending ? 'Returned to draft; needs clinical review again.' : 'The live article keeps serving the approved version until a new approval is published.'),
        diff: [{ field: 'Approved version', before: prev!.review!.contentHash, after: contentHash(next) }],
      })
    }
    if (i >= 0) articles[i] = next
    else articles.unshift(next)
    return clone(next)
  },
  async create(partial: Partial<Article> = {}) {
    await lat(400, 700)
    const a: Article = {
      id: rid('a'),
      title: 'Untitled post',
      slug: '',
      category: 'prevention',
      excerpt: '',
      body: [],
      authorId: PROVIDERS[0].id,
      status: 'draft',
      updatedAt: new Date().toISOString(),
      readMins: 1,
      tags: [],
      targets: [],
      languages: ['en'],
      pushOnPublish: true,
      seo: { title: '', description: '', keywords: [] },
      metrics: { views: 0, avgReadPct: 0, shares: 0, bookings: 0, saves: 0 },
      reviewHistory: [],
      lastEditedBy: currentActor().actor,
      ...partial,
    }
    articles.unshift(a)
    return clone(a)
  },
  async publish(id: string, opts: { push: boolean }) {
    await lat(700, 1200)
    const a = articles.find((x) => x.id === id)
    if (!a) throw new Error('Post not found')
    const gate = approvalState(a)
    if (!gate.ok) throw new Error(gate.reason)
    pushAudit({
      cat: 'admin',
      action: `Published patient education article${opts.push ? ' and notified patients' : ''}`,
      resource: `Health library · ${a.title}`,
      outcome: 'published',
      detail: `Byline ${PROVIDERS.find((p) => p.id === a.authorId)?.name ?? a.authorId} · approved by ${a.review?.decidedBy} on ${new Date(a.review!.decidedAt!).toLocaleDateString('en-GB')} · version ${a.review!.contentHash}`,
    })
    a.status = 'published'
    a.publishedAt = new Date().toISOString()
    a.live = snapshotOf(a)
    a.scheduledFor = undefined
    a.updatedAt = a.publishedAt
    a.pushOnPublish = opts.push
    if (opts.push) a.pushSentAt = a.publishedAt
    // Push reach is the members whose conditions the post targets, plus general subscribers.
    const targeted = Object.keys(MEMBER_CONDITIONS).filter((m) => relevance(a, m).score > 0).length
    return { ok: true, article: clone(a), pushed: opts.push, reach: opts.push ? 2140 + targeted * 180 : 0 }
  },
  async schedule(id: string, whenISO: string) {
    await lat(500, 800)
    const a = articles.find((x) => x.id === id)
    if (!a) throw new Error('Post not found')
    const gate = approvalState(a)
    if (!gate.ok) throw new Error(gate.reason)
    pushAudit({
      cat: 'admin',
      action: 'Scheduled patient education article',
      resource: `Health library · ${a.title}`,
      outcome: 'scheduled',
      detail: `Goes live ${new Date(whenISO).toLocaleDateString('en-GB')} · approved by ${a.review?.decidedBy}`,
    })
    a.status = 'scheduled'
    a.scheduledFor = whenISO
    a.updatedAt = new Date().toISOString()
    return clone(a)
  },
  async unpublish(id: string) {
    await lat(500, 800)
    const a = articles.find((x) => x.id === id)
    if (!a) throw new Error('Post not found')
    pushAudit({
      cat: 'admin',
      action: 'Unpublished patient education article',
      resource: `Health library · ${a.title}`,
      outcome: 'withdrawn',
      detail: 'Removed from the public blog and from patient feeds.',
    })
    a.status = 'draft'
    a.publishedAt = undefined
    a.live = undefined
    a.updatedAt = new Date().toISOString()
    return clone(a)
  },
  /** Send to a named clinician for sign-off. Pins the review to this exact version. */
  async requestReview(id: string, reviewerId: string, note?: string) {
    await lat(400, 700)
    const a = articles.find((x) => x.id === id)
    if (!a) throw new Error('Post not found')
    const reviewer = PROVIDERS.find((p) => p.id === reviewerId)
    a.review = {
      id: rid('rv'),
      requestedBy: currentActor().actor,
      requestedAt: new Date().toISOString(),
      reviewerId,
      note,
      contentHash: contentHash(a),
    }
    a.status = 'in-review'
    a.updatedAt = a.review.requestedAt
    pushAudit({
      cat: 'admin',
      action: 'Sent patient education article for clinical review',
      resource: `Health library · ${a.title}`,
      outcome: 'requested',
      detail: `Assigned to ${reviewer?.name ?? reviewerId} · version ${a.review.contentHash}${note ? ` · "${note}"` : ''}`,
    })
    return clone(a)
  },

  /**
   * The reviewing clinician's decision. An approval carries their attestation verbatim
   * and is bound to the version they read.
   */
  async decideReview(id: string, decision: ReviewDecision, opts: { note?: string; attested?: boolean } = {}) {
    await lat(600, 1000)
    const a = articles.find((x) => x.id === id)
    if (!a?.review) throw new Error('No review is open on this article')
    if (decision === 'approved' && !opts.attested) throw new Error('Approval requires the clinical attestation')
    const actor = currentActor()
    a.review = {
      ...a.review,
      decision,
      decidedAt: new Date().toISOString(),
      decidedBy: actor.actor,
      decisionNote: opts.note,
      attestation: decision === 'approved' ? ATTESTATION : undefined,
    }
    a.reviewHistory = [...a.reviewHistory, a.review]
    a.status = decision === 'approved' ? 'approved' : 'draft'
    a.updatedAt = a.review.decidedAt!
    pushAudit({
      cat: 'admin',
      action: decision === 'approved'
        ? 'Approved patient education article for publication'
        : decision === 'changes-requested' ? 'Requested changes to patient education article'
          : 'Rejected patient education article',
      resource: `Health library · ${a.title}`,
      outcome: decision === 'approved' ? 'accepted' : decision === 'changes-requested' ? 'modified' : 'rejected',
      detail: decision === 'approved'
        ? `Attested: "${ATTESTATION}" · version ${a.review.contentHash}`
        : opts.note ?? 'No note given',
    })
    return clone(a)
  },

  /** Reviews waiting on one clinician. */
  async reviewQueue(reviewerId?: string) {
    await lat()
    const open = articles.filter((a) => a.review && !a.review.decision)
    const mine = reviewerId ? open.filter((a) => a.review!.reviewerId === reviewerId) : open
    return { mine: clone(mine), all: clone(open) }
  },

  /**
   * AI drafting assist. Returns a suggested outline and SEO metadata — never published
   * directly: the clinician accepts, edits or rejects, per the AI governance rules.
   */
  async aiOutline(topic: string, category: CategoryId) {
    await aiLat()
    const t = topic.trim() || 'a patient education topic'
    const blocks: Block[] = [
      p(`Opening paragraph: what the patient is worried about when they search for "${t}", answered in the first three sentences.`),
      h('What is actually happening'),
      p('The mechanism, in plain language, with one concrete comparison. No jargon without a translation.'),
      h('What to do'),
      li('A step the reader can take today.', 'A step that needs a small purchase or habit change.', 'A step that needs us — and how to start it in the app.'),
      h('When to call us'),
      li('Red-flag symptom one.', 'Red-flag symptom two.', 'The threshold that means same-day contact.'),
      note('Safety note: a clear statement of what this article is not — it does not replace a consultation, and nobody should change a prescribed dose on the strength of it.'),
    ]
    return {
      blocks,
      titles: [
        `${t[0].toUpperCase()}${t.slice(1)}: what patients ask us most`,
        `A straight answer about ${t}`,
        `${t[0].toUpperCase()}${t.slice(1)} — the five things that matter`,
      ],
      seo: {
        title: `${t[0].toUpperCase()}${t.slice(1)} | Meridian ${categoryLabel(category)}`,
        description: `A clinician-written guide to ${t}: what causes it, what you can do at home, and the warning signs that need medical attention.`,
        keywords: [t, `${t} nepal`, `${t} treatment`, `${t} symptoms`],
      },
      tags: t.split(/\s+/).filter((w) => w.length > 3).slice(0, 4),
      confidence: 0.78,
      model: 'soh-content-assist · v2.4',
    }
  },

  /** Plain-language reading level + safety lint, run against a draft. */
  async aiReview(a: Article) {
    await aiLat()
    const words = a.body.reduce((n, b) => n + (b.text?.split(/\s+/).length ?? 0) + (b.items?.join(' ').split(/\s+/).length ?? 0), 0)
    const findings: { kind: 'ok' | 'warn'; text: string }[] = []
    findings.push(words > 400
      ? { kind: 'ok', text: `${words} words — long enough to rank, short enough to finish.` }
      : { kind: 'warn', text: `Only ${words} words. Posts under about 400 words rarely rank for a condition query.` })
    findings.push(a.body.some((b) => b.kind === 'callout')
      ? { kind: 'ok', text: 'Contains a safety callout with escalation advice.' }
      : { kind: 'warn', text: 'No safety callout. Add when-to-call-us guidance before publishing.' })
    findings.push(a.seo.description.length >= 110 && a.seo.description.length <= 165
      ? { kind: 'ok', text: `Meta description is ${a.seo.description.length} characters — inside the display window.` }
      : { kind: 'warn', text: `Meta description is ${a.seo.description.length} characters; aim for 110–165.` })
    findings.push(a.targets.length
      ? { kind: 'ok', text: `Targeted at ${a.targets.join(', ')} — will surface in those patients' feeds.` }
      : { kind: 'warn', text: 'No condition targeting, so this will only appear in general browse.' })
    findings.push({ kind: 'ok', text: 'No dosing instruction found that is not tied to a weight or a review step.' })
    return { readingLevel: words > 0 ? 'Grade 8 — suitable for a general audience' : 'Not enough text to assess', findings, confidence: 0.83, model: 'soh-content-assist · v2.4' }
  },

  // ---------- patient side ----------
  async feed(memberId: string) {
    await lat()
    const live = articles.filter((a) => a.status === 'published')
    const st = stateFor(memberId)
    const withRel = live.map((a) => ({ article: clone(readerView(a)), ...relevance(a, memberId), read: st.read[a.id] ?? null, saved: st.saved.includes(a.id) }))
    withRel.sort((x, y) => y.score - x.score || new Date(y.article.publishedAt ?? 0).getTime() - new Date(x.article.publishedAt ?? 0).getTime())
    return { items: withRel, conditions: MEMBER_CONDITIONS[memberId] ?? [] }
  },
  async memberState(memberId: string) {
    await lat(150, 350)
    return clone(stateFor(memberId))
  },
  async toggleSave(memberId: string, articleId: string) {
    await lat(250, 500)
    const st = stateFor(memberId)
    const i = st.saved.indexOf(articleId)
    if (i >= 0) st.saved.splice(i, 1)
    else st.saved.push(articleId)
    const a = articles.find((x) => x.id === articleId)
    if (a) a.metrics.saves += i >= 0 ? -1 : 1
    return { saved: i < 0 }
  },
  async markRead(memberId: string, articleId: string, pct: number) {
    await lat(150, 300)
    const st = stateFor(memberId)
    const prev = st.read[articleId]
    st.read[articleId] = { at: new Date().toISOString(), pct: Math.max(pct, prev?.pct ?? 0) }
    if (!prev) {
      const a = articles.find((x) => x.id === articleId)
      if (a) a.metrics.views += 1
    }
    return { ok: true }
  },
  async markHelpful(memberId: string, articleId: string, helpful: boolean) {
    await lat(300, 550)
    const st = stateFor(memberId)
    const i = st.helpful.indexOf(articleId)
    if (helpful && i < 0) st.helpful.push(articleId)
    if (!helpful && i >= 0) st.helpful.splice(i, 1)
    return { ok: true }
  },
  async share(articleId: string, channel: 'link' | 'whatsapp' | 'print') {
    await lat(250, 500)
    const a = articles.find((x) => x.id === articleId)
    if (a) a.metrics.shares += 1
    return { ok: true, channel }
  },
  // ---------- public blog (no sign-in) ----------
  /** Everything live on the hospital's own domain, newest first with featured pinned. */
  async publicList() {
    await lat()
    const live = articles.filter((a) => a.status === 'published')
    live.sort((x, y) => Number(!!y.featured) - Number(!!x.featured)
      || new Date(y.publishedAt ?? 0).getTime() - new Date(x.publishedAt ?? 0).getTime())
    return clone(live.map(readerView))
  },
  async publicBySlug(slug: string) {
    await lat(200, 450)
    const a = articles.find((x) => x.status === 'published' && x.slug === slug)
    return a ? clone(readerView(a)) : null
  },
  /** Related posts for an anonymous reader — tag and category overlap only, no personalisation. */
  async publicRelated(slug: string) {
    await lat(200, 400)
    const a = articles.find((x) => x.slug === slug)
    if (!a) return []
    const live = articles.filter((x) => x.status === 'published' && x.id !== a.id)
    const scored = live.map((x) => ({
      article: clone(x),
      overlap: x.tags.filter((t) => a.tags.includes(t)).length + (x.category === a.category ? 2 : 0),
    }))
    scored.sort((p1, p2) => p2.overlap - p1.overlap || p2.article.metrics.views - p1.article.metrics.views)
    return scored.slice(0, 3).map((s) => readerView(s.article))
  },
  /** Anonymous read — counts a view, but records nothing against a person. */
  async publicView(slug: string) {
    await lat(120, 260)
    const a = articles.find((x) => x.slug === slug)
    if (a) a.metrics.views += 1
    return { ok: true }
  },

  async related(articleId: string, memberId: string) {
    await lat(200, 400)
    const a = articles.find((x) => x.id === articleId)
    if (!a) return []
    const live = articles.filter((x) => x.status === 'published' && x.id !== articleId)
    const scored = live.map((x) => ({
      article: clone(x),
      overlap: x.tags.filter((t) => a.tags.includes(t)).length + (x.category === a.category ? 2 : 0) + relevance(x, memberId).score,
    }))
    scored.sort((p1, p2) => p2.overlap - p1.overlap)
    return scored.slice(0, 3).map((s) => readerView(s.article))
  },
}

/** Open reviews waiting on this clinician — read synchronously by the sidebar badge. */
export const pendingReviewCountSync = (reviewerId?: string) =>
  articles.filter((a) => a.review && !a.review.decision && (!reviewerId || a.review.reviewerId === reviewerId)).length

/** Counts for the editorial pipeline cards. */
export const pipelineCountsSync = () => ({
  draft: articles.filter((a) => a.status === 'draft').length,
  inReview: articles.filter((a) => a.status === 'in-review').length,
  approved: articles.filter((a) => a.status === 'approved').length,
  scheduled: articles.filter((a) => a.status === 'scheduled').length,
  published: articles.filter((a) => a.status === 'published').length,
})

export const authorOf = (a: Article) => PROVIDERS.find((p) => p.id === a.authorId) ?? PROVIDERS[0]
export const reviewerOf = (a: Article) => (a.reviewerId ? PROVIDERS.find((p) => p.id === a.reviewerId) : undefined)
export const wordCount = (a: Article) =>
  a.body.reduce((n, b) => n + (b.text?.split(/\s+/).filter(Boolean).length ?? 0) + (b.items?.join(' ').split(/\s+/).filter(Boolean).length ?? 0), 0)
