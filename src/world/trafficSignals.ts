import * as THREE from 'three';
import { TamsuiWorldData } from './worldData';

export type SignalPhase = 'green' | 'yellow' | 'red';

interface SignalInstance {
  x: number;
  z: number;
  yaw: number;
  phaseOffset: number;
  redMat: THREE.MeshStandardMaterial;
  yellowMat: THREE.MeshStandardMaterial;
  greenMat: THREE.MeshStandardMaterial;
}

// 41 Real Working Taiwanese Cantilever Traffic Lights (懸臂式台灣紅綠燈 + 綠底行穿線!)
// Globally time-synchronized via Date.now() so ALL multiplayer clients see identical signal lights!
export class TaiwanTrafficSignals {
  public signals: SignalInstance[] = [];
  private group = new THREE.Group();
  private readonly CYCLE_SEC = 32; // 15s green, 3s yellow, 14s red

  constructor(scene: THREE.Scene, world: TamsuiWorldData) {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e5631, roughness: 0.45, metalness: 0.6 });
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5, metalness: 0.4 });
    const crosswalkMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.85 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 });

    const poleGeo = new THREE.CylinderGeometry(0.14, 0.18, 6.8, 8);
    const armGeo = new THREE.CylinderGeometry(0.11, 0.13, 6.2, 8);
    const boxGeo = new THREE.BoxGeometry(1.9, 0.62, 0.36);
    const lensGeo = new THREE.CircleGeometry(0.21, 14);

    world.signals.forEach((s, idx) => {
      if (world.isWater(s.x, s.z)) return;
      const y = world.getElevation(s.x, s.z);

      const redMat = new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xff1a1a, emissiveIntensity: 0 });
      const yellowMat = new THREE.MeshStandardMaterial({ color: 0x422006, emissive: 0xfacc15, emissiveIntensity: 0 });
      const greenMat = new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 0 });

      const g = new THREE.Group();
      g.position.set(s.x, y, s.z);
      g.rotation.y = s.yaw;

      // Taiwanese dark-green cantilever gantry pole on right sidewalk
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(6.2, 3.4, 0);
      const arm = new THREE.Mesh(armGeo, poleMat);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(3.1, 6.4, 0);
      const box = new THREE.Mesh(boxGeo, housingMat);
      box.position.set(1.6, 6.1, 0);

      // Horizontal 3-lens Taiwan signal head (Red - Yellow - Green on both faces)
      for (const face of [-1, 1]) {
        const zOff = face * 0.19;
        const rL = new THREE.Mesh(lensGeo, redMat);
        rL.position.set(1.05, 6.1, zOff);
        if (face < 0) rL.rotation.y = Math.PI;
        const yL = new THREE.Mesh(lensGeo, yellowMat);
        yL.position.set(1.6, 6.1, zOff);
        if (face < 0) yL.rotation.y = Math.PI;
        const gL = new THREE.Mesh(lensGeo, greenMat);
        gL.position.set(2.15, 6.1, zOff);
        if (face < 0) gL.rotation.y = Math.PI;
        g.add(rL, yL, gL);
      }

      // Authentic Taiwan green-backed pedestrian crosswalk (綠底行穿線!)
      const cw = new THREE.Mesh(new THREE.PlaneGeometry(11.0, 3.2), crosswalkMat);
      cw.rotation.x = -Math.PI / 2;
      cw.position.set(0, 0.28, 3.2);
      g.add(pole, arm, box, cw);

      for (let sx = -4.2; sx <= 4.2; sx += 1.4) {
        const st = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 2.7), stripeMat);
        st.rotation.x = -Math.PI / 2;
        st.position.set(sx, 0.30, 3.2);
        g.add(st);
      }

      this.group.add(g);
      this.signals.push({
        x: s.x,
        z: s.z,
        yaw: s.yaw,
        phaseOffset: (idx % 4) * 8,
        redMat,
        yellowMat,
        greenMat,
      });
    });

    scene.add(this.group);
  }

  public getSignalPhase(sig: SignalInstance, nowSec: number): SignalPhase {
    const t = ((nowSec + sig.phaseOffset) % this.CYCLE_SEC + this.CYCLE_SEC) % this.CYCLE_SEC;
    if (t < 15) return 'green';
    if (t < 18) return 'yellow';
    return 'red';
  }

  public update(): void {
    const nowSec = Date.now() * 0.001;
    for (const s of this.signals) {
      const ph = this.getSignalPhase(s, nowSec);
      s.redMat.emissiveIntensity = ph === 'red' ? 4.5 : 0.05;
      s.yellowMat.emissiveIntensity = ph === 'yellow' ? 4.5 : 0.05;
      s.greenMat.emissiveIntensity = ph === 'green' ? 4.5 : 0.05;
    }
  }

  // Query whether an approaching vehicle at (x, z) moving in (fwdX, fwdZ) faces a Red/Yellow light ahead!
  public shouldStopForRed(x: number, z: number, fwdX: number, fwdZ: number): boolean {
    const nowSec = Date.now() * 0.001;
    for (let i = 0; i < this.signals.length; i++) {
      const s = this.signals[i];
      const dx = s.x - x;
      const dz = s.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 22 * 22 || d2 < 4.5 * 4.5) continue;
      const ahead = dx * fwdX + dz * fwdZ;
      if (ahead > 5 && ahead < 19) {
        const ph = this.getSignalPhase(s, nowSec);
        if (ph === 'red' || ph === 'yellow') return true;
      }
    }
    return false;
  }
}
