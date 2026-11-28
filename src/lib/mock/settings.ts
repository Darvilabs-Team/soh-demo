// Settings & configuration hub — fake backend.
// Module-level state so every change persists for the session. Every save is
// diffed against the current value and recorded as a numbered config version;
// risky changes are held for a second administrator (four-eyes) instead of
// being applied.
import { sleep } from '../utils'

const now = Date.now()
const minsAgo = (m: number) => new Date(now - m * 60000).toISOString()
const hoursAgo = (h: number) => minsAgo(h * 60)
const daysAgo = (d: number) => minsAgo(d * 1440)
const daysAhead = (d: number) => new Date(now + d * 86400000).toISOString()
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T

export type Lang = 'en' | 'ne' | 'hi'
export const LANG_NAME: Record<Lang, string> = { en: 'English', ne: 'नेपाली', hi: 'हिन्दी' }

// ---------------------------------------------------------------------------
// Section state types
// ---------------------------------------------------------------------------
export interface Identity {
  sso: {
    enabled: boolean
    protocol: 'saml' | 'oidc'
    provider: 'azure' | 'okta' | 'google'
    idpEntityId: string
    idpSsoUrl: string
    oidcIssuer: string
    oidcClientId: string
    metadataFile: string
    metadataUploaded: string
    certSubject: string
    certExpiry: string
    enforce: boolean
    breakGlass: boolean
    jit: boolean
    attributes: { id: string; label: string; claim: string; required: boolean }[]
  }
  scim: { enabled: boolean; tokenLast4: string; tokenCreated: string; lastSync: string; lastSyncResult: string; deprovision: 'suspend' | 'delete'; groupMapping: boolean }
  mfa: { roles: { id: string; label: string; required: boolean; totp: boolean; passkey: boolean; sms: boolean }[]; smsFallback: boolean; rememberDays: number; stepUpForExports: boolean }
  password: { minLength: number; upper: boolean; lower: boolean; number: boolean; symbol: boolean; rotationDays: number; history: number; lockoutThreshold: number; lockoutMinutes: number; breachedCheck: boolean }
  sessions: { roles: { id: string; label: string; idleMinutes: number; absoluteHours: number }[]; sharedWorkstationMinutes: number; concurrent: number; concurrentAction: 'sign-out-oldest' | 'block-new' }
  network: { allowlistEnabled: boolean; adminOnly: boolean; cidrs: { id: string; cidr: string; label: string }[]; geoMode: 'off' | 'allow'; countries: string[] }
  devices: { id: string; user: string; device: string; location: string; lastSeen: string; trustedUntil: string }[]
}

export interface Privacy {
  retention: { id: string; label: string; years: number; legalMinYears: number; basis: string; action: 'archive' | 'anonymise' | 'delete' }[]
  recording: { allowed: boolean; defaultOn: boolean; bothPartiesConsent: boolean; announce: boolean; patientCanRequestCopy: boolean; watermark: boolean }
  consents: { id: string; name: string; purpose: string; version: string; updated: string; requiredFor: string; languages: Lang[]; reconsentOnChange: boolean; body: Record<Lang, string> }[]
  dsr: { slaDays: number; verifyIdentity: 'otp' | 'in-person' | 'otp-and-id'; autoExportFormat: 'fhir' | 'pdf' | 'both' }
  deid: { enabled: boolean; method: 'safe-harbor' | 'expert'; kAnonymity: number; dateShift: boolean; smallCell: number; freeTextScrub: boolean }
}

export interface Scheduling {
  booking: { minNoticeHours: number; maxAdvanceDays: number; sameDayCutoff: string; defaultSlotMin: number; bufferMin: number; doubleBooking: 'never' | 'overbook-limit' | 'provider-choice'; maxOverbookPerDay: number; patientReschedule: boolean; rescheduleLimit: number }
  cancellation: { freeWindowHours: number; lateFeePct: number; noShowFee: number; noShowAfterMin: number; blockAfterNoShows: number; waiveFollowUps: boolean }
  reminders: { id: string; hoursBefore: number; sms: boolean; email: boolean; whatsapp: boolean; push: boolean }[]
  waiting: { notifyProviderAfterMin: number; escalateAfterMin: number; escalateTo: string; earlyJoinMin: number; showQueuePosition: boolean }
  video: { maxParticipants: number; recordingDefault: boolean; fallback: 'audio-only' | 'low-res' | 'none'; minKbps: number; guestLinkHours: number; guestLobby: boolean; blurBackground: boolean }
  textSla: { id: string; label: string; firstResponseMin: number; resolveHours: number }[]
  afterHours: { start: string; end: string; routing: 'on-call' | 'nurse-line' | 'next-day'; autoReply: string; emergencyBanner: boolean }
}

export interface Clinical {
  defaultTemplates: { id: string; specialty: string; template: string }[]
  required: { id: string; label: string; on: boolean }[]
  cosign: { residents: boolean; windowHours: number; notes: boolean; prescriptions: boolean; discharge: boolean; escalateToHod: boolean }
  addendum: { lockAfterHours: number; requireReason: boolean; showOriginal: boolean; lateEntryHours: number }
  erx: { controlledReauth: boolean; maxDaysSupply: number; controlledMaxDays: number; interactions: 'block-severe' | 'warn-all' | 'warn-severe'; genericSubstitution: boolean; allergyHardStop: boolean }
  formulary: { source: string; hospitalOnly: boolean; lastSync: string }
  coding: { icd: string; procedure: string; suggestOnSign: boolean; requirePrimaryDx: boolean }
  labs: { source: string; ageSex: boolean; criticalCallback: boolean; criticalCallbackMin: number }
}

export interface AIControls {
  features: { id: string; label: string; description: string; audience: 'Clinician' | 'Patient' | 'Staff'; enabled: boolean; minConfidence: number; usage30d: number }[]
  humanReview: boolean
  noTraining: boolean
  phiRedaction: boolean
  languages: Lang[]
  channel: 'stable' | 'early-access'
  pinned: string
  disclaimers: Record<Lang, string>
  killSwitch: boolean
  promptRetentionDays: number
}

export interface Template { id: string; name: string; event: string; channels: ('sms' | 'email' | 'whatsapp' | 'push')[]; dltTemplateId: string; category: 'Transactional' | 'Service-implicit' | 'OTP'; body: Record<Lang, string>; updated: string }
export interface Comms {
  sms: { provider: string; senderId: string; ntaRef: string; dltEntityId: string; dltHeader: string; status: 'verified' | 'pending' }
  email: { provider: string; fromName: string; fromAddress: string; replyTo: string; dkim: boolean; spf: boolean; dmarc: string }
  whatsapp: { provider: string; number: string; wabaId: string; displayName: string; quality: 'High' | 'Medium' | 'Low'; tier: string }
  push: { fcm: boolean; apns: boolean; apnsExpiry: string }
  templates: Template[]
  quiet: { enabled: boolean; start: string; end: string; allowOtp: boolean; allowCritical: boolean }
  optOut: { keywords: string; confirmation: string; honourHours: number; transactionalExempt: boolean }
}

export interface Billing {
  invoice: { prefix: string; pattern: string; padding: number; nextSeq: number; resetEachFy: boolean; perLocation: boolean }
  fiscal: { calendar: 'shrawan-asar' | 'april-march' | 'jan-dec'; showBs: boolean }
  tax: { pan: string; vatRegistered: boolean; gstin: string; rates: { id: string; service: string; rate: number; exempt: boolean; note: string }[]; inclusive: boolean }
  rounding: { mode: 'none' | 'nearest-1' | 'nearest-0.5' | 'nearest-10'; level: 'line' | 'invoice' }
  refunds: { limits: { id: string; role: string; limit: number }[]; windowDays: number; creditNoteReason: boolean; originalMethodOnly: boolean }
  gateways: { id: string; name: string; region: 'Nepal' | 'India' | 'Global'; merchantId: string; mode: 'test' | 'live'; enabled: boolean; settlement: string; fee: string }[]
  settlement: { bank: string; accountName: string; accountLast4: string; branch: string; swift: string }
  recon: { schedule: 'hourly' | 'daily' | 'weekly'; time: string; tolerance: number; notify: string }
  payers: { id: string; name: string; type: 'Government' | 'Insurer' | 'TPA' | 'Corporate'; code: string; claimMode: 'Electronic' | 'Portal upload' | 'Paper'; active: boolean }[]
}

export interface Connector {
  id: string
  name: string
  category: 'Clinical systems' | 'Diagnostics' | 'Finance & ERP' | 'National health ID' | 'Payments' | 'Messaging' | 'Wearables & devices' | 'Calendar'
  vendor: string
  protocol: string
  enabled: boolean
  status: 'connected' | 'degraded' | 'error' | 'disabled'
  endpoint: string
  auth: 'OAuth 2.0 client credentials' | 'Mutual TLS' | 'API key' | 'Basic over TLS' | 'SFTP key pair' | 'OAuth 2.0 (user consent)'
  credentials: { label: string; value: string }[]
  schedule: 'Real-time' | 'Every 5 minutes' | 'Every 15 minutes' | 'Hourly' | 'Nightly 02:00'
  direction: 'Inbound' | 'Outbound' | 'Bidirectional'
  mapping: { id: string; source: string; target: string; transform: string }[]
  lastSync: string
  volume24h: number
  lastError: string
}
export interface Integrations { connectors: Connector[] }

export interface EscalationRule {
  id: string
  name: string
  enabled: boolean
  event: 'rpm-alert' | 'text-consult' | 'lab-critical' | 'waiting-room' | 'integration-failure'
  severity: 'critical' | 'high' | 'any'
  condition: 'not-acknowledged' | 'not-responded' | 'occurs'
  minutes: number
  department: string
  location: string
  shift: 'any' | 'day' | 'night' | 'weekend'
  steps: { id: string; afterMin: number; action: 'page' | 'call' | 'sms' | 'whatsapp' | 'email'; target: string }[]
  fired30d: number
}
export interface Escalation { rules: EscalationRule[]; ackRequiresNote: boolean; repeatUntilAck: boolean }

export interface Localisation {
  languages: Lang[]
  locations: { id: string; name: string; language: Lang; timezone: string }[]
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD' | 'D MMM YYYY'
  calendar: 'ad' | 'bs' | 'both'
  timeFormat: '12h' | '24h'
  numberFormat: 'south-asian' | 'international'
  currency: 'NPR' | 'INR'
  currencySymbol: 'Rs.' | 'रू' | 'NPR' | '₹'
  weekStart: 'sunday' | 'monday'
}

export interface Environment {
  banner: { enabled: boolean; tone: 'info' | 'warning' | 'critical'; message: string; start: string; end: string; audience: 'staff' | 'patients' | 'everyone' }
  sandboxAutoRefresh: 'never' | 'weekly' | 'monthly'
  maskPhiInSandbox: boolean
}

export interface SectionState {
  identity: Identity
  privacy: Privacy
  scheduling: Scheduling
  clinical: Clinical
  ai: AIControls
  comms: Comms
  billing: Billing
  integrations: Integrations
  escalation: Escalation
  localisation: Localisation
  environment: Environment
}
export type FormSection = keyof SectionState

