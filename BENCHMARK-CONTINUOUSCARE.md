# Benchmark: ContinuousCare / Virtual Practice (NeedStreet)

Reviewed 30 Nov 2026 against `REQUIREMENTS.md` and the current `src/` tree.
Source: continuouscare.io — homepage, 23 `/platform/*` pages, 4 `/solutions/*` pages.
Their own product name is **Virtual Practice**; ContinuousCare is the platform brand, NeedStreet the company.

## 1. What they actually are

Positioning: *"Digital Health Platform for Healthcare Businesses — launch, operate and scale branded
healthcare services."* Two go-to-market paths off one codebase: **For Clinics** (modernise an existing
practice) and **For Startups** (white-label, launch a digital health business). 14-day self-serve free
trial, no credit card. Hosted on regional clouds (US, EU, India, Singapore) with dedicated installs for
enterprise. HIPAA + GDPR. Full white-label including publishing mobile apps under the customer's own
Apple and Google developer accounts.

Their information architecture — worth borrowing, because it is a cleaner sales story than a flat
feature list:

| Their grouping | Modules |
|---|---|
| **Digital Frontdoor** | Patient Portal · Patient Mobile App · Provider Mobile App · Marketing Website |
| **Multi-Model Services** | RPM · Video Consultations · Text Consultations · In-Person Visits |
| **Patient Engagement** | Health Trackers · Health Devices · Health Journal · Health Blog · Notifications |
| **Practice Management** | EHR · Appointments · Consultations · AI Scribe · Billing & Payments · Prescriptions · Lab Orders · Patient Administration · Patient Feedback · Patient Support |

## 2. Verdict

**We are a superset of them on clinical and platform depth.** Every one of their 23 platform modules has
a counterpart in SOH, and in most cases ours goes further (their RPM is 70+ trackers and thresholds;
ours adds predictive alerts and a triage queue. Their AI Scribe is transcribe-and-template; ours adds
ICD-10/CPT coding, decision support, explainability logging and an AI-outage fallback).

The gaps are **not clinical**. They are all in the *growth and engagement* layer — the things that get
patients into the funnel and keep them there — plus two commercial/packaging ideas. That is unsurprising:
they are a 10-year-old self-serve SaaS that has to acquire customers at low touch, and we are modelled as
an enterprise/tenant platform.

### Module-by-module

| Their module | SOH equivalent | Status |
|---|---|---|
| Patient Portal | `/portal/*` | ✅ deeper (family switcher, delegated consent, guest join) |
| Patient Mobile App | Branding → White-label app mock-up | ⚠️ mock-up only, documented out of scope |
| **Provider Mobile App** | — | ❌ **gap** |
| Marketing Website | Branding → Portal website (pages, banners, SEO, analytics) | ⚠️ partial |
| RPM | Monitoring + `/portal/programs` | ✅ deeper (AI predicted alerts, renewals) |
| Video Consultations | VideoLobby / VideoRoom | ✅ deeper (waiting room, guests, screen capture, AI scribe in call) |
| Text Consultations | TextConsults | ✅ parity (request response, extend follow-up, AI draft) |
| In-Person Visits | Schedule + ambient scribe | ✅ parity |
| Health Trackers (70+) | 72 tracker library | ✅ parity |
| Health Devices | `/portal/devices` (Apple Health, Health Connect, BLE) | ✅ parity |
| Health Journal | `/portal/log`, `/portal/health` | ✅ parity |
| **Health Blog** | Branding → Content; `/portal/learn` | ✅ **built — now deeper** (see §3A) |
| Notifications | Organisation → Notifications (channel × event matrix) | ✅ deeper |
| EHR | PatientChart, `/portal/records` (DICOM, extraction) | ✅ deeper |
| Appointments | Schedule, 4-step booking | ✅ parity |
| Consultations | Encounters, SOAP, eSign | ✅ deeper |
| AI Scribe | ScribeStudio + in-call scribe | ✅ much deeper |
| Billing & Payments | Billing, promo codes, credits, offline, multi-gateway | ✅ deeper |
| Prescriptions | e-Rx + interaction check + pharmacy partners | ✅ deeper |
| Lab Orders | Orders + home collection + LOINC results | ✅ deeper |
| Patient Administration | Patients, bulk import, consent, categories | ⚠️ one sub-gap (insurance verification) |
| Patient Feedback | Organisation → Feedback (NPS), public profile reviews | ⚠️ partial (no response/syndication loop) |
| Patient Support | Support inbox + `/portal/support` (chat, WhatsApp) | ✅ deeper (concierge, referrals) |

