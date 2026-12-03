# Requirements traceability

This file maps every line of *System Requirement – SOH.docx* to the screen that demonstrates it, and to the demo role that shows it best. The additions from the updated *MedsNepal Healthcare Software SRS* are mapped in the last section.

Role shorthand:
- **Prov**: provider (Dr. Ananya Sharma)
- **Adm**: practice admin
- **Team**: nurse / front desk
- **Conc**: concierge
- **Pt**: patient (Rajesh)
- **Fam**: family manager (Kamala)
- **Guest**: guest participant
- **Lab** / **Rx**: lab and pharmacy partner users

Staff screens are under `/app/*`, the patient portal under `/portal/*`.

## 1. Scope & user roles

| Requirement | Where | Role |
|---|---|---|
| Patient web portal (portal-based solution) | `/portal` | Pt |
| Provider / Admin virtual practice manager | `/app` | Prov, Adm |
| Patient | Sign-in → Patient | Pt |
| Family Account Manager | Sign-in → Family account manager; profile switcher; `/portal/family` | Fam |
| Healthcare Provider | Sign-in → Healthcare provider | Prov |
| Practice Admin | Sign-in → Practice admin | Adm |
| Team User | Sign-in → Team user. It has its own dashboard and RBAC-limited menu, and blocked pages show *Access restricted* | Team |
| Concierge / Support | Sign-in → Concierge | Conc |
| Guest Participant | Sign-in → Guest, or `/join/mer-7hq2k` | Guest |

## 2. Patient onboarding & registration

| Requirement | Where |
|---|---|
| Admin-assisted registration | Patients → *Register patient* |
| Patient self-registration | Sign-in → *Create an account* (`/register`) |
| Terms & consent with eSignature | `/register` step 5; Register patient modal; Profile → Privacy |
| Email & phone verification | `/register` step 2; Profile → re-verify |
| Configurable registration settings | Organisation → Registration |
| Family account management | `/portal/family`, member switcher, delegated-consent banner |
| Bulk onboarding via CSV/Excel | Patients → *Bulk import* (mapping, validation, results) |

## 3. Patient access & appointments

| Requirement | Where |
|---|---|
| Provider search & detailed profiles | `/portal/find`, `/portal/providers/:id`, public `/doctors/:id`. A doctor can practise at several hospitals; each location has its own days, hours and bookable times |
| Book in-person and video appointments | Provider profile → pick a location → 4-step booking (times follow the location) |
| View, reschedule, cancel, join | `/portal/appointments` |
| View organisation, services, providers | `/portal/find` → Organisation & services |

## 4. Video consultations

| Requirement | Where |
|---|---|
| Patient: join a scheduled visit | Home / Appointments → Join → `/portal/consult/:id` (device check → nurse's intake video → doctor's queue → call with the doctor) |
| Patient: instant consult | `/portal/care-now` (*See a doctor now*) |
| Patient: multi-participant & assisted calls | Family member joins the call; *Invite* during the call; *Invite a family member* in Care Now. The assigned nurse accepts or declines every request |
| Provider: instant invite | Video consults → *Start instant consult* |
| Waiting room, admit participants | Nurse: Video consults → *Start intake video* (`/app/video/:id/intake`) → record vitals → *Send details to the doctor*. Doctor: *Admit* only once the details are sent. Join requests: nurse's header tray, dashboard and intake call |
| Add guests | In-call *Invite* (doctor, nurse, patient, family); guest view `/join/:code` asks to join and waits for the nurse |
| Pause/resume, screen share, screen capture, extend call | In-call control bar (`/app/video/:id`) |
| Notes during call; change audio/video source | In-call Notes tab; *Devices* popover |
| Graceful handling of interruptions | Simulated "reconnecting" banner in provider and patient calls |

## 5. Secure text consultations

| Requirement | Where |
|---|---|
| Start a text consultation | `/portal/messages` → New, or provider profile → Text consult |
| Follow up | Both sides of the thread |
| Request response from patient | Text consults → *Request response* (patient sees a banner) |
| Extend follow-up (optional charge) | Text consults → *Extend follow-up* |
| Cancel consultation | Text consults → *Cancel & refund*; patient thread menu |

## 6. Remote monitoring (RPM)