// ---------------------------------------------------------------------------
// Seed state
// ---------------------------------------------------------------------------
const state: SectionState = {
  identity: {
    sso: {
      enabled: true, protocol: 'saml', provider: 'azure',
      idpEntityId: 'https://sts.windows.net/7c1f2a9e-4b1d-4e0a-9a51-3f2d8c6b0e14/',
      idpSsoUrl: 'https://login.microsoftonline.com/7c1f2a9e-4b1d-4e0a-9a51-3f2d8c6b0e14/saml2',
      oidcIssuer: 'https://login.microsoftonline.com/7c1f2a9e-4b1d-4e0a-9a51-3f2d8c6b0e14/v2.0',
      oidcClientId: 'b3e0d6f1-22a7-4c9e-8f14-6d0a5c2e9b71',
      metadataFile: 'FederationMetadata-AzureAD.xml', metadataUploaded: daysAgo(141),
      certSubject: 'CN=Microsoft Azure Federated SSO Certificate', certExpiry: daysAhead(38),
      enforce: true, breakGlass: true, jit: true,
      attributes: [
        { id: 'email', label: 'Email', claim: 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress', required: true },
        { id: 'given', label: 'First name', claim: 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/givenname', required: true },
        { id: 'family', label: 'Last name', claim: 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/surname', required: true },
        { id: 'empid', label: 'Employee ID', claim: 'employeeid', required: true },
        { id: 'dept', label: 'Department', claim: 'department', required: false },
        { id: 'groups', label: 'Role groups', claim: 'http://schemas.microsoft.com/ws/2008/06/identity/claims/groups', required: false },
        { id: 'nmc', label: 'Council registration no.', claim: 'extension_nmcRegNo', required: false },
      ],
    },
    scim: { enabled: true, tokenLast4: 'k9Qe', tokenCreated: daysAgo(203), lastSync: minsAgo(11), lastSyncResult: '2 created · 5 updated · 1 suspended', deprovision: 'suspend', groupMapping: true },
    mfa: {
      roles: [
        { id: 'admin', label: 'Administrators', required: true, totp: true, passkey: true, sms: false },
        { id: 'provider', label: 'Providers & residents', required: true, totp: true, passkey: true, sms: true },
        { id: 'nurse', label: 'Nursing & front desk', required: true, totp: true, passkey: true, sms: true },
        { id: 'finance', label: 'Finance & billing', required: true, totp: true, passkey: true, sms: false },
        { id: 'concierge', label: 'Care concierge', required: true, totp: true, passkey: false, sms: true },
        { id: 'patient', label: 'Patients & family', required: false, totp: true, passkey: true, sms: true },
      ],
      smsFallback: true, rememberDays: 14, stepUpForExports: true,
    },
    password: { minLength: 12, upper: true, lower: true, number: true, symbol: true, rotationDays: 180, history: 5, lockoutThreshold: 5, lockoutMinutes: 15, breachedCheck: true },
    sessions: {
      roles: [
        { id: 'admin', label: 'Administrators', idleMinutes: 15, absoluteHours: 10 },
        { id: 'provider', label: 'Providers (personal device)', idleMinutes: 30, absoluteHours: 12 },
        { id: 'shared', label: 'Clinicians on shared ward workstations', idleMinutes: 5, absoluteHours: 12 },
        { id: 'nurse', label: 'Nursing & front desk', idleMinutes: 15, absoluteHours: 12 },
        { id: 'patient', label: 'Patients & family (portal/app)', idleMinutes: 60, absoluteHours: 720 },
      ],
      sharedWorkstationMinutes: 5, concurrent: 3, concurrentAction: 'sign-out-oldest',
    },
    network: {
      allowlistEnabled: true, adminOnly: true,
      cidrs: [
        { id: 'c1', cidr: '103.69.124.0/24', label: 'Central Campus — WorldLink leased line' },
        { id: 'c2', cidr: '202.51.76.32/28', label: 'Heart Institute — NTC fibre' },
        { id: 'c3', cidr: '110.44.118.0/26', label: 'Lakeside Clinic — Vianet' },
        { id: 'c4', cidr: '10.20.0.0/16', label: 'Site-to-site VPN (internal)' },
      ],
      geoMode: 'allow', countries: ['NP', 'IN', 'AE', 'GB'],
    },
    devices: [
      { id: 'd1', user: 'Dr. Ananya Sharma', device: 'MacBook Pro · Chrome 131', location: 'Kathmandu, NP', lastSeen: minsAgo(4), trustedUntil: daysAhead(9) },
      { id: 'd2', user: 'Anil Basnet', device: 'ThinkPad T14 · Edge 131', location: 'Kathmandu, NP', lastSeen: minsAgo(1), trustedUntil: daysAhead(13) },
      { id: 'd3', user: 'Grace Thomas', device: 'Ward 4B workstation · Chrome 130', location: 'Kathmandu, NP', lastSeen: minsAgo(22), trustedUntil: daysAhead(2) },
      { id: 'd4', user: 'Prakash Adhikari', device: 'iPhone 15 · Safari', location: 'Pokhara, NP', lastSeen: hoursAgo(6), trustedUntil: daysAhead(11) },
      { id: 'd5', user: 'Dr. Rohan Mehta', device: 'Pixel 8 · Chrome', location: 'Delhi, IN', lastSeen: daysAgo(3), trustedUntil: daysAhead(4) },
    ],
  },
  privacy: {
    retention: [
      { id: 'clinical', label: 'Clinical notes & encounter records', years: 10, legalMinYears: 10, basis: 'Nepal Medical Council code of ethics; Public Health Service Regulation 2077', action: 'archive' },
      { id: 'imaging', label: 'Imaging & DICOM studies', years: 10, legalMinYears: 10, basis: 'Medical record (radiology) — same as clinical record', action: 'archive' },
      { id: 'recordings', label: 'Video consult recordings', years: 2, legalMinYears: 0, basis: 'Hospital policy — only kept with recording consent', action: 'delete' },
      { id: 'transcripts', label: 'AI scribe transcripts', years: 1, legalMinYears: 0, basis: 'Signed note is the legal record; transcript is working data', action: 'delete' },
      { id: 'chat', label: 'Text consults & patient messages', years: 5, legalMinYears: 5, basis: 'Forms part of the clinical record when clinical advice is given', action: 'archive' },
      { id: 'rpm', label: 'Remote monitoring device readings', years: 5, legalMinYears: 3, basis: 'Hospital policy; summarised into chart monthly', action: 'anonymise' },
      { id: 'audit', label: 'Audit & access logs', years: 7, legalMinYears: 6, basis: 'Electronic Transactions Act 2063; ISO 27001 A.8.15', action: 'archive' },
      { id: 'invoices', label: 'Invoices, receipts & credit notes', years: 7, legalMinYears: 6, basis: 'Income Tax Act 2058 s.81; VAT Act 2052', action: 'archive' },
    ],
    recording: { allowed: true, defaultOn: false, bothPartiesConsent: true, announce: true, patientCanRequestCopy: true, watermark: true },
    consents: [
      { id: 'telehealth', name: 'Telehealth consultation consent', purpose: 'Video and text consultations, limits of remote examination', version: 'v4.1', updated: daysAgo(64), requiredFor: 'First video or text consult', languages: ['en', 'ne', 'hi'], reconsentOnChange: false,
        body: { en: 'I agree to receive care by video and secure message. I understand a remote consultation has limits, that my clinician may ask me to visit in person, and that in an emergency I should call 102 or go to the nearest emergency department.', ne: 'म भिडियो र सुरक्षित सन्देश मार्फत उपचार लिन सहमत छु। टाढाबाट गरिने परामर्शका सीमाहरू छन्, चिकित्सकले मलाई अस्पतालमै आउन भन्न सक्नुहुन्छ, र आपतकालमा म १०२ मा फोन गर्नेछु वा नजिकको आकस्मिक कक्षमा जानेछु भन्ने मलाई थाहा छ।', hi: 'मैं वीडियो और सुरक्षित संदेश के माध्यम से उपचार प्राप्त करने के लिए सहमत हूँ। मैं समझता/समझती हूँ कि दूरस्थ परामर्श की सीमाएँ हैं और आपात स्थिति में मुझे नज़दीकी आपातकालीन विभाग जाना चाहिए।' } },
      { id: 'scribe', name: 'AI scribe consent', purpose: 'Ambient recording of the consultation to draft clinical notes', version: 'v2.3', updated: daysAgo(21), requiredFor: 'Each consult where AI scribe is used', languages: ['en', 'ne', 'hi'], reconsentOnChange: true,
        body: { en: 'With your permission, an AI assistant will listen to this consultation and draft a note for your doctor. Your doctor reviews and signs every note. Audio is deleted after the note is signed and is never used to train AI models. You can say no at any time without affecting your care.', ne: 'तपाईंको अनुमतिमा, एआई सहायकले यो परामर्श सुनेर तपाईंको चिकित्सकका लागि नोटको मस्यौदा तयार गर्नेछ। हरेक नोट चिकित्सकले जाँचेर हस्ताक्षर गर्नुहुन्छ। नोट हस्ताक्षर भएपछि अडियो मेटाइन्छ र एआई मोडेल तालिमका लागि कहिल्यै प्रयोग हुँदैन।', hi: 'आपकी अनुमति से, एक AI सहायक इस परामर्श को सुनकर आपके डॉक्टर के लिए नोट का मसौदा तैयार करेगा। हर नोट डॉक्टर द्वारा जाँचा और हस्ताक्षरित किया जाता है। ऑडियो कभी भी AI प्रशिक्षण के लिए उपयोग नहीं होता।' } },
      { id: 'sharing', name: 'Health record sharing consent', purpose: 'Sharing records via National Health ID with other facilities', version: 'v3.0', updated: daysAgo(180), requiredFor: 'Each outbound record share', languages: ['en', 'ne'], reconsentOnChange: false,
        body: { en: 'I allow {{hospital.name}} to share the records I select with the facility I choose, for the period shown. I can withdraw this permission at any time from my portal.', ne: 'मैले छानेका अभिलेखहरू, मैले रोजेको स्वास्थ्य संस्थासँग, देखाइएको अवधिसम्म साझा गर्न म {{hospital.name}} लाई अनुमति दिन्छु। म यो अनुमति कुनै पनि बेला पोर्टलबाट फिर्ता लिन सक्छु।', hi: '' } },
      { id: 'research', name: 'Research & registry participation', purpose: 'Use of de-identified data in IRC-approved studies', version: 'v1.2', updated: daysAgo(305), requiredFor: 'Optional — asked once at registration', languages: ['en'], reconsentOnChange: true,
        body: { en: 'I agree that my de-identified health information may be used for research approved by the {{hospital.name}} Institutional Review Committee. I will not be identified in any publication. Saying no does not change my care.', ne: '', hi: '' } },
    ],
    dsr: { slaDays: 30, verifyIdentity: 'otp-and-id', autoExportFormat: 'both' },
    deid: { enabled: true, method: 'safe-harbor', kAnonymity: 5, dateShift: true, smallCell: 11, freeTextScrub: true },
  },
  scheduling: {
    booking: { minNoticeHours: 2, maxAdvanceDays: 90, sameDayCutoff: '17:00', defaultSlotMin: 15, bufferMin: 5, doubleBooking: 'overbook-limit', maxOverbookPerDay: 2, patientReschedule: true, rescheduleLimit: 2 },
    cancellation: { freeWindowHours: 24, lateFeePct: 50, noShowFee: 500, noShowAfterMin: 15, blockAfterNoShows: 3, waiveFollowUps: true },
    reminders: [
      { id: 'r1', hoursBefore: 72, sms: false, email: true, whatsapp: true, push: false },
      { id: 'r2', hoursBefore: 24, sms: true, email: true, whatsapp: true, push: true },
      { id: 'r3', hoursBefore: 2, sms: true, email: false, whatsapp: false, push: true },
    ],
    waiting: { notifyProviderAfterMin: 5, escalateAfterMin: 15, escalateTo: 'Department coordinator', earlyJoinMin: 10, showQueuePosition: true },
    video: { maxParticipants: 6, recordingDefault: false, fallback: 'audio-only', minKbps: 350, guestLinkHours: 24, guestLobby: true, blurBackground: true },
    textSla: [
      { id: 'urgent', label: 'Urgent', firstResponseMin: 30, resolveHours: 4 },
      { id: 'priority', label: 'Priority', firstResponseMin: 120, resolveHours: 12 },
      { id: 'routine', label: 'Routine', firstResponseMin: 480, resolveHours: 48 },
      { id: 'admin', label: 'Administrative', firstResponseMin: 1440, resolveHours: 72 },
    ],
    afterHours: { start: '20:00', end: '08:00', routing: 'on-call', autoReply: 'Our clinicians reply between 8 am and 8 pm. Urgent messages are seen by the on-call doctor. In an emergency call 102 or visit the nearest emergency department.', emergencyBanner: true },
  },
  clinical: {
    defaultTemplates: [
      { id: 'cardio', specialty: 'Cardiology', template: 'Cardiology follow-up (HF)' },
      { id: 'endo', specialty: 'Endocrinology', template: 'Diabetes review' },
      { id: 'im', specialty: 'Internal Medicine', template: 'General SOAP' },
      { id: 'peds', specialty: 'Pediatrics', template: 'Paediatric well-child' },
      { id: 'derm', specialty: 'Dermatology', template: 'Dermatology lesion review' },
      { id: 'ortho', specialty: 'Orthopedics', template: 'Orthopaedic post-op' },
      { id: 'obgyn', specialty: 'Obstetrics & Gynecology', template: 'Antenatal visit' },
      { id: 'psych', specialty: 'Psychiatry', template: 'Psychiatric follow-up (restricted)' },
    ],
    required: [
      { id: 'cc', label: 'Chief complaint', on: true },
      { id: 'dx', label: 'At least one diagnosis (ICD-10)', on: true },
      { id: 'allergy', label: 'Allergies reviewed', on: true },
      { id: 'meds', label: 'Medication reconciliation', on: true },
      { id: 'vitals', label: 'Vitals (in-person visits)', on: true },
      { id: 'plan', label: 'Plan & follow-up interval', on: true },
      { id: 'consent', label: 'Consent captured (telehealth / scribe)', on: true },
      { id: 'edu', label: 'Patient education given', on: false },
    ],
    cosign: { residents: true, windowHours: 24, notes: true, prescriptions: true, discharge: true, escalateToHod: true },
    addendum: { lockAfterHours: 24, requireReason: true, showOriginal: true, lateEntryHours: 72 },
    erx: { controlledReauth: true, maxDaysSupply: 90, controlledMaxDays: 7, interactions: 'block-severe', genericSubstitution: true, allergyHardStop: true },
    formulary: { source: 'Nepal National List of Essential Medicines 2021 + hospital formulary', hospitalOnly: false, lastSync: daysAgo(2) },
    coding: { icd: 'ICD-10 (WHO 2019)', procedure: 'Health Insurance Board package codes', suggestOnSign: true, requirePrimaryDx: true },
    labs: { source: 'In-house LIS (age & sex specific)', ageSex: true, criticalCallback: true, criticalCallbackMin: 30 },
  },
  ai: {
    features: [
      { id: 'scribe', label: 'AI scribe', description: 'Drafts SOAP notes from consult audio', audience: 'Clinician', enabled: true, minConfidence: 0.7, usage30d: 3184 },
      { id: 'coding', label: 'Coding suggestions', description: 'Suggests ICD-10 and procedure codes on signing', audience: 'Clinician', enabled: true, minConfidence: 0.8, usage30d: 2741 },
      { id: 'reply', label: 'Reply drafting', description: 'Drafts replies to patient text consults', audience: 'Clinician', enabled: true, minConfidence: 0.75, usage30d: 1906 },
      { id: 'symptom', label: 'Symptom checker', description: 'Patient-facing triage guidance in the portal', audience: 'Patient', enabled: true, minConfidence: 0.85, usage30d: 4420 },
      { id: 'report', label: 'Smart report', description: 'Plain-language explanations of lab and imaging reports', audience: 'Patient', enabled: true, minConfidence: 0.85, usage30d: 2210 },
      { id: 'knowledge', label: 'Knowledge assistant', description: 'Answers staff questions from approved policies', audience: 'Staff', enabled: true, minConfidence: 0.7, usage30d: 1288 },
      { id: 'rpm', label: 'RPM anomaly detection', description: 'Flags unusual trends in monitored vitals', audience: 'Clinician', enabled: true, minConfidence: 0.8, usage30d: 9312 },
    ],
    humanReview: true, noTraining: true, phiRedaction: true,
    languages: ['en', 'ne', 'hi'], channel: 'stable', pinned: 'soh-clinical-2026.10',
    disclaimers: {
      en: 'This guidance is generated by AI and is not a diagnosis. A {{hospital.name}} clinician reviews clinical advice before it reaches you. In an emergency call 102 or go to the nearest emergency department.',
      ne: 'यो मार्गदर्शन एआईद्वारा तयार गरिएको हो र निदान होइन। {{hospital.name}} का चिकित्सकले तपाईंसम्म पुग्नु अघि सल्लाह जाँच्नुहुन्छ। आपतकालमा १०२ मा फोन गर्नुहोस्।',
      hi: 'यह मार्गदर्शन AI द्वारा तैयार किया गया है और निदान नहीं है। {{hospital.name}} के चिकित्सक सलाह की समीक्षा करते हैं। आपात स्थिति में 102 पर कॉल करें।',
    },
    killSwitch: false, promptRetentionDays: 30,
  },
  comms: {
    sms: { provider: 'Sparrow SMS (Nepal)', senderId: 'MERIDN', ntaRef: 'NTA/SMS/SR/2081/0418', dltEntityId: '1101583940000012345', dltHeader: 'MRDHSP', status: 'verified' },
    email: { provider: 'Amazon SES (ap-south-1)', fromName: 'Meridian Care', fromAddress: 'care@meridianhospital.health', replyTo: 'appointments@meridianhospital.health', dkim: true, spf: true, dmarc: 'p=quarantine' },
    whatsapp: { provider: 'Meta WhatsApp Cloud API', number: '+977 980-1234567', wabaId: '1029384756473829', displayName: 'Meridian Hospital', quality: 'High', tier: '10K conversations / 24h' },
    push: { fcm: true, apns: true, apnsExpiry: daysAhead(212) },
    templates: [
      { id: 'appt-confirm', name: 'Appointment confirmation', event: 'appointment.booked', channels: ['sms', 'email', 'whatsapp'], dltTemplateId: '1107172839405162738', category: 'Service-implicit', updated: daysAgo(12),
        body: { en: 'Hi {{patient.first_name}}, your {{appointment.type}} with {{provider.name}} is confirmed for {{appointment.date}} at {{appointment.time}}. Manage: {{link.manage}} — {{hospital.short}}', ne: 'नमस्ते {{patient.first_name}}, {{provider.name}} सँग तपाईंको {{appointment.type}} {{appointment.date}} {{appointment.time}} मा पक्का भयो। व्यवस्थापन: {{link.manage}} — {{hospital.short}}', hi: 'नमस्ते {{patient.first_name}}, {{provider.name}} के साथ आपकी {{appointment.type}} {{appointment.date}} को {{appointment.time}} बजे पक्की है। प्रबंधन: {{link.manage}} — {{hospital.short}}' } },
      { id: 'appt-reminder', name: 'Appointment reminder', event: 'appointment.reminder', channels: ['sms', 'whatsapp', 'push'], dltTemplateId: '1107172839405162741', category: 'Service-implicit', updated: daysAgo(12),
        body: { en: 'Reminder: {{appointment.type}} with {{provider.name}} {{appointment.relative}} at {{appointment.time}}. Join or reschedule: {{link.manage}}', ne: 'सम्झना: {{provider.name}} सँग {{appointment.type}} {{appointment.relative}} {{appointment.time}} मा। जोड्नुहोस् वा समय सार्नुहोस्: {{link.manage}}', hi: 'याद दिलाना: {{provider.name}} के साथ {{appointment.type}} {{appointment.relative}} {{appointment.time}} बजे। जुड़ें या समय बदलें: {{link.manage}}' } },
      { id: 'pay-link', name: 'Payment link', event: 'invoice.issued', channels: ['sms', 'email', 'whatsapp'], dltTemplateId: '1107172839405162755', category: 'Transactional', updated: daysAgo(40),
        body: { en: 'Invoice {{invoice.number}} for {{invoice.amount}} is ready. Pay securely with eSewa, Khalti, Fonepay or card: {{link.pay}}', ne: 'बिल {{invoice.number}} ({{invoice.amount}}) तयार छ। eSewa, Khalti, Fonepay वा कार्डबाट सुरक्षित भुक्तानी: {{link.pay}}', hi: 'चालान {{invoice.number}} ({{invoice.amount}}) तैयार है। सुरक्षित भुगतान करें: {{link.pay}}' } },
      { id: 'otp', name: 'One-time passcode', event: 'auth.otp', channels: ['sms', 'whatsapp'], dltTemplateId: '1107172839405162701', category: 'OTP', updated: daysAgo(95),
        body: { en: '{{otp.code}} is your {{hospital.short}} verification code. It expires in {{otp.minutes}} minutes. Never share this code.', ne: '{{otp.code}} तपाईंको {{hospital.short}} प्रमाणीकरण कोड हो। {{otp.minutes}} मिनेटमा म्याद सकिन्छ। कसैलाई नदिनुहोस्।', hi: '{{otp.code}} आपका {{hospital.short}} सत्यापन कोड है। यह {{otp.minutes}} मिनट में समाप्त होगा। इसे किसी से साझा न करें।' } },
      { id: 'report-ready', name: 'Report ready', event: 'report.released', channels: ['sms', 'email', 'push'], dltTemplateId: '1107172839405162763', category: 'Service-implicit', updated: daysAgo(33),
        body: { en: 'Hi {{patient.first_name}}, your {{report.name}} report is ready. View it securely in the {{hospital.short}} app: {{link.records}}', ne: 'नमस्ते {{patient.first_name}}, तपाईंको {{report.name}} रिपोर्ट तयार छ। {{hospital.short}} एपमा सुरक्षित रूपमा हेर्नुहोस्: {{link.records}}', hi: 'नमस्ते {{patient.first_name}}, आपकी {{report.name}} रिपोर्ट तैयार है। {{hospital.short}} ऐप में देखें: {{link.records}}' } },
      { id: 'rpm-alert', name: 'RPM alert to patient', event: 'rpm.alert.critical', channels: ['sms', 'push', 'whatsapp'], dltTemplateId: '1107172839405162789', category: 'Transactional', updated: daysAgo(7),
        body: { en: '{{hospital.short}} care team: your {{reading.type}} reading of {{reading.value}} is outside your safe range. A nurse will call you within 15 minutes. If you feel unwell, call 102.', ne: '{{hospital.short}} हेरचाह टोली: तपाईंको {{reading.type}} {{reading.value}} सुरक्षित दायराभन्दा बाहिर छ। १५ मिनेटभित्र नर्सले फोन गर्नुहुनेछ। अस्वस्थ लागेमा १०२ मा फोन गर्नुहोस्।', hi: '{{hospital.short}} केयर टीम: आपकी {{reading.type}} रीडिंग {{reading.value}} सुरक्षित सीमा से बाहर है। 15 मिनट में नर्स कॉल करेंगी। अस्वस्थ लगे तो 102 पर कॉल करें।' } },
    ],
    quiet: { enabled: true, start: '21:00', end: '07:00', allowOtp: true, allowCritical: true },
    optOut: { keywords: 'STOP, UNSUBSCRIBE, बन्द, रोक', confirmation: 'You will no longer receive reminders from {{hospital.short}}. Reply START to resubscribe. Clinical alerts continue.', honourHours: 24, transactionalExempt: true },
  },
  billing: {
    invoice: { prefix: 'MMH', pattern: '{PREFIX}-{LOC}/{FY}/{SEQ}', padding: 6, nextSeq: 18422, resetEachFy: true, perLocation: true },
    fiscal: { calendar: 'shrawan-asar', showBs: true },
    tax: {
      pan: '601234567', vatRegistered: true, gstin: '07AAKCM4821R1Z9',
      rates: [
        { id: 'consult', service: 'Consultations (in-person & telehealth)', rate: 0, exempt: true, note: 'Health services exempt — VAT Act 2052, Schedule 1' },
        { id: 'diag', service: 'Laboratory & imaging', rate: 0, exempt: true, note: 'Health services exempt' },
        { id: 'pharmacy', service: 'Pharmacy — medicines', rate: 0, exempt: true, note: 'Medicines exempt' },
        { id: 'devices', service: 'RPM device rental & accessories', rate: 13, exempt: false, note: 'Standard rate' },
        { id: 'cosmetic', service: 'Cosmetic dermatology', rate: 13, exempt: false, note: 'Not a medical necessity — standard rate' },
        { id: 'membership', service: 'Membership & wellness plans', rate: 13, exempt: false, note: 'Standard rate' },
      ],
      inclusive: false,
    },
    rounding: { mode: 'nearest-1', level: 'invoice' },
    refunds: {
      limits: [
        { id: 'desk', role: 'Front desk cashier', limit: 2000 },
        { id: 'supervisor', role: 'Billing supervisor', limit: 25000 },
        { id: 'finance', role: 'Finance manager', limit: 200000 },
        { id: 'cfo', role: 'Finance controller', limit: 1000000 },
      ],
      windowDays: 30, creditNoteReason: true, originalMethodOnly: true,
    },
    gateways: [
      { id: 'esewa', name: 'eSewa', region: 'Nepal', merchantId: 'EPAYMRD7741', mode: 'live', enabled: true, settlement: 'T+1', fee: '1.5%' },
      { id: 'khalti', name: 'Khalti', region: 'Nepal', merchantId: 'KHMRD-20448', mode: 'test', enabled: true, settlement: 'T+1', fee: '1.5%' },
      { id: 'fonepay', name: 'Fonepay QR', region: 'Nepal', merchantId: 'FP-2207-118834', mode: 'live', enabled: true, settlement: 'T+0', fee: '0.5%' },
      { id: 'cards', name: 'Cards — Visa, Mastercard, UnionPay', region: 'Global', merchantId: 'NABIL-ECOM-0093317', mode: 'live', enabled: true, settlement: 'T+2', fee: '2.25%' },
      { id: 'upi', name: 'UPI (India)', region: 'India', merchantId: 'meridian.health@axisbank', mode: 'test', enabled: false, settlement: 'T+1', fee: '0%' },
    ],
    settlement: { bank: 'Nabil Bank Ltd.', accountName: 'Meridian Healthcare Pvt. Ltd.', accountLast4: '0412', branch: 'Kamaladi, Kathmandu', swift: 'NARBNPKA' },
    recon: { schedule: 'daily', time: '06:00', tolerance: 1, notify: 'finance@meridianhospital.health' },
    payers: [
      { id: 'hib', name: 'Health Insurance Board (HIB) Nepal', type: 'Government', code: 'HIB-NP', claimMode: 'Electronic', active: true },
      { id: 'shikhar', name: 'Shikhar Insurance', type: 'Insurer', code: 'SHK-0112', claimMode: 'Portal upload', active: true },
      { id: 'nlg', name: 'NLG Insurance', type: 'Insurer', code: 'NLG-0207', claimMode: 'Portal upload', active: true },
      { id: 'sagarmatha', name: 'Sagarmatha Lumbini Insurance', type: 'Insurer', code: 'SLI-0088', claimMode: 'Paper', active: true },
      { id: 'mediassist', name: 'Medi Assist (TPA, India)', type: 'TPA', code: 'MAI-TPA-44', claimMode: 'Electronic', active: true },
      { id: 'pmjay', name: 'PM-JAY / Ayushman Bharat (NHA)', type: 'Government', code: 'NHA-PMJAY', claimMode: 'Electronic', active: false },
      { id: 'ntc', name: 'Nepal Telecom — staff medical scheme', type: 'Corporate', code: 'CORP-NTC', claimMode: 'Paper', active: true },
    ],
  },
  integrations: { connectors: [] },
  escalation: {
    rules: [
      { id: 'rule-rpm-crit', name: 'Critical RPM alert — cardiology', enabled: true, event: 'rpm-alert', severity: 'critical', condition: 'not-acknowledged', minutes: 15, department: 'Cardiology', location: 'All locations', shift: 'any',
        steps: [{ id: 's1', afterMin: 0, action: 'page', target: 'On-call cardiologist' }, { id: 's2', afterMin: 15, action: 'call', target: 'Head of department — Cardiology' }, { id: 's3', afterMin: 30, action: 'sms', target: 'Medical superintendent' }], fired30d: 14 },
      { id: 'rule-lab', name: 'Critical lab value not acknowledged', enabled: true, event: 'lab-critical', severity: 'critical', condition: 'not-acknowledged', minutes: 30, department: 'All departments', location: 'All locations', shift: 'any',
        steps: [{ id: 's1', afterMin: 0, action: 'page', target: 'Ordering clinician' }, { id: 's2', afterMin: 30, action: 'call', target: 'Duty medical officer' }], fired30d: 9 },
      { id: 'rule-text', name: 'Urgent text consult unanswered', enabled: true, event: 'text-consult', severity: 'high', condition: 'not-responded', minutes: 30, department: 'All departments', location: 'All locations', shift: 'any',
        steps: [{ id: 's1', afterMin: 0, action: 'whatsapp', target: 'Assigned provider' }, { id: 's2', afterMin: 20, action: 'page', target: 'Department coordinator' }], fired30d: 31 },
      { id: 'rule-night', name: 'Night shift — RPM high alerts', enabled: true, event: 'rpm-alert', severity: 'high', condition: 'not-acknowledged', minutes: 20, department: 'Cardiology', location: 'Heart Institute', shift: 'night',
        steps: [{ id: 's1', afterMin: 0, action: 'page', target: 'Night nurse in charge' }, { id: 's2', afterMin: 20, action: 'call', target: 'On-call cardiologist' }], fired30d: 6 },
      { id: 'rule-wait', name: 'Patient waiting in video lobby', enabled: true, event: 'waiting-room', severity: 'any', condition: 'occurs', minutes: 10, department: 'All departments', location: 'All locations', shift: 'day',
        steps: [{ id: 's1', afterMin: 0, action: 'sms', target: 'Assigned provider' }, { id: 's2', afterMin: 10, action: 'call', target: 'Department coordinator' }], fired30d: 48 },
      { id: 'rule-int', name: 'HL7 interface down', enabled: false, event: 'integration-failure', severity: 'any', condition: 'occurs', minutes: 5, department: 'IT', location: 'All locations', shift: 'any',
        steps: [{ id: 's1', afterMin: 0, action: 'email', target: 'Integration engineer on call' }, { id: 's2', afterMin: 15, action: 'call', target: 'IT service desk lead' }], fired30d: 0 },
    ],
    ackRequiresNote: true, repeatUntilAck: true,
  },
  localisation: {
    languages: ['en', 'ne', 'hi'],
    locations: [
      { id: 'loc1', name: 'Central Campus', language: 'en', timezone: 'Asia/Kathmandu (UTC+05:45)' },
      { id: 'loc2', name: 'Lakeside Clinic', language: 'ne', timezone: 'Asia/Kathmandu (UTC+05:45)' },
      { id: 'loc3', name: 'Heart Institute', language: 'en', timezone: 'Asia/Kathmandu (UTC+05:45)' },
      { id: 'loc4', name: 'Delhi Tele-clinic', language: 'hi', timezone: 'Asia/Kolkata (UTC+05:30)' },
    ],
    dateFormat: 'DD/MM/YYYY', calendar: 'both', timeFormat: '12h', numberFormat: 'south-asian', currency: 'NPR', currencySymbol: 'Rs.', weekStart: 'sunday',
  },
  environment: {
    banner: { enabled: false, tone: 'warning', message: 'Scheduled maintenance on Saturday 02:00–03:00 NPT. Video consults and the patient app will be briefly unavailable; the ward systems are not affected.', start: '2026-11-29T02:00', end: '2026-11-29T03:00', audience: 'everyone' },
    sandboxAutoRefresh: 'monthly', maskPhiInSandbox: true,
  },
}

state.integrations.connectors = [
  { id: 'his-adt', name: 'HIS — HL7 v2 ADT feed', category: 'Clinical systems', vendor: 'MedSys HIS 9.2', protocol: 'HL7 v2.5.1 over MLLP', enabled: true, status: 'connected', endpoint: 'mllp://10.20.4.18:2575', auth: 'Mutual TLS', direction: 'Bidirectional', schedule: 'Real-time',
    credentials: [{ label: 'Client certificate', value: 'soh-his-client-2026.pem · SHA256 4F:9A:22:…:C1' }, { label: 'Sending facility', value: 'MERIDIAN^CENTRAL' }],
    mapping: [{ id: 'm1', source: 'PID-3 (MRN)', target: 'patient.mrn', transform: 'Strip leading zeros' }, { id: 'm2', source: 'PID-5 (Name)', target: 'patient.name', transform: 'Family^Given' }, { id: 'm3', source: 'PV1-3 (Location)', target: 'encounter.location', transform: 'Ward code lookup' }, { id: 'm4', source: 'PV1-19 (Visit no.)', target: 'encounter.visit_id', transform: 'None' }],
    lastSync: minsAgo(0.3), volume24h: 18422, lastError: '' },
  { id: 'emr-fhir', name: 'EMR — FHIR R4', category: 'Clinical systems', vendor: 'MedSys EMR FHIR server', protocol: 'FHIR R4 (REST)', enabled: true, status: 'connected', endpoint: 'https://fhir.meridian.internal/r4', auth: 'OAuth 2.0 client credentials', direction: 'Bidirectional', schedule: 'Real-time',
    credentials: [{ label: 'Client ID', value: 'soh-console-prod' }, { label: 'Client secret', value: 'f8Kq2xV9mPz4Lr7tYw1Bn6Hc3Dj0Se5G' }],
    mapping: [{ id: 'm1', source: 'Encounter', target: 'encounter', transform: 'US Core → NP profile' }, { id: 'm2', source: 'Observation (vital-signs)', target: 'vitals', transform: 'LOINC passthrough' }, { id: 'm3', source: 'DocumentReference', target: 'signed_note', transform: 'PDF/A + C-CDA' }],
    lastSync: minsAgo(1), volume24h: 9310, lastError: '' },
  { id: 'lis', name: 'LIS — laboratory results', category: 'Diagnostics', vendor: 'LabTrack LIS', protocol: 'HL7 v2.5.1 ORU/ORM', enabled: true, status: 'connected', endpoint: 'mllp://10.20.6.11:6661', auth: 'Mutual TLS', direction: 'Bidirectional', schedule: 'Real-time',
    credentials: [{ label: 'Client certificate', value: 'soh-lis-client.pem · SHA256 81:0C:EE:…:92' }],
    mapping: [{ id: 'm1', source: 'OBX-3 (Test code)', target: 'result.loinc', transform: 'Local → LOINC map v14' }, { id: 'm2', source: 'OBX-7 (Ref range)', target: 'result.range', transform: 'None' }, { id: 'm3', source: 'OBX-8 (Abnormal flag)', target: 'result.flag', transform: 'HH/LL → critical' }],
    lastSync: minsAgo(2), volume24h: 6120, lastError: '' },
  { id: 'pacs', name: 'RIS / PACS — imaging', category: 'Diagnostics', vendor: 'OrthoView PACS', protocol: 'DICOMweb (WADO-RS, QIDO-RS)', enabled: true, status: 'degraded', endpoint: 'https://pacs.meridian.internal/dicom-web', auth: 'OAuth 2.0 client credentials', direction: 'Inbound', schedule: 'Every 5 minutes',
    credentials: [{ label: 'Client ID', value: 'soh-viewer' }, { label: 'Client secret', value: 'Qm4vT8yR2nB6kW1zX9cJ5hL3pD7sF0gA' }, { label: 'AE title', value: 'SOHVIEW' }],
    mapping: [{ id: 'm1', source: '(0010,0020) Patient ID', target: 'patient.mrn', transform: 'None' }, { id: 'm2', source: '(0008,0060) Modality', target: 'study.modality', transform: 'None' }, { id: 'm3', source: '(0008,1030) Study description', target: 'study.title', transform: 'Title case' }],
    lastSync: minsAgo(7), volume24h: 412, lastError: 'QIDO-RS query timed out after 30 s (3 of last 50 polls). PACS archive under nightly compaction load.' },
  { id: 'tally', name: 'Tally Prime — accounting', category: 'Finance & ERP', vendor: 'Tally Solutions', protocol: 'Tally XML over HTTP', enabled: true, status: 'connected', endpoint: 'http://10.20.9.40:9000', auth: 'Basic over TLS', direction: 'Outbound', schedule: 'Nightly 02:00',
    credentials: [{ label: 'Company', value: 'Meridian Healthcare Pvt. Ltd. (FY 2083/84)' }, { label: 'Password', value: 'T@lly-Mrd#2083' }],
    mapping: [{ id: 'm1', source: 'invoice.total', target: 'Sales voucher', transform: 'Ledger by service line' }, { id: 'm2', source: 'payment.gateway', target: 'Receipt voucher', transform: 'Bank ledger per gateway' }, { id: 'm3', source: 'credit_note', target: 'Credit note voucher', transform: 'None' }],
    lastSync: hoursAgo(7), volume24h: 1288, lastError: '' },
  { id: 'sap', name: 'SAP S/4HANA — group finance', category: 'Finance & ERP', vendor: 'SAP', protocol: 'OData v4', enabled: false, status: 'disabled', endpoint: 'https://s4.meridiangroup.com/sap/opu/odata4/', auth: 'OAuth 2.0 client credentials', direction: 'Outbound', schedule: 'Hourly',
    credentials: [{ label: 'Client ID', value: 'SOH_FI_INT' }, { label: 'Client secret', value: 'S4p-9vNc2Lw8Rk5Tq1Mz7Xb3' }],
    mapping: [{ id: 'm1', source: 'invoice', target: 'Journal entry (FB50)', transform: 'Company code 1100' }, { id: 'm2', source: 'cost_centre', target: 'KOSTL', transform: 'Department lookup' }],
    lastSync: daysAgo(45), volume24h: 0, lastError: '' },
  { id: 'nhid', name: 'National Health ID gateway (Nepal)', category: 'National health ID', vendor: 'MoHP Health ID exchange', protocol: 'FHIR R4 + consent artefacts', enabled: true, status: 'connected', endpoint: 'https://hie.mohp.gov.np/gateway/v1', auth: 'Mutual TLS', direction: 'Bidirectional', schedule: 'Real-time',
    credentials: [{ label: 'Facility ID', value: 'HFR-NP-3-27-00418' }, { label: 'Client certificate', value: 'mohp-hie-meridian.pem · SHA256 2B:71:…:0E' }],
    mapping: [{ id: 'm1', source: 'Consent artefact', target: 'consent.share', transform: 'None' }, { id: 'm2', source: 'Bundle (document)', target: 'records.shared', transform: 'NP core profile' }],
    lastSync: minsAgo(3), volume24h: 214, lastError: '' },
  { id: 'abdm', name: 'ABDM gateway (India)', category: 'National health ID', vendor: 'National Health Authority', protocol: 'ABDM HIP/HIU APIs v3', enabled: true, status: 'error', endpoint: 'https://live.abdm.gov.in/gateway/v3', auth: 'OAuth 2.0 client credentials', direction: 'Bidirectional', schedule: 'Real-time',
    credentials: [{ label: 'Client ID', value: 'SBX_00418_MERIDIAN' }, { label: 'Client secret', value: 'a1B2c3D4e5F6g7H8i9J0kLmNoPqRsT' }, { label: 'HIP ID', value: 'IN0710004182' }],
    mapping: [{ id: 'm1', source: 'ABHA number', target: 'patient.health_id', transform: 'Format 14-digit' }, { id: 'm2', source: 'Care context', target: 'encounter', transform: 'None' }],
    lastSync: hoursAgo(5), volume24h: 0, lastError: '401 Unauthorized from /v3/sessions — client secret rotated by NHA on 22 Nov; update the secret from the ABDM partner portal.' },
  { id: 'esewa', name: 'eSewa', category: 'Payments', vendor: 'eSewa', protocol: 'ePay v2 (REST, HMAC-SHA256)', enabled: true, status: 'connected', endpoint: 'https://epay.esewa.com.np/api/epay/main/v2', auth: 'API key', direction: 'Bidirectional', schedule: 'Real-time',
    credentials: [{ label: 'Merchant code', value: 'EPAYMRD7741' }, { label: 'Secret key', value: '8gBm/:&EnhH.1/q' }],
    mapping: [{ id: 'm1', source: 'transaction_uuid', target: 'payment.reference', transform: 'None' }, { id: 'm2', source: 'total_amount', target: 'payment.amount', transform: 'Paisa → rupees' }],
    lastSync: minsAgo(1), volume24h: 742, lastError: '' },
  { id: 'khalti', name: 'Khalti', category: 'Payments', vendor: 'Khalti', protocol: 'KPG-2 (REST)', enabled: true, status: 'connected', endpoint: 'https://dev.khalti.com/api/v2', auth: 'API key', direction: 'Bidirectional', schedule: 'Real-time',
    credentials: [{ label: 'Live secret key', value: 'live_secret_key_68791341fdd94846a146f0457ff7b455' }],
    mapping: [{ id: 'm1', source: 'pidx', target: 'payment.reference', transform: 'None' }],
    lastSync: minsAgo(4), volume24h: 18, lastError: '' },
  { id: 'sparrow', name: 'Sparrow SMS', category: 'Messaging', vendor: 'Sparrow SMS', protocol: 'REST v2', enabled: true, status: 'connected', endpoint: 'https://api.sparrowsms.com/v2/sms/', auth: 'API key', direction: 'Outbound', schedule: 'Real-time',
    credentials: [{ label: 'Token', value: 'v2_8Hn3Kp0QwE7rT5yU1iO9pA4sD6fG2hJ' }, { label: 'Sender ID', value: 'MERIDN' }],
    mapping: [{ id: 'm1', source: 'template.body', target: 'text', transform: 'Render + GSM-7/UCS-2 detect' }],
    lastSync: minsAgo(0.5), volume24h: 5310, lastError: '' },
  { id: 'whatsapp', name: 'WhatsApp Business', category: 'Messaging', vendor: 'Meta Cloud API', protocol: 'Graph API v21.0', enabled: true, status: 'connected', endpoint: 'https://graph.facebook.com/v21.0/1029384756473829', auth: 'API key', direction: 'Bidirectional', schedule: 'Real-time',
    credentials: [{ label: 'System user token', value: 'EAAG7hQ2xZBkMBO4kZC9vR1yP8sT3uW6nL0aD5eF' }, { label: 'Webhook verify token', value: 'mrd-wh-verify-7731' }],
    mapping: [{ id: 'm1', source: 'template.name', target: 'template', transform: 'Approved template lookup' }, { id: 'm2', source: 'messages[].from', target: 'conversation.patient', transform: 'E.164 match' }],
    lastSync: minsAgo(0.2), volume24h: 3984, lastError: '' },
  { id: 'apple-health', name: 'Apple Health', category: 'Wearables & devices', vendor: 'Apple HealthKit (via patient app)', protocol: 'HealthKit on-device sync', enabled: true, status: 'connected', endpoint: 'Patient app (iOS) → https://ingest.soh.health/v1/healthkit', auth: 'OAuth 2.0 (user consent)', direction: 'Inbound', schedule: 'Every 15 minutes',
    credentials: [{ label: 'App bundle', value: 'health.meridian.patient' }],
    mapping: [{ id: 'm1', source: 'HKQuantityTypeIdentifierHeartRate', target: 'vitals.hr', transform: 'bpm' }, { id: 'm2', source: 'HKQuantityTypeIdentifierBloodPressureSystolic', target: 'vitals.sbp', transform: 'mmHg' }, { id: 'm3', source: 'HKQuantityTypeIdentifierBodyMass', target: 'vitals.weight', transform: 'kg' }],
    lastSync: minsAgo(6), volume24h: 22814, lastError: '' },
  { id: 'health-connect', name: 'Google Health Connect', category: 'Wearables & devices', vendor: 'Google (via patient app)', protocol: 'Health Connect API', enabled: true, status: 'connected', endpoint: 'Patient app (Android) → https://ingest.soh.health/v1/healthconnect', auth: 'OAuth 2.0 (user consent)', direction: 'Inbound', schedule: 'Every 15 minutes',
    credentials: [{ label: 'Package', value: 'health.meridian.patient' }],
    mapping: [{ id: 'm1', source: 'HeartRateRecord', target: 'vitals.hr', transform: 'bpm' }, { id: 'm2', source: 'BloodPressureRecord', target: 'vitals.bp', transform: 'mmHg' }],
    lastSync: minsAgo(9), volume24h: 31207, lastError: '' },
  { id: 'omron', name: 'Omron Connect', category: 'Wearables & devices', vendor: 'Omron Healthcare', protocol: 'Omron Connect cloud API', enabled: true, status: 'connected', endpoint: 'https://api.omronconnect.com/v2', auth: 'OAuth 2.0 client credentials', direction: 'Inbound', schedule: 'Every 5 minutes',
    credentials: [{ label: 'Client ID', value: 'meridian-rpm' }, { label: 'Client secret', value: 'om-7Hc2Vx9Lp4Qz8Rt1Ws6Ny3' }],
    mapping: [{ id: 'm1', source: 'bloodPressure.systolic', target: 'vitals.sbp', transform: 'mmHg' }, { id: 'm2', source: 'bloodPressure.irregularHeartbeat', target: 'vitals.ihb_flag', transform: 'Boolean' }],
    lastSync: minsAgo(3), volume24h: 1840, lastError: '' },
  { id: 'dexcom', name: 'Dexcom CGM', category: 'Wearables & devices', vendor: 'Dexcom', protocol: 'Dexcom API v3', enabled: true, status: 'connected', endpoint: 'https://api.dexcom.com/v3', auth: 'OAuth 2.0 (user consent)', direction: 'Inbound', schedule: 'Every 5 minutes',
    credentials: [{ label: 'Client ID', value: 'mrd-cgm-prod' }, { label: 'Client secret', value: 'dx-3Kq9Wm2Vn7Bz5Lc8Rt1Y' }],
    mapping: [{ id: 'm1', source: 'egvs.value', target: 'vitals.glucose', transform: 'mg/dL → mmol/L' }, { id: 'm2', source: 'egvs.trend', target: 'vitals.glucose_trend', transform: 'Arrow map' }],
    lastSync: minsAgo(4), volume24h: 6912, lastError: '' },
  { id: 'gcal', name: 'Google Calendar', category: 'Calendar', vendor: 'Google Workspace', protocol: 'Calendar API v3', enabled: true, status: 'connected', endpoint: 'https://www.googleapis.com/calendar/v3', auth: 'OAuth 2.0 client credentials', direction: 'Outbound', schedule: 'Real-time',
    credentials: [{ label: 'Service account', value: 'soh-calendar@meridian-prod.iam.gserviceaccount.com' }, { label: 'Private key ID', value: '9f2c1e7a4b8d0f3e6a5c2b1d8e7f4a3c' }],
    mapping: [{ id: 'm1', source: 'appointment', target: 'event (busy, no PHI)', transform: 'Title: "Clinic — booked"' }],
    lastSync: minsAgo(2), volume24h: 611, lastError: '' },
  { id: 'mscal', name: 'Microsoft 365 Calendar', category: 'Calendar', vendor: 'Microsoft Graph', protocol: 'Graph API v1.0', enabled: false, status: 'disabled', endpoint: 'https://graph.microsoft.com/v1.0', auth: 'OAuth 2.0 client credentials', direction: 'Outbound', schedule: 'Real-time',
    credentials: [{ label: 'Tenant ID', value: '7c1f2a9e-4b1d-4e0a-9a51-3f2d8c6b0e14' }, { label: 'Client secret', value: 'Ms~8Q.vT2kW9zR4nL7pX1cB5' }],
    mapping: [{ id: 'm1', source: 'appointment', target: 'event (busy, no PHI)', transform: 'Title: "Clinic — booked"' }],
    lastSync: daysAgo(120), volume24h: 0, lastError: '' },
]

// ---------------------------------------------------------------------------
// Path helpers — "a.b[id].c"
// ---------------------------------------------------------------------------
type Seg = { key: string } | { id: string }
function parsePath(p: string): Seg[] {
  const out: Seg[] = []
  const re = /([^.[\]]+)|\[([^\]]+)\]/g
  let m: RegExpExecArray | null
  while ((m = re.exec(p))) out.push(m[1] !== undefined ? { key: m[1] } : { id: m[2] })
  return out
}
type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isIdArray = (v: unknown): v is Obj[] => Array.isArray(v) && v.length > 0 && v.every((x) => isObj(x) && typeof x.id === 'string')

export function getPath(root: unknown, path: string): unknown {
  let cur: unknown = root
  for (const s of parsePath(path)) {
    if ('key' in s) cur = isObj(cur) ? cur[s.key] : undefined
    else cur = Array.isArray(cur) ? cur.find((x) => isObj(x) && x.id === s.id) : undefined
    if (cur === undefined) return undefined
  }
  return cur
}
function setPath(root: unknown, path: string, value: unknown): boolean {
  const segs = parsePath(path)
  let cur: unknown = root
  for (let i = 0; i < segs.length - 1; i++) {
    const s = segs[i]
    if ('key' in s) cur = isObj(cur) ? cur[s.key] : undefined
    else cur = Array.isArray(cur) ? cur.find((x) => isObj(x) && x.id === s.id) : undefined
    if (cur === undefined) return false
  }
  const last = segs[segs.length - 1]
  if ('key' in last && isObj(cur)) { cur[last.key] = clone(value); return true }
  return false
}

// ---------------------------------------------------------------------------
// Diff
// ---------------------------------------------------------------------------
export interface Change { path: string; label: string; before: unknown; after: unknown }
const humanize = (k: string) => k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase()).replace(/\b(Sso|Scim|Mfa|Ai|Phi|Otp|Sms|Cidr|Fy|Dlt|Nta|Icd|Rpm|Sla|Dsr|Erx|Hod|Kbps)\b/g, (w) => w.toUpperCase())

function flatten(v: unknown, path: string, label: string, out: Map<string, { label: string; value: unknown }>) {
  if (isObj(v)) {
    for (const k of Object.keys(v)) flatten(v[k], path ? `${path}.${k}` : k, label ? `${label} › ${humanize(k)}` : humanize(k), out)
  } else if (isIdArray(v)) {
    for (const item of v) {
      const name = String(item.label ?? item.name ?? item.role ?? item.service ?? item.specialty ?? item.cidr ?? item.target ?? (typeof item.hoursBefore === 'number' ? `${item.hoursBefore} h before` : item.id))
      const p = `${path}[${item.id as string}]`
      const l = `${label} › ${name}`
      out.set(p, { label: l, value: item })
      for (const k of Object.keys(item)) if (k !== 'id') flatten(item[k], `${p}.${k}`, `${l} › ${humanize(k)}`, out)
    }
  } else out.set(path, { label, value: v })
}

export function diffValues(a: unknown, b: unknown): Change[] {
  const fa = new Map<string, { label: string; value: unknown }>()
  const fb = new Map<string, { label: string; value: unknown }>()
  flatten(a, '', '', fa)
  flatten(b, '', '', fb)
  const out: Change[] = []
  const keys = new Set([...fa.keys(), ...fb.keys()])
  for (const k of keys) {
    const x = fa.get(k), y = fb.get(k)
    // Whole-item entries are only reported when the item was added or removed.
    if (k.endsWith(']') && x && y) continue
    if (x && y && JSON.stringify(x.value) === JSON.stringify(y.value)) continue
    // Skip leaf fields of an added/removed item — the item itself is reported.
    if (!x || !y) {
      const parent = k.slice(0, k.lastIndexOf(']') + 1)
      if (parent && parent !== k && (!fa.has(parent) || !fb.has(parent))) continue
    }
    const lbl = (y ?? x)!.label
    out.push({ path: k, label: k.endsWith(']') ? `${lbl} (${!x ? 'added' : 'removed'})` : lbl, before: x?.value, after: y?.value })
  }
  return out
}

export function fmtValue(v: unknown): string {
  if (v === undefined || v === null || v === '') return '—'
  if (typeof v === 'boolean') return v ? 'On' : 'Off'
  if (Array.isArray(v)) return v.length ? v.map((x) => (isObj(x) ? String(x.label ?? x.name ?? x.id) : String(x))).join(', ') : 'None'
  if (isObj(v)) return String(v.label ?? v.name ?? v.role ?? v.service ?? v.cidr ?? v.id ?? JSON.stringify(v))
  return String(v)
}

// ---------------------------------------------------------------------------
// Four-eyes rules
// ---------------------------------------------------------------------------
export function approvalReason(section: FormSection, c: Change): string | null {
  const p = c.path
  const num = (x: unknown) => (typeof x === 'number' ? x : NaN)
  if (section === 'identity') {
    if (/^mfa\.roles\[[^\]]+\]\.required$/.test(p) && c.before === true && c.after === false) return 'Disables MFA for a role'
    if (p === 'sso.enabled' && c.after === false) return 'Turns off single sign-on'
    if (p === 'sso.enforce' && c.after === false) return 'Stops enforcing SSO'
    if (p === 'password.minLength' && num(c.after) < num(c.before)) return 'Weakens password length'
    if (p === 'network.allowlistEnabled' && c.after === false) return 'Removes IP allowlist'
  }
  if (section === 'privacy') {
    if (p.startsWith('retention')) return 'Changes data retention'
    if (p === 'deid.enabled' && c.after === false) return 'Disables de-identification'
    if (p === 'recording.defaultOn' && c.after === true) return 'Records consults by default'
  }
  if (section === 'clinical' && p === 'erx.controlledReauth' && c.after === false) return 'Removes controlled-drug re-authentication'
  if (section === 'ai') {
    if (/minConfidence$/.test(p) && num(c.after) < num(c.before)) return 'Lowers an AI confidence threshold'
    if (p === 'phiRedaction' && c.after === false) return 'Disables PHI redaction'
  }
  if (section === 'billing') {
    if (/^gateways\[[^\]]+\]\.mode$/.test(p) && c.after === 'live') return 'Switches a gateway to live money'
    if (/^refunds\.limits\[[^\]]+\]\.limit$/.test(p) && num(c.after) > num(c.before)) return 'Raises a refund approval limit'
    if (p.startsWith('settlement.')) return 'Changes the settlement bank account'
  }
  return null
}

