import { Store } from '@tanstack/react-store'
import { MUSIC_TRACKS, vhsAudio } from './vhs-audio'
import { clearVhsSignal } from './vhs-signal'
import type { VhsAudioMode } from './vhs-audio'

export type WidgetId = 'osc'

export const ARTIFACT_NAMES = [
  'planet',
  'gem',
  'diamond',
  'pyramid',
  'cylinder',
] as const
export type ArtifactName = (typeof ARTIFACT_NAMES)[number]

export const RASTER_MODES = ['bayer', 'halftone', 'ascii', 'contour'] as const
export type RasterMode = (typeof RASTER_MODES)[number]

export const PLAYBACK_SPEEDS = [0.5, 1, 2, 4] as const
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number]

export type GameMode =
  | 'off'
  | 'entering'
  | 'title'
  | 'playing'
  | 'gameover'
  | 'exiting'

export const MIN_ZOOM = 0.4
export const MAX_ZOOM = 2.4
export const ZOOM_STEP = 0.2

export interface DesktopState {
  widgets: Record<WidgetId, boolean>
  minimized: Record<WidgetId, boolean>
  focusedWidget: WidgetId | null
  isMobile: boolean
  mobileExpanded: WidgetId | null
  paused: boolean
  speed: PlaybackSpeed
  zoom: number
  showMousePos: boolean
  audioMode: VhsAudioMode
  artifactIndex: number
  rasterIndex: number
  musicPlaying: boolean
  trackIndex: number
  gameMode: GameMode
}

const INITIAL_STATE: DesktopState = {
  widgets: {
    osc: false,
  },
  minimized: {
    osc: false,
  },
  focusedWidget: null,
  isMobile: false,
  mobileExpanded: null,
  paused: false,
  speed: 1,
  zoom: 1,
  showMousePos: true,
  audioMode: 'off',
  artifactIndex: 0,
  rasterIndex: 0,
  musicPlaying: false,
  trackIndex: 0,
  gameMode: 'off',
}

export const desktopStore = new Store<DesktopState>(INITIAL_STATE)

const WIDGET_ORDER: ReadonlyArray<WidgetId> = ['osc']

export function selectWidgetExpanded(state: DesktopState, id: WidgetId) {
  if (!state.widgets[id]) return false
  return state.isMobile ? state.mobileExpanded === id : !state.minimized[id]
}

function clampZoom(value: number) {
  return Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value)) * 10) / 10
}

export function toggleWidget(id: WidgetId) {
  const prevOpen = desktopStore.state.widgets[id]
  const nextOpen = !prevOpen
  vhsAudio.playWidget(nextOpen)

  desktopStore.setState((state) => {
    const widgets = { ...state.widgets, [id]: nextOpen }
    const minimized = nextOpen
      ? { ...state.minimized, [id]: false }
      : state.minimized

    return {
      ...state,
      widgets,
      minimized,
      focusedWidget: nextOpen ? id : null,
      mobileExpanded: nextOpen ? id : null,
    }
  })

  vhsAudio.setScopeOpen(nextOpen)
}

export function closeWidget(id: WidgetId) {
  if (!desktopStore.state.widgets[id]) return
  vhsAudio.playWidget(false)

  desktopStore.setState((state) => ({
    ...state,
    widgets: { ...state.widgets, [id]: false },
    focusedWidget: state.focusedWidget === id ? null : state.focusedWidget,
    mobileExpanded: state.mobileExpanded === id ? null : state.mobileExpanded,
  }))

  vhsAudio.setScopeOpen(false)
}

export function closeFocusedWidget() {
  const state = desktopStore.state
  const target =
    state.focusedWidget && state.widgets[state.focusedWidget]
      ? state.focusedWidget
      : WIDGET_ORDER.find((k) => state.widgets[k])
  if (target) closeWidget(target)
}

export function focusWidget(id: WidgetId) {
  if (desktopStore.state.focusedWidget === id) return
  desktopStore.setState((state) => ({ ...state, focusedWidget: id }))
}

export function toggleWidgetMinimized(id: WidgetId) {
  vhsAudio.playClick()
  desktopStore.setState((state) => {
    if (state.isMobile) {
      const isExpanded = state.mobileExpanded === id
      return {
        ...state,
        focusedWidget: id,
        mobileExpanded: isExpanded ? null : id,
      }
    }
    return {
      ...state,
      focusedWidget: id,
      minimized: { ...state.minimized, [id]: !state.minimized[id] },
    }
  })
}

