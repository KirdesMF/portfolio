import { createFileRoute } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { AmbientQuotes } from '../../components/AmbientQuotes'
import { BioScramble } from '../../components/BioScramble'
import { ProcessScramble } from '../../components/ProcessScramble'
import { WelcomeScramble } from '../../components/WelcomeScramble'
import { gpuTextStore } from '../../lib/gpu-text-layer'
import { getServerDateInfo } from '../../lib/profile'
import { routeTransitionStore } from '../../lib/route-transition'
import { getVisitCount } from '../../lib/visits'
import { getWeather } from '../../lib/weather'

export const Route = createFileRoute('/_crt/')({
  loader: async () => {
    const [weather, dateInfo, visits] = await Promise.all([
      getWeather(),
      getServerDateInfo(),
      getVisitCount(),
    ])
    return { weather, year: dateInfo.year, visits }
  },
  component: Home,
})

function Home() {
  const gpuTextActive = useStore(gpuTextStore, (s) => s.active)
  const isExiting = useStore(
    routeTransitionStore,
    (s) => s.phase === 'exiting',
  )

  return (
    <div
      className={[
        'pointer-events-none relative z-10 flex w-full flex-1 flex-col items-center justify-center sm:grid sm:grid-cols-[1fr_min(20vmin,9.5rem)_1fr] sm:items-center',
        isExiting ? 'animate-hud-out' : '',
      ].join(' ')}
    >
      <AmbientQuotes />

      {/* Welcome scramble + bio intro: left of the 3D object on desktop, cleanly below on mobile */}
      <div
        className={[
          'order-2 mt-3 flex max-w-60 flex-col items-center gap-2 text-center sm:order-1 sm:col-start-1 sm:mt-0 sm:mr-8 sm:max-w-68 sm:-translate-y-7 sm:items-end sm:justify-self-end sm:text-right md:mr-12',
          gpuTextActive ? 'opacity-0' : '',
        ].join(' ')}
      >
        <WelcomeScramble />
        <BioScramble />
      </div>

      {/* Center 3D object footprint spacer on mobile */}
      <div
        aria-hidden="true"
        className="order-1 h-[min(28vmin,8.5rem)] w-[min(28vmin,8.5rem)] shrink-0 sm:hidden"
      />

      {/* Numbered process list: right of the 3D object on desktop */}
      <div
        className={[
          'hidden sm:order-2 sm:col-start-3 sm:ml-8 sm:flex sm:translate-y-7 sm:justify-self-start md:ml-12',
          gpuTextActive ? 'opacity-0' : '',
        ].join(' ')}
      >
        <ProcessScramble />
      </div>
    </div>
  )
}
