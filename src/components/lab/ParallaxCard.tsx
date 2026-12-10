import { useEffect, useRef, useState } from 'react'
import tgpu from 'typegpu'
import * as d from 'typegpu/data'
import { isLabCaptureActive, notifyLabCanvasFrame } from '../../lib/lab-capture'
import { LAB_MEDIA_BASE } from '../../lib/lab-registry'
import { vhsAudio } from '../../lib/vhs-audio'
import { LabStage } from './LabStage'

type DepthPresetId = 'subtle' | 'deep' | 'extreme'

interface DepthPreset {
  id: DepthPresetId
  label: string
  scale: number
}

const DEPTH_PRESETS: ReadonlyArray<DepthPreset> = [
  { id: 'subtle', label: 'SUBTLE', scale: 1.1 },
  { id: 'deep', label: 'DEEP', scale: 1.75 },
  { id: 'extreme', label: 'EXTREME', scale: 2.65 },
]

const LAYER_URLS = [
  `${LAB_MEDIA_BASE}/parallax-card/l1-bg.webp`,
  `${LAB_MEDIA_BASE}/parallax-card/l2-gengar.webp`,
  `${LAB_MEDIA_BASE}/parallax-card/l3-sparkles.webp`,
  `${LAB_MEDIA_BASE}/parallax-card/l4-hud.webp`,
] as const

const LAYER_LABELS = ['L1 BG', 'L2 GENGAR', 'L3 STARS', 'L4 HUD'] as const

const BASE_CAM_Z = 1.72
const MIN_FIT_ASPECT = 0.92

const MAX_TILT_X = 0.42
const MAX_TILT_Y = 0.5
const SPRING_K = 185
const SPRING_D = 18

const ParallaxUniforms = d.struct({
  res: d.vec4f, // width, height, aspect, simTime
  angles: d.vec4f, // tiltX, tiltY, camZ, hoverStrength
  opts: d.vec4f, // depthScale, explode (0..1), holoStrength (0..1), motionScale (0..1)
  layers: d.vec4f, // L1..L4 visibility (0 or 1)
})

