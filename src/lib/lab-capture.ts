type FrameSink = (sourceCanvas: HTMLCanvasElement) => void

let activeSink: FrameSink | null = null

/**
 * Called right after `device.queue.submit(...)` inside a lab WebGPU canvas.
 * Zero-cost no-op unless the dev preview recorder is actively capturing.
 */
export function notifyLabCanvasFrame(canvas: HTMLCanvasElement) {
  if (activeSink) {
    activeSink(canvas)
  }
}

function readBackgroundHex(): string {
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

export async function recordLabPreview(
  slug: string,
  durationMs = 4000,
): Promise<{ videoPath: string; posterPath: string }> {
  const width = 640
  const height = 360
  const outCanvas = document.createElement('canvas')
  outCanvas.width = width
  outCanvas.height = height
  const ctx = outCanvas.getContext('2d')
  if (!ctx) throw new Error('2D context unavailable')

  const bgFill = readBackgroundHex()
  ctx.fillStyle = bgFill
  ctx.fillRect(0, 0, width, height)

  let posterBlob: Blob | null = null
  let posterTaken = false
  const startedAt = performance.now()

  const drawCover = (src: HTMLCanvasElement) => {
    if (src.width === 0 || src.height === 0) return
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

    if (!posterTaken && performance.now() - startedAt >= durationMs * 0.4) {
      posterTaken = true
      outCanvas.toBlob(
        (b) => {
          if (b) posterBlob = b
        },
        'image/webp',
        0.86,
      )
    }
  }

  activeSink = drawCover

  const { mimeType, ext } = pickRecorderMime()
  const stream = outCanvas.captureStream(30)
  const recorder = new MediaRecorder(
    stream,
    mimeType
      ? { mimeType, videoBitsPerSecond: 1_200_000 }
      : { videoBitsPerSecond: 1_200_000 },
  )
  const chunks: Array<Blob> = []
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data)
  }

  const videoBlob = await new Promise<Blob>((resolve, reject) => {
    recorder.onerror = () => reject(new Error('MediaRecorder error'))
    recorder.onstop = () => {
      activeSink = null
      resolve(new Blob(chunks, { type: mimeType || `video/${ext}` }))
    }
    recorder.start(100)
    window.setTimeout(() => {
      if (recorder.state === 'recording') {
        recorder.stop()
      }
    }, durationMs)
  })

  if (!posterBlob) {
    posterBlob = await new Promise<Blob | null>((resolve) =>
      outCanvas.toBlob(resolve, 'image/webp', 0.86),
    )
  }

  const savedVideo = await uploadDevAsset(slug, ext, videoBlob)
  const savedPoster = posterBlob
    ? await uploadDevAsset(slug, 'webp', posterBlob)
    : { path: '' }

  return {
    videoPath: savedVideo.path,
    posterPath: savedPoster.path,
  }
}
