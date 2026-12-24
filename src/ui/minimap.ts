import * as THREE from 'three';
import { TAMSUI_LANDMARKS } from '../config/mapBounds';
import { NpcVehicle } from '../ai/trafficSystem';
import { PoliceUnit } from '../ai/policeSystem';
import { RemotePeer } from '../net/multiplayer';
import { TamsuiWorldData } from '../world/worldData';

// GTA V-style real OSM road radar minimap
export class GtaMinimap {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private world: TamsuiWorldData;
  private zoomMeters = 420; // radar radius in real meters

  public gpsTarget: { x: number; z: number; label: string } | null = null;

  constructor(canvas: HTMLCanvasElement, world: TamsuiWorldData) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.world = world;
  }

  public toggleZoom(): void {
    this.zoomMeters = this.zoomMeters === 420 ? 950 : this.zoomMeters === 950 ? 240 : 420;
  }

  public render(
    playerPos: THREE.Vector3,
    cameraHeadingDeg: number,
    playerYaw: number,
    npcs: NpcVehicle[],
    police: PoliceUnit[],
    peers: Map<string, RemotePeer>,
    timeSec: number
  ): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.58;
    const scale = (w * 0.5) / this.zoomMeters;
    const rotRad = (cameraHeadingDeg * Math.PI) / 180;

    // Background (dark urban slate)
    ctx.fillStyle = '#182026';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-rotRad);

    // 1. Real Tamsui River Estuary polygon!
    if (this.world.riverPolyXZ.length > 2) {
      ctx.beginPath();
      for (let i = 0; i < this.world.riverPolyXZ.length; i++) {
        const rx = (this.world.riverPolyXZ[i][0] - playerPos.x) * scale;
        const rz = (this.world.riverPolyXZ[i][1] - playerPos.z) * scale;
        if (i === 0) ctx.moveTo(rx, rz);
        else ctx.lineTo(rx, rz);
      }
      ctx.closePath();
      ctx.fillStyle = '#123a56';
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // 2. Real Tamsui OSM Streets (clipped to visible radar range)
    const maxR = this.zoomMeters * 1.45;
    for (let i = 0; i < this.world.roads.length; i++) {
      const r = this.world.roads[i];
      const p = r.p;
      if (Math.abs(p[0] - playerPos.x) > maxR && Math.abs(p[p.length - 2] - playerPos.x) > maxR) {
        continue;
      }
      if (Math.abs(p[1] - playerPos.z) > maxR && Math.abs(p[p.length - 1] - playerPos.z) > maxR) {
        continue;
      }
      ctx.beginPath();
      for (let j = 0; j < p.length; j += 2) {
        const sx = (p[j] - playerPos.x) * scale;
        const sz = (p[j + 1] - playerPos.z) * scale;
        if (j === 0) ctx.moveTo(sx, sz);
        else ctx.lineTo(sx, sz);
      }
      if (r.t === 3) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3.2;
      } else if (r.t === 2) {
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.0;
      } else {
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.1;
      }
      ctx.stroke();
    }

    // 3. Landmark POI pins
    for (const poi of TAMSUI_LANDMARKS) {
      const [px, pz] = this.world.latLngToXZ(poi.lat, poi.lng);
      const sx = (px - playerPos.x) * scale;
      const sz = (pz - playerPos.z) * scale;
      if (sx * sx + sz * sz > w * w) continue;
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(sx, sz, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. GPS Waypoint line & pulsing purple pin
    if (this.gpsTarget) {
      const gx = (this.gpsTarget.x - playerPos.x) * scale;
      const gz = (this.gpsTarget.z - playerPos.z) * scale;
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(gx, gz);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.arc(gx, gz, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. NPC traffic blips
    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    for (const n of npcs) {
      const sx = (n.position.x - playerPos.x) * scale;
      const sz = (n.position.z - playerPos.z) * scale;
      if (Math.abs(sx) > w * 0.7 || Math.abs(sz) > h * 0.7) continue;
      ctx.fillRect(sx - 1.5, sz - 1.5, 3, 3);
    }

    // 6. Flashing Police blips!
    const flash = Math.floor(timeSec * 8) % 2 === 0;
    for (const u of police) {
      const sx = (u.position.x - playerPos.x) * scale;
      const sz = (u.position.z - playerPos.z) * scale;
      ctx.fillStyle = flash ? '#ef4444' : '#3b82f6';
      ctx.beginPath();
      ctx.arc(sx, sz, u.isHeli ? 5.5 : 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // 7. Online Multiplayer Friends (bright cyan diamonds!)
    for (const p of peers.values()) {
      const pos = p.onFoot ? p.footPos : p.pos;
      const sx = (pos.x - playerPos.x) * scale;
      const sz = (pos.z - playerPos.z) * scale;
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(sx, sz, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.restore();

    // 8. North Compass Badge on perimeter
    const northAng = -rotRad - Math.PI / 2;
    const nx = cx + Math.cos(northAng) * (w * 0.44);
    const ny = cy + Math.sin(northAng) * (h * 0.41);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(nx, ny, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 0.5);

    // 9. Player GTA directional triangle arrow
    const relYaw = -playerYaw - rotRad;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(relYaw);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6.5, 7);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-6.5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
