import * as THREE from 'three';
import { buildHumanRig, HumanRig } from '../models/humanFactory';
import { WorldWalkway } from '../types';
import { TamsuiWorldData } from '../world/worldData';

export interface PedestrianNpc {
  id: number;
  rig: HumanRig;
  walkway: WorldWalkway;
  segIdx: number;
  dir: 1 | -1;
  segT: number;
  position: THREE.Vector3;
  yaw: number;
  baseSpeed: number;
  panicked: number;
  fleeDirX: number;
  fleeDirZ: number;
  knockedCooldown: number;
}

export class PedestrianSystem {
  public peds: PedestrianNpc[] = [];
  private scene: THREE.Scene;
  private world: TamsuiWorldData;
  private readonly MAX_PEDS = 30;
  private nextId = 1;

  constructor(scene: THREE.Scene, world: TamsuiWorldData) {
    this.scene = scene;
    this.world = world;
  }

  public initAround(playerPos: THREE.Vector3): void {
    for (let i = 0; i < this.MAX_PEDS; i++) {
      const w = this.pickWalkwayNear(playerPos, i < 18 ? 8 : 65, i < 18 ? 78 : 175);
      if (!w) continue;
      this.spawnPed(w, i);
    }
  }

  public reclusterAround(playerPos: THREE.Vector3): void {
    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i];
      const w = this.pickWalkwayNear(playerPos, i < 18 ? 8 : 65, i < 18 ? 78 : 175);
      if (!w) continue;
      p.walkway = w;
      p.segIdx = 0;
      p.segT = Math.random();
      p.dir = 1;
      p.panicked = 0;
      p.position.set(w.p[0], this.world.getElevation(w.p[0], w.p[1]), w.p[1]);
    }
  }

  private pickWalkwayNear(center: THREE.Vector3, minD: number, maxD: number): WorldWalkway | null {
    const list = this.world.walkways.length ? this.world.walkways : this.world.roads;
    if (!list.length) return null;
    for (let tries = 0; tries < 40; tries++) {
      const w = list[Math.floor(Math.random() * list.length)];
      if (!w.p || w.p.length < 4) continue;
      const d = Math.hypot(w.p[0] - center.x, w.p[1] - center.z);
      if (d >= minD && d <= maxD) return { n: w.n, p: w.p };
    }
    const fb = list[Math.floor(Math.random() * list.length)];
    return { n: fb.n, p: fb.p };
  }

  private spawnPed(walkway: WorldWalkway, seed: number): void {
    const role = seed % 5 === 0 ? 'student' : 'civilian';
    const rig = buildHumanRig({ role, seed: seed * 137 + 19 });
    this.scene.add(rig.root);

    const x = walkway.p[0];
    const z = walkway.p[1];
    const y = this.world.getElevation(x, z);
    rig.root.position.set(x, y, z);

    this.peds.push({
      id: this.nextId++,
      rig,
      walkway,
      segIdx: 0,
      dir: 1,
      segT: Math.random(),
      position: new THREE.Vector3(x, y, z),
      yaw: 0,
      baseSpeed: 1.35 + Math.random() * 0.7,
      panicked: 0,
      fleeDirX: 0,
      fleeDirZ: 0,
      knockedCooldown: 0,
    });
  }

  // Spawn a fleeing driver ejected during a GTA carjacking!
  public spawnEjectedDriver(pos: THREE.Vector3, awayYaw: number): void {
    const p = this.peds[Math.floor(Math.random() * this.peds.length)];
    if (!p) return;
    p.position.set(pos.x + Math.cos(awayYaw) * 2.2, pos.y, pos.z - Math.sin(awayYaw) * 2.2);
    p.panicked = 6.5;
    p.fleeDirX = Math.cos(awayYaw);
    p.fleeDirZ = -Math.sin(awayYaw);
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    playerSpeedMps: number,
    playerInVehicle: boolean,
    playerSirenOrHorn: boolean,
    onPedHit: (ped: PedestrianNpc) => void
  ): void {
    for (const p of this.peds) {
      if (p.knockedCooldown > 0) p.knockedCooldown -= dt;

      const dx = p.position.x - playerPos.x;
      const dz = p.position.z - playerPos.z;
      const dist = Math.hypot(dx, dz);

      // Stream pedestrians around the player
      if (dist > 260) {
        const nextW = this.pickWalkwayNear(playerPos, 65, 200);
        if (nextW) {
          p.walkway = nextW;
          p.segIdx = 0;
          p.segT = 0;
          p.dir = 1;
          p.panicked = 0;
          p.position.set(nextW.p[0], this.world.getElevation(nextW.p[0], nextW.p[1]), nextW.p[1]);
        }
        continue;
      }

      // Panic & flee if a speeding car or honking/siren approaches!
      if (playerInVehicle && dist < 13 && (Math.abs(playerSpeedMps) > 8 || playerSirenOrHorn)) {
        p.panicked = 4.0;
        const inv = 1 / Math.max(0.1, dist);
        p.fleeDirX = dx * inv;
        p.fleeDirZ = dz * inv;
      }

      // Bump / hit check!
      if (playerInVehicle && Math.abs(playerSpeedMps) > 4.5 && dist < 2.2 && p.knockedCooldown <= 0) {
        p.knockedCooldown = 2.5;
        p.panicked = 6.0;
        const inv = 1 / Math.max(0.1, dist);
        p.fleeDirX = dx * inv;
        p.fleeDirZ = dz * inv;
        p.position.x += p.fleeDirX * 2.8;
        p.position.z += p.fleeDirZ * 2.8;
        onPedHit(p);
      }

      let curSpeed = p.baseSpeed;
      if (p.panicked > 0) {
        p.panicked -= dt;
        curSpeed = 5.4;
        p.position.x += p.fleeDirX * curSpeed * dt;
        p.position.z += p.fleeDirZ * curSpeed * dt;
        p.yaw = Math.atan2(-p.fleeDirX, -p.fleeDirZ);
      } else {
        // Walk along real Tamsui OSM sidewalk/walkway
        const pts = p.walkway.p;
        const numPts = Math.floor(pts.length / 2);
        if (numPts >= 2) {
          const iA = Math.max(0, Math.min(numPts - 1, p.segIdx));
          const iB = Math.max(0, Math.min(numPts - 1, p.segIdx + p.dir));
          const ax = pts[iA * 2], az = pts[iA * 2 + 1];
          const bx = pts[iB * 2], bz = pts[iB * 2 + 1];
          const segLen = Math.max(0.5, Math.hypot(bx - ax, bz - az));
          p.segT += (curSpeed * dt) / segLen;
          if (p.segT >= 1) {
            p.segT = 0;
            p.segIdx += p.dir;
            if (p.segIdx >= numPts - 1) {
              p.segIdx = numPts - 1;
              p.dir = -1;
            } else if (p.segIdx <= 0) {
              p.segIdx = 0;
              p.dir = 1;
            }
          }
          const nx = ax + (bx - ax) * p.segT;
          const nz = az + (bz - az) * p.segT;
          // Slight sidewalk offset
          p.position.x = nx;
          p.position.z = nz;
          p.yaw = Math.atan2(-(bx - ax), -(bz - az));
        }
      }

      p.position.y = this.world.getElevation(p.position.x, p.position.z);
      p.rig.root.position.copy(p.position);
      p.rig.root.rotation.y = p.yaw;
      p.rig.animate(dt, curSpeed, p.panicked > 0);
    }
  }
}
