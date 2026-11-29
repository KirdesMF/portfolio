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
      title="BIO"
      ariaLabel="Bio"
      width={PANEL_WIDTH}
      fallbackPos={{ x: 32, y: 320 }}
      getInitialPos={getInitialAboutPos}
    >
      <div className="flex items-stretch gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2 normal-case leading-relaxed tracking-normal text-foreground/75">
          <p>
            {locale === 'fr'
              ? 'Ingénieur logiciel basé en France. Je conçois des interfaces web fullstack, des shaders et du motion interactif.'
              : 'Design-minded software engineer based in France. Crafting fullstack web apps, shaders & interactive motion.'}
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
                    className="hover-vhs text-foreground"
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
                    className="hover-vhs text-foreground"
                  >
                    X
                  </a>
                  ,
                </span>{' '}
                <a
                  href="/linkedin"
                  target="_blank"
                  rel="noreferrer"
                  className="hover-vhs text-foreground"
                >
                  LinkedIn
                </a>{' '}
                ou{' '}
                <span className="whitespace-nowrap">
                  <a
                    href="mailto:hello@kirdes.me"
                    className="hover-vhs text-foreground"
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
                    className="hover-vhs text-foreground"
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
                    className="hover-vhs text-foreground"
                  >
                    X
                  </a>
                  ,
                </span>{' '}
                <a
                  href="/linkedin"
                  target="_blank"
                  rel="noreferrer"
                  className="hover-vhs text-foreground"
                >
                  LinkedIn
                </a>{' '}
                or{' '}
                <span className="whitespace-nowrap">
                  <a
                    href="mailto:hello@kirdes.me"
                    className="hover-vhs text-foreground"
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
      <div className="flex items-center justify-between border-t border-foreground/15 pt-2 text-[10px] tracking-widest text-foreground/45">
        <span>FRANCE</span>
        <span className="text-foreground/70">[AVAILABLE]</span>
      </div>
    </WidgetShell>
  )
}
