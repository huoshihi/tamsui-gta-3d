import * as THREE from 'three';
import { getVehicleSpec } from '../config/vehicles';
import { glbRegistry } from '../models/glbRegistry';
import { VehicleId, VehicleVisual } from '../types';
import { TaiwanTrafficSignals } from '../world/trafficSignals';
import { RoadEdge, TamsuiWorldData } from '../world/worldData';

export interface NpcVehicle {
  id: number;
  vehicleId: VehicleId;
  color: string;
  visual: VehicleVisual;
  edge: RoadEdge;
  distOnEdge: number;
  laneOffset: number;
  position: THREE.Vector3;
  yaw: number;
  speed: number;
  targetSpeed: number;
  wheelSpin: number;
  radius: number;
  hp: number;
  destroyed: boolean;
  wreckTimer: number;
  wreckVel: THREE.Vector3;
  wreckRotVel: THREE.Vector3;
  panickedTimer: number;
}

// 100% REAL .GLB TAIWAN STREET TRAFFIC MIX!
const TRAFFIC_POOL: { id: VehicleId; colors: string[]; weight: number }[] = [
  { id: 'altis-taxi', colors: ['#facc15'], weight: 22 },
  { id: 'corolla-cross', colors: ['#f1f5f9', '#94a3b8', '#18181b', '#b91c1c'], weight: 22 },
  { id: 'honda-crv', colors: ['#e2e8f0', '#475569', '#1e3a8a'], weight: 18 },
  { id: 'honda-cb750', colors: ['#eab308', '#dc2626', '#1e293b'], weight: 16 },
  { id: 'mazda-titan', colors: ['#2563eb', '#2563eb', '#f8fafc'], weight: 12 },
  { id: 'mercedes-gclass', colors: ['#18181b', '#f8fafc'], weight: 6 },
  { id: 'ferrari-458', colors: ['#cc0000', '#eab308'], weight: 4 },
];

function pickTrafficModel(): { id: VehicleId; color: string } {
  const total = TRAFFIC_POOL.reduce((s, p) => s + p.weight, 0);
  let r = Math.random() * total;
  for (const item of TRAFFIC_POOL) {
    r -= item.weight;
    if (r <= 0) return { id: item.id, color: item.colors[Math.floor(Math.random() * item.colors.length)] };
  }
  return { id: 'altis-taxi', color: '#facc15' };
}

export class NpcTrafficSystem {
  public vehicles: NpcVehicle[] = [];
  private scene: THREE.Scene;
  private world: TamsuiWorldData;
  private signals: TaiwanTrafficSignals;
  private nextId = 1;
  private readonly MAX_NPCS = 34;

  constructor(scene: THREE.Scene, world: TamsuiWorldData, signals: TaiwanTrafficSignals) {
    this.scene = scene;
    this.world = world;
    this.signals = signals;
  }

  public initAround(playerPos: THREE.Vector3): void {
    for (let i = 0; i < this.MAX_NPCS; i++) {
      const minD = i < 16 ? 16 : 95;
      const maxD = i < 16 ? 125 : 310;
      const edge = this.pickEdgeNear(playerPos, minD, maxD);
      if (edge) this.spawnNpc(edge, Math.random() * edge.totalLen);
    }
  }

  public reclusterAround(playerPos: THREE.Vector3): void {
    this.vehicles.forEach((npc, idx) => {
      const edge = this.pickEdgeNear(playerPos, idx < 16 ? 16 : 95, idx < 16 ? 125 : 310);
      if (!edge) return;
      npc.edge = edge;
      npc.distOnEdge = Math.random() * edge.totalLen * 0.7;
      npc.destroyed = false;
      npc.hp = getVehicleSpec(npc.vehicleId).maxHp;
      npc.visual.bodyGroup.rotation.set(0, 0, 0);
      this.samplePose(npc);
    });
  }

