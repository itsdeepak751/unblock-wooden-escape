/**
 * AudioManager — original synthesized sound effects via WebAudio.
 * No audio files, no licensing concerns, works offline.
 */

export class AudioManager {
  constructor({ enabled = true, volume = 0.65 } = {}) {
    this.enabled = enabled;
    this.volume = volume;
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.unlocked = false;
  }

  configure({ enabled, volume }) {
    if (typeof enabled === 'boolean') this.enabled = enabled;
    if (Number.isFinite(volume)) this.volume = Math.max(0, Math.min(1, volume));
    if (this.master) {
      this.master.gain.setTargetAtTime(this.enabled ? this.volume * 0.9 : 0, this.ctx.currentTime, 0.02);
    }
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? this.volume * 0.9 : 0;
      this.master.connect(this.ctx.destination);
      this.noiseBuffer = this.makeNoise();
      this.unlocked = true;
    } catch {
      this.ctx = null;
    }
  }

  makeNoise() {
    const length = Math.floor(this.ctx.sampleRate * 0.4);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  play(name) {
    if (!this.enabled || this.volume <= 0) return;
    this.init();
    if (!this.ctx) return;
    const fn = {
      click: () => this.click(),
      move: () => this.woodSlide(),
      bump: () => this.bump(),
      undo: () => this.undo(),
      win: () => this.win(),
      star: () => this.star(),
      unlock: () => this.unlockSound(),
      error: () => this.error(),
      select: () => this.select(),
    }[name];
    try { fn?.(); } catch { /* audio is optional */ }
  }

  tone({ freq = 440, endFreq = freq, type = 'sine', duration = 0.15, gain = 0.2, delay = 0 }) {
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  noise({ duration = 0.12, gain = 0.15, filter = 800, type = 'lowpass', delay = 0 }) {
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(filter, t0);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + duration + 0.02);
  }

  click() {
    this.noise({ duration: 0.035, gain: 0.1, filter: 2400, type: 'highpass' });
    this.tone({ freq: 720, endFreq: 540, duration: 0.05, gain: 0.055, type: 'triangle' });
  }

  select() {
    this.tone({ freq: 440, endFreq: 520, duration: 0.06, gain: 0.05, type: 'sine' });
  }

  woodSlide() {
    this.noise({ duration: 0.16, gain: 0.2, filter: 950, type: 'lowpass' });
    this.tone({ freq: 150, endFreq: 92, duration: 0.18, gain: 0.16, type: 'sine' });
    this.tone({ freq: 310, endFreq: 260, duration: 0.07, gain: 0.04, type: 'triangle', delay: 0.02 });
  }

  bump() {
    this.tone({ freq: 90, endFreq: 55, duration: 0.14, gain: 0.22, type: 'sine' });
    this.noise({ duration: 0.06, gain: 0.1, filter: 500, type: 'lowpass' });
  }

  undo() {
    this.tone({ freq: 420, endFreq: 280, duration: 0.12, gain: 0.1, type: 'triangle' });
    this.noise({ duration: 0.08, gain: 0.06, filter: 1100, type: 'bandpass' });
  }

  star() {
    this.tone({ freq: 1050, endFreq: 1400, duration: 0.22, gain: 0.08, type: 'sine' });
    this.tone({ freq: 1568, endFreq: 1800, duration: 0.16, gain: 0.05, type: 'sine', delay: 0.05 });
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.tone({ freq, duration: 0.5, gain: 0.12, type: 'triangle', delay: i * 0.11 });
    });
    this.tone({ freq: 130.81, endFreq: 130.81, duration: 0.7, gain: 0.09, type: 'sine', delay: 0.04 });
    this.noise({ duration: 0.3, gain: 0.05, filter: 3000, type: 'highpass', delay: 0.2 });
  }

  unlockSound() {
    this.tone({ freq: 587.33, duration: 0.16, gain: 0.08, type: 'sine' });
    this.tone({ freq: 880, duration: 0.32, gain: 0.08, type: 'sine', delay: 0.12 });
  }

  error() {
    this.tone({ freq: 180, endFreq: 140, duration: 0.1, gain: 0.08, type: 'square' });
  }

  tapFeedback() {
    if (navigator.vibrate) navigator.vibrate(8);
  }
}
