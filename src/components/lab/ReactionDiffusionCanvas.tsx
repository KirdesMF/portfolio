import { useEffect, useRef, useState } from 'react'
import tgpu from 'typegpu'
import * as d from 'typegpu/data'
import { notifyLabCanvasFrame } from '../../lib/lab-capture'
import { vhsAudio } from '../../lib/vhs-audio'

export interface RdPreset {
  id: string
  label: string
  feed: number
  kill: number
}

const PRESETS: ReadonlyArray<RdPreset> = [
  { id: 'coral', label: 'CORAL', feed: 0.0545, kill: 0.062 },
  { id: 'labyrinth', label: 'LABYRINTH', feed: 0.037, kill: 0.06 },
  { id: 'mitosis', label: 'MITOSIS', feed: 0.0367, kill: 0.0649 },
  { id: 'waves', label: 'WAVES', feed: 0.018, kill: 0.051 },
]

const SimUniforms = d.struct({
  params: d.vec4f, // feed, kill, dt, seedMode (0=sim, 1=initSeed, 2=clear)
  brush: d.vec4f, // normX, normY, radius, strength (0..1)
  grid: d.vec4f, // simW, simH, time, aspect
})

const DisplayUniforms = d.struct({
  res: d.vec4f, // width, height, simTime, isLight
  bgColor: d.vec4f, // r, g, b, 0
  fgColor: d.vec4f, // r, g, b, hasAccent
  accentColor: d.vec4f, // r, g, b, 0
})

const SIM_WGSL = /* wgsl */ `
struct SimUniforms {
  params: vec4f,
  brush: vec4f,
  grid: vec4f,
};

@group(0) @binding(0) var<uniform> u: SimUniforms;
@group(0) @binding(1) var prevTex: texture_2d<f32>;
@group(0) @binding(2) var prevSamp: sampler;

struct VertexOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vsMain(@builtin(vertex_index) idx: u32) -> VertexOut {
  var positions = array<vec2f, 3>(
    vec2f(-1.0, -1.0),
    vec2f( 3.0, -1.0),
    vec2f(-1.0,  3.0)
  );
  let p = positions[idx];
  var out: VertexOut;
  out.pos = vec4f(p, 0.0, 1.0);
  out.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

fn hash21(p: vec2f) -> f32 {
  let q = fract(p * vec2f(127.1, 311.7));
  let r = q + dot(q, q + 34.53);
  return fract(r.x * r.y);
}

@fragment
fn fsSim(in: VertexOut) -> @location(0) vec4f {
  let feed = u.params.x;
  let kill = u.params.y;
  let dt = u.params.z;
  let mode = u.params.w;
  let aspect = u.grid.w;

  // Mode 2: Clear field to pure A = 1, B = 0
  if (mode > 1.5) {
    return vec4f(1.0, 0.0, 0.0, 1.0);
  }

  // Mode 1: Seed organic central ring + asymmetric nuclei so pattern blooms immediately
  if (mode > 0.5) {
    let p = vec2f((in.uv.x - 0.5) * aspect, in.uv.y - 0.5);
    let r = length(p);
    let a = atan2(p.y, p.x);
    let wobble = 0.14 + 0.025 * sin(a * 5.0 + u.grid.z) + 0.015 * cos(a * 3.0 - u.grid.z * 1.3);
    let ring = smoothstep(0.022, 0.004, abs(r - wobble));
    let n1 = smoothstep(0.045, 0.01, length(p - vec2f(-0.04, 0.02)));
    let n2 = smoothstep(0.038, 0.008, length(p - vec2f(0.06, -0.03)));
    let n3 = smoothstep(0.032, 0.008, length(p - vec2f(0.01, 0.06)));
    let noise = hash21(floor(in.uv * u.grid.xy) + vec2f(u.grid.z * 13.7, 7.1));
    let seed = clamp(max(max(ring, n1), max(n2, n3)) * (0.75 + 0.25 * noise), 0.0, 1.0);
    return vec4f(1.0 - seed * 0.5, seed * 0.5, 0.0, 1.0);
  }

  let texel = vec2f(1.0 / u.grid.x, 1.0 / u.grid.y);
  let c = textureSampleLevel(prevTex, prevSamp, in.uv, 0.0).xy;

  // 9-point isotropic Laplacian stencil
  let n  = textureSampleLevel(prevTex, prevSamp, in.uv + vec2f(0.0, -texel.y), 0.0).xy;
  let s  = textureSampleLevel(prevTex, prevSamp, in.uv + vec2f(0.0,  texel.y), 0.0).xy;
  let e  = textureSampleLevel(prevTex, prevSamp, in.uv + vec2f( texel.x, 0.0), 0.0).xy;
  let w  = textureSampleLevel(prevTex, prevSamp, in.uv + vec2f(-texel.x, 0.0), 0.0).xy;
  let ne = textureSampleLevel(prevTex, prevSamp, in.uv + vec2f( texel.x, -texel.y), 0.0).xy;
  let nw = textureSampleLevel(prevTex, prevSamp, in.uv + vec2f(-texel.x, -texel.y), 0.0).xy;
  let se = textureSampleLevel(prevTex, prevSamp, in.uv + vec2f( texel.x,  texel.y), 0.0).xy;
  let sw = textureSampleLevel(prevTex, prevSamp, in.uv + vec2f(-texel.x,  texel.y), 0.0).xy;

  let lap = (n + s + e + w) * 0.2 + (ne + nw + se + sw) * 0.05 - c;

  let A = c.x;
  let B = c.y;
  let abb = A * B * B;

  let dA = 1.0;
  let dB = 0.5;
  var nextA = A + (dA * lap.x - abb + feed * (1.0 - A)) * dt;
  var nextB = B + (dB * lap.y + abb - (kill + feed) * B) * dt;

  // Interactive pointer reagent brush
  if (u.brush.w > 0.01) {
    let dp = vec2f((in.uv.x - u.brush.x) * aspect, in.uv.y - u.brush.y);
    let dist = length(dp);
    let spot = smoothstep(u.brush.z, u.brush.z * 0.25, dist) * u.brush.w;
    if (spot > 0.001) {
      nextB = max(nextB, mix(nextB, 0.72, spot));
      nextA = min(nextA, mix(nextA, 0.28, spot));
    }
  }

  return vec4f(clamp(nextA, 0.0, 1.0), clamp(nextB, 0.0, 1.0), 0.0, 1.0);
}
`

