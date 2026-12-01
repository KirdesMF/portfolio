import { useEffect, useState } from 'react'
import { useStore } from '@tanstack/react-store'
import { desktopStore, stepTrack, toggleMusic } from '../lib/desktop-store'
import { MUSIC_TRACKS, vhsAudio } from '../lib/vhs-audio'

function formatTime(seconds: number) {
  const total = Math.max(0, Math.floor(seconds))
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function MusicHudLine() {
  const trackIndex = useStore(desktopStore, (s) => s.trackIndex)
  const isPlaying = useStore(desktopStore, (s) => s.musicPlaying && !s.paused)
  const [elapsed, setElapsed] = useState(0)

  const track = MUSIC_TRACKS[trackIndex] ?? MUSIC_TRACKS[0]

  useEffect(() => {
    setElapsed(vhsAudio.getMusicTime().current)
  }, [trackIndex])

  useEffect(() => {
    if (!isPlaying) {
      setElapsed(vhsAudio.getMusicTime().current)
      return
    }
    const tick = () => setElapsed(vhsAudio.getMusicTime().current)
    tick()
    const id = window.setInterval(tick, 500)
    return () => window.clearInterval(id)
  }, [isPlaying, trackIndex])

  const segment = `PLAYING: ${track.title} - ${formatTime(elapsed)} · `
  const marqueeChunk = segment.repeat(2)

  return (
    <div
      className="flex items-center justify-start gap-1 whitespace-nowrap text-[10px] uppercase tabular-nums tracking-wider sm:text-xs"
      role="region"
      aria-label="Music player"
    >
      <button
        type="button"
        aria-label="Previous track"
        onClick={() => stepTrack(-1)}
        className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer px-0.5 text-foreground/35 transition-colors hover:text-foreground"
      >
        ‹
      </button>
      <button
        type="button"
        aria-pressed={isPlaying}
        aria-label={`${isPlaying ? 'Pause' : 'Play'} ${track.title}`}
        onClick={toggleMusic}
        className={[
          'hover:animate-vhs-glitch focus-visible:animate-vhs-glitch inline-block w-3 cursor-pointer text-center text-[9px] transition-colors hover:text-foreground sm:text-[10px]',
          isPlaying ? 'text-foreground/80' : 'text-foreground/55',
        ].join(' ')}
      >
        <span aria-hidden="true">{isPlaying ? '❚❚' : '▶'}</span>
      </button>
      <button
        type="button"
        aria-label="Next track"
        onClick={() => stepTrack(1)}
        className="hover:animate-vhs-glitch focus-visible:animate-vhs-glitch cursor-pointer px-0.5 text-foreground/35 transition-colors hover:text-foreground"
      >
        ›
      </button>
      <button
        type="button"
        aria-pressed={isPlaying}
        aria-label={`${isPlaying ? 'Pause' : 'Play'} ${track.title}`}
        onClick={toggleMusic}
        className={[
          'hover:animate-vhs-glitch focus-visible:animate-vhs-glitch ml-0.5 flex cursor-pointer items-center transition-colors hover:text-foreground',
          isPlaying ? 'text-foreground/80' : 'text-foreground/45',
        ].join(' ')}
      >
        {isPlaying ? (
          <span className="block w-[136px] overflow-hidden text-left [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)] sm:w-[172px]">
            <span
              style={{ animationDuration: 'calc(14s / var(--vhs-speed, 1))' }}
              className="animate-vhs-marquee flex w-max whitespace-nowrap will-change-transform"
            >
              <span aria-hidden="true">{marqueeChunk}</span>
              <span aria-hidden="true">{marqueeChunk}</span>
            </span>
          </span>
        ) : (
          <span className="max-w-[148px] truncate text-left sm:max-w-[184px]">
            {track.title}
          </span>
        )}
      </button>
    </div>
  )
}
