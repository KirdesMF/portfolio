import { useStore } from '@tanstack/react-store'
import { desktopStore } from '../lib/desktop-store'
import { ComingSoonWidget } from './ComingSoonWidget'
import { OscilloscopeWidget } from './OscilloscopeWidget'

export function WidgetDock() {
  const isMobile = useStore(desktopStore, (s) => s.isMobile)
  const hasOpen = useStore(desktopStore, (s) =>
    Object.values(s.widgets).some(Boolean),
  )

  const widgets = (
    <>
      <OscilloscopeWidget />
      <ComingSoonWidget id="lab" title="LAB" />
      <ComingSoonWidget id="work" title="WORK" />
    </>
  )

  if (!isMobile) {
    return widgets
  }

  if (!hasOpen) return null

  return (
    <div
      aria-label="Open widgets"
      className="pointer-events-none fixed inset-x-3 bottom-3 z-30 mx-auto flex max-w-104 flex-col gap-1.5"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {widgets}
    </div>
  )
}
