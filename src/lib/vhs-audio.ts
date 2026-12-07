import { readVhsSignal } from './vhs-signal'
import type { VhsSignalState } from './vhs-signal'

export type VhsAudioMode = 'off' | 'on'
export type GameMusicTrack =
  | 'none'
  | 'title'
  | 'battle'
  | 'gameover'
  | 'top5'
  | 'highrank'

interface ChiptunePattern {
  bpm: number
  gain: number
  leadWave?: 'pulse25' | 'organ' | 'nasal'
  leadGate?: number
  bassGate?: number
  lead: ReadonlyArray<number>
  bass: ReadonlyArray<number>
  perc: ReadonlyArray<number> // 0=rest, 1=hihat tick, 2=snare accent
}

// MIDI note -> Hz
function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

// 4 authentic 1981 Namco WSG-style Galaga chiptune loops (16th-note grids)
const GAME_MUSIC_PATTERNS: Record<
  Exclude<GameMusicTrack, 'none'>,
  ChiptunePattern
> = {
  // 1. BEFORE START: Cosmic deep-space attract loop (D Dorian / D minor, 116 BPM, 64 steps)
  // Floating starfield arpeggios + deep orbital bass pedal + whisper-light pulse
  title: {
    bpm: 116,
    gain: 0.5,
    lead: [
      62, 0, 69, 0, 74, 0, 72, 0, 69, 0, 0, 0, 65, 0, 69, 0,
      67, 0, 74, 0, 79, 0, 77, 0, 74, 0, 0, 0, 72, 0, 69, 0,
      65, 0, 72, 0, 77, 0, 76, 0, 72, 0, 0, 0, 69, 0, 72, 0,
      64, 0, 69, 0, 76, 0, 74, 0, 73, 0, 0, 0, 69, 0, 0, 0,
    ],
    bass: [
      38, 0, 0, 0, 50, 0, 0, 0, 38, 0, 0, 0, 45, 0, 0, 0,
      43, 0, 0, 0, 55, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0,
      41, 0, 0, 0, 53, 0, 0, 0, 41, 0, 0, 0, 48, 0, 0, 0,
      45, 0, 0, 0, 52, 0, 0, 0, 45, 0, 0, 0, 43, 0, 40, 0,
    ],
    perc: [
      1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0,
      1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0,
      1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0,
      1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 2, 0, 0, 0,
    ],
  },

  // 2. DURING FIGHT: Sci-fi Galactic Space-Combat loop (E minor / Phrygian cosmic pulse, 148 BPM, 64 steps)
  // Driving synth-arcade space bass + soaring minor-key starfighter lead
  battle: {
    bpm: 148,
    gain: 0.45,
    lead: [
      64, 0, 71, 0, 76, 0, 74, 71, 72, 0, 71, 0, 67, 0, 0, 0,
      64, 0, 71, 0, 79, 0, 76, 74, 76, 0, 0, 0, 71, 0, 0, 0,
      72, 0, 76, 0, 79, 0, 77, 76, 74, 0, 72, 0, 71, 0, 67, 0,
      69, 0, 71, 0, 72, 0, 74, 72, 71, 0, 0, 67, 64, 0, 0, 0,
    ],
    bass: [
      40, 0, 40, 52, 40, 0, 47, 0, 40, 0, 40, 52, 43, 0, 47, 0,
      40, 0, 40, 52, 40, 0, 47, 0, 40, 0, 43, 0, 47, 0, 52, 0,
      48, 0, 48, 60, 48, 0, 55, 0, 43, 0, 43, 55, 43, 0, 50, 0,
      45, 0, 45, 57, 47, 0, 54, 0, 47, 0, 43, 0, 42, 0, 39, 0,
    ],
    perc: [
      1, 0, 1, 0, 2, 0, 1, 0, 1, 0, 1, 0, 2, 0, 1, 0,
      1, 0, 1, 0, 2, 0, 1, 0, 1, 0, 1, 0, 2, 0, 1, 1,
      1, 0, 1, 0, 2, 0, 1, 0, 1, 0, 1, 0, 2, 0, 1, 0,
      1, 0, 1, 0, 2, 0, 1, 0, 1, 0, 2, 0, 2, 0, 1, 0,
    ],
  },

  // 3. WHEN LOST (Outside Top 5): Truly sad, slow, lonely deep-space lament (D minor, 66 BPM, zero perc)
  // Soft hollow organ melody with lingering sustained notes & weeping half-step sighs
  gameover: {
    bpm: 66,
    gain: 0.56,
    leadWave: 'organ',
    leadGate: 2.8,
    bassGate: 3.4,
    lead: [
      69, 0, 0, 0, 65, 0, 0, 0, 64, 0, 0, 0, 62, 0, 0, 0,
      70, 0, 0, 0, 69, 0, 0, 0, 67, 0, 0, 0, 64, 0, 0, 0,
      65, 0, 0, 0, 64, 0, 0, 0, 62, 0, 0, 0, 61, 0, 0, 0,
      62, 0, 0, 0, 57, 0, 0, 0, 57, 0, 0, 0, 0, 0, 0, 0,
    ],
    bass: [
      38, 0, 0, 0, 0, 0, 0, 0, 45, 0, 0, 0, 0, 0, 0, 0,
      46, 0, 0, 0, 0, 0, 0, 0, 43, 0, 0, 0, 0, 0, 0, 0,
      41, 0, 0, 0, 0, 0, 0, 0, 45, 0, 0, 0, 45, 0, 0, 0,
      38, 0, 0, 0, 0, 0, 0, 0, 38, 0, 0, 0, 0, 0, 0, 0,
    ],
    perc: [
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    ],
  },

  // 4. TOP 5 (#2-#5): Bittersweet, dignified & hopeful (A minor -> F -> G -> C, 98 BPM)
  top5: {
    bpm: 98,
    gain: 0.54,
    leadWave: 'organ',
    leadGate: 1.75,
    bassGate: 2.1,
    lead: [
      69, 0, 0, 72, 76, 0, 0, 0, 74, 0, 72, 0, 71, 0, 0, 0,
      69, 0, 0, 72, 77, 0, 0, 0, 76, 0, 74, 0, 72, 0, 0, 0,
      74, 0, 0, 76, 79, 0, 0, 0, 76, 0, 74, 0, 72, 0, 0, 0,
      71, 0, 72, 0, 74, 0, 71, 0, 72, 0, 0, 0, 0, 0, 0, 0,
    ],
    bass: [
      45, 0, 0, 0, 52, 0, 0, 0, 43, 0, 0, 0, 50, 0, 0, 0,
      41, 0, 0, 0, 48, 0, 0, 0, 48, 0, 0, 0, 55, 0, 0, 0,
      43, 0, 0, 0, 50, 0, 0, 0, 48, 0, 0, 0, 55, 0, 0, 0,
      43, 0, 0, 0, 47, 0, 0, 0, 48, 0, 0, 0, 52, 0, 0, 0,
    ],
    perc: [
      1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0,
      1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0,
      1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0,
      1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0,
    ],
  },

  // 5. TOP 1 (#1 HIGH SCORE!): Joyful, triumphant Galaga Name-Entry ragtime celebration (C major, 148 BPM)
  highrank: {
    bpm: 148,
    gain: 0.58,
    lead: [
      72, 0, 76, 79, 0, 81, 79, 0, 76, 0, 72, 74, 0, 76, 0, 0,
      77, 0, 81, 84, 0, 81, 79, 0, 76, 0, 74, 0, 79, 0, 0, 0,
      84, 0, 83, 81, 0, 79, 76, 0, 77, 0, 79, 81, 0, 76, 0, 0,
      74, 76, 77, 79, 0, 83, 84, 0, 79, 0, 84, 0, 0, 0, 79, 0,
    ],
    bass: [
      48, 0, 60, 0, 55, 0, 60, 0, 48, 0, 60, 0, 52, 0, 55, 0,
      53, 0, 65, 0, 60, 0, 65, 0, 55, 0, 62, 0, 59, 0, 55, 0,
      48, 0, 60, 0, 52, 0, 60, 0, 53, 0, 65, 0, 48, 0, 60, 0,
      50, 0, 57, 0, 55, 0, 62, 0, 48, 0, 55, 0, 48, 0, 0, 0,
    ],
    perc: [
      1, 0, 1, 0, 2, 0, 1, 0, 1, 0, 1, 0, 2, 0, 1, 1,
      1, 0, 1, 0, 2, 0, 1, 0, 1, 0, 1, 0, 2, 0, 1, 0,
      1, 0, 1, 0, 2, 0, 1, 0, 1, 0, 1, 0, 2, 0, 1, 1,
      1, 0, 1, 0, 2, 0, 1, 0, 1, 0, 2, 0, 2, 0, 1, 0,
    ],
  },
}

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
  private arcadeNoiseBuffer: AudioBuffer | null = null

  // Namco WSG-inspired 4-bit wavetable PeriodicWaves for authentic 1981 Galaga timbre
  private wsgPulse25: PeriodicWave | null = null
  private wsgNasal: PeriodicWave | null = null
  private wsgOrgan: PeriodicWave | null = null

  private synthOsc: OscillatorNode | null = null
  private synthGain: GainNode | null = null

  // Continuous analog hum for Signal Galaga phosphor beam weapon
  private beamOsc: OscillatorNode | null = null
  private beamGain: GainNode | null = null
  private beamActive = false
  private gameSlow = false

  // Galaga WSG chiptune music sequencer (title / battle / gameover / highrank)
  private gameMusicTrack: GameMusicTrack = 'none'
  private gameMusicGain: GainNode | null = null
  private gameMusicTimer: number | null = null
  private gameMusicStep = 0
  private gameMusicNextTime = 0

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

      // Precompute 1.5s stepped 15-bit LFSR arcade explosion noise (gritty 1981 PCB crunch)
      const arcadeLen = Math.floor(this.ctx.sampleRate * 1.5)
      this.arcadeNoiseBuffer = this.ctx.createBuffer(
        1,
        arcadeLen,
        this.ctx.sampleRate,
      )
      const arcadeData = this.arcadeNoiseBuffer.getChannelData(0)
      let lfsr = 0x5a3c
      let held = 0
      const stepSamples = Math.max(3, Math.round(this.ctx.sampleRate / 7600))
      for (let i = 0; i < arcadeLen; i++) {
        if (i % stepSamples === 0) {
          const bit = ((lfsr >> 0) ^ (lfsr >> 1)) & 1
          lfsr = (lfsr >> 1) | (bit << 14)
          held = (lfsr & 1) ? 0.92 : -0.92
        }
        arcadeData[i] = held
      }

      // Build Namco WSG-inspired PeriodicWaves (4-bit wavetable character)
      if (typeof this.ctx.createPeriodicWave === 'function') {
        const harmonics = 16
        // 1. 25% duty reedy arcade square (Galaga lead, laser, fanfare)
        const p25Real = new Float32Array(harmonics)
        const p25Imag = new Float32Array(harmonics)
        for (let n = 1; n < harmonics; n++) {
          const amp = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * 0.25)
          p25Imag[n] = amp
        }
        this.wsgPulse25 = this.ctx.createPeriodicWave(p25Real, p25Imag)

        // 2. Nasal harmonic saw/pulse hybrid (Galaga diving bug warble & tractor beam)
        const nasalReal = new Float32Array(harmonics)
        const nasalImag = new Float32Array(harmonics)
        for (let n = 1; n < harmonics; n++) {
          const weight = n % 2 === 1 ? 1.0 : 0.62
          nasalImag[n] = (weight / Math.pow(n, 0.82)) * (n % 3 === 0 ? -1 : 1)
        }
        this.wsgNasal = this.ctx.createPeriodicWave(nasalReal, nasalImag)

        // 3. Stepped hollow triangle/organ (Galaga bassline & harmony)
        const orgReal = new Float32Array(harmonics)
        const orgImag = new Float32Array(harmonics)
        orgImag[1] = 1.0
        orgImag[2] = 0.24
        orgImag[3] = -0.34
        orgImag[5] = 0.16
        orgImag[7] = -0.09
        this.wsgOrgan = this.ctx.createPeriodicWave(orgReal, orgImag)
      }

      // Dedicated gain bus for Galaga WSG chiptune BGM loops
      this.gameMusicGain = this.ctx.createGain()
      this.gameMusicGain.gain.value = 0.0001
      this.gameMusicGain.connect(this.masterGain)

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

      // Continuous Galaga tractor-beam / phosphor beam synth hum with hypnotic warble
      const beamFilter = this.ctx.createBiquadFilter()
      beamFilter.type = 'bandpass'
      beamFilter.frequency.value = 780
      beamFilter.Q.value = 2.2

      this.beamOsc = this.ctx.createOscillator()
      if (this.wsgNasal) {
        this.beamOsc.setPeriodicWave(this.wsgNasal)
      } else {
        this.beamOsc.type = 'sawtooth'
      }
      this.beamOsc.frequency.value = 235

      const beamLfo = this.ctx.createOscillator()
      const beamLfoGain = this.ctx.createGain()
      beamLfo.type = 'sine'
      beamLfo.frequency.value = 14.5
      beamLfoGain.gain.value = 46
      beamLfo.connect(beamLfoGain)
      beamLfoGain.connect(this.beamOsc.frequency)
      beamLfo.start()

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
    if (!this.ctx || !this.masterGain || !this.synthGain) {
      this.syncGameMusic()
      return
    }
    const now = this.ctx.currentTime
    const active = this.sfxEnabled && !document.hidden
    this.masterGain.gain.setTargetAtTime(active ? 0.34 : 0.0001, now, 0.04)

    const musicAudible = this.isMusicAudible()
    const runningAmbient = active && this.ambientEnabled && !this.paused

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
    this.syncGameMusic()
  }

  setGameMusicTrack(track: GameMusicTrack) {
    if (this.gameMusicTrack === track) return
    this.gameMusicTrack = track
    this.gameMusicStep = 0
    this.syncGameMusic()
  }

  private syncGameMusic() {
    if (typeof window === 'undefined') return
    const shouldPlay =
      this.gameMusicTrack !== 'none' &&
      this.sfxEnabled &&
      !this.paused &&
      !document.hidden &&
      !this.isMusicAudible()

    if (!shouldPlay) {
      if (this.gameMusicTimer !== null) {
        window.clearInterval(this.gameMusicTimer)
        this.gameMusicTimer = null
      }
      if (this.ctx && this.gameMusicGain) {
        this.gameMusicGain.gain.setTargetAtTime(
          0.0001,
          this.ctx.currentTime,
          0.04,
        )
      }
      return
    }

    const ctx = this.ensureContext()
    if (!ctx || !this.gameMusicGain) return
    const pattern = GAME_MUSIC_PATTERNS[this.gameMusicTrack as Exclude<GameMusicTrack, 'none'>]
    if (!pattern) return

    this.gameMusicGain.gain.setTargetAtTime(
      pattern.gain,
      ctx.currentTime,
      0.06,
    )

    if (this.gameMusicTimer === null) {
      this.gameMusicNextTime = ctx.currentTime + 0.04
      this.gameMusicTimer = window.setInterval(() => {
        this.pumpGameMusic()
      }, 25)
    }
  }

  private pumpGameMusic() {
    if (
      !this.ctx ||
      !this.gameMusicGain ||
      this.gameMusicTrack === 'none' ||
      !this.sfxEnabled ||
      this.paused ||
      document.hidden ||
      this.isMusicAudible()
    ) {
      this.syncGameMusic()
      return
    }

    const pattern = GAME_MUSIC_PATTERNS[this.gameMusicTrack]
    const tempoScale = this.gameSlow ? 0.62 : 1
    const stepDur = 60 / (pattern.bpm * tempoScale) / 4
    const lookahead = 0.13

    if (this.gameMusicNextTime < this.ctx.currentTime - 0.1) {
      this.gameMusicNextTime = this.ctx.currentTime + 0.02
    }

    while (this.gameMusicNextTime < this.ctx.currentTime + lookahead) {
      const idx = this.gameMusicStep % pattern.lead.length
      this.scheduleGameMusicStep(pattern, idx, this.gameMusicNextTime, stepDur)
      this.gameMusicNextTime += stepDur
      this.gameMusicStep = (this.gameMusicStep + 1) % pattern.lead.length
    }
  }

  private scheduleGameMusicStep(
    pattern: ChiptunePattern,
    idx: number,
    time: number,
    stepDur: number,
  ) {
    const ctx = this.ctx
    const bus = this.gameMusicGain
    if (!ctx || !bus) return
    const pitchScale = this.gameSlow ? 0.75 : 1

    // Channel 1: WSG lead melody (pulse25 by default, or mournful organ for sad/bittersweet tracks)
    const leadNote = pattern.lead[idx]
    if (leadNote > 0) {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      const wave = pattern.leadWave ?? 'pulse25'
      this.setWsgWave(osc, wave)
      osc.frequency.setValueAtTime(midiToHz(leadNote) * pitchScale, time)
      const dur = stepDur * (pattern.leadGate ?? 0.88)
      const attack = wave === 'organ' ? 0.022 : 0.004
      const peak = wave === 'organ' ? 0.068 : 0.055
      g.gain.setValueAtTime(0.0001, time)
      g.gain.linearRampToValueAtTime(peak, time + attack)
      g.gain.setValueAtTime(peak * 0.78, time + dur * 0.65)
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur)
      osc.connect(g)
      g.connect(bus)
      osc.start(time)
      osc.stop(time + dur + 0.025)
    }

    // Channel 2: WSG organ/triangle bassline
    const bassNote = pattern.bass[idx]
    if (bassNote > 0) {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      this.setWsgWave(osc, 'organ')
      osc.frequency.setValueAtTime(midiToHz(bassNote) * pitchScale, time)
      const dur = stepDur * (pattern.bassGate ?? 1.15)
      g.gain.setValueAtTime(0.0001, time)
      g.gain.linearRampToValueAtTime(0.068, time + 0.012)
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur)
      osc.connect(g)
      g.connect(bus)
      osc.start(time)
      osc.stop(time + dur + 0.025)
    }

    // Channel 3: 8-bit LFSR percussion tick (hi-hat / snare)
    const perc = pattern.perc[idx]
    if (perc > 0 && (this.arcadeNoiseBuffer || this.noiseBuffer)) {
      const src = ctx.createBufferSource()
      src.buffer = this.arcadeNoiseBuffer ?? this.noiseBuffer
      const hp = ctx.createBiquadFilter()
      hp.type = perc === 2 ? 'bandpass' : 'highpass'
      hp.frequency.value = perc === 2 ? 2200 : 4800
      hp.Q.value = perc === 2 ? 1.2 : 0.8
      const g = ctx.createGain()
      const dur = perc === 2 ? 0.055 : 0.022
      g.gain.setValueAtTime(0.0001, time)
      g.gain.linearRampToValueAtTime(perc === 2 ? 0.036 : 0.016, time + 0.002)
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur)
      src.connect(hp)
      hp.connect(g)
      g.connect(bus)
      src.start(time, Math.random() * 0.6, dur + 0.01)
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

  // Helper to apply a Namco WSG PeriodicWave with graceful fallback
  private setWsgWave(
    osc: OscillatorNode,
    kind: 'pulse25' | 'nasal' | 'organ',
  ) {
    const wave =
      kind === 'pulse25'
        ? this.wsgPulse25
        : kind === 'nasal'
          ? this.wsgNasal
          : this.wsgOrgan
    if (wave) {
      osc.setPeriodicWave(wave)
    } else {
      osc.type = kind === 'organ' ? 'triangle' : 'square'
    }
  }

  // Galaga-style rapid stepped-frequency WSG pulse laser zap
  playGameLaser(panX = 0.5, spread = false) {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    const jitter = 0.985 + Math.random() * 0.03
    const pitch = (this.gameSlow ? 0.64 : 1) * jitter
    this.emitPulse(0.65)

    // Primary stepped WSG 25% pulse drop (snappy 1981 Galaga fighter "PEW!")
    const osc = ctx.createOscillator()
    const hp = ctx.createBiquadFilter()
    const gain = ctx.createGain()
    this.setWsgWave(osc, 'pulse25')

    const base = (spread ? 2750 : 2460) * pitch
    const steps = [1.0, 0.78, 0.56, 0.37, 0.22]
    const stepDt = 0.0115
    steps.forEach((mult, i) => {
      osc.frequency.setValueAtTime(base * mult, now + i * stepDt)
    })

    hp.type = 'highpass'
    hp.frequency.value = 320

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.068, now + 0.002)
    gain.gain.setValueAtTime(0.056, now + 0.036)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.066)

    osc.connect(hp)
    hp.connect(gain)
    this.connectPanned(ctx, gain, panX)
    osc.start(now)
    osc.stop(now + 0.072)

    // Crisp harmonic ring transient for extra twin-fighter arcade punch
    const ring = ctx.createOscillator()
    const ringG = ctx.createGain()
    ring.type = 'square'
    ring.frequency.setValueAtTime((spread ? 3480 : 3120) * pitch, now)
    ring.frequency.exponentialRampToValueAtTime(920 * pitch, now + 0.024)
    ringG.gain.setValueAtTime(0.0001, now)
    ringG.gain.linearRampToValueAtTime(0.028, now + 0.0015)
    ringG.gain.exponentialRampToValueAtTime(0.0001, now + 0.028)
    ring.connect(ringG)
    this.connectPanned(ctx, ringG, panX)
    ring.start(now)
    ring.stop(now + 0.032)
  }

  // Iconic Galaga alien dive-bomb warble swoop ("bwee-oo-oo-oo!")
  playGameDive(panX = 0.5, isCommander = false) {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    const pitch = this.gameSlow ? 0.6 : 1

    const dur = isCommander ? 0.5 : 0.38
    const osc = ctx.createOscillator()
    const lfo = ctx.createOscillator()
    const lfoG = ctx.createGain()
    const bp = ctx.createBiquadFilter()
    const g = ctx.createGain()

    this.setWsgWave(osc, 'nasal')
    osc.frequency.setValueAtTime((isCommander ? 1180 : 1440) * pitch, now)
    osc.frequency.exponentialRampToValueAtTime(
      (isCommander ? 240 : 340) * pitch,
      now + dur,
    )

    // Fast arcade trill modulation gives the unmistakable Galaga swoop warble
    lfo.type = 'sine'
    lfo.frequency.setValueAtTime(isCommander ? 20 : 25, now)
    lfo.frequency.linearRampToValueAtTime(isCommander ? 13 : 16, now + dur)
    lfoG.gain.setValueAtTime((isCommander ? 125 : 140) * pitch, now)
    lfoG.gain.exponentialRampToValueAtTime(28 * pitch, now + dur)
    lfo.connect(lfoG)
    lfoG.connect(osc.frequency)

    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(1600 * pitch, now)
    bp.frequency.exponentialRampToValueAtTime(520 * pitch, now + dur)
    bp.Q.value = 1.4

    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(isCommander ? 0.064 : 0.052, now + 0.025)
    g.gain.setValueAtTime(isCommander ? 0.05 : 0.04, now + dur * 0.65)
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur)

    osc.connect(bp)
    bp.connect(g)
    this.connectPanned(ctx, g, panX)
    osc.start(now)
    lfo.start(now)
    osc.stop(now + dur + 0.02)
    lfo.stop(now + dur + 0.02)
  }

  // Iconic Boss Galaga 1st-hit metallic armor clang ("tink-BONG!")
  playGameArmorHit(panX = 0.5) {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    const pitch = this.gameSlow ? 0.64 : 1
    this.emitPulse(0.75)

    // High metallic ping
    const ping = ctx.createOscillator()
    const pingG = ctx.createGain()
    this.setWsgWave(ping, 'pulse25')
    ping.frequency.setValueAtTime(1568 * pitch, now)
    ping.frequency.setValueAtTime(1175 * pitch, now + 0.022)
    pingG.gain.setValueAtTime(0.0001, now)
    pingG.gain.linearRampToValueAtTime(0.075, now + 0.002)
    pingG.gain.exponentialRampToValueAtTime(0.0001, now + 0.055)
    ping.connect(pingG)
    this.connectPanned(ctx, pingG, panX)
    ping.start(now)
    ping.stop(now + 0.06)

    // Hollow resonant armor ring
    const bong = ctx.createOscillator()
    const bongG = ctx.createGain()
    this.setWsgWave(bong, 'organ')
    bong.frequency.setValueAtTime(660 * pitch, now + 0.015)
    bong.frequency.exponentialRampToValueAtTime(494 * pitch, now + 0.13)
    bongG.gain.setValueAtTime(0.0001, now + 0.015)
    bongG.gain.linearRampToValueAtTime(0.095, now + 0.02)
    bongG.gain.exponentialRampToValueAtTime(0.0001, now + 0.14)
    bong.connect(bongG)
    this.connectPanned(ctx, bongG, panX)
    bong.start(now + 0.015)
    bong.stop(now + 0.15)
  }

  // Thrilling Galaga Dual-Fighter docking fanfare (twin harmonic WSG sweep)
  playGameWingman() {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    this.emitPulse(0.95)

    const melody = [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66]
    const harmony = [293.66, 392.0, 493.88, 587.33, 783.99, 880.0]
    const step = 0.068

    melody.forEach((freq, i) => {
      const t = now + i * step
      const isLast = i === melody.length - 1
      const dur = isLast ? 0.24 : step * 1.15

      const lead = ctx.createOscillator()
      const leadG = ctx.createGain()
      this.setWsgWave(lead, 'pulse25')
      lead.frequency.setValueAtTime(freq, t)
      leadG.gain.setValueAtTime(0.0001, t)
      leadG.gain.linearRampToValueAtTime(0.075, t + 0.005)
      leadG.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      lead.connect(leadG)
      this.connectPanned(ctx, leadG, 0.65)
      lead.start(t)
      lead.stop(t + dur + 0.02)

      const harm = ctx.createOscillator()
      const harmG = ctx.createGain()
      this.setWsgWave(harm, 'organ')
      harm.frequency.setValueAtTime(harmony[i], t)
      harmG.gain.setValueAtTime(0.0001, t)
      harmG.gain.linearRampToValueAtTime(0.06, t + 0.005)
      harmG.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      harm.connect(harmG)
      this.connectPanned(ctx, harmG, 0.35)
      harm.start(t)
      harm.stop(t + dur + 0.02)
    })
  }

  // Classic sparkling 1-UP extra-life arcade jingle
  playGameExtraLife() {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    this.emitPulse(1)

    const notes = [659.25, 783.99, 1318.51, 1046.5, 1174.66, 1567.98]
    const step = 0.072
    notes.forEach((freq, i) => {
      const t = now + i * step
      const isLast = i === notes.length - 1
      const dur = isLast ? 0.22 : step * 1.08
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      this.setWsgWave(osc, 'pulse25')
      osc.frequency.setValueAtTime(freq, t)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(0.085, t + 0.004)
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      osc.connect(g)
      this.connectPanned(ctx, g, 0.3 + i * 0.08)
      osc.start(t)
      osc.stop(t + dur + 0.02)
    })
  }

  // Crisp WSG arcade countdown blip (3, 2, 1)
  playGameCountdown(step: '3' | '2' | '1') {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    const freq = step === '3' ? 587.33 : step === '2' ? 659.25 : 783.99
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    this.setWsgWave(osc, 'pulse25')
    osc.frequency.setValueAtTime(freq, now)
    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(0.07, now + 0.003)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085)
    osc.connect(g)
    g.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.095)
  }

  // Hypnotic Galaga Boss Tractor Beam warble sweep pulse
  playGameTractorPulse(panX = 0.5) {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    const pitch = this.gameSlow ? 0.65 : 1

    const osc = ctx.createOscillator()
    const lfo = ctx.createOscillator()
    const lfoG = ctx.createGain()
    const bp = ctx.createBiquadFilter()
    const g = ctx.createGain()

    this.setWsgWave(osc, 'nasal')
    osc.frequency.setValueAtTime(310 * pitch, now)
    osc.frequency.linearRampToValueAtTime(520 * pitch, now + 0.16)
    osc.frequency.linearRampToValueAtTime(290 * pitch, now + 0.34)

    lfo.type = 'sine'
    lfo.frequency.value = 18
    lfoG.gain.value = 64 * pitch
    lfo.connect(lfoG)
    lfoG.connect(osc.frequency)

    bp.type = 'bandpass'
    bp.frequency.value = 840 * pitch
    bp.Q.value = 2.0

    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(0.072, now + 0.03)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.35)

    osc.connect(bp)
    bp.connect(g)
    this.connectPanned(ctx, g, panX)
    osc.start(now)
    lfo.start(now)
    osc.stop(now + 0.37)
    lfo.stop(now + 0.37)
  }

  // Suspenseful Galaga "Fighter Captured!" descending WSG jingle
  playGameCapture() {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    this.emitPulse(1)

    const notes = [659.25, 622.25, 587.33, 554.37, 523.25, 493.88, 440.0, 392.0]
    const step = 0.082
    notes.forEach((freq, i) => {
      const t = now + i * step
      const dur = i === notes.length - 1 ? 0.28 : step * 1.05
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      this.setWsgWave(osc, 'nasal')
      osc.frequency.setValueAtTime(freq, t)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(0.08, t + 0.005)
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      osc.connect(g)
      g.connect(this.masterGain!)
      osc.start(t)
      osc.stop(t + dur + 0.02)
    })
  }

  // Triumphant Galaga "Fighter Rescued!" 2-voice WSG fanfare
  playGameRescue() {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    this.emitPulse(1)

    const lead = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.51]
    const harm = [392.0, 523.25, 659.25, 783.99, 739.99, 783.99, 1046.5]
    const step = 0.072
    lead.forEach((freq, i) => {
      const t = now + i * step
      const dur = i === lead.length - 1 ? 0.34 : step * 1.1
      const l = ctx.createOscillator()
      const lG = ctx.createGain()
      this.setWsgWave(l, 'pulse25')
      l.frequency.setValueAtTime(freq, t)
      lG.gain.setValueAtTime(0.0001, t)
      lG.gain.linearRampToValueAtTime(0.085, t + 0.004)
      lG.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      l.connect(lG)
      this.connectPanned(ctx, lG, 0.62)
      l.start(t)
      l.stop(t + dur + 0.02)

      const h = ctx.createOscillator()
      const hG = ctx.createGain()
      this.setWsgWave(h, 'organ')
      h.frequency.setValueAtTime(harm[i], t)
      hG.gain.setValueAtTime(0.0001, t)
      hG.gain.linearRampToValueAtTime(0.065, t + 0.004)
      hG.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      h.connect(hG)
      this.connectPanned(ctx, hG, 0.38)
      h.start(t)
      h.stop(t + dur + 0.02)
    })
  }

  // Punishing jingle if you accidentally shoot your own captured fighter
  playGameCapturedLost() {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    this.emitPulse(1)

    const notes = [440.0, 392.0, 349.23, 293.66, 220.0]
    const step = 0.075
    notes.forEach((freq, i) => {
      const t = now + i * step
      const dur = i === notes.length - 1 ? 0.24 : step * 1.05
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      this.setWsgWave(osc, 'nasal')
      osc.frequency.setValueAtTime(freq, t)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(0.085, t + 0.004)
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      osc.connect(g)
      g.connect(this.masterGain!)
      osc.start(t)
      osc.stop(t + dur + 0.02)
    })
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

  // Galaga-style 8-bit LFSR bug crunch + WSG pitch-pop + pentatonic combo sparkle
  playGameHit(isUfo = false, combo = 1, panX = 0.5) {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain || !this.noiseBuffer) return
    const now = ctx.currentTime
    const pitch = this.gameSlow ? 0.58 : 1
    this.emitPulse(isUfo ? 1 : 0.8)

    // 1. Gritty stepped 15-bit LFSR arcade crunch
    const burst = ctx.createBufferSource()
    burst.buffer = this.arcadeNoiseBuffer ?? this.noiseBuffer
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime((isUfo ? 1900 : 1380) * pitch, now)
    bp.frequency.exponentialRampToValueAtTime(
      (isUfo ? 240 : 320) * pitch,
      now + (isUfo ? 0.28 : 0.12),
    )
    bp.Q.value = isUfo ? 1.1 : 1.5

    const burstGain = ctx.createGain()
    burstGain.gain.setValueAtTime(0.0001, now)
    burstGain.gain.linearRampToValueAtTime(isUfo ? 0.15 : 0.105, now + 0.003)
    burstGain.gain.exponentialRampToValueAtTime(
      0.0001,
      now + (isUfo ? 0.3 : 0.13),
    )

    burst.connect(bp)
    bp.connect(burstGain)
    this.connectPanned(ctx, burstGain, panX)
    burst.start(now, Math.random() * 0.9, isUfo ? 0.32 : 0.14)

    // 2. Signature Galaga WSG bug-kill pop ("pip-krr!") or Boss/Commander warble drop
    const osc = ctx.createOscillator()
    const oscGain = ctx.createGain()
    this.setWsgWave(osc, isUfo ? 'nasal' : 'pulse25')
    if (isUfo) {
      osc.frequency.setValueAtTime(880 * pitch, now)
      osc.frequency.setValueAtTime(660 * pitch, now + 0.035)
      osc.frequency.setValueAtTime(520 * pitch, now + 0.07)
      osc.frequency.exponentialRampToValueAtTime(140 * pitch, now + 0.24)
    } else {
      osc.frequency.setValueAtTime(480 * pitch, now)
      osc.frequency.setValueAtTime(860 * pitch, now + 0.018)
      osc.frequency.exponentialRampToValueAtTime(210 * pitch, now + 0.095)
    }

    oscGain.gain.setValueAtTime(0.0001, now)
    oscGain.gain.linearRampToValueAtTime(isUfo ? 0.095 : 0.075, now + 0.003)
    oscGain.gain.exponentialRampToValueAtTime(
      0.0001,
      now + (isUfo ? 0.25 : 0.105),
    )

    osc.connect(oscGain)
    this.connectPanned(ctx, oscGain, panX)
    osc.start(now)
    osc.stop(now + (isUfo ? 0.27 : 0.115))

    // 3. Pentatonic WSG combo sparkle when chaining kills (x2..x8)
    if (combo >= 2) {
      const pentatonic = [1, 1.125, 1.25, 1.5, 1.667, 2.0, 2.25, 2.5]
      const mult = pentatonic[Math.min(pentatonic.length - 1, combo - 1)]
      const chime = ctx.createOscillator()
      const cG = ctx.createGain()
      this.setWsgWave(chime, 'organ')
      chime.frequency.setValueAtTime(523.25 * mult * pitch, now + 0.01)
      cG.gain.setValueAtTime(0.0001, now + 0.01)
      cG.gain.linearRampToValueAtTime(0.05, now + 0.014)
      cG.gain.exponentialRampToValueAtTime(0.0001, now + 0.11)
      chime.connect(cG)
      this.connectPanned(ctx, cG, panX)
      chime.start(now + 0.01)
      chime.stop(now + 0.12)
    }
  }

  // Tight Galaga-era WSG stepped bass heartbeat pulse (drops an octave in VHS slow-mo)
  playGameMarch(step: number) {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime
    const notes = [110, 98, 92.5, 82.41]
    const pitch = this.gameSlow ? 0.56 : 1
    const freq = notes[((step % 4) + 4) % 4] * pitch

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    this.setWsgWave(osc, 'organ')
    osc.frequency.setValueAtTime(freq, now)
    osc.frequency.exponentialRampToValueAtTime(freq * 0.88, now + 0.052)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.068, now + 0.004)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06)

    osc.connect(gain)
    gain.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.068)
  }

  // Gritty 1981 Galaga fighter explosion: stepped LFSR noise burst + stepped WSG rattle + sub drop
  playGamePlayerHit() {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain || !this.noiseBuffer) return
    const now = ctx.currentTime
    this.emitPulse(1)

    // 1. Stepped LFSR arcade PCB explosion noise
    const burst = ctx.createBufferSource()
    burst.buffer = this.arcadeNoiseBuffer ?? this.noiseBuffer
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(2400, now)
    lp.frequency.exponentialRampToValueAtTime(190, now + 0.44)
    lp.Q.value = 1.4

    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(0.21, now + 0.005)
    g.gain.setValueAtTime(0.16, now + 0.14)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.46)

    burst.connect(lp)
    lp.connect(g)
    g.connect(this.masterGain)
    burst.start(now, Math.random() * 0.8, 0.48)

    // 2. Stepped descending WSG rattle
    const rattle = ctx.createOscillator()
    const ratG = ctx.createGain()
    this.setWsgWave(rattle, 'nasal')
    const rattleFreqs = [260, 185, 220, 140, 165, 98, 72, 48]
    rattleFreqs.forEach((f, i) => {
      rattle.frequency.setValueAtTime(f, now + i * 0.045)
    })
    ratG.gain.setValueAtTime(0.0001, now)
    ratG.gain.linearRampToValueAtTime(0.11, now + 0.005)
    ratG.gain.exponentialRampToValueAtTime(0.0001, now + 0.38)
    rattle.connect(ratG)
    ratG.connect(this.masterGain)
    rattle.start(now)
    rattle.stop(now + 0.4)
  }

  // Authentic 2-voice Namco WSG chiptune fanfares (Stage Start, Wave Clear, Game Over)
  playGameStinger(kind: 'start' | 'wave' | 'gameover') {
    if (!this.sfxEnabled || document.hidden) return
    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return
    const now = ctx.currentTime

    if (kind === 'start') {
      // Upbeat 1981 Galaga-inspired 2-voice WSG Stage Start fanfare (original arcade homage)
      const tempo = 0.088
      const leadNotes: Array<[number, number, number]> = [
        // [freqHz, startStep, durSteps]
        [523.25, 0, 0.85], // C5
        [659.25, 1, 0.85], // E5
        [783.99, 2, 0.85], // G5
        [659.25, 3, 0.85], // E5
        [880.0, 4, 1.35], // A5
        [783.99, 5.5, 0.85], // G5
        [1046.5, 6.5, 2.4], // C6!
      ]
      const bassNotes: Array<[number, number, number]> = [
        [261.63, 0, 1.8], // C4
        [196.0, 2, 1.8], // G3
        [220.0, 4, 1.35], // A3
        [196.0, 5.5, 0.9], // G3
        [261.63, 6.5, 2.4], // C4
      ]

      for (const [freq, startStep, durSteps] of leadNotes) {
        const t = now + startStep * tempo
        const dur = durSteps * tempo
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        this.setWsgWave(osc, 'pulse25')
        osc.frequency.setValueAtTime(freq, t)
        gain.gain.setValueAtTime(0.0001, t)
        gain.gain.linearRampToValueAtTime(0.075, t + 0.004)
        gain.gain.setValueAtTime(0.062, t + dur * 0.72)
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
        osc.connect(gain)
        this.connectPanned(ctx, gain, 0.56)
        osc.start(t)
        osc.stop(t + dur + 0.02)
      }

      for (const [freq, startStep, durSteps] of bassNotes) {
        const t = now + startStep * tempo
        const dur = durSteps * tempo
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        this.setWsgWave(osc, 'organ')
        osc.frequency.setValueAtTime(freq, t)
        gain.gain.setValueAtTime(0.0001, t)
        gain.gain.linearRampToValueAtTime(0.068, t + 0.005)
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
        osc.connect(gain)
        this.connectPanned(ctx, gain, 0.44)
        osc.start(t)
        osc.stop(t + dur + 0.02)
      }
      return
    }

    if (kind === 'wave') {
      // Crisp 2-voice WSG Stage / Wave Clear arpeggio
      const lead = [523.25, 659.25, 783.99, 1046.5]
      const harm = [392.0, 523.25, 659.25, 783.99]
      const step = 0.056
      lead.forEach((freq, i) => {
        const t = now + i * step
        const dur = i === lead.length - 1 ? 0.18 : step * 1.15
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        this.setWsgWave(osc, 'pulse25')
        osc.frequency.setValueAtTime(freq, t)
        g.gain.setValueAtTime(0.0001, t)
        g.gain.linearRampToValueAtTime(0.07, t + 0.004)
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
        osc.connect(g)
        this.connectPanned(ctx, g, 0.58)
        osc.start(t)
        osc.stop(t + dur + 0.02)

        const h = ctx.createOscillator()
        const hG = ctx.createGain()
        this.setWsgWave(h, 'organ')
        h.frequency.setValueAtTime(harm[i], t)
        hG.gain.setValueAtTime(0.0001, t)
        hG.gain.linearRampToValueAtTime(0.05, t + 0.004)
        hG.gain.exponentialRampToValueAtTime(0.0001, t + dur)
        h.connect(hG)
        this.connectPanned(ctx, hG, 0.42)
        h.start(t)
        h.stop(t + dur + 0.02)
      })
      return
    }

    // Game Over: classic descending 2-voice WSG arcade cadence with tape-stop tail
    const seq = [392.0, 369.99, 329.63, 293.66, 261.63]
    const bass = [196.0, 185.0, 164.81, 146.83, 130.81]
    const stepDur = 0.115
    seq.forEach((freq, i) => {
      const t = now + i * stepDur
      const isLast = i === seq.length - 1
      const dur = isLast ? 0.36 : stepDur * 1.1

      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      this.setWsgWave(osc, 'nasal')
      osc.frequency.setValueAtTime(freq, t)
      if (isLast) {
        osc.frequency.exponentialRampToValueAtTime(110, t + 0.34)
      }
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.linearRampToValueAtTime(0.075, t + 0.006)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      osc.connect(gain)
      gain.connect(this.masterGain!)
      osc.start(t)
      osc.stop(t + dur + 0.02)

      const b = ctx.createOscillator()
      const bG = ctx.createGain()
      this.setWsgWave(b, 'organ')
      b.frequency.setValueAtTime(bass[i], t)
      if (isLast) {
        b.frequency.exponentialRampToValueAtTime(55, t + 0.34)
      }
      bG.gain.setValueAtTime(0.0001, t)
      bG.gain.linearRampToValueAtTime(0.068, t + 0.006)
      bG.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      b.connect(bG)
      bG.connect(this.masterGain!)
      b.start(t)
      b.stop(t + dur + 0.02)
    })
  }
}

export const vhsAudio = new VhsAudioEngine()