// ---------------------------------------------------------------------------
// Versions
// ---------------------------------------------------------------------------
export type VersionStatus = 'applied' | 'pending' | 'rejected' | 'withdrawn'
export interface Version {
  id: string
  number: number
  section: FormSection
  author: string
  authorRole: string
  at: string
  reason: string
  changes: Change[]
  status: VersionStatus
  approval?: { reasons: string[]; approver?: string; decidedAt?: string; note?: string }
  revertOf?: number
  snapshotBefore: unknown
  snapshotAfter: unknown
  environment: 'production' | 'sandbox'
}

export const ADMINS: Record<string, string> = {
  'Anil Basnet': 'Practice Administrator',
  'Sabina Rai': 'Information Security Officer',
  'Dr. Bikash Thapa': 'Chief Medical Information Officer',
  'Prakash Adhikari': 'Finance Controller',
  'Nisha Gurung': 'Integration Engineer',
  'Rohan Shrestha': 'Second Option Health — Hospital onboarding',
}

type Seed = { section: FormSection; author: string; ago: number; reason: string; changes: [string, string, unknown, unknown][]; status?: VersionStatus; approver?: string; reasons?: string[] }
// Newest first. `changes`: [path, label, before, after]; "after" matches current state.
const SEED: Seed[] = [
  { section: 'billing', author: 'Anil Basnet', ago: 0.6 * 24, reason: 'Khalti go-live after successful UAT with finance (ticket FIN-2291).', status: 'pending', reasons: ['Switches a gateway to live money'],
    changes: [['gateways[khalti].mode', 'Gateways › Khalti › Mode', 'test', 'live']] },
  { section: 'privacy', author: 'Sabina Rai', ago: 1.1 * 24, reason: 'Storage review: recordings are rarely requested after 12 months; aligning with ISO 27701 data minimisation.', status: 'pending', reasons: ['Changes data retention'],
    changes: [['retention[recordings].years', 'Retention › Video consult recordings › Years', 2, 1]] },
  { section: 'ai', author: 'Dr. Bikash Thapa', ago: 2 * 24, reason: 'AI governance committee minute 14/2083: tighten patient-facing symptom checker after October audit.', approver: 'Sabina Rai',
    changes: [['features[symptom].minConfidence', 'Features › Symptom checker › Min confidence', 0.8, 0.85]] },
  { section: 'integrations', author: 'Nisha Gurung', ago: 3 * 24, reason: 'PACS vendor asked for 5-minute polling during archive migration.',
    changes: [['connectors[pacs].schedule', 'Connectors › RIS / PACS — imaging › Schedule', 'Real-time', 'Every 5 minutes']] },
  { section: 'identity', author: 'Sabina Rai', ago: 4 * 24, reason: 'Internal audit finding IA-07: ward workstations left logged in. Shorter idle timeout for shared devices.',
    changes: [['sessions.roles[shared].idleMinutes', 'Sessions › Clinicians on shared ward workstations › Idle minutes', 10, 5], ['sessions.sharedWorkstationMinutes', 'Sessions › Shared workstation minutes', 10, 5]] },
  { section: 'scheduling', author: 'Anil Basnet', ago: 6 * 24, reason: 'No-show rate in cardiology OPD at 11%; adding a 2-hour push reminder.',
    changes: [['reminders[r3].push', 'Reminders › 2 h before › Push', false, true]] },
  { section: 'billing', author: 'Prakash Adhikari', ago: 8 * 24, reason: 'New fiscal year invoice series per IRD guidance; location code added for branch-wise reporting.',
    changes: [['invoice.pattern', 'Invoice › Pattern', '{PREFIX}/{FY}/{SEQ}', '{PREFIX}-{LOC}/{FY}/{SEQ}'], ['invoice.perLocation', 'Invoice › Per location', false, true]] },
  { section: 'comms', author: 'Anil Basnet', ago: 9 * 24, reason: 'Patients complained about 9 pm reminders. Quiet hours start earlier.',
    changes: [['quiet.start', 'Quiet › Start', '22:00', '21:00']] },
  { section: 'clinical', author: 'Dr. Bikash Thapa', ago: 11 * 24, reason: 'Medical records committee: consent must be captured before signing any telehealth note.',
    changes: [['required[consent].on', 'Required › Consent captured (telehealth / scribe) › On', false, true]] },
  { section: 'escalation', author: 'Dr. Bikash Thapa', ago: 13 * 24, reason: 'Cardiology HoD requested a third step to the medical superintendent.',
    changes: [['rules[rule-rpm-crit].minutes', 'Rules › Critical RPM alert — cardiology › Minutes', 20, 15]] },
  { section: 'identity', author: 'Sabina Rai', ago: 16 * 24, reason: 'Passkeys rolled out to all administrators after pilot.',
    changes: [['mfa.roles[admin].passkey', 'MFA › Administrators › Passkey', false, true], ['mfa.roles[admin].sms', 'MFA › Administrators › SMS', true, false]], approver: 'Anil Basnet', reasons: [] },
  { section: 'localisation', author: 'Anil Basnet', ago: 19 * 24, reason: 'Delhi tele-clinic opening; Hindi as default there.',
    changes: [['calendar', 'Calendar', 'ad', 'both']] },
  { section: 'ai', author: 'Dr. Bikash Thapa', ago: 22 * 24, reason: 'Hindi scribe validated on 120 consults (WER 7.8%). Enabling for Delhi tele-clinic.',
    changes: [['languages', 'Languages', ['en', 'ne'], ['en', 'ne', 'hi']]] },
  { section: 'privacy', author: 'Sabina Rai', ago: 26 * 24, reason: 'Legal review: audit log retention raised to 7 years to exceed the 6-year statutory minimum.', approver: 'Anil Basnet', reasons: ['Changes data retention'],
    changes: [['retention[audit].years', 'Retention › Audit & access logs › Years', 6, 7]] },
  { section: 'billing', author: 'Prakash Adhikari', ago: 30 * 24, reason: 'Board approved higher refund limit for billing supervisors (BOD 2083/07).', approver: 'Anil Basnet', reasons: ['Raises a refund approval limit'],
    changes: [['refunds.limits[supervisor].limit', 'Refunds › Billing supervisor › Limit', 15000, 25000]] },
  { section: 'scheduling', author: 'Anil Basnet', ago: 34 * 24, reason: 'Guest specialists need a full day to join second-opinion calls.',
    changes: [['video.guestLinkHours', 'Video › Guest link hours', 4, 24]] },
  { section: 'identity', author: 'Sabina Rai', ago: 41 * 24, reason: 'Reduce minimum password length to 10 to cut helpdesk resets from ward tablets.', status: 'rejected', approver: 'Dr. Bikash Thapa',
    changes: [['password.minLength', 'Password › Min length', 12, 10]], reasons: ['Weakens password length'] },
  { section: 'integrations', author: 'Nisha Gurung', ago: 47 * 24, reason: 'Group finance moving to SAP next quarter — pausing until cut-over.',
    changes: [['connectors[sap].enabled', 'Connectors › SAP S/4HANA — group finance › Enabled', true, false]] },
  { section: 'comms', author: 'Anil Basnet', ago: 55 * 24, reason: 'DLT header approved by TRAI for India tele-clinic messages.',
    changes: [['sms.dltHeader', 'SMS › DLT header', '', 'MRDHSP']] },
  { section: 'environment', author: 'Rohan Shrestha', ago: 62 * 24, reason: 'Sandbox should never contain real patient identifiers.',
    changes: [['maskPhiInSandbox', 'Mask PHI in sandbox', false, true]] },
  { section: 'clinical', author: 'Dr. Bikash Thapa', ago: 70 * 24, reason: 'Pharmacy & therapeutics committee: narcotics limited to 7 days per prescription.',
    changes: [['erx.controlledMaxDays', 'eRx › Controlled max days', 14, 7]] },
]

