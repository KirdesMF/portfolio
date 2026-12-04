import { useStore } from '@tanstack/react-store'
import { useEffect, useRef, useState } from 'react'
import { desktopStore } from '../lib/desktop-store'
import { gpuTextStore, notifyGpuTextDirty } from '../lib/gpu-text-layer'
import { m } from '../paraglide/messages.js'

const SCRAMBLE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/:·-'
const FRAME_MS = 26
const LINE_STAGGER_TICKS = 5
const DECODE_HEAD = 4

// 4 completely disjoint inner-orbit CSS Grid zones around the center 3D object
const QUOTE_SLOTS = [
  'col-span-12 row-start-1 self-start justify-self-center text-center sm:col-start-2 sm:col-span-4 sm:row-start-2 sm:justify-self-start sm:text-left',
  'col-span-12 row-start-1 self-start justify-self-center text-center sm:col-start-7 sm:col-span-5 sm:row-start-2 sm:justify-self-end sm:text-right',
  'col-span-12 row-start-6 self-end justify-self-center text-center sm:col-start-2 sm:col-span-4 sm:row-start-5 sm:justify-self-start sm:text-left',
  'col-span-12 row-start-6 self-end justify-self-center text-center sm:col-start-7 sm:col-span-5 sm:row-start-5 sm:justify-self-end sm:text-right',
] as const

const CHANNEL_CONFIGS = [
  { initialDelayMs: 2200, holdMs: 4600, idleMinMs: 3600, idleJitterMs: 3800 },
  { initialDelayMs: 5000, holdMs: 4200, idleMinMs: 4400, idleJitterMs: 4200 },
] as const

interface ChannelView {
  lines: Array<string>
  slotIndex: number
}

interface ChannelRuntime {
  currentLines: Array<string>
  quoteIdx: number
  slotIdx: number
  phase: 'idle' | 'showing'
  scrambleId: number | null
  timerId: number | null
}

function randomGlyph() {
  return SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)]
}

function renderScrambledLine(
  startText: string,
  targetText: string,
  localTick: number,
  lineTicks: number,
) {
  if (localTick <= 0) {
    return targetText.length > startText.length
      ? '\u00A0'.repeat(targetText.length)
      : startText
  }
  if (localTick >= lineTicks) {
    return targetText.length === 0
      ? '\u00A0'.repeat(startText.length)
      : targetText
  }

  const progress = localTick / lineTicks

  if (targetText.length >= startText.length) {
    // Scrambling in: pad unseen tail with NBSP so monospaced columns never shift
    const revealed = Math.min(
      targetText.length,
      Math.ceil(progress * (targetText.length + DECODE_HEAD)),
    )
    const resolved = Math.max(0, revealed - DECODE_HEAD)
    let out = ''
    for (let i = 0; i < targetText.length; i++) {
      if (i >= revealed) {
        out += '\u00A0'
      } else if (i < resolved || targetText[i] === ' ') {
        out += targetText[i]
      } else {
        out += randomGlyph()
      }
    }
    return out
  }

  // Scrambling out: replace dissolved tail with NBSP so text stays rock-steady in place
  const remaining = Math.max(0, Math.round(startText.length * (1 - progress)))
  const stableCount = Math.max(0, remaining - DECODE_HEAD)
  let out = ''
  for (let i = 0; i < startText.length; i++) {
    if (i >= remaining) {
      out += '\u00A0'
    } else if (i < stableCount || startText[i] === ' ') {
      out += startText[i]
    } else {
      out += randomGlyph()
    }
  }
  return out
}

function pickAvailable(count: number, excluded: Set<number>) {
  const candidates: Array<number> = []
  for (let i = 0; i < count; i++) {
    if (!excluded.has(i)) candidates.push(i)
  }
  if (candidates.length === 0) return Math.floor(Math.random() * count)
  return candidates[Math.floor(Math.random() * candidates.length)]
}

