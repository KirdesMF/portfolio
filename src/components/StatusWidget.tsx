import { getLocale } from '../paraglide/runtime.js'
import { WidgetShell } from './WidgetShell'

const PANEL_WIDTH = 248
const BIO_WIDTH = 416
const PANEL_PADDING = 12
const STACK_GAP = 12

function getInitialStatusPos(panelWidth: number) {
  const bioEl = document.querySelector<HTMLElement>(
    '[role="dialog"][aria-label="Bio — Cedric"]',
  )
  if (bioEl) {
    const rect = bioEl.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) {
      return {
        x: Math.max(
          PANEL_PADDING,
          Math.min(
            window.innerWidth - panelWidth - PANEL_PADDING,
            Math.round(rect.left),
          ),
        ),
        y: Math.max(
          72,
          Math.min(
            window.innerHeight - 96,
            Math.round(rect.bottom + STACK_GAP),
          ),
        ),
      }
    }
  }

  const eyeOffsetX = Math.round(Math.min(window.innerHeight * 0.11, 96))
  const x = Math.max(
    PANEL_PADDING,
    Math.min(
      window.innerWidth - panelWidth - PANEL_PADDING,
      Math.round(window.innerWidth * 0.5 - BIO_WIDTH - eyeOffsetX),
    ),
  )
  const bioY = Math.max(
    72,
    Math.min(
      window.innerHeight - 190,
      Math.round(window.innerHeight * 0.5 - 155),
    ),
  )
  const y = Math.min(window.innerHeight - 96, bioY + 236)
  return { x, y }
}

export function StatusWidget() {
  const isFr = getLocale() === 'fr'
  const marqueeText = isFr
    ? 'DISPONIBLE · CDI / FREELANCE · REMOTE / FRANCE · '
    : 'OPEN TO WORK · FULL-TIME / FREELANCE · REMOTE / FRANCE · '
  const marqueeChunk = marqueeText.repeat(2)

  return (
    <WidgetShell
      id="status"
      title={
        <span className="flex items-center gap-1.5">
          <span>STATUS</span>
          <span
            aria-hidden="true"
            className="animate-vhs-rec inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-foreground"
          />
        </span>
      }
      ariaLabel="Status"
      width={PANEL_WIDTH}
      fallbackPos={{ x: 520, y: 240 }}
      getInitialPos={getInitialStatusPos}
      minimizable={false}
    >
      <a
        href="mailto:hello@kirdes.me"
        aria-label={
          isFr
            ? 'Disponible — CDI ou freelance, remote ou France. Me contacter.'
            : 'Open to work — full-time or freelance, remote or France. Get in touch.'
        }
        className="block overflow-hidden border-y border-foreground/20 bg-foreground/[0.04] py-1.5 select-none transition-colors hover:border-foreground/40"
      >
        <div
          style={{ animationDuration: 'calc(18s / var(--vhs-speed, 1))' }}
          className="animate-vhs-marquee flex w-max whitespace-nowrap text-[10px] tracking-[0.18em] text-foreground/80 will-change-transform"
        >
          <span aria-hidden="true">{marqueeChunk}</span>
          <span aria-hidden="true">{marqueeChunk}</span>
        </div>
      </a>
    </WidgetShell>
  )
}
