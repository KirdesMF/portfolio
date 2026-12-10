import { useEffect, useRef, useState } from 'react'
import tgpu from 'typegpu'
import * as d from 'typegpu/data'
import { isLabCaptureActive, notifyLabCanvasFrame } from '../../lib/lab-capture'
import { vhsAudio } from '../../lib/vhs-audio'
import { LabStage } from './LabStage'

type OrbitalMode = 'organic' | 'spiral' | 'ripple'

interface OrbitalPreset {
  id: OrbitalMode
  label: string
  spiralArms: number
  waveFreq: number
  waveSpeed: number
  spinSpeed: number
  sharpness: number
  noiseMix: number
  altSpin: boolean
}

const PRESETS: ReadonlyArray<OrbitalPreset> = [
  {
    id: 'organic',
    label: 'ORGANIC',
    spiralArms: 1.5,
    waveFreq: 2.6,
    waveSpeed: 1.35,
    spinSpeed: 0.22,
    sharpness: 1.85,
    noiseMix: 0.88,
    altSpin: false,
  },
  {
    id: 'spiral',
    label: 'SPIRAL',
    spiralArms: 2,
    waveFreq: 3.4,
    waveSpeed: 1.55,
    spinSpeed: 0.26,
    sharpness: 2.2,
    noiseMix: 0.32,
    altSpin: false,
  },
  {
    id: 'ripple',
    label: 'RIPPLE',
    spiralArms: 0,
    waveFreq: 4.2,
    waveSpeed: 1.85,
    spinSpeed: 0.2,
    sharpness: 2.1,
    noiseMix: 0.16,
    altSpin: true,
  },
]

const DEFAULT_WORD = 'KIRDES'
const ATLAS_COLS = 8
const ATLAS_ROWS = 4
const MAX_GLYPHS = ATLAS_COLS * ATLAS_ROWS
const CELL_SIZE = 128
const ATLAS_W = ATLAS_COLS * CELL_SIZE
const ATLAS_H = ATLAS_ROWS * CELL_SIZE
const MAX_INSTANCES = 16384

const OrbitalUniforms = d.struct({
  res: d.vec4f, // width, height, ringStep, maxRadius
  fgColor: d.vec4f, // r, g, b, hasAccent
  accentColor: d.vec4f, // r, g, b, isLight
  anim: d.vec4f, // wavePhase, rotPhase, spiralArms, waveFreq
  style: d.vec4f, // sharpness, altSpin, minScale, maxScale
  center: d.vec4f, // centerX, centerY, pointerX, pointerY
  pointerMeta: d.vec4f, // pointerActive, noiseMix, pad1, pad2
})

