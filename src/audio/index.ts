import type { EventBus } from '../core/EventBus'
import type { Team } from '../slices/combos-powers'
import type { MatchEvents } from '../slices/match-flow'
import type { TutorialEvents } from '../slices/tutorial'

// Note frequencies (Hz) for holiday chimes and cheerful retro synth jingle
const N = {
  C3: 130.81, F3: 174.61, G3: 196.0, A3: 220.0,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0,
  C6: 1046.5, E6: 1318.51, G6: 1567.98, C7: 2093.0,
} as const

type JingleStep = readonly [melodyHz: number | null, bassHz: number | null, bell: boolean]

// Public-domain "Jingle Bells" 32-step chorus loop (eighth-note grid)
const holidayScore: readonly JingleStep[] = [
  [N.E5, N.C3, true],  [N.E5, null, false], [N.E5, N.G3, true],  [null, null, false],
  [N.E5, N.C3, true],  [N.E5, null, false], [N.E5, N.G3, true],  [null, null, false],
  [N.E5, N.C3, true],  [N.G5, null, false], [N.C5, N.A3, true],  [N.D5, null, false],
  [N.E5, N.C3, true],  [null, N.G3, false], [null, N.C3, true],  [null, null, false],
  [N.F5, N.F3, true],  [N.F5, null, false], [N.F5, N.C3, true],  [N.F5, null, false],
  [N.F5, N.F3, true],  [N.E5, null, false], [N.E5, N.C3, true],  [N.E5, null, false],
  [N.E5, N.G3, true],  [N.D5, null, false], [N.D5, N.G3, true],  [N.E5, null, false],
  [N.D5, N.G3, true],  [null, null, false], [N.G5, N.C3, true],  [null, null, false],
]

export type SoundController = Readonly<{
  unlock: () => void
  isMuted: () => boolean
  setMuted: (muted: boolean) => void
  toggleMute: () => boolean
  setJingleMix: (mix: number) => void
  notifySkating: (speed: number, pushing: boolean) => void
  skateScrape: () => void
  passTap: () => void
  fireWhoosh: () => void
  iceShatter: () => void
  goalHorn: () => void
  holidayChime: () => void
  bindEvents: (matchBus: EventBus<MatchEvents>, tutorialBus: EventBus<TutorialEvents>) => void
}>

