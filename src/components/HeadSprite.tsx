import { useEffect, useRef, useState } from 'react'
import headAfroUrl from '../assets/head-afro.png'
import headTiedAfroUrl from '../assets/head-tied-afro.png'
import headCornrowsUrl from '../assets/head.png'
import type { CSSProperties } from 'react'

export type HeadSpriteVariant = 'cornrows' | 'afro' | 'tied-afro'

const SPRITE_URLS: Record<HeadSpriteVariant, string> = {
  cornrows: headCornrowsUrl,
  afro: headAfroUrl,
  'tied-afro': headTiedAfroUrl,
}

interface HeadSpriteProps {
  variant?: HeadSpriteVariant
  size?: number
  frames?: number
  durationSeconds?: number
  boil?: boolean
  glitch?: boolean
  className?: string
}

// Convert black-ink sprite sheet into a pure alpha mask once per variant so CSS mask-image
// + background-color: var(--foreground) works reliably in Safari (which fails
// to resolve oklch()/light-dark() CSS vars inside SVG <feFlood>).
const cachedMaskUrls = new Map<HeadSpriteVariant, string>()
const pendingMaskPromises = new Map<HeadSpriteVariant, Promise<string>>()

export function getHeadMaskUrl(
  variant: HeadSpriteVariant = 'cornrows',
): Promise<string> {
  const cached = cachedMaskUrls.get(variant)
  if (cached) return Promise.resolve(cached)
  const pending = pendingMaskPromises.get(variant)
  if (pending) return pending

  const spriteUrl = SPRITE_URLS[variant]
  const promise = new Promise<string>((resolve) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth
        canvas.height = img.naturalHeight
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(spriteUrl)
          return
        }
        ctx.drawImage(img, 0, 0)
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
        const data = imageData.data
        for (let i = 0; i < data.length; i += 4) {
          const lum = (data[i] + data[i + 1] + data[i + 2]) / 765
          const inkAlpha = Math.round(data[i + 3] * (1 - lum))
          data[i] = 255
          data[i + 1] = 255
          data[i + 2] = 255
          data[i + 3] = inkAlpha
        }
        ctx.putImageData(imageData, 0, 0)
        const mask = canvas.toDataURL('image/png')
        cachedMaskUrls.set(variant, mask)
        resolve(mask)
      } catch {
        resolve(spriteUrl)
      }
    }
    img.onerror = () => resolve(spriteUrl)
    img.src = spriteUrl
  })

  pendingMaskPromises.set(variant, promise)
  return promise
}

export function HeadSprite({
  variant = 'cornrows',
  size,
  frames = 8,
  durationSeconds = 1.8,
  boil = true,
  glitch = true,
  className,
}: HeadSpriteProps) {
  const [maskUrl, setMaskUrl] = useState<string | null>(
    () => cachedMaskUrls.get(variant) ?? null,
  )
  const [glitching, setGlitching] = useState(false)
  const clearTimerRef = useRef<number | null>(null)

  useEffect(() => {
    const cached = cachedMaskUrls.get(variant)
    if (cached) {
      setMaskUrl(cached)
      return
    }
    let active = true
    void getHeadMaskUrl(variant).then((url) => {
      if (active) setMaskUrl(url)
    })
    return () => {
      active = false
    }
  }, [variant])

  const triggerGlitch = () => {
    if (!glitch) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (document.documentElement.dataset.vhs === 'paused') return
    if (clearTimerRef.current !== null) {
      window.clearTimeout(clearTimerRef.current)
    }
    setGlitching(true)
    clearTimerRef.current = window.setTimeout(() => {
      setGlitching(false)
      clearTimerRef.current = null
    }, 240)
  }

  useEffect(() => {
    if (!glitch) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let scheduleId = 0

    const scheduleNext = () => {
      const speed = Number(document.documentElement.dataset.vhsSpeed) || 1
      const delay = (3200 + Math.random() * 5800) / Math.max(0.5, speed)
      scheduleId = window.setTimeout(() => {
        if (
          !reducedMotion.matches &&
          !document.hidden &&
          document.documentElement.dataset.vhs !== 'paused'
        ) {
          triggerGlitch()
        }
        scheduleNext()
      }, delay)
    }

    scheduleNext()
    const onBurst = () => triggerGlitch()
    window.addEventListener('vhs:burst', onBurst)

    return () => {
      window.clearTimeout(scheduleId)
      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current)
      }
      window.removeEventListener('vhs:burst', onBurst)
    }
  }, [glitch])

  const stripStyle = {
    width: `${frames * 100}%`,
    '--sprite-frames': frames,
    '--sprite-duration': `${durationSeconds}s`,
    ...(maskUrl
      ? {
          WebkitMaskImage: `url("${maskUrl}")`,
          maskImage: `url("${maskUrl}")`,
          WebkitMaskSize: '100% 100%',
          maskSize: '100% 100%',
          WebkitMaskRepeat: 'no-repeat',
          maskRepeat: 'no-repeat',
        }
      : undefined),
  } as CSSProperties

  return (
    <div
      aria-hidden="true"
      onMouseEnter={triggerGlitch}
      style={size !== undefined ? { width: size, height: size } : undefined}
      className={['relative select-none overflow-hidden', className]
        .filter(Boolean)
        .join(' ')}
    >
      <div
        className={
          glitching ? 'animate-vhs-glitch h-full w-full' : 'h-full w-full'
        }
      >
        <div className={boil ? 'animate-boil h-full w-full' : 'h-full w-full'}>
          <div className="h-full w-full overflow-hidden">
            {maskUrl && (
              <div
                style={stripStyle}
                className="animate-vhs-sprite pointer-events-none h-full bg-foreground will-change-transform"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
