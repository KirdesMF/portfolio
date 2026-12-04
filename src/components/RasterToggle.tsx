import { useHotkey } from '@tanstack/react-hotkeys'
import { useStore } from '@tanstack/react-store'
import { RASTER_MODES, cycleRaster, desktopStore } from '../lib/desktop-store'

export function RasterToggle() {
  const rasterIndex = useStore(desktopStore, (s) => s.rasterIndex)
  const activeMode = RASTER_MODES[rasterIndex] ?? RASTER_MODES[0]

  useHotkey('R', () => {
    cycleRaster()
  })

  return (
    <button
      type="button"
      onClick={cycleRaster}
      aria-label={`Raster: ${activeMode}`}
      aria-keyshortcuts="r"
      className="group hover:animate-vhs-glitch focus-visible:animate-vhs-glitch flex cursor-pointer items-center gap-1.5 text-2xs uppercase tracking-wider text-foreground/75 transition-colors hover:text-foreground sm:gap-2"
    >
      <span>RASTER</span>
      <span className="text-foreground/45">{activeMode}</span>
      <kbd
        aria-hidden="true"
        className="pointer-events-none hidden select-none font-mono text-foreground/40 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none sm:inline"
      >
        [R]
      </kbd>
    </button>
  )
}
