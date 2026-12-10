import { createFileRoute } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { AmbientQuotes } from '../../components/AmbientQuotes'
import { BioScramble } from '../../components/BioScramble'
import { HeadSprite } from '../../components/HeadSprite'
import { HomeAboutInfo } from '../../components/HomeAboutInfo'
import { IntroSequence } from '../../components/IntroSequence'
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
  const { year } = Route.useLoaderData()
  const isExiting = useStore(routeTransitionStore, (s) => s.phase === 'exiting')

  return (
    <>
      <IntroSequence />
      <div
        className={[
          'pointer-events-none relative z-10 flex w-full flex-1 flex-col items-center justify-center sm:grid sm:grid-cols-[1fr_min(20vmin,9.5rem)_1fr] sm:items-center',
          isExiting ? 'animate-hud-out' : '',
        ].join(' ')}
      >
        <AmbientQuotes />

        {/* Left block: Head sprite + diagbars + hairline + bio intro */}
        <div className="relative order-2 mt-3 flex max-w-60 flex-col items-center gap-2.5 text-center sm:order-1 sm:col-start-1 sm:mt-0 sm:mr-8 sm:max-w-68 sm:-translate-y-7 sm:items-end sm:justify-self-end sm:text-right md:mr-12">
          <div
            data-gpu-text="poster"
            className="relative flex flex-col items-center gap-2 sm:items-end"
          >
            {/* Opposing top-right viewfinder crop mark */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-2 -right-3 hidden h-2 w-2 sm:block"
            >
              <span
                data-gpu-rule=""
                className="absolute top-0 right-0 h-px w-2 bg-foreground/35"
              />
              <span
                data-gpu-rule=""
                className="absolute top-0 right-0 h-2 w-px bg-foreground/35"
              />
            </span>

            <div className="flex items-center gap-2 sm:flex-row-reverse">
              <div
                data-gpu-glyph="head"
                className="h-10 w-10 shrink-0 text-foreground/85 sm:h-11 sm:w-11"
              >
                <HeadSprite className="h-full w-full" />
              </div>
              <div
                aria-hidden="true"
                data-gpu-glyph="diagbars"
                className="h-7 w-7 shrink-0 border border-foreground/35 text-foreground/65 sm:h-8 sm:w-8"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(-45deg, currentColor 0 5px, transparent 5px 10px)',
                }}
              />
              <div
                aria-hidden="true"
                data-gpu-glyph="asterisk"
                className="h-7 w-7 shrink-0 text-foreground sm:h-8 sm:w-8"
              >
                <svg
                  viewBox="0 0 100 100"
                  className="h-full w-full animate-[spin_5.4s_steps(12,end)_infinite] motion-reduce:animate-none"
                >
                  <g transform="translate(50 50)" fill="currentColor">
                    <rect x="-11" y="-42" width="22" height="84" rx="2" />
                    <rect
                      x="-11"
                      y="-42"
                      width="22"
                      height="84"
                      rx="2"
                      transform="rotate(60)"
                    />
                    <rect
                      x="-11"
                      y="-42"
                      width="22"
                      height="84"
                      rx="2"
                      transform="rotate(120)"
                    />
                  </g>
                </svg>
              </div>
            </div>

            <div
              aria-hidden="true"
              className="flex items-center gap-2 sm:flex-row-reverse"
            >
              <span
                data-gpu-line=""
                className="text-3xs tabular-nums tracking-[0.2em] text-foreground/35"
              >
                01 //
              </span>
              <span
                data-gpu-rule=""
                className="block h-px w-16 bg-foreground/20 sm:w-20"
              />
            </div>
          </div>

          <BioScramble />
        </div>

        {/* Center 3D object footprint spacer on mobile */}
        <div
          aria-hidden="true"
          className="order-1 h-[min(28vmin,8.5rem)] w-[min(28vmin,8.5rem)] shrink-0 sm:hidden"
        />

        {/* Right block: balancing glyph + hairline + spec-plate About info */}
        <div className="order-3 mt-5 flex sm:order-2 sm:col-start-3 sm:mt-0 sm:ml-8 sm:translate-y-7 sm:justify-self-start md:ml-12">
          <HomeAboutInfo yearsExp={Math.max(1, year - 2019)} />
        </div>
      </div>
    </>
  )
}
