import * as THREE from 'three';
import { AnimatedHumanInstance, glbRegistry } from '../models/glbRegistry';
import { WorldWalkway } from '../types';
import { TamsuiWorldData } from '../world/worldData';

export interface PedestrianNpc {
  id: number;
  human: AnimatedHumanInstance;
  walkway: WorldWalkway;
  segIdx: number;
  dir: 1 | -1;
  segT: number;
  position: THREE.Vector3;
  yaw: number;
  baseSpeed: number;
  panicked: number;
  fleeX: number;
  fleeZ: number;
  cooldown: number;
}

// 100% REAL RIGGED 3D ANIMATED HUMANS (Mixamo Soldier & CesiumMan skeletal walk/run!)
export class PedestrianSystem {
  public peds: PedestrianNpc[] = [];
  private scene: THREE.Scene;
  private world: TamsuiWorldData;
  private readonly MAX_PEDS = 20;
  private nextId = 1;

  constructor(scene: THREE.Scene, world: TamsuiWorldData) {
    this.scene = scene;
    this.world = world;
  }

  public initAround(playerPos: THREE.Vector3): void {
    for (let i = 0; i < this.MAX_PEDS; i++) {
      const w = this.pickWalkwayNear(playerPos, i < 12 ? 10 : 60, i < 12 ? 75 : 165);
      if (w) this.spawnPed(w, i);
    }
  }

  public reclusterAround(playerPos: THREE.Vector3): void {
    this.peds.forEach((p, idx) => {
      const w = this.pickWalkwayNear(playerPos, idx < 12 ? 10 : 60, idx < 12 ? 75 : 165);
      if (!w) return;
      p.walkway = w;
      p.segIdx = 0;
      p.segT = Math.random();
      p.dir = 1;
      p.panicked = 0;
      p.position.set(w.p[0], this.world.getElevation(w.p[0], w.p[1]) + 0.14, w.p[1]);
    });
  }

  private pickWalkwayNear(center: THREE.Vector3, minD: number, maxD: number): WorldWalkway | null {
    const list = this.world.walkways.length ? this.world.walkways : this.world.roads;
    if (!list.length) return null;
    for (let tries = 0; tries < 36; tries++) {
      const w = list[Math.floor(Math.random() * list.length)];
      if (!w.p || w.p.length < 4) continue;
      const d = Math.hypot(w.p[0] - center.x, w.p[1] - center.z);
      if (d >= minD && d <= maxD) return { n: w.n, p: w.p };
    }
    const fb = list[Math.floor(Math.random() * list.length)];
    return { n: fb.n, p: fb.p };
  }

  private spawnPed(walkway: WorldWalkway, idx: number): void {
    // Realistic everyday civilians (CesiumMan in varied casual outfits — exact 1.72m human height!)
    const tints = [0x3b82f6, 0xef4444, 0x10b981, 0xf59e0b, 0x8b5cf6, 0x64748b, 0xec4899];
    const human = glbRegistry.buildRiggedHuman('civilian_m', tints[idx % tints.length]);
    this.scene.add(human.root);

    const x = walkway.p[0];
    const z = walkway.p[1];
    const y = this.world.getElevation(x, z) + 0.14;
    human.root.position.set(x, y, z);

    this.peds.push({
      id: this.nextId++,
      human,
      walkway,
      segIdx: 0,
      dir: 1,
      segT: Math.random(),
      position: new THREE.Vector3(x, y, z),
      yaw: 0,
      baseSpeed: 1.45 + Math.random() * 0.65,
      panicked: 0,
      fleeX: 0,
      fleeZ: 0,
      cooldown: 0,
    });
  }

  public spawnEjectedDriver(pos: THREE.Vector3, awayYaw: number): void {
    const p = this.peds[Math.floor(Math.random() * this.peds.length)];
    if (!p) return;
    p.position.set(pos.x + Math.cos(awayYaw) * 2.2, pos.y, pos.z - Math.sin(awayYaw) * 2.2);
    p.panicked = 6.5;
    p.fleeX = Math.cos(awayYaw);
    p.fleeZ = -Math.sin(awayYaw);
  }

  public panicNear(origin: THREE.Vector3, radius = 38): void {
    for (const p of this.peds) {
      const dx = p.position.x - origin.x;
      const dz = p.position.z - origin.z;
      const d = Math.hypot(dx, dz);
      if (d < radius) {
        const inv = 1 / Math.max(0.1, d);
        p.panicked = 6.0;
        p.fleeX = dx * inv;
        p.fleeZ = dz * inv;
      }
    }
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    playerSpeedMps: number,
    inVehicle: boolean,
    sirenOrHorn: boolean,
    onPedHit: (p: PedestrianNpc) => void
  ): void {
    for (const p of this.peds) {
      if (p.cooldown > 0) p.cooldown -= dt;
      const dx = p.position.x - playerPos.x;
      const dz = p.position.z - playerPos.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 220) {
        const w = this.pickWalkwayNear(playerPos, 55, 165);
        if (w) {
          p.walkway = w;
          p.segIdx = 0;
          p.segT = 0;
          p.panicked = 0;
          p.position.set(w.p[0], this.world.getElevation(w.p[0], w.p[1]) + 0.14, w.p[1]);
        }
        continue;
      }

      if (inVehicle && dist < 12 && (Math.abs(playerSpeedMps) > 8 || sirenOrHorn)) {
        const inv = 1 / Math.max(0.1, dist);
        p.panicked = 4.5;
        p.fleeX = dx * inv;
        p.fleeZ = dz * inv;
      }

      if (inVehicle && Math.abs(playerSpeedMps) > 4.5 && dist < 2.2 && p.cooldown <= 0) {
        p.cooldown = 2.5;
        const inv = 1 / Math.max(0.1, dist);
        p.panicked = 6.0;
        p.fleeX = dx * inv;
        p.fleeZ = dz * inv;
        p.position.x += p.fleeX * 3.0;
        p.position.z += p.fleeZ * 3.0;
        onPedHit(p);
      }

      let spd = p.baseSpeed;
      if (p.panicked > 0) {
        p.panicked -= dt;
        spd = 5.4;
        p.position.x += p.fleeX * spd * dt;
        p.position.z += p.fleeZ * spd * dt;
        p.yaw = Math.atan2(-p.fleeX, -p.fleeZ);
      } else {
        const pts = p.walkway.p;
        const n = Math.floor(pts.length / 2);
        if (n >= 2) {
          const iA = Math.max(0, Math.min(n - 1, p.segIdx));
          const iB = Math.max(0, Math.min(n - 1, p.segIdx + p.dir));
          const ax = pts[iA * 2], az = pts[iA * 2 + 1];
          const bx = pts[iB * 2], bz = pts[iB * 2 + 1];
          const len = Math.max(0.5, Math.hypot(bx - ax, bz - az));
          p.segT += (spd * dt) / len;
          if (p.segT >= 1) {
            p.segT = 0;
            p.segIdx += p.dir;
            if (p.segIdx >= n - 1) { p.segIdx = n - 1; p.dir = -1; }
            else if (p.segIdx <= 0) { p.segIdx = 0; p.dir = 1; }
          }
          p.position.x = ax + (bx - ax) * p.segT;
          p.position.z = az + (bz - az) * p.segT;
          p.yaw = Math.atan2(-(bx - ax), -(bz - az));
        }
      }

      p.position.y = this.world.getElevation(p.position.x, p.position.z) + 0.14;
      p.human.root.position.copy(p.position);
      p.human.root.rotation.y = p.yaw;
      p.human.update(dt, spd, p.panicked > 0);
    }
  }
}
