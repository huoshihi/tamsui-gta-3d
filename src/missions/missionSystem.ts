import * as THREE from 'three';
import { TAMSUI_LANDMARKS } from '../config/mapBounds';
import { TamsuiWorldData } from '../world/worldData';

export interface ActiveMission {
  id: 'street-race' | 'taxi-fare' | 'wanted-escape';
  title: string;
  desc: string;
  reward: number;
  waypoints: { x: number; z: number; name: string }[];
  step: number;
  timeLeft: number;
}

export class MissionSystem {
  public active: ActiveMission | null = null;
  private world: TamsuiWorldData;
  private beacon: THREE.Group;
  private ringMesh: THREE.Mesh;

  public onNotify?: (msg: string) => void;
  public onComplete?: (reward: number, title: string) => void;
  public onTriggerWanted?: (heat: number) => void;

  constructor(scene: THREE.Scene, world: TamsuiWorldData) {
    this.world = world;

    // Classic GTA glowing vertical checkpoint beacon cylinder + spinning ring!
    this.beacon = new THREE.Group();
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 3.8, 42, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    pillar.position.y = 21;
    this.ringMesh = new THREE.Mesh(
      new THREE.TorusGeometry(4.2, 0.25, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    this.ringMesh.rotation.x = Math.PI / 2;
    this.ringMesh.position.y = 0.6;
    this.beacon.add(pillar, this.ringMesh);
    this.beacon.visible = false;
    scene.add(this.beacon);
  }

  public startMission(id: ActiveMission['id']): void {
    const pt = (lmId: string) => {
      const lm = TAMSUI_LANDMARKS.find((l) => l.id === lmId) ?? TAMSUI_LANDMARKS[0];
      const [x, z] = this.world.latLngToXZ(lm.lat, lm.lng);
      return { x, z, name: lm.name };
    };

    if (id === 'street-race') {
      this.active = {
        id,
        title: '🏁 淡水極速街頭賽',
        desc: '依序衝過淡水捷運站 ➔ 淡江大橋 ➔ 淡水漁人碼頭檢查點！',
        reward: 3500,
        waypoints: [pt('mrt-plaza'), pt('danjiang-bridge'), pt('fisherman-wharf')],
        step: 0,
        timeLeft: 135,
      };
    } else if (id === 'taxi-fare') {
      this.active = {
        id,
        title: '🚕 淡水小黃特急接送',
        desc: '火速載客前往淡江大學 ➔ 萬家福淡新店！',
        reward: 2800,
        waypoints: [pt('tamkang-univ'), pt('danxin-carrefour')],
        step: 0,
        timeLeft: 120,
      };
    } else {
      this.active = {
        id,
        title: '🚨 淡水四星通緝大逃亡',
        desc: '警方已全面封鎖淡水！存活並狂飆 40 秒即可贏得賞金！',
        reward: 5000,
        waypoints: [],
        step: 0,
        timeLeft: 40,
      };
      this.onTriggerWanted?.(280);
    }

    this.syncBeacon();
    this.onNotify?.(`🎯 任務開始：${this.active.title}`);
  }

  public cancel(): void {
    this.active = null;
    this.beacon.visible = false;
  }

  private syncBeacon(): void {
    if (!this.active || this.active.waypoints.length === 0) {
      this.beacon.visible = false;
      return;
    }
    const wp = this.active.waypoints[this.active.step];
    if (!wp) {
      this.beacon.visible = false;
      return;
    }
    this.beacon.position.set(wp.x, this.world.getElevation(wp.x, wp.z), wp.z);
    this.beacon.visible = true;
  }

  public getCurrentWaypoint(): { x: number; z: number; name: string } | null {
    if (!this.active || !this.active.waypoints.length) return null;
    return this.active.waypoints[this.active.step] ?? null;
  }

  public update(dt: number, playerPos: THREE.Vector3, timeSec: number): void {
    if (!this.active) return;

    this.active.timeLeft -= dt;
    if (this.beacon.visible) {
      this.ringMesh.scale.setScalar(1 + Math.sin(timeSec * 5) * 0.08);
    }

    if (this.active.id === 'wanted-escape') {
      if (this.active.timeLeft <= 0) {
        const { reward, title } = this.active;
        this.cancel();
        this.onComplete?.(reward, title);
      }
      return;
    }

    if (this.active.timeLeft <= 0) {
      this.onNotify?.(`❌ 任務超時失敗：${this.active.title}`);
      this.cancel();
      return;
    }

    const wp = this.active.waypoints[this.active.step];
    if (wp && Math.hypot(wp.x - playerPos.x, wp.z - playerPos.z) < 22) {
      this.active.step++;
      if (this.active.step >= this.active.waypoints.length) {
        const { reward, title } = this.active;
        this.cancel();
        this.onComplete?.(reward, title);
      } else {
        const nextWp = this.active.waypoints[this.active.step];
        this.syncBeacon();
        this.onNotify?.(`✅ 通過檢查點！下一站：${nextWp.name}`);
      }
    }
  }
}
