// A shared noise source feeds the sustained sounds and short impacts. Glass
// and metal use independent, damped resonances so they ring for a moment.
export class GameAudio {
  constructor() {
    this.enabled = false
    this.context = null
    this.racing = false
  }

  sync(enabled) {
    if (enabled && !this.context) {
      if (!globalThis.AudioContext) return false
      try {
        this.setup()
      } catch {
        // An unavailable audio device must not block the run.
        this.dispose()
        return false
      }
    }
    if (!this.context) return false
    const ctx = this.context
    this.enabled = enabled
    if (enabled && ctx.state !== 'running') ctx.resume().catch(() => {})
    this.master.gain.setTargetAtTime(enabled ? 0.65 : 0, ctx.currentTime, 0.008)
    if (!enabled) this.update(null)
    this.setMusic(this.racing)
    return enabled
  }

  // Streaming keeps the full stereo recording out of phone memory.
  setMusic(racing) {
    this.racing = racing
    if (!racing || !this.enabled) {
      this.music?.pause()
      return
    }
    if (!this.music) {
      this.music = new Audio('/through-the-boughs.mp3')
      this.music.loop = true
      const gain = this.context.createGain()
      gain.gain.value = 0.34
      this.context.createMediaElementSource(this.music).connect(gain).connect(this.master)
    }
    if (this.music.paused) this.music.play().catch(() => {})
  }

  setup() {
    const ctx = (this.context = new AudioContext())
    this.master = ctx.createGain()
    this.master.gain.value = 0
    this.master.connect(ctx.destination)

    this.noise = ctx.createBuffer(1, 3 * ctx.sampleRate, ctx.sampleRate)
    const samples = this.noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

    this.roll = this.bed('bandpass', 1.4)
    this.wind = this.bed('lowpass', -1)
  }

  bed(type, q) {
    const ctx = this.context
    const source = ctx.createBufferSource()
    source.buffer = this.noise
    source.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.Q.value = q
    const volume = ctx.createGain()
    volume.gain.value = 0
    source.connect(filter).connect(volume).connect(this.master)
    source.start(0, Math.random())
    return { source, level: volume.gain, frequency: filter.frequency }
  }

  update(race) {
    const riding = this.enabled && race?.phase === 'race'
    const falling = this.enabled && race?.phase === 'fall'
    if (!this.context || (!riding && !falling && !this.active)) return
    const time = this.context.currentTime
    const speed = riding ? Math.min(1.3, race.speed / 13) : 0
    const grounded = riding && !race.air
    // A slight unevenness in the rolling contact follows the actual rotation.
    const texture = grounded ? 0.86 + 0.14 * Math.sin(race.roll) + 0.08 * Math.sin(race.roll * 3.1) : 0
    const rush = falling ? 0.7 + race.age / race.tumble.flight : speed * (race?.air ? 1.35 : 0.8)
    this.roll.frequency.setTargetAtTime(155 + speed * 270, time, 0.05)
    this.roll.level.setTargetAtTime(texture * speed * 0.19, time, 0.02)
    this.wind.frequency.setTargetAtTime(260 + rush * 530, time, 0.08)
    this.wind.level.setTargetAtTime(0.12 * rush * rush, time, 0.045)
    this.active = riding || falling
  }

  // A short swept sine, or a band of noise with the same pitch envelope.
  burst(start, hz, endHz, length, peak, hiss = false) {
    const ctx = this.context
    const source = hiss ? ctx.createBufferSource() : ctx.createOscillator()
    const gain = ctx.createGain()
    let voice = source
    if (hiss) {
      source.buffer = this.noise
      voice = ctx.createBiquadFilter()
      voice.type = 'bandpass'
      voice.Q.value = 0.9
      source.connect(voice)
    }
    voice.frequency.setValueAtTime(hz, start)
    voice.frequency.exponentialRampToValueAtTime(endHz, start + length * 0.68)
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(peak, start + (hiss ? 0.009 : 0.002))
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
    voice.connect(gain).connect(this.master)
    if (hiss) source.start(start, Math.random())
    else source.start(start)
    source.stop(start + length)
  }

  play(eventName) {
    if (!this.enabled) return
    const now = this.context.currentTime
    switch (eventName) {
      case 'click':
        this.burst(now, 940, 480, 0.045, 0.085)
        break
      case 'drop':
      case 'jump':
      case 'finish':
        this.burst(now, 480, 1700, 0.33, 0.27, true)
        break
      case 'land':
      case 'race':
        this.burst(now, 255, 78, 0.15, 0.19)
        this.burst(now, 1240, 890, 0.086, 0.055)
        this.burst(now, 2550, 450, 0.12, 0.16, true)
        break
      case 'hit':
        this.burst(now, 180, 58, 0.25, 0.29)
        this.burst(now, 1340, 260, 0.24, 0.43, true)
        break
      case 'crack': {
        const pitch = 1 + Math.random() * 0.3
        this.burst(now, 4800, 960, 0.079, 0.19, true)
        this.burst(now, 1810 * pitch, 1760 * pitch, 0.085, 0.048)
        this.burst(now + 0.032, 3300 * pitch, 3100 * pitch, 0.13, 0.022)
        break
      }
      case 'break':
        this.burst(now, 320, 73, 0.19, 0.29)
        this.burst(now, 5800, 2100, 0.32, 0.64, true)
        // Fragments rattle against the floor, thinning out after impact.
        for (let i = 0; i < 22; i++) {
          const f = i / 22
          const hz = 1460 + Math.random() * 4950
          const start = now + f * f * 0.59
          this.burst(start, hz, hz * 0.994, 0.09 + Math.random() * 0.21, 0.083 * (1 - f))
        }
        break
      case 'checkpoint':
      case 'shortcut':
      case 'won': {
        const end = eventName === 'won'
        const hz = end ? 1080 : eventName === 'shortcut' ? 1700 : 1350
        const decay = end ? 0.85 : 0.45
        this.burst(now, hz, hz, decay, 0.09)
        this.burst(now, hz * 1.007, hz * 1.007, decay * 0.87, 0.052)
        this.burst(now, hz * 2.63, hz * 2.63, decay * 0.43, 0.028)
        break
      }
    }
  }

  dispose() {
    this.enabled = false
    this.music?.pause()
    this.music = null
    this.active = false
    this.roll?.source.stop()
    this.wind?.source.stop()
    this.context?.close().catch(() => {})
    this.context = this.roll = this.wind = this.master = this.noise = null
  }
}