const versions: Version[] = []
;(function buildSeed() {
  const n = SEED.length
  // Rebuild snapshots backwards from current state per section (only applied changes move state).
  const cursor: Partial<Record<FormSection, unknown>> = {}
  SEED.forEach((s, i) => {
    const cur = cursor[s.section] ?? clone(state[s.section])
    const status = s.status ?? 'applied'
    const changes: Change[] = s.changes.map(([path, label, before, after]) => ({ path, label, before, after }))
    let before = cur, after = cur
    if (status === 'applied') {
      before = clone(cur)
      for (const c of changes) setPath(before, c.path, c.before)
      cursor[s.section] = before
    } else {
      after = clone(cur)
      for (const c of changes) setPath(after, c.path, c.after)
    }
    versions.push({
      id: `v${1200 + n - i}`, number: 1200 + n - i, section: s.section, author: s.author, authorRole: ADMINS[s.author] ?? 'Administrator', at: hoursAgo(s.ago), reason: s.reason, changes, status,
      approval: s.reasons?.length || s.approver || s.status === 'pending' ? { reasons: s.reasons ?? [], approver: s.approver, decidedAt: s.approver ? hoursAgo(s.ago - 3) : undefined, note: s.status === 'rejected' ? 'Below NCSC baseline of 12 characters for privileged users. Please raise a risk exception first.' : undefined } : undefined,
      snapshotBefore: clone(before), snapshotAfter: clone(after), environment: 'production',
    })
  })
})()
let nextNumber = 1200 + SEED.length + 1

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------
export interface SectionMeta { last?: Version; pending: number }
function meta(section: FormSection): SectionMeta {
  return { last: clone(versions.find((v) => v.section === section && v.status === 'applied')), pending: versions.filter((v) => v.section === section && v.status === 'pending').length }
}

