import { useEffect, useRef, useState } from 'react'
import tgpu from 'typegpu'
import * as d from 'typegpu/data'
import { notifyLabCanvasFrame } from '../../lib/lab-capture'
import { vhsAudio } from '../../lib/vhs-audio'
import { LabStage } from './LabStage'

type WaveMode = 'single' | 'stack' | 'harmonic'

interface WavePreset {
  id: WaveMode
  label: string
  amp: number
  freq: number
  speed: number
  ribbons: number
  ribbonH: number
  harmonic: number
  repeat: boolean
}

const PRESETS: ReadonlyArray<WavePreset> = [
  {
    id: 'single',
    label: 'SINGLE',
    amp: 0.22,
    freq: 2.9,
    speed: 1.35,
    ribbons: 1,
    ribbonH: 0.52,
    harmonic: 0,
    repeat: false,
  },
  {
    id: 'stack',
    label: 'STACK',
    amp: 0.13,
    freq: 3.4,
    speed: 1.15,
    ribbons: 3,
    ribbonH: 0.25,
    harmonic: 0,
    repeat: true,
  },
  {
    id: 'harmonic',
    label: 'HARMONIC',
    amp: 0.19,
    freq: 2.4,
    speed: 1.2,
    ribbons: 1,
    ribbonH: 0.48,
    harmonic: 0.42,
    repeat: false,
  },
]

const DEFAULT_TEXT = 'SINE WAVEFORM'
const COLS = 200
const ROWS = 10
const SAMPLES_PER_RIBBON = COLS + 1
const MAX_RIBBONS = 3
const TEX_W = 2048
const TEX_H = 512

const WaveUniforms = d.struct({
  res: d.vec4f, // width, height, aspect, isLight
  fgColor: d.vec4f, // r, g, b, hasAccent
  accentColor: d.vec4f, // r, g, b, time
  params: d.vec4f, // ribbonH, repeatMode (0/1), showGuide (0/1), ribbonCount
})

