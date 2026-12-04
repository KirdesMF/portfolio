import { useEffect, useRef } from 'react'
import { subscribeMagnetCharge } from '../lib/vhs-signal'
import { m } from '../paraglide/messages.js'

const SEGMENTS = 8
const SEGMENT_INDICES = Array.from({ length: SEGMENTS }, (_, i) => i)

export function MagnetChargeHint() {
  const gaugeRef = useRef<HTMLSpanElement>(null)
  const labelRef = useRef<HTMLSpanElement>(null)
  const segRefs = useRef<Array<HTMLSpanElement | null>>([])

  useEffect(() => {
    return subscribeMagnetCharge(({ charge }) => {
      const clamped = Math.max(0, Math.min(1, charge))
      const litFloat = clamped * SEGMENTS
      const isFull = clamped >= 0.96

      for (let i = 0; i < SEGMENTS; i++) {
        const el = segRefs.current[i]
        if (!el) continue
        const fill = Math.max(0, Math.min(1, litFloat - i))
        if (fill <= 0.02) {
          el.style.opacity = '0.16'
        } else {
          el.style.opacity = String(0.28 + fill * (isFull ? 0.72 : 0.58))
        }
      }

      if (gaugeRef.current) {
        gaugeRef.current.classList.toggle('animate-vhs-charge-shake', isFull)
      }
      if (labelRef.current) {
        labelRef.current.style.opacity = clamped > 0.02 ? '0.75' : ''
      }
    })
  }, [])

  return (
    <div className="mb-0.5 hidden select-none items-center gap-1.5 text-2xs uppercase tracking-wider text-foreground/35 sm:flex">
      <span
        ref={labelRef}
        className="transition-opacity duration-150 motion-reduce:transition-none"
      >
        {m.magnet_hint()}
      </span>
      <span
        ref={gaugeRef}
        aria-hidden="true"
        className="inline-flex items-center gap-px text-accent/85"
      >
        <span className="text-foreground/35">[</span>
        <span className="inline-flex items-center gap-0.5 px-0.5">
          {SEGMENT_INDICES.map((idx) => (
            <span
              key={idx}
              ref={(el) => {
                segRefs.current[idx] = el
              }}
              style={{ opacity: 0.16 }}
              className="inline-block h-1.75 w-0.5 bg-current"
            />
          ))}
        </span>
        <span className="text-foreground/35">]</span>
      </span>
    </div>
  )
}
