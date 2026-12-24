import * as THREE from 'three';
import { TAMSUI_FERRY_ROUTES_LATLNG } from '../config/mapBounds';
import { getVehicleSpec } from '../config/vehicles';
import { buildVehicleVisual } from '../models/vehicleFactory';
import { VehicleId, VehicleVisual } from '../types';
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
  stoppedTime: number;
  panickedTimer: number;
  isFerry?: boolean;
  ferryRoute?: [number, number][];
  ferrySeg?: number;
  ferryT?: number;
  ferryDir?: number;
}

// Authentic Tamsui street vehicle mix!
const TRAFFIC_POOL: { id: VehicleId; colors: string[]; weight: number }[] = [
  { id: 'sym-scooter-125', colors: ['#e2e8f0', '#475569', '#1e222a', '#0284c7', '#dc2626'], weight: 28 },
  { id: 'altis-taxi', colors: ['#f5b800'], weight: 18 },
  { id: 'toyota-rav4', colors: ['#f8fafc', '#cbd5e1', '#64748b', '#1e242c', '#254a78'], weight: 22 },
  { id: 'veryca-truck', colors: ['#2272b8', '#2272b8', '#edf2f7'], weight: 10 },
  { id: 'tamsui-bus-r26', colors: ['#f8fafc'], weight: 7 },
  { id: 'honda-ct125', colors: ['#c8231c', '#435742', '#948668'], weight: 7 },
  { id: 'benz-g63', colors: ['#1f242c', '#eef2f6'], weight: 4 },
  { id: 'gtr-r35', colors: ['#e5e7eb', '#1d4ed8', '#475569'], weight: 4 },
];

function pickWeightedVehicle(): { id: VehicleId; color: string } {
  const total = TRAFFIC_POOL.reduce((s, p) => s + p.weight, 0);
  let r = Math.random() * total;
  for (const item of TRAFFIC_POOL) {
    r -= item.weight;
    if (r <= 0) {
      const color = item.colors[Math.floor(Math.random() * item.colors.length)];
      return { id: item.id, color };
    }
  }
  return { id: 'altis-taxi', color: '#f5b800' };
}

export class NpcTrafficSystem {
  public vehicles: NpcVehicle[] = [];
  private scene: THREE.Scene;
  private world: TamsuiWorldData;
  private nextId = 1;
  private readonly MAX_ROAD_NPCS = 40;

  constructor(scene: THREE.Scene, world: TamsuiWorldData) {
    this.scene = scene;
    this.world = world;
  }

  public initAround(playerPos: THREE.Vector3): void {
    // 1. Spawn dense realistic Tamsui road NPCs (18 close-range + 22 mid-range around player!)
    for (let i = 0; i < this.MAX_ROAD_NPCS; i++) {
      const minD = i < 18 ? 14 : 95;
      const maxD = i < 18 ? 120 : 320;
      const edge = this.pickEdgeNear(playerPos, minD, maxD);
      if (!edge) continue;
      this.spawnRoadNpc(edge, Math.random() * edge.totalLen);
    }

    // 2. Spawn 3 real Tamsui River Ferries cruising between Tamsui Pier, Fisherman's Wharf & Bali!
    for (let i = 0; i < TAMSUI_FERRY_ROUTES_LATLNG.length; i++) {
      const routeXZ = TAMSUI_FERRY_ROUTES_LATLNG[i].map(([lat, lng]) =>
        this.world.latLngToXZ(lat, lng)
      );
      const visual = buildVehicleVisual('tamsui-ferry', '#f8fafc');
      this.scene.add(visual.root);
      const startPt = routeXZ[0];
      const npc: NpcVehicle = {
        id: this.nextId++,
        vehicleId: 'tamsui-ferry',
        color: '#f8fafc',
        visual,
        edge: this.world.roadEdges[0],
        distOnEdge: 0,
        laneOffset: 0,
        position: new THREE.Vector3(startPt[0], 0.25, startPt[1]),
        yaw: 0,
        speed: 6.5,
        targetSpeed: 6.5,
        wheelSpin: 0,
        radius: 4.5,
        stoppedTime: 0,
        panickedTimer: 0,
        isFerry: true,
        ferryRoute: routeXZ,
        ferrySeg: 0,
        ferryT: i * 0.3,
        ferryDir: 1,
      };
      this.vehicles.push(npc);
    }
  }