export function AmbientQuotes() {
  const paused = useStore(desktopStore, (s) => s.paused)
  const isMobile = useStore(desktopStore, (s) => s.isMobile)
  const gpuActive = useStore(gpuTextStore, (s) => s.active)
  const [views, setViews] = useState<Array<ChannelView>>([
    { lines: [], slotIndex: 0 },
    { lines: [], slotIndex: 3 },
  ])

  const runtimesRef = useRef<Array<ChannelRuntime>>([
    {
      currentLines: [],
      quoteIdx: -1,
      slotIdx: -1,
      phase: 'idle',
      scrambleId: null,
      timerId: null,
    },
    {
      currentLines: [],
      quoteIdx: -1,
      slotIdx: -1,
      phase: 'idle',
      scrambleId: null,
      timerId: null,
    },
  ])

  const quotes = [
    m.quote_1(),
    m.quote_2(),
    m.quote_3(),
    m.quote_4(),
    m.quote_5(),
    m.quote_6(),
    m.quote_7(),
    m.quote_8(),
    m.quote_9(),
    m.quote_10(),
    m.quote_11(),
    m.quote_12(),
    m.quote_13(),
    '// SOFTWARE ENGINEER',
    '// DESIGN ENGINEER',
    '// FULLSTACK ENGINEER',
    '// CREATIVE DEVELOPER',
  ]
  const quotesRef = useRef(quotes)
  quotesRef.current = quotes

  useEffect(() => {
    const runtimes = runtimesRef.current

    const stopChannel = (ch: number) => {
      const rt = runtimes[ch]
      if (rt.timerId !== null) {
        window.clearTimeout(rt.timerId)
        rt.timerId = null
      }
      if (rt.scrambleId !== null) {
        window.clearInterval(rt.scrambleId)
        rt.scrambleId = null
      }
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      stopChannel(0)
      stopChannel(1)
      return
    }

    if (paused) {
      stopChannel(0)
      stopChannel(1)
      return
    }

    let cancelled = false
    const activeChannels = isMobile ? [0] : [0, 1]

    if (isMobile) {
      stopChannel(1)
      runtimes[1].currentLines = []
      runtimes[1].phase = 'idle'
      setViews((prev) => [prev[0], { ...prev[1], lines: [] }])
    }

    const updateChannelView = (
      ch: number,
      nextLines: Array<string>,
      slotIndex?: number,
    ) => {
      setViews((prev) =>
        prev.map((item, idx) =>
          idx === ch
            ? {
                lines: nextLines,
                slotIndex: slotIndex ?? item.slotIndex,
              }
            : item,
        ),
      )
    }

    const scrambleChannel = (
      ch: number,
      targetLines: Array<string>,
      onDone: () => void,
    ) => {
      const rt = runtimes[ch]
      if (rt.scrambleId !== null) {
        window.clearInterval(rt.scrambleId)
        rt.scrambleId = null
      }

      const startSnapshot = [...rt.currentLines]
      const lineCount = Math.max(startSnapshot.length, targetLines.length)
      if (lineCount === 0) {
        rt.currentLines = []
        updateChannelView(ch, [])
        onDone()
        return
      }

      const lineDurations = Array.from({ length: lineCount }, (_, idx) => {
        const fromLen = (startSnapshot[idx] ?? '').length
        const toLen = (targetLines[idx] ?? '').length
        return Math.max(fromLen, toLen) + DECODE_HEAD + 2
      })
      const totalTicks = Math.max(
        ...lineDurations.map((d, idx) => d + idx * LINE_STAGGER_TICKS),
      )

      let tick = 0
      rt.scrambleId = window.setInterval(() => {
        if (
          document.hidden ||
          document.documentElement.dataset.vhs === 'paused'
        ) {
          return
        }

        tick += 1
        const nextLines = Array.from({ length: lineCount }, (_, idx) =>
          renderScrambledLine(
            startSnapshot[idx] ?? '',
            targetLines[idx] ?? '',
            tick - idx * LINE_STAGGER_TICKS,
            lineDurations[idx],
          ),
        )

        rt.currentLines = nextLines
        updateChannelView(ch, nextLines)

        if (tick >= totalTicks) {
          if (rt.scrambleId !== null) {
            window.clearInterval(rt.scrambleId)
            rt.scrambleId = null
          }
          rt.currentLines = targetLines
          // Keep NBSP-padded lines in DOM when dissolving so height never collapses mid-fade
          updateChannelView(
            ch,
            targetLines.length === 0 ? nextLines : targetLines,
          )
          onDone()
        }
      }, FRAME_MS)
    }

    const scheduleChannel = (ch: number, delay: number) => {
      const rt = runtimes[ch]
      const cfg = CHANNEL_CONFIGS[ch]

      rt.timerId = window.setTimeout(() => {
        if (cancelled) return
        if (
          document.hidden ||
          document.documentElement.dataset.vhs === 'paused'
        ) {
          scheduleChannel(ch, 1000)
          return
        }

        if (rt.phase === 'idle') {
          const usedQuotes = new Set<number>()
          const usedSlots = new Set<number>()
          for (const other of runtimes) {
            if (other.quoteIdx >= 0) usedQuotes.add(other.quoteIdx)
            if (other.slotIdx >= 0) usedSlots.add(other.slotIdx)
          }

          const nextQuote = pickAvailable(quotesRef.current.length, usedQuotes)
          const nextSlot = pickAvailable(QUOTE_SLOTS.length, usedSlots)

          rt.quoteIdx = nextQuote
          rt.slotIdx = nextSlot
          rt.phase = 'showing'
          updateChannelView(ch, rt.currentLines, nextSlot)

          const targetLines = quotesRef.current[nextQuote].split('\n')
          scrambleChannel(ch, targetLines, () => {
            if (!cancelled) {
              scheduleChannel(ch, cfg.holdMs)
            }
          })
        } else {
          rt.phase = 'idle'
          scrambleChannel(ch, [], () => {
            if (!cancelled) {
              scheduleChannel(
                ch,
                cfg.idleMinMs + Math.random() * cfg.idleJitterMs,
              )
            }
          })
        }
      }, delay)
    }

    for (const ch of activeChannels) {
      const rt = runtimes[ch]
      const cfg = CHANNEL_CONFIGS[ch]
      const firstDelay =
        rt.quoteIdx === -1
          ? cfg.initialDelayMs
          : rt.phase === 'showing'
            ? 1600 + ch * 900
            : 1200 + ch * 1100
      scheduleChannel(ch, firstDelay)
    }

    return () => {
      cancelled = true
      stopChannel(0)
      stopChannel(1)
    }
  }, [paused, isMobile])

  useEffect(() => {
    notifyGpuTextDirty()
  }, [views])

  return (
    <div
      aria-hidden="true"
      className={[
        'pointer-events-none absolute inset-0 mx-auto grid w-full max-w-3xl grid-cols-12 grid-rows-6 py-1 sm:py-6',
        gpuActive ? 'opacity-0' : '',
      ].join(' ')}
    >
      {views.map((view, chIdx) => {
        const isVisible = view.lines.some(
          (line) => line.replace(/\u00A0/g, '').trim().length > 0,
        )
        return (
          <div key={chIdx} className={QUOTE_SLOTS[view.slotIndex]}>
            <p
              data-gpu-text="quote"
              data-gpu-opacity={isVisible ? '1' : '0'}
              className={[
                gpuActive ? '' : 'animate-boil',
                'select-none text-3xs leading-relaxed tabular-nums tracking-wider text-foreground/45 transition-opacity duration-200 sm:text-2xs',
                isVisible ? 'opacity-100' : 'opacity-0',
              ].join(' ')}
            >
              {view.lines.map((line, lineIdx) => (
                <span
                  key={lineIdx}
                  data-gpu-line
                  className="block min-h-[1.2em] whitespace-pre"
                >
                  {line}
                </span>
              ))}
            </p>
          </div>
        )
      })}
    </div>
  )
}