export function expandMobileWidget(id: WidgetId) {
  const state = desktopStore.state
  if (!state.isMobile || state.mobileExpanded === id) return
  vhsAudio.playClick()
  desktopStore.setState((s) => ({
    ...s,
    focusedWidget: id,
    mobileExpanded: id,
  }))
}

export function togglePaused() {
  const next = !desktopStore.state.paused
  desktopStore.setState((state) => ({ ...state, paused: next }))
  if (typeof document !== 'undefined') {
    if (next) document.documentElement.dataset.vhs = 'paused'
    else delete document.documentElement.dataset.vhs
  }
  vhsAudio.setPaused(next)
}

export function setPlaybackSpeed(speed: PlaybackSpeed) {
  if (desktopStore.state.speed === speed) return
  desktopStore.setState((state) => ({ ...state, speed }))
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.vhsSpeed = String(speed)
    document.documentElement.style.setProperty('--vhs-speed', String(speed))
  }
  vhsAudio.setSpeed(speed)
}

export function setZoom(updater: number | ((prev: number) => number)) {
  const prev = desktopStore.state.zoom
  const raw = typeof updater === 'function' ? updater(prev) : updater
  const next = clampZoom(raw)
  if (next === prev) return
  desktopStore.setState((state) => ({ ...state, zoom: next }))
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.vhsZoom = next.toFixed(2)
    window.dispatchEvent(new CustomEvent('vhs:zoom', { detail: next }))
  }
}

export function toggleMousePos() {
  vhsAudio.playClick()
  desktopStore.setState((state) => ({
    ...state,
    showMousePos: !state.showMousePos,
  }))
}

export function cycleAudioMode() {
  const next: VhsAudioMode =
    desktopStore.state.audioMode === 'off' ? 'on' : 'off'
  desktopStore.setState((state) => ({ ...state, audioMode: next }))
  vhsAudio.setMode(next)
}

export function cycleRaster() {
  const next = (desktopStore.state.rasterIndex + 1) % RASTER_MODES.length
  setRasterIndex(next, false)
  window.dispatchEvent(new CustomEvent('vhs:theme-wave'))
}

export function setRasterIndex(index: number, silent = false) {
  const next =
    ((index % RASTER_MODES.length) + RASTER_MODES.length) % RASTER_MODES.length
  desktopStore.setState((state) => ({ ...state, rasterIndex: next }))
  if (!silent) {
    vhsAudio.playClick()
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('vhs:raster', { detail: { index: next } }),
    )
  }
}

export function toggleMusic() {
  const state = desktopStore.state
  const currentlyPlaying = state.musicPlaying && !state.paused
  const nextPlaying = !currentlyPlaying

  if (nextPlaying) {
    desktopStore.setState((s) => ({
      ...s,
      musicPlaying: true,
      paused: false,
    }))
    if (typeof document !== 'undefined') {
      delete document.documentElement.dataset.vhs
    }
    if (state.paused) {
      vhsAudio.setPaused(false)
    }
    vhsAudio.setMusicPlaying(true)
  } else {
    vhsAudio.playClick(760)
    desktopStore.setState((s) => ({ ...s, musicPlaying: false }))
    vhsAudio.setMusicPlaying(false)
  }
}

export function stepTrack(delta: 1 | -1) {
  const count = MUSIC_TRACKS.length
  const nextIndex = (desktopStore.state.trackIndex + delta + count) % count
  desktopStore.setState((s) => ({ ...s, trackIndex: nextIndex }))
  vhsAudio.playClick(delta > 0 ? 1140 : 880)
  vhsAudio.setTrackIndex(nextIndex)
}

vhsAudio.setOnTrackAutoAdvance((nextIndex) => {
  desktopStore.setState((s) => ({ ...s, trackIndex: nextIndex }))
})

export function cycleArtifact(manual = false) {
  desktopStore.setState((state) => ({
    ...state,
    artifactIndex: (state.artifactIndex + 1) % ARTIFACT_NAMES.length,
  }))
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('vhs:artifact', { detail: { manual } }),
    )
  }
}

let gameTransitionTimer = 0

export function setGameRouteMode(mode: GameMode) {
  if (typeof window === 'undefined') return
  window.clearTimeout(gameTransitionTimer)
  if (mode !== 'off') {
    closeFocusedWidget()
  }
  desktopStore.setState((s) =>
    s.gameMode === mode ? s : { ...s, gameMode: mode },
  )
  window.dispatchEvent(new CustomEvent('vhs:game-mode'))
}