export async function getSection<K extends FormSection>(k: K): Promise<{ value: SectionState[K]; meta: SectionMeta }> {
  await sleep(380 + Math.random() * 320)
  return { value: clone(state[k]), meta: meta(k) }
}

export interface SaveResult { version: Version; value: SectionState[FormSection]; meta: SectionMeta }
export async function saveSection<K extends FormSection>(k: K, next: SectionState[K], reason: string, author: string, opts: { revertOf?: number; immediate?: boolean } = {}): Promise<{ version: Version; value: SectionState[K]; meta: SectionMeta }> {
  await sleep(700 + Math.random() * 500)
  const before = clone(state[k])
  const changes = diffValues(before, next).map((c) => (/credentials\[[^\]]+\]\.value$/.test(c.path) ? { ...c, before: maskSecret(c.before), after: maskSecret(c.after) } : c))
  if (!changes.length) throw new Error('Nothing to save — no changes detected')
  const reasons = opts.immediate ? [] : [...new Set(changes.map((c) => approvalReason(k, c)).filter((x): x is string => !!x))]
  const pending = reasons.length > 0
  const v: Version = {
    id: `v${nextNumber}`, number: nextNumber++, section: k, author, authorRole: ADMINS[author] ?? 'Administrator', at: new Date().toISOString(), reason, changes,
    status: pending ? 'pending' : 'applied', approval: pending ? { reasons } : undefined, revertOf: opts.revertOf,
    snapshotBefore: before, snapshotAfter: clone(next), environment: 'production',
  }
  versions.unshift(v)
  if (!pending) state[k] = clone(next)
  return { version: clone(v), value: clone(state[k]), meta: meta(k) }
}

