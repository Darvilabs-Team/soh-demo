import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { lazy, Suspense, type ReactNode } from 'react'
import { ConsoleShell } from './components/ConsoleShell'
import { PatientShell } from './components/PatientShell'
import { Toaster } from './components/ui'
import { AuthSkeleton, DetailSkeleton, IndexSkeleton } from './components/skeletons'
import { isStaff, useSession } from './lib/hooks'
const Dashboard = lazy(() => import('./pages/console/Dashboard'))
const Schedule = lazy(() => import('./pages/console/Schedule'))
const Patients = lazy(() => import('./pages/console/Patients'))
const PatientChart = lazy(() => import('./pages/console/PatientChart'))
const VideoLobby = lazy(() => import('./pages/console/VideoLobby'))
const VideoRoom = lazy(() => import('./pages/console/VideoRoom'))
const TextConsults = lazy(() => import('./pages/console/TextConsults'))
const Monitoring = lazy(() => import('./pages/console/Monitoring'))
const MonitoringPatient = lazy(() => import('./pages/console/MonitoringPatient'))
const Referrals = lazy(() => import('./pages/console/Referrals'))
const Support = lazy(() => import('./pages/console/Support'))
const Billing = lazy(() => import('./pages/console/Billing'))
const Orders = lazy(() => import('./pages/console/Orders'))
const LabOrders = lazy(() => import('./pages/console/LabOrders'))
const PharmacyOrders = lazy(() => import('./pages/console/PharmacyOrders'))
const PartnerPortal = lazy(() => import('./pages/console/PartnerPortal'))
const Approvals = lazy(() => import('./pages/console/Approvals'))
const Credentials = lazy(() => import('./pages/console/Credentials'))
const AppointmentOps = lazy(() => import('./pages/console/AppointmentOps'))
const Memberships = lazy(() => import('./pages/console/Memberships'))
const Knowledge = lazy(() => import('./pages/console/Knowledge'))
const ContentReview = lazy(() => import('./pages/console/ContentReview'))
const Reports = lazy(() => import('./pages/console/Reports'))
const Team = lazy(() => import('./pages/console/Team'))
const Organization = lazy(() => import('./pages/console/Organization'))
const Branding = lazy(() => import('./pages/console/Branding'))
const Interop = lazy(() => import('./pages/console/Interop'))
const Audit = lazy(() => import('./pages/console/Audit'))
const Coding = lazy(() => import('./pages/console/Coding'))
const ScribeStudio = lazy(() => import('./pages/console/ScribeStudio'))
const Tenants = lazy(() => import('./pages/console/platform/Tenants'))
const PlatformAI = lazy(() => import('./pages/console/platform/PlatformAI'))
const PlatformOps = lazy(() => import('./pages/console/platform/PlatformOps'))
const PlatformReleases = lazy(() => import('./pages/console/platform/PlatformReleases'))
const PlatformSecurity = lazy(() => import('./pages/console/platform/PlatformSecurity'))
const PlatformAccess = lazy(() => import('./pages/console/platform/PlatformAccess'))
const Settings = lazy(() => import('./pages/console/admin/Settings'))
const Logs = lazy(() => import('./pages/console/admin/Logs'))
const Insights = lazy(() => import('./pages/console/management/Insights'))
const ReportLibrary = lazy(() => import('./pages/console/management/ReportLibrary'))
const Onboarding = lazy(() => import('./pages/console/operator/Onboarding'))
const ConfigTemplates = lazy(() => import('./pages/console/operator/ConfigTemplates'))
const PlansBilling = lazy(() => import('./pages/console/operator/PlansBilling'))
const ContactCentre = lazy(() => import('./pages/console/callcentre/ContactCentre'))
const AgentDesk = lazy(() => import('./pages/console/callcentre/AgentDesk'))
const CcBookings = lazy(() => import('./pages/console/callcentre/CcBookings'))
const PCareNow = lazy(() => import('./pages/patient/PCareNow'))
const PPrograms = lazy(() => import('./pages/patient/PPrograms'))
const PHome = lazy(() => import('./pages/patient/PHome'))
const PFindCare = lazy(() => import('./pages/patient/PFindCare'))
const PProvider = lazy(() => import('./pages/patient/PProvider'))
const PAppointments = lazy(() => import('./pages/patient/PAppointments'))
const PVideoCall = lazy(() => import('./pages/patient/PVideoCall'))
const PSymptomChecker = lazy(() => import('./pages/patient/PSymptomChecker'))
const PScreening = lazy(() => import('./pages/patient/PScreening'))
const PBodyMap = lazy(() => import('./pages/patient/PBodyMap'))
const PDevices = lazy(() => import('./pages/patient/PDevices'))
const PLog = lazy(() => import('./pages/patient/PLog'))
const PLearn = lazy(() => import('./pages/patient/PLearn'))
const PRecords = lazy(() => import('./pages/patient/PRecords'))
const PHealth = lazy(() => import('./pages/patient/PHealth'))
const PMessages = lazy(() => import('./pages/patient/PMessages'))
const PBilling = lazy(() => import('./pages/patient/PBilling'))
const PFamily = lazy(() => import('./pages/patient/PFamily'))
const POrders = lazy(() => import('./pages/patient/POrders'))
const PMembership = lazy(() => import('./pages/patient/PMembership'))
const PProfile = lazy(() => import('./pages/patient/PProfile'))
const PSupport = lazy(() => import('./pages/patient/PSupport'))
import Login from './pages/Login'
const Register = lazy(() => import('./pages/Register'))
const GuestJoin = lazy(() => import('./pages/GuestJoin'))
const PublicDoctors = lazy(() => import('./pages/public/PublicDoctors'))
const PublicBlog = lazy(() => import('./pages/public/PublicBlog'))
const PublicArticle = lazy(() => import('./pages/public/PublicArticle'))
const PublicDoctorProfile = lazy(() => import('./pages/public/PublicDoctorProfile'))