export function createAudio(): SoundController {
  let ctx: AudioContext | null = null
  let master: GainNode | null = null
  let noiseBuffer: AudioBuffer | null = null
  let muted = false
  let jingleMix = 1.0
  let jingleTimer: number | null = null
  let jingleStepIndex = 0
  let lastScrapeAt = 0

  function createOrGetContext(): AudioContext | null {
    if (muted || typeof window === 'undefined') return null
    const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtor) return null

    if (!ctx) {
      try {
        ctx = new AudioCtor()
        master = ctx.createGain()
        master.gain.value = 0.4
        master.connect(ctx.destination)

        const samples = Math.floor(ctx.sampleRate * 0.6)
        noiseBuffer = ctx.createBuffer(1, samples, ctx.sampleRate)
        const data = noiseBuffer.getChannelData(0)
        for (let i = 0; i < samples; i++) data[i] = Math.random() * 2 - 1
      } catch {
        ctx = null
        return null
      }
    }
    return ctx.state === 'closed' ? null : ctx
  }

  // Only returns an active AudioContext if already created by a gesture (never creates inside a background timer).
  function readyContext(): AudioContext | null {
    if (muted || !ctx || ctx.state !== 'running') return null
    return ctx
  }

  function tone(
    ac: AudioContext | null,
    type: OscillatorType,
    startHz: number,
    endHz: number,
    duration: number,
    gainPeak: number,
    delay = 0,
  ) {
    if (!ac || !master || gainPeak <= 0.0002) return
    try {
      const t0 = ac.currentTime + delay
      const osc = ac.createOscillator()
      const gain = ac.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(startHz, t0)
      if (endHz !== startHz) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endHz), t0 + duration)
      }
      gain.gain.setValueAtTime(0.0001, t0)
      gain.gain.linearRampToValueAtTime(gainPeak, t0 + Math.min(0.014, duration * 0.25))
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
      osc.connect(gain)
      gain.connect(master)
      osc.start(t0)
      osc.stop(t0 + duration + 0.015)
    } catch {
      // Ignore transient scheduling errors while context is resuming
    }
  }

  function filteredNoise(
    ac: AudioContext | null,
    filterType: BiquadFilterType,
    startHz: number,
    endHz: number,
    q: number,
    duration: number,
    gainPeak: number,
    delay = 0,
  ) {
    if (!ac || !master || !noiseBuffer || gainPeak <= 0.0002) return
    try {
      const t0 = ac.currentTime + delay
      const src = ac.createBufferSource()
      src.buffer = noiseBuffer
      const filter = ac.createBiquadFilter()
      filter.type = filterType
      filter.Q.value = q
      filter.frequency.setValueAtTime(startHz, t0)
      if (endHz !== startHz) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(60, endHz), t0 + duration)
      }
      const gain = ac.createGain()
      gain.gain.setValueAtTime(0.0001, t0)
      gain.gain.linearRampToValueAtTime(gainPeak, t0 + Math.min(0.02, duration * 0.25))
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
      src.connect(filter)
      filter.connect(gain)
      gain.connect(master)
      src.start(t0)
      src.stop(t0 + duration + 0.015)
    } catch {
      // Ignore transient scheduling errors
    }
  }

  function skateScrape() {
    filteredNoise(createOrGetContext(), 'bandpass', 2500, 1750, 3.6, 0.075, 0.075)
  }

  function notifySkating(speed: number, pushing: boolean) {
    if (!pushing || speed < 130) return
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (now - lastScrapeAt < 260) return
    lastScrapeAt = now
    filteredNoise(readyContext(), 'bandpass', 2500, 1750, 3.6, 0.075, 0.075)
  }

  function passTap() {
    const ac = createOrGetContext()
    tone(ac, 'triangle', 340, 125, 0.055, 0.28)
    filteredNoise(ac, 'bandpass', 1800, 1200, 2.2, 0.028, 0.13)
  }

  function shotSnap() {
    const ac = createOrGetContext()
    tone(ac, 'sawtooth', 230, 78, 0.09, 0.28)
    filteredNoise(ac, 'bandpass', 1400, 700, 1.5, 0.06, 0.19)
  }

  function fireWhoosh() {
    const ac = createOrGetContext()
    filteredNoise(ac, 'bandpass', 260, 1480, 1.4, 0.22, 0.36)
    filteredNoise(ac, 'lowpass', 1200, 320, 1.1, 0.32, 0.28, 0.08)
    tone(ac, 'sawtooth', 165, 72, 0.28, 0.24)
  }

  function iceShatter() {
    const ac = createOrGetContext()
    const crystals = [1760, 2349.32, 2793.83, 3520]
    crystals.forEach((hz, i) => {
      tone(ac, 'triangle', hz, hz * 0.94, 0.14, 0.17, i * 0.028)
    })
    filteredNoise(ac, 'highpass', 3400, 5200, 1.2, 0.16, 0.21)
  }

  function goalHorn() {
    const ac = createOrGetContext()
    if (!ac || !master) return
    try {
      for (const [offset, len] of [[0, 0.38], [0.45, 0.62]] as const) {
        const t0 = ac.currentTime + offset
        const filter = ac.createBiquadFilter()
        filter.type = 'lowpass'
        filter.frequency.setValueAtTime(920, t0)
        const gain = ac.createGain()
        gain.gain.setValueAtTime(0.0001, t0)
        gain.gain.linearRampToValueAtTime(0.26, t0 + 0.03)
        gain.gain.setValueAtTime(0.24, t0 + len - 0.06)
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + len)
        filter.connect(gain)
        gain.connect(master)

        for (const hz of [146.83, 147.8, 220.0]) {
          const osc = ac.createOscillator()
          osc.type = 'sawtooth'
          osc.frequency.setValueAtTime(hz, t0)
          osc.connect(filter)
          osc.start(t0)
          osc.stop(t0 + len + 0.02)
        }
      }
      filteredNoise(ac, 'bandpass', 950, 1300, 0.8, 0.85, 0.12, 0.08)
    } catch {
      // Ignore transient errors
    }
  }

  function holidayChime() {
    const ac = createOrGetContext()
    const notes = [N.C6, N.E6, N.G6, N.C7]
    notes.forEach((hz, i) => {
      tone(ac, 'sine', hz, hz, 0.26, 0.18, i * 0.065)
      tone(ac, 'triangle', hz * 2, hz * 2, 0.12, 0.06, i * 0.065)
    })
  }

  function playJingleTick() {
    if (muted || jingleMix <= 0.01) return
    const ac = readyContext()
    if (!ac) return
    const [melody, bass, bell] = holidayScore[jingleStepIndex % holidayScore.length]
    jingleStepIndex = (jingleStepIndex + 1) % holidayScore.length

    if (melody) {
      tone(ac, 'triangle', melody, melody, 0.17, 0.15 * jingleMix)
      tone(ac, 'sine', melody * 2, melody * 2, 0.09, 0.045 * jingleMix)
    }
    if (bass) {
      tone(ac, 'triangle', bass, bass, 0.18, 0.12 * jingleMix)
    }
    if (bell) {
      filteredNoise(ac, 'highpass', 5800, 6800, 2.0, 0.045, 0.05 * jingleMix)
    }
  }

  function ensureJingleLoop() {
    if (!muted && jingleMix > 0.01 && ctx && typeof window !== 'undefined') {
      if (jingleTimer === null) {
        jingleTimer = window.setInterval(playJingleTick, 185)
      }
    } else if (jingleTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(jingleTimer)
      jingleTimer = null
    }
  }

  function unlock() {
    if (muted) return
    const ac = createOrGetContext()
    if (!ac) return
    if (ac.state === 'suspended') {
      ac.resume()
        .then(() => {
          ensureJingleLoop()
          playJingleTick()
        })
        .catch(() => {})
    } else if (ac.state === 'running') {
      const startingFresh = jingleTimer === null
      ensureJingleLoop()
      if (startingFresh) playJingleTick()
    }
  }

  function setJingleMix(mix: number) {
    jingleMix = Math.max(0, Math.min(1, mix))
    ensureJingleLoop()
  }

  function setMuted(nextMuted: boolean) {
    muted = nextMuted
    if (master && ctx) {
      master.gain.setValueAtTime(muted ? 0 : 0.4, ctx.currentTime)
    }
    ensureJingleLoop()
  }

  function toggleMute(): boolean {
    setMuted(!muted)
    if (!muted) {
      unlock()
      holidayChime()
    }
    return muted
  }

  function playTeamElemental(team: Team) {
    if (team === 'fire') fireWhoosh()
    else iceShatter()
  }

  function bindEvents(matchBus: EventBus<MatchEvents>, tutorialBus: EventBus<TutorialEvents>) {
    matchBus.on('puckDrop', () => passTap())
    matchBus.on('pass', () => passTap())
    matchBus.on('pokeCheck', e => {
      if (e.dislodged) passTap()
      else skateScrape()
    })
    matchBus.on('comboMax', () => holidayChime())
    matchBus.on('shot', e => {
      if (e.superShot) fireWhoosh()
      else shotSnap()
    })
    matchBus.on('powerUsed', e => playTeamElemental(e.team))
    matchBus.on('save', () => iceShatter())
    matchBus.on('goal', () => goalHorn())
    matchBus.on('periodEnd', () => holidayChime())
    matchBus.on('overtimeStart', () => holidayChime())
    matchBus.on('matchEnd', () => {
      goalHorn()
      holidayChime()
    })

    tutorialBus.on('ringCollected', () => holidayChime())
    tutorialBus.on('drillComplete', () => holidayChime())
    tutorialBus.on('tutorialComplete', () => {
      goalHorn()
      holidayChime()
    })
  }

  // Start holiday music immediately on load if the browser permits autoplay;
  // otherwise close the suspended probe cleanly so Safari/Chrome unlock fresh on first click/key.
  if (typeof window !== 'undefined') {
    const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (AudioCtor) {
      try {
        const probe = new AudioCtor()
        if (probe.state === 'running') {
          probe.close().catch(() => {})
          unlock()
        } else {
          probe.close().catch(() => {})
        }
      } catch {
        // Wait for first user gesture
      }
    }
  }

  return {
    unlock,
    isMuted: () => muted,
    setMuted,
    toggleMute,
    setJingleMix,
    notifySkating,
    skateScrape,
    passTap,
    fireWhoosh,
    iceShatter,
    goalHorn,
    holidayChime,
    bindEvents,
  }
}
