import { useEffect, useRef } from 'react'
import tgpu from 'typegpu'
import * as d from 'typegpu/data'

const TARGET_FPS = 30
const FRAME_MS = 1000 / TARGET_FPS

const BackdropUniforms = d.struct({
  res: d.vec4f, // width, height, simTime, isLight
  fgColor: d.vec4f, // r, g, b, celestialGlitch (0..1)
  cursor: d.vec4f, // normX, normY, wakeStrength (0..1), celestialSeed
  glitch: d.vec4f, // strength (0..1), band1Y, band2Y, seed
})

const SHADER_WGSL = /* wgsl */ `
struct BackdropUniforms {
  res: vec4f,
  fgColor: vec4f,
  cursor: vec4f,
  glitch: vec4f,
};

@group(0) @binding(0) var<uniform> u: BackdropUniforms;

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

fn noise2(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let s = f * f * (3.0 - 2.0 * f);
  let a = hash21(i);
  let b = hash21(i + vec2f(1.0, 0.0));
  let c = hash21(i + vec2f(0.0, 1.0));
  let d = hash21(i + vec2f(1.0, 1.0));
  return mix(mix(a, b, s.x), mix(c, d, s.x), s.y);
}

fn fbm(pIn: vec2f) -> f32 {
  var p = pIn;
  var value = 0.0;
  var amp = 0.5;
  for (var i = 0; i < 3; i++) {
    value += amp * noise2(p);
    p = p * 2.03 + vec2f(17.1, 31.7);
    amp *= 0.5;
  }
  return value;
}

fn bayer4(pix: vec2f) -> f32 {
  let c = vec2u(floor(pix)) % vec2u(4u, 4u);
  let idx = c.y * 4u + c.x;
  var m = array<f32, 16>(
     0.0,  8.0,  2.0, 10.0,
    12.0,  4.0, 14.0,  6.0,
     3.0, 11.0,  1.0,  9.0,
    15.0,  7.0, 13.0,  5.0
  );
  return (m[idx] + 0.5) / 16.0;
}

fn sampleGlyph5x5(glyphIdx: u32, local: vec2u) -> f32 {
  if (local.x >= 5u || local.y >= 5u) {
    return 0.0;
  }
  // 5x5 bitmap glyphs packed into 25-bit masks: +, x, :, /, =, #, 0, 1
  var glyphs = array<u32, 8>(
    4357252u,
    18157905u,
    131200u,
    1118480u,
    1016800u,
    11512810u,
    15255086u,
    14815428u
  );
  let mask = glyphs[glyphIdx % 8u];
  let bitIdx = local.y * 5u + local.x;
  return f32((mask >> bitIdx) & 1u);
}

fn sampleCelestial(p: vec2f, time: f32, isLight: f32) -> f32 {
  let r = length(p);
  let radius = 0.082;

  if (isLight < 0.5) {
    // Dark mode: 3D side-lit moon with strong terminator + limb rim + soft halo
    let halo = exp(-r * r * 50.0) * 0.16;
    if (r >= radius) {
      return halo;
    }
    let nx = p.x / radius;
    let ny = p.y / radius;
    let nz = sqrt(max(0.0, 1.0 - nx * nx - ny * ny));
    let lightDir = normalize(vec3f(-0.78, -0.26, 0.57));
    let diffuse = max(0.0, dot(vec3f(nx, ny, nz), lightDir));
    let terminator = pow(diffuse, 0.85);
    let rim = pow(1.0 - nz, 3.0) * (0.14 + 0.55 * diffuse);
    let shade = 0.04 + terminator * 0.88 + rim * 0.28;

    let edge = 1.0 - smoothstep(radius * 0.9, radius, r);
    return max(halo, clamp(shade, 0.04, 0.98) * edge);
  } else {
    // Light mode: delicate airy sun (subtle corona + rotating beams, no heavy dark disc)
    let rim = exp(-pow((r - radius * 0.86) * 44.0, 2.0)) * 0.55;
    let softCore = (1.0 - smoothstep(0.0, radius, r)) * 0.24;
    let glow = exp(-r * r * 42.0) * 0.22;

    let angle = atan2(p.y, p.x);
    let rays = pow(max(0.0, cos(angle * 8.0 - time * 0.22)), 5.0);
    let rayBand = smoothstep(radius * 0.85, radius * 1.2, r) * (1.0 - smoothstep(radius * 1.6, radius * 3.4, r));
    let beams = rays * rayBand * 0.42;

    return clamp(max(rim + softCore, glow) + beams, 0.0, 0.72);
  }
}

// Returns vec2f(totalSmoke, nearForegroundSmoke)
fn sampleSmoke(basePos: vec2f, cursorCentered: vec2f, time: f32) -> vec2f {
  var tunnelSmoke = 0.0;
  var nearSmoke = 0.0;

  for (var i = 0; i < 4; i++) {
    let fi = f32(i);
    let z = fract(time * 0.065 + fi * 0.25);
    let sliceFade = sin(z * 3.14159265);

    let slicePos = basePos - cursorCentered * (0.01 + z * 0.055);
    let r = length(slicePos);

    let perspScale = mix(4.0, 0.75, z);
    let drift = vec2f(fi * 3.7 + time * 0.025, fi * 2.3 - time * 0.02);
    let sp = slicePos * perspScale + drift;

    let warp = vec2f(
      fbm(sp + vec2f(1.7, 9.2)),
      fbm(sp + vec2f(8.3, 2.8))
    );
    let cloud = fbm(sp + warp * 1.45);
    let cloudMask = clamp((cloud - 0.26) * 1.65, 0.0, 1.0);

    let innerOpen = smoothstep(0.08 + z * 0.04, 0.3 + z * 0.14, r);
    let outerFade = 1.0 - smoothstep(0.42 + z * 0.15, 0.92, r);
    let wallMask = innerOpen * outerFade;

    let layerDensity = cloudMask * wallMask * sliceFade;
    tunnelSmoke += layerDensity * 0.45;

    // Nearest wisps drift softly across the center in front of the moon/sun
    let nearWeight = smoothstep(0.42, 0.86, z);
    let centerVeil = (1.0 - smoothstep(0.0, 0.36, r)) * cloudMask * sliceFade * nearWeight;
    nearSmoke += centerVeil * 0.55;
  }

  return vec2f(tunnelSmoke, nearSmoke);
}

@fragment
fn fsMain(in: VertexOut) -> @location(0) vec4f {
  let res = u.res.xy;
  let time = u.res.z;
  let isLight = u.res.w;
  let aspect = res.x / max(res.y, 1.0);

  var centered = vec2f((in.uv.x - 0.5) * aspect, in.uv.y - 0.5);

  // VHS horizontal tear bands & dither breakup (canvas runs at 0.5x CSS px = 2x2 dither blocks)
  let gStrength = u.glitch.x;
  let band1 = smoothstep(0.065, 0.0, abs(in.uv.y - u.glitch.y));
  let band2 = smoothstep(0.04, 0.0, abs(in.uv.y - u.glitch.z));
  let bandMask = max(band1, band2) * gStrength;

  if (bandMask > 0.01) {
    let scanRow = floor(in.pos.y / 2.0);
    let rowRand = hash21(vec2f(scanRow, floor(time * 24.0) + u.glitch.w));
    let tear = (rowRand - 0.5) * 0.18 * bandMask;
    centered.x += tear;
  }

  // Cursor wake: gently parts & curls mist locally
  let wake = u.cursor.z;
  let cursorCentered = vec2f((u.cursor.x - 0.5) * aspect, u.cursor.y - 0.5);
  let toCursor = centered - cursorCentered;
  let cursorDist = length(toCursor);
  let wakeFalloff = exp(-cursorDist * cursorDist * 16.0) * wake;
  let wakeDir = toCursor / max(cursorDist, 0.001);
  let wakeSwirl = vec2f(-wakeDir.y, wakeDir.x);
  let basePos = centered + (wakeDir * 0.045 + wakeSwirl * 0.03) * wakeFalloff;

  let ditherScale = select(1.0, 2.0, bandMask > 0.28);
  let dither = bayer4(floor(in.pos.xy / ditherScale));

  let wakeAtten = 1.0 - wakeFalloff * 0.55;
  let smokePair = sampleSmoke(basePos, cursorCentered, time);
  let rBase = length(basePos + cursorCentered * 0.018);
  // Atmospheric moonlight/sunlight scatter brightening the inner smoke walls
  let scatter = exp(-rBase * rBase * 12.0) * mix(0.5, 0.24, isLight);
  let smokeWithScatter = smokePair.x * (1.0 + scatter) + smokePair.y * 0.35;
  let luminance = clamp(smokeWithScatter * wakeAtten, 0.0, 1.0);
  var bit = step(dither, luminance);

  // ASCII glyph breakup visible only inside active VHS glitch bands
  var asciiBoost = 1.0;
  if (bandMask > 0.12 && luminance > 0.16) {
    let pxGrid = floor(in.pos.xy);
    let cellId = floor(pxGrid / 6.0);
    let localPx = vec2u(pxGrid - cellId * 6.0);
    let cellChance = hash21(cellId + vec2f(3.1, u.glitch.w));
    if (cellChance > 0.25) {
      let stepTick = floor(time * 18.0 + u.glitch.w);
      let gIdx = u32(floor(hash21(cellId + vec2f(stepTick * 1.37, 19.4)) * 8.0));
      bit = sampleGlyph5x5(gIdx, localPx);
      asciiBoost = 1.35;
    }
  }

  let darkAlpha = clamp(0.06 + luminance * 0.26, 0.0, 0.32);
  let lightAlpha = clamp(0.065 + luminance * 0.24, 0.0, 0.30);
  var alpha = bit * min(0.42, mix(darkAlpha, lightAlpha, isLight) * asciiBoost);
  var rgb = u.fgColor.rgb;

  // Lightweight VHS chroma tint on torn band pixels
  if (bandMask > 0.15 && bit > 0.5) {
    let stripe = hash21(vec2f(floor(in.pos.y / 2.0), u.glitch.w));
    if (stripe > 0.65) {
      rgb = mix(rgb, vec3f(0.28, 0.88, 0.96), 0.55 * bandMask);
    } else if (stripe < 0.35) {
      rgb = mix(rgb, vec3f(0.95, 0.34, 0.58), 0.55 * bandMask);
    }
  }

  // Subtle small moon (dark) / airy sun with beams (light) veiled by near foreground smoke + VHS glitch
  let celGlitch = u.fgColor.w;
  let celSeed = u.cursor.w;
  var celPos = centered + cursorCentered * 0.018;
  var celSliceTear = 0.0;

  if (celGlitch > 0.01) {
    let strip = floor(in.pos.y / 3.0);
    let tick = floor(time * 26.0) + celSeed;
    let sr = hash21(vec2f(strip, tick));
    if (sr > 0.32) {
      celSliceTear = (hash21(vec2f(strip + 17.3, tick)) - 0.5) * 0.11 * celGlitch;
      celPos.x += celSliceTear;
    }
  }

  let celDither = bayer4(floor(in.pos.xy));
  let fgOcclusion = 1.0 - clamp(smokePair.y * 1.45, 0.0, 0.72);
  let celLum = sampleCelestial(celPos, time, isLight) * fgOcclusion;
  var celBit = step(celDither, celLum);

  // During celestial glitch, break torn strips into 5x5 ASCII glyphs
  if (celGlitch > 0.08 && celLum > 0.14 && abs(celSliceTear) > 0.008) {
    let pxGrid = floor(in.pos.xy);
    let cellId = floor(pxGrid / 6.0);
    let localPx = vec2u(pxGrid - cellId * 6.0);
    let gIdx = u32(floor(hash21(cellId + vec2f(floor(time * 22.0), celSeed)) * 8.0));
    celBit = sampleGlyph5x5(gIdx, localPx);
  }

  let celBaseAlpha = celBit * mix(
    clamp(0.1 + celLum * 0.28, 0.0, 0.36),
    clamp(0.05 + celLum * 0.18, 0.0, 0.22),
    isLight
  );

  if (celBaseAlpha > alpha) {
    alpha = celBaseAlpha;
    rgb = u.fgColor.rgb;
  }

  // Obvious cyan/magenta RGB chromatic split on the moon/sun while glitching
  if (celGlitch > 0.05) {
    let split = 0.024 * celGlitch;
    let celCyan = sampleCelestial(celPos + vec2f(split, 0.0), time, isLight);
    let celMag = sampleCelestial(celPos - vec2f(split, 0.0), time, isLight);
    let cyanBit = max(0.0, step(celDither, celCyan) - celBit);
    let magBit = max(0.0, step(celDither, celMag) - celBit);

    if (cyanBit > 0.5) {
      rgb = mix(rgb, vec3f(0.22, 0.9, 0.98), 0.85);
      alpha = max(alpha, 0.42 * celGlitch);
    } else if (magBit > 0.5) {
      rgb = mix(rgb, vec3f(0.98, 0.3, 0.56), 0.85);
      alpha = max(alpha, 0.42 * celGlitch);
    }
  }

  return vec4f(rgb * alpha, alpha);
}
`

