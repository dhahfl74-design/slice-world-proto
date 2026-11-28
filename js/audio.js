/** All sound is synthesised with Web Audio — no asset downloads. */
export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.45;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 6;
    this.master.connect(comp);
    comp.connect(this.ctx.destination);

    const len = Math.floor(this.ctx.sampleRate * 1.5);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  get t() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.master) this.master.gain.value = this.enabled ? 0.45 : 0;
    return this.enabled;
  }

  noise({ dur = 0.2, gain = 0.2, type = 'bandpass', f0 = 1000, f1 = 1000, Q = 1, delay = 0 }) {
    if (!this.ctx || !this.enabled) return;
    const t0 = this.t + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filt = this.ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.setValueAtTime(f0, t0);
    filt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
    filt.Q.value = Q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.02, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  tone({ freq = 440, freqEnd = null, dur = 0.2, gain = 0.2, type = 'sine', delay = 0, attack = 0.005 }) {
    if (!this.ctx || !this.enabled) return;
    const t0 = this.t + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  slash(power = 1) {
    this.init();
    if (!this.ctx) return;
    this.noise({ dur: 0.16 + power * 0.04, gain: 0.16, f0: 1500, f1: 5200, Q: 1.4 });
    this.tone({ freq: 1900 + power * 500, freqEnd: 900, dur: 0.1, gain: 0.06, type: 'triangle' });
    this.noise({ dur: 0.3, gain: 0.05, type: 'highpass', f0: 3000, f1: 6000, Q: 0.7, delay: 0.02 });
  }

  block() {
    this.init();
    if (!this.ctx) return;
    this.tone({ freq: 320, freqEnd: 160, dur: 0.18, gain: 0.14, type: 'square' });
    this.noise({ dur: 0.12, gain: 0.1, type: 'lowpass', f0: 900, f1: 300, Q: 1 });
  }

  cut(size = 1) {
    this.init();
    if (!this.ctx) return;
    this.tone({ freq: 1400, freqEnd: 300, dur: 0.22, gain: 0.1, type: 'triangle' });
    this.noise({ dur: 0.4, gain: 0.12, type: 'bandpass', f0: 1200, f1: 300, Q: 0.8 });
    if (size > 0.7) {
      this.noise({ dur: 1.1, gain: 0.24, type: 'lowpass', f0: 800, f1: 90, Q: 0.9, delay: 0.12 });
      this.tone({ freq: 90, freqEnd: 40, dur: 0.9, gain: 0.2, type: 'sine', delay: 0.15 });
    }
  }

  /** 검기 발사 — 금속이 공기를 가르는 휘파람 */
  wave(color = 0xffd45e) {
    this.init();
    if (!this.ctx) return;
    this.noise({ dur: 0.55, gain: 0.12, type: 'bandpass', f0: 500, f1: 3400, Q: 1.6 });
    this.tone({ freq: 700, freqEnd: 1500, dur: 0.4, gain: 0.09, type: 'triangle' });
    this.tone({ freq: 1400, freqEnd: 600, dur: 0.5, gain: 0.05, type: 'sine', delay: 0.04 });
  }

  /** 몹에게 맞았을 때 — 낮은 둔탁한 타격 */
  hurt() {
    this.init();
    if (!this.ctx) return;
    this.tone({ freq: 160, freqEnd: 60, dur: 0.35, gain: 0.22, type: 'square' });
    this.noise({ dur: 0.35, gain: 0.18, type: 'lowpass', f0: 1200, f1: 120, Q: 0.8 });
  }

  boom() {
    this.init();
    if (!this.ctx) return;
    this.tone({ freq: 120, freqEnd: 34, dur: 1.4, gain: 0.35, type: 'sine' });
    this.noise({ dur: 1.6, gain: 0.3, type: 'lowpass', f0: 1400, f1: 70, Q: 0.7 });
    this.noise({ dur: 0.5, gain: 0.18, type: 'highpass', f0: 2000, f1: 400, Q: 0.6, delay: 0.05 });
  }

  levelUp() {
    this.init();
    if (!this.ctx) return;
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => this.tone({ freq: f, dur: 0.35, gain: 0.1, type: 'triangle', delay: i * 0.07 }));
    this.noise({ dur: 0.6, gain: 0.08, type: 'highpass', f0: 2500, f1: 6000, Q: 0.6 });
  }

  /** 칼이 살을 베는 소리 — 짧고 둔탁하게 */
  hit(power = 1) {
    this.init();
    if (!this.ctx) return;
    this.noise({ dur: 0.1, gain: 0.1 * power, type: 'bandpass', f0: 900, f1: 2600, Q: 1.1 });
    this.tone({ freq: 320 + power * 120, freqEnd: 160, dur: 0.09, gain: 0.06, type: 'square' });
  }

  /** 치명타 — 금속성으로 쨍 */
  crit() {
    this.init();
    if (!this.ctx) return;
    this.tone({ freq: 1800, freqEnd: 2400, dur: 0.14, gain: 0.09, type: 'triangle' });
    this.tone({ freq: 2600, freqEnd: 1200, dur: 0.2, gain: 0.05, type: 'sine', delay: 0.02 });
    this.noise({ dur: 0.16, gain: 0.11, type: 'highpass', f0: 2600, f1: 5200, Q: 0.8 });
  }

  soul() {
    this.init();
    if (!this.ctx) return;
    this.tone({ freq: 880, freqEnd: 1320, dur: 0.18, gain: 0.07, type: 'sine' });
    this.tone({ freq: 1320, freqEnd: 1760, dur: 0.22, gain: 0.05, type: 'triangle', delay: 0.05 });
  }

  heal() {
    this.init();
    if (!this.ctx) return;
    const notes = [392, 523, 659];
    notes.forEach((f, i) => this.tone({ freq: f, dur: 0.3, gain: 0.07, type: 'sine', delay: i * 0.05 }));
  }

  forge() {
    this.init();
    if (!this.ctx) return;
    this.noise({ dur: 0.18, gain: 0.16, type: 'bandpass', f0: 1800, f1: 3600, Q: 1.6 });
    this.tone({ freq: 2200, freqEnd: 1400, dur: 0.22, gain: 0.08, type: 'triangle' });
    this.tone({ freq: 660, freqEnd: 990, dur: 0.3, gain: 0.06, type: 'sine', delay: 0.08 });
  }

  spin() {
    this.init();
    if (!this.ctx) return;
    this.noise({ dur: 0.55, gain: 0.16, type: 'bandpass', f0: 600, f1: 4200, Q: 1.2 });
    this.tone({ freq: 300, freqEnd: 900, dur: 0.45, gain: 0.08, type: 'triangle' });
  }

  /** 차지 시작 — 낮게 웅웅거리며 검에 기가 모인다 */
  chargeStart(power = 1) {
    this.init();
    if (!this.ctx) return;
    this.tone({ freq: 150 + power * 20, freqEnd: 420, dur: 0.4, gain: 0.055, type: 'sawtooth', attack: 0.05 });
    this.noise({ dur: 0.4, gain: 0.05, type: 'bandpass', f0: 260, f1: 1700, Q: 2.2 });
  }

  /** 차지 단계 상승 — 짧은 금속음으로 단계가 올라간 것을 알린다 */
  chargeStep(stage = 1) {
    this.init();
    if (!this.ctx) return;
    const f = 520 + stage * 220;
    this.tone({ freq: f, freqEnd: f * 1.5, dur: 0.16, gain: 0.07, type: 'triangle' });
    this.tone({ freq: f * 2, dur: 0.12, gain: 0.03, type: 'sine', delay: 0.02 });
    this.noise({ dur: 0.18, gain: 0.05, type: 'highpass', f0: 2600, f1: 6200, Q: 0.8 });
  }

  /** 발사 — 차지한 만큼 크게 가른다 */
  chargeRelease(stage = 1) {
    this.init();
    if (!this.ctx) return;
    const k = 0.5 + stage * 0.35;
    this.tone({ freq: 1600, freqEnd: 240, dur: 0.42, gain: 0.1 * k, type: 'triangle' });
    this.noise({ dur: 0.5, gain: 0.14 * k, type: 'bandpass', f0: 500, f1: 5200, Q: 1.2 });
    if (stage >= 3) {
      this.tone({ freq: 100, freqEnd: 40, dur: 0.9, gain: 0.22, type: 'sine', delay: 0.05 });
      this.noise({ dur: 1.0, gain: 0.2, type: 'lowpass', f0: 1200, f1: 90, Q: 0.8, delay: 0.08 });
    }
  }

  dash() {
    this.init();
    if (!this.ctx) return;
    this.noise({ dur: 0.32, gain: 0.18, type: 'highpass', f0: 1200, f1: 5200, Q: 0.9 });
    this.tone({ freq: 900, freqEnd: 2200, dur: 0.28, gain: 0.09, type: 'triangle' });
  }

  death() {
    this.init();
    if (!this.ctx) return;
    this.tone({ freq: 220, freqEnd: 55, dur: 1.6, gain: 0.28, type: 'sawtooth' });
    this.noise({ dur: 1.4, gain: 0.16, type: 'lowpass', f0: 900, f1: 80, Q: 0.7 });
  }

  tick() {
    this.init();
    this.tone({ freq: 880, dur: 0.06, gain: 0.05, type: 'sine' });
  }

  start() {
    this.init();
    this.resume();
    this.tone({ freq: 220, freqEnd: 660, dur: 0.5, gain: 0.12, type: 'triangle' });
    this.noise({ dur: 0.5, gain: 0.09, type: 'bandpass', f0: 600, f1: 3000, Q: 1 });
  }
}