const maskSecret = (v: unknown) => (typeof v === 'string' && v ? `••••${v.slice(-4)}` : v)

export async function listVersions(): Promise<Version[]> {
  await sleep(420)
  return clone(versions)
}

function applyVersion(v: Version) {
  const cur = state[v.section]
  if (JSON.stringify(cur) === JSON.stringify(v.snapshotBefore)) { (state as unknown as Record<string, unknown>)[v.section] = clone(v.snapshotAfter); return }
  for (const c of v.changes) setPath(cur, c.path, c.after)
}

export async function decideVersion(id: string, decision: 'approve' | 'reject' | 'withdraw', actor: string, note: string): Promise<Version> {
  await sleep(800)
  const v = versions.find((x) => x.id === id)
  if (!v) throw new Error('Version not found')
  if (v.status !== 'pending') throw new Error('This change has already been decided')
  if (decision !== 'withdraw' && v.author === actor) throw new Error('Four-eyes rule: the author cannot approve their own change')
  if (decision === 'approve') applyVersion(v)
  v.status = decision === 'approve' ? 'applied' : decision === 'reject' ? 'rejected' : 'withdrawn'
  v.approval = { ...(v.approval ?? { reasons: [] }), approver: decision === 'withdraw' ? undefined : actor, decidedAt: new Date().toISOString(), note }
  return clone(v)
}

