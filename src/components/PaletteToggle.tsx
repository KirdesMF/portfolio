import { useHotkey } from '@tanstack/react-hotkeys'
import { useLoaderData } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { DEFAULT_PALETTE, PALETTES } from '../lib/theme'
import { runThemeTransition } from '../lib/theme-transition'
import { m } from '../paraglide/messages.js'
import type { Palette } from '../lib/theme'

function applyPaletteToDocument(palette: Palette) {
  if (palette === DEFAULT_PALETTE) {
    delete document.documentElement.dataset.palette
    document.cookie = 'palette=; path=/; SameSite=Lax; Max-Age=0'
  } else {
    document.documentElement.dataset.palette = palette
    document.cookie = `palette=${palette}; path=/; SameSite=Lax; Max-Age=31536000`
  }
}

export function PaletteToggle() {
  const { palette: initialPalette } = useLoaderData({ from: '__root__' })
  const [activePalette, setActivePalette] = useState<Palette>(initialPalette)

  useEffect(() => {
    setActivePalette(initialPalette)
  }, [initialPalette])

  function handleCycle() {
    const currentIndex = PALETTES.indexOf(activePalette)
    const next = PALETTES[(currentIndex + 1) % PALETTES.length]

    runThemeTransition(() => {
      setActivePalette(next)
      applyPaletteToDocument(next)
    })
  }

  useHotkey('T', () => {
    handleCycle()
  })

  return (
    <button
      type="button"
      onClick={handleCycle}
      aria-label={`${m.theme_label()}: ${activePalette}`}
      aria-keyshortcuts="t"
      className="group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch flex cursor-pointer items-center gap-1.5 text-2xs uppercase tracking-wider text-foreground/75 transition-colors hover:text-foreground sm:gap-2"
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
