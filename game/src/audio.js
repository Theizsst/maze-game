// Wicklight sound: every noise is synthesised live, no audio files.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.ambientNodes = [];
  }

  wake() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.startNightPad();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  // Two detuned triangles through a slow filter: hedge wind, barely there.
  startNightPad() {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    filter.connect(gain).connect(this.master);
    for (const freq of [110, 164.8, 220.5]) {
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
      this.ambientNodes.push(osc);
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 160;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
    this.ambientNodes.push(lfo);
  }

  tone(freq, dur, type = "sine", vol = 0.2, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, vol = 0.15, freq = 900, delay = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  step() { this.noise(0.05, 0.035, 500 + Math.random() * 250); }
  bump() { this.tone(90, 0.09, "sine", 0.12, 55); }
  chalk() { this.noise(0.12, 0.08, 2400); }
  dash() { this.noise(0.22, 0.1, 1300); this.tone(320, 0.2, "sine", 0.05, 640); }
  pulse() { this.tone(520, 0.5, "sine", 0.14, 1040); this.tone(780, 0.45, "sine", 0.07, 1560, 0.05); }
  shard(count) {
    const base = 660 * Math.pow(1.122, count);
    this.tone(base, 0.35, "sine", 0.2);
    this.tone(base * 1.5, 0.4, "sine", 0.14, null, 0.07);
    this.tone(base * 2, 0.5, "triangle", 0.1, null, 0.14);
  }
  gateOpen() {
    for (const [i, f] of [392, 494, 587, 784].entries()) {
      this.tone(f, 0.8, "triangle", 0.16, null, i * 0.11);
    }
    this.noise(0.7, 0.05, 700);
  }
  hurt() { this.tone(220, 0.3, "sawtooth", 0.14, 70); this.noise(0.2, 0.12, 300); }
  sentryNear() { this.tone(1180, 0.16, "sine", 0.035, 990); }
  win() {
    for (const [i, f] of [523, 659, 784, 1047, 1319].entries()) {
      this.tone(f, 0.7, "triangle", 0.17, null, i * 0.13);
    }
  }
  lose() {
    for (const [i, f] of [392, 330, 262, 196].entries()) {
      this.tone(f, 0.6, "triangle", 0.15, null, i * 0.17);
    }
  }
}