  private pickEdgeNear(center: THREE.Vector3, minD: number, maxD: number): RoadEdge | null {
    const pool = this.world.majorEdges.length > 40 ? this.world.majorEdges : this.world.roadEdges;
    if (!pool.length) return null;
    for (let tries = 0; tries < 42; tries++) {
      const arr = tries < 26 ? pool : this.world.roadEdges;
      const e = arr[Math.floor(Math.random() * arr.length)];
      const mx = (e.from.x + e.to.x) * 0.5;
      const mz = (e.from.z + e.to.z) * 0.5;
      const d = Math.hypot(mx - center.x, mz - center.z);
      if (d >= minD && d <= maxD) return e;
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private spawnNpc(edge: RoadEdge, dist: number): void {
    const { id, color } = pickTrafficModel();
    const spec = getVehicleSpec(id);
    const visual = glbRegistry.buildVehicleInstance(id, color, false);
    this.scene.add(visual.root);

    const laneOffset = edge.road.ow !== 0 ? (Math.random() - 0.5) * 2.0 : spec.category === 'moto' ? 2.6 : 2.1;
    const baseSpd = (edge.road.t === 3 ? 15.5 : edge.road.t === 2 ? 11.5 : 8.0) * (0.85 + Math.random() * 0.3);

    const npc: NpcVehicle = {
      id: this.nextId++,
      vehicleId: id,
      color,
      visual,
      edge,
      distOnEdge: dist,
      laneOffset,
      position: new THREE.Vector3(),
      yaw: 0,
      speed: baseSpd,
      targetSpeed: baseSpd,
      wheelSpin: 0,
      radius: Math.max(1.1, spec.length * 0.44),
      hp: spec.maxHp,
      destroyed: false,
      wreckTimer: 0,
      wreckVel: new THREE.Vector3(),
      wreckRotVel: new THREE.Vector3(),
      panickedTimer: 0,
    };
    this.samplePose(npc);
    this.vehicles.push(npc);
  }

  private samplePose(npc: NpcVehicle): void {
    const e = npc.edge;
    let rem = npc.distOnEdge;
    let idx = 0;
    while (idx < e.segLens.length - 1 && rem > e.segLens[idx]) {
      rem -= e.segLens[idx];
      idx++;
    }
    const segLen = Math.max(0.01, e.segLens[idx]);
    const t = Math.max(0, Math.min(1, rem / segLen));
    const ax = e.points[idx][0], az = e.points[idx][1];
    const bx = e.points[idx + 1][0], bz = e.points[idx + 1][1];
    const vx = bx - ax, vz = bz - az;
    const invL = 1 / Math.max(0.01, Math.hypot(vx, vz));
    const dirX = vx * invL, dirZ = vz * invL;
    const rx = -dirZ, rz = dirX;

    const x = ax + vx * t + rx * npc.laneOffset;
    const z = az + vz * t + rz * npc.laneOffset;
    const y = this.world.getElevation(x, z) + 0.25;
    npc.position.set(x, y, z);

    const targetYaw = Math.atan2(-dirX, -dirZ);
    let diff = ((targetYaw - npc.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    npc.yaw += diff * 0.25;
  }

  public damageNpc(npc: NpcVehicle, dmg: number, blastOrigin?: THREE.Vector3): boolean {
    if (npc.destroyed) return false;
    npc.hp -= dmg;
    npc.panickedTimer = 5.0;
    if (npc.hp <= 0) {
      npc.destroyed = true;
      npc.wreckTimer = 8.0;
      const dir = blastOrigin
        ? npc.position.clone().sub(blastOrigin).normalize()
        : new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
      npc.wreckVel.set(dir.x * 11, 8.5 + Math.random() * 4, dir.z * 11);
      npc.wreckRotVel.set((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 5);
      // Charred dark wreck tint
      npc.visual.paintMats.forEach((m) => m.color.setHex(0x1f1f1f));
      return true; // exploded!
    }
    return false;
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    playerSpeed: number,
    playerRadius: number,
    onCollide: (npc: NpcVehicle, impact: number) => void
  ): void {
    for (const npc of this.vehicles) {
      // Dramatic flying car wreckage physics after explosion!
      if (npc.destroyed) {
        npc.wreckTimer -= dt;
        npc.wreckVel.y -= 20 * dt;
        npc.position.addScaledVector(npc.wreckVel, dt);
        const gy = this.world.getElevation(npc.position.x, npc.position.z) + 0.16;
        if (npc.position.y < gy) {
          npc.position.y = gy;
          npc.wreckVel.y *= -0.35;
          npc.wreckVel.x *= 0.72;
          npc.wreckVel.z *= 0.72;
          npc.wreckRotVel.multiplyScalar(0.7);
        }
        npc.visual.root.position.copy(npc.position);
        npc.visual.bodyGroup.rotation.x += npc.wreckRotVel.x * dt;
        npc.visual.bodyGroup.rotation.z += npc.wreckRotVel.z * dt;
        if (npc.wreckTimer <= 0) {
          const e = this.pickEdgeNear(playerPos, 150, 310);
          if (e) {
            npc.edge = e;
            npc.distOnEdge = Math.random() * e.totalLen * 0.5;
            npc.destroyed = false;
            npc.hp = getVehicleSpec(npc.vehicleId).maxHp;
            npc.visual.setColor(npc.color);
            npc.visual.bodyGroup.rotation.set(0, 0, 0);
            this.samplePose(npc);
          }
        }
        continue;
      }

      const distToPlayer = Math.hypot(npc.position.x - playerPos.x, npc.position.z - playerPos.z);
      if (distToPlayer > 350) {
        const ne = this.pickEdgeNear(playerPos, 110, 290);
        if (ne) {
          npc.edge = ne;
          npc.distOnEdge = Math.random() * ne.totalLen * 0.6;
          this.samplePose(npc);
          continue;
        }
      }

      const fwdX = -Math.sin(npc.yaw);
      const fwdZ = -Math.cos(npc.yaw);
      let desired = npc.panickedTimer > 0 ? npc.targetSpeed * 1.45 : npc.targetSpeed;
      if (npc.panickedTimer > 0) npc.panickedTimer -= dt;

      // Obey REAL Taiwan Red/Yellow Traffic Lights!
      if (npc.panickedTimer <= 0 && this.signals.shouldStopForRed(npc.position.x, npc.position.z, fwdX, fwdZ)) {
        desired = 0;
      }

      // Yield to player ahead & check collision
      const px = playerPos.x - npc.position.x;
      const pz = playerPos.z - npc.position.z;
      const pDist = Math.hypot(px, pz);
      const pAhead = px * fwdX + pz * fwdZ;
      const pLat = Math.abs(px * -fwdZ + pz * fwdX);
      if (pAhead > 0 && pAhead < 14 && pLat < npc.radius + playerRadius + 1.0) desired = 0;
      if (pDist < npc.radius + playerRadius) {
        onCollide(npc, Math.max(Math.abs(playerSpeed), npc.speed));
        npc.speed = 0;
        npc.panickedTimer = 4.0;
      }

      // Car-following distance behind other NPCs
      for (const other of this.vehicles) {
        if (other === npc) continue;
        const ox = other.position.x - npc.position.x;
        const oz = other.position.z - npc.position.z;
        if (ox * ox + oz * oz > 210) continue;
        const ahead = ox * fwdX + oz * fwdZ;
        const lat = Math.abs(ox * -fwdZ + oz * fwdX);
        if (ahead > 0 && ahead < 13 && lat < 2.3) {
          desired = Math.min(desired, other.speed * 0.65);
          if (ahead < npc.radius + other.radius + 2.8) desired = 0;
        }
      }

      npc.speed = THREE.MathUtils.lerp(npc.speed, desired, Math.min(1, dt * (desired < npc.speed ? 12 : 4.2)));
      npc.distOnEdge += npc.speed * dt;
      if (npc.distOnEdge >= npc.edge.totalLen) {
        const nexts = npc.edge.to.edges.filter((c) => c.to !== npc.edge.from);
        npc.edge = nexts.length ? nexts[Math.floor(Math.random() * nexts.length)] : npc.edge.to.edges[0] ?? npc.edge;
        npc.distOnEdge = 0;
      }

      this.samplePose(npc);
      const spec = getVehicleSpec(npc.vehicleId);
      npc.wheelSpin += (npc.speed * dt) / Math.max(0.2, spec.wheelRadius);
      npc.visual.root.position.copy(npc.position);
      npc.visual.root.rotation.set(0, npc.yaw, 0);
      const slope = this.world.getTerrainSlope(npc.position.x, npc.position.z, npc.yaw);
      npc.visual.bodyGroup.rotation.set(slope.pitch, 0, slope.roll);
      for (const w of npc.visual.spinWheels) w.rotation.x = -npc.wheelSpin;
      for (const bm of npc.visual.brakeGlows) bm.emissiveIntensity = desired < 1 ? 3.5 : 0.7;
    }
  }

  public findNearestHijackable(pos: THREE.Vector3, maxDist = 7.5): NpcVehicle | null {
    let best: NpcVehicle | null = null;
    let bestD = maxDist;
    for (const npc of this.vehicles) {
      if (npc.destroyed) continue;
      const d = Math.hypot(npc.position.x - pos.x, npc.position.z - pos.z);
      if (d < bestD) {
        bestD = d;
        best = npc;
      }
    }
    return best;
  }

  public removeNpc(npc: NpcVehicle): void {
    this.scene.remove(npc.visual.root);
    this.vehicles = this.vehicles.filter((v) => v !== npc);
    const e = this.pickEdgeNear(npc.position, 150, 310);
    if (e) this.spawnNpc(e, Math.random() * e.totalLen);
  }
}
