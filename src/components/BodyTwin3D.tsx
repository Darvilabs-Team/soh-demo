import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import maleGlbUrl from '../assets/models/twin-male.glb?url'
import femaleGlbUrl from '../assets/models/twin-female.glb?url'
import {
  getOrganDeepDive,
  ORGAN_LIST,
  ORGANS,
  type BodySex,
  type OrganId,
  type OrganScore,
  type StressLevel,
  type SystemicPathway,
} from '../lib/mock/bodyTwin'
import { useBrand } from '../lib/hooks'
import { cn } from '../lib/utils'

export type LayerMode = 'twin' | 'organs' | 'heatmap'

interface Props {
  sex: BodySex
  layer: LayerMode
  organs: Record<OrganId, OrganScore>
  pathways: SystemicPathway[]
  selected: OrganId | null
  isolated: boolean
  onSelect: (id: OrganId | null) => void
  liveHr: number
  autoRotate: boolean
  cameraPreset: { id: 'full' | 'front' | 'back' | 'focus'; seq: number }
  patientId?: string
}

const LEVEL_HEX: Record<StressLevel, number> = {
  optimal: 0x14b8a6,
  watch: 0xf59e0b,
  elevated: 0xf97316,
  high: 0xf43f5e,
}

const LEVEL_CSS: Record<StressLevel, string> = {
  optimal: '#14b8a6',
  watch: '#f59e0b',
  elevated: '#f97316',
  high: '#f43f5e',
}

const LEFT_RAIL: OrganId[] = ['brain', 'lungs', 'liver', 'joints']
const RIGHT_RAIL: OrganId[] = ['heart', 'kidneys', 'gut', 'vascular']
const SHORT_NAME: Record<OrganId, string> = {
  brain: 'Brain & CNS',
  heart: 'Heart',
  lungs: 'Lungs',
  liver: 'Liver',
  kidneys: 'Kidneys',
  gut: 'GI Tract',
  joints: 'Joints',
  vascular: 'Lower Limbs',
}

// Cache parsed GLTF geometries so Male <-> Female switching is instant
const gltfLoader = new GLTFLoader()
const glbCache: Partial<Record<BodySex, Record<string, THREE.BufferGeometry>>> = {}

function loadAnatomyGeometries(sex: BodySex): Promise<Record<string, THREE.BufferGeometry>> {
  if (glbCache[sex]) return Promise.resolve(glbCache[sex]!)
  const url = sex === 'F' ? femaleGlbUrl : maleGlbUrl
  return new Promise((resolve, reject) => {
    gltfLoader.load(
      url,
      (gltf) => {
        const map: Record<string, THREE.BufferGeometry> = {}
        gltf.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh
          if (mesh.isMesh && mesh.geometry) {
            const name = obj.name || mesh.name
            map[name] = mesh.geometry.clone()
          }
        })
        glbCache[sex] = map
        resolve(map)
      },
      undefined,
      reject,
    )
  })
}

