# SOH demo — build conventions

Enterprise sales demo for large hospitals. **Frontend only. Every data call goes through a fake Promise API.** It must look and feel like a finished, premium, production product — no "coming soon", no lorem ipsum, no placeholder boxes, no TODOs.

Client requirements: `/Users/ashokpoudel/Work/SOH/client-docs/System Requirement- SOH.docx`, superseded in part by `MedsNepal Healthcare Software SRS Updated.docx` (Nov 2026). Read either with `textutil -convert txt -stdout <file>`.

## Stack
Vite 8 · React 19 · TypeScript (strict) · Tailwind v4 · react-router-dom v7 · recharts 2 · lucide-react. Dev server: `npm run dev` (port 5190). Typecheck: `npx tsc -p .`.

## Shared files — READ, never edit
- `src/lib/data.ts` — demo dataset & types (providers, patients, appointments, consults, RPM, referrals, invoices, orders, plans, team, audit, transcript, SOAP draft, ICD/CPT).
- `src/lib/api.ts` — the fake backend (`api.*`). In-memory and persistent for the session, with realistic latency.
- `src/lib/hooks.tsx` — `useAsync(fn, deps)` → `{data, loading, reload, setData}`; `useAction(fn, {success})` → `[run, pending]` with toasts; `useToast()` (`success/error/info/ai`); `useBrand()`; `useSession()` → `{role}`; `ROLE_USER`.
- `src/lib/utils.ts` — `cn, money, fmtTime, fmtDate, fmtDay, ago, initials, sleep`.
- `src/components/ui.tsx` — Button (variants primary/secondary/outline/ghost/danger/ai/dark; `loading`, `icon`), IconButton, Card, CardHeader, Badge, StatusBadge, statusTone, AIBadge, Confidence, HumanReviewNote, Avatar, Field, Input (`icon`), Textarea, Select, Toggle, Checkbox, Tabs, Segmented, Modal, Drawer, Skeleton, SkeletonRows, Spinner, PageHeader, Stat, EmptyState, Progress, Table/Td.
- `src/components/ConsoleShell.tsx`, `PatientShell.tsx` (exports `usePortalMember()` → `{member, members, setMember, isFamilyManager}` and `PortalHero`), `src/App.tsx` (routes already wired), `src/index.css` (theme tokens).

If you need more mock data or fake calls, create **your own** file `src/lib/mock/<your-area>.ts` that exports async functions using `sleep()` from utils for latency (300–900 ms; 1.5–3 s for "AI" work). Do not touch another agent's files.

## Roles (each has a distinct perspective)
`useSession().role` is one of: `provider` (Dr. Ananya Sharma, cardiologist — default clinical user), `admin` (Anil Basnet, practice admin), `team` (Grace Thomas, nurse/front desk), `concierge` (Sunita Maharjan, care coordinator), `patient` (Rajesh K. Shrestha, u1, heart failure + RPM), `family` (Kamala Shrestha, manages husband Rajesh, daughter, father-in-law), `guest` (external specialist joining a call by link). Where a page is shared by several staff roles, adapt emphasis/actions to the role (e.g. admin sees financial columns, nurse sees intake actions).

## Visual language
- Tokens: `bg-canvas` page, `bg-surface` cards with `border-line` + `shadow-card`, `text-ink` / `text-muted`, `brand` (`bg-brand`, `text-brand`, `bg-brand-50/100/200`, `text-brand-700`) — brand is white-label and changes at runtime, so **always use brand tokens, never hard-coded teal**. AI = `ai` colour (`text-ai`, `bg-ai-50`, `.ai-fill` (flat), `.ai-border`). Deliberately dark chrome (sidebar, toasts, dark chips/buttons, hero panels): `bg-panel`, `bg-panel-2`, flat, no glow overlay. Overlay veils: `bg-scrim/40`.

### Light & dark (both themes must work)
`ThemeProvider` (`src/lib/theme.tsx`) paints `data-theme="light" | "dark"` on `<html>`; `useTheme()` → `{theme, resolved, setTheme, toggle}`, `useIsDark()` for canvas/3D code. Choice (`light` / `dark` / `system`) persists in `localStorage['soh.theme']`, with a pre-paint script in `index.html` so a dark session never flashes white. UI: `ThemeToggle` (header), `ThemeSegment` (dropdown menus), `ThemeChoice` (settings pages) — all from `components/ui.tsx`.

