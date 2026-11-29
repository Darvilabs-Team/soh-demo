// Centralized photorealistic portraits & telehealth webcam frames for demo personas.
// Bundled via Vite asset imports (~289 KB total WebP) so offline builds work seamlessly.

import drAnanya from '../assets/avatars/dr-ananya-sharma.webp'
import drVikram from '../assets/avatars/dr-vikram-rao.webp'
import drSarita from '../assets/avatars/dr-sarita-koirala.webp'
import anilBasnet from '../assets/avatars/anil-basnet.webp'
import graceThomas from '../assets/avatars/grace-thomas.webp'
import sunitaMaharjan from '../assets/avatars/sunita-maharjan.webp'
import binaGurung from '../assets/avatars/bina-gurung.webp'
import rajeshShrestha from '../assets/avatars/rajesh-shrestha.webp'
import kamalaShrestha from '../assets/avatars/kamala-shrestha.webp'
import lakshmiVenkatesh from '../assets/avatars/lakshmi-venkatesh.webp'
import nehaGupta from '../assets/avatars/neha-gupta.webp'
import aaravPandey from '../assets/avatars/aarav-pandey.webp'

import webcamDrSharma from '../assets/scenes/webcam-dr-sharma.webp'
import webcamRajesh from '../assets/scenes/webcam-rajesh.webp'
import webcamKamala from '../assets/scenes/webcam-kamala.webp'

const AVATAR_BY_KEY: Record<string, string> = {
  // Clinicians & Hospital Leadership
  'dr. ananya sharma': drAnanya,
  'ananya sharma': drAnanya,
  'dr. sharma': drAnanya,
  'dr. vikram rao': drVikram,
  'vikram rao': drVikram,
  'dr. sarita koirala': drSarita,
  'sarita koirala': drSarita,
  'anil basnet': anilBasnet,
  'grace thomas': graceThomas,
  'nurse grace': graceThomas,
  'sunita maharjan': sunitaMaharjan,
  'bina gurung': binaGurung,

  // Primary Patient, Family & Cohort
  'rajesh kumar shrestha': rajeshShrestha,
  'rajesh k. shrestha': rajeshShrestha,
  'rajesh shrestha': rajeshShrestha,
  'rajesh': rajeshShrestha,
  'kamala shrestha': kamalaShrestha,
  'kamala': kamalaShrestha,
  'lakshmi venkatesh': lakshmiVenkatesh,
  'neha gupta': nehaGupta,
  'aarav pandey': aaravPandey,
}

const WEBCAM_BY_KEY: Record<string, string> = {
  'dr. ananya sharma': webcamDrSharma,
  'dr. sharma': webcamDrSharma,
  'rajesh kumar shrestha': webcamRajesh,
  'rajesh k. shrestha': webcamRajesh,
  'rajesh shrestha': webcamRajesh,
  'rajesh': webcamRajesh,
  'kamala shrestha': webcamKamala,
  'kamala': webcamKamala,
}

function norm(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function avatarPhotoFor(name?: string | null): string | undefined {
  if (!name) return undefined
  return AVATAR_BY_KEY[norm(name)]
}

export function webcamFeedFor(name?: string | null): string | undefined {
  if (!name) return undefined
  const k = norm(name)
  return WEBCAM_BY_KEY[k] ?? AVATAR_BY_KEY[k]
}
