import { useHotkey } from '@tanstack/react-hotkeys'
import { useLoaderData, useRouter } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { DEFAULT_PALETTE, PALETTES, setPalette } from '../lib/theme'
import { runThemeTransition } from '../lib/theme-transition'
import { m } from '../paraglide/messages.js'
import type { Palette } from '../lib/theme'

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

  async function handleCycle() {
    const currentIndex = PALETTES.indexOf(activePalette)
    const next = PALETTES[(currentIndex + 1) % PALETTES.length]

    runThemeTransition(() => {
      setActivePalette(next)
      applyPaletteToDocument(next)
    })

    await setPalette({ data: next })
    await router.invalidate()
  }

  useHotkey('T', () => {
    void handleCycle()
  })

  return (
    <button
      type="button"
      onClick={() => void handleCycle()}
      aria-label={`${m.theme_label()}: ${activePalette}`}
      aria-keyshortcuts="t"
      className="group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch flex cursor-pointer items-center gap-1.5 text-hud uppercase tracking-wider text-foreground/75 transition-colors hover:text-foreground sm:gap-2 sm:text-xs"
    >
      <span>{m.theme_label()}</span>
      <span className="text-foreground/45">{activePalette}</span>
      <kbd
        aria-hidden="true"
        className="pointer-events-none hidden select-none font-mono text-foreground/40 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none sm:inline"
      >
        [T]
      </kbd>
    </button>
  )
}
