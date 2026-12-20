const MUTE_STORAGE_KEY = 'play.ali-rvb.cv:muted'

class SoundEngine {
  private ctx: AudioContext | null = null
  private noiseBuffer: AudioBuffer | null = null
  private muted: boolean
  private theme: 'tactical' | 'anime' = 'tactical'

  constructor() {
    this.muted = this.readInitialMuted()
  }

  setTheme(theme: 'tactical' | 'anime'): void {
    this.theme = theme
  }

  private readInitialMuted(): boolean {
    if (typeof window === 'undefined') return false
    try {
      return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1'
    } catch {
      return false
    }
  }

  isMuted(): boolean {
    return this.muted
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0')
      } catch {
        // Ignore storage errors (private browsing, etc.)
      }
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted)
    if (!this.muted) {
      this.ensureContext()
      this.playSelect()
    }
    return this.muted
  }

  /** Safe one-time AudioContext unlock on first user gesture (mobile browsers) */
  unlock(): void {
    this.ensureContext()
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext
    if (!AudioCtx) return null
    if (!this.ctx) {
      this.ctx = new AudioCtx()
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Autoplay restriction — will unlock on next gesture
      })
    }
    return this.ctx
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer
    }
    const duration = 0.25
    const length = Math.floor(ctx.sampleRate * duration)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1
    }
    this.noiseBuffer = buffer
    return buffer
  }

  /** Ultra-light UI/square selection tick */
  playSelect(): void {
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(640, now)
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.03)

    gain.gain.setValueAtTime(0.055, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.04)
  }

  /** Layered heavy obsidian/stone slide + crisp low-mid resonant tap */
  playMove(): void {
    triggerHaptic(12)
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime

    // Subtle stone slide transient
    const slide = ctx.createBufferSource()
    slide.buffer = this.getNoiseBuffer(ctx)
    const slideFilter = ctx.createBiquadFilter()
    slideFilter.type = 'bandpass'
    slideFilter.frequency.setValueAtTime(620, now)
    slideFilter.frequency.exponentialRampToValueAtTime(1150, now + 0.055)
    slideFilter.Q.setValueAtTime(1.8, now)
    const slideGain = ctx.createGain()
    slideGain.gain.setValueAtTime(0.001, now)
    slideGain.gain.linearRampToValueAtTime(0.1, now + 0.015)
    slideGain.gain.exponentialRampToValueAtTime(0.001, now + 0.068)
    slide.connect(slideFilter)
    slideFilter.connect(slideGain)
    slideGain.connect(ctx.destination)
    slide.start(now)
    slide.stop(now + 0.075)

    // Weighted obsidian body tap
    const tapTime = now + 0.022
    const body = ctx.createOscillator()
    const bodyGain = ctx.createGain()
    body.type = 'sine'
    body.frequency.setValueAtTime(190, tapTime)
    body.frequency.exponentialRampToValueAtTime(52, tapTime + 0.095)
    bodyGain.gain.setValueAtTime(0.36, tapTime)
    bodyGain.gain.exponentialRampToValueAtTime(0.001, tapTime + 0.115)
    body.connect(bodyGain)
    bodyGain.connect(ctx.destination)
    body.start(tapTime)
    body.stop(tapTime + 0.125)

    // Crisp low-mid resonant rim click
    const rim = ctx.createOscillator()
    const rimGain = ctx.createGain()
    rim.type = 'triangle'
    rim.frequency.setValueAtTime(420, tapTime)
    rim.frequency.exponentialRampToValueAtTime(145, tapTime + 0.036)
    rimGain.gain.setValueAtTime(0.14, tapTime)
    rimGain.gain.exponentialRampToValueAtTime(0.001, tapTime + 0.042)
    rim.connect(rimGain)
    rimGain.connect(ctx.destination)
    rim.start(tapTime)
    rim.stop(tapTime + 0.05)
  }

  /** Multi-layered combat clash: metallic blade ring + sub-bass punch + stone crackle */
  playCapture(): void {
    triggerHaptic([25, 20, 45])
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime

    if (this.theme === 'anime') {
      // Anime Mode: Katana draw/slash "shing!" + Black Flash sub-bass boom
      const boom = ctx.createOscillator()
      const boomGain = ctx.createGain()
      boom.type = 'sine'
      boom.frequency.setValueAtTime(128, now)
      boom.frequency.exponentialRampToValueAtTime(32, now + 0.21)
      boomGain.gain.setValueAtTime(0.56, now)
      boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24)
      boom.connect(boomGain)
      boomGain.connect(ctx.destination)
      boom.start(now)
      boom.stop(now + 0.26)

      // Katana high-Q resonant sweep ("shing!")
      const shing = ctx.createOscillator()
      const shingFilter = ctx.createBiquadFilter()
      const shingGain = ctx.createGain()
      shing.type = 'sawtooth'
      shing.frequency.setValueAtTime(2400, now)
      shing.frequency.exponentialRampToValueAtTime(4800, now + 0.055)
      shing.frequency.exponentialRampToValueAtTime(1900, now + 0.2)
      shingFilter.type = 'bandpass'
      shingFilter.frequency.setValueAtTime(3400, now)
      shingFilter.Q.setValueAtTime(6.0, now)
      shingGain.gain.setValueAtTime(0.001, now)
      shingGain.gain.linearRampToValueAtTime(0.24, now + 0.015)
      shingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22)
      shing.connect(shingFilter)
      shingFilter.connect(shingGain)
      shingGain.connect(ctx.destination)
      shing.start(now)
      shing.stop(now + 0.24)

      // Sharp blade slice noise burst
      const slice = ctx.createBufferSource()
      slice.buffer = this.getNoiseBuffer(ctx)
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.setValueAtTime(2200, now)
      const sliceGain = ctx.createGain()
      sliceGain.gain.setValueAtTime(0.36, now)
      sliceGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11)
      slice.connect(hp)
      hp.connect(sliceGain)
      sliceGain.connect(ctx.destination)
      slice.start(now)
      slice.stop(now + 0.13)
      return
    }

    // 1. Deep sub-bass impact punch (110Hz -> 38Hz)
    const sub = ctx.createOscillator()
    const subGain = ctx.createGain()
    sub.type = 'sine'
    sub.frequency.setValueAtTime(110, now)
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.17)
    subGain.gain.setValueAtTime(0.5, now)
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2)
    sub.connect(subGain)
    subGain.connect(ctx.destination)
    sub.start(now)
    sub.stop(now + 0.22)

    // 2. Metallic FM blade clash ping (sharp inharmonic clang)
    const carrier = ctx.createOscillator()
    const mod = ctx.createOscillator()
    const modGain = ctx.createGain()
    const clashFilter = ctx.createBiquadFilter()
    const clashGain = ctx.createGain()

    carrier.type = 'triangle'
    carrier.frequency.setValueAtTime(1180, now)
    carrier.frequency.exponentialRampToValueAtTime(760, now + 0.14)

    mod.type = 'square'
    mod.frequency.setValueAtTime(493, now)
    modGain.gain.setValueAtTime(420, now)
    modGain.gain.exponentialRampToValueAtTime(15, now + 0.11)

    clashFilter.type = 'bandpass'
    clashFilter.frequency.setValueAtTime(2200, now)
    clashFilter.Q.setValueAtTime(2.0, now)

    clashGain.gain.setValueAtTime(0.22, now)
    clashGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15)

    mod.connect(modGain)
    modGain.connect(carrier.frequency)
    carrier.connect(clashFilter)
    clashFilter.connect(clashGain)
    clashGain.connect(ctx.destination)
    mod.start(now)
    carrier.start(now)
    mod.stop(now + 0.16)
    carrier.stop(now + 0.16)

    // 3. Sharp blade slash hiss + highpass crack
    const slash = ctx.createBufferSource()
    slash.buffer = this.getNoiseBuffer(ctx)
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.setValueAtTime(1750, now)
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(3200, now)
    bp.Q.setValueAtTime(1.2, now)
    const slashGain = ctx.createGain()
    slashGain.gain.setValueAtTime(0.32, now)
    slashGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095)
    slash.connect(hp)
    hp.connect(bp)
    bp.connect(slashGain)
    slashGain.connect(ctx.destination)
    slash.start(now)
    slash.stop(now + 0.11)

    // 4. Staggered stone shatter micro-crackle
    ;[0.025, 0.052, 0.088].forEach((offset, i) => {
      const shard = ctx.createBufferSource()
      shard.buffer = this.getNoiseBuffer(ctx)
      const f = ctx.createBiquadFilter()
      f.type = 'bandpass'
      f.frequency.setValueAtTime(2400 + i * 700, now + offset)
      f.Q.setValueAtTime(4.0, now + offset)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.11 - i * 0.025, now + offset)
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.028)
      shard.connect(f)
      f.connect(g)
      g.connect(ctx.destination)
      shard.start(now + offset)
      shard.stop(now + offset + 0.032)
    })
  }

  /** Sharp dark brass/steel tension sting on check */
  playCheck(): void {
    triggerHaptic([30, 40, 30])
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime

    if (this.theme === 'anime') {
      // Anime Tension Sting: detuned sawtooth brass stab + tight sub drop
      const drop = ctx.createOscillator()
      const dropGain = ctx.createGain()
      drop.type = 'sine'
      drop.frequency.setValueAtTime(145, now)
      drop.frequency.exponentialRampToValueAtTime(42, now + 0.18)
      dropGain.gain.setValueAtTime(0.4, now)
      dropGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22)
      drop.connect(dropGain)
      dropGain.connect(ctx.destination)
      drop.start(now)
      drop.stop(now + 0.24)

      ;[440, 466.16, 880, 932.33].forEach((freq, idx) => {
        const osc = ctx.createOscillator()
        const filter = ctx.createBiquadFilter()
        const gain = ctx.createGain()
        osc.type = 'sawtooth'
        osc.frequency.setValueAtTime(freq, now)
        osc.detune.setValueAtTime(idx % 2 === 0 ? -9 : 9, now)
        filter.type = 'lowpass'
        filter.frequency.setValueAtTime(3400, now)
        filter.frequency.exponentialRampToValueAtTime(640, now + 0.34)
        filter.Q.setValueAtTime(3.6, now)
        gain.gain.setValueAtTime(0.001, now)
        gain.gain.linearRampToValueAtTime(0.095, now + 0.008)
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36)
        osc.connect(filter)
        filter.connect(gain)
        gain.connect(ctx.destination)
        osc.start(now)
        osc.stop(now + 0.38)
      })
      return
    }

    const voices = [
      { freq: 587.33, detune: -6, delay: 0 }, // D5
      { freq: 622.25, detune: 8, delay: 0.065 }, // Eb5 dark tension
      { freq: 880.0, detune: 0, delay: 0.065 }, // A5 metallic edge
    ]
    voices.forEach(({ freq, detune, delay }) => {
      const start = now + delay
      const osc = ctx.createOscillator()
      const filter = ctx.createBiquadFilter()
      const gain = ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(freq, start)
      osc.detune.setValueAtTime(detune, start)

      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(2600, start)
      filter.frequency.exponentialRampToValueAtTime(720, start + 0.28)
      filter.Q.setValueAtTime(3.2, start)

      gain.gain.setValueAtTime(0.001, start)
      gain.gain.linearRampToValueAtTime(0.11, start + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.31)

      osc.connect(filter)
      filter.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.33)
    })
  }

  /** Resonant dark dramatic synth chord swell + deep cinematic boom */
  playCheckmate(victory = true): void {
    triggerHaptic([40, 35, 60, 40, 90])
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime

    // Deep cinematic boom
    const boom = ctx.createOscillator()
    const boomGain = ctx.createGain()
    boom.type = 'sine'
    boom.frequency.setValueAtTime(92, now)
    boom.frequency.exponentialRampToValueAtTime(30, now + 0.65)
    boomGain.gain.setValueAtTime(0.45, now)
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.78)
    boom.connect(boomGain)
    boomGain.connect(ctx.destination)
    boom.start(now)
    boom.stop(now + 0.82)

    // Wide resonant synth chord swell
    const chord =
      this.theme === 'anime'
        ? victory
          ? [196.0, 293.66, 392.0, 587.33, 783.99, 987.77] // Bold shonen anthem power chord
          : [130.81, 155.56, 196.0, 246.94, 311.13, 392.0] // Dark dramatic monarch chord
        : victory
          ? [196.0, 293.66, 392.0, 493.88, 587.33] // G major heroic brass
          : [146.83, 174.61, 220.0, 277.18, 329.63] // Dark dramatic minor-major

    chord.forEach((freq, idx) => {
      const start = now + idx * 0.045
      const osc = ctx.createOscillator()
      const filter = ctx.createBiquadFilter()
      const gain = ctx.createGain()

      osc.type = idx < 2 ? 'sawtooth' : 'triangle'
      osc.frequency.setValueAtTime(freq, start)
      osc.detune.setValueAtTime((idx % 2 === 0 ? -1 : 1) * 5, start)

      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(320, start)
      filter.frequency.exponentialRampToValueAtTime(
        victory ? 2200 : 1200,
        start + 0.24,
      )
      filter.frequency.exponentialRampToValueAtTime(380, start + 1.35)

      gain.gain.setValueAtTime(0.001, start)
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.12 : 0.085, start + 0.12)
      gain.gain.exponentialRampToValueAtTime(0.001, start + 1.42)

      osc.connect(filter)
      filter.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 1.46)
    })
  }

  /** Neutral resolving chord for stalemate / draw */
  playDraw(): void {
    triggerHaptic([20, 30, 20])
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime

    ;[293.66, 440.0, 587.33].forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + idx * 0.06)
      gain.gain.setValueAtTime(0.001, now + idx * 0.06)
      gain.gain.linearRampToValueAtTime(0.1, now + idx * 0.06 + 0.025)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + idx * 0.06)
      osc.stop(now + 0.66)
    })
  }

  /** High-tech tactical lock-in sweep + crisp chime for card activation */
  playCard(): void {
    triggerHaptic([18, 16, 28])
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime

    if (this.theme === 'anime') {
      // Energetic anime power-up resonance sweep + crisp double lock chime
      const power = ctx.createOscillator()
      const filter = ctx.createBiquadFilter()
      const gain = ctx.createGain()
      power.type = 'sawtooth'
      power.frequency.setValueAtTime(190, now)
      power.frequency.exponentialRampToValueAtTime(1680, now + 0.14)
      filter.type = 'bandpass'
      filter.frequency.setValueAtTime(600, now)
      filter.frequency.exponentialRampToValueAtTime(2800, now + 0.14)
      filter.Q.setValueAtTime(4.2, now)
      gain.gain.setValueAtTime(0.001, now)
      gain.gain.linearRampToValueAtTime(0.22, now + 0.025)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2)
      power.connect(filter)
      filter.connect(gain)
      gain.connect(ctx.destination)
      power.start(now)
      power.stop(now + 0.22)

      ;[1174.66, 1760].forEach((freq, idx) => {
        const start = now + 0.08 + idx * 0.05
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = 'triangle'
        osc.frequency.setValueAtTime(freq, start)
        g.gain.setValueAtTime(0.001, start)
        g.gain.linearRampToValueAtTime(0.14, start + 0.008)
        g.gain.exponentialRampToValueAtTime(0.001, start + 0.24)
        osc.connect(g)
        g.connect(ctx.destination)
        osc.start(start)
        osc.stop(start + 0.26)
      })
      return
    }

    // Lock-in sweep
    const sweep = ctx.createOscillator()
    const sweepFilter = ctx.createBiquadFilter()
    const sweepGain = ctx.createGain()
    sweep.type = 'sawtooth'
    sweep.frequency.setValueAtTime(340, now)
    sweep.frequency.exponentialRampToValueAtTime(1420, now + 0.08)
    sweepFilter.type = 'bandpass'
    sweepFilter.frequency.setValueAtTime(1100, now)
    sweepFilter.Q.setValueAtTime(3.0, now)
    sweepGain.gain.setValueAtTime(0.14, now)
    sweepGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11)
    sweep.connect(sweepFilter)
    sweepFilter.connect(sweepGain)
    sweepGain.connect(ctx.destination)
    sweep.start(now)
    sweep.stop(now + 0.12)

    // Crisp confirmation chime
    ;[1046.5, 1567.98].forEach((freq, idx) => {
      const start = now + 0.055 + idx * 0.045
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq, start)
      gain.gain.setValueAtTime(0.001, start)
      gain.gain.linearRampToValueAtTime(0.12, start + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.24)
    })
  }

  /** Clean subtle tactical radar ping for online join / emote */
  playPing(): void {
    triggerHaptic(14)
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(987.77, now) // B5
    osc.frequency.exponentialRampToValueAtTime(1318.51, now + 0.045) // E6
    gain.gain.setValueAtTime(0.001, now)
    gain.gain.linearRampToValueAtTime(0.095, now + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.3)
  }

  /** Crisp dice rattle burst for Snakes & Ladders */
  playDiceRoll(): void {
    triggerHaptic(16)
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const hits = [0, 0.055, 0.115, 0.175, 0.24, 0.31]
    hits.forEach((offset, i) => {
      const t = now + offset
      const src = ctx.createBufferSource()
      src.buffer = this.getNoiseBuffer(ctx)
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime(1200 + (i % 3) * 480, t)
      bp.Q.setValueAtTime(3.2, t)
      const g = ctx.createGain()
      const vol = i === hits.length - 1 ? 0.24 : 0.12 + (i % 2) * 0.04
      g.gain.setValueAtTime(vol, t)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.038)
      src.connect(bp)
      bp.connect(g)
      g.connect(ctx.destination)
      src.start(t)
      src.stop(t + 0.045)
    })
  }

  /** Pitch-rising hop tick per tile step */
  playTokenHop(stepIndex = 0): void {
    triggerHaptic(8)
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    const base = this.theme === 'anime' ? 420 : 320
    const freq = base + Math.min(stepIndex, 6) * 58
    osc.type = this.theme === 'anime' ? 'triangle' : 'sine'
    osc.frequency.setValueAtTime(freq, now)
    osc.frequency.exponentialRampToValueAtTime(freq * 1.28, now + 0.045)
    g.gain.setValueAtTime(0.001, now)
    g.gain.linearRampToValueAtTime(0.11, now + 0.006)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075)
    osc.connect(g)
    g.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.085)
  }

  /** Ascending harmonic chime when climbing a ladder */
  playLadderClimb(isMega = false): void {
    triggerHaptic(isMega ? [15, 25, 15, 25, 35] : [14, 20, 22])
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const notes = isMega
      ? [392, 493.88, 587.33, 783.99, 987.77, 1174.66]
      : [392, 493.88, 587.33, 783.99]
    notes.forEach((freq, i) => {
      const t = now + i * 0.065
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = this.theme === 'anime' ? 'sawtooth' : 'triangle'
      osc.frequency.setValueAtTime(freq, t)
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(this.theme === 'anime' ? 2800 : 2100, t)
      g.gain.setValueAtTime(0.001, t)
      g.gain.linearRampToValueAtTime(0.12, t + 0.01)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24)
      osc.connect(filter)
      filter.connect(g)
      g.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.26)
    })
  }

  /** Menacing snake hiss + descending bass drop */
  playSnakeBite(isBoss = false): void {
    triggerHaptic(isBoss ? [40, 25, 55, 25, 70] : [30, 25, 45])
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime

    // Snake hiss
    const hiss = ctx.createBufferSource()
    hiss.buffer = this.getNoiseBuffer(ctx)
    const hp = ctx.createBiquadFilter()
    hp.type = 'bandpass'
    hp.frequency.setValueAtTime(4200, now)
    hp.frequency.exponentialRampToValueAtTime(1600, now + 0.22)
    hp.Q.setValueAtTime(2.8, now)
    const hg = ctx.createGain()
    hg.gain.setValueAtTime(0.001, now)
    hg.gain.linearRampToValueAtTime(0.24, now + 0.02)
    hg.gain.exponentialRampToValueAtTime(0.001, now + 0.24)
    hiss.connect(hp)
    hp.connect(hg)
    hg.connect(ctx.destination)
    hiss.start(now)
    hiss.stop(now + 0.25)

    // Descending venom bass drop
    const drop = ctx.createOscillator()
    const dg = ctx.createGain()
    drop.type = this.theme === 'anime' ? 'sawtooth' : 'triangle'
    drop.frequency.setValueAtTime(isBoss ? 220 : 180, now + 0.03)
    drop.frequency.exponentialRampToValueAtTime(44, now + 0.38)
    const lpf = ctx.createBiquadFilter()
    lpf.type = 'lowpass'
    lpf.frequency.setValueAtTime(isBoss ? 1400 : 880, now + 0.03)
    lpf.frequency.exponentialRampToValueAtTime(160, now + 0.38)
    dg.gain.setValueAtTime(0.32, now + 0.03)
    dg.gain.exponentialRampToValueAtTime(0.001, now + 0.42)
    drop.connect(lpf)
    lpf.connect(dg)
    dg.connect(ctx.destination)
    drop.start(now + 0.03)
    drop.stop(now + 0.44)
  }

  /** Shield snake-slay katana clash / parry */
  playSnakeSlay(): void {
    this.playCapture()
  }

  /** Arming an ambush trap */
  playTrapArm(): void {
    triggerHaptic(18)
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    ;[340, 510].forEach((f, i) => {
      const t = now + i * 0.045
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'square'
      osc.frequency.setValueAtTime(f, t)
      const lpf = ctx.createBiquadFilter()
      lpf.type = 'lowpass'
      lpf.frequency.setValueAtTime(1400, t)
      g.gain.setValueAtTime(0.075, t)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09)
      osc.connect(lpf)
      lpf.connect(g)
      g.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.1)
    })
  }

  /** Ambush trap snare snap + low punch */
  playTrapTrigger(): void {
    triggerHaptic([28, 20, 42])
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const punch = ctx.createOscillator()
    const pg = ctx.createGain()
    punch.type = 'triangle'
    punch.frequency.setValueAtTime(150, now)
    punch.frequency.exponentialRampToValueAtTime(42, now + 0.18)
    pg.gain.setValueAtTime(0.38, now)
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.21)
    punch.connect(pg)
    pg.connect(ctx.destination)
    punch.start(now)
    punch.stop(now + 0.22)

    const snap = ctx.createBufferSource()
    snap.buffer = this.getNoiseBuffer(ctx)
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.setValueAtTime(1900, now)
    const sg = ctx.createGain()
    sg.gain.setValueAtTime(0.3, now)
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.065)
    snap.connect(hp)
    hp.connect(sg)
    sg.connect(ctx.destination)
    snap.start(now)
    snap.stop(now + 0.08)
  }

  /** Punchy stomp knockback thud */
  playStomp(): void {
    triggerHaptic([22, 16, 36])
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(145, now)
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.16)
    g.gain.setValueAtTime(0.45, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.19)
    osc.connect(g)
    g.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.2)
  }

  /** Victory fanfare for reaching tile 100 */
  playSnakesVictory(): void {
    this.playCheckmate(true)
  }

  /** Crisp UNO card flick when playing a card */
  playUnoCard(): void {
    triggerHaptic(10)
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.getNoiseBuffer(ctx)
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(this.theme === 'anime' ? 2400 : 1800, now)
    bp.frequency.exponentialRampToValueAtTime(920, now + 0.055)
    bp.Q.setValueAtTime(2.0, now)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.22, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.062)
    src.connect(bp)
    bp.connect(g)
    g.connect(ctx.destination)
    src.start(now)
    src.stop(now + 0.07)

    const snap = ctx.createOscillator()
    const sg = ctx.createGain()
    snap.type = 'triangle'
    snap.frequency.setValueAtTime(340, now)
    snap.frequency.exponentialRampToValueAtTime(140, now + 0.04)
    sg.gain.setValueAtTime(0.11, now)
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.048)
    snap.connect(sg)
    sg.connect(ctx.destination)
    snap.start(now)
    snap.stop(now + 0.055)
  }

  /** Crisp zip sound when drawing card(s) */
  playUnoDraw(): void {
    triggerHaptic(8)
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.getNoiseBuffer(ctx)
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(950, now)
    bp.frequency.exponentialRampToValueAtTime(2900, now + 0.08)
    bp.Q.setValueAtTime(1.8, now)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.001, now)
    g.gain.linearRampToValueAtTime(0.16, now + 0.015)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095)
    src.connect(bp)
    bp.connect(g)
    g.connect(ctx.destination)
    src.start(now)
    src.stop(now + 0.1)
  }

  /** Escalating heavy slam for +2/+4/+6/+10 stacks */
  playUnoStack(stackAmount = 4): void {
    triggerHaptic(stackAmount >= 6 ? [30, 20, 50] : [20, 18, 34])
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const bass = ctx.createOscillator()
    const bg = ctx.createGain()
    bass.type = this.theme === 'anime' ? 'sawtooth' : 'sine'
    bass.frequency.setValueAtTime(stackAmount >= 6 ? 135 : 165, now)
    bass.frequency.exponentialRampToValueAtTime(36, now + 0.22)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(this.theme === 'anime' ? 1200 : 650, now)
    bg.gain.setValueAtTime(0.42, now)
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.26)
    bass.connect(lp)
    lp.connect(bg)
    bg.connect(ctx.destination)
    bass.start(now)
    bass.stop(now + 0.28)

    if (this.theme === 'anime') {
      const shing = ctx.createOscillator()
      const sg = ctx.createGain()
      shing.type = 'triangle'
      shing.frequency.setValueAtTime(1400, now)
      shing.frequency.exponentialRampToValueAtTime(2800, now + 0.06)
      shing.frequency.exponentialRampToValueAtTime(1100, now + 0.16)
      sg.gain.setValueAtTime(0.14, now)
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.18)
      shing.connect(sg)
      sg.connect(ctx.destination)
      shing.start(now)
      shing.stop(now + 0.2)
    }
  }

  /** Reverse / Skip energy swoosh */
  playUnoReverse(): void {
    triggerHaptic(14)
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(680, now)
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.09)
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.18)
    g.gain.setValueAtTime(0.001, now)
    g.gain.linearRampToValueAtTime(0.13, now + 0.02)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2)
    osc.connect(g)
    g.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.22)
  }

  /** Dramatic UNO! shout chime */
  playUnoShout(): void {
    triggerHaptic([18, 22, 32])
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const notes = this.theme === 'anime' ? [587.33, 880, 1174.66] : [523.25, 659.25, 783.99]
    notes.forEach((f, i) => {
      const t = now + i * 0.045
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(f, t)
      g.gain.setValueAtTime(0.001, t)
      g.gain.linearRampToValueAtTime(0.16, t + 0.01)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34)
      osc.connect(g)
      g.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.36)
    })
  }

  /** Alarm sting for catching a forgetful player */
  playUnoCatch(): void {
    triggerHaptic([28, 24, 48])
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    ;[880, 622.25, 987.77].forEach((f, i) => {
      const t = now + i * 0.06
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(f, t)
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(2200, t)
      g.gain.setValueAtTime(0.1, t)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14)
      osc.connect(lp)
      lp.connect(g)
      g.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.15)
    })
  }

  /** Whoosh for 7-0 hand swap or Roulette */
  playUnoSwap(): void {
    this.playCard()
  }

  /** Heavy bass impact for No Mercy 25-card KO elimination */
  playUnoKo(): void {
    this.playSnakeBite(true)
  }

  /** Crisp countdown start signal for Pantomime */
  playTimerStart(): void {
    triggerHaptic([16, 20, 26])
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const freqs = this.theme === 'anime' ? [523.25, 659.25, 1046.5] : [440, 587.33, 880]
    freqs.forEach((f, i) => {
      const t = now + i * 0.055
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = this.theme === 'anime' ? 'sawtooth' : 'triangle'
      osc.frequency.setValueAtTime(f, t)
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(this.theme === 'anime' ? 2800 : 2100, t)
      g.gain.setValueAtTime(0.001, t)
      g.gain.linearRampToValueAtTime(i === freqs.length - 1 ? 0.14 : 0.095, t + 0.008)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18)
      osc.connect(lp)
      lp.connect(g)
      g.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.2)
    })
  }

  /** Urgent heartbeat tick during final 10 seconds */
  playTimerTick(secondsLeft: number): void {
    triggerHaptic(secondsLeft <= 3 ? 22 : 10)
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const urgent = secondsLeft <= 3
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = urgent ? 'square' : 'triangle'
    const baseFreq = urgent ? 980 : 660 + (10 - Math.max(0, Math.min(10, secondsLeft))) * 24
    osc.frequency.setValueAtTime(baseFreq, now)
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 0.055)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(urgent ? 2400 : 1600, now)
    g.gain.setValueAtTime(0.001, now)
    g.gain.linearRampToValueAtTime(urgent ? 0.14 : 0.09, now + 0.005)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.085)
    osc.connect(lp)
    lp.connect(g)
    g.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.095)
  }

  /** Dramatic buzzer/horn when turn timer hits zero */
  playTimeUp(): void {
    triggerHaptic([60, 35, 60, 35, 90])
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    ;[220, 164.81].forEach((f, i) => {
      const t = now + i * 0.16
      const osc = ctx.createOscillator()
      const osc2 = ctx.createOscillator()
      const g = ctx.createGain()
      const lp = ctx.createBiquadFilter()
      osc.type = 'sawtooth'
      osc2.type = 'square'
      osc.frequency.setValueAtTime(f, t)
      osc2.frequency.setValueAtTime(f * 0.992, t)
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(1150, t)
      lp.frequency.exponentialRampToValueAtTime(420, t + 0.28)
      g.gain.setValueAtTime(0.001, t)
      g.gain.linearRampToValueAtTime(0.16, t + 0.015)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.32)
      osc.connect(lp)
      osc2.connect(lp)
      lp.connect(g)
      g.connect(ctx.destination)
      osc.start(t)
      osc2.start(t)
      osc.stop(t + 0.34)
      osc2.stop(t + 0.34)
    })
  }

  /** Celebratory chord rising in pitch with Blitz combo streak */
  playPantomimeSuccess(combo = 1): void {
    triggerHaptic(combo >= 3 ? [18, 16, 28] : [16, 20])
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const semitones = Math.min(Math.max(combo - 1, 0), 8)
    const ratio = Math.pow(2, semitones / 12)
    const chord = [523.25 * ratio, 659.25 * ratio, 783.99 * ratio]
    chord.forEach((freq, i) => {
      const t = now + i * 0.042
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = this.theme === 'anime' ? 'sawtooth' : 'triangle'
      osc.frequency.setValueAtTime(freq, t)
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(this.theme === 'anime' ? 3200 : 2500, t)
      g.gain.setValueAtTime(0.001, t)
      g.gain.linearRampToValueAtTime(0.11, t + 0.01)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28)
      osc.connect(lp)
      lp.connect(g)
      g.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.3)
    })
  }

  /** Sharp error buzzer when referee registers a foul */
  playFoulBuzzer(): void {
    triggerHaptic([45, 25, 55])
    if (this.muted) return
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    ;[155, 146].forEach((f) => {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      const lp = ctx.createBiquadFilter()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(f, now)
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(980, now)
      g.gain.setValueAtTime(0.001, now)
      g.gain.linearRampToValueAtTime(0.15, now + 0.01)
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25)
      osc.connect(lp)
      lp.connect(g)
      g.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.27)
    })
  }

  /** Party victory fanfare */
  playPantomimeVictory(): void {
    this.playCheckmate(true)
  }
}

export function triggerHaptic(pattern: number | number[]): void {
  if (typeof navigator === 'undefined') return
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern)
    }
  } catch {
    // Unsupported or blocked by browser policy
  }
}

export const sound = new SoundEngine()