const ORBITAL_TYPE_WGSL = /* wgsl */ `
struct OrbitalUniforms {
  res: vec4f,
  fgColor: vec4f,
  accentColor: vec4f,
  anim: vec4f,
  style: vec4f,
  center: vec4f,
  pointerMeta: vec4f,
};

struct GlyphInstance {
  ringIdx: f32,
  radius: f32,
  baseAngle: f32,
  glyphSlot: f32,
};

@group(0) @binding(0) var<uniform> u: OrbitalUniforms;
@group(0) @binding(1) var<storage, read> instances: array<GlyphInstance>;
@group(0) @binding(2) var atlasTex: texture_2d<f32>;
@group(0) @binding(3) var atlasSamp: sampler;

const ATLAS_COLS: u32 = ${ATLAS_COLS}u;
const ATLAS_COLS_F: f32 = ${ATLAS_COLS}.0;
const ATLAS_ROWS_F: f32 = ${ATLAS_ROWS}.0;
const TAU: f32 = 6.28318530718;

fn hash21(p: vec2f) -> f32 {
  var p3 = fract(vec3f(p.x, p.y, p.x) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

fn noise2d(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  let a = hash21(i);
  let b = hash21(i + vec2f(1.0, 0.0));
  let c = hash21(i + vec2f(0.0, 1.0));
  let d = hash21(i + vec2f(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

fn fbm2(p: vec2f) -> f32 {
  var v = 0.0;
  var amp = 0.54;
  var q = p;
  let rot = mat2x2f(0.8, 0.6, -0.6, 0.8);
  for (var i = 0; i < 3; i++) {
    v += amp * noise2d(q);
    q = rot * q * 2.03 + vec2f(17.3, 9.1);
    amp *= 0.48;
  }
  return v;
}

struct VertOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
  @location(1) crest: f32,
  @location(2) vis: f32,
};

@vertex
fn vsGlyph(
  @builtin(vertex_index) vIdx: u32,
  @builtin(instance_index) instIdx: u32,
) -> VertOut {
  let g = instances[instIdx];

  // Quad corners (0..5 -> 2 triangles)
  var local = vec2f(-0.5, -0.5);
  if (vIdx == 1u || vIdx == 3u || vIdx == 4u) {
    local.x = 0.5;
  }
  if (vIdx == 2u || vIdx == 4u || vIdx == 5u) {
    local.y = 0.5;
  }

  let ringU = u32(g.ringIdx + 0.5);
  let altDir = select(-1.0, 1.0, (ringU % 2u) == 0u);
  let dir = select(1.0, altDir, u.style.y > 0.5);
  let ringSpeed = 0.35 + 1.15 / (1.0 + g.ringIdx * 0.14);
  let theta = g.baseAngle + u.anim.y * dir * ringSpeed;

  let c = cos(theta);
  let s = sin(theta);
  let radial = vec2f(c, s);
  let tangent = vec2f(-s, c);

  let glyphCenter = u.center.xy + radial * g.radius;

  // Outward traveling radial/spiral wave warped by 2D fBM noise for organic holes
  let rNorm = g.radius / max(u.res.w, 1.0);
  let noiseMix = u.pointerMeta.y;
  let t = u.anim.x;

  // Seamless Cartesian coordinates (no seam at theta = 0)
  let p = radial * (rNorm * (2.3 + u.anim.w * 0.55));
  let warp = fbm2(p * 1.05 + vec2f(t * 0.22, -t * 0.17));
  let holeField = fbm2(
    p * 1.45 + vec2f(warp * 2.35 - t * 0.14, -warp * 1.95 + t * 0.19)
  );
  // Secondary higher-frequency pocket breaks
  let pocket = noise2d(p * 2.6 - vec2f(t * 0.25, t * 0.18));

  let waveArg = rNorm * u.anim.w * TAU - t + theta * u.anim.z + (warp - 0.5) * 5.2 * noiseMix;
  let baseWave = clamp(0.5 + 0.5 * cos(waveArg), 0.0, 1.0);

  // Carve organic dark holes & drifting bright islands across the rings
  let holeMask = smoothstep(0.28, 0.72, holeField * 0.78 + pocket * 0.22);
  let organicWave = baseWave * mix(1.0, holeMask * 1.35, noiseMix);
  let raw = clamp(mix(baseWave, organicWave, noiseMix), 0.0, 1.0);
  let shaped = pow(raw, u.style.x);

  // Subtle tactile scale swell around pointer
  let dp = glyphCenter - u.center.zw;
  let ptrBoost = u.pointerMeta.x * exp(-dot(dp, dp) / (155.0 * 155.0)) * 0.42;
  let scale = clamp(mix(u.style.z, u.style.w, shaped) + ptrBoost, 0.0, 1.38);

  // Collapse sub-visible trough glyphs to zero-area so fragment shader skips them
  let vis = smoothstep(0.055, 0.22, scale);
  let glyphPx = u.res.z * 1.12 * scale * select(0.0, 1.0, vis > 0.002);

  let worldPx = glyphCenter + tangent * (local.x * glyphPx) - radial * (local.y * glyphPx);
  let ndcX = (worldPx.x / max(u.res.x, 1.0)) * 2.0 - 1.0;
  let ndcY = 1.0 - (worldPx.y / max(u.res.y, 1.0)) * 2.0;

  let slot = u32(g.glyphSlot + 0.5);
  let col = slot % ATLAS_COLS;
  let row = slot / ATLAS_COLS;
  let cornerUV = local + vec2f(0.5, 0.5);
  let pad = 0.015;
  let paddedUV = mix(vec2f(pad), vec2f(1.0 - pad), cornerUV);
  let uv = (vec2f(f32(col), f32(row)) + paddedUV) / vec2f(ATLAS_COLS_F, ATLAS_ROWS_F);

  var out: VertOut;
  out.pos = vec4f(ndcX, ndcY, 0.0, 1.0);
  out.uv = uv;
  out.crest = clamp(shaped + ptrBoost * 0.8, 0.0, 1.0);
  out.vis = vis;
  return out;
}

@fragment
fn fsGlyph(in: VertOut) -> @location(0) vec4f {
  if (in.vis < 0.01) {
    discard;
  }

  let sampleA = textureSampleLevel(atlasTex, atlasSamp, in.uv, 0.0).a;
  if (sampleA < 0.02) {
    discard;
  }

  let hasAccent = u.fgColor.w;
  let isLight = u.accentColor.w;
  let scanline = 0.95 + 0.05 * sin(in.pos.y * 1.35);

  // Subtle accent highlight on peak wave crests in 2-ink palettes
  let accentMix = smoothstep(0.68, 1.0, in.crest) * 0.55 * hasAccent;
  let ink = mix(u.fgColor.rgb, u.accentColor.rgb, accentMix) * scanline;
  let alpha = clamp(
    sampleA * in.vis * mix(0.96, 0.92, isLight),
    0.0,
    1.0,
  );
  return vec4f(ink * alpha, alpha);
}
`

