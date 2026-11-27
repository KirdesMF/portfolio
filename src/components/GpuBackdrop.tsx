import { useEffect, useRef } from 'react'
import tgpu from 'typegpu'
import * as d from 'typegpu/data'

const BackdropUniforms = d.struct({
  res: d.vec4f, // width, height, simTime, isLight
  fgColor: d.vec4f, // r, g, b, 0
  cursor: d.vec4f, // normX, normY, wakeStrength (0..1), 0
})

const SHADER_WGSL = /* wgsl */ `
struct BackdropUniforms {
  res: vec4f,
  fgColor: vec4f,
  cursor: vec4f,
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
  for (var i = 0; i < 4; i++) {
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

@fragment
fn fsMain(in: VertexOut) -> @location(0) vec4f {
  let res = u.res.xy;
  let time = u.res.z;
  let isLight = u.res.w;
  let aspect = res.x / max(res.y, 1.0);

  let centered = vec2f((in.uv.x - 0.5) * aspect, in.uv.y - 0.5);

  // Cursor wake: gently parts & curls mist locally without shifting the tunnel
  let wake = u.cursor.z;
  let cursorCentered = vec2f((u.cursor.x - 0.5) * aspect, u.cursor.y - 0.5);
  let toCursor = centered - cursorCentered;
  let cursorDist = length(toCursor);
  let wakeFalloff = exp(-cursorDist * cursorDist * 16.0) * wake;
  let wakeDir = toCursor / max(cursorDist, 0.001);
  let wakeSwirl = vec2f(-wakeDir.y, wakeDir.x);
  let basePos = centered + (wakeDir * 0.045 + wakeSwirl * 0.03) * wakeFalloff;

  let r = length(basePos);
  let dither = bayer4(floor(in.pos.xy / 2.0));

  // Seamless 4-layer receding smoke tunnel moving slowly toward the viewer
  var tunnelSmoke = 0.0;

  for (var i = 0; i < 4; i++) {
    let fi = f32(i);
    let z = fract(time * 0.065 + fi * 0.25);
    let sliceFade = sin(z * 3.14159265);

    let perspScale = mix(4.0, 0.75, z);
    let drift = vec2f(fi * 3.7 + time * 0.025, fi * 2.3 - time * 0.02);
    let sp = basePos * perspScale + drift;

    let warp = vec2f(
      fbm(sp + vec2f(1.7, 9.2)),
      fbm(sp + vec2f(8.3, 2.8))
    );
    let cloud = fbm(sp + warp * 1.45);

    let innerOpen = smoothstep(0.08 + z * 0.04, 0.3 + z * 0.14, r);
    let outerFade = 1.0 - smoothstep(0.42 + z * 0.15, 0.92, r);
    let wallMask = innerOpen * outerFade;

    let layerDensity = clamp((cloud - 0.26) * 1.65, 0.0, 1.0) * wallMask * sliceFade;
    tunnelSmoke += layerDensity * 0.45;
  }

  tunnelSmoke *= (1.0 - wakeFalloff * 0.55);

  let luminance = clamp(tunnelSmoke, 0.0, 1.0);
  let bit = step(dither, luminance);
  let darkAlpha = clamp(0.06 + luminance * 0.26, 0.0, 0.32);
  let lightAlpha = clamp(0.065 + luminance * 0.24, 0.0, 0.30);
  let alpha = bit * mix(darkAlpha, lightAlpha, isLight);

  return vec4f(u.fgColor.rgb * alpha, alpha);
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

        const readIsLight = () => {
          const explicit = document.documentElement.dataset.theme
          if (explicit === 'light') return 1
          if (explicit === 'dark') return 0
          return darkMedia.matches ? 0 : 1
        }

        let isLight = readIsLight()

        const refreshState = () => {
          fg = readForegroundRgb()
          paused = document.documentElement.dataset.vhs === 'paused'
          isLight = readIsLight()
        }

        const observer = new MutationObserver(refreshState)
        observer.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['data-theme', 'data-palette', 'data-vhs'],
        })
        darkMedia.addEventListener('change', refreshState)

        let width = window.innerWidth
        let height = window.innerHeight
        const resize = () => {
          const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
          width = window.innerWidth
          height = window.innerHeight
          canvas.width = Math.max(1, Math.floor(width * dpr))
          canvas.height = Math.max(1, Math.floor(height * dpr))
        }
        resize()
        window.addEventListener('resize', resize, { passive: true })

        let cursorX = 0.5
        let cursorY = 0.5
        let targetCursorX = 0.5
        let targetCursorY = 0.5
        let wakeStrength = 0

        const onPointerMove = (e: PointerEvent) => {
          targetCursorX = e.clientX / Math.max(1, width)
          targetCursorY = e.clientY / Math.max(1, height)
          wakeStrength = Math.min(1, wakeStrength + 0.28)
        }

        window.addEventListener('pointermove', onPointerMove, { passive: true })

        cleanup = () => {
          observer.disconnect()
          darkMedia.removeEventListener('change', refreshState)
          window.removeEventListener('resize', resize)
          window.removeEventListener('pointermove', onPointerMove)
          root.destroy()
        }

        const reducedMotion = window.matchMedia(
          '(prefers-reduced-motion: reduce)',
        )
        let simTime = 0
        let lastNow = performance.now()

        const frame = (now: number) => {
          if (disposed) return

          const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000))
          lastNow = now

          if (!paused && !reducedMotion.matches) {
            simTime += dt
            cursorX += (targetCursorX - cursorX) * Math.min(1, dt * 10)
            cursorY += (targetCursorY - cursorY) * Math.min(1, dt * 10)
            wakeStrength = Math.max(0, wakeStrength - dt * 2.1)
          }

          uniformBuffer.write({
            res: d.vec4f(width, height, simTime, isLight),
            fgColor: d.vec4f(fg[0], fg[1], fg[2], 0),
            cursor: d.vec4f(cursorX, cursorY, wakeStrength, 0),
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

          rafId = window.requestAnimationFrame(frame)
        }

        rafId = window.requestAnimationFrame(frame)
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
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  )
}