export function enterGameMode() {
  if (typeof window === 'undefined') return
  const current = desktopStore.state.gameMode
  if (current !== 'off') return

  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur()
  }

  // Close open widgets so the stage clears completely
  closeFocusedWidget()
  window.clearTimeout(gameTransitionTimer)

  vhsAudio.playWidget(true)
  window.dispatchEvent(
    new CustomEvent('vhs:burst', { detail: { strength: 0.6 } }),
  )
  window.dispatchEvent(new CustomEvent('vhs:theme-wave'))

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced) {
    desktopStore.setState((s) => ({ ...s, gameMode: 'title' }))
    window.dispatchEvent(new CustomEvent('vhs:game-mode'))
    return
  }

  desktopStore.setState((s) => ({ ...s, gameMode: 'entering' }))
  window.dispatchEvent(new CustomEvent('vhs:game-mode'))

  gameTransitionTimer = window.setTimeout(() => {
    desktopStore.setState((s) =>
      s.gameMode === 'entering' ? { ...s, gameMode: 'title' } : s,
    )
    window.dispatchEvent(new CustomEvent('vhs:game-mode'))
  }, 260)
}

export function startGameMode() {
  if (typeof window === 'undefined') return
  window.clearTimeout(gameTransitionTimer)
  // Unpause VHS tape automatically if user starts playing
  if (desktopStore.state.paused) {
    togglePaused()
  }
  desktopStore.setState((s) => ({ ...s, gameMode: 'playing' }))
  window.dispatchEvent(new CustomEvent('vhs:game-mode'))
}

export function setGameOverMode() {
  if (typeof window === 'undefined') return
  if (desktopStore.state.gameMode !== 'playing') return
  desktopStore.setState((s) => ({ ...s, gameMode: 'gameover' }))
  window.dispatchEvent(new CustomEvent('vhs:game-mode'))
}

export function exitGameMode() {
  if (typeof window === 'undefined') return
  const current = desktopStore.state.gameMode
  if (current === 'off' || current === 'exiting') return

  window.clearTimeout(gameTransitionTimer)
  vhsAudio.playWidget(false)
  window.dispatchEvent(
    new CustomEvent('vhs:burst', { detail: { strength: 0.5 } }),
  )

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced) {
    desktopStore.setState((s) => ({ ...s, gameMode: 'off' }))
    window.dispatchEvent(new CustomEvent('vhs:game-mode'))
    return
  }

  desktopStore.setState((s) => ({ ...s, gameMode: 'exiting' }))
  window.dispatchEvent(new CustomEvent('vhs:game-mode'))

  gameTransitionTimer = window.setTimeout(() => {
    desktopStore.setState((s) =>
      s.gameMode === 'exiting' ? { ...s, gameMode: 'off' } : s,
    )
    window.dispatchEvent(new CustomEvent('vhs:game-mode'))
  }, 220)
}

let mobileMediaCleanup: (() => void) | null = null
let hasInitializedMobile = false

export function initDesktopDom() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return
  const { paused, speed, zoom } = desktopStore.state
  if (paused) document.documentElement.dataset.vhs = 'paused'
  else delete document.documentElement.dataset.vhs
  document.documentElement.dataset.vhsSpeed = String(speed)
  document.documentElement.style.setProperty('--vhs-speed', String(speed))
  document.documentElement.dataset.vhsZoom = zoom.toFixed(2)

  const mql = window.matchMedia('(max-width: 767px)')
  const syncMobile = (mobile: boolean, isInitial: boolean) => {
    desktopStore.setState((state) => {
      if (isInitial && mobile) {
        return {
          ...state,
          isMobile: true,
          mobileExpanded: null,
        }
      }
      if (state.isMobile === mobile) return state
      const fallback =
        state.focusedWidget && state.widgets[state.focusedWidget]
          ? state.focusedWidget
          : (WIDGET_ORDER.find((k) => state.widgets[k]) ?? null)
      return {
        ...state,
        isMobile: mobile,
        mobileExpanded: mobile ? fallback : state.mobileExpanded,
      }
    })
  }

  syncMobile(mql.matches, !hasInitializedMobile)
  hasInitializedMobile = true

  const onChange = (e: MediaQueryListEvent) => syncMobile(e.matches, false)
  mql.addEventListener('change', onChange)
  mobileMediaCleanup = () => mql.removeEventListener('change', onChange)
}

export function cleanupDesktopDom() {
  if (mobileMediaCleanup) {
    mobileMediaCleanup()
    mobileMediaCleanup = null
  }
  if (typeof document === 'undefined') return
  delete document.documentElement.dataset.vhs
  delete document.documentElement.dataset.vhsSpeed
  delete document.documentElement.dataset.vhsZoom
  document.documentElement.style.removeProperty('--vhs-speed')
  clearVhsSignal()
}
