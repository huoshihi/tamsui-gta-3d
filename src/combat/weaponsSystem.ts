import * as THREE from 'three';
import { PedestrianSystem } from '../ai/pedestrianSystem';
import { PoliceSystem } from '../ai/policeSystem';
import { NpcTrafficSystem } from '../ai/trafficSystem';
import { FxManager } from '../effects/fxManager';
import { WeaponId } from '../types';
import { TamsuiWorldData } from '../world/worldData';

interface Projectile {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  isRpg: boolean;
  dmg: number;
  life: number;
}

export const WEAPON_META: Record<WeaponId, { name: string; icon: string; rate: number; dmg: number }> = {
  fist: { name: '徒手格鬥', icon: '👊', rate: 0.4, dmg: 35 },
  pistol: { name: '9mm 戰術手槍', icon: '🔫', rate: 0.22, dmg: 45 },
  rifle: { name: 'M4A1 突擊步槍', icon: '💥', rate: 0.09, dmg: 32 },
  rpg: { name: 'RPG-7 火箭筒', icon: '🚀', rate: 1.15, dmg: 260 },
};

export class WeaponsSystem {
  private scene: THREE.Scene;
  private world: TamsuiWorldData;
  private fx: FxManager;
  private projectiles: Projectile[] = [];
  private cooldown = 0;

  private bulletGeo = new THREE.SphereGeometry(0.10, 6, 6);
  private bulletMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  private rpgGeo = new THREE.CylinderGeometry(0.10, 0.14, 0.85, 8);
  private rpgMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, emissive: 0xf97316, emissiveIntensity: 1.6 });

  public onExplosion?: (pos: THREE.Vector3, shakeAmount: number) => void;
  public onVehicleDestroyed?: (reward: number, label: string) => void;

  constructor(scene: THREE.Scene, world: TamsuiWorldData, fx: FxManager) {
    this.scene = scene;
    this.world = world;
    this.fx = fx;
    this.rpgGeo.rotateX(Math.PI / 2);
  }

  public fire(
    weapon: WeaponId,
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    traffic: NpcTrafficSystem,
    police: PoliceSystem,
    peds: PedestrianSystem
  ): boolean {
    if (this.cooldown > 0) return false;
    const meta = WEAPON_META[weapon];
    this.cooldown = meta.rate;

    if (weapon === 'fist') {
      // Short-range melee knockback
      const punchPt = origin.clone().addScaledVector(dir, 2.0);
      this.fx.spawnSparks(punchPt, 6);
      peds.panicNear(origin, 14);
      for (const npc of traffic.vehicles) {
        if (npc.position.distanceTo(punchPt) < npc.radius + 1.5) {
          traffic.damageNpc(npc, meta.dmg, origin);
        }
      }
      return true;
    }

    const isRpg = weapon === 'rpg';
    const mesh = new THREE.Mesh(isRpg ? this.rpgGeo : this.bulletGeo, isRpg ? this.rpgMat : this.bulletMat);
    mesh.position.copy(origin);
    mesh.lookAt(origin.clone().add(dir));
    this.scene.add(mesh);

    const speed = isRpg ? 62 : 165;
    this.projectiles.push({
      mesh,
      vel: dir.clone().normalize().multiplyScalar(speed),
      isRpg,
      dmg: meta.dmg,
      life: isRpg ? 2.8 : 0.9,
    });
    peds.panicNear(origin, isRpg ? 55 : 28);
    police.addCrime(isRpg ? 25 : 8);
    return true;
  }

  public update(
    dt: number,
    traffic: NpcTrafficSystem,
    police: PoliceSystem,
    peds: PedestrianSystem
  ): void {
    if (this.cooldown > 0) this.cooldown -= dt;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);

      if (p.isRpg) {
        this.fx.spawnDriftSmoke(p.mesh.position, 0);
      }

      let hit = false;
      const pos = p.mesh.position;

      // Ground or building hit
      if (pos.y <= this.world.getElevation(pos.x, pos.z) + 0.1 || this.world.resolveBuildingCollision(pos.x, pos.z, 0.35).hit) {
        hit = true;
      }

      // Check NPC vehicles hit
      if (!hit) {
        for (const npc of traffic.vehicles) {
          if (npc.destroyed) continue;
          if (Math.hypot(npc.position.x - pos.x, npc.position.z - pos.z) < npc.radius + 0.8 && Math.abs(npc.position.y + 0.9 - pos.y) < 1.8) {
            hit = true;
            if (!p.isRpg && traffic.damageNpc(npc, p.dmg, pos)) {
              this.triggerBlast(npc.position, traffic, police, peds);
            }
            break;
          }
        }
      }

      // Check Police units hit
      if (!hit) {
        for (const u of police.units) {
          if (u.destroyed) continue;
          if (Math.hypot(u.position.x - pos.x, u.position.z - pos.z) < 2.6 && Math.abs(u.position.y + 0.9 - pos.y) < 1.8) {
            hit = true;
            if (!p.isRpg && police.damageUnit(u, p.dmg, pos)) {
              this.triggerBlast(u.position, traffic, police, peds);
            }
            break;
          }
        }
      }

      if (hit || p.life <= 0) {
        if (hit) {
          if (p.isRpg) {
            this.triggerBlast(pos, traffic, police, peds);
          } else {
            this.fx.spawnSparks(pos, 8);
          }
        }
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  public triggerBlast(
    center: THREE.Vector3,
    traffic: NpcTrafficSystem,
    police: PoliceSystem,
    peds: PedestrianSystem
  ): void {
    this.fx.spawnExplosion(center);
    peds.panicNear(center, 65);
    this.onExplosion?.(center, 1.0);

    for (const npc of traffic.vehicles) {
      if (npc.destroyed) continue;
      if (npc.position.distanceTo(center) < 14) {
        if (traffic.damageNpc(npc, 400, center)) {
          this.onVehicleDestroyed?.(400, '摧毀 NPC 車輛');
        }
      }
    }
    for (const u of police.units) {
      if (u.destroyed) continue;
      if (u.position.distanceTo(center) < 15) {
        if (police.damageUnit(u, 400, center)) {
          this.onVehicleDestroyed?.(1200, '摧毀警車');
        }
      }
    }
  }
}
