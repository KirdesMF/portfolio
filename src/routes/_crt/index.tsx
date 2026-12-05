import { createFileRoute } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { AmbientQuotes } from '../../components/AmbientQuotes'
import { BioScramble } from '../../components/BioScramble'
import { StatusScramble } from '../../components/StatusScramble'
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

      {/* Multilingual scrambled welcome word centered above the 3D object */}
      <div
        className={[
          'order-0 mb-5 flex justify-center sm:pointer-events-none sm:absolute sm:top-1/2 sm:left-1/2 sm:mb-0 sm:-translate-x-1/2 sm:-translate-y-[calc(min(10vmin,4.75rem)+5.5rem)]',
          gpuTextActive ? 'opacity-0' : '',
        ].join(' ')}
      >
        <WelcomeScramble />
      </div>

      {/* Static bio intro: left of the 3D object on desktop, cleanly below on mobile */}
      <div
        className={[
          'order-2 mt-3 max-w-60 text-center sm:order-1 sm:col-start-1 sm:mt-0 sm:max-w-72 sm:justify-self-end sm:pr-4 sm:text-right',
          gpuTextActive ? 'opacity-0' : '',
        ].join(' ')}
      >
        <BioScramble />
      </div>

      {/* Center 3D object footprint spacer on mobile */}
      <div
        aria-hidden="true"
        className="order-1 h-[min(28vmin,8.5rem)] w-[min(28vmin,8.5rem)] shrink-0 sm:hidden"
      />

      {/* Periodic scrambled status: top-right shoulder of the 3D object */}
      <div className="order-0 mb-3 flex items-start sm:order-2 sm:col-start-3 sm:mb-0 sm:h-[min(20vmin,9.5rem)] sm:justify-self-start sm:pl-4">
        <StatusScramble />
      </div>
    </div>
  )
}