const SINE_TYPE_WGSL = /* wgsl */ `
struct WaveUniforms {
  res: vec4f,
  fgColor: vec4f,
  accentColor: vec4f,
  params: vec4f,
};

struct CurveSample {
  pos: vec2f,
  normal: vec2f,
  uArc: f32,
  curvature: f32,
  pad0: f32,
  pad1: f32,
};

@group(0) @binding(0) var<uniform> u: WaveUniforms;
@group(0) @binding(1) var<storage, read> samples: array<CurveSample>;
@group(0) @binding(2) var textTex: texture_2d<f32>;
@group(0) @binding(3) var textSamp: sampler;

const COLS: u32 = ${COLS}u;
const ROWS: u32 = ${ROWS}u;
const STRIDE: u32 = ${SAMPLES_PER_RIBBON}u;

struct RibbonVertOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
  @location(1) curv: f32,
  @location(2) edgeFade: f32,
};

@vertex
fn vsRibbon(
  @builtin(vertex_index) vIdx: u32,
  @builtin(instance_index) instIdx: u32,
) -> RibbonVertOut {
  let cellIdx = vIdx / 6u;
  let corner = vIdx % 6u;
  let col = cellIdx % COLS;
  let row = cellIdx / COLS;

  var dx: u32 = 0u;
  var dy: u32 = 0u;
  if (corner == 1u || corner == 3u || corner == 4u) {
    dx = 1u;
  }
  if (corner == 2u || corner == 4u || corner == 5u) {
    dy = 1u;
  }

  let sampleIdx = instIdx * STRIDE + col + dx;
  let s = samples[sampleIdx];
  let vFrac = f32(row + dy) / f32(ROWS);

  // Place text baseline directly above the sine line (normal points downward in screen space)
  let ribbonH = u.params.x;
  let baselineGap = 0.012;
  let vOffset = -(1.0 - vFrac) * ribbonH - baselineGap;
  let bend = s.curvature * vOffset;
  let safeScale = select(1.0, 1.0 / (1.0 + (bend - 0.55) * 1.4), bend > 0.55);
  let worldPos = s.pos + s.normal * (vOffset * safeScale);

  let aspect = u.res.z;
  let ndcX = worldPos.x / max(aspect, 0.001);
  let ndcY = -worldPos.y;

  var out: RibbonVertOut;
  out.pos = vec4f(ndcX, ndcY, 0.0, 1.0);
  out.uv = vec2f(s.uArc, vFrac);
  out.curv = s.curvature;
  out.edgeFade = 1.0 - smoothstep(0.84, 1.0, abs(ndcX));
  return out;
}

@fragment
fn fsRibbon(in: RibbonVertOut) -> @location(0) vec4f {
  let repeatMode = u.params.y > 0.5;
  var uv = in.uv;
  if (repeatMode) {
    uv.x = fract(uv.x);
  } else if (uv.x < 0.002 || uv.x > 0.998 || uv.y < 0.002 || uv.y > 0.998) {
    discard;
  }

  let sampleA = textureSampleLevel(textTex, textSamp, uv, 0.0).a;
  if (sampleA < 0.01) {
    discard;
  }

  let isLight = u.res.w;
  let hasAccent = u.fgColor.w;
  let scanline = 0.95 + 0.05 * sin(in.pos.y * 1.35);

  // Subtle 2-ink crest highlight tied to wave curvature (echoes Riso/Zine accent ink)
  let curvGlow = clamp(abs(in.curv) * 0.24, 0.0, 0.72) * hasAccent;
  let ink = mix(u.fgColor.rgb, u.accentColor.rgb, curvGlow) * scanline;
  let alpha = clamp(sampleA * mix(0.96, 0.92, isLight) * in.edgeFade, 0.0, 1.0);
  return vec4f(ink * alpha, alpha);
}

struct GuideVertOut {
  @builtin(position) pos: vec4f,
  @location(0) edgeFade: f32,
};

@vertex
fn vsGuide(
  @builtin(vertex_index) vIdx: u32,
  @builtin(instance_index) instIdx: u32,
) -> GuideVertOut {
  let segIdx = vIdx / 6u;
  let corner = vIdx % 6u;
  var dx: u32 = 0u;
  var side: f32 = -1.0;
  if (corner == 1u || corner == 3u || corner == 4u) {
    dx = 1u;
  }
  if (corner == 2u || corner == 4u || corner == 5u) {
    side = 1.0;
  }

  let sampleIdx = instIdx * STRIDE + segIdx + dx;
  let s = samples[sampleIdx];
  let thickness = 1.5 / max(u.res.y, 1.0);
  let worldPos = s.pos + s.normal * (side * thickness);

  let aspect = u.res.z;
  let ndcX = worldPos.x / max(aspect, 0.001);
  let ndcY = -worldPos.y;

  var out: GuideVertOut;
  out.pos = vec4f(ndcX, ndcY, 0.0, 1.0);
  out.edgeFade = 1.0 - smoothstep(0.82, 1.0, abs(ndcX));
  return out;
}

@fragment
fn fsGuide(in: GuideVertOut) -> @location(0) vec4f {
  let isLight = u.res.w;
  let hasAccent = u.fgColor.w;
  let baseCol = mix(u.fgColor.rgb, u.accentColor.rgb, 0.5 * hasAccent);
  let alpha = mix(0.28, 0.3, isLight) * in.edgeFade;
  return vec4f(baseCol * alpha, alpha);
}
`