// ---------------- Custom GLSL Skin Subsurface + Thermal Stress Shader ----------------
function createSkinShader(): THREE.ShaderMaterial {
  const emitters = Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, 0, 0))
  const emitterColors = Array.from({ length: 10 }, () => new THREE.Color(0x14b8a6))
  const emitterRadii = new Float32Array([0.16, 0.14, 0.20, 0.16, 0.17, 0.18, 0.16, 0.16, 0.19, 0.19])

  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uBaseColor: { value: new THREE.Color(0x0ea5e9) },
      uRimColor: { value: new THREE.Color(0x67e8f9) },
      uMode: { value: 0 }, // 0 = twin, 1 = xray, 2 = heatmap
      uTime: { value: 0 },
      uEmitters: { value: emitters },
      uEmitterColors: { value: emitterColors },
      uEmitterRadii: { value: emitterRadii },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        vLocalPos = position;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uBaseColor;
      uniform vec3 uRimColor;
      uniform float uMode;
      uniform float uTime;
      uniform vec4 uEmitters[10];
      uniform vec3 uEmitterColors[10];
      uniform float uEmitterRadii[10];

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewDir);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.45);

        vec3 heatColor = vec3(0.0);
        float heatWeight = 0.0;
        float maxStress = 0.0;
        for (int i = 0; i < 10; i++) {
          float intensity = uEmitters[i].w;
          if (intensity > 0.01) {
            float d = distance(vLocalPos, uEmitters[i].xyz);
            float r = uEmitterRadii[i];
            float falloff = exp(-(d * d) / (2.0 * r * r)) * intensity;
            heatColor += uEmitterColors[i] * falloff;
            heatWeight += falloff;
            maxStress = max(maxStress, falloff);
          }
        }
        if (heatWeight > 0.001) {
          heatColor /= heatWeight;
        }

        vec3 keyDir = normalize(vec3(0.4, 0.7, 0.6));
        float keyLight = clamp(dot(N, keyDir) * 0.5 + 0.5, 0.0, 1.0);

        if (uMode > 1.5) {
          float pulse = 0.92 + 0.08 * sin(uTime * 3.2 + maxStress * 6.0);
          vec3 coldSkin = mix(vec3(0.05, 0.16, 0.26), vec3(0.12, 0.38, 0.52), keyLight * 0.65 + fresnel * 0.5);
          float blend = clamp(maxStress * 1.55 * pulse, 0.0, 1.0);
          vec3 col = mix(coldSkin, heatColor * 1.3, blend);
          col += uRimColor * fresnel * 0.28;
          float alpha = clamp(0.42 + fresnel * 0.42 + blend * 0.36, 0.0, 0.92);
          gl_FragColor = vec4(col, alpha);
        } else if (uMode > 0.5) {
          vec3 col = mix(uBaseColor, uRimColor, fresnel);
          float alpha = clamp(0.012 + fresnel * 0.24, 0.0, 0.32);
          gl_FragColor = vec4(col, alpha);
        } else {
          vec3 glass = mix(uBaseColor * (0.55 + 0.45 * keyLight), uRimColor, fresnel);
          float stressBlush = clamp(maxStress * 0.95, 0.0, 0.82);
          vec3 col = mix(glass, heatColor * 1.25, stressBlush * 0.68);
          float alpha = clamp(0.045 + fresnel * 0.46 + stressBlush * 0.26, 0.0, 0.74);
          gl_FragColor = vec4(col, alpha);
        }
      }
    `,
  })
}

interface LoadedOrgan {
  id: OrganId
  mesh: THREE.Mesh
  mat: THREE.MeshPhysicalMaterial
  basePos: THREE.Vector3
  halfSize: THREE.Vector3
  radius: number
}

export function BodyTwin3D({
  sex,
  layer,
  organs,
  pathways,
  selected,
  isolated,
  onSelect,
  liveHr,
  autoRotate,
  cameraPreset,
  patientId,
}: Props) {
  const { brand } = useBrand()
  const stageRef = useRef<HTMLDivElement>(null)
  const mountRef = useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = useState<OrganId | null>(null)
  const [loadingModel, setLoadingModel] = useState(true)
  const [webglError, setWebglError] = useState(false)

  const isSingleView = !!selected && isolated
  const brandColor = brand.color || '#0f766e'

  const propsRef = useRef({ organs, pathways, selected, isolated, hovered, liveHr, autoRotate, layer, sex, patientId, brandColor })
  propsRef.current = { organs, pathways, selected, isolated, hovered, liveHr, autoRotate, layer, sex, patientId, brandColor }
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect

  // Full-body SVG leader line refs
  const lineRefs = useRef<Record<OrganId, SVGPathElement | null>>({
    brain: null, heart: null, lungs: null, liver: null, kidneys: null, gut: null, joints: null, vascular: null,
  })
  const dotRefs = useRef<Record<OrganId, SVGCircleElement | null>>({
    brain: null, heart: null, lungs: null, liver: null, kidneys: null, gut: null, joints: null, vascular: null,
  })
  const pillRefs = useRef<Record<OrganId, HTMLButtonElement | null>>({
    brain: null, heart: null, lungs: null, liver: null, kidneys: null, gut: null, joints: null, vascular: null,
  })

  // Single-organ sub-region SVG leader line refs (up to 4 sub-regions)
  const subLineRefs = useRef<(SVGPathElement | null)[]>([null, null, null, null])
  const subDotRefs = useRef<(SVGCircleElement | null)[]>([null, null, null, null])
  const subPillRefs = useRef<(HTMLDivElement | null)[]>([null, null, null, null])

  const sceneRefs = useRef<{
    scene: THREE.Scene
    camera: THREE.PerspectiveCamera
    controls: OrbitControls
    anatomyRoot: THREE.Group
    floorGroup: THREE.Group
    skinMesh: THREE.Mesh | null
    skinMat: THREE.ShaderMaterial | null
    spineMesh: THREE.Mesh | null
    spineMat: THREE.MeshPhysicalMaterial | null
    organMap: Partial<Record<OrganId, LoadedOrgan>>
    pathwayGroup: THREE.Group
    pathwayPulses: { curve: THREE.CatmullRomCurve3; mesh: THREE.Mesh; speed: number; offset: number }[]
    targetCamPos: THREE.Vector3 | null
    targetLookAt: THREE.Vector3 | null
  } | null>(null)

  const focusOrganCamera = (oid: OrganId, isIso: boolean) => {
    const ref = sceneRefs.current
    if (!ref) return
    const entry = ref.organMap[oid]
    if (isIso && entry) {
      const r = entry.radius
      ref.controls.minDistance = Math.max(0.08, r * 1.35)
      ref.targetLookAt = entry.basePos.clone()
      ref.targetCamPos = entry.basePos.clone().add(new THREE.Vector3(r * 0.48, r * 0.2, r * 3.85))
    } else {
      ref.controls.minDistance = 0.55
      const meta = ORGANS[oid]
      const [tx, ty, tz] = meta.pos[propsRef.current.sex]
      const [cx, cy, cz] = meta.camOffset
      ref.targetLookAt = new THREE.Vector3(tx, ty, tz)
      ref.targetCamPos = new THREE.Vector3(cx, cy, cz)
    }
  }

  // 1. Initialize Three.js WebGL stage once
  useEffect(() => {
    const el = mountRef.current
    if (!el) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    } catch {
      setWebglError(true)
      return
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(el.clientWidth, el.clientHeight)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.12
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()

    const camera = new THREE.PerspectiveCamera(34, el.clientWidth / Math.max(1, el.clientHeight), 0.02, 25)
    camera.position.set(0, -0.02, 3.62)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.set(0, -0.02, 0)
    controls.enableDamping = true
    controls.dampingFactor = 0.065
    controls.minDistance = 0.55
    controls.maxDistance = 4.5
    controls.maxPolarAngle = Math.PI * 0.88
    controls.minPolarAngle = Math.PI * 0.12
    controls.update()

    // Studio three-point medical lighting (gives crisp 3D anatomical surface relief in isolated close-ups!)
    scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x09131c, 0.95))
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.65)
    keyLight.position.set(1.8, 2.4, 2.6)
    scene.add(keyLight)
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.25)
    rimLight.position.set(-2.2, 1.4, -2.0)
    scene.add(rimLight)
    const fillLight = new THREE.DirectionalLight(0xc4b5fd, 0.6)
    fillLight.position.set(-1.5, -0.5, 1.8)
    scene.add(fillLight)

    // Diagnostic pedestal rings (adapts position & scale in Isolated Organ mode!)
    const floorGroup = new THREE.Group()
    floorGroup.position.y = -0.93
    ;[0.34, 0.54, 0.76].forEach((r, idx) => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r - 0.004, r, 72),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.22 - idx * 0.05, side: THREE.DoubleSide }),
      )
      ring.rotation.x = -Math.PI / 2
      floorGroup.add(ring)
    })
    const grid = new THREE.PolarGridHelper(0.88, 12, 4, 64, 0x163244, 0x0e2230)
    grid.position.y = -0.002
    floorGroup.add(grid)
    scene.add(floorGroup)

    const anatomyRoot = new THREE.Group()
    scene.add(anatomyRoot)

    const pathwayGroup = new THREE.Group()
    scene.add(pathwayGroup)

    sceneRefs.current = {
      scene,
      camera,
      controls,
      anatomyRoot,
      floorGroup,
      skinMesh: null,
      skinMat: null,
      spineMesh: null,
      spineMat: null,
      organMap: {},
      pathwayGroup,
      pathwayPulses: [],
      targetCamPos: null,
      targetLookAt: null,
    }

    const cancelGlide = () => {
      if (sceneRefs.current) {
        sceneRefs.current.targetCamPos = null
        sceneRefs.current.targetLookAt = null
      }
    }
    controls.addEventListener('start', cancelGlide)

    // Raycasting on visible 3D organs
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    let downPos = { x: 0, y: 0 }

    const pickOrgan = (e: PointerEvent): OrganId | null => {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const map = sceneRefs.current?.organMap
      if (!map) return null
      const targets = Object.values(map)
        .filter((o): o is LoadedOrgan => !!o && o.mesh.visible)
        .map((o) => o.mesh)
      const hits = raycaster.intersectObjects(targets, false)
      return (hits[0]?.object.userData.organId as OrganId | undefined) ?? null
    }

    const onMove = (e: PointerEvent) => {
      const hit = pickOrgan(e)
      setHovered(hit)
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab'
    }
    const onDown = (e: PointerEvent) => { downPos = { x: e.clientX, y: e.clientY } }
    const onUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return
      const hit = pickOrgan(e)
      if (hit && !(propsRef.current.selected === hit && propsRef.current.isolated)) {
        onSelectRef.current(hit)
      }
    }

    renderer.domElement.addEventListener('pointermove', onMove)
    renderer.domElement.addEventListener('pointerdown', onDown)
    renderer.domElement.addEventListener('pointerup', onUp)

    const ro = new ResizeObserver(() => {
      if (!el) return
      const w = el.clientWidth
      const h = Math.max(1, el.clientHeight)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    })
    ro.observe(el)

    let raf = 0
    const clock = new THREE.Clock()
    const projVec = new THREE.Vector3()

    const animate = () => {
      raf = requestAnimationFrame(animate)
      const t = clock.getElapsedTime()
      const ref = sceneRefs.current
      if (!ref) return
      const cur = propsRef.current
      const singleMode = !!cur.selected && cur.isolated

      controls.autoRotate = cur.autoRotate && (!cur.selected || singleMode)
      controls.autoRotateSpeed = singleMode ? 1.0 : 0.75

      if (ref.targetCamPos && ref.targetLookAt) {
        camera.position.lerp(ref.targetCamPos, 0.085)
        controls.target.lerp(ref.targetLookAt, 0.085)
        if (camera.position.distanceTo(ref.targetCamPos) < 0.006) {
          ref.targetCamPos = null
          ref.targetLookAt = null
        }
      }
      controls.update()

      // Toggle shell, spine, and pathway visibility for Isolated Single-Organ view
      if (ref.skinMesh) ref.skinMesh.visible = !singleMode
      if (ref.spineMesh) ref.spineMesh.visible = !singleMode
      ref.pathwayGroup.visible = !singleMode

      // Adapt diagnostic turntable ring underneath either full body or the isolated organ
      if (singleMode && cur.selected && ref.organMap[cur.selected]) {
        const entry = ref.organMap[cur.selected]!
        const targetY = entry.basePos.y - entry.halfSize.y * 1.25
        const targetScale = Math.max(0.14, entry.radius * 1.35)
        floorGroup.position.x = THREE.MathUtils.lerp(floorGroup.position.x, entry.basePos.x, 0.12)
        floorGroup.position.y = THREE.MathUtils.lerp(floorGroup.position.y, targetY, 0.12)
        floorGroup.position.z = THREE.MathUtils.lerp(floorGroup.position.z, entry.basePos.z, 0.12)
        floorGroup.scale.setScalar(THREE.MathUtils.lerp(floorGroup.scale.x, targetScale, 0.12))
      } else {
        floorGroup.position.x = THREE.MathUtils.lerp(floorGroup.position.x, 0, 0.12)
        floorGroup.position.y = THREE.MathUtils.lerp(floorGroup.position.y, -0.93, 0.12)
        floorGroup.position.z = THREE.MathUtils.lerp(floorGroup.position.z, 0, 0.12)
        floorGroup.scale.setScalar(THREE.MathUtils.lerp(floorGroup.scale.x, 1, 0.12))
      }

      // Skin thermal shader uniforms (when visible) — respects active white-label brand tint
      if (!singleMode && ref.skinMat) {
        ref.skinMat.uniforms.uTime.value = t
        ref.skinMat.uniforms.uMode.value = cur.layer === 'heatmap' ? 2 : cur.layer === 'organs' ? 1 : 0
        ref.skinMat.uniforms.uBaseColor.value.set(cur.brandColor)
        const emitters = ref.skinMat.uniforms.uEmitters.value as THREE.Vector4[]
        const colors = ref.skinMat.uniforms.uEmitterColors.value as THREE.Color[]

        const setEm = (idx: number, pos: [number, number, number], oid: OrganId) => {
          const os = cur.organs[oid]
          const norm = Math.max(0, (os.score - 22) / 76)
          emitters[idx].set(pos[0], pos[1], pos[2], norm)
          if (os.level === 'optimal') colors[idx].set(cur.brandColor)
          else colors[idx].setHex(LEVEL_HEX[os.level])
        }

        const s = cur.sex
        setEm(0, ORGANS.brain.pos[s], 'brain')
        setEm(1, ORGANS.heart.pos[s], 'heart')
        setEm(2, [0, s === 'F' ? 0.46 : 0.52, 0.01], 'lungs')
        setEm(3, ORGANS.liver.pos[s], 'liver')
        setEm(4, [0, s === 'F' ? 0.22 : 0.28, -0.05], 'kidneys')
        setEm(5, ORGANS.gut.pos[s], 'gut')
        setEm(6, [-0.12, s === 'F' ? -0.39 : -0.41, -0.02], 'joints')
        setEm(7, [0.12, s === 'F' ? -0.39 : -0.41, -0.02], 'joints')
        setEm(8, [-0.11, s === 'F' ? -0.62 : -0.68, -0.03], 'vascular')
        setEm(9, [0.11, s === 'F' ? -0.62 : -0.68, -0.03], 'vascular')
      }

      if (ref.spineMat) {
        ref.spineMat.opacity = cur.layer === 'organs' ? 0.42 : cur.layer === 'heatmap' ? 0.08 : 0.22
      }

      // Physiological heartbeat & respiratory cycle
      const bps = cur.liveHr / 60
      const hp = (t * bps) % 1
      const beat = Math.exp(-Math.pow((hp - 0.14) * 14, 2)) + 0.55 * Math.exp(-Math.pow((hp - 0.34) * 16, 2))
      const breath = Math.sin(t * 1.4) * 0.028

      for (const oid of ORGAN_LIST) {
        const entry = ref.organMap[oid]
        if (!entry) continue

        if (singleMode) {
          entry.mesh.visible = cur.selected === oid
          if (!entry.mesh.visible) continue
        } else {
          entry.mesh.visible = true
        }

        const os = cur.organs[oid]
        const hex = LEVEL_HEX[os.level]
        const isSel = cur.selected === oid
        const isHov = cur.hovered === oid
        const stressNorm = os.score / 100

        if (oid === 'heart') {
          entry.mesh.scale.setScalar(1 + beat * (0.055 + stressNorm * 0.045) + (!singleMode && isSel ? 0.05 : 0))
        } else if (oid === 'lungs') {
          entry.mesh.scale.set(1 + breath, 1 + breath * 0.4, 1 + breath)
        } else {
          entry.mesh.scale.setScalar(1 + (!singleMode && isSel ? 0.03 : 0))
        }

        if (os.level === 'optimal') {
          entry.mat.color.set(cur.brandColor)
          entry.mat.emissive.set(cur.brandColor)
        } else {
          entry.mat.color.setHex(hex)
          entry.mat.emissive.setHex(hex)
        }

        if (singleMode) {
          // Rich sculpted 3D surface shading in close-up so chambers, vessels & sulci pop with crisp depth!
          const pulse = stressNorm > 0.5 ? Math.sin(t * 3.2) * 0.08 * stressNorm : 0
          entry.mat.emissiveIntensity = 0.26 + stressNorm * 0.22 + pulse
          entry.mat.opacity = 0.98
          entry.mat.depthWrite = true
        } else {
          const baseEmissive = os.level === 'optimal' ? 0.18 : os.level === 'watch' ? 0.38 : os.level === 'elevated' ? 0.58 : 0.82
          const pulse = stressNorm > 0.55 ? Math.sin(t * 3.4) * 0.12 * stressNorm : 0
          entry.mat.emissiveIntensity = baseEmissive + pulse + (isSel ? 0.38 : isHov ? 0.22 : 0)
          if (oid === 'vascular') {
            entry.mat.opacity = cur.layer === 'organs' ? 0.72 : os.score >= 55 ? 0.68 : 0.34
            entry.mat.depthWrite = false
          } else if (oid === 'joints') {
            entry.mat.opacity = cur.layer === 'organs' ? 0.78 : os.score >= 55 ? 0.74 : 0.42
            entry.mat.depthWrite = false
          } else {
            entry.mat.opacity = cur.layer === 'heatmap' ? 0.55 : 0.92
            entry.mat.depthWrite = true
          }
        }
      }

      // Project SVG leader lines (either 8 body systems OR 4 sub-anatomical structures in Single-Organ view!)
      const stageEl = stageRef.current
      if (stageEl) {
        const stageRect = stageEl.getBoundingClientRect()
        const canvasRect = renderer.domElement.getBoundingClientRect()
        const offX = canvasRect.left - stageRect.left
        const offY = canvasRect.top - stageRect.top

        if (singleMode && cur.selected && ref.organMap[cur.selected]) {
          const entry = ref.organMap[cur.selected]!
          const subs = getOrganDeepDive(cur.selected, cur.patientId).subRegions
          subs.forEach((sr, idx) => {
            const lineEl = subLineRefs.current[idx]
            const dotEl = subDotRefs.current[idx]
            const pillEl = subPillRefs.current[idx]
            if (!lineEl || !dotEl || !pillEl) return
            const pillRect = pillEl.getBoundingClientRect()
            if (pillRect.width === 0) {
              lineEl.style.opacity = '0'
              dotEl.style.opacity = '0'
              return
            }

            projVec.set(
              entry.basePos.x + sr.relOffset[0] * entry.halfSize.x,
              entry.basePos.y + sr.relOffset[1] * entry.halfSize.y,
              entry.basePos.z + sr.relOffset[2] * entry.halfSize.z,
            ).project(camera)

            const tx = offX + (projVec.x * 0.5 + 0.5) * canvasRect.width
            const ty = offY + (-projVec.y * 0.5 + 0.5) * canvasRect.height
            const isLeft = sr.side === 'left'
            const sx = isLeft ? (pillRect.right - stageRect.left) : (pillRect.left - stageRect.left)
            const sy = pillRect.top - stageRect.top + pillRect.height / 2
            const elbowX = isLeft ? sx + 18 : sx - 18

            lineEl.setAttribute('d', `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${elbowX.toFixed(1)} ${sy.toFixed(1)} L ${tx.toFixed(1)} ${ty.toFixed(1)}`)
            lineEl.style.opacity = '0.78'
            dotEl.setAttribute('cx', tx.toFixed(1))
            dotEl.setAttribute('cy', ty.toFixed(1))
            dotEl.style.opacity = '0.95'
          })
        } else {
          for (const oid of ORGAN_LIST) {
            const lineEl = lineRefs.current[oid]
            const dotEl = dotRefs.current[oid]
            const pillEl = pillRefs.current[oid]
            if (!lineEl || !dotEl || !pillEl) continue

            const pillRect = pillEl.getBoundingClientRect()
            if (pillRect.width === 0) {
              lineEl.style.opacity = '0'
              dotEl.style.opacity = '0'
              continue
            }

            const [ax, ay, az] = ORGANS[oid].pos[cur.sex]
            projVec.set(ax, ay, az).project(camera)
            const tx = offX + (projVec.x * 0.5 + 0.5) * canvasRect.width
            const ty = offY + (-projVec.y * 0.5 + 0.5) * canvasRect.height

            const isLeft = LEFT_RAIL.includes(oid)
            const sx = isLeft ? (pillRect.right - stageRect.left) : (pillRect.left - stageRect.left)
            const sy = pillRect.top - stageRect.top + pillRect.height / 2
            const elbowX = isLeft ? sx + 18 : sx - 18

            const active = cur.selected === oid || cur.hovered === oid
            const stressed = cur.organs[oid].score >= 50
            const opacity = active ? '0.95' : stressed ? '0.58' : '0.26'

            lineEl.setAttribute('d', `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${elbowX.toFixed(1)} ${sy.toFixed(1)} L ${tx.toFixed(1)} ${ty.toFixed(1)}`)
            lineEl.style.opacity = opacity
            lineEl.setAttribute('stroke-width', active ? '1.8' : '1.1')

            dotEl.setAttribute('cx', tx.toFixed(1))
            dotEl.setAttribute('cy', ty.toFixed(1))
            dotEl.setAttribute('r', active ? '4.5' : '3')
            dotEl.style.opacity = opacity
          }
        }
      }

      if (!singleMode) {
        for (const p of ref.pathwayPulses) {
          const u = (t * p.speed + p.offset) % 1
          p.curve.getPointAt(u, p.mesh.position)
        }
      }

      floorGroup.rotation.y = t * 0.08
      renderer.render(scene, camera)
    }
    animate()

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      controls.removeEventListener('start', cancelGlide)
      controls.dispose()
      renderer.domElement.removeEventListener('pointermove', onMove)
      renderer.domElement.removeEventListener('pointerdown', onDown)
      renderer.domElement.removeEventListener('pointerup', onUp)
      renderer.dispose()
      if (el.contains(renderer.domElement)) el.removeChild(renderer.domElement)
      sceneRefs.current = null
    }
  }, [])

  // 2. Load real NIH Visible Human Male / Female GLB meshes when sex changes
  useEffect(() => {
    let alive = true
    setLoadingModel(true)

    loadAnatomyGeometries(sex)
      .then((geos) => {
        if (!alive || !sceneRefs.current) return
        const ref = sceneRefs.current

        while (ref.anatomyRoot.children.length > 0) {
          const ch = ref.anatomyRoot.children[0]
          ref.anatomyRoot.remove(ch)
        }
        ref.organMap = {}
        ref.skinMesh = null
        ref.spineMesh = null

        if (geos.spine) {
          const spineMat = new THREE.MeshPhysicalMaterial({
            color: 0x7dd3fc,
            emissive: 0x0284c7,
            emissiveIntensity: 0.25,
            roughness: 0.4,
            transparent: true,
            opacity: 0.22,
            depthWrite: false,
          })
          const spineMesh = new THREE.Mesh(geos.spine.clone(), spineMat)
          spineMesh.renderOrder = 1
          ref.anatomyRoot.add(spineMesh)
          ref.spineMesh = spineMesh
          ref.spineMat = spineMat
        }

        for (const oid of ORGAN_LIST) {
          const rawGeo = geos[oid]
          if (!rawGeo) continue
          const geo = rawGeo.clone()
          geo.computeBoundingBox()
          const box = geo.boundingBox!
          const center = new THREE.Vector3()
          box.getCenter(center)
          const size = new THREE.Vector3()
          box.getSize(size)
          const halfSize = size.multiplyScalar(0.5)
          geo.translate(-center.x, -center.y, -center.z)
          geo.computeBoundingSphere()
          const radius = geo.boundingSphere?.radius ?? 0.1

          const isNetwork = oid === 'vascular' || oid === 'joints'
          const mat = new THREE.MeshPhysicalMaterial({
            color: 0x14b8a6,
            emissive: 0x14b8a6,
            emissiveIntensity: 0.25,
            roughness: 0.3,
            metalness: 0.06,
            clearcoat: 0.5,
            clearcoatRoughness: 0.22,
            transparent: true,
            opacity: isNetwork ? 0.4 : 0.92,
            depthWrite: !isNetwork,
          })

          const mesh = new THREE.Mesh(geo, mat)
          mesh.position.copy(center)
          mesh.userData.organId = oid
          mesh.renderOrder = isNetwork ? 2 : 3
          ref.anatomyRoot.add(mesh)
          ref.organMap[oid] = { id: oid, mesh, mat, basePos: center, halfSize, radius }
        }

        if (geos.skin) {
          const skinMat = createSkinShader()
          const skinMesh = new THREE.Mesh(geos.skin.clone(), skinMat)
          skinMesh.renderOrder = 6
          ref.anatomyRoot.add(skinMesh)
          ref.skinMesh = skinMesh
          ref.skinMat = skinMat
        }

        setLoadingModel(false)
        if (propsRef.current.selected) {
          focusOrganCamera(propsRef.current.selected, propsRef.current.isolated)
        }
      })
      .catch(() => setLoadingModel(false))

    return () => { alive = false }
  }, [sex]) // eslint-disable-line react-hooks/exhaustive-deps

  // 3. Rebuild 3D glowing systemic correlation pathways
  useEffect(() => {
    const ref = sceneRefs.current
    if (!ref) return

    while (ref.pathwayGroup.children.length > 0) {
      const ch = ref.pathwayGroup.children[0]
      ref.pathwayGroup.remove(ch)
      if ((ch as THREE.Mesh).geometry) (ch as THREE.Mesh).geometry.dispose()
    }
    ref.pathwayPulses = []

    const anchorOf = (id: OrganId) => new THREE.Vector3(...ORGANS[id].pos[sex])

    for (const pw of pathways) {
      const start = anchorOf(pw.from)
      const end = anchorOf(pw.to)
      const pts: THREE.Vector3[] = [start]
      if (pw.via) {
        const v = anchorOf(pw.via)
        v.z += 0.025
        pts.push(v)
        const iliac = v.clone().lerp(end, 0.42)
        iliac.x += 0.035
        iliac.z += 0.02
        pts.push(iliac)
      } else {
        const mid = start.clone().lerp(end, 0.5)
        mid.x += 0.025
        mid.z += 0.04
        pts.push(mid)
      }
      pts.push(end)

      const curve = new THREE.CatmullRomCurve3(pts)
      const tubeGeo = new THREE.TubeGeometry(curve, 44, 0.0022, 8, false)
      const tubeMat = new THREE.MeshBasicMaterial({
        color: pw.strength > 0.7 ? 0xfb7185 : 0xfbbf24,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthTest: false,
      })
      const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat)
      tubeMesh.renderOrder = 8
      ref.pathwayGroup.add(tubeMesh)

      for (let i = 0; i < 2; i++) {
        const pulse = new THREE.Mesh(
          new THREE.SphereGeometry(0.0065, 12, 12),
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, depthTest: false }),
        )
        pulse.renderOrder = 9
        ref.pathwayGroup.add(pulse)
        ref.pathwayPulses.push({ curve, mesh: pulse, speed: 0.32 + pw.strength * 0.18, offset: i * 0.5 })
      }
    }
  }, [pathways, sex])

  // 4. Camera preset & organ focus transitions
  useEffect(() => {
    const ref = sceneRefs.current
    if (!ref) return
    const cur = propsRef.current
    if (cur.selected && cur.isolated && ref.organMap[cur.selected]) {
      const entry = ref.organMap[cur.selected]!
      const r = entry.radius
      const sign = cameraPreset.id === 'back' ? -1 : 1
      ref.targetLookAt = entry.basePos.clone()
      ref.targetCamPos = entry.basePos.clone().add(new THREE.Vector3(sign * r * 0.35, r * 0.18, sign * r * 3.85))
      return
    }
    ref.controls.minDistance = 0.55
    if (cameraPreset.id === 'full' || cameraPreset.id === 'front') {
      ref.targetCamPos = new THREE.Vector3(0, -0.02, 3.62)
      ref.targetLookAt = new THREE.Vector3(0, -0.02, 0)
    } else if (cameraPreset.id === 'back') {
      ref.targetCamPos = new THREE.Vector3(0, -0.02, -3.62)
      ref.targetLookAt = new THREE.Vector3(0, -0.02, 0)
    }
  }, [cameraPreset])

  useEffect(() => {
    const ref = sceneRefs.current
    if (!ref) return
    if (!selected) {
      ref.controls.minDistance = 0.55
      ref.targetCamPos = new THREE.Vector3(0, -0.02, 3.62)
      ref.targetLookAt = new THREE.Vector3(0, -0.02, 0)
      return
    }
    focusOrganCamera(selected, isolated)
  }, [selected, isolated]) // eslint-disable-line react-hooks/exhaustive-deps

  if (webglError) {
    return (
      <div className="h-full grid place-items-center text-center text-white/70 p-8">
        <div>
          <div className="text-base font-semibold text-white">3D WebGL unavailable in this browser</div>
          <p className="text-sm text-white/55 mt-1">Use the organ cards on the right to inspect all stress correlations.</p>
        </div>
      </div>
    )
  }

  const renderFullBodyPill = (oid: OrganId, align: 'left' | 'right') => {
    const os = organs[oid]
    const isSel = selected === oid
    const isHov = hovered === oid
    const col = LEVEL_CSS[os.level]
    return (
      <button
        key={oid}
        ref={(el) => { pillRefs.current[oid] = el }}
        onClick={() => onSelect(oid)}
        onMouseEnter={() => setHovered(oid)}
        onMouseLeave={() => setHovered((h) => (h === oid ? null : h))}
        className={cn(
          'pointer-events-auto group flex items-center gap-2 px-2.5 h-8 rounded-xl backdrop-blur-md border text-[11.5px] transition-all cursor-pointer w-[148px]',
          align === 'right' && 'flex-row-reverse text-right',
          isSel
            ? 'bg-white/16 border-white/45 text-white shadow-lg scale-[1.03]'
            : isHov
              ? 'bg-white/12 border-white/30 text-white'
              : 'bg-[#071520]/75 border-white/10 text-white/80 hover:border-white/25 hover:text-white',
        )}
      >
        <span
          className="size-2 rounded-full shrink-0"
          style={{ background: col, boxShadow: os.score >= 50 ? `0 0 8px ${col}` : undefined }}
        />
        <span className="flex-1 truncate font-medium">{SHORT_NAME[oid]}</span>
        <span
          className="tabular-nums font-bold px-1.5 py-0.5 rounded text-[10.5px]"
          style={{
            background: isSel || os.score >= 55 ? col : 'rgba(255,255,255,0.10)',
            color: '#fff',
          }}
        >
          {os.score}
        </span>
      </button>
    )
  }

  const subRegions = isSingleView && selected ? getOrganDeepDive(selected, patientId).subRegions : []

  return (
    <div ref={stageRef} className="relative w-full h-full select-none overflow-hidden">
      <div ref={mountRef} className="w-full h-full" />

      {/* Crisp SVG architectural leader lines */}
      <svg className="pointer-events-none hidden sm:block absolute inset-0 w-full h-full z-10">
        {isSingleView
          ? subRegions.map((sr, idx) => {
              const col = sr.status === 'optimal' ? brandColor : LEVEL_CSS[sr.status]
              return (
                <g key={sr.id}>
                  <path
                    ref={(el) => { subLineRefs.current[idx] = el }}
                    fill="none"
                    stroke={col}
                    strokeWidth="1.3"
                    strokeDasharray="3 3"
                    style={{ opacity: 0, transition: 'opacity 150ms ease' }}
                  />
                  <circle
                    ref={(el) => { subDotRefs.current[idx] = el }}
                    r="3.8"
                    fill={col}
                    stroke="#071520"
                    strokeWidth="1.3"
                    style={{ opacity: 0, transition: 'opacity 150ms ease' }}
                  />
                </g>
              )
            })
          : ORGAN_LIST.map((oid) => {
              const col = organs[oid].level === 'optimal' ? brandColor : LEVEL_CSS[organs[oid].level]
              return (
                <g key={oid}>
                  <path
                    ref={(el) => { lineRefs.current[oid] = el }}
                    fill="none"
                    stroke={col}
                    strokeDasharray={selected === oid ? undefined : '3 3'}
                    style={{ opacity: 0, transition: 'opacity 150ms ease' }}
                  />
                  <circle
                    ref={(el) => { dotRefs.current[oid] = el }}
                    r="3"
                    fill={col}
                    stroke="#071520"
                    strokeWidth="1.2"
                    style={{ opacity: 0, transition: 'opacity 150ms ease' }}
                  />
                </g>
              )
            })}
      </svg>

      {/* Left & Right HUD Callout Rails (Desktop >= 640px) */}
      {isSingleView ? (
        <>
          <div className="pointer-events-none hidden sm:flex absolute left-3.5 inset-y-12 z-20 flex-col justify-around py-8">
            {subRegions.map((sr, idx) =>
              sr.side === 'left' ? (
                <div
                  key={sr.id}
                  ref={(el) => { subPillRefs.current[idx] = el }}
                  className="rounded-lg bg-[#071520]/85 backdrop-blur-md border border-white/15 px-3 py-2 w-[166px] shadow-md animate-fade-up"
                >
                  <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-white">
                    <span className="size-2 rounded-full shrink-0" style={{ background: sr.status === 'optimal' ? brandColor : LEVEL_CSS[sr.status] }} />
                    <span className="truncate">{sr.name}</span>
                  </div>
                  <div className="text-[11px] text-white/65 mt-0.5 pl-3.5 truncate">{sr.metric}</div>
                </div>
              ) : null,
            )}
          </div>
          <div className="pointer-events-none hidden sm:flex absolute right-3.5 inset-y-12 z-20 flex-col justify-around py-8">
            {subRegions.map((sr, idx) =>
              sr.side === 'right' ? (
                <div
                  key={sr.id}
                  ref={(el) => { subPillRefs.current[idx] = el }}
                  className="rounded-lg bg-[#071520]/85 backdrop-blur-md border border-white/15 px-3 py-2 w-[166px] shadow-md text-right animate-fade-up"
                >
                  <div className="flex items-center justify-end gap-1.5 text-[11.5px] font-semibold text-white">
                    <span className="truncate">{sr.name}</span>
                    <span className="size-2 rounded-full shrink-0" style={{ background: sr.status === 'optimal' ? brandColor : LEVEL_CSS[sr.status] }} />
                  </div>
                  <div className="text-[11px] text-white/65 mt-0.5 pr-3.5 truncate">{sr.metric}</div>
                </div>
              ) : null,
            )}
          </div>
          {/* Mobile (< 640px) compact 2x2 sub-anatomical callout grid */}
          <div className="sm:hidden absolute inset-x-3 bottom-7 z-20 grid grid-cols-2 gap-1.5">
            {subRegions.map((sr) => (
              <div
                key={sr.id}
                className="rounded-lg bg-[#071520]/88 backdrop-blur-md border border-white/15 px-2.5 py-1.5"
              >
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
                  <span className="size-1.5 rounded-full shrink-0" style={{ background: sr.status === 'optimal' ? brandColor : LEVEL_CSS[sr.status] }} />
                  <span className="truncate">{sr.name}</span>
                </div>
                <div className="text-[10.5px] text-white/65 truncate pl-3">{sr.metric}</div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="pointer-events-none hidden sm:flex absolute left-3.5 inset-y-6 z-20 flex-col justify-between py-6">
            {LEFT_RAIL.map((oid) => renderFullBodyPill(oid, 'left'))}
          </div>
          <div className="pointer-events-none hidden sm:flex absolute right-3.5 inset-y-6 z-20 flex-col justify-between py-6">
            {RIGHT_RAIL.map((oid) => renderFullBodyPill(oid, 'right'))}
          </div>
          {/* Mobile (< 640px) horizontal quick organ selector rail */}
          <div className="sm:hidden absolute inset-x-2.5 bottom-7 z-20 flex gap-1.5 overflow-x-auto pb-1">
            {ORGAN_LIST.map((oid) => {
              const os = organs[oid]
              const col = os.level === 'optimal' ? brandColor : LEVEL_CSS[os.level]
              return (
                <button
                  key={oid}
                  onClick={() => onSelect(oid)}
                  className={cn(
                    'shrink-0 h-7 px-2.5 rounded-lg backdrop-blur-md border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer',
                    selected === oid ? 'bg-white/20 border-white/45 text-white' : 'bg-[#071520]/80 border-white/12 text-white/85',
                  )}
                >
                  <span className="size-1.5 rounded-full" style={{ background: col }} />
                  {SHORT_NAME[oid]}
                  <span className="font-semibold tabular-nums">{os.score}</span>
                </button>
              )
            })}
          </div>
        </>
      )}

      {/* Subtle loading indicator */}
      {loadingModel && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-[#06121a]/60 backdrop-blur-xs z-30">
          <div className="px-4 py-2 rounded-full bg-white/10 border border-white/15 text-xs text-white/85">
            Loading high-resolution 3D anatomy…
          </div>
        </div>
      )}

      {/* Attribution micro-caption */}
      <div className="pointer-events-none absolute bottom-2 right-3.5 z-10 text-[10px] text-white/30">
        {isSingleView && selected
          ? `${ORGANS[selected].name} · Isolated 3D Inspection · Drag to orbit 360°`
          : 'NIH Visible Human 3D Reference Atlas · Click any organ to isolate'}
      </div>
    </div>
  )
}
