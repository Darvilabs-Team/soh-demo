# Second Option Health — Enterprise demo

A clickable frontend for the platform described in the client requirements document (kept outside this repo; see `REQUIREMENTS.md` for the distilled scope). It has **no backend**: every data call is a fake Promise in `src/lib/api.ts` with realistic latency. Changes you make (bookings, payments, referrals, notes) persist until you reload the browser tab.

The demo hospital is **Meridian Multispeciality Hospital**. It is white-label: rename and recolour it live from *Branding & website* (admin role).

## Run it

```bash
npm install
npm run dev        # http://localhost:5190
npm run build          # static build in dist/ — needs a server that falls back to index.html
npm run build:hosted   # dist-hosted/ — hash URLs, drop on any static host (S3, Netlify, a USB stick)
npm run build:single   # dist-single/index.html — the whole demo in ONE file, opens offline by double-click
```

To serve on a laptop during a meeting with no internet: run `npm run build` once, then `npx vite preview --port 5190`.

## Deploy

Two targets are configured; both are static, so there is nothing to provision.

**GitHub Pages** — `.github/workflows/pages.yml` runs on every push to `main`.
It builds `npm run build:hosted`, which combines the relative `base: './'` with
hash routing (`VITE_HASH_ROUTER=1`), so the demo works from a repo subpath
without any rewrite rules. Enable it once under *Settings → Pages → Source →
GitHub Actions*. URLs look like `/#/console/dashboard`.

**Netlify** — `netlify.toml` builds `npm run build` into `dist/` and serves the
SPA shell for every path, so this deploy gets clean URLs
(`/console/dashboard`). Point Netlify at the repo, or run `netlify deploy
--prod` from this directory; no environment variables are needed.

For a meeting with no internet, `npm run build:single` still produces a single
`dist-single/index.html` that opens by double-click.

## Sign in

The sign-in page lists every role in the requirements doc, plus the three business tiers: the technology vendor, Second Option Health (which runs the platform as a SaaS for many hospitals) and hospital management. Pick a card, press **Continue**, then **Demo: auto-fill code** on the 2-step verification screen. To change role later, use the avatar menu (top right), or sign out.

