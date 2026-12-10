type FrameSink = (sourceCanvas: HTMLCanvasElement) => void

let activeSink: FrameSink | null = null

/**
 * Called right after `device.queue.submit(...)` or 2D draw inside a lab canvas.
 * Zero-cost no-op unless the dev preview recorder is actively capturing.
 */
export function notifyLabCanvasFrame(canvas: HTMLCanvasElement) {
  if (activeSink) {
    activeSink(canvas)
  }
}

export function isLabCaptureActive() {
  return activeSink !== null
}

export interface LabCaptureOptions {
  slug: string
  durationSec: number
  seamlessLoop: boolean
  overlapSec?: number
  onProgress?: (state: {
    phase: 'buffer' | 'recording' | 'blending' | 'saving'
    progress: number
  }) => void
}

export interface LabCaptureResult {
  videoPath: string
  videoBytes: number
  posterPath: string
  posterBytes: number
}

function readBackgroundColor(): string {
  if (typeof document === 'undefined') return '#1c1c1c'
  const probe = document.createElement('span')
  probe.style.color = 'var(--background)'
  probe.style.display = 'none'
  document.body.appendChild(probe)
  const color = getComputedStyle(probe).color || '#1c1c1c'
  probe.remove()
  return color
}

function pickRecorderMime(): { mimeType: string; ext: 'mp4' | 'webm' } {
  const candidates: Array<{ mimeType: string; ext: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ]
  for (const c of candidates) {
    if (
      typeof MediaRecorder !== 'undefined' &&
      MediaRecorder.isTypeSupported(c.mimeType)
    ) {
      return c
    }
  }
  return { mimeType: '', ext: 'webm' }
}

async function uploadDevAsset(slug: string, ext: string, blob: Blob) {
  const res = await fetch(
    `/__lab-capture?slug=${encodeURIComponent(slug)}&ext=${encodeURIComponent(ext)}`,
    {
      method: 'POST',
      body: blob,
    },
  )
  if (!res.ok) {
    throw new Error(`Save failed (${res.status})`)
  }
  return (await res.json()) as { path: string; bytes: number }
}

interface CropRect {
  x: number
  y: number
  w: number
  h: number
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  src: CanvasImageSource,
  srcW: number,
  srcH: number,
  width: number,
  height: number,
  bgFill: string,
  crop?: CropRect,
) {
  if (srcW === 0 || srcH === 0) return
  ctx.globalAlpha = 1
  ctx.fillStyle = bgFill
  ctx.fillRect(0, 0, width, height)

  const baseX = crop ? crop.x : 0
  const baseY = crop ? crop.y : 0
  const baseW = crop ? crop.w : srcW
  const baseH = crop ? crop.h : srcH
  if (baseW <= 0 || baseH <= 0) return

  const srcAspect = baseW / baseH
  const dstAspect = width / height
  let sx = baseX
  let sy = baseY
  let sw = baseW
  let sh = baseH
  if (srcAspect > dstAspect) {
    sw = baseH * dstAspect
    sx = baseX + (baseW - sw) * 0.5
  } else {
    sh = baseW / dstAspect
    sy = baseY + (baseH - sh) * 0.5
  }
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, width, height)
}

interface RegionCaptureSession {
  video: HTMLVideoElement
  croppedByBrowser: boolean
  stageEl: HTMLElement | null
  stop: () => void
}

async function startDomRegionCapture(): Promise<RegionCaptureSession> {
  if (
    typeof navigator === 'undefined' ||
    typeof (navigator.mediaDevices as MediaDevices | undefined)
      ?.getDisplayMedia !== 'function'
  ) {
    throw new Error('Tab capture is not supported in this browser')
  }

  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: {
      displaySurface: 'browser',
      frameRate: { ideal: 30, max: 60 },
    },
    audio: false,
    // Chromium hints: default straight to the current tab
    preferCurrentTab: true,
    selfBrowserSurface: 'include',
  } as DisplayMediaStreamOptions)

  const track = stream.getVideoTracks()[0]
  const stageEl = document.querySelector<HTMLElement>('[data-lab-stage="true"]')
  let croppedByBrowser = false

  // Use Chromium Region Capture (CropTarget) when available to isolate only the experiment stage
  const winWithCrop = window as Window & {
    CropTarget?: { fromElement: (el: Element) => Promise<unknown> }
  }
  const trackWithCrop = track as MediaStreamTrack & {
    cropTo?: (target: unknown) => Promise<void>
  }
  if (
    stageEl &&
    winWithCrop.CropTarget &&
    typeof trackWithCrop.cropTo === 'function'
  ) {
    try {
      const target = await winWithCrop.CropTarget.fromElement(stageEl)
      await trackWithCrop.cropTo(target)
      croppedByBrowser = true
    } catch {
      // Fall back to manual stage rect cropping below
    }
  }

  const video = document.createElement('video')
  video.srcObject = stream
  video.muted = true
  video.playsInline = true
  await video.play()

  // Wait until at least one decoded frame is ready
  if (video.readyState < 2 || video.videoWidth === 0) {
    await new Promise<void>((resolve) => {
      const onReady = () => {
        video.removeEventListener('loadeddata', onReady)
        resolve()
      }
      video.addEventListener('loadeddata', onReady)
    })
  }

  return {
    video,
    croppedByBrowser,
    stageEl,
    stop: () => {
      video.pause()
      video.srcObject = null
      for (const t of stream.getTracks()) {
        t.stop()
      }
    },
  }
}