  public reclusterAround(playerPos: THREE.Vector3): void {
    let idx = 0;
    for (const npc of this.vehicles) {
      if (npc.isFerry) continue;
      const minD = idx < 18 ? 14 : 95;
      const maxD = idx < 18 ? 120 : 310;
      const edge = this.pickEdgeNear(playerPos, minD, maxD);
      if (edge) {
        npc.edge = edge;
        npc.distOnEdge = Math.random() * edge.totalLen * 0.7;
        this.sampleEdgePose(npc);
      }
      idx++;
    }
  }

  private pickEdgeNear(center: THREE.Vector3, minDist: number, maxDist: number): RoadEdge | null {
    const pool = this.world.majorEdges.length > 40 ? this.world.majorEdges : this.world.roadEdges;
    if (!pool.length) return null;
    for (let tries = 0; tries < 40; tries++) {
      const e = (tries < 25 ? pool : this.world.roadEdges)[
        Math.floor(Math.random() * (tries < 25 ? pool.length : this.world.roadEdges.length))
      ];
      const mx = (e.from.x + e.to.x) * 0.5;
      const mz = (e.from.z + e.to.z) * 0.5;
      const d = Math.hypot(mx - center.x, mz - center.z);
      if (d >= minDist && d <= maxDist) return e;
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private spawnRoadNpc(edge: RoadEdge, dist: number): void {
    const { id, color } = pickWeightedVehicle();
    const spec = getVehicleSpec(id);
    const visual = buildVehicleVisual(id, color);
    this.scene.add(visual.root);

    // Taiwan drives on the RIGHT side of the road!
    const laneOffset = edge.road.ow !== 0 ? (Math.random() - 0.5) * 2.2 : spec.category === 'moto' ? 2.4 : 1.75;
    const baseSpeed =
      (edge.road.t === 3 ? 15.5 : edge.road.t === 2 ? 11.5 : 7.5) *
      (spec.category === 'bus' ? 0.78 : spec.category === 'moto' ? 1.08 : 0.9 + Math.random() * 0.25);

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
      speed: baseSpeed,
      targetSpeed: baseSpeed,
      wheelSpin: 0,
      radius: Math.max(1.0, spec.length * 0.45),
      stoppedTime: 0,
      panickedTimer: 0,
    };
    this.sampleEdgePose(npc);
    this.vehicles.push(npc);
  }

  private sampleEdgePose(npc: NpcVehicle): void {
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
    // Right-hand perpendicular vector in ENU XZ plane: (-dirZ, dirX)
    const rightX = -dirZ, rightZ = dirX;

    const x = ax + vx * t + rightX * npc.laneOffset;
    const z = az + vz * t + rightZ * npc.laneOffset;
    const y = this.world.getElevation(x, z);
    npc.position.set(x, y, z);

    const targetYaw = Math.atan2(-dirX, -dirZ);
    let diff = ((targetYaw - npc.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    npc.yaw += diff * 0.25;
  }

  private advanceEdge(npc: NpcVehicle): void {
    const outEdges = npc.edge.to.edges.filter((cand) => cand.to !== npc.edge.from);
    if (outEdges.length > 0) {
      npc.edge = outEdges[Math.floor(Math.random() * outEdges.length)];
    } else if (npc.edge.to.edges.length > 0) {
      npc.edge = npc.edge.to.edges[0];
    }
    npc.distOnEdge = 0;
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    playerSpeed: number,
    playerRadius: number,
    timeSec: number,
    onPlayerCollide: (npc: NpcVehicle, impactSpeed: number) => void
  ): void {
    for (const npc of this.vehicles) {
      if (npc.isFerry && npc.ferryRoute) {
        this.updateFerry(npc, dt, timeSec);
        continue;
      }

      // Despawn & recycle NPC vehicles > 360m away from player so traffic is always dense around you!
      const distToPlayer = Math.hypot(npc.position.x - playerPos.x, npc.position.z - playerPos.z);
      if (distToPlayer > 360) {
        const newEdge = this.pickEdgeNear(playerPos, 95, 290);
        if (newEdge) {
          npc.edge = newEdge;
          npc.distOnEdge = Math.random() * newEdge.totalLen * 0.6;
          this.sampleEdgePose(npc);
          continue;
        }
      }

      // Obstacle avoidance: slow down if player or another NPC is right ahead!
      const fwdX = -Math.sin(npc.yaw);
      const fwdZ = -Math.cos(npc.yaw);
      let desired = npc.panickedTimer > 0 ? npc.targetSpeed * 1.45 : npc.targetSpeed;
      if (npc.panickedTimer > 0) npc.panickedTimer -= dt;

      // Check player ahead
      const px = playerPos.x - npc.position.x;
      const pz = playerPos.z - npc.position.z;
      const pDist = Math.hypot(px, pz);
      const pAhead = px * fwdX + pz * fwdZ;
      const pLat = Math.abs(px * -fwdZ + pz * fwdX);
      if (pAhead > 0 && pAhead < 14 && pLat < npc.radius + playerRadius + 1.1) {
        desired = 0;
      }

      // Check collision with player!
      if (pDist < npc.radius + playerRadius) {
        const impact = Math.max(Math.abs(playerSpeed), npc.speed);
        onPlayerCollide(npc, impact);
        npc.speed = 0;
        npc.panickedTimer = 4.0;
      }

      // Check other NPC ahead on same direction
      for (const other of this.vehicles) {
        if (other === npc || other.isFerry) continue;
        const ox = other.position.x - npc.position.x;
        const oz = other.position.z - npc.position.z;
        const d2 = ox * ox + oz * oz;
        if (d2 > 225) continue;
        const ahead = ox * fwdX + oz * fwdZ;
        const lat = Math.abs(ox * -fwdZ + oz * fwdX);
        if (ahead > 0 && ahead < 12.5 && lat < 2.4) {
          desired = Math.min(desired, other.speed * 0.7);
          if (ahead < npc.radius + other.radius + 2.5) desired = 0;
        }
      }

      const accelRate = desired < npc.speed ? 12 : 4.2;
      npc.speed = THREE.MathUtils.lerp(npc.speed, desired, Math.min(1, dt * accelRate));
      npc.distOnEdge += npc.speed * dt;
      if (npc.distOnEdge >= npc.edge.totalLen) {
        this.advanceEdge(npc);
      }

      this.sampleEdgePose(npc);
      const spec = getVehicleSpec(npc.vehicleId);
      npc.wheelSpin += (npc.speed * dt) / Math.max(0.2, spec.wheelRadius);

      npc.visual.root.position.copy(npc.position);
      npc.visual.root.rotation.set(0, npc.yaw, 0);
      const slope = this.world.getTerrainSlope(npc.position.x, npc.position.z, npc.yaw);
      npc.visual.bodyGroup.rotation.set(slope.pitch, 0, slope.roll);
      for (const w of npc.visual.spinWheels) {
        w.rotation.x = -npc.wheelSpin;
      }
      for (const bm of npc.visual.brakeLightMats) {
        bm.emissiveIntensity = desired < 1 ? 3.2 : 0.65;
      }
    }
  }

  private updateFerry(npc: NpcVehicle, dt: number, timeSec: number): void {
    const pts = npc.ferryRoute!;
    let seg = npc.ferrySeg ?? 0;
    let dir = npc.ferryDir ?? 1;
    let t = npc.ferryT ?? 0;

    const a = pts[seg];
    const b = pts[seg + dir];
    const len = Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1]));
    t += (npc.speed * dt) / len;
    if (t >= 1) {
      t = 0;
      seg += dir;
      if (seg >= pts.length - 1) {
        seg = pts.length - 1;
        dir = -1;
      } else if (seg <= 0) {
        seg = 0;
        dir = 1;
      }
    }
    npc.ferrySeg = seg;
    npc.ferryDir = dir;
    npc.ferryT = t;

    const pa = pts[seg];
    const pb = pts[seg + dir];
    const x = pa[0] + (pb[0] - pa[0]) * t;
    const z = pa[1] + (pb[1] - pa[1]) * t;
    npc.position.set(x, 0.25 + Math.sin(timeSec * 2 + npc.id) * 0.14, z);
    npc.yaw = Math.atan2(-(pb[0] - pa[0]), -(pb[1] - pa[1]));
    npc.visual.root.position.copy(npc.position);
    npc.visual.root.rotation.set(0, npc.yaw, 0);
  }

  // Find closest hijackable NPC vehicle for GTA `F` carjacking!
  public findNearestHijackable(pos: THREE.Vector3, maxDist = 7.5): NpcVehicle | null {
    let best: NpcVehicle | null = null;
    let bestD = maxDist;
    for (const npc of this.vehicles) {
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
    // Replenish traffic in the distance!
    const edge = this.pickEdgeNear(npc.position, 220, 420);
    if (edge) this.spawnRoadNpc(edge, Math.random() * edge.totalLen);
  }
}
