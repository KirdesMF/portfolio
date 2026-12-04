export interface VhsSignalState {
  freq: number
  amp: number
  noise: number
}

export const DEFAULT_VHS_SIGNAL: VhsSignalState = {
  freq: 1,
  amp: 1,
  noise: 0.15,
}

export function readVhsSignal(): VhsSignalState {
  if (typeof document === 'undefined') return { ...DEFAULT_VHS_SIGNAL }
  const ds = document.documentElement.dataset
  const freq = Number(ds.vhsFreq)
  const amp = Number(ds.vhsAmp)
  const noise = Number(ds.vhsNoise)
  return {
    freq: Number.isFinite(freq) && freq > 0 ? freq : DEFAULT_VHS_SIGNAL.freq,
    amp: Number.isFinite(amp) && amp > 0 ? amp : DEFAULT_VHS_SIGNAL.amp,
    noise:
      Number.isFinite(noise) && noise >= 0 ? noise : DEFAULT_VHS_SIGNAL.noise,
  }
}

export function emitVhsSignal(signal: VhsSignalState) {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.vhsFreq = signal.freq.toFixed(2)
  document.documentElement.dataset.vhsAmp = signal.amp.toFixed(2)
  document.documentElement.dataset.vhsNoise = signal.noise.toFixed(2)
  window.dispatchEvent(new CustomEvent('vhs:signal', { detail: signal }))
}

export function clearVhsSignal() {
  if (typeof document === 'undefined') return
  delete document.documentElement.dataset.vhsFreq
  delete document.documentElement.dataset.vhsAmp
  delete document.documentElement.dataset.vhsNoise
}

export interface MagnetChargeState {
  charge: number
  degaussPhase: number
  degaussPower: number
  time: number
}

const magnetListeners = new Set<(state: MagnetChargeState) => void>()

export function publishMagnetCharge(state: MagnetChargeState) {
  for (const listener of magnetListeners) {
    listener(state)
  }
}

export function subscribeMagnetCharge(
  listener: (state: MagnetChargeState) => void,
) {
  magnetListeners.add(listener)
  return () => {
    magnetListeners.delete(listener)
  }
}
