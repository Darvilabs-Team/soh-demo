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

The sign-in page lists every role in the requirements doc, plus the three business tiers: the technology vendor, Second Option Health (which runs the platform as a SaaS for many hospitals, with one shared call centre) and hospital management. Pick a card, press **Continue**, then **Demo: auto-fill code** on the 2-step verification screen. To change role later, use the avatar menu (top right), or sign out.

| Role (from the doc) | Demo user | Perspective |
|---|---|---|
| Network operator (Second Option Health) | Rohan Shrestha, head of hospital onboarding | Runs the SaaS for all hospitals: hospital directory and licences, onboarding pipeline to go-live, configuration templates pushed to hospitals, plans and hospital billing, the shared contact centre (wallboard, routing and IVR per hospital, quality, campaigns) |
| Call-centre agent (Second Option Health) | Bina Gurung | One agent desk for every hospital: calls arrive on each hospital's number and are answered in its name, with booking, payment links, callbacks and an emergency protocol |
| Vendor super-admin (technology vendor) | Priya Nair, Arclight Health Tech | Infrastructure health and incidents, releases and feature flags, AI model governance, security and compliance, hospital-approved engineering access. Never sees patient data by default. The vendor name is one constant (`VENDOR` in `src/lib/hooks.tsx`) |
| Hospital management | Dr. Sarita Koirala, CEO | Executive briefing, finance, operations, quality, patient experience, AI return on investment, report library and scheduled board reports |
| Healthcare Provider | Dr. Ananya Sharma, cardiologist | Clinic day, waiting room, video with AI Scribe, SOAP + ICD-10/CPT coding, text consults, RPM alerts |
| Practice Admin | Anil Basnet | Org KPIs, revenue, locations, team, services, branding, settings & configuration, integration logs, audit & compliance |
| Team User | Grace Thomas, nurse / front desk | Check-in queue, intake vitals, RPM triage, schedule |
| Concierge / Support | Sunita Maharjan | Live WhatsApp/chat/call-back queue, referral board, patient journeys, Health ID exchange |
| Patient | Rajesh K. Shrestha (heart failure, on RPM) | Book, join video, records, smart report, monitoring, bills, AI symptom checker |
| Family Account Manager | Kamala Shrestha | Manages husband, daughter and father-in-law from one account |
| Guest Participant | Dr. Nikhil Batra (external) | Joins a live consult from an invite link. No account, time-limited, view-only files |

## Suggested 15-minute demo script

1. **Sign-in page.** Show all seven roles. Sign in as the **Provider**: the dashboard shows Rajesh in the waiting room with an AI pre-visit brief.
2. **Admit & start → video room.** The AI Scribe transcript streams in. Show decision support, then **Generate note**: SOAP draft → ICD-10/CPT suggestions with confidence and source highlighting → accept/reject → **Sign & send**. Every AI output is labelled and needs clinician approval (Appendix A).
3. **Text consults.** Use the AI draft reply, edit it, then send.
4. **Remote monitoring.** Open Rajesh's chart: threshold bands, anomaly detection, a library of 70+ trackers.
5. Switch to **Concierge** (avatar menu): drag a referral across the board, then reply to a WhatsApp thread.
6. Switch to **Admin**: org overview, then **Branding**. Change the hospital name and colour and the whole product re-skins live, including the sample content (pathways, chat greetings, legal text). *Use this hospital's name and colour in the meeting.* The rebrand is remembered in that browser. To go back, use **Reset** on the Branding page.
7. Switch to **Patient**: home, book a visit, AI symptom checker (try "Chest pain" for emergency routing, and switch language to नेपाली), "Explain my report", and paying a bill.
8. Switch to **Family**: the family overview, then switch between dependents.
9. Show the **Guest** invite link (`/join/mer-7hq2k`) as an external specialist.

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

Phase-2 items from the doc (pharmacy & lab ordering, memberships) are fully clickable and carry a **Phase 2** badge. Worth showing: a report-ready lab order opens the actual result set — reference ranges, previous values, an interpretation, *File to chart* — and the patient sees the same report in plain language. Orders can be cancelled with a real refund breakdown, partner rows open SLA history and the webhook log, and a member row opens usage, family seats, billing and *Change plan / Pause / Cancel*. Editing a plan in **Membership plans** changes what the patient is charged at checkout in `/portal/orders`.

## Code map

- `src/lib/data.ts`: demo dataset (fictional). Dates are relative to today, so the demo always looks current.
- `src/lib/api.ts`: the fake backend. It is the contract to replace with real HTTP calls later. Area-specific mocks are in `src/lib/mock/*`.
- `src/components/ui.tsx`: design system. `ConsoleShell.tsx` / `PatientShell.tsx`: the staff and patient layouts.
- `src/pages/console/*`: staff screens. `src/pages/patient/*`: patient portal. `Login`, `Register`, `GuestJoin`: public pages.
- `CONVENTIONS.md`: design and build rules.
