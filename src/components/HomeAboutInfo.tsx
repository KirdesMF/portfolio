import { useStore } from '@tanstack/react-store'
import { useEffect } from 'react'
import { gpuTextStore, notifyGpuTextDirty } from '../lib/gpu-text-layer'
import { m } from '../paraglide/messages.js'

export function HomeAboutInfo({ yearsExp }: { yearsExp: number }) {
  const gpuActive = useStore(gpuTextStore, (s) => s.active)

  useEffect(() => {
    notifyGpuTextDirty()
  }, [yearsExp])

  return (
    <div
      data-gpu-text="poster"
      className={[
        gpuActive ? '' : 'animate-boil',
        'pointer-events-auto relative flex flex-col items-center gap-2.5 sm:items-start',
      ].join(' ')}
    >
      {/* Opposing bottom-left viewfinder crop mark */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-2.5 -left-3 hidden h-2 w-2 sm:block"
      >
        <span
          data-gpu-rule=""
          className="absolute bottom-0 left-0 h-px w-2 bg-foreground/35"
        />
        <span
          data-gpu-rule=""
          className="absolute bottom-0 left-0 h-2 w-px bg-foreground/35"
        />
      </span>

      {/* Quiet balancing glyph + hairline rule */}
      <div
        aria-hidden="true"
        className="flex flex-col items-center gap-2 sm:items-start"
      >
        <div className="flex items-center gap-2.5">
          <div
            data-gpu-glyph="rings"
            className="flex h-3.5 w-8 items-center justify-center text-foreground/60"
          >
            <svg
              viewBox="0 0 36 14"
              className="h-full w-full"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
            >
              <circle cx="11" cy="7" r="5" />
              <circle cx="18" cy="7" r="5" />
              <circle cx="25" cy="7" r="5" />
            </svg>
          </div>
          <span
            data-gpu-line=""
            className="text-3xs tabular-nums tracking-[0.2em] text-foreground/35"
          >
            02 //
          </span>
        </div>
        <span
          data-gpu-rule=""
          className="block h-px w-16 bg-foreground/20 sm:w-20"
        />
      </div>

      {/* Spec-plate About readout */}
      <dl
        aria-label="About"
        className="flex flex-col items-center gap-1.5 text-center uppercase tracking-wider sm:items-start sm:text-left"
      >
        <div className="flex items-baseline gap-x-2 whitespace-nowrap">
          <dt data-gpu-line="" className="text-3xs text-foreground/35">
            {m.dossier_exp()}
          </dt>
          <dd
            data-gpu-line=""
            data-gpu-ink=""
            className="text-2xs tabular-nums text-ink sm:text-xs"
          >
            {yearsExp}
            {m.dossier_exp_suffix()}
          </dd>
        </div>

        <div className="flex items-baseline gap-x-2 whitespace-nowrap">
          <dt data-gpu-line="" className="text-3xs text-foreground/35">
            {m.dossier_location()}
          </dt>
          <dd
            data-gpu-line=""
            data-gpu-ink=""
            className="text-2xs text-ink sm:text-xs"
          >
            FRANCE · CET
          </dd>
        </div>

        <div className="flex items-baseline gap-x-2 whitespace-nowrap">
          <dt data-gpu-line="" className="text-3xs text-foreground/35">
            {m.dossier_prev()}
          </dt>
          <dd className="flex items-baseline gap-x-1.5 text-2xs text-ink sm:text-xs">
            <span data-gpu-line="" data-gpu-ink="">
              {m.dossier_prev_role()}
            </span>
            <a
              href="https://www.assessfirst.com"
              target="_blank"
              rel="noreferrer"
              data-gpu-line=""
              data-gpu-ink=""
              data-gpu-underline=""
              className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch underline decoration-ink/30 underline-offset-4 transition-colors hover:decoration-ink"
            >
              ASSESSFIRST ↗
            </a>
          </dd>
        </div>

        <div className="flex items-baseline gap-x-2 whitespace-nowrap">
          <dt data-gpu-line="" className="text-3xs text-foreground/35">
            {m.dossier_shipped()}
          </dt>
          <dd className="text-2xs text-ink sm:text-xs">
            <a
              href="https://annuaire-tih.fr"
              target="_blank"
              rel="noreferrer"
              data-gpu-line=""
              data-gpu-ink=""
              data-gpu-underline=""
              className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch underline decoration-ink/30 underline-offset-4 transition-colors hover:decoration-ink"
            >
              ANNUAIRE-TIH.FR ↗
            </a>
          </dd>
        </div>

        <div className="flex items-baseline gap-x-2 whitespace-nowrap">
          <dt data-gpu-line="" className="text-3xs text-foreground/35">
            {m.dossier_exploring()}
          </dt>
          <dd className="flex items-baseline gap-x-1.5 text-2xs text-ink sm:text-xs">
            <a
              href="https://rive.app"
              target="_blank"
              rel="noreferrer"
              data-gpu-line=""
              data-gpu-ink=""
              data-gpu-underline=""
              className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch underline decoration-ink/30 underline-offset-4 transition-colors hover:decoration-ink"
            >
              RIVE
            </a>
            <span data-gpu-line="" data-gpu-ink="">
              / GAMEDEV
            </span>
          </dd>
        </div>
      </dl>
    </div>
  )
}
