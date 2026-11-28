// The hospital network that Second Option Health (the operator) runs on the platform.
// Shared reference list: every network-level screen (vendor, operator, call centre)
// uses these ids and names so the story stays consistent across roles.

export type NetworkHospital = {
  id: string; name: string; short: string; city: string; country: 'Nepal' | 'India' | 'Bangladesh' | 'UAE'
  region: 'ap-south-1' | 'me-central-1'; plan: 'Enterprise' | 'Professional' | 'Starter'
  status: 'live' | 'onboarding' | 'pilot' | 'suspended'; beds: number; goLive: string | null
  did: string; languages: string[]; brand: string; timezone: string; currency: 'NPR' | 'INR' | 'BDT' | 'AED'
}

const d = (days: number) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10)

export const NETWORK: NetworkHospital[] = [
  { id: 'h-meridian', name: 'Meridian Multispeciality Hospital', short: 'Meridian', city: 'Kathmandu', country: 'Nepal', region: 'ap-south-1', plan: 'Enterprise', status: 'live', beds: 620, goLive: d(-412), did: '+977 1 5970 100', languages: ['English', 'नेपाली', 'हिन्दी'], brand: '#0e7c86', timezone: 'Asia/Kathmandu', currency: 'NPR' },
  { id: 'h-himal', name: 'Himal Care Hospital', short: 'Himal Care', city: 'Pokhara', country: 'Nepal', region: 'ap-south-1', plan: 'Professional', status: 'live', beds: 210, goLive: d(-288), did: '+977 61 590 200', languages: ['English', 'नेपाली'], brand: '#2563eb', timezone: 'Asia/Kathmandu', currency: 'NPR' },
  { id: 'h-narayani', name: 'Narayani Medical College Teaching Hospital', short: 'Narayani MCTH', city: 'Birgunj', country: 'Nepal', region: 'ap-south-1', plan: 'Enterprise', status: 'live', beds: 750, goLive: d(-203), did: '+977 51 590 300', languages: ['English', 'नेपाली', 'हिन्दी'], brand: '#7c3aed', timezone: 'Asia/Kathmandu', currency: 'NPR' },
  { id: 'h-sunrise', name: "Sunrise Children's Hospital", short: 'Sunrise Children’s', city: 'Lalitpur', country: 'Nepal', region: 'ap-south-1', plan: 'Professional', status: 'live', beds: 120, goLive: d(-150), did: '+977 1 5970 400', languages: ['English', 'नेपाली'], brand: '#f59e0b', timezone: 'Asia/Kathmandu', currency: 'NPR' },
  { id: 'h-koshi', name: 'Koshi Valley Hospital', short: 'Koshi Valley', city: 'Biratnagar', country: 'Nepal', region: 'ap-south-1', plan: 'Professional', status: 'live', beds: 300, goLive: d(-96), did: '+977 21 590 500', languages: ['English', 'नेपाली', 'मैथिली'], brand: '#059669', timezone: 'Asia/Kathmandu', currency: 'NPR' },
  { id: 'h-lumbini', name: 'Lumbini Eye & ENT Centre', short: 'Lumbini Eye', city: 'Butwal', country: 'Nepal', region: 'ap-south-1', plan: 'Starter', status: 'live', beds: 40, goLive: d(-61), did: '+977 71 590 600', languages: ['English', 'नेपाली'], brand: '#0891b2', timezone: 'Asia/Kathmandu', currency: 'NPR' },
  { id: 'h-lakeview', name: 'Lakeview Diagnostics & Day Care', short: 'Lakeview', city: 'Pokhara', country: 'Nepal', region: 'ap-south-1', plan: 'Starter', status: 'pilot', beds: 18, goLive: d(-12), did: '+977 61 590 700', languages: ['English', 'नेपाली'], brand: '#0d9488', timezone: 'Asia/Kathmandu', currency: 'NPR' },
  { id: 'h-ganga', name: 'Ganga Heart & Vascular Institute', short: 'Ganga Heart', city: 'Varanasi', country: 'India', region: 'ap-south-1', plan: 'Enterprise', status: 'live', beds: 340, goLive: d(-240), did: '+91 542 470 8100', languages: ['English', 'हिन्दी'], brand: '#dc2626', timezone: 'Asia/Kolkata', currency: 'INR' },
  { id: 'h-deccan', name: 'Deccan Women & Child Hospital', short: 'Deccan W&C', city: 'Pune', country: 'India', region: 'ap-south-1', plan: 'Professional', status: 'live', beds: 180, goLive: d(-130), did: '+91 20 7120 4400', languages: ['English', 'हिन्दी', 'मराठी'], brand: '#db2777', timezone: 'Asia/Kolkata', currency: 'INR' },
  { id: 'h-coastal', name: 'Coastal Kidney Care', short: 'Coastal Kidney', city: 'Kochi', country: 'India', region: 'ap-south-1', plan: 'Starter', status: 'onboarding', beds: 60, goLive: null, did: '+91 484 710 9900', languages: ['English', 'മലയാളം'], brand: '#0284c7', timezone: 'Asia/Kolkata', currency: 'INR' },
  { id: 'h-dhaka', name: 'Dhaka Heart Foundation Clinic', short: 'Dhaka Heart', city: 'Dhaka', country: 'Bangladesh', region: 'ap-south-1', plan: 'Professional', status: 'onboarding', beds: 90, goLive: null, did: '+880 2 5501 7700', languages: ['English', 'বাংলা'], brand: '#16a34a', timezone: 'Asia/Dhaka', currency: 'BDT' },
  { id: 'h-alnoor', name: 'Al Noor Day Surgery Centre', short: 'Al Noor', city: 'Dubai', country: 'UAE', region: 'me-central-1', plan: 'Professional', status: 'onboarding', beds: 35, goLive: null, did: '+971 4 554 2200', languages: ['English', 'العربية', 'हिन्दी'], brand: '#9333ea', timezone: 'Asia/Dubai', currency: 'AED' },
  { id: 'h-annapurna', name: 'Annapurna Neuro Rehab', short: 'Annapurna Neuro', city: 'Kathmandu', country: 'Nepal', region: 'ap-south-1', plan: 'Starter', status: 'live', beds: 50, goLive: d(-330), did: '+977 1 5970 800', languages: ['English', 'नेपाली'], brand: '#4f46e5', timezone: 'Asia/Kathmandu', currency: 'NPR' },
  { id: 'h-terai', name: 'Terai Community Hospital', short: 'Terai Community', city: 'Nepalgunj', country: 'Nepal', region: 'ap-south-1', plan: 'Starter', status: 'suspended', beds: 75, goLive: d(-380), did: '+977 81 590 900', languages: ['English', 'नेपाली', 'अवधी'], brand: '#64748b', timezone: 'Asia/Kathmandu', currency: 'NPR' },
]
export const hospitalById = (id: string) => NETWORK.find((h) => h.id === id)
