// Procedural WebAudio: footsteps on stone, rising splash as the flood closes in,
// a brass key chime, a gate creak, and a finish arpeggio. No audio files, no network.
export class SoundEngine {
  constructor() {
    this.context = null;
    this.master = null;
    this.splashGain = null;
    this.muted = false;
  }

  ensureStarted() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.context = new AudioCtor();
    this.master = this.context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.context.destination);
    this.startSplashLoop();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  // Filtered noise loop whose volume tracks how close the water is.
  startSplashLoop() {
    const ctx = this.context;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.2;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 720;
    filter.Q.value = 0.6;
    this.splashGain = ctx.createGain();
    this.splashGain.gain.value = 0;
    source.connect(filter).connect(this.splashGain).connect(this.master);
    source.start();
  }

  setFloodProximity(gapCells) {
    if (!this.splashGain) return;
    const closeness = Math.max(0, Math.min(1, (14 - gapCells) / 14));
    this.splashGain.gain.setTargetAtTime(closeness * 0.34, this.context.currentTime, 0.25);
  }

  tone(frequency, seconds, type = 'sine', volume = 0.16, slideTo = null, delay = 0) {
    if (!this.context) return;
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  }

  step() { this.tone(180 + Math.random() * 40, 0.06, 'triangle', 0.05); }
  bump() { this.tone(95, 0.09, 'square', 0.06); }
  chalk() { this.tone(1400, 0.08, 'sawtooth', 0.025, 900); }
  plank() { this.tone(240, 0.14, 'triangle', 0.14, 150); this.tone(120, 0.18, 'sine', 0.12, 80, 0.03); }
  key() { this.tone(1180, 0.16, 'sine', 0.14); this.tone(1760, 0.24, 'sine', 0.12, null, 0.09); }
  gate() { this.tone(140, 0.55, 'sawtooth', 0.07, 320); this.tone(523, 0.3, 'triangle', 0.1, null, 0.35); }
  compass() { this.tone(880, 0.18, 'sine', 0.1, 1320); }
  tideBell() { this.tone(784, 0.6, 'sine', 0.16); this.tone(587, 0.7, 'sine', 0.13, null, 0.16); this.tone(392, 0.8, 'triangle', 0.1, null, 0.34); }
  hurt() { this.tone(320, 0.4, 'sawtooth', 0.14, 90); }
  shard() { this.tone(1568, 0.16, 'sine', 0.13); this.tone(2093, 0.22, 'sine', 0.11, null, 0.07); }
  oil() { this.tone(660, 0.14, 'triangle', 0.11, 990); }
  spot() { this.tone(740, 0.12, 'square', 0.07, 988); }
  bell() { this.tone(1175, 0.5, 'sine', 0.16); this.tone(1760, 0.42, 'sine', 0.09, null, 0.02); this.tone(1175, 0.5, 'sine', 0.13, null, 0.28); }
  floorClear() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.13, null, i * 0.11)); }
  finish() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.42, 'triangle', 0.14, null, i * 0.13)); }
}
