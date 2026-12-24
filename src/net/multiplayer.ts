import * as THREE from 'three';
import { getVehicleSpec } from '../config/vehicles';
import { AnimatedHumanInstance, glbRegistry } from '../models/glbRegistry';
import {
  OnFootState,
  RemotePlayerPacket,
  RoomEventPacket,
  VehicleId,
  VehiclePhysicsState,
  VehicleVisual,
} from '../types';
import { MqttStatus, MqttWsClient } from './mqttWsClient';

export interface RemotePeer {
  id: string;
  name: string;
  veh: VehicleId;
  color: string;
  visual: VehicleVisual;
  human: AnimatedHumanInstance;
  onFoot: boolean;
  pos: THREE.Vector3;
  targetPos: THREE.Vector3;
  yaw: number;
  targetYaw: number;
  pitch: number;
  targetPitch: number;
  roll: number;
  targetRoll: number;
  speed: number;
  braking: boolean;
  lightsOn: boolean;
  sirenOn: boolean;
  hornOn: boolean;
  hp: number;
  wanted: number;
  footPos: THREE.Vector3;
  footTargetPos: THREE.Vector3;
  footYaw: number;
  footTargetYaw: number;
  footSpeed: number;
  wheelSpin: number;
  lastSeen: number;
  tagEl: HTMLDivElement;
}

const MQTT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];
const TOPIC_PREFIX = 'tamsui-gta-3d/v2/room';