const PARALLAX_CARD_WGSL = /* wgsl */ `
struct ParallaxUniforms {
  res: vec4f,
  angles: vec4f,
  opts: vec4f,
  layers: vec4f,
};

@group(0) @binding(0) var<uniform> u: ParallaxUniforms;
@group(0) @binding(1) var layerSamp: sampler;
@group(0) @binding(2) var l1Tex: texture_2d<f32>;
@group(0) @binding(3) var l2Tex: texture_2d<f32>;
@group(0) @binding(4) var l3Tex: texture_2d<f32>;
@group(0) @binding(5) var l4Tex: texture_2d<f32>;

const HALF_SIZE: vec2f = vec2f(0.556, 0.788);
const CORNER_R: f32 = 0.054;
const FOCAL: f32 = 1.82;
const ACTIVE_U_MIN: f32 = 0.0301;
const ACTIVE_U_MAX: f32 = 0.9699;

struct VertOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vsMain(@builtin(vertex_index) vIdx: u32) -> VertOut {
  var pos = array<vec2f, 3>(
    vec2f(-1.0, -1.0),
    vec2f( 3.0, -1.0),
    vec2f(-1.0,  3.0),
  );
  var out: VertOut;
  let p = pos[vIdx];
  out.pos = vec4f(p, 0.0, 1.0);
  out.uv = p * 0.5 + 0.5;
  return out;
}

fn sdRoundedBox(p: vec2f, b: vec2f, r: f32) -> f32 {
  let q = abs(p) - b + vec2f(r);
  return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

fn rotX(v: vec3f, a: f32) -> vec3f {
  let c = cos(a);
  let s = sin(a);
  return vec3f(v.x, v.y * c - v.z * s, v.y * s + v.z * c);
}

fn rotY(v: vec3f, a: f32) -> vec3f {
  let c = cos(a);
  let s = sin(a);
  return vec3f(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
}

fn rainbow(t: f32) -> vec3f {
  let c = 0.5 + 0.5 * cos(6.2831853 * (t + vec3f(0.0, 0.33, 0.67)));
  return c;
}

fn hash21(p: vec2f) -> f32 {
  let q = fract(p * vec2f(127.1, 311.7));
  let r = q + dot(q, q + 34.53);
  return fract(r.x * r.y);
}

fn cardToTexUv(p: vec2f, zoom: f32) -> vec2f {
  let zp = p / zoom;
  let uCard = zp.x / (2.0 * HALF_SIZE.x) + 0.5;
  let vCard = 0.5 - zp.y / (2.0 * HALF_SIZE.y);
  let uTex = mix(ACTIVE_U_MIN, ACTIVE_U_MAX, uCard);
  return vec2f(uTex, vCard);
}

fn planeHit(ro: vec3f, rd: vec3f, zPlane: f32) -> vec2f {
  let denom = select(rd.z, -0.0001, abs(rd.z) < 0.0001);
  let t = (zPlane - ro.z) / denom;
  return ro.xy + rd.xy * t;
}

fn overPremul(dst: vec4f, srcRgb: vec3f, srcA: f32) -> vec4f {
  let a = clamp(srcA, 0.0, 1.0);
  let outRgb = srcRgb * a + dst.rgb * (1.0 - a);
  let outA = a + dst.a * (1.0 - a);
  return vec4f(outRgb, outA);
}

fn sampleHoloSparkles(uv: vec2f, tilt: vec2f, time: f32) -> vec3f {
  let grid = uv * vec2f(18.0, 25.0);
  let cell = floor(grid);
  let f = fract(grid) - 0.5;
  let h = hash21(cell);
  if (h < 0.72) {
    return vec3f(0.0);
  }
  let jitter = vec2f(hash21(cell + 13.7) - 0.5, hash21(cell + 41.3) - 0.5) * 0.48;
  let d = length(f - jitter);
  let core = smoothstep(0.18, 0.0, d);
  let phase = h * 18.0 + dot(cell, vec2f(0.45, 0.72)) + dot(tilt, vec2f(7.5, 6.2)) + time * 1.4;
  let glint = pow(max(0.0, 0.5 + 0.5 * sin(phase)), 5.0);
  let hue = fract(h * 1.7 + dot(uv, vec2f(0.8, 0.5)) + tilt.x * 1.4);
  return rainbow(hue) * core * glint * 0.75;
}

@fragment
fn fsMain(in: VertOut) -> @location(0) vec4f {
  let aspect = u.res.z;
  let time = u.res.w;
  let tiltX = u.angles.x;
  let tiltY = u.angles.y;
  let camZ = u.angles.z;
  let hover = u.angles.w;

  let depthScale = u.opts.x;
  let explode = u.opts.y;
  let holoOn = u.opts.z;
  let motion = u.opts.w;

  let ndc = in.uv * 2.0 - 1.0;
  let roWorld = vec3f(0.0, 0.0, camZ);
  let rdWorld = normalize(vec3f(ndc.x * aspect, ndc.y, -FOCAL));

  // Transform ray into card-local space (inverse of rotY(tiltY) * rotX(tiltX))
  let ro = rotX(rotY(roWorld, -tiltY), -tiltX);
  let rd = rotX(rotY(rdWorld, -tiltY), -tiltX);

  let sep = depthScale * mix(1.0, 2.05, explode);
  let z1 = -0.250 * sep;
  let z2 = -0.130 * sep;
  let z3 = -0.055 * sep;
  let z4 =  0.0;

  let p1 = planeHit(ro, rd, z1);
  let p2 = planeHit(ro, rd, z2);
  let p3 = planeHit(ro, rd, z3);
  let p4 = planeHit(ro, rd, z4);

  // Soft studio contact shadow projected behind the card
  let pShadow = planeHit(ro, rd, z1 - 0.14);
  let sdShadow = sdRoundedBox(pShadow - vec2f(0.03, -0.05), HALF_SIZE * 1.02, CORNER_R);
  let shadowAlpha = smoothstep(0.18, -0.02, sdShadow) * mix(0.28, 0.14, explode);
  var accum = vec4f(vec3f(0.02, 0.015, 0.04) * shadowAlpha, shadowAlpha);

  // Aperture mask in normal card mode (clips interior planes cleanly to the rounded card frame)
  let sdFront = sdRoundedBox(p4, HALF_SIZE, CORNER_R);
  let frontMask = smoothstep(0.004, -0.003, sdFront);

  // Subtle metallic bevel edge in normal card mode
  let sdMid = sdRoundedBox(planeHit(ro, rd, z4 - 0.014), HALF_SIZE + vec2f(0.006), CORNER_R + 0.004);
  let edgeMask = smoothstep(0.004, -0.002, sdMid) * (1.0 - frontMask) * (1.0 - explode);
  if (edgeMask > 0.001) {
    let bevelCol = mix(vec3f(0.52, 0.56, 0.68), rainbow(ndc.x * 0.4 + tiltY * 1.2 + 0.2), 0.35 * holoOn);
    accum = overPremul(accum, bevelCol, edgeMask * 0.85);
  }

  // --- LAYER 1: Holographic Foil Background ---
  if (u.layers.x > 0.5) {
    let sd1 = sdRoundedBox(p1, HALF_SIZE, CORNER_R);
    let mask1 = mix(frontMask, smoothstep(0.004, -0.003, sd1), explode);
    if (mask1 > 0.001) {
      let uv1 = clamp(cardToTexUv(p1, 1.18), vec2f(0.002), vec2f(0.998));
      var col1 = textureSampleLevel(l1Tex, layerSamp, uv1, 0.0).rgb;

      // Dynamic rainbow diffraction sweep across the foil background
      if (holoOn > 0.5) {
        let diag = dot(uv1 - 0.5, vec2f(1.25, 0.85)) + tiltY * 1.35 - tiltX * 1.1;
        let holoBand = rainbow(diag * 0.9 + time * 0.05 * motion);
        let sheen = pow(max(0.0, 0.5 + 0.5 * cos(diag * 7.5)), 2.5);
        col1 = mix(col1, col1 * (0.88 + 0.42 * holoBand), 0.38 + 0.24 * hover);
        col1 += holoBand * sheen * (0.09 + 0.10 * hover);
      }

      // Subtle glass border outline when exploded
      let rim1 = smoothstep(0.012, 0.0, abs(sd1)) * explode;
      col1 = mix(col1, vec3f(0.75, 0.85, 1.0), rim1 * 0.45);
      accum = overPremul(accum, col1, mask1);
    }
  }

  // --- LAYER 2: Gengar Subject (Native RGBA) ---
  if (u.layers.y > 0.5) {
    let sd2 = sdRoundedBox(p2, HALF_SIZE, CORNER_R);
    let mask2 = mix(frontMask, smoothstep(0.004, -0.003, sd2), explode);
    if (mask2 > 0.001) {
      let bobY = sin(time * 1.85) * 0.0045 * motion;
      let uv2 = cardToTexUv(p2 - vec2f(0.0, bobY), 1.02);
      let inBounds2 = step(0.0, uv2.x) * step(uv2.x, 1.0) * step(0.0, uv2.y) * step(uv2.y, 1.0);
      let s2 = textureSampleLevel(l2Tex, layerSamp, clamp(uv2, vec2f(0.001), vec2f(0.999)), 0.0);
      var col2 = s2.rgb;

      if (holoOn > 0.5) {
        // Subtle prismatic highlight on Gengar's foil surface
        let grad = dot(uv2 - 0.5, vec2f(0.9, -1.1)) + tiltY * 1.6 + tiltX * 1.2;
        let rimLight = rainbow(grad * 0.7 + 0.15);
        let spec = exp(-pow(grad * 2.4, 2.0)) * (0.08 + 0.09 * hover);
        col2 += rimLight * spec;
      }

      let a2 = s2.a * inBounds2 * mask2;
      accum = overPremul(accum, col2, a2);

      // Subtle exploded-plane frame guide
      let rim2 = smoothstep(0.009, 0.0, abs(sd2)) * explode;
      if (rim2 > 0.001) {
        accum = overPremul(accum, vec3f(0.76, 0.55, 1.0), rim2 * 0.42);
      }
    }
  }

  // --- LAYER 3: Floating Holographic Sparkles (Native RGBA) ---
  if (u.layers.z > 0.5) {
    let sd3 = sdRoundedBox(p3, HALF_SIZE, CORNER_R);
    let mask3 = mix(frontMask, smoothstep(0.004, -0.003, sd3), explode);
    if (mask3 > 0.001) {
      let drift = vec2f(cos(time * 1.2), sin(time * 1.55)) * 0.004 * motion;
      let uv3 = cardToTexUv(p3 - drift, 1.0);
      let inBounds3 = step(0.0, uv3.x) * step(uv3.x, 1.0) * step(0.0, uv3.y) * step(uv3.y, 1.0);
      let s3 = textureSampleLevel(l3Tex, layerSamp, clamp(uv3, vec2f(0.001), vec2f(0.999)), 0.0);
      let twinkle = mix(1.0, 0.84 + 0.22 * sin(time * 3.2 + uv3.x * 6.0 + uv3.y * 4.0), motion);
      var col3 = s3.rgb * (1.0 + 0.18 * hover * holoOn);

      let a3 = s3.a * inBounds3 * mask3 * clamp(twinkle, 0.0, 1.0);
      accum = overPremul(accum, col3, a3);

      // Extra procedural micro-glint motes in 3D space
      if (holoOn > 0.5) {
        let motes = sampleHoloSparkles(uv3, vec2f(tiltY, tiltX), time * motion);
        accum = vec4f(accum.rgb + motes * mask3, max(accum.a, length(motes) * 0.2 * mask3));
      }

      let rim3 = smoothstep(0.009, 0.0, abs(sd3)) * explode;
      if (rim3 > 0.001) {
        accum = overPremul(accum, vec3f(0.55, 0.95, 1.0), rim3 * 0.38);
      }
    }
  }

  // --- LAYER 4: Card Border & Typography HUD (Native RGBA) ---
  if (u.layers.w > 0.5) {
    let mask4 = smoothstep(0.004, -0.003, sdFront);
    if (mask4 > 0.001) {
      let uv4 = cardToTexUv(p4, 1.0);
      let inBounds4 = step(0.0, uv4.x) * step(uv4.x, 1.0) * step(0.0, uv4.y) * step(uv4.y, 1.0);
      let s4 = textureSampleLevel(l4Tex, layerSamp, clamp(uv4, vec2f(0.001), vec2f(0.999)), 0.0);
      let a4 = s4.a * inBounds4 * mask4;
      accum = overPremul(accum, s4.rgb, a4);

      // Top glass specular glare sweeping smoothly with tilt
      if (holoOn > 0.5) {
        let glareCoord = (uv4.x - 0.5) * 1.15 + (uv4.y - 0.5) * 0.75 + tiltY * 1.55 - tiltX * 1.2;
        let streak = exp(-pow(glareCoord * 4.2, 2.0)) * (0.11 + 0.14 * hover);
        let streak2 = exp(-pow((glareCoord - 0.34) * 9.0, 2.0)) * (0.06 + 0.08 * hover);
        let glassTint = mix(vec3f(1.0), rainbow(glareCoord * 0.8 + 0.3), 0.22);
        accum = vec4f(accum.rgb + glassTint * (streak + streak2) * mask4, accum.a);
      }

      let rim4 = smoothstep(0.009, 0.0, abs(sdFront)) * explode;
      if (rim4 > 0.001) {
        accum = overPremul(accum, vec3f(1.0, 0.92, 0.65), rim4 * 0.45);
      }
    }
  }

  return vec4f(clamp(accum.rgb, vec3f(0.0), vec3f(1.0)), clamp(accum.a, 0.0, 1.0));
}
`