function readForegroundRgb(): [number, number, number] {
  const probe = document.createElement('span')
  probe.style.color = 'var(--foreground)'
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

export function GpuBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('gpu' in navigator)) return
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
          return
        }

        const format = navigator.gpu.getPreferredCanvasFormat()
        context.configure({
          device,
          format,
          alphaMode: 'premultiplied',
        })

        const uniformBuffer = root
          .createBuffer(BackdropUniforms)
          .$usage('uniform')

        const shaderModule = device.createShaderModule({ code: SHADER_WGSL })
        const pipeline = device.createRenderPipeline({
          layout: 'auto',
          vertex: { module: shaderModule, entryPoint: 'vsMain' },
          fragment: {
            module: shaderModule,
            entryPoint: 'fsMain',
            targets: [{ format }],
          },
          primitive: { topology: 'triangle-list' },
        })

        const bindGroup = device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: root.unwrap(uniformBuffer) } },
          ],
        })

        let fg = readForegroundRgb()
        let paused = document.documentElement.dataset.vhs === 'paused'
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

        let isLight = readIsLight()

        let width = window.innerWidth
        let height = window.innerHeight

        let cursorX = 0.5
        let cursorY = 0.5
        let targetCursorX = 0.5
        let targetCursorY = 0.5
        let wakeStrength = 0

        let glitchStrength = 0
        let glitchBand1 = 0.35
        let glitchBand2 = 0.7
        let glitchSeed = 0
        let glitchTimer = 0

        let celGlitchStrength = 0
        let celGlitchSeed = 0
        let celGlitchTimer = 0

        let simTime = 0
        let lastNow = performance.now()
        let lastDraw = 0

        const drawOnce = () => {
          if (disposed) return
          uniformBuffer.write({
            res: d.vec4f(width, height, simTime, isLight),
            fgColor: d.vec4f(fg[0], fg[1], fg[2], celGlitchStrength),
            cursor: d.vec4f(cursorX, cursorY, wakeStrength, celGlitchSeed),
            glitch: d.vec4f(
              glitchStrength,
              glitchBand1,
              glitchBand2,
              glitchSeed,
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
        }

        const shouldRunLoop = () =>
          !disposed && !paused && !reducedMotion.matches && !document.hidden

        const stopLoop = () => {
          if (rafId) {
            window.cancelAnimationFrame(rafId)
            rafId = 0
          }
        }

        const frame = (now: number) => {
          if (!shouldRunLoop()) {
            rafId = 0
            return
          }
          rafId = window.requestAnimationFrame(frame)

          if (now - lastDraw < FRAME_MS) return
          lastDraw = now

          const dt = Math.min(0.06, Math.max(0.001, (now - lastNow) / 1000))
          lastNow = now

          simTime += dt
          cursorX += (targetCursorX - cursorX) * Math.min(1, dt * 8)
          cursorY += (targetCursorY - cursorY) * Math.min(1, dt * 8)
          wakeStrength = Math.max(0, wakeStrength - dt * 2.1)
          if (glitchStrength > 0) {
            glitchStrength = Math.max(0, glitchStrength - dt * 4.2)
          }
          if (celGlitchStrength > 0) {
            celGlitchStrength = Math.max(0, celGlitchStrength - dt * 3.1)
          }

          drawOnce()
        }

        const syncLoop = (forceRedraw = false) => {
          if (shouldRunLoop()) {
            if (!rafId) {
              lastNow = performance.now()
              lastDraw = 0
              rafId = window.requestAnimationFrame(frame)
            }
          } else {
            stopLoop()
            if (forceRedraw) drawOnce()
          }
        }

        // Half-res canvas (0.5x CSS px) matches our 2x2 Bayer dither blocks at 1/9th the GPU cost
        const resize = () => {
          width = window.innerWidth
          height = window.innerHeight
          canvas.width = Math.max(1, Math.floor(width * 0.5))
          canvas.height = Math.max(1, Math.floor(height * 0.5))
          drawOnce()
        }
        resize()
        window.addEventListener('resize', resize, { passive: true })

        const refreshState = () => {
          fg = readForegroundRgb()
          paused = document.documentElement.dataset.vhs === 'paused'
          isLight = readIsLight()
          syncLoop(true)
        }

        const observer = new MutationObserver(refreshState)
        observer.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['data-theme', 'data-palette', 'data-vhs'],
        })
        darkMedia.addEventListener('change', refreshState)
        reducedMotion.addEventListener('change', refreshState)

        const onVisibility = () => syncLoop(false)
        document.addEventListener('visibilitychange', onVisibility)

        const onPointerMove = (e: PointerEvent) => {
          targetCursorX = e.clientX / Math.max(1, width)
          targetCursorY = e.clientY / Math.max(1, height)
          wakeStrength = Math.min(1, wakeStrength + 0.28)
        }
        window.addEventListener('pointermove', onPointerMove, { passive: true })

        const triggerGlitch = () => {
          if (!shouldRunLoop()) return
          glitchStrength = 1
          glitchBand1 = 0.12 + Math.random() * 0.76
          glitchBand2 = 0.12 + Math.random() * 0.76
          glitchSeed = Math.random() * 100
        }

        const triggerCelGlitch = () => {
          if (!shouldRunLoop()) return
          celGlitchStrength = 1
          celGlitchSeed = Math.random() * 100
        }

        const scheduleNextGlitch = () => {
          const delay = 4000 + Math.random() * 6500
          glitchTimer = window.setTimeout(() => {
            triggerGlitch()
            scheduleNextGlitch()
          }, delay)
        }

        const scheduleNextCelGlitch = () => {
          const delay = 3200 + Math.random() * 5200
          celGlitchTimer = window.setTimeout(() => {
            triggerCelGlitch()
            scheduleNextCelGlitch()
          }, delay)
        }

        scheduleNextGlitch()
        scheduleNextCelGlitch()

        const onBurst = () => {
          triggerGlitch()
          triggerCelGlitch()
        }
        window.addEventListener('vhs:burst', onBurst)

        cleanup = () => {
          stopLoop()
          window.clearTimeout(glitchTimer)
          window.clearTimeout(celGlitchTimer)
          window.removeEventListener('vhs:burst', onBurst)
          document.removeEventListener('visibilitychange', onVisibility)
          observer.disconnect()
          darkMedia.removeEventListener('change', refreshState)
          reducedMotion.removeEventListener('change', refreshState)
          window.removeEventListener('resize', resize)
          window.removeEventListener('pointermove', onPointerMove)
          root.destroy()
        }

        syncLoop(true)
      } catch {
        // Fallback silently to clean noisy background
      }
    }

    void setup()

    return () => {
      disposed = true
      if (rafId) window.cancelAnimationFrame(rafId)
      cleanup?.()
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{ imageRendering: 'pixelated' }}
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  )
}