/**
 * Records a 640x360 preview clip from the active lab experiment.
 *
 * - Canvas / WebGPU experiments stream directly via `notifyLabCanvasFrame`.
 * - Pure DOM / CSS / SVG experiments (e.g. `backdrop-filter` liquid glass)
 *   automatically fall back to Region Capture (`getDisplayMedia` + `CropTarget`)
 *   cropped to `[data-lab-stage="true"]`.
 *
 * When `seamlessLoop` is enabled, buffers the first `overlapSec` (default 0.8s)
 * of frames before starting MediaRecorder, then smoothly cross-fades the final
 * `overlapSec` of recording back into those buffered head frames so the video
 * loops seamlessly with zero hard cut.
 */
export async function recordLabPreview(
  options: LabCaptureOptions,
): Promise<LabCaptureResult> {
  const {
    slug,
    durationSec,
    seamlessLoop,
    overlapSec = 0.8,
    onProgress,
  } = options

  const width = 640
  const height = 360
  const fps = 30
  const durationMs = Math.max(1000, Math.round(durationSec * 1000))
  const effectiveOverlapMs = seamlessLoop
    ? Math.min(Math.round(overlapSec * 1000), Math.round(durationMs * 0.4))
    : 0

  const outCanvas = document.createElement('canvas')
  outCanvas.width = width
  outCanvas.height = height
  const ctx = outCanvas.getContext('2d')
  if (!ctx) throw new Error('2D context unavailable')

  const bgFill = readBackgroundColor()
  ctx.fillStyle = bgFill
  ctx.fillRect(0, 0, width, height)

  const headFrames: Array<HTMLCanvasElement> = []
  let posterBlob: Blob | null = null as Blob | null
  let posterTaken = false

  const { mimeType, ext } = pickRecorderMime()
  const stream = outCanvas.captureStream(fps)
  const recorder = new MediaRecorder(
    stream,
    mimeType
      ? { mimeType, videoBitsPerSecond: 1_400_000 }
      : { videoBitsPerSecond: 1_400_000 },
  )
  const chunks: Array<Blob> = []
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data)
  }

  let startedAt = 0
  const totalMs = durationMs + effectiveOverlapMs
  let recorderStarted = false
  let stopped = false
  let receivedCanvasFrame = false
  let domSession: RegionCaptureSession | null = null
  let domIntervalId = 0
  let safetyTimerId = 0

  const videoBlob = await new Promise<Blob>((resolve, reject) => {
    const cleanupResources = () => {
      activeSink = null
      if (domIntervalId) {
        window.clearInterval(domIntervalId)
        domIntervalId = 0
      }
      if (safetyTimerId) {
        window.clearTimeout(safetyTimerId)
        safetyTimerId = 0
      }
      if (domSession) {
        domSession.stop()
        domSession = null
      }
    }

    const stopAll = () => {
      if (stopped) return
      stopped = true
      cleanupResources()
      if (recorder.state === 'recording') {
        recorder.stop()
      } else {
        reject(new Error('No frames captured'))
      }
    }

    recorder.onerror = () => {
      stopped = true
      cleanupResources()
      reject(new Error('MediaRecorder error'))
    }
    recorder.onstop = () => {
      cleanupResources()
      resolve(new Blob(chunks, { type: mimeType || `video/${ext}` }))
    }

    const pushFrame = (
      src: CanvasImageSource,
      srcW: number,
      srcH: number,
      crop?: CropRect,
    ) => {
      if (stopped) return
      const now = performance.now()
      if (startedAt === 0) {
        startedAt = now
        safetyTimerId = window.setTimeout(stopAll, totalMs + 300)
        if (effectiveOverlapMs === 0 && !recorderStarted) {
          recorderStarted = true
          recorder.start(100)
        }
      }

      const elapsed = now - startedAt

      if (effectiveOverlapMs > 0 && elapsed < effectiveOverlapMs) {
        // Phase 1: Buffer head frames for seamless tail cross-fade
        drawCover(ctx, src, srcW, srcH, width, height, bgFill, crop)
        const snap = document.createElement('canvas')
        snap.width = width
        snap.height = height
        const sctx = snap.getContext('2d')
        if (sctx) sctx.drawImage(outCanvas, 0, 0)
        headFrames.push(snap)
        onProgress?.({
          phase: 'buffer',
          progress: Math.min(1, elapsed / effectiveOverlapMs),
        })
        return
      }

      if (!recorderStarted) {
        recorderStarted = true
        recorder.start(100)
      }

      const recElapsed = elapsed - effectiveOverlapMs
      drawCover(ctx, src, srcW, srcH, width, height, bgFill, crop)

      // Grab poster frame ~35% into the recorded clip
      if (!posterTaken && recElapsed >= durationMs * 0.35) {
        posterTaken = true
        outCanvas.toBlob(
          (b) => {
            if (b) posterBlob = b
          },
          'image/webp',
          0.86,
        )
      }

      // Phase 3: Cross-fade final overlap window into buffered head frames
      const blendStart = durationMs - effectiveOverlapMs
      if (
        effectiveOverlapMs > 0 &&
        headFrames.length > 0 &&
        recElapsed >= blendStart
      ) {
        const t = Math.max(
          0,
          Math.min(1, (recElapsed - blendStart) / effectiveOverlapMs),
        )
        // Smooth cosine ease for invisible loop seam
        const alpha = 0.5 - 0.5 * Math.cos(t * Math.PI)
        const idx = Math.min(
          headFrames.length - 1,
          Math.floor(t * headFrames.length),
        )
        ctx.save()
        ctx.globalAlpha = alpha
        ctx.drawImage(headFrames[idx], 0, 0)
        ctx.restore()
        onProgress?.({ phase: 'blending', progress: t })
      } else {
        onProgress?.({
          phase: 'recording',
          progress: Math.min(1, recElapsed / Math.max(1, durationMs)),
        })
      }

      if (elapsed >= totalMs) {
        stopAll()
      }
    }

    activeSink = (src: HTMLCanvasElement) => {
      receivedCanvasFrame = true
      pushFrame(src, src.width, src.height)
    }

    // If no canvas emits a frame within 250ms, fall back to DOM/CSS Region Capture
    window.setTimeout(() => {
      if (receivedCanvasFrame || stopped) return
      activeSink = null
      void startDomRegionCapture()
        .then((session) => {
          if (stopped) {
            session.stop()
            return
          }
          domSession = session
          const pump = () => {
            if (stopped || !domSession) return
            const { video, croppedByBrowser, stageEl } = domSession
            const vw = video.videoWidth
            const vh = video.videoHeight
            if (vw === 0 || vh === 0) return

            let crop: CropRect | undefined
            if (!croppedByBrowser && stageEl) {
              const rect = stageEl.getBoundingClientRect()
              const sx = vw / Math.max(1, window.innerWidth)
              const sy = vh / Math.max(1, window.innerHeight)
              crop = {
                x: Math.max(0, rect.left * sx),
                y: Math.max(0, rect.top * sy),
                w: Math.min(vw, rect.width * sx),
                h: Math.min(vh, rect.height * sy),
              }
            }
            pushFrame(video, vw, vh, crop)
          }
          pump()
          domIntervalId = window.setInterval(pump, Math.round(1000 / fps))
        })
        .catch((err) => {
          stopped = true
          cleanupResources()
          reject(
            err instanceof Error ? err : new Error('DOM capture cancelled'),
          )
        })
    }, 250)
  })

  // Release temporary head frame buffers
  headFrames.length = 0

  if (!posterBlob) {
    posterBlob = await new Promise<Blob | null>((resolve) =>
      outCanvas.toBlob(resolve, 'image/webp', 0.86),
    )
  }

  onProgress?.({ phase: 'saving', progress: 1 })
  const savedVideo = await uploadDevAsset(slug, ext, videoBlob)
  const savedPoster = posterBlob
    ? await uploadDevAsset(slug, 'webp', posterBlob)
    : { path: '', bytes: 0 }

  window.dispatchEvent(
    new CustomEvent('vhs:lab-media-updated', { detail: { slug } }),
  )

  return {
    videoPath: savedVideo.path,
    videoBytes: savedVideo.bytes,
    posterPath: savedPoster.path,
    posterBytes: savedPoster.bytes,
  }
}
