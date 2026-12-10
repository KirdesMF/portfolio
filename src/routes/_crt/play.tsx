import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import { SpaceInvadersOverlay } from '../../components/SpaceInvadersOverlay'
import { setGameRouteMode } from '../../lib/desktop-store'
import { triggerRouteTransition } from '../../lib/route-transition'
import { spaceInvaders } from '../../lib/space-invaders'
import { vhsAudio } from '../../lib/vhs-audio'
import { getLocale } from '../../paraglide/runtime.js'

const SITE_URL = 'https://kirdes.dev'

export const Route = createFileRoute('/_crt/play')({
  head: () => {
    const isFr = getLocale() === 'fr'
    const title = 'SIGNAL GALAGA — KIRDES.DEV'
    const description = isFr
      ? 'Mini-jeu Galaga plein écran sur fond WebGPU tramé Bayer sur KIRDES.DEV.'
      : 'Fullscreen Galaga arcade game rendered inside the Bayer-dithered WebGPU cloud backdrop on KIRDES.DEV.'
    const canonical = isFr ? `${SITE_URL}/fr/play` : `${SITE_URL}/play`

    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:url', content: canonical },
      ],
      links: [
        { rel: 'canonical', href: canonical },
        { rel: 'alternate', hrefLang: 'en', href: `${SITE_URL}/play` },
        { rel: 'alternate', hrefLang: 'fr', href: `${SITE_URL}/fr/play` },
        { rel: 'alternate', hrefLang: 'x-default', href: `${SITE_URL}/play` },
      ],
    }
  },
  component: PlayPage,
})

function PlayPage() {
  const navigate = useNavigate()

  useEffect(() => {
    setGameRouteMode('title')
    spaceInvaders.setOnExitRequest(() => {
      vhsAudio.playWidget(false)
      triggerRouteTransition(() => {
        void navigate({ to: '/' })
      }, 'from-game')
    })

    return () => {
      spaceInvaders.setOnExitRequest(null)
      setGameRouteMode('off')
    }
  }, [navigate])

  return <SpaceInvadersOverlay />
}
