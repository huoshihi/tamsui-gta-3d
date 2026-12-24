import * as THREE from 'three';
import { glbRegistry } from '../models/glbRegistry';
import { VehicleVisual } from '../types';
import { TamsuiWorldData } from '../world/worldData';

export interface PoliceUnit {
  id: number;
  visual: VehicleVisual;
  position: THREE.Vector3;
  yaw: number;
  speed: number;
  hp: number;
  destroyed: boolean;
  wreckTimer: number;
  wreckVel: THREE.Vector3;
}

export class PoliceSystem {
  public wantedLevel = 0;
  public cooldownTimer = 0;
  public evading = false;
  public units: PoliceUnit[] = [];

  private scene: THREE.Scene;
  private world: TamsuiWorldData;
  private nextId = 1;
  private heatScore = 0;

  public onWantedChange?: (stars: number, evading: boolean) => void;

  constructor(scene: THREE.Scene, world: TamsuiWorldData) {
    this.scene = scene;
    this.world = world;
  }

  public addCrime(heat: number): void {
    this.heatScore = Math.min(500, this.heatScore + heat);
    this.cooldownTimer = 0;
    this.evading = false;
    const nextStars =
      this.heatScore >= 400 ? 5 :
      this.heatScore >= 260 ? 4 :
      this.heatScore >= 145 ? 3 :
      this.heatScore >= 65 ? 2 :
      this.heatScore >= 20 ? 1 : 0;
    if (nextStars !== this.wantedLevel) {
      this.wantedLevel = nextStars;
      this.onWantedChange?.(this.wantedLevel, false);
    }
  }

  public clearWanted(): void {
    this.wantedLevel = 0;
    this.heatScore = 0;
    this.cooldownTimer = 0;
    this.evading = false;
    for (const u of this.units) this.scene.remove(u.visual.root);
    this.units = [];
    this.onWantedChange?.(0, false);
  }

  public damageUnit(u: PoliceUnit, dmg: number, blastOrigin?: THREE.Vector3): boolean {
    if (u.destroyed) return false;
    u.hp -= dmg;
    if (u.hp <= 0) {
      u.destroyed = true;
      u.wreckTimer = 7.0;
      const d = blastOrigin ? u.position.clone().sub(blastOrigin).normalize() : new THREE.Vector3(1, 0, 0);
      u.wreckVel.set(d.x * 12, 9.5, d.z * 12);
      u.visual.paintMats.forEach((m) => m.color.setHex(0x1f1f1f));
      this.addCrime(65);
      return true;
    }
    return false;
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    playerRadius: number,
    timeSec: number,
    onRam: (impact: number, pushX: number, pushZ: number) => void
  ): void {
    const desired = Math.min(5, this.wantedLevel);
    const aliveCount = this.units.filter((u) => !u.destroyed).length;
    if (aliveCount < desired && this.units.length < 6) {
      this.spawnPoliceCar(playerPos);
    }
    if (this.wantedLevel === 0 && this.units.length > 0) {
      for (const u of this.units) this.scene.remove(u.visual.root);
      this.units = [];
      return;
    }

    let closest = Infinity;
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      if (u.destroyed) {
        u.wreckTimer -= dt;
        u.wreckVel.y -= 20 * dt;
        u.position.addScaledVector(u.wreckVel, dt);
        const gy = this.world.getElevation(u.position.x, u.position.z) + 0.16;
        if (u.position.y < gy) {
          u.position.y = gy;
          u.wreckVel.multiplyScalar(0.5);
          u.wreckVel.y = Math.abs(u.wreckVel.y) * 0.3;
        }
        u.visual.root.position.copy(u.position);
        u.visual.bodyGroup.rotation.z += 2.2 * dt;
        if (u.wreckTimer <= 0) {
          this.scene.remove(u.visual.root);
          this.units.splice(i, 1);
        }
        continue;
      }

      const dx = playerPos.x - u.position.x;
      const dz = playerPos.z - u.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < closest) closest = dist;

