import { useStore } from '@tanstack/react-store'
import { desktopStore } from '../lib/desktop-store'
import { AboutWidget } from './AboutWidget'
import { ComingSoonWidget } from './ComingSoonWidget'
import { OscilloscopeWidget } from './OscilloscopeWidget'
import { StatusWidget } from './StatusWidget'
import { WeatherWidget } from './WeatherWidget'
import type { WeatherData } from '../lib/weather'

interface WidgetDockProps {
  weather: WeatherData | null
}

export function WidgetDock({ weather }: WidgetDockProps) {
  const isMobile = useStore(desktopStore, (s) => s.isMobile)
  const hasOpen = useStore(desktopStore, (s) =>
    Object.values(s.widgets).some(Boolean),
  )

  const widgets = (
    <>
      <OscilloscopeWidget />
      <AboutWidget />
      <StatusWidget />
      <WeatherWidget weather={weather} />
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
      className="tilt-card pointer-events-none fixed inset-x-3 bottom-3 z-30 mx-auto flex max-w-104 flex-col gap-1.5 will-change-transform"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {widgets}
    </div>
  )
}
