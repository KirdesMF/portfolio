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

function drawCover(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  width: number,
  height: number,
  bgFill: string,
) {
  if (src.width === 0 || src.height === 0) return
  ctx.globalAlpha = 1
  ctx.fillStyle = bgFill
  ctx.fillRect(0, 0, width, height)

  const srcAspect = src.width / src.height
  const dstAspect = width / height
  let sx = 0
  let sy = 0
  let sw = src.width
  let sh = src.height
  if (srcAspect > dstAspect) {
    sw = src.height * dstAspect
    sx = (src.width - sw) * 0.5
  } else {
    sh = src.width / dstAspect
    sy = (src.height - sh) * 0.5
  }
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, width, height)
}

/**
 * Records a 640x360 preview clip directly from the active lab canvas.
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
  let posterBlob: Blob | null = null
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

  const startedAt = performance.now()
  const totalMs = durationMs + effectiveOverlapMs
  let recorderStarted = false
  let stopped = false

  const stopAll = () => {
    if (stopped) return
    stopped = true
    activeSink = null
    if (recorder.state === 'recording') {
      recorder.stop()
    }
  }

  const videoBlob = await new Promise<Blob>((resolve, reject) => {
    recorder.onerror = () => {
      activeSink = null
      reject(new Error('MediaRecorder error'))
    }
    recorder.onstop = () => {
      activeSink = null
      resolve(new Blob(chunks, { type: mimeType || `video/${ext}` }))
    }

    if (effectiveOverlapMs === 0) {
      recorder.start(100)
      recorderStarted = true
    }

    activeSink = (src: HTMLCanvasElement) => {
      if (stopped) return
      const elapsed = performance.now() - startedAt

      if (effectiveOverlapMs > 0 && elapsed < effectiveOverlapMs) {
        // Phase 1: Buffer head frames for seamless tail cross-fade
        drawCover(ctx, src, width, height, bgFill)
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
      drawCover(ctx, src, width, height, bgFill)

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

    // Safety timer in case canvas stops emitting frames
    window.setTimeout(stopAll, totalMs + 250)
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
