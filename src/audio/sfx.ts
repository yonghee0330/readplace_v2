// 효과음(Web Audio 합성): 페이지 넘김(노이즈 버스트 + 하이패스 스윕), 눈인사(부드러운 종소리), 버튼(작은 똑).
// 서점 소리가 켜져 있을 때만 난다.
import { whiteNoise, type Ambience } from './ambience';

export type SfxName = 'page' | 'nod' | 'tap' | 'meow' | 'jingle' | 'bell' | 'pour' | 'sip' | 'clink' | 'step';

export class Sfx {
  private noise: AudioBuffer | null = null;

  constructor(private amb: Ambience) {}

  play(name: SfxName): void {
    const ctx = this.amb.ctx, bus = this.amb.sfxBus;
    if (!ctx || !bus || !this.amb.enabled || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.01;
    if (name === 'page') this.page(ctx, bus, t);
    else if (name === 'nod') this.chime(ctx, bus, t);
    else if (name === 'meow') this.meow(ctx, bus, t);
    else if (name === 'jingle') this.jingle(ctx, bus, t);
    else if (name === 'bell') this.bell(ctx, bus, t);
    else if (name === 'pour') this.pour(ctx, bus, t);
    else if (name === 'sip') this.sip(ctx, bus, t);
    else if (name === 'clink') this.clink(ctx, bus, t);
    else if (name === 'step') this.step(ctx, bus, t);
    else this.tap(ctx, bus, t);
  }

  /** 종이가 스치는 소리: 짧은 노이즈 두 번 + 하이패스가 위로 쓸려 올라감 */
  private page(ctx: AudioContext, out: AudioNode, t: number): void {
    this.noise ??= whiteNoise(ctx, 1);
    for (const [dt, len, gain] of [[0, 0.22, 0.3], [0.16, 0.14, 0.18]] as const) {
      const s = ctx.createBufferSource();
      s.buffer = this.noise;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.Q.value = 0.7;
      hp.frequency.setValueAtTime(700, t + dt);
      hp.frequency.exponentialRampToValueAtTime(5200, t + dt + len);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + dt);
      g.gain.exponentialRampToValueAtTime(gain, t + dt + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dt + len);
      s.connect(hp).connect(g).connect(out);
      s.start(t + dt, Math.random() * 0.7);
      s.stop(t + dt + len + 0.02);
    }
  }