function readCssRgb(varName: string): [number, number, number] {
  const probe = document.createElement('span')
  probe.style.color = `var(${varName})`
  probe.style.display = 'none'
  document.documentElement.appendChild(probe)
  const raw = getComputedStyle(probe).color
  probe.remove()
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const ctx = canvas.getContext('2d')
  if (!ctx) return [0.9, 0.9, 0.9]
  ctx.fillStyle = raw
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  return [r / 255, g / 255, b / 255]
}

function rgbDiffers(
  a: [number, number, number],
  b: [number, number, number],
): boolean {
  return (
    Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 0.08
  )
}

function readIsLight(): number {
  const explicit = document.documentElement.dataset.theme
  if (explicit === 'light') return 1
  if (explicit === 'dark') return 0
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 1 : 0
}

function normalizeWord(raw: string): string {
  const trimmed = raw.trim().toUpperCase().slice(0, 18)
  return trimmed.length > 0 ? trimmed : DEFAULT_WORD
}

function buildGlyphAtlas(
  atlasCanvas: HTMLCanvasElement,
  word: string,
): Map<string, number> {
  const ctx = atlasCanvas.getContext('2d')
  const map = new Map<string, number>()
  if (!ctx) return map

  ctx.clearRect(0, 0, ATLAS_W, ATLAS_H)
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font =
    "600 84px 'Switzer', 'Geist Mono Variable', system-ui, -apple-system, sans-serif"

  const chars = Array.from(word)
  for (const ch of chars) {
    if (ch === ' ' || map.has(ch)) continue
    if (map.size >= MAX_GLYPHS) break
    const slot = map.size
    map.set(ch, slot)

    const col = slot % ATLAS_COLS
    const row = Math.floor(slot / ATLAS_COLS)
    const cx = col * CELL_SIZE + CELL_SIZE * 0.5
    const cy = row * CELL_SIZE + CELL_SIZE * 0.52
    ctx.fillText(ch, cx, cy)
  }

  return map
}