export async function remindApprovers(_id: string): Promise<string[]> {
  await sleep(600)
  return ['Sabina Rai', 'Dr. Bikash Thapa']
}

export async function revertToVersion(id: string, reason: string, author: string) {
  const v = versions.find((x) => x.id === id)
  if (!v) throw new Error('Version not found')
  return saveSection(v.section, clone(v.snapshotAfter) as SectionState[typeof v.section], reason, author, { revertOf: v.number })
}

// ---------- Identity helpers ----------
export type StepResult = { label: string; detail: string; ok: boolean; ms: number }
export async function testSso(provider: string, protocol: string): Promise<StepResult[]> {
  await sleep(1800)
  const idp = provider === 'azure' ? 'Microsoft Entra ID' : provider === 'okta' ? 'Okta' : 'Google Workspace'
  return [
    { label: 'Resolve IdP metadata', detail: `${idp} metadata fetched and schema-valid`, ok: true, ms: 182 },
    { label: protocol === 'saml' ? 'Verify signing certificate' : 'Fetch JWKS', detail: protocol === 'saml' ? 'RSA-2048 · SHA-256 · expires in 38 days' : '2 signing keys (RS256)', ok: true, ms: 41 },
    { label: protocol === 'saml' ? 'AuthnRequest round-trip' : 'Authorization code + PKCE', detail: 'Redirect accepted, assertion returned for test user anil.b@meridian.health', ok: true, ms: 1204 },
    { label: 'Signature & audience check', detail: 'Signature valid · audience matches SP entity ID · clock skew 0.4 s', ok: true, ms: 12 },
    { label: 'Attribute mapping', detail: 'email, given, family, employeeid, groups present · extension_nmcRegNo missing (optional)', ok: true, ms: 8 },
    { label: 'Role resolution', detail: 'Group "SOH-Admins" → Administrator role', ok: true, ms: 5 },
  ]
}
export async function rotateScimToken(): Promise<{ token: string; last4: string; created: string }> {
  await sleep(900)
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
  const token = 'scim_' + Array.from({ length: 40 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
  state.identity.scim.tokenLast4 = token.slice(-4)
  state.identity.scim.tokenCreated = new Date().toISOString()
  return { token, last4: token.slice(-4), created: state.identity.scim.tokenCreated }
}
export async function runScimSync(): Promise<{ at: string; result: string }> {
  await sleep(1600)
  state.identity.scim.lastSync = new Date().toISOString()
  state.identity.scim.lastSyncResult = '0 created · 2 updated · 0 suspended'
  return { at: state.identity.scim.lastSync, result: state.identity.scim.lastSyncResult }
}
export async function verifyReauth(code: string): Promise<boolean> {
  await sleep(700)
  if (!/^\d{6}$/.test(code)) throw new Error('Enter the 6-digit code from your authenticator app')
  return true
}

// ---------- Data subject requests ----------
export interface DSR { id: string; patient: string; mrn: string; type: 'Access' | 'Export' | 'Correction' | 'Erasure'; received: string; due: string; status: 'new' | 'in-progress' | 'completed' | 'rejected'; assignee: string; detail: string; channel: string }
const dsrs: DSR[] = [
  { id: 'DSR-1048', patient: 'Sita Gurung', mrn: 'MRN-208812', type: 'Export', received: daysAgo(2), due: daysAhead(28), status: 'new', assignee: 'Unassigned', detail: 'Full record export in FHIR for transfer to a hospital in Pokhara.', channel: 'Patient portal' },
  { id: 'DSR-1047', patient: 'Hari Prasad Koirala', mrn: 'MRN-199204', type: 'Correction', received: daysAgo(6), due: daysAhead(24), status: 'in-progress', assignee: 'Medical records — Rita K.', detail: 'Date of birth recorded as 1958; patient says 1956 (citizenship attached).', channel: 'Front desk' },
  { id: 'DSR-1046', patient: 'Anjali Verma', mrn: 'MRN-311045', type: 'Access', received: daysAgo(9), due: daysAhead(21), status: 'in-progress', assignee: 'Medical records — Rita K.', detail: 'Copy of all video consult recordings from 2025.', channel: 'Email' },
  { id: 'DSR-1045', patient: 'Bimal Thapa', mrn: 'MRN-204771', type: 'Erasure', received: daysAgo(27), due: daysAhead(3), status: 'new', assignee: 'Unassigned', detail: 'Delete portal account and marketing preferences. Clinical record retained under 10-year rule.', channel: 'Patient portal' },
  { id: 'DSR-1044', patient: 'Laxmi Shrestha', mrn: 'MRN-187330', type: 'Export', received: daysAgo(33), due: daysAgo(3), status: 'in-progress', assignee: 'Sabina Rai', detail: 'Insurance claim pack — discharge summary, invoices, lab reports.', channel: 'Insurer (with consent)' },
  { id: 'DSR-1043', patient: 'Rajesh Kumar Shrestha', mrn: 'MRN-204118', type: 'Access', received: daysAgo(40), due: daysAgo(10), status: 'completed', assignee: 'Medical records — Rita K.', detail: 'All RPM readings since enrolment.', channel: 'Patient portal' },
  { id: 'DSR-1042', patient: 'Deepak Joshi', mrn: 'MRN-176502', type: 'Erasure', received: daysAgo(52), due: daysAgo(22), status: 'rejected', assignee: 'Sabina Rai', detail: 'Erase all records. Rejected: clinical records within statutory retention period; portal account closed.', channel: 'Email' },
]
export async function listDsrs(): Promise<DSR[]> { await sleep(500); return clone(dsrs) }
export async function updateDsr(id: string, patch: Partial<Pick<DSR, 'status' | 'assignee' | 'detail'>>): Promise<DSR> {
  await sleep(650)
  const d = dsrs.find((x) => x.id === id)
  if (!d) throw new Error('Request not found')
  Object.assign(d, patch)
  return clone(d)
}

// ---------- Integrations ----------
export async function testConnector(id: string): Promise<StepResult[]> {
  await sleep(2000)
  const c = state.integrations.connectors.find((x) => x.id === id)
  if (!c) throw new Error('Connector not found')
  const authFail = c.id === 'abdm' && !!c.lastError
  const host = c.endpoint.replace(/^[a-z]+:\/\//, '').split(/[/:]/)[0]
  const steps: StepResult[] = [
    { label: 'DNS resolution', detail: `${host} → ${host.startsWith('10.') ? host : '10.20.' + (c.id.length * 7) + '.' + (c.id.length * 13)}`, ok: true, ms: 14 },
    { label: c.endpoint.startsWith('mllp') ? 'TCP connect' : 'TLS handshake', detail: c.endpoint.startsWith('mllp') ? 'Connected on MLLP port, TLS 1.3' : 'TLS 1.3 · certificate chain valid', ok: true, ms: 63 },
    { label: 'Authenticate', detail: authFail ? '401 Unauthorized — invalid client secret' : `${c.auth} accepted`, ok: !authFail, ms: 210 },
  ]
  if (!authFail) {
    steps.push({ label: 'Sample request', detail: c.id === 'pacs' ? 'QIDO-RS /studies?limit=1 returned in 8.9 s (slow, threshold 5 s)' : c.protocol.startsWith('HL7') ? 'ACK AA received for test message (QRY^A19)' : '200 OK · schema validated', ok: c.id !== 'pacs', ms: c.id === 'pacs' ? 8900 : 340 })
    steps.push({ label: 'Field mapping', detail: `${c.mapping.length} of ${c.mapping.length} mapped fields present in sample`, ok: true, ms: 6 })
  }
  c.lastSync = new Date().toISOString()
  return steps
}

// ---------- Communications ----------
export async function sendTestMessage(channel: string, to: string): Promise<{ id: string }> {
  await sleep(1100)
  if (!to.trim()) throw new Error('Enter a recipient')
  return { id: `msg_${channel}_${Math.random().toString(36).slice(2, 10)}` }
}

// ---------- Environment ----------
export interface EnvInfo { production: { region: string; release: string; tenantId: string; dataResidency: string; backups: string }; sandbox: { lastRefresh: string; release: string; tenantId: string; url: string; status: 'ready' | 'refreshing' } }
const env: EnvInfo = {
  production: { region: 'Asia Pacific (Mumbai) — ap-south-1, with DR in ap-southeast-1 (Singapore)', release: '2026.11.3', tenantId: 'tnt_mrd_7741', dataResidency: 'Primary data stored in ap-south-1. Encrypted backups replicated to ap-southeast-1. No PHI leaves these regions.', backups: 'Point-in-time recovery 35 days · nightly snapshots 90 days' },
  sandbox: { lastRefresh: daysAgo(18), release: '2026.12.0-rc2', tenantId: 'tnt_mrd_7741_sbx', url: 'https://sandbox.care.meridianhospital.health', status: 'ready' },
}
export async function getEnv(): Promise<EnvInfo> { await sleep(400); return clone(env) }
export async function refreshSandbox(): Promise<EnvInfo> {
  await sleep(2600)
  env.sandbox.lastRefresh = new Date().toISOString()
  env.sandbox.release = env.production.release
  return clone(env)
}
export async function exportConfig(): Promise<Record<string, unknown>> {
  await sleep(700)
  const out: Record<string, unknown> = { $schema: 'https://schemas.soh.health/tenant-config/v3.json', tenant: env.production.tenantId, exportedAt: new Date().toISOString(), configVersion: nextNumber - 1 }
  for (const k of Object.keys(state) as FormSection[]) {
    const v = clone(state[k]) as unknown
    // Secrets are never exported.
    if (k === 'integrations') (v as Integrations).connectors.forEach((c) => { c.credentials = c.credentials.map((x) => ({ label: x.label, value: '<redacted>' })) })
    out[k] = v
  }
  return out
}
export function currentSnapshot(): SectionState { return clone(state) }
export const FORM_SECTIONS: FormSection[] = ['identity', 'privacy', 'scheduling', 'clinical', 'ai', 'comms', 'billing', 'integrations', 'escalation', 'localisation', 'environment']

// Summary for the settings home
export async function getOverview() {
  await sleep(450)
  const c = state.integrations.connectors
  return {
    version: versions.find((v) => v.status === 'applied')?.number ?? nextNumber - 1,
    pending: versions.filter((v) => v.status === 'pending').length,
    lastChange: clone(versions.find((v) => v.status === 'applied')),
    connectors: { total: c.length, healthy: c.filter((x) => x.status === 'connected').length, issues: c.filter((x) => x.status === 'error' || x.status === 'degraded').length, disabled: c.filter((x) => !x.enabled).length },
    certExpiryDays: Math.round((new Date(state.identity.sso.certExpiry).getTime() - Date.now()) / 86400000),
    dsrOpen: dsrs.filter((d) => d.status === 'new' || d.status === 'in-progress').length,
    dsrOverdue: dsrs.filter((d) => (d.status === 'new' || d.status === 'in-progress') && new Date(d.due).getTime() < Date.now()).length,
    killSwitch: state.ai.killSwitch,
    sso: `${state.identity.sso.provider === 'azure' ? 'Microsoft Entra ID' : state.identity.sso.provider === 'okta' ? 'Okta' : 'Google Workspace'} · ${state.identity.sso.protocol.toUpperCase()}`,
    aiEnabled: state.ai.features.filter((f) => f.enabled).length,
    aiTotal: state.ai.features.length,
    banner: state.environment.banner.enabled,
    languages: state.localisation.languages.length,
    rules: state.escalation.rules.filter((r) => r.enabled).length,
    gatewaysLive: state.billing.gateways.filter((g) => g.enabled && g.mode === 'live').length,
  }
}