### What we have that they have nothing of

Worth stating explicitly in any client conversation, because it is the differentiation:

- ICD-10 / CPT AI coding with confidence, source highlighting, 837P and FHIR Claim export
- National Health ID interoperability with consent exchange and a hash-chained audit trail
- AI patient screening: symptom checker with urgency routing, camera vitals, skin/oral image analysis
- Body map / body twin
- Referrals and care journeys board, plus a 24×7 care concierge
- Memberships with family seats, usage meters, pro-rated plan changes
- Pharmacy and lab ordering with live delivery tracking and partner SLA management
- Internal knowledge assistant (RAG with citations)
- Contact centre: agent desk, routing, QA, call-centre bookings
- Multi-tenant platform console: tenants, releases, ops, security, AI governance
- Management insights and a report builder; operator onboarding and migration tooling
- Regional-language AI (नेपाली / हिन्दी) with voice in and text-to-speech out
- AI audit, explainability panel and a simulated AI-outage fallback

## 3. Ideas worth taking

Ranked by value per unit of effort.

### A. Health Blog / patient education — BUILT (30 Nov 2026)
They treat this as a first-class module, and the design is smart: SEO-optimised posts on the clinic
domain, **provider byline** (so posts build the doctor's authority, which feeds the provider profile and
the booking funnel), in-app reading in the patient portal, **push notification when a post publishes**,
social sharing, and per-post analytics. It is simultaneously an acquisition channel (organic search),
an engagement channel (a reason to open the app between visits), and a trust signal.

Now built, and past parity — across three surfaces on one content model (`src/lib/mock/content.ts`),
with full traceability in `REQUIREMENTS.md` §23:

- **Authoring** — `Branding → Content` (`src/pages/console/branding/ContentTab.tsx`)
- **Public blog** — `/blog` and `/blog/:slug` (`src/pages/public/PublicBlog.tsx`, `PublicArticle.tsx`),
  readable with no account; unpublished posts are not reachable
- **Patient portal** — `/portal/learn` (`src/pages/patient/PLearn.tsx`), the same posts personalised

The public pair is what makes the search-performance table mean something: a stranger arrives on a
query, reads a clinician-bylined article, and converts via *Book a consultation* into that author's
public profile and its guest booking flow, or via *Create an account* into registration.

Beyond what ContinuousCare advertises:

- **Condition targeting.** A post is tagged with the conditions it is written for, and the patient feed
  ranks against the member's own record — a heart-failure patient opens the library to heart-failure
  writing, with a "For your heart failure" chip saying why. Targeting also scopes the publish push.
- **Scroll-tracked read depth** reported back per patient, so "average read depth" in the console is
  measured rather than assumed.
- **AI assistance under the same governance as the rest of the platform** — outline drafting and a draft
  lint (reading level, missing safety callout, meta-description length, targeting), both carrying
  `AIBadge`, `Confidence` and an explicit accept/reject, never publishing on their own.
- **Editorial governance to the same standard the platform applies to AI and prescriptions.** Patient-facing
  clinical content cannot publish on an administrator's say-so. An article goes to the clinician whose byline
  it carries (`/app/content-review`), who approves it under a stored attestation; the approval is pinned to a
  content hash, so editing afterwards invalidates it and readers keep receiving the approved snapshot until a
  new approval is published. Admins can read the queue but not sign off. Every request, approval, rejection,
  publication and invalidating edit is written to Audit & compliance, and the pipeline appears on both the
  admin and clinician dashboards. ContinuousCare advertises none of this.