| Role (from the doc) | Demo user | Perspective |
|---|---|---|
| Network operator (Second Option Health) | Rohan Shrestha, head of hospital onboarding | Runs the SaaS for all hospitals: hospital directory and licences, onboarding pipeline to go-live, configuration templates pushed to hospitals, plans and hospital billing |
| Vendor super-admin (technology vendor) | Priya Nair, Arclight Health Tech | Infrastructure health and incidents, releases and feature flags, AI model governance, security and compliance, hospital-approved engineering access. Never sees patient data by default. The vendor name is one constant (`VENDOR` in `src/lib/hooks.tsx`) |
| Hospital management | Dr. Sarita Koirala, CEO | Executive briefing, finance, operations, quality, patient experience, AI return on investment, report library and scheduled board reports |
| Healthcare Provider | Dr. Ananya Sharma, cardiologist | Clinic day and charts for **their own patients only**, video queue (patients arrive after the nurse's intake video), AI Scribe, SOAP + ICD-10/CPT coding, text consults, RPM alerts. No lab or pharmacy order desks |
| Practice Admin | Anil Basnet | Org KPIs, revenue, locations, team, services, branding, settings & configuration, integration logs, audit & compliance |
| Team User | Grace Thomas, nurse / front desk | Check-in queue, **intake video and vitals before the doctor**, accepts or declines everyone who asks to join a video call, RPM triage, schedule, payment status (view only, no amounts). The only role that can approve new patient accounts |
| Concierge / Support | Sunita Maharjan | Live WhatsApp/chat/call-back queue, referral board, patient journeys, Health ID exchange |
| Lab partner | Rina Tamang, Precision Labs | Partner portal: collections, report upload (PDF or structured entry) with AI extraction |
| Pharmacy partner | Bishnu Karki, Sagarmatha Pharmacy | Partner portal: accept e-prescriptions, record what was dispensed, hand to rider, mark delivered |
| Patient | Rajesh K. Shrestha (heart failure, on RPM) | Book, join video, records, smart report, monitoring, bills, AI symptom checker |
| Family Account Manager | Kamala Shrestha | Manages husband, daughter and father-in-law from one account |
| Guest Participant | Dr. Nikhil Batra (external) | Joins a live consult from an invite link. No account, time-limited, view-only files |

## Suggested 15-minute demo script

1. **Sign-in page.** Show all seven roles. Sign in as the **Provider**: the dashboard shows Rajesh waiting for the nurse's intake video, with an AI pre-visit brief. He is not in the doctor's queue yet.
2. **Nurse intake video first.** Switch to **Team** (Grace) → **Video consults** → *Start intake video* for Rajesh. On the call he shares his home readings; Grace records vitals, ticks *Medicines reviewed* and *Allergies confirmed*, accepts Dr. Batra's request to join (*Join requests* tab), then presses **Send details to Dr. Sharma**. Only now does Rajesh join the doctor's queue.
3. **Admit → video room.** Back as **Provider**, press **Admit**. The *Nurse intake* tab shows what Grace sent, and Grace, Kamala and Dr. Batra are on the call. *Invite* adds someone else, but the request waits for Grace. The AI Scribe transcript streams in. Show decision support, then **Generate note**: SOAP draft → ICD-10/CPT suggestions with confidence and source highlighting → accept/reject → **Sign & send**. Every AI output is labelled and needs clinician approval (Appendix A).
4. **Text consults.** Use the AI draft reply, edit it, then send.
5. **Remote monitoring.** Open Rajesh's chart: threshold bands, anomaly detection, a library of 70+ trackers.
6. Switch to **Concierge** (avatar menu): drag a referral across the board, then reply to a WhatsApp thread.
7. Switch to **Admin**: org overview, then **Branding**. Change the hospital name and colour and the whole product re-skins live, including the sample content (pathways, chat greetings, legal text). *Use this hospital's name and colour in the meeting.* The rebrand is remembered in that browser. To go back, use **Reset** on the Branding page.
8. Switch to **Patient**: home, book a visit (pick a hospital on the doctor's profile and the times change with it), AI symptom checker (try "Chest pain" for emergency routing, and switch language to नेपाली), "Explain my report", and paying a bill.
9. Switch to **Family**: the family overview, then switch between dependents.
10. Show the **Guest** invite link (`/join/mer-7hq2k`) as an external specialist: they ask to join and wait at the door until the nurse lets them in.

More screens worth showing if there is time:

- **Provider → AI Scribe studio**: in-person ambient recording, note templates and specialty libraries, macros, voice commands, and a manual fallback for when AI is unavailable.
- **Provider/Admin → Clinical coding**: coding worklist, favourite codes, export to the billing system, and the annual ICD-10/CPT code-set update.
- **Patient → See a doctor now**: an instant consult with a live queue position.
- **Patient → Care programmes**: self-subscribe to remote monitoring, with renewals.
- **Patient → Symptom checker / Records**: the **Listen** button reads AI answers aloud, in Nepali too.
- **Provider → AI Scribe studio → Reliability → Simulate AI outage**: the whole console switches to manual mode. The header shows it, the video-room scribe and the text-consult drafts fall back, and nothing breaks.
- **Patient → language picker (top bar)**: the portal menus, symptom checker, Smart Report and AI coach all follow one setting (English, नेपाली, हिन्दी).
- **Family → pick a dependent → Billing / Messages / Orders**: pay Hari's bill, message his nurse, or order a refill on his behalf.
- Any staff role: open a page the role isn't allowed to see (e.g. `/app/audit` as Team). Access is refused, and the attempt appears in the admin audit log.

`REQUIREMENTS.md` maps every section of the requirements doc to the screen that covers it.

## Updated SRS (MedsNepal, Nov 2026): what to show

Every module is shown as available. There are no phase badges. Each flow below runs end to end on mock data.

1. **Lab results loop (3.16).** Sign in as **Lab partner** → *Awaiting results* → LAB-50231 → **Upload report** → *Use the sample report*. Watch the extraction stages. Switch to **Admin** → **Lab orders** (sidebar badge; the order desks are no longer on the doctor's console). Open LAB-50231: the AI summary, flags and deltas are editable, and there is a phone preview of what the patient will read. Press **Release**. Switch to **Patient** → **Orders → Lab results** to see the plain-language result, marked "Reviewed by Dr. Sharma". LAB-50219 shows a critical potassium with a haemolysis comment and a unit conversion. Hold it to ask for a repeat sample.
2. **Pharmacy loop (3.17).** **Pharmacy partner** → PHO-7745 → *Accept* → **Record dispensing**. Change a strength or a quantity: the AI flags the mismatch. Then, as **Admin** → **Pharmacy orders**, PHO-7738 shows a strength mismatch and PHO-7747 a new interaction. Approve or return each one. The patient's Orders page shows "Checked against your prescription" on the delivery.
3. **Clinical lists and drug safety (3.23, 3.24).** Open Rajesh's chart → **Clinical lists**: coded problems, medications, allergies, immunisations and a vitals trend. Use **Reconcile** to compare the chart, the patient's report, the pharmacy and Health ID records. Then **Prescribe** amoxicillin (penicillin allergy), ibuprofen (NSAID in heart failure), ramipril (duplicate RAAS blockade) or atorvastatin 80 mg ×2 (above the maximum dose). A major alert needs an override reason, and every override is written to the audit log.
4. **Care plan (3.30).** Chart → **Care plan**: phases, goals, patient tasks with 14-day adherence, **Nudge** and **Assign task**. The patient sees and ticks the same tasks under **My health → Today's plan**.
5. **Consent (3.25).** **Patient → Profile → Privacy & consents**: grant or withdraw each purpose, in English or नेपाली, with a history log. Withdraw *AI note-taking*, then open the provider's video room: the scribe is off. Withdraw *National Health ID sharing* and **Interop → Share records** is blocked. Staff can record verbal consent from the chart's **Settings** tab.
6. **Nurse approval (3.1).** Run **Register** to the end. The account lands in *Pending approval*. **Open the nurse's queue** switches to Grace Thomas, who sees ID checks and the possible-duplicate match (REG-3105) and can approve, reject or request information. As Admin, approval is locked.
7. **Appointments, no-shows and the waiting list (3.26).** Front desk → **Attendance & waitlist** → **Simulate a cancellation**: the freed slot is offered to the waiting list and filled. There are also no-show risk scores, reason codes, trends and the reminder and late-cancellation policy. The patient sees "Can you make it?" and **Join waiting list** under **Appointments**.
8. **Provider credentials (3.27).** Admin → **Provider credentials**: verify an applicant's licence with NMC. Shreya Bhandari's licence fails on a name mismatch, Sameer Khadka's has expired, and renewals come due in 18 and 45 days. Upload a renewal, approve, suspend or reinstate.
9. **Break-the-glass (3.31).** As **Provider**, open Imran Qureshi (restricted record). Choose **Emergency access**, give a reason and justification, and pick a time window. A countdown banner appears. The event shows up under **Audit → Break-glass review**.
10. **Offline (3.29).** Avatar menu → **Simulate offline**. Add an allergy, sign a note or prescription, then turn it back off. Clinical items sync first. The allergy edit comes back as a conflict to resolve (keep mine, keep theirs, or keep both).

The provider "mobile app" in the SRS is the same responsive console. Open it at phone width to show it.

## Client change requests (Dec 2026)

1. **A doctor practises at more than one hospital.** The public doctor profile (`/doctors`) and the portal profile list every practice location with its own days, hours, room and visit types. Picking a location changes the times you can book. *Find doctors* filters by location and shows the next times at the matching one.
2. **Inviting someone to a video call needs the nurse's approval.** The patient, family member, doctor or nurse can invite family, an interpreter or another clinician (*Invite* in every call). The person waits at the door until Grace Thomas, the assigned nurse, accepts or declines (with a reason), and can also remove someone from the call. Invites the nurse sends are approved at once. Requests show in the nurse's header tray, dashboard, video lobby and intake call.
3. **Video first, then the doctor's queue.** The patient joins and waits for the nurse's video. On that call they share details and readings, and the nurse records vitals, reviews medicines and confirms allergies. Only when the nurse presses **Send details to Dr. Sharma** does the patient join the doctor's queue. The doctor cannot admit before that, and sees the nurse's summary in the call. Instant consults skip the nurse step.
4. **Nurses see payment status only.** *Billing & payments* for the Team role is a view-only list of each visit's payment status, with no amounts, totals, revenue or payment actions.
5. **Doctor console.** *Lab orders* and *Pharmacy orders* are gone from the doctor's menu, and the doctor sees only patients under their own care (lists, search, charts, schedule and messages).
6. **No call-centre management.** The hospital call-centre feature and the call-centre agent role are removed. Doctors who work in limited specialist blocks take orders through *Attendance & waitlist → Specialist orders* (front desk, concierge, admin).

## Code map

- `src/lib/data.ts`: demo dataset (fictional). Dates are relative to today, so the demo always looks current.
- `src/lib/api.ts`: the fake backend. It is the contract to replace with real HTTP calls later. Area-specific mocks are in `src/lib/mock/*`.
- `src/components/ui.tsx`: design system. `ConsoleShell.tsx` / `PatientShell.tsx`: the staff and patient layouts.
- `src/pages/console/*`: staff screens. `src/pages/patient/*`: patient portal. `Login`, `Register`, `GuestJoin`: public pages.
- `CONVENTIONS.md`: design and build rules.