async function loadImageBitmap(url: string): Promise<ImageBitmap> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Failed to fetch layer texture: ${url}`)
  const blob = await res.blob()
  return createImageBitmap(blob, { colorSpaceConversion: 'none' })
}

function createLayerTexture(
  device: GPUDevice,
  bitmap: ImageBitmap,
): GPUTexture {
  const tex = device.createTexture({
    size: [bitmap.width, bitmap.height, 1],
    format: 'rgba8unorm',
    usage:
      GPUTextureUsage.TEXTURE_BINDING |
      GPUTextureUsage.COPY_DST |
      GPUTextureUsage.RENDER_ATTACHMENT,
  })
  device.queue.copyExternalImageToTexture(
    { source: bitmap },
    { texture: tex },
    [bitmap.width, bitmap.height],
  )
  bitmap.close()
  return tex
}

export function ParallaxCard() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [unsupported, setUnsupported] = useState(false)
  const [loading, setLoading] = useState(true)
  const [depthIdx, setDepthIdx] = useState(1)
  const [exploded, setExploded] = useState(false)
  const [holoEnabled, setHoloEnabled] = useState(true)
  const [layerMask, setLayerMask] = useState<
    [boolean, boolean, boolean, boolean]
  >([true, true, true, true])

  const controlRef = useRef({
    depthScale: DEPTH_PRESETS[1].scale,
    exploded: false,
    holoEnabled: true,
    layerMask: [true, true, true, true] as [boolean, boolean, boolean, boolean],
  })

  controlRef.current.depthScale = DEPTH_PRESETS[depthIdx].scale
  controlRef.current.exploded = exploded
  controlRef.current.holoEnabled = holoEnabled
  controlRef.current.layerMask = layerMask

  const toggleLayer = (idx: number) => {
    setLayerMask((prev) => {
      const next: [boolean, boolean, boolean, boolean] = [...prev]
      next[idx] = !next[idx]
      return next
    })
    vhsAudio.playClick(720 + idx * 55)
  }

  const toggleExplode = () => {
    setExploded((prev) => {
      vhsAudio.playWidget(!prev)
      return !prev
    })
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    if (typeof navigator === 'undefined' || !('gpu' in navigator)) {
      setUnsupported(true)
      setLoading(false)
      return
    }

    let disposed = false
    let rafId = 0
    let root: Awaited<ReturnType<typeof tgpu.init>> | null = null
    let cleanup: (() => void) | null = null

    const init = async () => {
      let bitmaps: Array<ImageBitmap> = []
      try {
        const [tgpuRoot, loadedBitmaps] = await Promise.all([
          tgpu.init(),
          Promise.all(LAYER_URLS.map((url) => loadImageBitmap(url))),
        ])
        root = tgpuRoot
        bitmaps = loadedBitmaps
      } catch {
        for (const b of bitmaps) b.close()
        if (!disposed) {
          setUnsupported(true)
          setLoading(false)
        }
        return
      }

      if (disposed) {
        for (const b of bitmaps) b.close()
        root.destroy()
        return
      }

      const device = root.device
      const context = canvas.getContext('webgpu')
      if (!context) {
        for (const b of bitmaps) b.close()
        setUnsupported(true)
        setLoading(false)
        root.destroy()
        return
      }

      const format = navigator.gpu.getPreferredCanvasFormat()
      context.configure({ device, format, alphaMode: 'premultiplied' })

      const uniformBuffer = root.createUniform(ParallaxUniforms)

      const sampler = device.createSampler({
        magFilter: 'linear',
        minFilter: 'linear',
        addressModeU: 'clamp-to-edge',
        addressModeV: 'clamp-to-edge',
      })

      const textures = bitmaps.map((bmp) => createLayerTexture(device, bmp))
      setLoading(false)

      const module = device.createShaderModule({ code: PARALLAX_CARD_WGSL })
      const pipeline = device.createRenderPipeline({
        layout: 'auto',
        vertex: { module, entryPoint: 'vsMain' },
        fragment: {
          module,
          entryPoint: 'fsMain',
          targets: [{ format }],
        },
        primitive: { topology: 'triangle-list' },
      })

      const bindGroup = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: root.unwrap(uniformBuffer) } },
          { binding: 1, resource: sampler },
          { binding: 2, resource: textures[0].createView() },
          { binding: 3, resource: textures[1].createView() },
          { binding: 4, resource: textures[2].createView() },
          { binding: 5, resource: textures[3].createView() },
        ],
      })

      let width = 1
      let height = 1
      const getCamZ = (zoomOffset: number, explodeAmt: number) => {
        const aspect = width / Math.max(1, height)
        const fitZ = Math.max(
          BASE_CAM_Z,
          BASE_CAM_Z * (MIN_FIT_ASPECT / Math.max(aspect, 0.42)),
        )
        return Math.max(
          1.25,
          Math.min(3.4, fitZ + zoomOffset + explodeAmt * 0.72),
        )
      }

      const resize = () => {
        const rect = canvas.getBoundingClientRect()
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        width = Math.max(1, rect.width)
        height = Math.max(1, rect.height)
        const pxW = Math.max(1, Math.round(width * dpr))
        const pxH = Math.max(1, Math.round(height * dpr))
        if (canvas.width !== pxW || canvas.height !== pxH) {
          canvas.width = pxW
          canvas.height = pxH
        }
      }
      resize()

      const resizeObserver = new ResizeObserver(resize)
      resizeObserver.observe(canvas)

      const reducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      )

      const s = {
        rx: 0,
        ry: 0,
        vx: 0,
        vy: 0,
        targetRx: 0,
        targetRy: 0,
        explodeAmt: 0,
        explodeVel: 0,
        zoomOffset: 0,
        targetZoomOffset: 0,
        hoverStrength: 0,
        targetHover: 0,
        hovering: false,
        draggingTouch: false,
        simTime: 0,
      }

      const getNormalizedCoords = (clientX: number, clientY: number) => {
        const rect = canvas.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return null
        const nx = ((clientX - rect.left) / rect.width) * 2 - 1
        const ny = ((clientY - rect.top) / rect.height) * 2 - 1
        return {
          nx: Math.max(-1, Math.min(1, nx)),
          ny: Math.max(-1, Math.min(1, ny)),
        }
      }

      const applyPointerTilt = (nx: number, ny: number) => {
        const baseY = controlRef.current.exploded ? 0.58 : 0
        const baseX = controlRef.current.exploded ? -0.14 : 0
        s.targetRy = baseY + nx * MAX_TILT_Y
        s.targetRx = baseX + ny * MAX_TILT_X
      }

      const onPointerDown = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse') {
          s.draggingTouch = true
          s.hovering = true
          s.targetHover = 1
          const pt = getNormalizedCoords(e.clientX, e.clientY)
          if (pt) applyPointerTilt(pt.nx, pt.ny)
          canvas.setPointerCapture(e.pointerId)
        }
      }

      const onPointerMove = (e: PointerEvent) => {
        const pt = getNormalizedCoords(e.clientX, e.clientY)
        if (!pt) return
        if (s.draggingTouch || e.pointerType === 'mouse') {
          s.hovering = true
          s.targetHover = 1
          applyPointerTilt(pt.nx, pt.ny)
          canvas.style.cursor = 'grab'
        }
      }

      const onPointerUp = (e: PointerEvent) => {
        if (s.draggingTouch) {
          s.draggingTouch = false
          s.hovering = false
          s.targetHover = 0
          if (canvas.hasPointerCapture(e.pointerId)) {
            canvas.releasePointerCapture(e.pointerId)
          }
        }
      }

      const onPointerLeave = () => {
        if (s.draggingTouch) return
        s.hovering = false
        s.targetHover = 0
        canvas.style.cursor = 'default'
      }

      const onWheel = (e: WheelEvent) => {
        e.preventDefault()
        s.targetZoomOffset = Math.max(
          -0.85,
          Math.min(1.0, s.targetZoomOffset + e.deltaY * 0.0014),
        )
      }

      canvas.addEventListener('pointerdown', onPointerDown)
      canvas.addEventListener('pointermove', onPointerMove, { passive: true })
      canvas.addEventListener('pointerup', onPointerUp)
      canvas.addEventListener('pointercancel', onPointerUp)
      canvas.addEventListener('pointerleave', onPointerLeave, { passive: true })
      canvas.addEventListener('wheel', onWheel, { passive: false })

      cleanup = () => {
        resizeObserver.disconnect()
        canvas.removeEventListener('pointerdown', onPointerDown)
        canvas.removeEventListener('pointermove', onPointerMove)
        canvas.removeEventListener('pointerup', onPointerUp)
        canvas.removeEventListener('pointercancel', onPointerUp)
        canvas.removeEventListener('pointerleave', onPointerLeave)
        canvas.removeEventListener('wheel', onWheel)
        for (const t of textures) t.destroy()
      }

      let lastNow = performance.now()
      const frame = (now: number) => {
        if (disposed) return
        rafId = window.requestAnimationFrame(frame)
        if (document.hidden && !isLabCaptureActive()) return

        const dt = Math.min(0.032, Math.max(0.001, (now - lastNow) / 1000))
        lastNow = now

        const paused =
          document.documentElement.dataset.vhs === 'paused' &&
          !isLabCaptureActive()

        const isReduced = reducedMotion.matches
        const targetExplode = controlRef.current.exploded ? 1 : 0

        if (!paused) {
          if (!isReduced) {
            s.simTime += dt
          }

          if (!s.hovering) {
            if (controlRef.current.exploded) {
              // Showcase angle for exploded 3D layer stack
              s.targetRy = isReduced
                ? 0.58
                : 0.58 + Math.sin(s.simTime * 0.7) * 0.14
              s.targetRx = isReduced
                ? -0.14
                : -0.14 + Math.cos(s.simTime * 0.9) * 0.06
              s.targetHover = 0.75
            } else if (!isReduced) {
              // Gentle continuous figure-8 parallax drift when idle
              const amp = isLabCaptureActive() ? 1.0 : 0.48
              s.targetRy = Math.sin(s.simTime * 0.75) * 0.24 * amp
              s.targetRx = Math.sin(s.simTime * 1.5) * 0.11 * amp
              s.targetHover = isLabCaptureActive() ? 0.9 : 0.25
            } else {
              s.targetRx = 0
              s.targetRy = 0
              s.targetHover = 0
            }
          }

          if (isReduced) {
            s.rx = s.targetRx
            s.ry = s.targetRy
            s.explodeAmt = targetExplode
            s.zoomOffset = s.targetZoomOffset
            s.hoverStrength = s.targetHover
          } else {
            const ax = (s.targetRx - s.rx) * SPRING_K - s.vx * SPRING_D
            const ay = (s.targetRy - s.ry) * SPRING_K - s.vy * SPRING_D
            s.vx += ax * dt
            s.vy += ay * dt
            s.rx += s.vx * dt
            s.ry += s.vy * dt

            const ae = (targetExplode - s.explodeAmt) * 140 - s.explodeVel * 16
            s.explodeVel += ae * dt
            s.explodeAmt = Math.max(
              0,
              Math.min(1, s.explodeAmt + s.explodeVel * dt),
            )

            s.zoomOffset +=
              (s.targetZoomOffset - s.zoomOffset) * Math.min(1, dt * 10)
            s.hoverStrength +=
              (s.targetHover - s.hoverStrength) * Math.min(1, dt * 6)
          }
        }

        const mask = controlRef.current.layerMask
        uniformBuffer.write({
          res: d.vec4f(
            canvas.width,
            canvas.height,
            width / Math.max(1, height),
            s.simTime,
          ),
          angles: d.vec4f(
            s.rx,
            s.ry,
            getCamZ(s.zoomOffset, s.explodeAmt),
            s.hoverStrength,
          ),
          opts: d.vec4f(
            controlRef.current.depthScale,
            s.explodeAmt,
            controlRef.current.holoEnabled ? 1 : 0,
            isReduced ? 0 : 1,
          ),
          layers: d.vec4f(
            mask[0] ? 1 : 0,
            mask[1] ? 1 : 0,
            mask[2] ? 1 : 0,
            mask[3] ? 1 : 0,
          ),
        })

        const encoder = device.createCommandEncoder()
        const pass = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: context.getCurrentTexture().createView(),
              clearValue: { r: 0, g: 0, b: 0, a: 0 },
              loadOp: 'clear',
              storeOp: 'store',
            },
          ],
        })
        pass.setPipeline(pipeline)
        pass.setBindGroup(0, bindGroup)
        pass.draw(3)
        pass.end()
        device.queue.submit([encoder.finish()])
        notifyLabCanvasFrame(canvas)
      }

      rafId = window.requestAnimationFrame(frame)
    }

    void init()

    return () => {
      disposed = true
      if (rafId) window.cancelAnimationFrame(rafId)
      cleanup?.()
      root?.destroy()
    }
  }, [])

  return (
    <LabStage
      ariaLabel="TypeGPU 2.5D Multi-Layer Parallax Card experiment"
      controls={
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-xl border border-foreground/10 bg-background/55 px-3.5 py-2 text-3xs uppercase tracking-[0.18em] backdrop-blur-[2px]">
          <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
            {DEPTH_PRESETS.map((preset, i) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setDepthIdx(i)
                  vhsAudio.playClick(820 + i * 70)
                }}
                className={[
                  'hover:animate-vhs-glitch cursor-pointer transition-colors',
                  depthIdx === i
                    ? 'text-foreground'
                    : 'text-foreground/40 hover:text-foreground',
                ].join(' ')}
              >
                {depthIdx === i ? `[${preset.label}]` : preset.label}
              </button>
            ))}
          </div>

          <span
            aria-hidden="true"
            className="hidden text-foreground/20 sm:inline"
          >
            |
          </span>

          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
            {LAYER_LABELS.map((label, i) => (
              <button
                key={label}
                type="button"
                onClick={() => toggleLayer(i)}
                className={[
                  'hover:animate-vhs-glitch cursor-pointer transition-colors',
                  layerMask[i]
                    ? 'text-foreground'
                    : 'text-foreground/30 line-through hover:text-foreground/70',
                ].join(' ')}
              >
                {label}
              </button>
            ))}
          </div>

          <span aria-hidden="true" className="text-foreground/20">
            /
          </span>

          <button
            type="button"
            onClick={() => {
              setHoloEnabled((prev) => !prev)
              vhsAudio.playClick(920)
            }}
            className={[
              'hover:animate-vhs-glitch cursor-pointer transition-colors',
              holoEnabled
                ? 'text-foreground'
                : 'text-foreground/40 hover:text-foreground',
            ].join(' ')}
          >
            {holoEnabled ? '[HOLO]' : 'HOLO'}
          </button>

          <button
            type="button"
            onClick={toggleExplode}
            className={[
              'hover:animate-vhs-glitch cursor-pointer transition-colors',
              exploded
                ? 'text-foreground'
                : 'text-foreground/60 hover:text-foreground',
            ].join(' ')}
          >
            {exploded ? '[STACK 3D]' : 'EXPLODE 3D'}
          </button>
        </div>
      }
    >
      {unsupported ? (
        <p className="px-6 text-center text-2xs uppercase tracking-[0.2em] text-foreground/50">
          WEBGPU REQUIRED FOR 2.5D PARALLAX SHADER
        </p>
      ) : (
        <>
          <canvas
            ref={canvasRef}
            aria-label="Interactive TypeGPU 2.5D multi-layer parallax Gengar ex card — hover or drag to tilt, scroll to zoom"
            className="h-full w-full touch-none"
          />
          {loading && (
            <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-2xs uppercase tracking-[0.22em] text-foreground/45">
              LOADING LAYERS...
            </p>
          )}
        </>
      )}
    </LabStage>
  )
}