const DISPLAY_WGSL = /* wgsl */ `
struct DisplayUniforms {
  res: vec4f,
  bgColor: vec4f,
  fgColor: vec4f,
  accentColor: vec4f,
};

@group(0) @binding(0) var<uniform> u: DisplayUniforms;
@group(0) @binding(1) var stateTex: texture_2d<f32>;
@group(0) @binding(2) var stateSamp: sampler;

struct VertexOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vsMain(@builtin(vertex_index) idx: u32) -> VertexOut {
  var positions = array<vec2f, 3>(
    vec2f(-1.0, -1.0),
    vec2f( 3.0, -1.0),
    vec2f(-1.0,  3.0)
  );
  let p = positions[idx];
  var out: VertexOut;
  out.pos = vec4f(p, 0.0, 1.0);
  out.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

@fragment
fn fsDisplay(in: VertexOut) -> @location(0) vec4f {
  let res = u.res.xy;
  let isLight = u.res.w;
  let texel = vec2f(1.0 / 360.0, 1.0 / 225.0);

  let s = textureSampleLevel(stateTex, stateSamp, in.uv, 0.0);
  let b = s.y;

  // Surface normal from chemical B gradient for subtle sculptural lighting
  let bx =
    textureSampleLevel(stateTex, stateSamp, in.uv + vec2f(texel.x, 0.0), 0.0).y -
    textureSampleLevel(stateTex, stateSamp, in.uv - vec2f(texel.x, 0.0), 0.0).y;
  let by =
    textureSampleLevel(stateTex, stateSamp, in.uv + vec2f(0.0, texel.y), 0.0).y -
    textureSampleLevel(stateTex, stateSamp, in.uv - vec2f(0.0, texel.y), 0.0).y;
  let slope = length(vec2f(bx, by));
  let lightDir = normalize(vec2f(-0.6, -0.8));
  let shade = clamp(dot(normalize(vec2f(bx, by) + vec2f(0.0001)), lightDir) * slope * 5.2, -0.3, 0.45);

  // Crisp organic body mask + fine topographic contour along the active reaction front
  let body = smoothstep(0.11, 0.34, b);
  let ridge = smoothstep(0.04, 0.16, slope) * smoothstep(0.06, 0.24, b);
  let core = smoothstep(0.28, 0.48, b);

  // Subtle CRT scanline texture
  let scanline = 0.95 + 0.05 * sin(in.uv.y * res.y * 1.45);

  let baseInk = mix(u.fgColor.rgb, u.accentColor.rgb, ridge * 0.65 * u.fgColor.w);
  let litInk = clamp(baseInk * (0.86 + core * 0.22 + shade * mix(0.65, -0.45, isLight)), vec3f(0.0), vec3f(1.0));

  let alpha = clamp(body * mix(0.92, 0.88, isLight) + ridge * 0.22, 0.0, 1.0);
  let col = litInk * scanline;
  return vec4f(col * alpha, alpha);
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

export function ReactionDiffusionCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [presetIdx, setPresetIdx] = useState(0)
  const [unsupported, setUnsupported] = useState(false)

  const controlRef = useRef({
    feed: PRESETS[0].feed,
    kill: PRESETS[0].kill,
    pendingMode: 1, // 1 = seed, 2 = clear
  })

  const selectPreset = (idx: number) => {
    const p = PRESETS[idx]
    if (!p) return
    setPresetIdx(idx)
    controlRef.current.feed = p.feed
    controlRef.current.kill = p.kill
    vhsAudio.playClick(960 + idx * 60)
  }

  const triggerSeed = () => {
    controlRef.current.pendingMode = 1
    vhsAudio.playDegauss()
  }

  const triggerClear = () => {
    controlRef.current.pendingMode = 2
    vhsAudio.playClick(760)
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

        const simW = 360
        const simH = 225

        const simUniformBuffer = root
          .createBuffer(SimUniforms)
          .$usage('uniform')
        const displayUniformBuffer = root
          .createBuffer(DisplayUniforms)
          .$usage('uniform')

        const simModule = device.createShaderModule({ code: SIM_WGSL })
        const displayModule = device.createShaderModule({ code: DISPLAY_WGSL })

        const simPipeline = device.createRenderPipeline({
          layout: 'auto',
          vertex: { module: simModule, entryPoint: 'vsMain' },
          fragment: {
            module: simModule,
            entryPoint: 'fsSim',
            targets: [{ format: 'rgba16float' }],
          },
          primitive: { topology: 'triangle-list' },
        })

        const displayPipeline = device.createRenderPipeline({
          layout: 'auto',
          vertex: { module: displayModule, entryPoint: 'vsMain' },
          fragment: {
            module: displayModule,
            entryPoint: 'fsDisplay',
            targets: [{ format }],
          },
          primitive: { topology: 'triangle-list' },
        })

        const texUsage =
          GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT
        const texA = device.createTexture({
          size: [simW, simH, 1],
          format: 'rgba16float',
          usage: texUsage,
        })
        const texB = device.createTexture({
          size: [simW, simH, 1],
          format: 'rgba16float',
          usage: texUsage,
        })
        const viewA = texA.createView()
        const viewB = texB.createView()

        const sampler = device.createSampler({
          magFilter: 'linear',
          minFilter: 'linear',
          addressModeU: 'repeat',
          addressModeV: 'repeat',
        })

        const simBindAtoB = device.createBindGroup({
          layout: simPipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: root.unwrap(simUniformBuffer) } },
            { binding: 1, resource: viewA },
            { binding: 2, resource: sampler },
          ],
        })
        const simBindBtoA = device.createBindGroup({
          layout: simPipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: root.unwrap(simUniformBuffer) } },
            { binding: 1, resource: viewB },
            { binding: 2, resource: sampler },
          ],
        })

        const dispBindA = device.createBindGroup({
          layout: displayPipeline.getBindGroupLayout(0),
          entries: [
            {
              binding: 0,
              resource: { buffer: root.unwrap(displayUniformBuffer) },
            },
            { binding: 1, resource: viewA },
            { binding: 2, resource: sampler },
          ],
        })
        const dispBindB = device.createBindGroup({
          layout: displayPipeline.getBindGroupLayout(0),
          entries: [
            {
              binding: 0,
              resource: { buffer: root.unwrap(displayUniformBuffer) },
            },
            { binding: 1, resource: viewB },
            { binding: 2, resource: sampler },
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
        let bg = readCssRgb('--background')
        let accent = readCssRgb('--accent')
        let hasAccent = rgbDiffers(fg, accent) ? 1 : 0
        let isLight = readIsLight()
        let paused = document.documentElement.dataset.vhs === 'paused'

        let width = 1
        let height = 1
        let dpr = Math.min(window.devicePixelRatio || 1, 1.5)
        let pingPong = 0 // 0 => read A, write B; 1 => read B, write A
        let simTime = 0

        const brush = { x: 0.5, y: 0.5, strength: 0, radius: 0.045, down: false }

        const resize = () => {
          const rect = canvas.getBoundingClientRect()
          width = Math.max(1, rect.width)
          height = Math.max(1, rect.height)
          dpr = Math.min(window.devicePixelRatio || 1, 1.5)
          canvas.width = Math.max(1, Math.round(width * dpr))
          canvas.height = Math.max(1, Math.round(height * dpr))
        }
        resize()

        const runSimPass = (
          encoder: GPUCommandEncoder,
          targetView: GPUTextureView,
          bindGroup: GPUBindGroup,
        ) => {
          const pass = encoder.beginRenderPass({
            colorAttachments: [
              {
                view: targetView,
                loadOp: 'load',
                storeOp: 'store',
              },
            ],
          })
          pass.setPipeline(simPipeline)
          pass.setBindGroup(0, bindGroup)
          pass.draw(3)
          pass.end()
        }

        let lastDraw = 0

        const frame = (now: number) => {
          if (disposed) return
          rafId = window.requestAnimationFrame(frame)
          if (document.hidden) return

          // 30fps cap keeps GPU cool while 8 sub-steps per frame keep pattern growth silky
          if (now - lastDraw < 32) return
          lastDraw = now

          const aspect = width / Math.max(1, height)
          const encoder = device.createCommandEncoder()

          if (controlRef.current.pendingMode > 0) {
            const mode = controlRef.current.pendingMode
            controlRef.current.pendingMode = 0
            simUniformBuffer.write({
              params: d.vec4f(
                controlRef.current.feed,
                controlRef.current.kill,
                1.0,
                mode,
              ),
              brush: d.vec4f(0.5, 0.5, 0.045, 0),
              grid: d.vec4f(simW, simH, simTime, aspect),
            })
            runSimPass(encoder, viewA, simBindBtoA)
            runSimPass(encoder, viewB, simBindAtoB)
            pingPong = 0
          } else if (!paused && !reducedMotion.matches) {
            simTime += 0.032
            simUniformBuffer.write({
              params: d.vec4f(
                controlRef.current.feed,
                controlRef.current.kill,
                1.0,
                0,
              ),
              brush: d.vec4f(
                brush.x,
                brush.y,
                brush.down ? 0.06 : 0.038,
                brush.strength,
              ),
              grid: d.vec4f(simW, simH, simTime, aspect),
            })
            // 8 reaction-diffusion sub-steps per frame (64k cells = ~0.2ms total)
            for (let i = 0; i < 8; i++) {
              if (pingPong === 0) {
                runSimPass(encoder, viewB, simBindAtoB)
                pingPong = 1
              } else {
                runSimPass(encoder, viewA, simBindBtoA)
                pingPong = 0
              }
            }
            if (!brush.down) {
              brush.strength *= 0.65
              if (brush.strength < 0.01) brush.strength = 0
            }
          }

          displayUniformBuffer.write({
            res: d.vec4f(width, height, simTime, isLight),
            bgColor: d.vec4f(bg[0], bg[1], bg[2], 0),
            fgColor: d.vec4f(fg[0], fg[1], fg[2], hasAccent),
            accentColor: d.vec4f(accent[0], accent[1], accent[2], 0),
          })

          const dispPass = encoder.beginRenderPass({
            colorAttachments: [
              {
                view: context.getCurrentTexture().createView(),
                clearValue: { r: 0, g: 0, b: 0, a: 0 },
                loadOp: 'clear',
                storeOp: 'store',
              },
            ],
          })
          dispPass.setPipeline(displayPipeline)
          dispPass.setBindGroup(0, pingPong === 0 ? dispBindA : dispBindB)
          dispPass.draw(3)
          dispPass.end()

          device.queue.submit([encoder.finish()])
          notifyLabCanvasFrame(canvas)
        }

        const refreshTheme = () => {
          fg = readCssRgb('--foreground')
          bg = readCssRgb('--background')
          accent = readCssRgb('--accent')
          hasAccent = rgbDiffers(fg, accent) ? 1 : 0
          isLight = readIsLight()
          paused = document.documentElement.dataset.vhs === 'paused'
        }

        const observer = new MutationObserver(refreshTheme)
        observer.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['data-theme', 'data-palette', 'data-vhs'],
        })
        darkMedia.addEventListener('change', refreshTheme)

        const updateBrush = (e: PointerEvent, strength: number) => {
          const rect = canvas.getBoundingClientRect()
          brush.x = (e.clientX - rect.left) / Math.max(1, rect.width)
          brush.y = (e.clientY - rect.top) / Math.max(1, rect.height)
          brush.strength = strength
        }

        const onPointerDown = (e: PointerEvent) => {
          if (e.button !== 0) return
          brush.down = true
          updateBrush(e, 1)
          vhsAudio.playClick(1040)
        }
        const onPointerMove = (e: PointerEvent) => {
          updateBrush(e, brush.down ? 1 : 0.45)
        }
        const onPointerUp = () => {
          brush.down = false
        }
        const onKeyDown = (e: KeyboardEvent) => {
          if (e.key === 'r' || e.key === 'R') {
            controlRef.current.pendingMode = 1
          }
        }

        window.addEventListener('resize', resize, { passive: true })
        window.addEventListener('keydown', onKeyDown)
        canvas.addEventListener('pointerdown', onPointerDown)
        canvas.addEventListener('pointermove', onPointerMove, { passive: true })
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
          window.removeEventListener('pointerup', onPointerUp)
          window.removeEventListener('pointercancel', onPointerUp)
          texA.destroy()
          texB.destroy()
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
      <div className="flex h-full w-full items-center justify-center text-2xs uppercase tracking-widest text-foreground/45">
        WEBGPU REQUIRED
      </div>
    )
  }

  return (
    <div
      role="group"
      aria-label="Reaction-Diffusion WebGPU simulation"
      className="relative flex h-full w-full flex-col"
    >
      <canvas
        ref={canvasRef}
        className="h-full w-full cursor-crosshair touch-none"
      />

      {/* Minimal CRT preset & seed bar */}
      <div className="pointer-events-auto absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 border border-foreground/15 bg-background/75 px-3 py-1.5 text-3xs uppercase tracking-[0.18em] backdrop-blur-[2px]">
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
        <span className="text-foreground/20">|</span>
        <button
          type="button"
          onClick={triggerSeed}
          className="hover:animate-vhs-glitch cursor-pointer text-foreground/60 transition-colors hover:text-foreground"
        >
          SEED
        </button>
        <button
          type="button"
          onClick={triggerClear}
          className="hover:animate-vhs-glitch cursor-pointer text-foreground/40 transition-colors hover:text-foreground"
        >
          CLEAR
        </button>
      </div>
    </div>
  )
}