function angleDiff(from: number, to: number): number {
  let d = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class MultiplayerManager {
  public readonly clientId: string;
  public roomCode = 'TAMSUI-GTA';
  public nickname = '淡水玩家';
  public readonly peers = new Map<string, RemotePeer>();

  private scene: THREE.Scene;
  private tagLayer: HTMLElement;
  private mqtt: MqttWsClient;
  private bc: BroadcastChannel | null = null;
  private mqttStatus: MqttStatus = 'disconnected';
  private brokerName = '';
  private lastSendMs = 0;

  public onStatusChange?: (online: boolean, label: string) => void;
  public onPeersChange?: () => void;
  public onChat?: (ev: RoomEventPacket) => void;
  public onRemoteHit?: (ev: RoomEventPacket) => void;
  public onRemoteExplosion?: (pos: THREE.Vector3) => void;

  constructor(scene: THREE.Scene, tagLayer: HTMLElement) {
    this.scene = scene;
    this.tagLayer = tagLayer;
    this.clientId = 'tgta_' + Math.random().toString(36).slice(2, 10);

    this.mqtt = new MqttWsClient(MQTT_BROKERS, this.clientId);
    this.mqtt.onStatusChange = (st, broker) => {
      this.mqttStatus = st;
      this.brokerName = broker.includes('emqx') ? 'EMQX WSS' : 'HiveMQ WSS';
      this.emitStatus();
    };
    this.mqtt.onMessage = (topic, payload) => this.handleIncoming(topic, payload);
  }

  public joinRoom(roomCode: string, nickname: string): void {
    const clean = roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'TAMSUI-GTA';
    this.nickname = nickname.trim().slice(0, 16) || '淡水玩家';
    if (clean !== this.roomCode) this.clearPeers();
    this.roomCode = clean;

    if (this.bc) { this.bc.close(); this.bc = null; }
    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`tamsui-gta3d-v2-${this.roomCode}`);
      this.bc.onmessage = (ev) => {
        const d = ev.data as { topic: string; payload: string };
        if (d?.topic && d?.payload) this.handleIncoming(d.topic, d.payload);
      };
    }

    this.mqtt.disconnect();
    this.mqtt.unsubscribeAll();
    this.mqtt.subscribe(`${TOPIC_PREFIX}/${this.roomCode}/#`);
    this.mqtt.connect();
    this.emitStatus();
    this.onPeersChange?.();
  }

  private emitStatus(): void {
    if (this.mqttStatus === 'connected') {
      this.onStatusChange?.(true, `線上即時連線 (${this.brokerName})`);
    } else if (this.mqttStatus === 'connecting') {
      this.onStatusChange?.(false, '連線多人伺服器中... (本機同步就緒)');
    } else {
      this.onStatusChange?.(false, '重連多人伺服器中... (本機多分頁可用)');
    }
  }

  public broadcastState(
    vehId: VehicleId,
    color: string,
    phys: VehiclePhysicsState,
    foot: OnFootState,
    wanted: number,
    force = false
  ): void {
    const now = performance.now();
    if (!force && now - this.lastSendMs < 55) return;
    this.lastSendMs = now;

    const pkt: RemotePlayerPacket = {
      id: this.clientId,
      name: this.nickname,
      veh: vehId,
      col: color,
      x: Math.round(phys.position.x * 100) / 100,
      y: Math.round(phys.position.y * 100) / 100,
      z: Math.round(phys.position.z * 100) / 100,
      yaw: Math.round(phys.yaw * 1000) / 1000,
      pit: Math.round(phys.pitch * 1000) / 1000,
      rol: Math.round(phys.roll * 1000) / 1000,
      spd: Math.round(phys.speed * 100) / 100,
      str: Math.round(phys.steerAngle * 1000) / 1000,
      brk: phys.braking ? 1 : 0,
      lgt: phys.lightsOn ? 1 : 0,
      srn: phys.sirenOn ? 1 : 0,
      hrn: phys.hornOn ? 1 : 0,
      hp: Math.round((phys.hp / Math.max(1, phys.maxHp)) * 100),
      want: wanted,
      foot: foot.active ? 1 : 0,
      fx: foot.active ? Math.round(foot.position.x * 100) / 100 : undefined,
      fy: foot.active ? Math.round(foot.position.y * 100) / 100 : undefined,
      fz: foot.active ? Math.round(foot.position.z * 100) / 100 : undefined,
      fyaw: foot.active ? Math.round(foot.yaw * 1000) / 1000 : undefined,
      fspd: foot.active ? Math.round(foot.speed * 10) / 10 : undefined,
      t: Date.now(),
    };
    const topic = `${TOPIC_PREFIX}/${this.roomCode}/state/${this.clientId}`;
    const raw = JSON.stringify(pkt);
    this.mqtt.publish(topic, raw);
    this.bc?.postMessage({ topic, payload: raw });
  }

  public sendChat(text: string): void {
    const clean = text.trim().slice(0, 120);
    if (!clean) return;
    const pkt: RoomEventPacket = { type: 'chat', id: this.clientId, name: this.nickname, text: clean, t: Date.now() };
    const topic = `${TOPIC_PREFIX}/${this.roomCode}/event`;
    const raw = JSON.stringify(pkt);
    this.mqtt.publish(topic, raw);
    this.bc?.postMessage({ topic, payload: raw });
    this.onChat?.(pkt);
  }

  public sendHit(targetId: string, vx: number, vz: number, dmg: number): void {
    const pkt: RoomEventPacket = {
      type: 'hit', id: this.clientId, name: this.nickname, targetId,
      vx: Math.round(vx * 10) / 10, vz: Math.round(vz * 10) / 10, dmg: Math.round(dmg), t: Date.now(),
    };
    const topic = `${TOPIC_PREFIX}/${this.roomCode}/event`;
    const raw = JSON.stringify(pkt);
    this.mqtt.publish(topic, raw);
    this.bc?.postMessage({ topic, payload: raw });
  }

  public sendExplosion(pos: THREE.Vector3): void {
    const pkt: RoomEventPacket = {
      type: 'explode', id: this.clientId, name: this.nickname,
      x: Math.round(pos.x * 10) / 10, y: Math.round(pos.y * 10) / 10, z: Math.round(pos.z * 10) / 10, t: Date.now(),
    };
    const topic = `${TOPIC_PREFIX}/${this.roomCode}/event`;
    const raw = JSON.stringify(pkt);
    this.mqtt.publish(topic, raw);
    this.bc?.postMessage({ topic, payload: raw });
  }

  private handleIncoming(topic: string, payload: string): void {
    try {
      if (topic.includes('/state/')) {
        const pkt = JSON.parse(payload) as RemotePlayerPacket;
        if (!pkt?.id || pkt.id === this.clientId) return;
        this.upsertPeer(pkt);
      } else if (topic.endsWith('/event')) {
        const ev = JSON.parse(payload) as RoomEventPacket;
        if (!ev || ev.id === this.clientId) return;
        if (ev.type === 'chat') this.onChat?.(ev);
        else if (ev.type === 'hit' && ev.targetId === this.clientId) this.onRemoteHit?.(ev);
        else if (ev.type === 'explode' && ev.x !== undefined && ev.y !== undefined && ev.z !== undefined) {
          this.onRemoteExplosion?.(new THREE.Vector3(ev.x, ev.y, ev.z));
        }
      }
    } catch { /* ignore */ }
  }

  private upsertPeer(pkt: RemotePlayerPacket): void {
    const now = performance.now();
    const spec = getVehicleSpec(pkt.veh);
    if (!glbRegistry.isLoaded(spec.glbFile)) {
      glbRegistry.loadGlb(spec.glbFile).catch(() => {});
    }

    let peer = this.peers.get(pkt.id);
    if (!peer) {
      const visual = glbRegistry.buildVehicleInstance(pkt.veh, pkt.col, false);
      this.scene.add(visual.root);

      const human = glbRegistry.buildRiggedHuman('player');
      human.root.visible = pkt.foot === 1;
      this.scene.add(human.root);

      const tagEl = document.createElement('div');
      tagEl.className = 'peer-nameplate';
      this.tagLayer.appendChild(tagEl);

      peer = {
        id: pkt.id, name: pkt.name || '車友', veh: pkt.veh, color: pkt.col,
        visual, human, onFoot: pkt.foot === 1,
        pos: new THREE.Vector3(pkt.x, pkt.y, pkt.z),
        targetPos: new THREE.Vector3(pkt.x, pkt.y, pkt.z),
        yaw: pkt.yaw, targetYaw: pkt.yaw, pitch: pkt.pit, targetPitch: pkt.pit,
        roll: pkt.rol, targetRoll: pkt.rol, speed: pkt.spd,
        braking: pkt.brk === 1, lightsOn: pkt.lgt === 1, sirenOn: pkt.srn === 1, hornOn: pkt.hrn === 1,
        hp: pkt.hp, wanted: pkt.want,
        footPos: new THREE.Vector3(pkt.fx ?? pkt.x, pkt.fy ?? pkt.y, pkt.fz ?? pkt.z),
        footTargetPos: new THREE.Vector3(pkt.fx ?? pkt.x, pkt.fy ?? pkt.y, pkt.fz ?? pkt.z),
        footYaw: pkt.fyaw ?? pkt.yaw, footTargetYaw: pkt.fyaw ?? pkt.yaw, footSpeed: pkt.fspd ?? 0,
        wheelSpin: 0, lastSeen: now, tagEl,
      };
      this.peers.set(pkt.id, peer);
      this.onPeersChange?.();
    } else {
      let metaChanged = false;
      if (peer.veh !== pkt.veh && glbRegistry.isLoaded(spec.glbFile)) {
        this.scene.remove(peer.visual.root);
        peer.visual = glbRegistry.buildVehicleInstance(pkt.veh, pkt.col, false);
        this.scene.add(peer.visual.root);
        peer.veh = pkt.veh;
        peer.color = pkt.col;
        metaChanged = true;
      } else if (peer.color !== pkt.col) {
        peer.visual.setColor(pkt.col);
        peer.color = pkt.col;
      }
      if (peer.name !== pkt.name) { peer.name = pkt.name; metaChanged = true; }
      if (metaChanged) this.onPeersChange?.();

      peer.targetPos.set(pkt.x, pkt.y, pkt.z);
      peer.targetYaw = pkt.yaw;
      peer.targetPitch = pkt.pit;
      peer.targetRoll = pkt.rol;
      peer.speed = pkt.spd;
      peer.braking = pkt.brk === 1;
      peer.lightsOn = pkt.lgt === 1;
      peer.sirenOn = pkt.srn === 1;
      peer.hornOn = pkt.hrn === 1;
      peer.hp = pkt.hp;
      peer.wanted = pkt.want;
      peer.onFoot = pkt.foot === 1;
      peer.human.root.visible = peer.onFoot;
      if (peer.visual.riderGroup) peer.visual.riderGroup.visible = !peer.onFoot;
      if (peer.onFoot && pkt.fx !== undefined && pkt.fy !== undefined && pkt.fz !== undefined) {
        peer.footTargetPos.set(pkt.fx, pkt.fy, pkt.fz);
        peer.footTargetYaw = pkt.fyaw ?? peer.footTargetYaw;
        peer.footSpeed = pkt.fspd ?? 0;
      }
      peer.lastSeen = now;
    }
  }

  public update(dt: number, camera: THREE.Camera, localPos: THREE.Vector3, timeSec: number): void {
    const now = performance.now();
    const stale: string[] = [];
    const proj = new THREE.Vector3();
    const w = window.innerWidth, h = window.innerHeight;

    for (const [id, peer] of this.peers) {
      if (now - peer.lastSeen > 8500) { stale.push(id); continue; }
      const k = Math.min(1, dt * 12);
      if (peer.pos.distanceToSquared(peer.targetPos) > 1600) peer.pos.copy(peer.targetPos);
      else peer.pos.lerp(peer.targetPos, k);
      peer.yaw += angleDiff(peer.yaw, peer.targetYaw) * k;
      peer.pitch = THREE.MathUtils.lerp(peer.pitch, peer.targetPitch, k);
      peer.roll = THREE.MathUtils.lerp(peer.roll, peer.targetRoll, k);

      peer.visual.root.position.copy(peer.pos);
      peer.visual.root.rotation.set(0, peer.yaw, 0);
      peer.visual.bodyGroup.rotation.set(peer.pitch, 0, peer.roll);

      const spec = getVehicleSpec(peer.veh);
      peer.wheelSpin += (peer.speed * dt) / Math.max(0.2, spec.wheelRadius);
      for (const sw of peer.visual.spinWheels) sw.rotation.x = -peer.wheelSpin;
      for (const bm of peer.visual.brakeGlows) bm.emissiveIntensity = peer.braking ? 4.0 : 0.7;
      if (peer.visual.sirenRedMat && peer.visual.sirenBlueMat && peer.sirenOn) {
        const fl = Math.floor(timeSec * 10) % 2 === 0;
        peer.visual.sirenRedMat.emissiveIntensity = fl ? 6.0 : 0.25;
        peer.visual.sirenBlueMat.emissiveIntensity = fl ? 0.25 : 6.0;
      }

      if (peer.onFoot) {
        peer.footPos.lerp(peer.footTargetPos, Math.min(1, dt * 14));
        peer.footYaw += angleDiff(peer.footYaw, peer.footTargetYaw) * Math.min(1, dt * 14);
        peer.human.root.position.copy(peer.footPos);
        peer.human.root.rotation.y = peer.footYaw;
        peer.human.update(dt, peer.footSpeed, false);
      }

      const anchor = peer.onFoot ? peer.footPos : peer.pos;
      proj.copy(anchor);
      proj.y += peer.onFoot ? 2.15 : spec.height + 0.9;
      proj.project(camera);
      const dist = Math.round(localPos.distanceTo(anchor));
      if (proj.z > -1 && proj.z < 1 && dist < 900) {
        peer.tagEl.style.display = 'flex';
        peer.tagEl.style.left = `${(proj.x * 0.5 + 0.5) * w}px`;
        peer.tagEl.style.top = `${(-proj.y * 0.5 + 0.5) * h}px`;
        const stars = peer.wanted > 0 ? ` ${'★'.repeat(peer.wanted)}` : '';
        const horn = peer.hornOn ? ' 📯' : '';
        const vLbl = peer.onFoot ? '🚶徒步' : `${spec.icon} ${spec.name.split(' ')[0]}`;
        peer.tagEl.innerHTML = `<strong>${this.esc(peer.name)}${stars}${horn}</strong><span>${vLbl} · ${dist}m</span>`;
      } else {
        peer.tagEl.style.display = 'none';
      }
    }

    if (stale.length) {
      for (const id of stale) {
        const p = this.peers.get(id);
        if (p) {
          this.scene.remove(p.visual.root);
          this.scene.remove(p.human.root);
          p.tagEl.remove();
          this.peers.delete(id);
        }
      }
      this.onPeersChange?.();
    }
  }

  private clearPeers(): void {
    for (const p of this.peers.values()) {
      this.scene.remove(p.visual.root);
      this.scene.remove(p.human.root);
      p.tagEl.remove();
    }
    this.peers.clear();
  }

  private esc(s: string): string {
    return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));
  }
}