| Requirement | Where |
|---|---|
| Subscribe to or be assigned care plans | `/portal/programs` (self-subscribe); Monitoring → *Assign care plan* |
| 70+ trackers with device sync | Add-tracker library (72); Devices (Apple Health, Health Connect, Bluetooth) |
| Personalised thresholds & alerts | Monitoring patient view → thresholds editor; triage queue |
| Provider feedback & review notes | Monitoring patient → review notes; patient sees them in My health |
| Monitoring reminders & renewals | `/portal/programs`; Monitoring patient → Reminders & subscription |
| Patient-specific trackers | *Add tracker* (staff and patient) |

## 7. Payments & billing

| Requirement | Where |
|---|---|
| View & manage bills | `/portal/billing`; Billing & payments |
| Multiple gateways & currencies | Pay flow (card, eSewa, Khalti, UPI, Fonepay; NPR/INR/USD); Billing → Gateways |
| Credits & refund tracking | Patient billing credits and refund trackers; Billing → Credits & refunds |
| Offline payments | Invoice → *Record offline payment*; front-desk collection queue |

## 8. Health records, notes & prescriptions

| Requirement | Where |
|---|---|
| Consultation notes, prescriptions, lab orders | `/portal/records`; patient chart tabs |
| Update personal & health profile | Profile; Records → Health profile |
| Upload medical reports | Records → Documents (AI extraction) |
| Health trackers & journal | `/portal/health` |
| Custom questionnaires | Records → Questionnaires (KCCQ, PHQ); chart → assign |
| Standalone notes & prescriptions | Patient chart → Encounters (new note), Prescriptions (e-Rx) |

## 9. Notifications

| Requirement | Where |
|---|---|
| Email, SMS, push, in-app, WhatsApp | Organisation → Notifications (channel × event matrix, SMS gateway) |
| Custom notifications | Organisation → Notifications → custom composer |
| Preference management | Profile → Notifications (patient) |
| WhatsApp support conversations | Support inbox (WhatsApp threads); patient Support → WhatsApp |

## 10. Provider & team management

| Requirement | Where |
|---|---|
| Add team users and providers | Team & providers → Invite |
| Professional profile & listing order | Provider drawer; *Reorder directory* |
| Services & availability by location | Provider drawer; Schedule → *Manage availability* |
| Schedules, unavailability, permissions | Schedule; leave dates; Roles & permissions matrix |
| Document signature settings | Team → Document signature |

## 11. Organisation & services setup

| Requirement | Where |
|---|---|
| Locations & departments | Organisation → Locations & departments |
| Payment gateway, currency, tax | Organisation → Payments |
| Timezone, 2FA, SMS gateway, notifications | Organisation → General / Security / Notifications |
| Patient categories & health record settings | Organisation → Patient categories & records |
| Appointment settings (provider-based or service-only) | Organisation → Services |
| Video, in-person, text, RPM service configuration | Organisation → Services |
| Discount rules & billable services | Organisation → Discount rules / Billable services |

## 12. Patient administration & reports

| Requirement | Where |
|---|---|
| Update profiles, assign categories & providers | Patients (bulk actions); chart → Settings |
| Schedule appointments, including free ones | Schedule → New appointment → *Free appointment* |
| Export, disable, delete patients | Patients → Export CSV / Disable; chart → Settings (typed-MRN delete) |
| Feedback settings | Organisation → Feedback; chart → Settings |
| Billing, video, registration and discount reports | Reports & analytics |

## 13. Branding, website & interfaces

| Requirement | Where |
|---|---|
| Custom domains & white-labelled apps | Branding → White-label (live recolour, DNS verify, app mock-up) |
| Portal website (pages, banners, SEO, analytics) | Branding → Portal website |
| Health blog & patient education | Branding → Content; `/portal/learn` (see §23) |
| Multi-language | Branding → Languages; patient language switcher |
| API access with rate limits | Branding → API access |

## 14. AI-assisted consultation management

| Requirement | Where |
|---|---|
| Encounter audio recording & transcription | Video room AI Scribe; **AI Scribe studio → Ambient encounter** (in-person) |
| AI SOAP note & document generation | *Generate note* → Review, code & sign |
| Real-time AI Scribe during video calls | Video room → AI Scribe tab |
| AI note templates & specialty libraries | Template picker in review; **AI Scribe studio → Templates & libraries** |
| Text macros, voice commands, dictation | In-call Notes (`.hf` etc.); **AI Scribe studio → Macros & voice** |
| Predictive RPM alerts & anomaly detection | Monitoring triage (AI predicted); patient anomaly callout |
| Clinical decision support | Video room → Decision support; e-Rx interaction check |
| AI draft replies for text consultations | Text consults → AI draft |
| Patient-facing AI insights & coaching | Patient home and My health coaching cards |
| Structured data extraction from reports | Patient chart → Documents; patient upload extraction |
| Internal knowledge assistant (RAG) | Knowledge assistant (citations, source viewer) |
| Full AI audit & explainability logging | Audit & compliance → AI events → explainability panel |

