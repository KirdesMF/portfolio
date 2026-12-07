import { readVhsSignal } from './vhs-signal'
import type { VhsSignalState } from './vhs-signal'

export type VhsAudioMode = 'off' | 'on'

export interface MusicTrack {
  id: string
  title: string
  src: string
}

export const MUSIC_TRACKS: ReadonlyArray<MusicTrack> = [
  {
    id: 'half-read-novel',
    title: 'HALF READ NOVEL',
    src: '/music/Half_Read_Novel.mp3',
  },
  {
    id: 'midnight-commute',
    title: 'MIDNIGHT COMMUTE',
    src: '/music/Midnight_Commute.mp3',
  },
  {
    id: 'after-the-last-streetlight',
    title: 'AFTER THE LAST STREETLIGHT',
    src: '/music/After_The_Last_Streetlight.mp3',
  },
  {
    id: 'lavender-hour',
    title: 'LAVENDER HOUR',
    src: '/music/Lavender_Hour.mp3',
  },
]

export interface MusicFeatures {
  active: boolean
  bass: number
  level: number
  spike: number
  bands: Float32Array
}

class VhsAudioEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private noiseBuffer: AudioBuffer | null = null

  private tapeSource: AudioBufferSourceNode | null = null
  private tapeGain: GainNode | null = null
  private humOsc: OscillatorNode | null = null
  private humGain: GainNode | null = null

  private synthOsc: OscillatorNode | null = null
  private synthGain: GainNode | null = null

  // Continuous analog hum for Signal Galaga phosphor beam weapon
  private beamOsc: OscillatorNode | null = null
  private beamGain: GainNode | null = null
  private beamActive = false
  private gameSlow = false

  // Vintage VHS/CRT music deck chain
  private musicEl: HTMLAudioElement | null = null
  private musicSource: MediaElementAudioSourceNode | null = null
  private musicFilter: BiquadFilterNode | null = null
  private musicWowGain: GainNode | null = null
  private musicGain: GainNode | null = null
  private musicAnalyser: AnalyserNode | null = null
  private freqBins: Uint8Array<ArrayBuffer> | null = null
  private musicPlaying = false
  private trackIndex = 0
  private onTrackAutoAdvance: ((nextIndex: number) => void) | null = null

  // Real-time beat/transient tracking (reused object to avoid per-frame allocations)
  private avgEnergy = 0
  private avgBass = 0
  private lastSampleAt = 0
  private readonly features: MusicFeatures = {
    active: false,
    bass: 0,
    level: 0,
    spike: 0,
    bands: new Float32Array(5),
  }

  private mode: VhsAudioMode = 'off'
  private paused = false
  private speed = 1
  private scopeOpen = false
  private signal: VhsSignalState = readVhsSignal()
  private listenersAttached = false

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const win = window as unknown as {
        AudioContext?: typeof AudioContext
        webkitAudioContext?: typeof AudioContext
      }
      const AudioCtx = win.AudioContext ?? win.webkitAudioContext
      if (!AudioCtx) return null
      this.ctx = new AudioCtx()

      // Warm analog low-pass master bus
      const masterFilter = this.ctx.createBiquadFilter()
      masterFilter.type = 'lowpass'
      masterFilter.frequency.value = 6200
      masterFilter.Q.value = 0.7

      this.masterGain = this.ctx.createGain()
      this.masterGain.gain.value = 0.0001
      this.masterGain.connect(masterFilter)
      masterFilter.connect(this.ctx.destination)

      // Precompute 2s warm pink-ish tape noise buffer
      const length = this.ctx.sampleRate * 2
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate)
      const data = this.noiseBuffer.getChannelData(0)
      let b0 = 0
      let b1 = 0
      let b2 = 0
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1
        b0 = 0.997 * b0 + white * 0.029
        b1 = 0.985 * b1 + white * 0.032
        b2 = 0.95 * b2 + white * 0.048
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.08) * 1.4))
      }

      // Continuous tape hiss bed
      const tapeFilter = this.ctx.createBiquadFilter()
      tapeFilter.type = 'bandpass'
      tapeFilter.frequency.value = 980
      tapeFilter.Q.value = 0.65

      this.tapeGain = this.ctx.createGain()
      this.tapeGain.gain.value = 0.0001
      tapeFilter.connect(this.tapeGain)
      this.tapeGain.connect(this.masterGain)

      this.tapeSource = this.ctx.createBufferSource()
      this.tapeSource.buffer = this.noiseBuffer
      this.tapeSource.loop = true
      this.tapeSource.connect(tapeFilter)
      this.tapeSource.start()

      // Subtle warm 58Hz CRT hum
      this.humOsc = this.ctx.createOscillator()
      this.humOsc.type = 'sine'
      this.humOsc.frequency.value = 58
      this.humGain = this.ctx.createGain()
      this.humGain.gain.value = 0.0001
      this.humOsc.connect(this.humGain)
      this.humGain.connect(this.masterGain)
      this.humOsc.start()

      // Live OSC oscilloscope sine synth (active when OSC widget is open)
      const synthFilter = this.ctx.createBiquadFilter()
      synthFilter.type = 'lowpass'
      synthFilter.frequency.value = 720

      this.synthOsc = this.ctx.createOscillator()
      this.synthOsc.type = 'sine'
      this.synthOsc.frequency.value = 132
      this.synthGain = this.ctx.createGain()
      this.synthGain.gain.value = 0.0001
      this.synthOsc.connect(synthFilter)
      synthFilter.connect(this.synthGain)
      this.synthGain.connect(this.masterGain)
      this.synthOsc.start()

      // Continuous analog laser beam synth hum
      const beamFilter = this.ctx.createBiquadFilter()
      beamFilter.type = 'bandpass'
      beamFilter.frequency.value = 640
      beamFilter.Q.value = 1.8

      this.beamOsc = this.ctx.createOscillator()
      this.beamOsc.type = 'sawtooth'
      this.beamOsc.frequency.value = 210
      this.beamGain = this.ctx.createGain()
      this.beamGain.gain.value = 0.0001
      this.beamOsc.connect(beamFilter)
      beamFilter.connect(this.beamGain)
      this.beamGain.connect(this.masterGain)
      this.beamOsc.start()
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    return this.ctx
  }

  private attachListeners() {
    if (this.listenersAttached || typeof window === 'undefined') return
    this.listenersAttached = true

    window.addEventListener('vhs:signal', () => {
      this.signal = readVhsSignal()
      this.syncContinuous()
    })
    window.addEventListener('vhs:theme-wave', () => {
      this.playDegauss()
    })
    window.addEventListener('vhs:zoom', () => {
      this.playClick(920)
    })
    document.addEventListener('visibilitychange', () => {
      this.syncContinuous()
    })
  }

  private get sfxEnabled() {
    return this.mode === 'on'
  }

  private get ambientEnabled() {
    return this.mode === 'on'
  }

  isMusicRunning() {
    return (
      this.musicPlaying &&
      !this.paused &&
      typeof document !== 'undefined' &&
      !document.hidden
    )
  }

  isMusicAudible() {
    return this.isMusicRunning()
  }

  private ensureMusicChain() {
    if (typeof window === 'undefined') return null
    const ctx = this.ensureContext()
    if (!ctx) return null
    if (!this.musicEl) {
      const audio = new Audio()
      audio.crossOrigin = 'anonymous'
      audio.preload = 'auto'
      audio.src = MUSIC_TRACKS[this.trackIndex]?.src ?? MUSIC_TRACKS[0].src
      const pitchAudio = audio as HTMLAudioElement & {
        preservesPitch?: boolean
        webkitPreservesPitch?: boolean
        mozPreservesPitch?: boolean
      }
      pitchAudio.preservesPitch = false
      pitchAudio.webkitPreservesPitch = false
      pitchAudio.mozPreservesPitch = false

      audio.addEventListener('ended', () => {
        if (!this.musicPlaying) return
        const next = (this.trackIndex + 1) % MUSIC_TRACKS.length
        this.trackIndex = next
        audio.src = MUSIC_TRACKS[next].src
        audio.currentTime = 0
        this.applyMusicPlaybackRate()
        void audio.play().catch(() => {})
        this.onTrackAutoAdvance?.(next)
      })

      // 1. High-pass trims modern sub-bass boom like an old cassette / CRT speaker
      const musicHighpass = ctx.createBiquadFilter()
      musicHighpass.type = 'highpass'
      musicHighpass.frequency.value = 125
      musicHighpass.Q.value = 0.65

      // 2. Warm analog midrange bump
      const musicWarmth = ctx.createBiquadFilter()
      musicWarmth.type = 'peaking'
      musicWarmth.frequency.value = 1050
      musicWarmth.Q.value = 0.85
      musicWarmth.gain.value = 2.6

      // 3. Soft magnetic tape saturation (gentle tanh soft-clipping)
      const musicSaturator = ctx.createWaveShaper()
      const curveLen = 1024
      const curve = new Float32Array(curveLen)
      const drive = 1.65
      const norm = Math.tanh(drive)
      for (let i = 0; i < curveLen; i++) {
        const x = (i * 2) / (curveLen - 1) - 1
        curve[i] = Math.tanh(x * drive) / norm
      }
      musicSaturator.curve = curve
      musicSaturator.oversample = '2x'

      // 4. Vintage VHS low-pass roll-off (swept live by OSC -> FREQ)
      this.musicFilter = ctx.createBiquadFilter()
      this.musicFilter.type = 'lowpass'
      this.musicFilter.frequency.value = 4600
      this.musicFilter.Q.value = 0.85

      // 5. Subtle analog tape wow/flutter pitch drift via modulated micro-delay
      const musicDelay = ctx.createDelay(0.05)
      musicDelay.delayTime.value = 0.012
      const wowLfo = ctx.createOscillator()
      wowLfo.type = 'sine'
      wowLfo.frequency.value = 0.48
      this.musicWowGain = ctx.createGain()
      this.musicWowGain.gain.value = 0.0006
      wowLfo.connect(this.musicWowGain)
      this.musicWowGain.connect(musicDelay.delayTime)
      wowLfo.start()

      this.musicGain = ctx.createGain()
      this.musicGain.gain.value = 0.0001

      this.musicAnalyser = ctx.createAnalyser()
      this.musicAnalyser.fftSize = 256
      this.musicAnalyser.minDecibels = -78
      this.musicAnalyser.maxDecibels = -18
      this.musicAnalyser.smoothingTimeConstant = 0.62
      this.freqBins = new Uint8Array(this.musicAnalyser.frequencyBinCount)

      this.musicSource = ctx.createMediaElementSource(audio)
      this.musicSource.connect(musicHighpass)
      musicHighpass.connect(musicWarmth)
      musicWarmth.connect(musicSaturator)
      musicSaturator.connect(this.musicFilter)
      this.musicFilter.connect(musicDelay)
      musicDelay.connect(this.musicGain)
      this.musicGain.connect(this.musicAnalyser)
      this.musicAnalyser.connect(ctx.destination)

      this.musicEl = audio
    }
    return this.musicEl
  }

  private applyMusicPlaybackRate() {
    if (!this.musicEl) return
    const pitchAudio = this.musicEl as HTMLAudioElement & {
      preservesPitch?: boolean
      webkitPreservesPitch?: boolean
      mozPreservesPitch?: boolean
    }
    pitchAudio.preservesPitch = false
    pitchAudio.webkitPreservesPitch = false
    pitchAudio.mozPreservesPitch = false
    // Clamp to 0.5x..2.0x so cassette pitch-shift stays musical even at 4x VHS FF
    this.musicEl.playbackRate = Math.max(0.5, Math.min(2.0, this.speed))
  }

  private syncContinuous() {
    if (
      !this.ctx ||
      !this.masterGain ||
      !this.tapeGain ||
      !this.humGain ||
      !this.synthGain
    ) {
      return
    }
    const now = this.ctx.currentTime
    const active = this.sfxEnabled && !document.hidden
    this.masterGain.gain.setTargetAtTime(active ? 0.34 : 0.0001, now, 0.04)

    const musicAudible = this.isMusicAudible()
    const runningAmbient = active && this.ambientEnabled && !this.paused

    // Tape hiss: full ambient when idle; subtle warm tape floor under music,
    // scaling up as the user cranks OSC -> NOISE
    let hissLevel = 0.0001
    if (musicAudible) {
      hissLevel = 0.009 + this.signal.noise * 0.072
    } else if (runningAmbient) {
      hissLevel = 0.022 + this.signal.noise * 0.075
    }
    this.tapeGain.gain.setTargetAtTime(hissLevel, now, 0.08)
    if (this.tapeSource) {
      this.tapeSource.playbackRate.setTargetAtTime(
        Math.max(0.5, Math.min(2.2, 0.75 + this.speed * 0.25)),
        now,
        0.08,
      )
    }

    // Duck 58Hz CRT hum & OSC sine drone while music plays so nothing clashes harmonically
    this.humGain.gain.setTargetAtTime(
      runningAmbient && !musicAudible ? 0.012 : 0.0001,
      now,
      0.1,
    )

    // OSC live sine drone (active only while ambient is on, OSC is open, playing & no music)
    if (this.synthOsc) {
      const freqNorm = Math.max(
        0,
        Math.min(1, (this.signal.freq - 0.25) / 2.75),
      )
      const pitch = (78 + freqNorm * 190) * Math.pow(this.speed, 0.28)
      this.synthOsc.frequency.setTargetAtTime(pitch, now, 0.05)
    }
    const oscLevel =
      runningAmbient && !musicAudible && this.scopeOpen
        ? Math.max(0.008, Math.min(0.065, this.signal.amp * 0.036))
        : 0.0001
    this.synthGain.gain.setTargetAtTime(oscLevel, now, 0.08)

    // Sync music bus: OSC FREQ -> vintage low-pass cutoff, OSC NOISE -> tape wow depth,
    // OSC AMP -> gain, SPEED -> cassette pitch
    if (this.musicFilter) {
      const freqClamped = Math.max(0.25, Math.min(3.0, this.signal.freq))
      // freq=0.25 -> ~620Hz AM radio, freq=1.0 -> ~4.6kHz vintage VHS tape, freq>=2.0 -> ~11.5kHz
      const norm = Math.min(1, (freqClamped - 0.25) / 1.75)
      const cutoff = 620 * Math.pow(11500 / 620, Math.pow(norm, 0.72))
      this.musicFilter.frequency.setTargetAtTime(cutoff, now, 0.06)
    }
    if (this.musicWowGain) {
      const wowDepth = 0.00055 + Math.min(1, this.signal.noise) * 0.0016
      this.musicWowGain.gain.setTargetAtTime(wowDepth, now, 0.08)
    }
    if (this.musicGain) {
      const ampScale = Math.max(
        0.25,
        Math.min(1.45, 0.55 + this.signal.amp * 0.45),
      )
      const targetGain = musicAudible ? Math.min(0.85, 0.52 * ampScale) : 0.0001
      this.musicGain.gain.setTargetAtTime(targetGain, now, 0.05)
    }
    if (this.musicEl) {
      this.applyMusicPlaybackRate()
      if (this.isMusicRunning()) {
        if (this.musicEl.paused) {
          void this.musicEl.play().catch(() => {})
        }
      } else if (!this.musicEl.paused) {
        this.musicEl.pause()
      }
    }
  }

  setMode(next: VhsAudioMode) {
    const prev = this.mode
    this.mode = next
    this.attachListeners()
    if (next === 'on') {
      this.ensureContext()
      this.signal = readVhsSignal()
      this.syncContinuous()
      if (prev === 'off') {
        this.playClick(1080)
      }
    } else {
      this.syncContinuous()
    }
  }

  setMusicPlaying(playing: boolean) {
    this.musicPlaying = playing
    this.attachListeners()
    if (playing) {
      const audio = this.ensureMusicChain()
      this.signal = readVhsSignal()
      this.syncContinuous()
      if (audio && this.isMusicRunning() && audio.paused) {
        void audio.play().catch(() => {})
      }
      this.emitPulse(0.85)
    } else {
      this.syncContinuous()
    }
  }

  setTrackIndex(index: number) {
    const safeIdx =
      ((index % MUSIC_TRACKS.length) + MUSIC_TRACKS.length) %
      MUSIC_TRACKS.length
    this.trackIndex = safeIdx
    if (this.musicEl) {
      const track = MUSIC_TRACKS[safeIdx]
      this.musicEl.src = track.src
      this.musicEl.currentTime = 0
      this.applyMusicPlaybackRate()
      if (this.isMusicRunning()) {
        void this.musicEl.play().catch(() => {})
      }
    }
    this.avgEnergy = 0
    this.avgBass = 0
  }

  setOnTrackAutoAdvance(cb: ((nextIndex: number) => void) | null) {
    this.onTrackAutoAdvance = cb
  }

  getMusicTime(): { current: number; duration: number } {
    if (!this.musicEl) return { current: 0, duration: 0 }
    const current = Number.isFinite(this.musicEl.currentTime)
      ? this.musicEl.currentTime
      : 0
    const duration = Number.isFinite(this.musicEl.duration)
      ? this.musicEl.duration
      : 0
    return { current, duration }
  }

  seekMusic(seconds: number) {
    if (!this.musicEl) return
    const duration = Number.isFinite(this.musicEl.duration)
      ? this.musicEl.duration
      : 0
    if (duration <= 0) return
    this.musicEl.currentTime = Math.max(0, Math.min(duration, seconds))
  }

  getMusicFeatures(): MusicFeatures {
    const now = typeof performance !== 'undefined' ? performance.now() : 0
    if (now - this.lastSampleAt < 8) {
      return this.features
    }
    this.lastSampleAt = now

    if (
      !this.isMusicAudible() ||
      !this.musicAnalyser ||
      !this.freqBins ||
      !this.musicEl ||
      this.musicEl.paused
    ) {
      this.features.active = false
      this.features.bass = 0
      this.features.level = 0
      this.features.spike = 0
      this.features.bands.fill(0)
      this.avgEnergy *= 0.85
      this.avgBass *= 0.85
      return this.features
    }

    this.musicAnalyser.getByteFrequencyData(this.freqBins)
    const bins = this.freqBins

    // 5 perceptual bands for AudioMeterButton + bass/transient detection
    // With fftSize=256 @ 44.1/48kHz, each bin is ~172-187 Hz
    const b0 = (bins[0] * 0.5 + bins[1] + bins[2]) / (2.5 * 255)
    const b1 = (bins[2] + bins[3] + bins[4] + bins[5]) / (4 * 255)
    const b2 =
      (bins[6] + bins[7] + bins[8] + bins[9] + bins[10] + bins[11]) / (6 * 255)
    const b3 =
      (bins[12] + bins[14] + bins[16] + bins[18] + bins[20] + bins[22]) /
      (6 * 255)
    const b4 =
      (bins[26] + bins[30] + bins[36] + bins[42] + bins[48] + bins[56]) /
      (6 * 255)

    // Power curve gives crisp visual bounce instead of pinning bars near 1.0
    this.features.bands[0] = Math.min(1, Math.pow(b0, 1.45) * 1.1)
    this.features.bands[1] = Math.min(1, Math.pow(b1, 1.45) * 1.15)
    this.features.bands[2] = Math.min(1, Math.pow(b2, 1.35) * 1.2)
    this.features.bands[3] = Math.min(1, Math.pow(b3, 1.25) * 1.3)
    this.features.bands[4] = Math.min(1, Math.pow(b4, 1.15) * 1.45)

    const bass = Math.min(1, Math.pow(b0 * 0.65 + b1 * 0.35, 1.3))
    const level = Math.min(1, (b0 + b1 + b2 + b3 + b4) / 4.5)

    // Adaptive moving average for crisp beat/snare transient spikes
    const bassFlux = Math.max(0, bass - this.avgBass * 1.06)
    const totalFlux = Math.max(0, level - this.avgEnergy * 1.05)
    this.avgBass = this.avgBass === 0 ? bass : this.avgBass * 0.85 + bass * 0.15
    this.avgEnergy =
      this.avgEnergy === 0 ? level : this.avgEnergy * 0.84 + level * 0.16

    const spike = Math.min(1, Math.max(bassFlux * 4.5, totalFlux * 5.2))

    this.features.active = true
    this.features.bass = bass
    this.features.level = level
    this.features.spike = spike
    return this.features
  }

  setPaused(paused: boolean) {
    const changed = this.paused !== paused
    this.paused = paused
    if (changed && this.sfxEnabled) {
      this.playTransport(paused)
    }
    this.syncContinuous()
  }

  setSpeed(speed: number) {
    this.speed = speed
    this.syncContinuous()
  }

  setScopeOpen(open: boolean) {
    this.scopeOpen = open
    this.syncContinuous()
  }

  private emitPulse(intensity = 1) {
    if (typeof window === 'undefined') return
    window.dispatchEvent(
      new CustomEvent('vhs:audio-pulse', { detail: intensity }),
    )
  }

  // Short crisp mechanical CRT / VCR relay click
  playClick(pitch = 1050) {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    this.emitPulse(0.65)

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(pitch, now)
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.42, now + 0.022)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.11, now + 0.002)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024)

    osc.connect(gain)
    gain.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.028)
  }

  // Tactile VCR tape-deck switch clack for widget open/close
  playWidget(opening: boolean) {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain || !this.noiseBuffer) return
    const now = ctx.currentTime
    this.emitPulse(0.95)

    // Mechanical low thud
    const thud = ctx.createOscillator()
    const thudGain = ctx.createGain()
    thud.type = 'sine'
    thud.frequency.setValueAtTime(opening ? 155 : 120, now)
    thud.frequency.exponentialRampToValueAtTime(52, now + 0.055)
    thudGain.gain.setValueAtTime(0.0001, now)
    thudGain.gain.linearRampToValueAtTime(0.16, now + 0.003)
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06)
    thud.connect(thudGain)
    thudGain.connect(this.masterGain)
    thud.start(now)
    thud.stop(now + 0.065)

    // Crisp filtered switch transient
    const snap = ctx.createBufferSource()
    snap.buffer = this.noiseBuffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = opening ? 1900 : 1300
    filter.Q.value = 1.6
    const snapGain = ctx.createGain()
    snapGain.gain.setValueAtTime(0.0001, now)
    snapGain.gain.linearRampToValueAtTime(0.14, now + 0.002)
    snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028)
    snap.connect(filter)
    filter.connect(snapGain)
    snapGain.connect(this.masterGain)
    snap.start(now, Math.random() * 1.2, 0.032)
  }

  // Tape motor spin-down on PAUSE, spin-up on PLAY
  playTransport(paused: boolean) {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime

    this.playClick(paused ? 780 : 1180)

    const motor = ctx.createOscillator()
    const gain = ctx.createGain()
    motor.type = 'triangle'
    if (paused) {
      motor.frequency.setValueAtTime(165, now)
      motor.frequency.exponentialRampToValueAtTime(46, now + 0.17)
    } else {
      motor.frequency.setValueAtTime(64, now)
      motor.frequency.exponentialRampToValueAtTime(150, now + 0.13)
    }
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.08, now + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18)
    motor.connect(gain)
    gain.connect(this.masterGain)
    motor.start(now)
    motor.stop(now + 0.19)
  }

  // Soft airy radial shimmer synced to theme/palette wave
  playDegauss() {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain || !this.noiseBuffer) return
    const now = ctx.currentTime
    this.emitPulse(0.85)

    // Gentle filtered air sweep matching the expanding radial wave
    const sweep = ctx.createBufferSource()
    sweep.buffer = this.noiseBuffer
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(520, now)
    bp.frequency.exponentialRampToValueAtTime(1650, now + 0.16)
    bp.Q.value = 1.4

    const sweepGain = ctx.createGain()
    sweepGain.gain.setValueAtTime(0.0001, now)
    sweepGain.gain.linearRampToValueAtTime(0.09, now + 0.025)
    sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19)

    sweep.connect(bp)
    bp.connect(sweepGain)
    sweepGain.connect(this.masterGain)
    sweep.start(now, Math.random() * 1.1, 0.21)

    // Delicate pure sine tone pulse
    const osc = ctx.createOscillator()
    const oscGain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(340, now)
    osc.frequency.exponentialRampToValueAtTime(510, now + 0.09)

    oscGain.gain.setValueAtTime(0.0001, now)
    oscGain.gain.linearRampToValueAtTime(0.055, now + 0.01)
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14)

    osc.connect(oscGain)
    oscGain.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.15)
  }

  // Soft surreal resonant glitch blip when clicking the 3D eyeball
  playEyeBlip() {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    this.emitPulse(1)

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(320, now)
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.045)
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.11)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.12, now + 0.006)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12)

    osc.connect(gain)
    gain.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.13)
  }

  private connectPanned(
    ctx: AudioContext,
    source: AudioNode,
    panX = 0.5,
  ) {
    if (!this.masterGain) return
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner()
      const clamped = Math.max(-0.68, Math.min(0.68, (panX - 0.5) * 1.35))
      panner.pan.value = clamped
      source.connect(panner)
      panner.connect(this.masterGain)
    } else {
      source.connect(this.masterGain)
    }
  }

  // Layered analog CRT arcade laser zap (with stereo pan & subtle micro-pitch variance)
  playGameLaser(panX = 0.5, spread = false) {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    const jitter = 0.97 + Math.random() * 0.06
    const pitch = (this.gameSlow ? 0.65 : 1) * jitter
    this.emitPulse(0.65)

    // Primary snappy laser body
    const osc = ctx.createOscillator()
    const lp = ctx.createBiquadFilter()
    const gain = ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime((spread ? 1280 : 1120) * pitch, now)
    osc.frequency.exponentialRampToValueAtTime(220 * pitch, now + 0.085)

    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(3400, now)
    lp.frequency.exponentialRampToValueAtTime(640, now + 0.09)
    lp.Q.value = 2.4

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.068, now + 0.003)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.092)

    osc.connect(lp)
    lp.connect(gain)
    this.connectPanned(ctx, gain, panX)
    osc.start(now)
    osc.stop(now + 0.098)

    // Crisp high transient chirp (gives that arcade phosphor "pew" attack)
    const chirp = ctx.createOscillator()
    const chirpG = ctx.createGain()
    chirp.type = 'triangle'
    chirp.frequency.setValueAtTime((spread ? 2240 : 1860) * pitch, now)
    chirp.frequency.exponentialRampToValueAtTime(520 * pitch, now + 0.036)
    chirpG.gain.setValueAtTime(0.0001, now)
    chirpG.gain.linearRampToValueAtTime(0.048, now + 0.002)
    chirpG.gain.exponentialRampToValueAtTime(0.0001, now + 0.038)
    chirp.connect(chirpG)
    this.connectPanned(ctx, chirpG, panX)
    chirp.start(now)
    chirp.stop(now + 0.042)
  }

  // 2-stage rocket launch: rail clunk -> rising filtered noise booster whoosh
  playGameRocketLaunch(panX = 0.5) {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain || !this.noiseBuffer) return
    const now = ctx.currentTime
    const pitch = this.gameSlow ? 0.62 : 1
    this.emitPulse(0.85)

    // Stage 1: mechanical rail drop thump
    const thump = ctx.createOscillator()
    const thumpG = ctx.createGain()
    thump.type = 'triangle'
    thump.frequency.setValueAtTime(210 * pitch, now)
    thump.frequency.exponentialRampToValueAtTime(78 * pitch, now + 0.075)
    thumpG.gain.setValueAtTime(0.0001, now)
    thumpG.gain.linearRampToValueAtTime(0.11, now + 0.004)
    thumpG.gain.exponentialRampToValueAtTime(0.0001, now + 0.085)
    thump.connect(thumpG)
    this.connectPanned(ctx, thumpG, panX)
    thump.start(now)
    thump.stop(now + 0.09)

    // Stage 2: booster ignition whoosh (syncs with the 0.08s visual ignition kick!)
    const tIgnite = now + 0.065
    const noise = ctx.createBufferSource()
    noise.buffer = this.noiseBuffer
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(340 * pitch, tIgnite)
    bp.frequency.exponentialRampToValueAtTime(2400 * pitch, tIgnite + 0.14)
    bp.frequency.exponentialRampToValueAtTime(680 * pitch, tIgnite + 0.34)
    bp.Q.value = 1.6

    const nGain = ctx.createGain()
    nGain.gain.setValueAtTime(0.0001, tIgnite)
    nGain.gain.linearRampToValueAtTime(0.13, tIgnite + 0.03)
    nGain.gain.exponentialRampToValueAtTime(0.0001, tIgnite + 0.35)

    noise.connect(bp)
    bp.connect(nGain)
    this.connectPanned(ctx, nGain, panX)
    noise.start(tIgnite, Math.random() * 1.1, 0.38)
  }

  // Heavy layered AoE rocket explosion (deep sub drop + resonant crunch + debris sizzle)
  playGameRocketBoom(panX = 0.5) {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain || !this.noiseBuffer) return
    const now = ctx.currentTime
    const pitch = this.gameSlow ? 0.56 : 1
    this.emitPulse(1)

    const sub = ctx.createOscillator()
    const subG = ctx.createGain()
    sub.type = 'sine'
    sub.frequency.setValueAtTime(125 * pitch, now)
    sub.frequency.exponentialRampToValueAtTime(30 * pitch, now + 0.32)
    subG.gain.setValueAtTime(0.0001, now)
    subG.gain.linearRampToValueAtTime(0.22, now + 0.005)
    subG.gain.exponentialRampToValueAtTime(0.0001, now + 0.34)
    sub.connect(subG)
    this.connectPanned(ctx, subG, panX)
    sub.start(now)
    sub.stop(now + 0.36)

    const burst = ctx.createBufferSource()
    burst.buffer = this.noiseBuffer
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(2600 * pitch, now)
    lp.frequency.exponentialRampToValueAtTime(180 * pitch, now + 0.32)
    lp.Q.value = 1.8

    const bG = ctx.createGain()
    bG.gain.setValueAtTime(0.0001, now)
    bG.gain.linearRampToValueAtTime(0.19, now + 0.006)
    bG.gain.exponentialRampToValueAtTime(0.0001, now + 0.34)
    burst.connect(lp)
    lp.connect(bG)
    this.connectPanned(ctx, bG, panX)
    burst.start(now, Math.random() * 1.1, 0.36)
  }

  // Crisp 3D barrel-roll phase whoosh
  playGameDodge(panX = 0.5) {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain || !this.noiseBuffer) return
    const now = ctx.currentTime
    this.emitPulse(0.6)

    const noise = ctx.createBufferSource()
    noise.buffer = this.noiseBuffer
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(360, now)
    bp.frequency.exponentialRampToValueAtTime(1650, now + 0.09)
    bp.frequency.exponentialRampToValueAtTime(420, now + 0.22)
    bp.Q.value = 2.6

    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(0.1, now + 0.025)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.23)

    noise.connect(bp)
    bp.connect(g)
    this.connectPanned(ctx, g, panX)
    noise.start(now, Math.random() * 1.2, 0.25)
  }

  // High-voltage electric spark when grazing or deflecting a bullet
  playGameGraze(panX = 0.5) {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(1680, now)
    osc.frequency.exponentialRampToValueAtTime(2840, now + 0.045)
    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(0.065, now + 0.003)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055)
    osc.connect(g)
    this.connectPanned(ctx, g, panX)
    osc.start(now)
    osc.stop(now + 0.06)
  }

  // Hollow crystal pop when a splitter shell bursts into slow danmaku orbs
  playGameSplitterPop(panX = 0.5) {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    const pitch = this.gameSlow ? 0.6 : 1

    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(520 * pitch, now)
    osc.frequency.exponentialRampToValueAtTime(1320 * pitch, now + 0.045)
    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(0.06, now + 0.003)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055)
    osc.connect(g)
    this.connectPanned(ctx, g, panX)
    osc.start(now)
    osc.stop(now + 0.06)
  }

  // Classic 2-pulse arcade Boss Warning klaxon
  playGameBossAlarm() {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    this.emitPulse(1)

    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.34
      const osc = ctx.createOscillator()
      const bp = ctx.createBiquadFilter()
      const g = ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(340, t)
      osc.frequency.linearRampToValueAtTime(560, t + 0.14)
      osc.frequency.linearRampToValueAtTime(320, t + 0.28)
      bp.type = 'bandpass'
      bp.frequency.value = 920
      bp.Q.value = 2.0

      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(0.11, t + 0.025)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.29)

      osc.connect(bp)
      bp.connect(g)
      g.connect(this.masterGain)
      osc.start(t)
      osc.stop(t + 0.31)
    }
  }

  // Mystery "?" drop audio: sparkling bonus arpeggio vs VHS tape-chew malus warble
  playGameMystery(isBonus: boolean) {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    this.emitPulse(0.9)

    if (isBonus) {
      const notes = [523.25, 659.25, 783.99, 987.77, 1046.5]
      notes.forEach((freq, i) => {
        const t = now + i * 0.042
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = 'triangle'
        osc.frequency.setValueAtTime(freq, t)
        g.gain.setValueAtTime(0.0001, t)
        g.gain.linearRampToValueAtTime(0.085, t + 0.004)
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12)
        osc.connect(g)
        this.connectPanned(ctx, g, 0.3 + i * 0.1)
        osc.start(t)
        osc.stop(t + 0.13)
      })
    } else {
      // Malus: descending detuned VHS tape-chew warble
      const osc = ctx.createOscillator()
      const lfo = ctx.createOscillator()
      const lfoG = ctx.createGain()
      const lp = ctx.createBiquadFilter()
      const g = ctx.createGain()

      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(380, now)
      osc.frequency.exponentialRampToValueAtTime(98, now + 0.36)

      lfo.type = 'sine'
      lfo.frequency.value = 26
      lfoG.gain.value = 34
      lfo.connect(lfoG)
      lfoG.connect(osc.frequency)

      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(1400, now)
      lp.frequency.exponentialRampToValueAtTime(320, now + 0.36)

      g.gain.setValueAtTime(0.0001, now)
      g.gain.linearRampToValueAtTime(0.11, now + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.38)

      osc.connect(lp)
      lp.connect(g)
      g.connect(this.masterGain)
      osc.start(now)
      lfo.start(now)
      osc.stop(now + 0.4)
      lfo.stop(now + 0.4)
    }
  }

  setGameSlow(active: boolean) {
    this.gameSlow = active
    if (this.beamOsc && this.ctx) {
      this.beamOsc.frequency.setTargetAtTime(
        active ? 135 : 210,
        this.ctx.currentTime,
        0.06,
      )
    }
  }

  setGameBeam(active: boolean) {
    if (this.beamActive === active) return
    this.beamActive = active
    if (!this.ctx || !this.beamGain) {
      if (!active || !this.sfxEnabled || document.hidden) return
      this.ensureContext()
    }
    if (!this.ctx || !this.beamGain) return
    const target =
      active && this.sfxEnabled && !this.paused && !document.hidden
        ? 0.075
        : 0.0001
    this.beamGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.035)
  }

  // Filtered pink-noise thump + combo-climbing pentatonic harmonic pop when an invader dissolves
  playGameHit(isUfo = false, combo = 1, panX = 0.5) {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain || !this.noiseBuffer) return
    const now = ctx.currentTime
    const pitch = this.gameSlow ? 0.58 : 1
    this.emitPulse(isUfo ? 1 : 0.8)

    const burst = ctx.createBufferSource()
    burst.buffer = this.noiseBuffer
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime((isUfo ? 1600 : 960) * pitch, now)
    bp.frequency.exponentialRampToValueAtTime(
      210 * pitch,
      now + (isUfo ? 0.24 : 0.14),
    )
    bp.Q.value = 1.3

    const burstGain = ctx.createGain()
    burstGain.gain.setValueAtTime(0.0001, now)
    burstGain.gain.linearRampToValueAtTime(isUfo ? 0.16 : 0.12, now + 0.004)
    burstGain.gain.exponentialRampToValueAtTime(
      0.0001,
      now + (isUfo ? 0.26 : 0.15),
    )

    burst.connect(bp)
    bp.connect(burstGain)
    this.connectPanned(ctx, burstGain, panX)
    burst.start(now, Math.random() * 1.2, isUfo ? 0.28 : 0.16)

    const osc = ctx.createOscillator()
    const oscGain = ctx.createGain()
    osc.type = isUfo ? 'triangle' : 'sine'
    osc.frequency.setValueAtTime((isUfo ? 660 : 215) * pitch, now)
    osc.frequency.exponentialRampToValueAtTime(
      (isUfo ? 180 : 58) * pitch,
      now + 0.14,
    )

    oscGain.gain.setValueAtTime(0.0001, now)
    oscGain.gain.linearRampToValueAtTime(0.11, now + 0.005)
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15)

    osc.connect(oscGain)
    this.connectPanned(ctx, oscGain, panX)
    osc.start(now)
    osc.stop(now + 0.16)

    // Pentatonic combo harmonic sparkle when chaining kills (x2..x8)
    if (combo >= 2) {
      const pentatonic = [1, 1.125, 1.25, 1.5, 1.667, 2.0, 2.25, 2.5]
      const mult = pentatonic[Math.min(pentatonic.length - 1, combo - 1)]
      const chime = ctx.createOscillator()
      const cG = ctx.createGain()
      chime.type = 'triangle'
      chime.frequency.setValueAtTime(440 * mult * pitch, now)
      cG.gain.setValueAtTime(0.0001, now)
      cG.gain.linearRampToValueAtTime(0.055, now + 0.004)
      cG.gain.exponentialRampToValueAtTime(0.0001, now + 0.11)
      chime.connect(cG)
      this.connectPanned(ctx, cG, panX)
      chime.start(now)
      chime.stop(now + 0.12)
    }
  }

  // Classic 4-note analog bass heartbeat march (drops an octave in VHS slow-mo!)
  playGameMarch(step: number) {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    const notes = [98, 87.31, 82.41, 73.42]
    const pitch = this.gameSlow ? 0.56 : 1
    const freq = notes[((step % 4) + 4) % 4] * pitch

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(freq, now)
    osc.frequency.exponentialRampToValueAtTime(freq * 0.86, now + 0.065)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.085, now + 0.005)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075)

    osc.connect(gain)
    gain.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.08)
  }

  // Heavy CRT static crunch when player takes a hit
  playGamePlayerHit() {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain || !this.noiseBuffer) return
    const now = ctx.currentTime
    this.emitPulse(1)

    const burst = ctx.createBufferSource()
    burst.buffer = this.noiseBuffer
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(1400, now)
    lp.frequency.exponentialRampToValueAtTime(160, now + 0.34)

    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(0.22, now + 0.006)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36)

    burst.connect(lp)
    lp.connect(g)
    g.connect(this.masterGain)
    burst.start(now, Math.random() * 1.1, 0.38)

    const sub = ctx.createOscillator()
    const subG = ctx.createGain()
    sub.type = 'sawtooth'
    sub.frequency.setValueAtTime(140, now)
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.32)
    subG.gain.setValueAtTime(0.0001, now)
    subG.gain.linearRampToValueAtTime(0.14, now + 0.005)
    subG.gain.exponentialRampToValueAtTime(0.0001, now + 0.34)
    sub.connect(subG)
    subG.connect(this.masterGain)
    sub.start(now)
    sub.stop(now + 0.35)
  }

  // Quick ascending retro start chime or descending game-over tape stop
  playGameStinger(kind: 'start' | 'wave' | 'gameover') {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    const seq =
      kind === 'start'
        ? [261.6, 329.6, 392.0, 523.25]
        : kind === 'wave'
          ? [329.6, 440, 587.3]
          : [311.1, 246.9, 196.0, 110.0]
    const stepDur = kind === 'gameover' ? 0.1 : 0.055

    seq.forEach((freq, i) => {
      const t = now + i * stepDur
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = kind === 'gameover' ? 'sawtooth' : 'triangle'
      osc.frequency.setValueAtTime(freq, t)
      if (kind === 'gameover' && i === seq.length - 1) {
        osc.frequency.exponentialRampToValueAtTime(52, t + 0.24)
      }
      const dur =
        kind === 'gameover' && i === seq.length - 1 ? 0.26 : stepDur * 1.35
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.linearRampToValueAtTime(0.085, t + 0.006)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      osc.connect(gain)
      gain.connect(this.masterGain!)
      osc.start(t)
      osc.stop(t + dur + 0.02)
    })
  }
}

export const vhsAudio = new VhsAudioEngine()
