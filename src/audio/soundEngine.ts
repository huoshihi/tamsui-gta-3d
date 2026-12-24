import { getVehicleSpec } from '../config/vehicles';
import { VehicleId } from '../types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engOsc1: OscillatorNode | null = null;
  private engOsc2: OscillatorNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private engGain: GainNode | null = null;

  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;

  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;

  public muted = false;

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0.28;
    master.connect(ctx.destination);
    this.masterGain = master;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    const eg = ctx.createGain();
    eg.gain.value = 0;

    const o1 = ctx.createOscillator();
    o1.type = 'sawtooth';
    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o1.connect(filter);
    o2.connect(filter);
    filter.connect(eg);
    eg.connect(master);
    o1.start();
    o2.start();
    this.engOsc1 = o1;
    this.engOsc2 = o2;
    this.engFilter = filter;
    this.engGain = eg;

    const so = ctx.createOscillator();
    so.type = 'triangle';
    const sg = ctx.createGain();
    sg.gain.value = 0;
    so.connect(sg);
    sg.connect(master);
    so.start();
    this.sirenOsc = so;
    this.sirenGain = sg;

    const h1 = ctx.createOscillator();
    const h2 = ctx.createOscillator();
    h1.type = 'sawtooth';
    h2.type = 'sawtooth';
    h1.frequency.value = 415;
    h2.frequency.value = 523;
    const hg = ctx.createGain();
    hg.gain.value = 0;
    const hf = ctx.createBiquadFilter();
    hf.type = 'lowpass';
    hf.frequency.value = 1500;
    h1.connect(hf);
    h2.connect(hf);
    hf.connect(hg);
    hg.connect(master);
    h1.start();
    h2.start();
    this.hornOsc1 = h1;
    this.hornOsc2 = h2;
    this.hornGain = hg;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.28, this.ctx.currentTime, 0.05);
    }
  }

  public update(
    vehicleId: VehicleId,
    speedKmh: number,
    onFoot: boolean,
    boosting: boolean,
    sirenActive: boolean,
    hornActive: boolean,
    timeSec: number
  ): void {
    if (!this.ctx || !this.engOsc1 || !this.engOsc2 || !this.engGain || !this.engFilter) return;
    const t = this.ctx.currentTime;

    if (onFoot) {
      this.engGain.gain.setTargetAtTime(0, t, 0.08);
    } else {
      const spec = getVehicleSpec(vehicleId);
      const frac = Math.min(1.2, Math.abs(speedKmh) / Math.max(40, spec.maxSpeedKmh));

      let baseHz = 56, spanHz = 165, mult2 = 2.0;
      if (spec.engineType === 'lambo-v12') { baseHz = 92; spanHz = 320; mult2 = 1.5; }
      else if (spec.engineType === 'ferrari-v8') { baseHz = 82; spanHz = 285; mult2 = 1.5; }
      else if (spec.engineType === 'gtr-v6') { baseHz = 68; spanHz = 225; mult2 = 1.5; }
      else if (spec.engineType === 'suv-v8') { baseHz = 48; spanHz = 155; mult2 = 2.0; }
      else if (spec.engineType === 'diesel-truck') { baseHz = 38; spanHz = 85; mult2 = 2.0; }
      else if (spec.engineType === 'moto-i4') { baseHz = 95; spanHz = 310; mult2 = 2.0; }

      const gears = Math.max(1, spec.gears);
      const gearFrac = (frac * gears) % 1;
      const rpm = Math.min(1.18, frac * 0.45 + gearFrac * 0.65 + (boosting ? 0.2 : 0));
      const freq = baseHz + rpm * spanHz;

      this.engOsc1.frequency.setTargetAtTime(freq, t, 0.04);
      this.engOsc2.frequency.setTargetAtTime(freq * mult2, t, 0.04);
      this.engFilter.frequency.setTargetAtTime(240 + rpm * 1400, t, 0.05);
      this.engGain.gain.setTargetAtTime(0.11 + rpm * 0.14, t, 0.06);
    }

    if (this.sirenOsc && this.sirenGain) {
      if (sirenActive) {
        this.sirenOsc.frequency.setTargetAtTime(660 + Math.sin(timeSec * 5.2) * 260, t, 0.03);
        this.sirenGain.gain.setTargetAtTime(0.11, t, 0.05);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, t, 0.06);
      }
    }

    if (this.hornGain && this.hornOsc1 && this.hornOsc2) {
      const deep = vehicleId === 'mazda-titan' || vehicleId === 'toyota-hilux';
      this.hornOsc1.frequency.setTargetAtTime(deep ? 190 : 415, t, 0.02);
      this.hornOsc2.frequency.setTargetAtTime(deep ? 240 : 523, t, 0.02);
      this.hornGain.gain.setTargetAtTime(hornActive && !onFoot ? 0.18 : 0, t, 0.02);
    }
  }

  public playCrash(intensity = 1): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.24);
    g.gain.setValueAtTime(Math.min(0.45, 0.16 * intensity), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.28);
  }

  public playGunshot(isRpg = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isRpg ? 'sawtooth' : 'square';
    osc.frequency.setValueAtTime(isRpg ? 180 : 460, t);
    osc.frequency.exponentialRampToValueAtTime(isRpg ? 32 : 55, t + (isRpg ? 0.38 : 0.09));
    g.gain.setValueAtTime(isRpg ? 0.42 : 0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (isRpg ? 0.4 : 0.1));
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + (isRpg ? 0.42 : 0.12));
  }

  public playExplosion(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const bufferSize = this.ctx.sampleRate * 0.65;
    const buf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(480, t);
    flt.frequency.exponentialRampToValueAtTime(65, t + 0.6);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.65, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.64);
    noise.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    noise.start(t);
  }
}
