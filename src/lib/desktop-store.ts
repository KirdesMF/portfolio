import { Store } from '@tanstack/react-store'
import { MUSIC_TRACKS, vhsAudio } from './vhs-audio'
import { clearVhsSignal } from './vhs-signal'
import type { VhsAudioMode } from './vhs-audio'

export type WidgetId = 'bio' | 'status' | 'osc' | 'wx' | 'lab' | 'work'

export const ARTIFACT_NAMES = [
  'planet',
  'gem',
  'diamond',
  'pyramid',
  'cylinder',
] as const
export type ArtifactName = (typeof ARTIFACT_NAMES)[number]

export const PLAYBACK_SPEEDS = [0.5, 1, 2, 4] as const
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number]

export const MIN_ZOOM = 0.4
export const MAX_ZOOM = 2.4
export const ZOOM_STEP = 0.2

export interface DesktopState {
  widgets: Record<WidgetId, boolean>
  minimized: Record<WidgetId, boolean>
  focusedWidget: WidgetId
  isMobile: boolean
  mobileExpanded: WidgetId | null
  paused: boolean
  speed: PlaybackSpeed
  zoom: number
  showMousePos: boolean
  audioMode: VhsAudioMode
  artifactIndex: number
  musicPlaying: boolean
  trackIndex: number
}

const INITIAL_STATE: DesktopState = {
  widgets: {
    bio: true,
    status: true,
    osc: false,
    wx: false,
    lab: false,
    work: false,
  },
  minimized: {
    bio: false,
    status: false,
    osc: false,
    wx: false,
    lab: false,
    work: false,
  },
  focusedWidget: 'bio',
  isMobile: false,
  mobileExpanded: 'bio',
  paused: false,
  speed: 1,
  zoom: 1,
  showMousePos: true,
  audioMode: 'off',
  artifactIndex: 0,
  musicPlaying: false,
  trackIndex: 0,
}

export const desktopStore = new Store<DesktopState>(INITIAL_STATE)

const WIDGET_ORDER: ReadonlyArray<WidgetId> = [
  'bio',
  'status',
  'osc',
  'wx',
  'lab',
  'work',
]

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
    let focusedWidget = state.focusedWidget
    let mobileExpanded = state.mobileExpanded

    if (nextOpen) {
      focusedWidget = id
      mobileExpanded = id
    } else {
      const fallback = WIDGET_ORDER.find((k) => k !== id && widgets[k])
      if (focusedWidget === id && fallback) {
        focusedWidget = fallback
      }
      if (mobileExpanded === id) {
        mobileExpanded = fallback ?? null
      }
    }

    return { ...state, widgets, minimized, focusedWidget, mobileExpanded }
  })

  if (id === 'osc') vhsAudio.setScopeOpen(nextOpen)
}

export function closeWidget(id: WidgetId) {
  if (!desktopStore.state.widgets[id]) return
  vhsAudio.playWidget(false)

  desktopStore.setState((state) => {
    const widgets = { ...state.widgets, [id]: false }
    const fallback = WIDGET_ORDER.find((k) => k !== id && widgets[k])
    let focusedWidget = state.focusedWidget
    let mobileExpanded = state.mobileExpanded
    if (focusedWidget === id && fallback) {
      focusedWidget = fallback
    }
    if (mobileExpanded === id) {
      mobileExpanded = fallback ?? null
    }
    return { ...state, widgets, focusedWidget, mobileExpanded }
  })

  if (id === 'osc') vhsAudio.setScopeOpen(false)
}

export function closeFocusedWidget() {
  const state = desktopStore.state
  const target = state.widgets[state.focusedWidget]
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
        // Start with BIO and STATUS closed on mobile so the eyeball & HUD aren't buried on first visit
        return {
          ...state,
          isMobile: true,
          widgets: { ...state.widgets, bio: false, status: false },
          mobileExpanded: null,
        }
      }
      if (state.isMobile === mobile) return state
      const fallback = state.widgets[state.focusedWidget]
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
