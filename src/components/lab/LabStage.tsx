import { useStore } from '@tanstack/react-store'
import type { ReactNode } from 'react'
import { routeTransitionStore } from '../../lib/route-transition'

interface LabStageProps {
  ariaLabel: string
  children: ReactNode
  controls?: ReactNode
}

export function LabStage({ ariaLabel, children, controls }: LabStageProps) {
  const isExiting = useStore(
    routeTransitionStore,
    (s) => s.phase === 'exiting',
  )

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="flex w-full flex-col gap-3"
    >
      <div
        data-lab-stage="true"
        className={[
          'relative flex h-[min(54dvh,440px)] min-h-[280px] w-full items-center justify-center overflow-hidden rounded-2xl border border-foreground/12 bg-background/55 backdrop-blur-[2px] select-none',
          isExiting ? 'animate-crt-collapse' : 'animate-crt-unfold',
        ].join(' ')}
        style={{
          backgroundImage:
            'radial-gradient(circle, color-mix(in oklch, var(--foreground) 14%, transparent) 1px, transparent 1px)',
          backgroundSize: '18px 18px',
        }}
      >
        {children}
      </div>

      {controls && (
        <div
          data-lab-controls="true"
          className={[
            'flex w-full justify-center',
            isExiting ? 'animate-hud-out' : 'animate-hud-in',
          ].join(' ')}
          style={{ animationDelay: isExiting ? '0ms' : '180ms' }}
        >
          {controls}
        </div>
      )}
    </div>
  )
}