function readCssRgb(cssVar: string): [number, number, number] {
  const probe = document.createElement('span')
  probe.style.color = `var(${cssVar})`
  probe.style.display = 'none'
  document.body.appendChild(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()

  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const ctx = canvas.getContext('2d')
  if (!ctx) return [0.95, 0.95, 0.95]
  ctx.fillStyle = computed
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  return [r / 255, g / 255, b / 255]
}

function rgbDiffers(a: [number, number, number], b: [number, number, number]) {
  return (
    Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 0.04
  )
}

function renderTextToCanvas(
  canvas: HTMLCanvasElement,
  rawText: string,
  repeat: boolean,
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return 1.8

  ctx.clearRect(0, 0, TEX_W, TEX_H)
  const clean = (rawText.trim() || DEFAULT_TEXT).toUpperCase()
  const display = repeat ? `${clean} · ` : clean

  const fontStack =
    "'Swissposters', 'Apple SD Gothic Neo', 'Noto Sans KR', Impact, sans-serif"
  let fontSize = 440
  ctx.font = `900 ${fontSize}px ${fontStack}`
  let measured = ctx.measureText(display).width

  const maxTargetW = repeat ? TEX_W * 0.94 : TEX_W * 0.92
  if (measured > maxTargetW) {
    fontSize = Math.max(120, Math.floor((fontSize * maxTargetW) / measured))
    ctx.font = `900 ${fontSize}px ${fontStack}`
    measured = ctx.measureText(display).width
  }

  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'

  // Slight tracking expansion keeps deformed letters breathing nicely in troughs
  if ('letterSpacing' in ctx) {
    ;(
      ctx as CanvasRenderingContext2D & { letterSpacing: string }
    ).letterSpacing = `${Math.round(fontSize * 0.025)}px`
  }

  ctx.fillText(display, TEX_W * 0.5, TEX_H * 0.91)

  // Return aspect ratio of the rendered text strip so arc-length mapping preserves glyph proportions
  return TEX_W / TEX_H
}

export function SineTypeCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [presetIdx, setPresetIdx] = useState(0)
  const [text, setText] = useState(DEFAULT_TEXT)
  const [ampVal, setAmpVal] = useState(PRESETS[0].amp)
  const [freqVal, setFreqVal] = useState(PRESETS[0].freq)
  const [speedVal, setSpeedVal] = useState(PRESETS[0].speed)
  const [showGuide, setShowGuide] = useState(true)
  const [unsupported, setUnsupported] = useState(false)

  const controlRef = useRef({
    presetIdx: 0,
    amp: PRESETS[0].amp,
    targetAmp: PRESETS[0].amp,
    freq: PRESETS[0].freq,
    targetFreq: PRESETS[0].freq,
    speed: PRESETS[0].speed,
    ribbons: PRESETS[0].ribbons,
    ribbonH: PRESETS[0].ribbonH,
    harmonic: PRESETS[0].harmonic,
    repeat: PRESETS[0].repeat,
    showGuide: true,
    text: DEFAULT_TEXT,
    textDirty: true,
  })

  const selectPreset = (idx: number) => {
    const p = PRESETS[idx]
    setPresetIdx(idx)
    setAmpVal(p.amp)
    setFreqVal(p.freq)
    setSpeedVal(p.speed)
    const c = controlRef.current
    const repeatChanged = c.repeat !== p.repeat
    c.presetIdx = idx
    c.targetAmp = p.amp
    c.targetFreq = p.freq
    c.speed = p.speed
    c.ribbons = p.ribbons
    c.ribbonH = p.ribbonH
    c.harmonic = p.harmonic
    c.repeat = p.repeat
    if (repeatChanged) c.textDirty = true
    vhsAudio.playClick(960 + idx * 60)
  }

  const handleAmpChange = (value: number) => {
    setAmpVal(value)
    controlRef.current.targetAmp = value
  }

  const handleFreqChange = (value: number) => {
    setFreqVal(value)
    controlRef.current.targetFreq = value
  }

  const handleSpeedChange = (value: number) => {
    setSpeedVal(value)
    controlRef.current.speed = value
  }

  const handleTextChange = (value: string) => {
    setText(value)
    controlRef.current.text = value
    controlRef.current.textDirty = true
    if (typeof document !== 'undefined' && 'fonts' in document) {
      void document.fonts
        .load(`900 120px 'Swissposters'`, value)
        .then((loaded) => {
          if (loaded.length > 0) {
            controlRef.current.textDirty = true
          }
        })
    }
  }

  const toggleGuide = () => {
    setShowGuide((prev) => {
      const next = !prev
      controlRef.current.showGuide = next
      vhsAudio.playClick(next ? 1020 : 820)
      return next
    })
  }

  const resetWave = () => {
    const p = PRESETS[controlRef.current.presetIdx] ?? PRESETS[0]
    setAmpVal(p.amp)
    setFreqVal(p.freq)
    setSpeedVal(p.speed)
    controlRef.current.targetAmp = p.amp
    controlRef.current.targetFreq = p.freq
    controlRef.current.speed = p.speed
    vhsAudio.playDegauss()
  }

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('gpu' in navigator)) {
      setUnsupported(true)
      return
    }
    const canvas = canvasRef.current
    if (!canvas) return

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
        const context = canvas.getContext('webgpu')
        if (!context) {
          root.destroy()
          setUnsupported(true)
          return
        }

        const format = navigator.gpu.getPreferredCanvasFormat()
        context.configure({
          device,
          format,
          alphaMode: 'premultiplied',
        })

        const uniformBuffer = root.createBuffer(WaveUniforms).$usage('uniform')

        // 8 floats (32 bytes) per CurveSample * 201 samples * 3 ribbons
        const sampleFloats = SAMPLES_PER_RIBBON * MAX_RIBBONS * 8
        const sampleData = new Float32Array(sampleFloats)
        const sampleBuffer = device.createBuffer({
          size: sampleData.byteLength,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        })

        const textCanvas = document.createElement('canvas')
        textCanvas.width = TEX_W
        textCanvas.height = TEX_H

        const textTex = device.createTexture({
          size: [TEX_W, TEX_H, 1],
          format: 'rgba8unorm',
          usage:
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.RENDER_ATTACHMENT,
        })

        const textSamp = device.createSampler({
          magFilter: 'linear',
          minFilter: 'linear',
          addressModeU: 'repeat',
          addressModeV: 'clamp-to-edge',
        })

        const shaderModule = device.createShaderModule({
          code: SINE_TYPE_WGSL,
        })

        const premulBlend: GPUBlendState = {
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
        }

        const ribbonPipeline = device.createRenderPipeline({
          layout: 'auto',
          vertex: { module: shaderModule, entryPoint: 'vsRibbon' },
          fragment: {
            module: shaderModule,
            entryPoint: 'fsRibbon',
            targets: [{ format, blend: premulBlend }],
          },
          primitive: { topology: 'triangle-list' },
        })

        const guidePipeline = device.createRenderPipeline({
          layout: 'auto',
          vertex: { module: shaderModule, entryPoint: 'vsGuide' },
          fragment: {
            module: shaderModule,
            entryPoint: 'fsGuide',
            targets: [{ format, blend: premulBlend }],
          },
          primitive: { topology: 'triangle-list' },
        })

        const bindGroup = device.createBindGroup({
          layout: ribbonPipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: root.unwrap(uniformBuffer) } },
            { binding: 1, resource: { buffer: sampleBuffer } },
            { binding: 2, resource: textTex.createView() },
            { binding: 3, resource: textSamp },
          ],
        })

        const guideBindGroup = device.createBindGroup({
          layout: guidePipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: root.unwrap(uniformBuffer) } },
            { binding: 1, resource: { buffer: sampleBuffer } },
          ],
        })

        const darkMedia = window.matchMedia('(prefers-color-scheme: dark)')
        const reducedMotion = window.matchMedia(
          '(prefers-reduced-motion: reduce)',
        )
        const readIsLight = () => {
          const explicit = document.documentElement.dataset.theme
          if (explicit === 'light') return 1
          if (explicit === 'dark') return 0
          return darkMedia.matches ? 0 : 1
        }

        let fg = readCssRgb('--foreground')
        let accent = readCssRgb('--accent')
        let hasAccent = rgbDiffers(fg, accent) ? 1 : 0
        let isLight = readIsLight()
        let paused = document.documentElement.dataset.vhs === 'paused'
        let vhsSpeed = Number(document.documentElement.dataset.vhsSpeed) || 1

        let width = 1
        let height = 1
        let dpr = Math.min(window.devicePixelRatio || 1, 1.5)
        let simTime = 0
        let wavePhase = 0
        let textAspect = TEX_W / TEX_H

        const pointer = {
          x: 0,
          y: 0,
          active: false,
          down: false,
          startX: 0,
          startY: 0,
          startAmp: PRESETS[0].amp,
          startFreq: PRESETS[0].freq,
        }

        const uploadTextTexture = () => {
          textAspect = renderTextToCanvas(
            textCanvas,
            controlRef.current.text,
            controlRef.current.repeat,
          )
          device.queue.copyExternalImageToTexture(
            { source: textCanvas },
            { texture: textTex },
            [TEX_W, TEX_H],
          )
          controlRef.current.textDirty = false
        }

        // Explicitly trigger Swissposters download since no DOM element on /lab uses it
        void Promise.all([
          document.fonts.load(
            `900 120px 'Swissposters'`,
            'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
          ),
          document.fonts.ready,
        ]).then(() => {
          if (!disposed) {
            controlRef.current.textDirty = true
          }
        })

        const resize = () => {
          const rect = canvas.getBoundingClientRect()
          width = Math.max(1, rect.width)
          height = Math.max(1, rect.height)
          dpr = Math.min(window.devicePixelRatio || 1, 1.5)
          canvas.width = Math.max(1, Math.round(width * dpr))
          canvas.height = Math.max(1, Math.round(height * dpr))
        }
        resize()
        uploadTextTexture()

        const xs = new Float32Array(SAMPLES_PER_RIBBON)
        const ys = new Float32Array(SAMPLES_PER_RIBBON)
        const arc = new Float32Array(SAMPLES_PER_RIBBON)

        const buildCurveSamples = (aspect: number) => {
          const c = controlRef.current
          const ribbonCount = c.ribbons
          const halfSpanX = aspect * 1.12
          const ribbonWorldH = c.ribbonH * (width < 640 ? 0.8 : 1)
          const textArcSpan = ribbonWorldH * textAspect

          for (let r = 0; r < ribbonCount; r++) {
            const baselineBias = ribbonWorldH * 0.44
            const centerOffset =
              ribbonCount === 1
                ? baselineBias
                : baselineBias +
                  (r - (ribbonCount - 1) * 0.5) * (ribbonWorldH * 1.72)
            const phaseOffset = r * 1.45
            const dir = r % 2 === 1 ? -1 : 1
            const phase = wavePhase * dir + phaseOffset

            for (let i = 0; i < SAMPLES_PER_RIBBON; i++) {
              const t = i / COLS
              const x = (t * 2 - 1) * halfSpanX
              let y =
                centerOffset +
                c.amp * Math.sin(x * c.freq + phase) +
                c.harmonic * c.amp * Math.sin(x * c.freq * 2.0 - phase * 1.35)

              // Gentle localized elastic wave response near hovering pointer
              if (pointer.active && !pointer.down) {
                const dx = x - pointer.x * aspect
                const dy = y - pointer.y
                const dist2 = dx * dx + dy * dy
                const bump = Math.exp(-dist2 * 4.5) * 0.12
                y += bump * Math.sin(dx * 5.0 - simTime * 4.0)
              }

              xs[i] = x
              ys[i] = y
              if (i === 0) {
                arc[i] = 0
              } else {
                arc[i] =
                  arc[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1])
              }
            }

            const totalArc = arc[SAMPLES_PER_RIBBON - 1] || 1
            const baseFloatIdx = r * SAMPLES_PER_RIBBON * 8
            const scrollU = c.repeat ? wavePhase * 0.11 * dir : 0

            for (let i = 0; i < SAMPLES_PER_RIBBON; i++) {
              const iPrev = Math.max(0, i - 1)
              const iNext = Math.min(SAMPLES_PER_RIBBON - 1, i + 1)
              const tx = xs[iNext] - xs[iPrev]
              const ty = ys[iNext] - ys[iPrev]
              const tLen = Math.hypot(tx, ty) || 1
              const nx = -ty / tLen
              const ny = tx / tLen

              // Signed curvature k = (x'y'' - y'x'') / (x'^2 + y'^2)^(3/2)
              const xPrev = xs[iPrev]
              const xCurr = xs[i]
              const xNext = xs[iNext]
              const yPrev = ys[iPrev]
              const yCurr = ys[i]
              const yNext = ys[iNext]
              const ddx = xNext - 2 * xCurr + xPrev
              const ddy = yNext - 2 * yCurr + yPrev
              const stepLen = tLen * 0.5 || 1
              const curvature =
                i === 0 || i === SAMPLES_PER_RIBBON - 1
                  ? 0
                  : (tx * 0.5 * ddy - ty * 0.5 * ddx) /
                    Math.max(0.0001, stepLen * stepLen * stepLen)

              const uArc =
                0.5 +
                (arc[i] - totalArc * 0.5) / Math.max(0.001, textArcSpan) +
                scrollU

              const off = baseFloatIdx + i * 8
              sampleData[off] = xCurr
              sampleData[off + 1] = yCurr
              sampleData[off + 2] = nx
              sampleData[off + 3] = ny
              sampleData[off + 4] = uArc
              sampleData[off + 5] = curvature
              sampleData[off + 6] = 0
              sampleData[off + 7] = 0
            }
          }

          device.queue.writeBuffer(
            sampleBuffer,
            0,
            sampleData.buffer,
            0,
            ribbonCount * SAMPLES_PER_RIBBON * 8 * 4,
          )
        }

        let lastNow = performance.now()
        let lastDraw = 0

        const frame = (now: number) => {
          if (disposed) return
          rafId = window.requestAnimationFrame(frame)
          if (document.hidden) return

          // 30fps baseline keeps fans silent, 60fps while dragging for crisp tactile feedback
          const frameBudget = pointer.down ? 16 : 32
          if (now - lastDraw < frameBudget) return
          lastDraw = now

          const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000))
          lastNow = now

          const c = controlRef.current
          if (c.textDirty) {
            uploadTextTexture()
          }

          c.amp += (c.targetAmp - c.amp) * Math.min(1, dt * 10)
          c.freq += (c.targetFreq - c.freq) * Math.min(1, dt * 10)

          if (!paused && !reducedMotion.matches) {
            simTime += dt * vhsSpeed
            wavePhase += dt * c.speed * vhsSpeed
          }

          const aspect = width / Math.max(1, height)
          buildCurveSamples(aspect)

          const ribbonWorldH = c.ribbonH * (width < 640 ? 0.8 : 1)
          uniformBuffer.write({
            res: d.vec4f(width, height, aspect, isLight),
            fgColor: d.vec4f(fg[0], fg[1], fg[2], hasAccent),
            accentColor: d.vec4f(accent[0], accent[1], accent[2], simTime),
            params: d.vec4f(
              ribbonWorldH,
              c.repeat ? 1 : 0,
              c.showGuide ? 1 : 0,
              c.ribbons,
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

          if (c.showGuide) {
            pass.setPipeline(guidePipeline)
            pass.setBindGroup(0, guideBindGroup)
            pass.draw(COLS * 6, c.ribbons)
          }

          pass.setPipeline(ribbonPipeline)
          pass.setBindGroup(0, bindGroup)
          pass.draw(COLS * ROWS * 6, c.ribbons)
          pass.end()

          device.queue.submit([encoder.finish()])
          notifyLabCanvasFrame(canvas)
        }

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

        const updatePointer = (e: PointerEvent) => {
          const rect = canvas.getBoundingClientRect()
          pointer.x =
            ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1
          pointer.y =
            ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1
        }

        const onPointerDown = (e: PointerEvent) => {
          if (e.button !== 0) return
          updatePointer(e)
          pointer.down = true
          pointer.active = true
          pointer.startX = e.clientX
          pointer.startY = e.clientY
          pointer.startAmp = controlRef.current.targetAmp
          pointer.startFreq = controlRef.current.targetFreq
          canvas.setPointerCapture(e.pointerId)
          vhsAudio.playClick(980)
        }

        const onPointerMove = (e: PointerEvent) => {
          updatePointer(e)
          pointer.active = true
          if (!pointer.down) return
          const dx = (e.clientX - pointer.startX) / Math.max(1, width)
          const dy = (pointer.startY - e.clientY) / Math.max(1, height)
          const nextAmp = Math.min(
            0.48,
            Math.max(0.0, pointer.startAmp + dy * 0.75),
          )
          const nextFreq = Math.min(
            7.5,
            Math.max(0.8, pointer.startFreq + dx * 6.5),
          )
          controlRef.current.targetAmp = nextAmp
          controlRef.current.targetFreq = nextFreq
          setAmpVal(nextAmp)
          setFreqVal(nextFreq)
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

        const onKeyDown = (e: KeyboardEvent) => {
          if (
            document.activeElement instanceof HTMLInputElement ||
            document.activeElement instanceof HTMLTextAreaElement
          ) {
            return
          }
          if (e.key === 'r' || e.key === 'R') {
            resetWave()
          }
        }

        window.addEventListener('resize', resize, { passive: true })
        window.addEventListener('keydown', onKeyDown)
        canvas.addEventListener('pointerdown', onPointerDown)
        canvas.addEventListener('pointermove', onPointerMove, { passive: true })
        canvas.addEventListener('pointerleave', onPointerLeave, {
          passive: true,
        })
        window.addEventListener('pointerup', onPointerUp, { passive: true })
        window.addEventListener('pointercancel', onPointerUp, { passive: true })

        cleanup = () => {
          if (rafId) window.cancelAnimationFrame(rafId)
          observer.disconnect()
          darkMedia.removeEventListener('change', refreshTheme)
          window.removeEventListener('resize', resize)
          window.removeEventListener('keydown', onKeyDown)
          canvas.removeEventListener('pointerdown', onPointerDown)
          canvas.removeEventListener('pointermove', onPointerMove)
          canvas.removeEventListener('pointerleave', onPointerLeave)
          window.removeEventListener('pointerup', onPointerUp)
          window.removeEventListener('pointercancel', onPointerUp)
          sampleBuffer.destroy()
          textTex.destroy()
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
      <LabStage ariaLabel="Sine Wave Typography WebGPU experiment">
        <div className="text-2xs uppercase tracking-widest text-foreground/45">
          WEBGPU REQUIRED
        </div>
      </LabStage>
    )
  }

  return (
    <LabStage
      ariaLabel="Sine Wave Typography WebGPU experiment"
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
              <span className="sr-only">Wave text</span>
              <input
                type="text"
                value={text}
                maxLength={32}
                onChange={(e) => handleTextChange(e.target.value)}
                placeholder={DEFAULT_TEXT}
                className="w-28 border-b border-foreground/20 bg-transparent px-1 py-0.5 text-3xs uppercase tracking-[0.14em] text-foreground outline-none placeholder:text-foreground/30 focus:border-foreground/60 sm:w-36"
              />
            </label>
            <span className="text-foreground/20">|</span>
            <button
              type="button"
              aria-pressed={showGuide}
              onClick={toggleGuide}
              className={[
                'hover:animate-vhs-glitch cursor-pointer transition-colors',
                showGuide
                  ? 'text-foreground/75 hover:text-foreground'
                  : 'text-foreground/35 hover:text-foreground',
              ].join(' ')}
            >
              GUIDE
            </button>
            <button
              type="button"
              onClick={resetWave}
              className="hover:animate-vhs-glitch cursor-pointer text-foreground/40 transition-colors hover:text-foreground"
            >
              RESET
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-foreground/10 pt-1.5">
            <label className="flex items-center gap-1.5 text-foreground/55">
              <span>FREQ</span>
              <input
                type="range"
                min={0.8}
                max={7.5}
                step={0.1}
                value={freqVal}
                onChange={(e) => handleFreqChange(Number(e.target.value))}
                className="h-1 w-16 cursor-pointer accent-foreground sm:w-20"
              />
              <span className="w-7 text-right tabular-nums text-foreground/75">
                {freqVal.toFixed(1)}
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
              <span>AMP</span>
              <input
                type="range"
                min={0}
                max={0.48}
                step={0.01}
                value={ampVal}
                onChange={(e) => handleAmpChange(Number(e.target.value))}
                className="h-1 w-16 cursor-pointer accent-foreground sm:w-20"
              />
              <span className="w-7 text-right tabular-nums text-foreground/75">
                {Math.round(ampVal * 100)}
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