function RequireStaff({ children }: { children: ReactNode }) {
  const { role } = useSession()
  const loc = useLocation()
  if (!isStaff(role)) return <Navigate to="/" replace state={{ from: loc.pathname }} />
  return <>{children}</>
}
function RequirePatient({ children }: { children: ReactNode }) {
  const { role } = useSession()
  if (role !== 'patient' && role !== 'family') return <Navigate to="/" replace />
  return <>{children}</>
}

export default function App() {
  return (
    <>
      <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/doctors" element={<PublicDoctors />} />
        <Route path="/doctors/:id" element={<PublicDoctorProfile />} />
        <Route path="/blog" element={<PublicBlog />} />
        <Route path="/blog/:slug" element={<PublicArticle />} />
        <Route path="/join/:code" element={<GuestJoin />} />
        <Route path="/app" element={<RequireStaff><ConsoleShell /></RequireStaff>}>
          <Route index element={<Dashboard />} />
          <Route path="schedule" element={<Schedule />} />
          <Route path="patients" element={<Patients />} />
          <Route path="patients/:id" element={<PatientChart />} />
          <Route path="video" element={<VideoLobby />} />
          <Route path="video/:id" element={<VideoRoom />} />
          <Route path="messages" element={<TextConsults />} />
          <Route path="monitoring" element={<Monitoring />} />
          <Route path="monitoring/:id" element={<MonitoringPatient />} />
          <Route path="referrals" element={<Referrals />} />
          <Route path="support" element={<Support />} />
          <Route path="billing" element={<Billing />} />
          <Route path="orders" element={<Orders />} />
          <Route path="lab-orders" element={<LabOrders />} />
          <Route path="pharmacy-orders" element={<PharmacyOrders />} />
          <Route path="partner" element={<PartnerPortal />} />
          <Route path="approvals" element={<Approvals />} />
          <Route path="credentials" element={<Credentials />} />
          <Route path="attendance" element={<AppointmentOps />} />
          <Route path="memberships" element={<Memberships />} />
          <Route path="knowledge" element={<Knowledge />} />
          <Route path="content-review" element={<ContentReview />} />
          <Route path="reports" element={<Reports />} />
          <Route path="team" element={<Team />} />
          <Route path="organization" element={<Organization />} />
          <Route path="branding" element={<Branding />} />
          <Route path="interop" element={<Interop />} />
          <Route path="audit" element={<Audit />} />
          <Route path="coding" element={<Coding />} />
          <Route path="scribe" element={<ScribeStudio />} />
          <Route path="onboarding" element={<Onboarding />} />
          <Route path="config-templates" element={<ConfigTemplates />} />
          <Route path="plans-billing" element={<PlansBilling />} />
          <Route path="contact-centre" element={<ContactCentre />} />
          <Route path="agent-desk" element={<AgentDesk />} />
          <Route path="cc-bookings" element={<CcBookings />} />
          <Route path="tenants" element={<Tenants />} />
          <Route path="platform/ai" element={<PlatformAI />} />
          <Route path="platform/ops" element={<PlatformOps />} />
          <Route path="platform/releases" element={<PlatformReleases />} />
          <Route path="platform/security" element={<PlatformSecurity />} />
          <Route path="platform/access" element={<PlatformAccess />} />
          <Route path="settings" element={<Settings />} />
          <Route path="logs" element={<Logs />} />
          <Route path="insights" element={<Insights />} />
          <Route path="report-library" element={<ReportLibrary />} />
        </Route>
        <Route path="/portal" element={<RequirePatient><PatientShell /></RequirePatient>}>
          <Route index element={<PHome />} />
          <Route path="find" element={<PFindCare />} />
          <Route path="providers/:id" element={<PProvider />} />
          <Route path="appointments" element={<PAppointments />} />
          <Route path="consult/:id" element={<PVideoCall />} />
          <Route path="symptoms" element={<PSymptomChecker />} />
          <Route path="scan" element={<PScreening />} />
          <Route path="body-map" element={<PBodyMap />} />
          <Route path="devices" element={<PDevices />} />
          <Route path="log" element={<PLog />} />
          <Route path="records" element={<PRecords />} />
          <Route path="health" element={<PHealth />} />
          <Route path="messages" element={<PMessages />} />
          <Route path="billing" element={<PBilling />} />
          <Route path="family" element={<PFamily />} />
          <Route path="orders" element={<POrders />} />
          <Route path="membership" element={<PMembership />} />
          <Route path="profile" element={<PProfile />} />
          <Route path="support" element={<PSupport />} />
          <Route path="care-now" element={<PCareNow />} />
          <Route path="programs" element={<PPrograms />} />
          <Route path="learn" element={<PLearn />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
      <Toaster />
    </>
  )
}

/**
 * The outer Suspense covers the routes that sit outside both shells —
 * registration, guest join and the public directory. Each gets the skeleton
 * matching its own shape; the console and portal have their own route-aware
 * fallback inside their shells.
 */
function PageFallback() {
  const { pathname } = useLocation()
  if (/^\/doctors\/[^/]+/.test(pathname)) {
    return <div className="max-w-[1200px] mx-auto px-4 md:px-8 py-8"><DetailSkeleton /></div>
  }
  if (pathname.startsWith('/doctors')) {
    return <div className="max-w-[1200px] mx-auto px-4 md:px-8 py-8"><IndexSkeleton cols={4} rows={6} /></div>
  }
  return <AuthSkeleton />
}