      if (dist > 320) {
        const road = this.world.findNearestRoad(
          playerPos.x + (Math.random() - 0.5) * 220,
          playerPos.z + (Math.random() - 0.5) * 220,
          180
        );
        if (road) {
          u.position.set(road.x, this.world.getElevation(road.x, road.z) + 0.16, road.z);
          u.yaw = road.yaw;
        }
        continue;
      }

      const targetYaw = Math.atan2(-dx, -dz);
      let diff = ((targetYaw - u.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      u.yaw += THREE.MathUtils.clamp(diff, -2.6 * dt, 2.6 * dt);

      const maxSpd = 27 + this.wantedLevel * 4.5;
      u.speed = THREE.MathUtils.lerp(u.speed, dist > 14 ? maxSpd : maxSpd * 0.72, Math.min(1, dt * 3.4));
      u.position.x += -Math.sin(u.yaw) * u.speed * dt;
      u.position.z += -Math.cos(u.yaw) * u.speed * dt;

      const coll = this.world.resolveBuildingCollision(u.position.x, u.position.z, 1.35);
      if (coll.hit) {
        u.position.x += coll.pushX;
        u.position.z += coll.pushZ;
        u.speed *= 0.45;
      }
      if (this.world.isWater(u.position.x, u.position.z)) u.speed *= 0.2;

      u.position.y = this.world.getElevation(u.position.x, u.position.z) + 0.25;

      if (dist < playerRadius + 2.3) {
        const inv = 1 / Math.max(0.1, dist);
        onRam(u.speed, dx * inv * 9, dz * inv * 9);
        u.speed *= 0.35;
      }

      u.visual.root.position.copy(u.position);
      u.visual.root.rotation.set(0, u.yaw, 0);
      const slope = this.world.getTerrainSlope(u.position.x, u.position.z, u.yaw);
      u.visual.bodyGroup.rotation.set(slope.pitch, 0, slope.roll);

      // Blazing red/blue strobe lights!
      const f = Math.floor(timeSec * 10) % 2 === 0;
      if (u.visual.sirenRedMat) u.visual.sirenRedMat.emissiveIntensity = f ? 6.0 : 0.25;
      if (u.visual.sirenBlueMat) u.visual.sirenBlueMat.emissiveIntensity = f ? 0.25 : 6.0;
      if (u.visual.sirenRedLight) u.visual.sirenRedLight.intensity = f ? 26 : 0;
      if (u.visual.sirenBlueLight) u.visual.sirenBlueLight.intensity = f ? 0 : 26;
    }

    if (this.wantedLevel > 0) {
      if (closest > 155) {
        this.cooldownTimer += dt;
        if (!this.evading) {
          this.evading = true;
          this.onWantedChange?.(this.wantedLevel, true);
        }
        if (this.cooldownTimer > 14) this.clearWanted();
      } else {
        this.cooldownTimer = Math.max(0, this.cooldownTimer - dt * 2);
        if (this.evading) {
          this.evading = false;
          this.onWantedChange?.(this.wantedLevel, false);
        }
      }
    }
  }

  private spawnPoliceCar(playerPos: THREE.Vector3): void {
    const visual = glbRegistry.buildVehicleInstance('taiwan-police', '#f8fafc', false);
    this.scene.add(visual.root);
    const ang = Math.random() * Math.PI * 2;
    const dist = 105 + Math.random() * 55;
    let sx = playerPos.x + Math.cos(ang) * dist;
    let sz = playerPos.z + Math.sin(ang) * dist;
    const road = this.world.findNearestRoad(sx, sz, 150);
    if (road) { sx = road.x; sz = road.z; }
    this.units.push({
      id: this.nextId++,
      visual,
      position: new THREE.Vector3(sx, this.world.getElevation(sx, sz) + 0.16, sz),
      yaw: 0,
      speed: 20,
      hp: 160,
      destroyed: false,
      wreckTimer: 0,
      wreckVel: new THREE.Vector3(),
    });
  }
}