- **Conversion back into care** from the foot of every article: *Ask a question* into a text consult, or
  *Book with Dr …* into that author's profile.
- **Listen in English, नेपाली and हिन्दी**, reusing §21's speech layer.
- **Family-aware**: targeting follows the selected family member, not just the account holder.

### B. Provider mobile app
Their provider app is a real part of the pitch, and the two features that justify it are worth noting:
**AI Scribe on the phone** (dictate a note walking out of the room) and **provider number masking**
(call or message a patient without exposing a personal mobile). We show a patient app mock-up in
white-label; adding a provider-app mock-up to the same screen is cheap and closes an obvious question.

### C. Close the feedback loop
We collect NPS and show ratings on the public provider profile, but the loop stops there. They add:
**review response management** (provider replies publicly), **testimonial showcase** on the website and
provider profile, and **Google Reviews integration** (route happy patients to Google, pull the rating
back in). Reputation is the single biggest driver of patient acquisition for a clinic — this is a small
addition to `Organisation → Feedback` plus the public profile.

### D. Marketing website depth
Theirs goes beyond pages and banners: **treatment/condition pages**, **location pages with map
integration and local SEO**, a **resource library**, and provider testimonials on profiles.
"Website + portal in one, on your domain, no extra development cost" is a strong line for the
white-label story.

### E. Insurance verification at onboarding
They list it as a distinct onboarding step. We have insurance payers in billing settings and an
`Insurance` field toggle at registration, but no eligibility/verification action. For a Nepal/India
cashless-claims context this is a real workflow, not a nicety.

### F. Provider daily digest
A single morning email/push: today's schedule, pending notes to sign, RPM alerts awaiting review,
unanswered text consults. We have all the data and no digest. Cheap, and providers love it.

### G. Commercial / packaging ideas
- **Self-serve 14-day trial, no credit card.** Our tenant onboarding is sales-led (operator console).
  A self-serve trial path is a different motion and may not fit the client's model — but worth raising
  as an option, because it is how ContinuousCare scales.
- **Publishing under the customer's own store accounts.** They make a point of *real* white-labelling:
  apps in the customer's own Apple and Google accounts, and emails/SMS carrying the customer's identity.
  We have the branding and the release console; the per-tenant store-credential and build/release
  workflow is the missing piece of that story.
- **Data residency as a selling point.** They name four regional clouds and tie hosting region to
  country of registration. We have `ap-south-1` / `me-central-1` in platform ops but do not present
  residency as a customer-facing commitment.
- **"Contextual AI" framing.** Their best line: *"AI Scribe tied to the patient's full health record,
  not standalone notes."* That is exactly our architecture, and we say it less well than they do.

### H. Smaller touches
- **Shared health goals** — patient and provider set a target together and both track it, rather than
  the provider setting a threshold on the patient.
- **Named device catalogue** — they name the Linktop 6-in-1 monitor and specific BLE devices. Naming
  real hardware is more convincing than "Bluetooth devices".
- **Patient-facing help centre** — they run a public help site. We have an internal knowledge assistant
  and a support inbox, but no self-service FAQ for patients.
- **Wallet refunds** — their refunds land in a patient wallet. Our credits ledger already does this;
  the *word* "wallet" is just clearer to patients than "credits".

## 4. Recommendation

No clinical or platform work is needed to match them. **A (health blog + patient education) is now
built.** The next most valuable is **C (close the feedback loop)** — public review responses,
testimonial showcase and Google Reviews sync — which together with A completes the acquisition-and-
retention layer. Then **B** (provider-app mock-up in white-label) and **F** (provider daily digest) as
low-cost completeness. D, E and G are scope decisions for the client, not gaps.
