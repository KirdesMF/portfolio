import { useStore } from '@tanstack/react-store'
import { desktopStore } from '../lib/desktop-store'
import { WidgetShell } from './WidgetShell'
import { WireframeCone } from './WireframeCone'

interface ComingSoonWidgetProps {
  id: 'lab' | 'work'
  title: 'LAB' | 'WORK'
}

const PANEL_WIDTH = 248
const PANEL_PADDING = 12
const MARQUEE_TEXT = 'COMING SOON · '

export function ComingSoonWidget({ id, title }: ComingSoonWidgetProps) {
  const speed = useStore(desktopStore, (s) => s.speed)
  const marqueeChunk = MARQUEE_TEXT.repeat(4)

  const getInitialPos = (panelWidth: number) => {
    const eyeOffsetX = Math.round(Math.min(window.innerHeight * 0.11, 96))
    const rawX =
      title === 'LAB'
        ? Math.round(window.innerWidth * 0.5 - panelWidth - eyeOffsetX)
        : Math.round(window.innerWidth * 0.5 + eyeOffsetX)
    const rawY =
      title === 'LAB'
        ? Math.round(window.innerHeight * 0.5 + 36)
        : Math.round(window.innerHeight * 0.5 - 165)

    return {
      x: Math.max(
        PANEL_PADDING,
        Math.min(window.innerWidth - panelWidth - PANEL_PADDING, rawX),
      ),
      y: Math.max(72, Math.min(window.innerHeight - 220, rawY)),
    }
  }

  return (
    <WidgetShell
      id={id}
      title={title}
      ariaLabel={title}
      width={PANEL_WIDTH}
      fallbackPos={{ x: 32, y: 240 }}
      getInitialPos={getInitialPos}
    >
      {/* Rotating 3D wireframe construction cone */}
      <div className="flex items-center justify-center border border-foreground/15 bg-foreground/[0.02] py-3">
        <WireframeCone size={118} speed={speed} />
      </div>

      {/* Seamless scrolling COMING SOON marquee band */}
      <div
        aria-label="Coming soon"
        className="overflow-hidden border-y border-foreground/20 bg-foreground/[0.04] py-1 select-none"
      >
        <div className="animate-vhs-marquee flex w-max whitespace-nowrap text-[10px] tracking-[0.2em] text-foreground/75 will-change-transform">
          <span aria-hidden="true" className="pr-0">
            {marqueeChunk}
          </span>
          <span aria-hidden="true" className="pr-0">
            {marqueeChunk}
          </span>
        </div>
      </div>
    </WidgetShell>
  )
}