## 15. ICD-10 & CPT coding

| Requirement | Where |
|---|---|
| AI-suggested ICD-10 with confidence & source highlighting | Video room review; **Clinical coding → Coding queue** |
| AI-suggested CPT | Same |
| Accept, modify, reject, manual selection | Same (code search) |
| Linking codes to SOAP notes | *Link codes to note*; coding queue drawer |
| Export for billing & reporting | **Clinical coding → Export** (CSV / 837P / FHIR Claim) |
| Annual code-set updates & organisation favourites | **Clinical coding → Code sets / Favourites** |

## 16. Integrated pharmacy & lab ordering

| Requirement | Where |
|---|---|
| Medicine ordering from e-prescriptions | Pharmacy & labs → *New order from e-prescription*; `/portal/orders` |
| Lab tests with home collection or clinic | *Book lab test* (staff and patient) |
| Real-time / milestone tracking | Order drawer stepper + live delivery map |
| Lab result delivery | Order drawer → *View report* (analytes, LOINC, reference ranges, previous value, interpretation, *File to chart* / *Share with patient*); patient sees a plain-language version with a disclaimer |
| Cancellation & refunds | Order drawer → *Cancel order* (reason, refund destination, restocking/collection retention, writes to the billing ledger); patient can cancel their own order |
| Repeat orders | *Reorder* on a completed order; *Order again* in the patient's past orders |
| Partner management | Pharmacy & labs → Partners; partner row opens SLA history, contract, recent orders, webhook log, *Suspend routing* |
| Status notifications (app, SMS, WhatsApp) | Order drawer; patient order notification toggles |

## 17. Enhanced patient AI screening

| Requirement | Where |
|---|---|
| Symptom checker with urgency routing | `/portal/symptoms` (try "Chest pain" for emergency) |
| Camera-based vitals | `/portal/scan` → Camera vitals (real webcam, with fallback) |
| Skin & oral image analysis with confidence | `/portal/scan` → Skin & oral |
| Smart Report insights | Records → Lab results → *Explain my report* |
| Medical disclaimers | On every screening tool |

## 18. National Health ID interoperability

| Requirement | Where |
|---|---|
| Link Health ID / NID to profile | `/register` step 4; chart → *Link Health ID*; Profile → Health ID |
| Consent-based record exchange | Health ID exchange → consent requests, *Request records* |
| Share notes, prescriptions, reports | *Share records* (staff and patient) |
| Full audit trail of exchanges | Health ID exchange → hash-chained audit trail |

## 19. Care concierge & referrals

| Requirement | Where |
|---|---|
| Create & track referrals | Referrals & journeys (drag-and-drop board, list) |
| 24×7 concierge (chat, call, WhatsApp) | Support inbox (staff); `/portal/support` (patient) |
| Care-coordination dashboard | Concierge overview; journeys strip |
| Outcome tracking until completion | Referral drawer → outcome capture |

## 20. Memberships

| Requirement | Where |
|---|---|
| Bundled membership plans | Membership plans → plan builder |
| Automatic benefits at point of service | Booking and order discounts; "Benefits applied at point of service" card. The patient checkout reads the live plan, so editing a plan in the console changes what the patient is charged |
| Family membership | Family Care plan; `/portal/family`; member drawer → Family (seats, add/remove dependants); patient *Add a family member* |
| Usage tracking & auto-renewal | `/portal/membership` meters; members table; member drawer → Usage / Billing / Activity |
| Plan lifecycle | Member drawer → *Change plan* (pro-rated), *Pause*, *Cancel*; patient *Pause my plan* and *Cancel membership* with a retention step |
| Membership billing history | Member drawer → Billing; `/portal/membership` → Membership billing |

## 21. Regional-language AI

| Requirement | Where |
|---|---|
| Multi-language patient-facing AI | Symptom checker and Smart Report in English, नेपाली, हिन्दी |
| Voice and text input/output | Voice input in the symptom checker; **Listen** (text-to-speech) on symptom checker results and Smart Report |
| Language preference | Profile → Language; header switcher; registration |

