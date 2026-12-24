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

    // Engine synth (dual oscillator through lowpass filter)
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    const eg = ctx.createGain();
    eg.gain.value = 0.0;

    const o1 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.value = 55;
    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = 110;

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

    // Police wail siren
    const so = ctx.createOscillator();
    so.type = 'triangle';
    so.frequency.value = 680;
    const sg = ctx.createGain();
    sg.gain.value = 0;
    so.connect(sg);
    sg.connect(master);
    so.start();
    this.sirenOsc = so;
    this.sirenGain = sg;

    // Dual-tone real automotive horn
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
    hf.frequency.value = 1600;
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

      let baseHz = 56;
      let spanHz = 165;
      let mult2 = 2.0;
      if (spec.engineType === 'ferrari-v8') {
        baseHz = 82;
        spanHz = 290;
        mult2 = 1.5;
      } else if (spec.engineType === 'gtr-v6') {
        baseHz = 68;
        spanHz = 225;
        mult2 = 1.5;
      } else if (spec.engineType === 'diesel-bus' || spec.engineType === 'boat-diesel') {
        baseHz = 36;
        spanHz = 72;
        mult2 = 2.0;
      } else if (spec.engineType === 'cub-single') {
        baseHz = 48;
        spanHz = 130;
        mult2 = 2.0;
      } else if (spec.engineType === 'scooter-cvt') {
        baseHz = 95;
        spanHz = 140;
        mult2 = 2.0;
      } else if (spec.engineType === 'heli-turbine') {
        baseHz = 24;
        spanHz = 14;
        mult2 = 3.0;
      }

      // Simulate realistic gear sawtooth RPM drop
      const gears = Math.max(1, spec.gears);
      const gearFrac = gears > 1 ? (frac * gears) % 1 : frac;
      const rpm = Math.min(1.15, frac * 0.45 + gearFrac * 0.65 + (boosting ? 0.18 : 0));
      const freq = baseHz + rpm * spanHz;

      this.engOsc1.frequency.setTargetAtTime(freq, t, 0.04);
      this.engOsc2.frequency.setTargetAtTime(freq * mult2, t, 0.04);
      this.engFilter.frequency.setTargetAtTime(220 + rpm * 1200, t, 0.05);
      this.engGain.gain.setTargetAtTime(0.11 + rpm * 0.14, t, 0.06);
    }

    // Taiwan Police wailing siren
    if (this.sirenOsc && this.sirenGain) {
      if (sirenActive) {
        const wail = 660 + Math.sin(timeSec * 5.2) * 260;
        this.sirenOsc.frequency.setTargetAtTime(wail, t, 0.03);
        this.sirenGain.gain.setTargetAtTime(0.12, t, 0.05);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, t, 0.06);
      }
    }

    // Horn (deeper air horn for bus/ferry!)
    if (this.hornGain && this.hornOsc1 && this.hornOsc2) {
      const isDeep = vehicleId === 'tamsui-bus-r26' || vehicleId === 'tamsui-ferry';
      this.hornOsc1.frequency.setTargetAtTime(isDeep ? 175 : 415, t, 0.02);
      this.hornOsc2.frequency.setTargetAtTime(isDeep ? 220 : 523, t, 0.02);
      this.hornGain.gain.setTargetAtTime(hornActive && !onFoot ? 0.18 : 0, t, 0.02);
    }
  }

  public playCrash(intensity = 1): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.24);
    g.gain.setValueAtTime(Math.min(0.45, 0.16 * intensity), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.28);
  }
}