function buildRingInstances(
  width: number,
  height: number,
  word: string,
  glyphMap: Map<string, number>,
  outData: Float32Array,
): { count: number; ringStep: number; maxRadius: number } {
  const token = Array.from(`${word} `)
  const tokenLen = token.length
  const minDim = Math.min(width, height)
  const ringStep = Math.min(22, Math.max(15, minDim * 0.026))
  const maxRadius = Math.hypot(width * 0.5, height * 0.5) * 1.24
  const charStep = ringStep * 0.68
  const startRadius = ringStep * 1.15
  const goldenAngle = 2.399963229728653

  let count = 0
  let ringIdx = 0

  for (let radius = startRadius; radius <= maxRadius; radius += ringStep) {
    const circumference = Math.PI * 2 * radius
    const rawSlots = Math.max(tokenLen, Math.round(circumference / charStep))
    const copies = Math.max(1, Math.round(rawSlots / tokenLen))
    const totalSlots = copies * tokenLen
    const angleStep = (Math.PI * 2) / totalSlots
    const ringOffset = ringIdx * goldenAngle

    for (let i = 0; i < totalSlots; i++) {
      if (count >= MAX_INSTANCES) {
        return { count, ringStep, maxRadius }
      }
      const ch = token[i % tokenLen]
      if (ch === ' ') continue
      const slot = glyphMap.get(ch)
      if (slot === undefined) continue

      const base = count * 4
      outData[base] = ringIdx
      outData[base + 1] = radius
      outData[base + 2] = ringOffset + i * angleStep
      outData[base + 3] = slot
      count++
    }

    ringIdx++
  }

  return { count, ringStep, maxRadius }
}

