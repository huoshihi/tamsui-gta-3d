import * as THREE from 'three';
import { buildVehicleVisual } from '../models/vehicleFactory';
import { VehicleVisual } from '../types';
import { TamsuiWorldData } from '../world/worldData';

export interface PoliceUnit {
  id: number;
  isHeli: boolean;
  visual: VehicleVisual;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  yaw: number;
  speed: number;
  wheelSpin: number;
  rotorAngle: number;
}

export class PoliceSystem {
  public wantedLevel = 0; // 0..5 stars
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
      this.heatScore >= 400
        ? 5
        : this.heatScore >= 260
        ? 4
        : this.heatScore >= 150
        ? 3
        : this.heatScore >= 65
        ? 2
        : this.heatScore >= 20
        ? 1
        : 0;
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

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    playerRadius: number,
    timeSec: number,
    onPoliceRam: (impact: number, pushX: number, pushZ: number) => void
  ): void {
    const desiredCars = Math.min(4, this.wantedLevel);
    const desiredHeli = this.wantedLevel >= 4 ? 1 : 0;

    // Spawn/despawn police cruisers to match Wanted Stars
    const curCars = this.units.filter((u) => !u.isHeli).length;
    if (curCars < desiredCars) {
      this.spawnPoliceUnit(playerPos, false);
    }
    const curHeli = this.units.filter((u) => u.isHeli).length;
    if (curHeli < desiredHeli) {
      this.spawnPoliceUnit(playerPos, true);
    }
    if (this.wantedLevel === 0 && this.units.length > 0) {
      for (const u of this.units) this.scene.remove(u.visual.root);
      this.units = [];
      return;
    }

    let closestDist = Infinity;

    for (const u of this.units) {
      const dx = playerPos.x - u.position.x;
      const dz = playerPos.z - u.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < closestDist) closestDist = dist;

      if (u.isHeli) {
        // Police Black Hawk circles overhead tracking player!
        const orbitAng = timeSec * 0.45;
        const tx = playerPos.x + Math.cos(orbitAng) * 38;
        const tz = playerPos.z + Math.sin(orbitAng) * 38;
        const ty = Math.max(playerPos.y + 38, this.world.getElevation(tx, tz) + 38);
        u.position.x = THREE.MathUtils.lerp(u.position.x, tx, Math.min(1, dt * 1.6));
        u.position.z = THREE.MathUtils.lerp(u.position.z, tz, Math.min(1, dt * 1.6));
        u.position.y = THREE.MathUtils.lerp(u.position.y, ty, Math.min(1, dt * 1.6));
        u.yaw = Math.atan2(-(playerPos.x - u.position.x), -(playerPos.z - u.position.z));
        u.rotorAngle += dt * 32;
        u.visual.root.position.copy(u.position);
        u.visual.root.rotation.set(0, u.yaw, 0);
        if (u.visual.mainRotor) u.visual.mainRotor.rotation.y = u.rotorAngle;
        if (u.visual.tailRotor) u.visual.tailRotor.rotation.x = u.rotorAngle * 2.2;
        this.flashSiren(u.visual, timeSec);
        continue;
      }

      // Respawn cruiser closer if it falls > 340m behind
      if (dist > 340) {
        const road = this.world.findNearestRoad(
          playerPos.x + (Math.random() - 0.5) * 240,
          playerPos.z + (Math.random() - 0.5) * 240,
          200
        );
        if (road) {
          u.position.set(road.x, this.world.getElevation(road.x, road.z), road.z);
          u.yaw = road.yaw;
        }
        continue;
      }

      // Aggressive GTA police pursuit steering
      const targetYaw = Math.atan2(-dx, -dz);
      let diff = ((targetYaw - u.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      u.yaw += THREE.MathUtils.clamp(diff, -2.5 * dt, 2.5 * dt);

      const maxSpd = 26 + this.wantedLevel * 4.5;
      const desiredSpd = dist > 16 ? maxSpd : maxSpd * 0.72;
      u.speed = THREE.MathUtils.lerp(u.speed, desiredSpd, Math.min(1, dt * 3.2));

      const fx = -Math.sin(u.yaw);
      const fz = -Math.cos(u.yaw);
      u.position.x += fx * u.speed * dt;
      u.position.z += fz * u.speed * dt;

      // Avoid buildings
      const coll = this.world.resolveBuildingCollision(u.position.x, u.position.z, 1.3);
      if (coll.hit) {
        u.position.x += coll.pushX;
        u.position.z += coll.pushZ;
        u.speed *= 0.45;
      }
      // Keep out of river
      if (this.world.isWater(u.position.x, u.position.z)) {
        u.speed *= 0.2;
      }

      u.position.y = this.world.getElevation(u.position.x, u.position.z);
      u.wheelSpin += (u.speed * dt) / 0.34;

      // Pit maneuver / Ramming player!
      if (dist < playerRadius + 2.2) {
        const inv = 1 / Math.max(0.1, dist);
        onPoliceRam(u.speed, (dx * inv) * 8, (dz * inv) * 8);
        u.speed *= 0.35;
      }

      u.visual.root.position.copy(u.position);
      u.visual.root.rotation.set(0, u.yaw, 0);
      const slope = this.world.getTerrainSlope(u.position.x, u.position.z, u.yaw);
      u.visual.bodyGroup.rotation.set(slope.pitch, 0, slope.roll);
      for (const w of u.visual.spinWheels) w.rotation.x = -u.wheelSpin;
      this.flashSiren(u.visual, timeSec);
    }

    // GTA Wanted Star Cooldown when outrunning police (> 160m away)!
    if (this.wantedLevel > 0) {
      if (closestDist > 155) {
        this.cooldownTimer += dt;
        if (!this.evading) {
          this.evading = true;
          this.onWantedChange?.(this.wantedLevel, true);
        }
        if (this.cooldownTimer > 14) {
          this.clearWanted();
        }
      } else {
        this.cooldownTimer = Math.max(0, this.cooldownTimer - dt * 2);
        if (this.evading) {
          this.evading = false;
          this.onWantedChange?.(this.wantedLevel, false);
        }
      }
    }
  }

  private flashSiren(visual: VehicleVisual, timeSec: number): void {
    const f = Math.floor(timeSec * 10) % 2 === 0;
    if (visual.sirenRedMat) visual.sirenRedMat.emissiveIntensity = f ? 6.0 : 0.3;
    if (visual.sirenBlueMat) visual.sirenBlueMat.emissiveIntensity = f ? 0.3 : 6.0;
    if (visual.sirenRedLight) visual.sirenRedLight.intensity = f ? 7.0 : 0;
    if (visual.sirenBlueLight) visual.sirenBlueLight.intensity = f ? 0 : 7.0;
  }

  private spawnPoliceUnit(playerPos: THREE.Vector3, isHeli: boolean): void {
    const visual = buildVehicleVisual(isHeli ? 'nasc-blackhawk' : 'taiwan-police', isHeli ? '#1d4ed8' : '#f8fafc');
    this.scene.add(visual.root);

    const ang = Math.random() * Math.PI * 2;
    const dist = isHeli ? 140 : 115 + Math.random() * 55;
    let sx = playerPos.x + Math.cos(ang) * dist;
    let sz = playerPos.z + Math.sin(ang) * dist;
    if (!isHeli) {
      const road = this.world.findNearestRoad(sx, sz, 150);
      if (road) {
        sx = road.x;
        sz = road.z;
      }
    }
    const sy = isHeli ? playerPos.y + 45 : this.world.getElevation(sx, sz);

    this.units.push({
      id: this.nextId++,
      isHeli,
      visual,
      position: new THREE.Vector3(sx, sy, sz),
      velocity: new THREE.Vector3(),
      yaw: 0,
      speed: 18,
      wheelSpin: 0,
      rotorAngle: 0,
    });
  }
}