  /** 눈인사: 5도 위로 이어지는 맑은 두 음 */
  private chime(ctx: AudioContext, out: AudioNode, t: number): void {
    for (const [dt, f] of [[0, 784], [0.12, 1175]] as const) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + dt);
      g.gain.exponentialRampToValueAtTime(0.09, t + dt + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 1.1);
      o.connect(g).connect(out);
      o.start(t + dt);
      o.stop(t + dt + 1.2);
    }
  }

  /** 눈사람 인사: 방울 소리처럼 짤랑이는 밝은 아르페지오 */
  private jingle(ctx: AudioContext, out: AudioNode, t: number): void {
    const notes = [1319, 1568, 2093, 1568, 2637];
    notes.forEach((f, i) => {
      const dt = i * 0.09;
      for (const [mul, type, gain] of [[1, 'triangle', 0.07], [2.76, 'sine', 0.018]] as const) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = f * mul;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t + dt);
        g.gain.exponentialRampToValueAtTime(gain, t + dt + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.5);
        o.connect(g).connect(out);
        o.start(t + dt);
        o.stop(t + dt + 0.55);
      }
    });
    // 짤랑(고역 노이즈 버스트)
    this.noise ??= whiteNoise(ctx, 1);
    for (const dt of [0, 0.18, 0.36]) {
      const s = ctx.createBufferSource();
      s.buffer = this.noise;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6500;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + dt);
      g.gain.exponentialRampToValueAtTime(0.05, t + dt + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.16);
      s.connect(hp).connect(g).connect(out);
      s.start(t + dt, Math.random() * 0.7);
      s.stop(t + dt + 0.2);
    }
  }

  /** 고양이 야옹: 톱니파를 대역통과로 깎고 음높이를 올렸다 내린다 */
  private meow(ctx: AudioContext, out: AudioNode, t: number): void {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(880, t + 0.16);
    o.frequency.exponentialRampToValueAtTime(560, t + 0.52);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 3.2;
    bp.frequency.setValueAtTime(900, t);
    bp.frequency.exponentialRampToValueAtTime(1900, t + 0.18);
    bp.frequency.exponentialRampToValueAtTime(1100, t + 0.52);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.1, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.56);
    o.connect(bp).connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.6);
  }

  /** 문에 달린 작은 종: 두 번 흔들리는 맑은 금속음 */
  private bell(ctx: AudioContext, out: AudioNode, t: number): void {
    for (const [dt, vol] of [[0, 0.05], [0.19, 0.035], [0.41, 0.02]] as const) {
      for (const [f, k] of [[1661, 1], [2489, 0.5], [4186, 0.22]] as const) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.004);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t + dt);
        g.gain.exponentialRampToValueAtTime(vol * k, t + dt + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 1.5);
        o.connect(g).connect(out);
        o.start(t + dt);
        o.stop(t + dt + 1.6);
      }
    }
  }

  /** 핸드드립: 가는 물줄기(대역 노이즈)와 서버에 똑똑 떨어지는 방울 */
  private pour(ctx: AudioContext, out: AudioNode, t: number): void {
    this.noise ??= whiteNoise(ctx, 1);
    const dur = 3.0;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(2400, t);
    bp.frequency.linearRampToValueAtTime(1500, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.055, t + 0.25);
    g.gain.setValueAtTime(0.055, t + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.72);
    s.connect(bp).connect(g).connect(out);
    s.start(t);
    s.stop(t + dur);
    for (let i = 0; i < 16; i++) {
      const dt = 0.5 + i * 0.16 + Math.random() * 0.06;
      const o = ctx.createOscillator();
      o.type = 'sine';
      const f = 520 + Math.random() * 520;
      o.frequency.setValueAtTime(f, t + dt);
      o.frequency.exponentialRampToValueAtTime(f * 1.7, t + dt + 0.05);
      const dg = ctx.createGain();
      dg.gain.setValueAtTime(0.0001, t + dt);
      dg.gain.exponentialRampToValueAtTime(0.03, t + dt + 0.006);
      dg.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.09);
      o.connect(dg).connect(out);
      o.start(t + dt);
      o.stop(t + dt + 0.1);
    }
  }

  /** 한 모금: 조용히 후루룩, 그리고 잔을 받침에 내려놓는 소리 */
  private sip(ctx: AudioContext, out: AudioNode, t: number): void {
    this.noise ??= whiteNoise(ctx, 1);
    const t0 = t + 1.5;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(900, t0);
    bp.frequency.exponentialRampToValueAtTime(2600, t0 + 0.42);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.035, t0 + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.46);
    s.connect(bp).connect(g).connect(out);
    s.start(t0, Math.random() * 0.5);
    s.stop(t0 + 0.5);
  }

  /** 도자기 잔이 받침에 닿는 소리 */
  private clink(ctx: AudioContext, out: AudioNode, t: number): void {
    for (const [dt, f, vol] of [[0, 2217, 0.05], [0.012, 3520, 0.03], [0.09, 2093, 0.022]] as const) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + dt);
      g.gain.exponentialRampToValueAtTime(vol, t + dt + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.28);
      o.connect(g).connect(out);
      o.start(t + dt);
      o.stop(t + dt + 0.3);
    }
  }

  /** 마루를 딛는 발소리: 낮고 짧게 */
  private step(ctx: AudioContext, out: AudioNode, t: number): void {
    this.noise ??= whiteNoise(ctx, 1);
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380 + Math.random() * 120;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    s.connect(lp).connect(g).connect(out);
    s.start(t, Math.random() * 0.8);
    s.stop(t + 0.1);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(85, t + 0.07);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(0.028, t + 0.005);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(og).connect(out);
    o.start(t);
    o.stop(t + 0.1);
  }

  /** 버튼: 나무를 살짝 두드린 듯한 짧은 소리 */
  private tap(ctx: AudioContext, out: AudioNode, t: number): void {
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(260, t + 0.05);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.1);
  }
}
