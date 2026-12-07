import { useEffect, useMemo, useRef } from 'react'
import { AsteriskIcon } from './AsteriskIcon'

const SCRAMBLE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/:·-'
const SCRAMBLE_TICK_MS = 38

interface Token {
  text: string
  kind: 'word' | 'asterisk' | 'other'
}

interface WordMeasurement {
  el: HTMLSpanElement
  text: string
  baseLeft: number
  width: number
  lastRendered: string
}

interface ScrambleMarqueeProps {
  text: string
  ariaLabel?: string
  durationSeconds?: number
  className?: string
}

function tokenize(text: string): Array<Token> {
  const parts = text.match(/[A-Za-z0-9:_-]+|·|[^A-Za-z0-9:_-·]+/g)
  if (!parts) return [{ text, kind: 'other' }]
  return parts.map((part) => ({
    text: part,
    kind:
      part === '·'
        ? 'asterisk'
        : /[A-Za-z0-9]/.test(part)
          ? 'word'
          : 'other',
  }))
}

function randomGlyph() {
  return SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)]
}

export function ScrambleMarquee({
  text,
  ariaLabel,
  durationSeconds = 18,
  className,
}: ScrambleMarqueeProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const trackRef = useRef<HTMLSpanElement | null>(null)
  const copyRef = useRef<HTMLSpanElement | null>(null)
  const tokens = useMemo(() => tokenize(text), [text])

  useEffect(() => {
    const container = containerRef.current
    const track = trackRef.current
    const copy = copyRef.current
    if (!container || !track || !copy) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reducedMotion.matches) {
      track.style.transform = 'translate3d(0, 0, 0)'
      return
    }

    let containerWidth = 0
    let loopWidth = 0
    let words: Array<WordMeasurement> = []

    const measure = () => {
      containerWidth = container.clientWidth
      loopWidth = copy.offsetWidth
      const trackRect = track.getBoundingClientRect()
      const wordEls = track.querySelectorAll<HTMLSpanElement>('[data-word]')
      words = Array.from(wordEls).map((el) => {
        const original = el.dataset.word ?? el.textContent
        const rect = el.getBoundingClientRect()
        return {
          el,
          text: original,
          baseLeft: rect.left - trackRect.left,
          width: rect.width,
          lastRendered: el.textContent,
        }
      })
    }

    let offset = 0
    let lastTime = performance.now()
    let scrambleAccum = 0
    let rafId = 0
    let active = true

    const updateWords = (rollGlyphs: boolean) => {
      if (containerWidth <= 0) return
      const enterZone = Math.min(46, containerWidth * 0.28)
      const exitZone = Math.min(46, containerWidth * 0.28)
      const enterStart = containerWidth - enterZone

      for (let wi = 0; wi < words.length; wi++) {
        const w = words[wi]
        const left = w.baseLeft - offset
        const right = left + w.width

        // Completely offscreen: restore original text once so measurements stay exact
        if (right <= -8 || left >= containerWidth + 8) {
          if (w.lastRendered !== w.text) {
            w.el.textContent = w.text
            w.lastRendered = w.text
          }
          continue
        }

        // Completely inside the clear middle zone
        if (left >= exitZone && right <= enterStart) {
          if (w.lastRendered !== w.text) {
            w.el.textContent = w.text
            w.lastRendered = w.text
          }
          continue
        }

        // Word overlaps enter or exit scramble zone
        if (!rollGlyphs) continue

        const len = w.text.length
        let out = ''
        for (let i = 0; i < len; i++) {
          const ch = w.text[i]
          const charX = left + ((i + 0.5) / len) * w.width
          // Slight per-character jitter so decode/encode feels organic
          const jitter = (((i * 31 + wi * 17) % 11) - 5) * 1.4

          let depth = 0
          if (charX + jitter > enterStart) {
            depth = Math.min(
              1,
              Math.max(0, (charX + jitter - enterStart) / enterZone),
            )
          } else if (charX + jitter < exitZone) {
            depth = Math.min(
              1,
              Math.max(0, (exitZone - (charX + jitter)) / exitZone),
            )
          }

          if (depth <= 0) {
            out += ch
          } else if (depth >= 0.38 || Math.random() < depth / 0.38) {
            out += randomGlyph()
          } else {
            out += ch
          }
        }

        if (out !== w.lastRendered) {
          w.el.textContent = out
          w.lastRendered = out
        }
      }
    }

    measure()
    updateWords(true)
    void document.fonts.ready.then(() => {
      if (active) {
        measure()
        updateWords(true)
      }
    })

    const ro = new ResizeObserver(() => {
      measure()
    })
    ro.observe(container)
    ro.observe(copy)

    const step = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000))
      lastTime = now

      const paused =
        document.hidden || document.documentElement.dataset.vhs === 'paused'

      if (!paused && loopWidth > 0) {
        const speed = Number(document.documentElement.dataset.vhsSpeed) || 1
        const pxPerSec = (loopWidth / durationSeconds) * speed
        offset = (offset + pxPerSec * dt) % loopWidth
        track.style.transform = `translate3d(${-offset}px, 0, 0)`

        scrambleAccum += dt * 1000 * speed
        const shouldRoll = scrambleAccum >= SCRAMBLE_TICK_MS
        if (shouldRoll) {
          scrambleAccum %= SCRAMBLE_TICK_MS
        }
        updateWords(shouldRoll)
      }

      rafId = window.requestAnimationFrame(step)
    }

    rafId = window.requestAnimationFrame(step)

    return () => {
      active = false
      window.cancelAnimationFrame(rafId)
      ro.disconnect()
    }
  }, [durationSeconds, tokens])

  const renderCopy = (copyIndex: number) => (
    <span
      ref={copyIndex === 0 ? copyRef : undefined}
      className="inline-flex shrink-0 items-center pr-1"
    >
      {tokens.map((token, idx) => {
        if (token.kind === 'word') {
          return (
            <span key={`${copyIndex}-${idx}`} data-word={token.text}>
              {token.text}
            </span>
          )
        }
        if (token.kind === 'asterisk') {
          return (
            <span
              key={`${copyIndex}-${idx}`}
              className="inline-flex items-center px-0.5 text-accent"
            >
              <AsteriskIcon className="h-2 w-2 shrink-0" />
            </span>
          )
        }
        return <span key={`${copyIndex}-${idx}`}>{token.text}</span>
      })}
    </span>
  )

  return (
    <div
      ref={containerRef}
      aria-label={ariaLabel ?? text}
      className={[
        'overflow-hidden whitespace-pre tabular-nums mask-x-from-92% mask-x-to-100%',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span
        ref={trackRef}
        aria-hidden="true"
        className="inline-flex w-max will-change-transform"
      >
        {renderCopy(0)}
        {renderCopy(1)}
      </span>
    </div>
  )
}