export function OrbitalTypeCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [unsupported, setUnsupported] = useState(false)
  const [presetIdx, setPresetIdx] = useState(0)
  const [word, setWord] = useState(DEFAULT_WORD)
  const [waveFreqVal, setWaveFreqVal] = useState(PRESETS[0].waveFreq)
  const [speedVal, setSpeedVal] = useState(PRESETS[0].waveSpeed)
  const [spinVal, setSpinVal] = useState(PRESETS[0].spinSpeed)

  const controlRef = useRef({
    word: DEFAULT_WORD,
    wordDirty: true,
    spiralArms: PRESETS[0].spiralArms,
    waveFreq: PRESETS[0].waveFreq,
    targetWaveFreq: PRESETS[0].waveFreq,
    waveSpeed: PRESETS[0].waveSpeed,
    targetWaveSpeed: PRESETS[0].waveSpeed,
    spinSpeed: PRESETS[0].spinSpeed,
    targetSpinSpeed: PRESETS[0].spinSpeed,
    sharpness: PRESETS[0].sharpness,
    targetSharpness: PRESETS[0].sharpness,
    noiseMix: PRESETS[0].noiseMix,
    targetNoiseMix: PRESETS[0].noiseMix,
    altSpin: PRESETS[0].altSpin,
    centerOffsetX: 0,
    centerOffsetY: 0,
    targetCenterOffsetX: 0,
    targetCenterOffsetY: 0,
  })

  const selectPreset = (idx: number) => {
    const p = PRESETS[idx]
    setPresetIdx(idx)
    setWaveFreqVal(p.waveFreq)
    setSpeedVal(p.waveSpeed)
    setSpinVal(p.spinSpeed)
    controlRef.current.spiralArms = p.spiralArms
    controlRef.current.targetWaveFreq = p.waveFreq
    controlRef.current.targetWaveSpeed = p.waveSpeed
    controlRef.current.targetSpinSpeed = p.spinSpeed
    controlRef.current.targetSharpness = p.sharpness
    controlRef.current.targetNoiseMix = p.noiseMix
    controlRef.current.altSpin = p.altSpin
    vhsAudio.playClick(1040)
  }

  const handleWordChange = (next: string) => {
    setWord(next)
    controlRef.current.word = normalizeWord(next)
    controlRef.current.wordDirty = true
  }

  const handleWaveFreqChange = (next: number) => {
    setWaveFreqVal(next)
    controlRef.current.targetWaveFreq = next
  }

  const handleSpeedChange = (next: number) => {
    setSpeedVal(next)
    controlRef.current.targetWaveSpeed = next
  }

  const handleSpinChange = (next: number) => {
    setSpinVal(next)
    controlRef.current.targetSpinSpeed = next
  }

  const resetOrbital = () => {
    const p = PRESETS[presetIdx]
    setWaveFreqVal(p.waveFreq)
    setSpeedVal(p.waveSpeed)
    setSpinVal(p.spinSpeed)
    controlRef.current.targetWaveFreq = p.waveFreq
    controlRef.current.targetWaveSpeed = p.waveSpeed
    controlRef.current.targetSpinSpeed = p.spinSpeed
    controlRef.current.targetSharpness = p.sharpness
    controlRef.current.targetNoiseMix = p.noiseMix
    controlRef.current.targetCenterOffsetX = 0
    controlRef.current.targetCenterOffsetY = 0
    vhsAudio.playClick(820)
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    if (typeof navigator === 'undefined' || !('gpu' in navigator)) {
      setUnsupported(true)
      return
    }

    let disposed = false
    let rafId = 0
    let cleanup: (() => void) | undefined

    const setup = async () => {
      try {
        const root = await tgpu.init()
        if (disposed) {
          root.destroy()
          return
        }

        const device = root.device
        const ctx = canvas.getContext('webgpu')
        if (!ctx) {
          root.destroy()
          setUnsupported(true)
          return
        }

        const format = navigator.gpu.getPreferredCanvasFormat()
        ctx.configure({ device, format, alphaMode: 'premultiplied' })

        const uniformBuffer = root.createUniform(OrbitalUniforms)
        const instanceData = new Float32Array(MAX_INSTANCES * 4)
        const instanceBuffer = device.createBuffer({
          size: instanceData.byteLength,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        })

        const atlasCanvas = document.createElement('canvas')
        atlasCanvas.width = ATLAS_W
        atlasCanvas.height = ATLAS_H

        const atlasTex = device.createTexture({
          size: [ATLAS_W, ATLAS_H],
          format: 'rgba8unorm',
          usage:
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.RENDER_ATTACHMENT,
        })

        const atlasSamp = device.createSampler({
          magFilter: 'linear',
          minFilter: 'linear',
          addressModeU: 'clamp-to-edge',
          addressModeV: 'clamp-to-edge',
        })

        const shaderModule = device.createShaderModule({
          code: ORBITAL_TYPE_WGSL,
        })

        const pipeline = device.createRenderPipeline({
          layout: 'auto',
          vertex: {
            module: shaderModule,
            entryPoint: 'vsGlyph',
          },
          fragment: {
            module: shaderModule,
            entryPoint: 'fsGlyph',
            targets: [
              {
                format,
                blend: {
                  color: {
                    srcFactor: 'one',
                    dstFactor: 'one-minus-src-alpha',
                    operation: 'add',
                  },
                  alpha: {
                    srcFactor: 'one',
                    dstFactor: 'one-minus-src-alpha',
                    operation: 'add',
                  },
                },
              },
            ],
          },
          primitive: { topology: 'triangle-list' },
        })

        const bindGroup = device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [
            {
              binding: 0,
              resource: { buffer: root.unwrap(uniformBuffer.buffer) },
            },
            { binding: 1, resource: { buffer: instanceBuffer } },
            { binding: 2, resource: atlasTex.createView() },
            { binding: 3, resource: atlasSamp },
          ],
        })

        let width = 1
        let height = 1
        let instanceCount = 0
        let ringStep = 18
        let maxRadius = 600
        let glyphMap = new Map<string, number>()

        const rebuildGeometry = () => {
          const result = buildRingInstances(
            width,
            height,
            controlRef.current.word,
            glyphMap,
            instanceData,
          )
          instanceCount = result.count
          ringStep = result.ringStep
          maxRadius = result.maxRadius
          if (instanceCount > 0) {
            device.queue.writeBuffer(
              instanceBuffer,
              0,
              instanceData.buffer,
              0,
              instanceCount * 4 * 4,
            )
          }
        }

        const rebuildAtlasAndGeometry = () => {
          glyphMap = buildGlyphAtlas(atlasCanvas, controlRef.current.word)
          device.queue.copyExternalImageToTexture(
            { source: atlasCanvas },
            { texture: atlasTex },
            [ATLAS_W, ATLAS_H],
          )
          rebuildGeometry()
          controlRef.current.wordDirty = false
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
          rebuildGeometry()
        }

        // Ensure Switzer variable font is loaded before first crisp atlas render
        const ensureFont = async () => {
          if (!('fonts' in document)) return
          try {
            await document.fonts.load(
              "600 84px 'Switzer'",
              controlRef.current.word,
            )
            await document.fonts.ready
          } catch {
            // Fallback font already rendered
          }
          if (!disposed) {
            controlRef.current.wordDirty = true
          }
        }

        resize()
        rebuildAtlasAndGeometry()
        void ensureFont()

        let fg = readCssRgb('--foreground')
        let accent = readCssRgb('--accent')
        let hasAccent = rgbDiffers(fg, accent) ? 1 : 0
        let isLight = readIsLight()
        let paused = document.documentElement.dataset.vhs === 'paused'
        let vhsSpeed = Number(document.documentElement.dataset.vhsSpeed) || 1
        const reducedMotion = window.matchMedia(
          '(prefers-reduced-motion: reduce)',
        )
        const darkMedia = window.matchMedia('(prefers-color-scheme: dark)')

        const refreshTheme = () => {
          fg = readCssRgb('--foreground')
          accent = readCssRgb('--accent')
          hasAccent = rgbDiffers(fg, accent) ? 1 : 0
          isLight = readIsLight()
          paused = document.documentElement.dataset.vhs === 'paused'
          vhsSpeed = Number(document.documentElement.dataset.vhsSpeed) || 1
        }

        const observer = new MutationObserver(refreshTheme)
        observer.observe(document.documentElement, {
          attributes: true,
          attributeFilter: [
            'data-theme',
            'data-palette',
            'data-vhs',
            'data-vhs-speed',
          ],
        })
        darkMedia.addEventListener('change', refreshTheme)

        const pointer = {
          x: width * 0.5,
          y: height * 0.5,
          active: false,
          down: false,
          startX: 0,
          startY: 0,
          startOffX: 0,
          startOffY: 0,
        }

        const updatePointer = (e: PointerEvent) => {
          const rect = canvas.getBoundingClientRect()
          pointer.x = e.clientX - rect.left
          pointer.y = e.clientY - rect.top
        }

        const onPointerDown = (e: PointerEvent) => {
          if (e.button !== 0) return
          updatePointer(e)
          pointer.down = true
          pointer.active = true
          pointer.startX = e.clientX
          pointer.startY = e.clientY
          pointer.startOffX = controlRef.current.targetCenterOffsetX
          pointer.startOffY = controlRef.current.targetCenterOffsetY
          canvas.setPointerCapture(e.pointerId)
          vhsAudio.playClick(960)
        }

        const onPointerMove = (e: PointerEvent) => {
          updatePointer(e)
          pointer.active = true
          if (!pointer.down) return
          const maxShiftX = width * 0.24
          const maxShiftY = height * 0.24
          controlRef.current.targetCenterOffsetX = Math.max(
            -maxShiftX,
            Math.min(
              maxShiftX,
              pointer.startOffX + (e.clientX - pointer.startX),
            ),
          )
          controlRef.current.targetCenterOffsetY = Math.max(
            -maxShiftY,
            Math.min(
              maxShiftY,
              pointer.startOffY + (e.clientY - pointer.startY),
            ),
          )
        }

        const onPointerUp = (e: PointerEvent) => {
          if (pointer.down && canvas.hasPointerCapture(e.pointerId)) {
            canvas.releasePointerCapture(e.pointerId)
          }
          pointer.down = false
        }

        const onPointerLeave = () => {
          if (!pointer.down) pointer.active = false
        }

        const onDoubleClick = () => {
          controlRef.current.targetCenterOffsetX = 0
          controlRef.current.targetCenterOffsetY = 0
          vhsAudio.playClick(820)
        }

        const onKeyDown = (e: KeyboardEvent) => {
          if (
            document.activeElement instanceof HTMLInputElement ||
            document.activeElement instanceof HTMLTextAreaElement
          ) {
            return
          }
          if (e.key === 'r' || e.key === 'R') {
            resetOrbital()
          }
        }

        window.addEventListener('resize', resize, { passive: true })
        window.addEventListener('keydown', onKeyDown)
        canvas.addEventListener('pointerdown', onPointerDown)
        canvas.addEventListener('pointermove', onPointerMove, { passive: true })
        canvas.addEventListener('pointerleave', onPointerLeave, {
          passive: true,
        })
        canvas.addEventListener('dblclick', onDoubleClick)
        window.addEventListener('pointerup', onPointerUp, { passive: true })
        window.addEventListener('pointercancel', onPointerUp, { passive: true })

        let wavePhase = 0
        let rotPhase = 0
        let smoothPointerActive = 0
        let lastTime = performance.now()
        let lastRender = 0

        const frame = (now: number) => {
          if (disposed) return
          rafId = window.requestAnimationFrame(frame)

          const activeRate =
            pointer.down || pointer.active || isLabCaptureActive()
              ? 1000 / 60
              : 1000 / 30
          if (now - lastRender < activeRate - 1) return
          lastRender = now

          const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
          lastTime = now

          const ctrl = controlRef.current
          if (ctrl.wordDirty) {
            rebuildAtlasAndGeometry()
          }

          const damp = 1 - Math.exp(-8 * dt)
          ctrl.waveFreq += (ctrl.targetWaveFreq - ctrl.waveFreq) * damp
          ctrl.waveSpeed += (ctrl.targetWaveSpeed - ctrl.waveSpeed) * damp
          ctrl.spinSpeed += (ctrl.targetSpinSpeed - ctrl.spinSpeed) * damp
          ctrl.sharpness += (ctrl.targetSharpness - ctrl.sharpness) * damp
          ctrl.noiseMix += (ctrl.targetNoiseMix - ctrl.noiseMix) * damp
          ctrl.centerOffsetX +=
            (ctrl.targetCenterOffsetX - ctrl.centerOffsetX) * damp
          ctrl.centerOffsetY +=
            (ctrl.targetCenterOffsetY - ctrl.centerOffsetY) * damp

          const targetPtr = pointer.active ? 1 : 0
          smoothPointerActive += (targetPtr - smoothPointerActive) * damp

          if (!paused && !reducedMotion.matches) {
            wavePhase += dt * ctrl.waveSpeed * vhsSpeed
            rotPhase += dt * ctrl.spinSpeed * vhsSpeed
          }

          uniformBuffer.write({
            res: d.vec4f(width, height, ringStep, maxRadius),
            fgColor: d.vec4f(fg[0], fg[1], fg[2], hasAccent),
            accentColor: d.vec4f(accent[0], accent[1], accent[2], isLight),
            anim: d.vec4f(wavePhase, rotPhase, ctrl.spiralArms, ctrl.waveFreq),
            style: d.vec4f(ctrl.sharpness, ctrl.altSpin ? 1 : 0, 0.03, 1.05),
            center: d.vec4f(
              width * 0.5 + ctrl.centerOffsetX,
              height * 0.5 + ctrl.centerOffsetY,
              pointer.x,
              pointer.y,
            ),
            pointerMeta: d.vec4f(smoothPointerActive, ctrl.noiseMix, 0, 0),
          })

          const encoder = device.createCommandEncoder()
          const pass = encoder.beginRenderPass({
            colorAttachments: [
              {
                view: ctx.getCurrentTexture().createView(),
                clearValue: { r: 0, g: 0, b: 0, a: 0 },
                loadOp: 'clear',
                storeOp: 'store',
              },
            ],
          })

          if (instanceCount > 0) {
            pass.setPipeline(pipeline)
            pass.setBindGroup(0, bindGroup)
            pass.draw(6, instanceCount)
          }

          pass.end()
          device.queue.submit([encoder.finish()])
          notifyLabCanvasFrame(canvas)
        }

        cleanup = () => {
          if (rafId) window.cancelAnimationFrame(rafId)
          observer.disconnect()
          darkMedia.removeEventListener('change', refreshTheme)
          window.removeEventListener('resize', resize)
          window.removeEventListener('keydown', onKeyDown)
          canvas.removeEventListener('pointerdown', onPointerDown)
          canvas.removeEventListener('pointermove', onPointerMove)
          canvas.removeEventListener('pointerleave', onPointerLeave)
          canvas.removeEventListener('dblclick', onDoubleClick)
          window.removeEventListener('pointerup', onPointerUp)
          window.removeEventListener('pointercancel', onPointerUp)
          instanceBuffer.destroy()
          atlasTex.destroy()
          root.destroy()
        }

        rafId = window.requestAnimationFrame(frame)
      } catch {
        setUnsupported(true)
      }
    }

    void setup()

    return () => {
      disposed = true
      if (rafId) window.cancelAnimationFrame(rafId)
      cleanup?.()
    }
  }, [])

  if (unsupported) {
    return (
      <LabStage ariaLabel="Orbital Type Wave WebGPU experiment">
        <div className="text-2xs uppercase tracking-widest text-foreground/45">
          WEBGPU REQUIRED
        </div>
      </LabStage>
    )
  }

  return (
    <LabStage
      ariaLabel="Orbital Type Wave WebGPU experiment"
      controls={
        <div className="flex w-full flex-col items-center gap-1.5 rounded-xl border border-foreground/10 bg-background/55 px-3.5 py-2 text-3xs uppercase tracking-[0.18em] backdrop-blur-[2px]">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            {PRESETS.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => selectPreset(i)}
                className={[
                  'hover:animate-vhs-glitch cursor-pointer transition-colors',
                  i === presetIdx
                    ? 'text-foreground'
                    : 'text-foreground/40 hover:text-foreground',
                ].join(' ')}
              >
                {i === presetIdx ? `[${p.label}]` : p.label}
              </button>
            ))}
            <span className="hidden text-foreground/20 sm:inline">|</span>
            <label className="flex items-center gap-1.5">
              <span className="sr-only">Orbital word</span>
              <input
                type="text"
                value={word}
                maxLength={18}
                onChange={(e) => handleWordChange(e.target.value)}
                placeholder={DEFAULT_WORD}
                className="w-24 border-b border-foreground/20 bg-transparent px-1 py-0.5 text-3xs uppercase tracking-[0.14em] text-foreground outline-none placeholder:text-foreground/30 focus:border-foreground/60 sm:w-32"
              />
            </label>
            <span className="text-foreground/20">|</span>
            <button
              type="button"
              onClick={resetOrbital}
              className="hover:animate-vhs-glitch cursor-pointer text-foreground/40 transition-colors hover:text-foreground"
            >
              RESET
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-foreground/10 pt-1.5">
            <label className="flex items-center gap-1.5 text-foreground/55">
              <span>WAVE</span>
              <input
                type="range"
                min={1.0}
                max={7.0}
                step={0.1}
                value={waveFreqVal}
                onChange={(e) => handleWaveFreqChange(Number(e.target.value))}
                className="h-1 w-16 cursor-pointer accent-foreground sm:w-20"
              />
              <span className="w-7 text-right tabular-nums text-foreground/75">
                {waveFreqVal.toFixed(1)}
              </span>
            </label>
            <label className="flex items-center gap-1.5 text-foreground/55">
              <span>SPEED</span>
              <input
                type="range"
                min={0}
                max={4}
                step={0.05}
                value={speedVal}
                onChange={(e) => handleSpeedChange(Number(e.target.value))}
                className="h-1 w-16 cursor-pointer accent-foreground sm:w-20"
              />
              <span className="w-7 text-right tabular-nums text-foreground/75">
                {speedVal.toFixed(1)}
              </span>
            </label>
            <label className="flex items-center gap-1.5 text-foreground/55">
              <span>SPIN</span>
              <input
                type="range"
                min={-1.0}
                max={1.0}
                step={0.02}
                value={spinVal}
                onChange={(e) => handleSpinChange(Number(e.target.value))}
                className="h-1 w-16 cursor-pointer accent-foreground sm:w-20"
              />
              <span className="w-8 text-right tabular-nums text-foreground/75">
                {spinVal.toFixed(2)}
              </span>
            </label>
          </div>
        </div>
      }
    >
      <canvas
        ref={canvasRef}
        className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
      />
    </LabStage>
  )
}