`src/index.css` re-declares the `--color-*` variables under `[data-theme="dark"]`, so semantic tokens and the `stone` / `emerald` / `rose` / `amber` / `sky` / `violet` ramps flip on their own. Write pages for light as usual, then respect these rules and dark comes free:
- Card surfaces are `bg-surface`, never `bg-white`. Keep literal `bg-white` **only** for something that must stay white in both themes (a knob, a pulse dot, a white button on a coloured hero) — pair it with `text-panel`, not `text-ink`.
- `text-ink` flips to light. For a surface that must stay dark use `bg-panel`; for a backdrop use `bg-scrim/40`. `bg-ink/5`-style low-alpha tints are hover states and should flip, so leave them.
- Accent tints follow the `bg-X-50` + `text-X-700` + `ring-X-200` pattern (what `Badge` / `statusTone` do). Those steps are remapped for dark; `-300`/`-400`/`-500` are not.
- No raw hex in markup. Charts use `var(--chart-grid)`, `var(--chart-axis)`, `var(--chart-cursor)`, `var(--chart-ref)`; recharts `contentStyle` needs `background: 'var(--color-surface)'` and `color: 'var(--color-ink)'`. Map illustrations use `var(--map-bg | --map-water | --map-block | --map-road | --map-pin)`. Need a new non-Tailwind colour? Add a token pair to `index.css`, don't inline it.
- Opacity modifiers compile to their own class: `[data-theme="dark"] .text-rose-800` does **not** match `text-rose-800/70`. If you need a faded accent, add the variant to the override block in `index.css` too.
- Inline `color-mix(…)` fills must mix into `var(--surface-mix)` (white in light, panel in dark), never a literal `white` — otherwise the fill stays pale while the text on it flips.
- recharts' built-in `<Legend>` colours its labels with the series colour inline; `index.css` forces them back to `--color-ink` in dark. Prefer the local `Legend` helper (swatch + muted text).
- The WhatsApp/SMS replicas use their own `--wa-*` tokens (canvas, in/out bubble, ink, meta, ticks) so dark mode shows WhatsApp's real dark palette. Don't hard-code `#d9fdd3` & friends.
- A fill that comes from the data (programme, hospital brand, payment-method colour) cannot carry a hard-coded `text-white`: white reads on `#e5484d` but scores 2:1 on amber `#f5a524`. Use `onTone(c)` from utils — it returns `{background, color}`, so `style={onTone(c)}` replaces both — and `deepTone(c)` for a gradient stop that white text sits on.
- Dimmed white on coloured chrome: `text-white/40` is ~3.2:1 on `bg-panel` and worse on `panel-3`; `/60` clears AA on every panel tone. On a `bg-brand` bubble even full white is only 4.95:1, so labels there stay at full strength.
- Tailwind's `-500`/`-600` accent steps are tuned for headings; at 11-14px `text-amber-600` is 3.2:1 on a white card. `index.css` darkens the *text* use of amber/emerald/rose/sky/orange in light, and remaps them lighter in dark — `bg-*` keeps the brighter step either way.
- Disabled slot buttons and struck-through chips still need to be readable: `bg-stone-50 text-stone-500` or `bg-stone-100 text-stone-600`, not `text-stone-300/400` and not `disabled:opacity-35`.
- Check both themes before calling a page done. To sweep programmatically, walk the DOM computing WCAG contrast — resolve colours through a 1px canvas (computed `color-mix()` reads back as `oklab()`), and remember a load-time pass misses tab, modal and drawer states.
- Typography: Inter throughout. `font-display` is Inter with tighter tracking, for big hero numbers/headlines only. 13–15px body; `tabular-nums` for numbers. Section labels are sentence case at 12px `text-muted`, never `uppercase tracking-*`.
- Radius: cards `rounded-2xl`, inputs/buttons `rounded-xl`, modals `rounded-3xl`. Generous whitespace (p-5/p-6, gap-4/6).
- Every page: `<PageHeader title subtitle actions />`, then content in a responsive grid. Pass `eyebrow` only when it adds context the title lacks (a date, the patient being viewed), never to repeat the nav section.
- Loading: skeletons (`Skeleton`, `SkeletonRows`) while `useAsync` loads — never a blank screen. Mutations: Button `loading` + toast on success.
- Empty states via `EmptyState`. Status via `StatusBadge`.
- Charts: recharts `ResponsiveContainer`, thin strokes, no heavy gridlines (`stroke="#eef0ee"` dashed horizontal only), axis text 12px `#8a949a`, custom white rounded tooltip, brand colour via `var(--brand)`, secondary series `#6d5dfc`, `#f5a524`, `#94a3b8`.
- Icons: lucide-react, 16–18px.
- Responsive: must work from 375px wide to 1440px. Tables scroll horizontally on mobile.
- **AI rules (from client spec, Appendix A):** every AI output carries `AIBadge`, shows `Confidence` where relevant, and requires explicit clinician accept/modify/reject before reaching a patient (`HumanReviewNote`). Patient-facing AI tools show a clear medical disclaimer.
- There are no phases in the demo: every module is presented as available. `PhaseBadge` renders nothing and is kept only so old call sites compile; do not add new uses. The pharmacy/lab ordering and membership mock layer is `src/lib/mock/commerce.ts`: `labReports` (result sets, filing, sharing), `orderExtras` (cancellation, refunds, repeat payloads), `partners` (contract, SLA, webhooks, suspension) and `memberships2` (usage, invoices, covered members, plan lifecycle). `Order['status']` in `data.ts` has no `cancelled` member, so a cancellation is held beside the order — read it with `orderExtras.cancellation(id)`, never by widening the union.
- Currency via `money()` (Rs.). Region: Nepal/India hospital context; names in data.ts.

