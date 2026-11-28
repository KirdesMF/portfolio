import { useEffect, useRef } from 'react'

export function ViewportStats() {
  const fpsRef = useRef<HTMLSpanElement>(null)
  const sizeRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const updateSize = () => {
      if (sizeRef.current) {
        sizeRef.current.textContent = `${window.innerWidth}×${window.innerHeight}`
      }
    }
    updateSize()
    window.addEventListener('resize', updateSize, { passive: true })

    let rafId = 0
    let frames = 0
    let lastSample = performance.now()

    const shouldRun = () =>
      document.documentElement.dataset.vhs !== 'paused' && !document.hidden

    const tick = (now: number) => {
      if (!shouldRun()) {
        rafId = 0
        return
      }
      frames += 1
      const elapsed = now - lastSample
      if (elapsed >= 500) {
        const fps = Math.round((frames * 1000) / elapsed)
        if (fpsRef.current) {
          fpsRef.current.textContent = `${String(fps).padStart(2, '0')} FPS`
        }
        frames = 0
        lastSample = now
      }
      rafId = window.requestAnimationFrame(tick)
    }

    const sync = () => {
      if (shouldRun()) {
        if (!rafId) {
          frames = 0
          lastSample = performance.now()
          rafId = window.requestAnimationFrame(tick)
        }
      } else if (rafId) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const observer = new MutationObserver(sync)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-vhs'],
    })
    document.addEventListener('visibilitychange', sync)
    sync()

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', updateSize)
      document.removeEventListener('visibilitychange', sync)
      observer.disconnect()
    }
  }, [])

  return (
    <div
      aria-hidden="true"
      className="select-none text-[11px] uppercase tabular-nums tracking-wider text-foreground/35"
    >
      <span ref={fpsRef}>-- FPS</span>
      <span className="mx-1.5">·</span>
      <span ref={sizeRef}>----×----</span>
    </div>
  )
}