## 22. Non-functional requirements (as demonstrated)

| Requirement | Where |
|---|---|
| HIPAA / GDPR / NHID compliance | Audit & compliance cards; sign-in trust badges |
| Encryption at rest and in transit | Organisation → Security (read-only status) |
| RBAC & 2FA | Sign-in 2-step verification; Roles & permissions; *Access restricted* screen, which writes to the audit log |
| Audit trails for PHI access & AI | Audit & compliance (hash chain, PHI and AI filters) |
| Human-in-the-loop for all AI clinical output | AI badges, confidence, accept/modify/reject, signing attestation |
| Manual fallback if AI is unavailable | **AI Scribe studio → Reliability & governance → Simulate AI outage** |
| Responsive design / WCAG target | Every screen checked at 390 px and 1440 px |
| Plan-based limits, scalability | Organisation → Plan & limits; admin dashboard Plan & usage |

## 23. Patient education & health content

Not in the original client document — added after benchmarking ContinuousCare / Virtual Practice,
where the health blog is a first-class module doing acquisition, engagement and trust work at once.

| Capability | Where |
|---|---|
| Authoring with a provider byline | Branding → Content → post editor (byline + "clinically reviewed by") |
| Block editor (paragraph, heading, list, safety callout, pull quote) | Editor → Content tab |
| AI outline drafting | Editor → *Draft outline* (topic → structure, confidence, accept / reject, `HumanReviewNote`) |
| AI draft lint (reading level, safety callout, meta length, targeting) | Editor → *Check draft* |
| SEO metadata & search-result preview | Editor → SEO & targeting (meta title/description with character counters, keywords) |
| Condition targeting | Editor → SEO & targeting → conditions; decides whose portal feed the post reaches |
| Multi-language publication | Editor → SEO & targeting → languages (English, नेपाली, हिन्दी) |
| **Clinical sign-off before publication** | Editor → Publish → *Send for clinical review*; `/app/content-review` |
| **Reviewer queue for the named clinician** | Content review — assigned to me / all open, with waiting time |
| **Attestation recorded verbatim** | Review drawer → approve requires the attestation checkbox; stored on the article |
| **Approval pinned to a version** | Review and approval carry a content hash; editing invalidates the approval |
| **Readers keep the approved version** | `/blog` and `/portal/learn` serve the approved snapshot, not the working copy |
| **Only the reviewing clinician may approve** | Admins see the queue read-only: "Only Dr … can approve this" |
| **Content events in the audit trail** | Audit & compliance → Admin & config (request, approve, reject, publish, schedule, unpublish, invalidating edit) |
| **Publishing permissions** | Team → Roles & permissions → *Write content* / *Approve content* |
| **Editorial pipeline on the admin dashboard** | Overview → Health library (draft / in review / approved / scheduled / live, plus warnings) |
| **Clinician's own queue on their dashboard** | Overview → "n articles waiting for your clinical sign-off" |
| Publish, schedule, send for clinical review, unpublish | Editor → Publish |
| Push notification on publish, with reach | Editor → Publish → *Notify patients*; toast reports the number reached |
| Per-post analytics (readers, read depth, shares, saves, bookings) | Posts table; Editor → Publish |
| Organic search performance | Content → Search performance (query, position, clicks, impressions, landing post) |
| **Public blog index (no sign-in)** | `/blog` — hero, search, category filter, most-read, booking CTA |
| **Public article (no sign-in)** | `/blog/:slug` — byline linking to the public profile, share, author CTA, registration band |
| Unpublished posts stay private | `/blog/:slug` returns "article isn't available" for draft / in-review / scheduled |
| Public navigation | *Health library* in the public header and footer, and on the sign-in page |
| Console → live blog | Content → *Open live blog*; a published post's URL in the editor opens it |
| Patient reading surface | `/portal/learn` — "For you" ranked against the member's conditions |
| Continue reading & reading progress | `/portal/learn` (progress bar on the card, scroll-tracked depth reported back) |
| Save / bookmark, share, print | Reader toolbar |
| Listen (text-to-speech) in three languages | Reader → *Listen* + language switch (shares §21's speech layer) |
| Related posts | Reader → *Read next* |
| Conversion back into care | Reader → *Ask a question* (text consult), *Book with …* (provider profile) |
| Medical disclaimer | Library footer and every reader view |
| Surfaced on the patient home | `/portal` → *Reading for your condition* |
| Family-aware | Targeting follows the selected family member, not just the account holder |

## Appendix B: end-to-end care journey

Symptom check → AI screening / consult → e-prescription + pharmacy order → lab home collection → referral → membership / RPM follow-up. This is shown on the concierge dashboard ("Patient journeys") and the Referrals journeys strip. It can be walked live with the Patient role: Symptom checker → See a doctor now → Records → Orders → Support (referral tracker) → Care programmes.

## MedsNepal SRS update

| SRS | Requirement | Where it is shown | Role |
|---|---|---|---|
| 3.1 | New patient accounts need nurse approval; duplicate detection | `/register` ends in *Pending approval* → `/app/approvals` (approve / reject / request info / link to existing record). Approval is locked to the Nurse role | Team |
| 3.16 | Lab order tracking, partner upload, AI extraction, clinician review before release, patient plain-language results | `/app/partner` (lab), `/app/lab-orders` (not on the doctor's console), `/portal/orders` → Lab results | Lab, Adm, Pt |
| 3.17 | Pharmacy order tracking, dispensing record, prescribed-vs-dispensed AI check, delivery | `/app/partner` (pharmacy), `/app/pharmacy-orders` (not on the doctor's console), `/portal/orders` → My orders | Rx, Adm, Pt |
| 3.23 | Structured problems, medications, allergies, immunisations, vitals; medication reconciliation | Chart → Clinical lists; patient Records → Health profile ("Kept by your care team") | Prov, Pt |
| 3.24 | Drug–drug, drug–allergy, duplicate therapy and dose-range checks; override with reason; source and version shown | Chart → Prescribe | Prov |
| 3.25 | Granular, versioned consent with history; bilingual; proxy; enforced at point of use | Portal Profile → Privacy & consents; chart Settings → Consent; video room (recording, AI scribe); Interop share | Pt, Fam, Prov |
| 3.26 | Reminders, confirmations, no-show tracking, reason codes, waiting list auto-fill, policy | `/app/attendance`; portal Appointments (confirm / waiting list) | Team, Adm, Pt |
| 3.27 | Provider credentialing: documents, NMC verification, expiry reminders, suspend / reinstate | `/app/credentials` | Adm |
| 3.29 | Offline mode with cached data, priority sync and conflict resolution | Avatar menu → Simulate offline; header sync pill | Prov, Team |
| 3.30 | Care plans with goals, phases, patient tasks, adherence and nudges | Chart → Care plan; portal My health → Today's plan | Prov, Pt |
| 3.31 | Break-the-glass emergency access with reason, time window, notifications and review | Chart of Imran Qureshi (restricted); Audit → Break-glass review | Prov, Adm |
| — | Camera-based vital signs removed from scope | Screening now offers skin & oral review only | Pt |

## Client change requests (Dec 2026)

| # | Change | Where it is shown | Role |
|---|---|---|---|
| 1 | A doctor practises at several hospitals; bookable times follow the chosen location | `/doctors/:id`, `/portal/providers/:id`, `/portal/find` (location filter) | Pt, public |
| 2 | Anyone can invite someone to a video call; the assigned nurse accepts or declines, and can remove people | In-call *Invite*; nurse header tray, dashboard, *Video consults*, intake call *Join requests*; `/join/:code` | Team, Prov, Pt, Fam, Guest |
| 3 | The nurse's intake video comes first; the patient joins the doctor's queue only after the nurse sends details and vitals | `/app/video/:id/intake` (nurse), `/app/video` and `/app/video/:id` (doctor), `/portal/consult/:id` (patient) | Team, Prov, Pt |
| 4 | Nurse sees payment status only, with no amounts or revenue | `/app/billing` as Team | Team |
| 5 | No lab or pharmacy order desks on the doctor's console; the doctor sees only their own patients | Doctor's menu; Patients, search, charts, schedule | Prov |
| 6 | Hospital call-centre management removed | — (specialist block orders are under *Attendance & waitlist → Specialist orders*) | — |

## Not in scope for this demo

These are listed in the doc but not shown here:
- Native Android / iOS apps. The doc says portal-only for now; Branding includes a white-label app mock-up.
- Real integrations: payment gateways, SMS / WhatsApp, devices, NHID / ABDM, pharmacy and lab APIs.
- Real AI models. All AI output is scripted mock data behind the same review workflow.
