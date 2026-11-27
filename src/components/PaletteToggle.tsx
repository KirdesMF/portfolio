import { useEffect, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { useLoaderData, useRouter } from '@tanstack/react-router'
import {
  DEFAULT_PALETTE,
  PALETTES,
  setPalette,
  type Palette,
} from '../lib/theme'
import { m } from '../paraglide/messages.js'

function applyPaletteToDocument(palette: Palette) {
  if (palette === DEFAULT_PALETTE) {
    delete document.documentElement.dataset.palette
  } else {
    document.documentElement.dataset.palette = palette
  }
}

export function PaletteToggle() {
  const { palette: initialPalette } = useLoaderData({ from: '__root__' })
  const router = useRouter()
  const [activePalette, setActivePalette] = useState<Palette>(initialPalette)

  useEffect(() => {
    setActivePalette(initialPalette)
  }, [initialPalette])

  async function handleCycle(event: MouseEvent<HTMLButtonElement>) {
    const currentIndex = PALETTES.indexOf(activePalette)
    const next = PALETTES[(currentIndex + 1) % PALETTES.length]

    const rect = event.currentTarget.getBoundingClientRect()
    const x =
      event.clientX || event.clientY
        ? event.clientX
        : rect.left + rect.width / 2
    const y =
      event.clientX || event.clientY
        ? event.clientY
        : rect.top + rect.height / 2

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches

    const commit = () => {
      setActivePalette(next)
      applyPaletteToDocument(next)
    }

    window.dispatchEvent(new Event('vhs:burst'))

    if (
      !reducedMotion &&
      typeof document.startViewTransition === 'function'
    ) {
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      )

      const transition = document.startViewTransition(() => {
        flushSync(() => {
          commit()
        })
      })

      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 520,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              pseudoElement: '::view-transition-new(root)',
            },
          )
        })
        .catch(() => {})
    } else {
      commit()
    }

    await setPalette({ data: next })
    await router.invalidate()
  }

  return (
    <button
      type="button"
      onClick={(e) => void handleCycle(e)}
      aria-label={`${m.theme_label()}: ${activePalette}`}
      className="hover-vhs-plain flex cursor-pointer items-center gap-2 text-xs uppercase tracking-wider text-foreground/75 transition-colors hover:text-foreground"
    >
      <span>{m.theme_label()}</span>
      <span className="text-foreground/45">{activePalette}</span>
    </button>
  )
}
