import { useStore } from '@tanstack/react-store'
import { desktopStore } from '../lib/desktop-store'
import { getLocale } from '../paraglide/runtime.js'
import { HeadSprite } from './HeadSprite'
import { WidgetShell } from './WidgetShell'

const PANEL_WIDTH = 416
const PANEL_PADDING = 12

function getInitialAboutPos(panelWidth: number) {
  const moonOffsetX = Math.round(Math.min(window.innerHeight * 0.11, 96))
  const x = Math.max(
    PANEL_PADDING,
    Math.min(
      window.innerWidth - panelWidth - PANEL_PADDING,
      Math.round(window.innerWidth * 0.5 - panelWidth - moonOffsetX),
    ),
  )
  const y = Math.max(
    72,
    Math.min(
      window.innerHeight - 190,
      Math.round(window.innerHeight * 0.5 - 155),
    ),
  )
  return { x, y }
}

export function AboutWidget() {
  const isMobile = useStore(desktopStore, (s) => s.isMobile)
  const locale = getLocale()

  return (
    <WidgetShell
      id="bio"
      title={
        <span className="flex items-baseline gap-1.5">
          <span>BIO</span>
          <span aria-hidden="true" className="text-foreground/35">
            ·
          </span>
          <span>CEDRIC</span>
          <span className="normal-case tracking-normal text-foreground/45">
            /se.dʁik/
          </span>
        </span>
      }
      ariaLabel="Bio — Cedric"
      width={PANEL_WIDTH}
      fallbackPos={{ x: 32, y: 320 }}
      getInitialPos={getInitialAboutPos}
    >
      <div className="flex items-stretch gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2 normal-case leading-relaxed tracking-normal text-foreground/75">
          <p>
            {locale === 'fr'
              ? 'Ingénieur logiciel basé en France. Je conçois des apps web & mobiles fullstack avec un motion soigné et interactif.'
              : 'Design-minded software engineer based in France. Crafting fullstack web & mobile apps with mindful, interactive motion.'}
          </p>
          <p className="text-foreground/65">
            {locale === 'fr' ? (
              <>
                Précédemment développeur frontend chez{' '}
                <span className="whitespace-nowrap">
                  <a
                    href="https://www.assessfirst.com/"
                    target="_blank"
                    rel="noreferrer"
                    className="vhs-strike hover:animate-vhs-glitch focus-visible:animate-vhs-glitch text-foreground underline decoration-foreground/40 underline-offset-2 transition-colors hover:decoration-foreground"
                  >
                    AssessFirst
                  </a>
                  ,
                </span>{' '}
                je recherche ma prochaine opportunité en CDI ou en freelance.
              </>
            ) : (
              <>
                Previously Frontend Engineer at{' '}
                <span className="whitespace-nowrap">
                  <a
                    href="https://www.assessfirst.com/"
                    target="_blank"
                    rel="noreferrer"
                    className="vhs-strike hover:animate-vhs-glitch focus-visible:animate-vhs-glitch text-foreground underline decoration-foreground/40 underline-offset-2 transition-colors hover:decoration-foreground"
                  >
                    AssessFirst
                  </a>
                  ,
                </span>{' '}
                I&apos;m looking for my next full-time role or freelance
                mission.
              </>
            )}
          </p>
          <p className="text-foreground/65">
            {locale === 'fr' ? (
              <>
                Découvrez mes projets open-source sur{' '}
                <span className="whitespace-nowrap">
                  <a
                    href="/github"
                    target="_blank"
                    rel="noreferrer"
                    className="vhs-strike hover:animate-vhs-glitch focus-visible:animate-vhs-glitch text-foreground underline decoration-foreground/40 underline-offset-2 transition-colors hover:decoration-foreground"
                  >
                    GitHub
                  </a>
                  .
                </span>{' '}
                Retrouvez-moi sur{' '}
                <span className="whitespace-nowrap">
                  <a
                    href="/x"
                    target="_blank"
                    rel="noreferrer"
                    className="vhs-strike hover:animate-vhs-glitch focus-visible:animate-vhs-glitch text-foreground underline decoration-foreground/40 underline-offset-2 transition-colors hover:decoration-foreground"
                  >
                    X
                  </a>
                  ,
                </span>{' '}
                <a
                  href="/linkedin"
                  target="_blank"
                  rel="noreferrer"
                  className="vhs-strike hover:animate-vhs-glitch focus-visible:animate-vhs-glitch text-foreground underline decoration-foreground/40 underline-offset-2 transition-colors hover:decoration-foreground"
                >
                  LinkedIn
                </a>{' '}
                ou{' '}
                <span className="whitespace-nowrap">
                  <a
                    href="mailto:hello@kirdes.me"
                    className="vhs-strike hover:animate-vhs-glitch focus-visible:animate-vhs-glitch text-foreground underline decoration-foreground/40 underline-offset-2 transition-colors hover:decoration-foreground"
                  >
                    par email
                  </a>
                  .
                </span>
              </>
            ) : (
              <>
                Browse my open-source projects on{' '}
                <span className="whitespace-nowrap">
                  <a
                    href="/github"
                    target="_blank"
                    rel="noreferrer"
                    className="vhs-strike hover:animate-vhs-glitch focus-visible:animate-vhs-glitch text-foreground underline decoration-foreground/40 underline-offset-2 transition-colors hover:decoration-foreground"
                  >
                    GitHub
                  </a>
                  .
                </span>{' '}
                Find me on{' '}
                <span className="whitespace-nowrap">
                  <a
                    href="/x"
                    target="_blank"
                    rel="noreferrer"
                    className="vhs-strike hover:animate-vhs-glitch focus-visible:animate-vhs-glitch text-foreground underline decoration-foreground/40 underline-offset-2 transition-colors hover:decoration-foreground"
                  >
                    X
                  </a>
                  ,
                </span>{' '}
                <a
                  href="/linkedin"
                  target="_blank"
                  rel="noreferrer"
                  className="vhs-strike hover:animate-vhs-glitch focus-visible:animate-vhs-glitch text-foreground underline decoration-foreground/40 underline-offset-2 transition-colors hover:decoration-foreground"
                >
                  LinkedIn
                </a>{' '}
                or{' '}
                <span className="whitespace-nowrap">
                  <a
                    href="mailto:hello@kirdes.me"
                    className="vhs-strike hover:animate-vhs-glitch focus-visible:animate-vhs-glitch text-foreground underline decoration-foreground/40 underline-offset-2 transition-colors hover:decoration-foreground"
                  >
                    email me
                  </a>
                  .
                </span>
              </>
            )}
          </p>
        </div>
        <div className="flex shrink-0 items-center border-l border-foreground/15 pl-3">
          <HeadSprite size={isMobile ? 56 : 72} boil={false} />
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-foreground/15 pt-2 text-2xs tracking-widest text-foreground/45">
        <span>FRANCE</span>
        <span className="text-foreground/70">[AVAILABLE]</span>
      </div>
    </WidgetShell>
  )
}