## Restraint (no unmotivated decoration)
Every flourish must communicate state, hierarchy or the next action. Otherwise cut it.
- **Motion:** `animate-pulse` / `animate-ping` / `animate-pulse-ring` only for something happening right now: recording, a call timer, someone typing or speaking, a patient waiting to be admitted, AI work in progress, a live log tail. Never on a steady state ("online", "connected", "active", "monitoring"), a legend, or the current step of a tracker.
- **Badges:** show the exception, not the default. No "Active", "Synced" or "Verified" pills on things that are always so; show "Paused", "Setting up", "Disconnected" instead.
- **No glow:** no blurred colour blobs, radial glows or gradient fills. Use flat `bg-panel`, `bg-brand` and `.ai-fill`. `backdrop-blur` is only for sticky headers and labels laid over video, maps or 3D.
- **Copy talks about the user's task, not our stack.** No cipher suites, protocols, cloud regions, "webhooks", "embedded/chunked" or US-law badges on patient screens. Standards belong on admin screens where a buyer needs them (Interop, Settings).
- **No emoji** in UI chrome or system-generated text. Use Phosphor icons.
- **Containers:** inside a Card, separate rows with `divide-y divide-line`, not another bordered rounded box.
- **Login:** one headline, one sentence, partner hospitals. No stats strip or certification row.

## Interactions
Everything clickable must do something believable: open a modal/drawer, run a fake call with a spinner and a toast, navigate, or update local state. Forms validate lightly and submit through a fake promise. Use `useNavigate` to link between screens (routes are in `src/App.tsx`).

## Done means
`npx tsc -p .` passes with zero errors, and your pages render with no console errors.

## Shared mock stores (MedsNepal SRS additions)

- Reactive stores use `createStore` from `src/lib/mock/store.ts` (`get`, `update`, `use`). `update` works on a deep clone, so mutate the draft freely.
- `orderTracking.ts`: lab and pharmacy orders with hash-chained timelines (lab partner, pharmacy partner, provider review, patient view).
- `clinicalLists.ts`: problems, medications, allergies, immunisations, vitals, reconciliation, `drugSafetyCheck` and care plans. List edits queue to `offline.ts` while offline.
- `access.ts`: registrations awaiting nurse approval, consent register (`consentAllows`), break-the-glass sessions.
- `credentials.ts` (provider credentialing) and `apptOps.ts` (reminders, no-shows, waiting list).
- Partner roles are `lab` and `pharmacy` (`PARTNER_ROLES` in `hooks.tsx`); their home is `/app/partner`.
