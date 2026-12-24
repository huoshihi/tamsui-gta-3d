import {
  M_PER_DEG_LAT,
  M_PER_DEG_LNG,
  TAMSUI_BBOX,
  TAMSUI_ORIGIN,
  TAMSUI_RIVER_LATLNG,
} from '../config/mapBounds';
import {
  BakedWorldJson,
  RichBuilding,
  TrafficSignalSpec,
  WorldRoad,
  WorldWalkway,
} from '../types';

export interface RoadNode {
  key: string;
  x: number;
  z: number;
  edges: RoadEdge[];
}

export interface RoadEdge {
  road: WorldRoad;
  from: RoadNode;
  to: RoadNode;
  points: [number, number][];
  segLens: number[];
  totalLen: number;
}

export class TamsuiWorldData {
  public loaded = false;
  public roads: WorldRoad[] = [];
  public walkways: WorldWalkway[] = [];
  public buildings: RichBuilding[] = [];
  public signals: TrafficSignalSpec[] = [];
  public roadNodes = new Map<string, RoadNode>();
  public roadEdges: RoadEdge[] = [];
  public majorEdges: RoadEdge[] = [];
  public riverPolyXZ: [number, number][] = [];

  private elevRows = 0;
  private elevCols = 0;
  private elevData: number[] = [];
  private buildingGrid = new Map<string, RichBuilding[]>();
  private roadGrid = new Map<string, WorldRoad[]>();
  private readonly CELL_SIZE = 120;

  public readonly minX: number;
  public readonly maxX: number;
  public readonly minZ: number;
  public readonly maxZ: number;

  constructor() {
    const [minX, maxZ] = this.latLngToXZ(TAMSUI_BBOX.south, TAMSUI_BBOX.west);
    const [maxX, minZ] = this.latLngToXZ(TAMSUI_BBOX.north, TAMSUI_BBOX.east);
    this.minX = minX;
    this.maxX = maxX;
    this.minZ = minZ;
    this.maxZ = maxZ;
    this.riverPolyXZ = TAMSUI_RIVER_LATLNG.map(([lat, lng]) => this.latLngToXZ(lat, lng));
  }

  public latLngToXZ(lat: number, lng: number): [number, number] {
    return [
      (lng - TAMSUI_ORIGIN.lng) * M_PER_DEG_LNG,
      -(lat - TAMSUI_ORIGIN.lat) * M_PER_DEG_LAT,
    ];
  }

  public xzToLatLng(x: number, z: number): { lat: number; lng: number } {
    return {
      lat: TAMSUI_ORIGIN.lat - z / M_PER_DEG_LAT,
      lng: TAMSUI_ORIGIN.lng + x / M_PER_DEG_LNG,
    };
  }

  public async load(): Promise<void> {
    const res = await fetch('./data/tamsui_world.json');
    if (!res.ok) throw new Error('Failed to load tamsui_world.json: ' + res.status);
    const json = (await res.json()) as BakedWorldJson;

    this.elevRows = json.elev.rows;
    this.elevCols = json.elev.cols;
    this.elevData = json.elev.data;
    this.roads = json.roads;
    this.walkways = json.walkways;
    this.buildings = json.buildings.map((b) => ({
      minX: b[0],
      minZ: b[1],
      maxX: b[2],
      maxZ: b[3],
      height: b[4] ?? 14,
      style: b[5] ?? 1,
    }));
    this.signals = (json.signals || []).map((s) => ({
      x: s[0],
      z: s[1],
      yaw: s[2],
    }));

    this.buildSpatialIndexes();
    this.buildRoadGraph();
    this.loaded = true;
  }

  private cellKey(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  private buildSpatialIndexes(): void {
    for (const b of this.buildings) {
      const x0 = Math.floor(b.minX / this.CELL_SIZE);
      const x1 = Math.floor(b.maxX / this.CELL_SIZE);
      const z0 = Math.floor(b.minZ / this.CELL_SIZE);
      const z1 = Math.floor(b.maxZ / this.CELL_SIZE);
      for (let cx = x0; cx <= x1; cx++) {
        for (let cz = z0; cz <= z1; cz++) {
          const k = this.cellKey(cx, cz);
          let arr = this.buildingGrid.get(k);
          if (!arr) {
            arr = [];
            this.buildingGrid.set(k, arr);
          }
          arr.push(b);
        }
      }
    }

    for (const r of this.roads) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < r.p.length; i += 2) {
        const x = r.p[i], z = r.p[i + 1];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
      const x0 = Math.floor(minX / this.CELL_SIZE);
      const x1 = Math.floor(maxX / this.CELL_SIZE);
      const z0 = Math.floor(minZ / this.CELL_SIZE);
      const z1 = Math.floor(maxZ / this.CELL_SIZE);
      for (let cx = x0; cx <= x1; cx++) {
        for (let cz = z0; cz <= z1; cz++) {
          const k = this.cellKey(cx, cz);
          let arr = this.roadGrid.get(k);
          if (!arr) {
            arr = [];
            this.roadGrid.set(k, arr);
          }
          arr.push(r);
        }
      }
    }
  }

  private getOrCreateNode(x: number, z: number): RoadNode {
    const key = `${Math.round(x / 3)}_${Math.round(z / 3)}`;
    let node = this.roadNodes.get(key);
    if (!node) {
      node = { key, x, z, edges: [] };
      this.roadNodes.set(key, node);
    }
    return node;
  }

  private buildRoadGraph(): void {
    for (const r of this.roads) {
      const pts: [number, number][] = [];
      for (let i = 0; i < r.p.length; i += 2) pts.push([r.p[i], r.p[i + 1]]);
      if (pts.length < 2) continue;

      const addDir = (directedPts: [number, number][]) => {
        const segLens: number[] = [];
        let totalLen = 0;
        for (let i = 1; i < directedPts.length; i++) {
          const d = Math.hypot(
            directedPts[i][0] - directedPts[i - 1][0],
            directedPts[i][1] - directedPts[i - 1][1]
          );
          segLens.push(d);
          totalLen += d;
        }
        if (totalLen < 12) return;
        const from = this.getOrCreateNode(directedPts[0][0], directedPts[0][1]);
        const to = this.getOrCreateNode(
          directedPts[directedPts.length - 1][0],
          directedPts[directedPts.length - 1][1]
        );
        const edge: RoadEdge = { road: r, from, to, points: directedPts, segLens, totalLen };
        from.edges.push(edge);
        this.roadEdges.push(edge);
        if (r.t >= 2) this.majorEdges.push(edge);
      };

      if (r.ow === 1) addDir(pts);
      else if (r.ow === -1) addDir([...pts].reverse());
      else {
        addDir(pts);
        addDir([...pts].reverse());
      }
    }
  }

  // Raw terrain elevation (without bridge deck) — used by terrain mesh
  public getRawTerrainElevation(x: number, z: number): number {
    if (!this.elevData.length) return 3;
    const { lat, lng } = this.xzToLatLng(x, z);
    const rf =
      ((lat - TAMSUI_BBOX.south) / (TAMSUI_BBOX.north - TAMSUI_BBOX.south)) *
      (this.elevRows - 1);
    const cf =
      ((lng - TAMSUI_BBOX.west) / (TAMSUI_BBOX.east - TAMSUI_BBOX.west)) *
      (this.elevCols - 1);

    const r0 = Math.max(0, Math.min(this.elevRows - 2, Math.floor(rf)));
    const c0 = Math.max(0, Math.min(this.elevCols - 2, Math.floor(cf)));
    const fr = Math.max(0, Math.min(1, rf - r0));
    const fc = Math.max(0, Math.min(1, cf - c0));

    const v00 = this.elevData[r0 * this.elevCols + c0] ?? 0;
    const v01 = this.elevData[r0 * this.elevCols + (c0 + 1)] ?? 0;
    const v10 = this.elevData[(r0 + 1) * this.elevCols + c0] ?? 0;
    const v11 = this.elevData[(r0 + 1) * this.elevCols + (c0 + 1)] ?? 0;

    const top = v00 * (1 - fc) + v01 * fc;
    const bot = v10 * (1 - fc) + v11 * fc;
    // Gently scale dramatic steep foothills slightly so driving feels smooth & GTA-like
    return Math.max(0, (top * (1 - fr) + bot * fr) * 0.65);
  }

  // Driving/walking surface height (terrain + Danjiang Bridge elevated deck!)
  public getElevation(x: number, z: number): number {
    let h = this.getRawTerrainElevation(x, z);
    const { lat, lng } = this.xzToLatLng(x, z);
    const bridgeH = this.getDanjiangBridgeDeckHeight(lat, lng);
    if (bridgeH > h) h = bridgeH;
    return h;
  }

  public getDanjiangBridgeDeckHeight(lat: number, lng: number): number {
    const aLat = 25.18063, aLng = 121.42038;
    const bLat = 25.16761, bLng = 121.41418;
    const dx = (lng - aLng) * M_PER_DEG_LNG;
    const dz = -(lat - aLat) * M_PER_DEG_LAT;
    const sx = (bLng - aLng) * M_PER_DEG_LNG;
    const sz = -(bLat - aLat) * M_PER_DEG_LAT;
    const len2 = sx * sx + sz * sz;
    const t = Math.max(0, Math.min(1, (dx * sx + dz * sz) / len2));
    const px = sx * t;
    const pz = sz * t;
    const perpDist = Math.hypot(dx - px, dz - pz);
    if (perpDist < 48 && t > 0 && t < 1) {
      // Smooth continuous cosine-bell arch from 0m at both banks up to 22m at river center (zero cliff step!)
      const lateralBlend = perpDist < 26 ? 1 : Math.max(0, 1 - (perpDist - 26) / 22);
      const arch = Math.pow(Math.sin(t * Math.PI), 1.35) * 22;
      return arch * lateralBlend;
    }
    return -10;
  }

  public getTerrainSlope(x: number, z: number, yaw: number): { pitch: number; roll: number } {
    const step = 3.0;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);

    const hF = this.getElevation(x + fx * step, z + fz * step);
    const hB = this.getElevation(x - fx * step, z - fz * step);
    const hR = this.getElevation(x + rx * step, z + rz * step);
    const hL = this.getElevation(x - rx * step, z - rz * step);

    return {
      pitch: Math.max(-0.28, Math.min(0.28, Math.atan2(hF - hB, step * 2))),
      roll: Math.max(-0.2, Math.min(0.2, Math.atan2(hL - hR, step * 2))),
    };
  }

  public isWater(x: number, z: number): boolean {
    const { lat, lng } = this.xzToLatLng(x, z);
    if (this.getDanjiangBridgeDeckHeight(lat, lng) > 2) return false;
    const poly = this.riverPolyXZ;
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], zi = poly[i][1];
      const xj = poly[j][0], zj = poly[j][1];
      const intersect =
        zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  public resolveBuildingCollision(
    x: number,
    z: number,
    radius: number
  ): { hit: boolean; pushX: number; pushZ: number } {
    const cx = Math.floor(x / this.CELL_SIZE);
    const cz = Math.floor(z / this.CELL_SIZE);
    let hit = false;
    let totalPushX = 0;
    let totalPushZ = 0;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = this.buildingGrid.get(this.cellKey(cx + dx, cz + dz));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          const closestX = Math.max(b.minX, Math.min(x, b.maxX));
          const closestZ = Math.max(b.minZ, Math.min(z, b.maxZ));
          const ox = x - closestX;
          const oz = z - closestZ;
          const dist2 = ox * ox + oz * oz;

          if (dist2 < radius * radius) {
            hit = true;
            if (dist2 > 1e-6) {
              const dist = Math.sqrt(dist2);
              const overlap = radius - dist;
              totalPushX += (ox / dist) * overlap;
              totalPushZ += (oz / dist) * overlap;
            } else {
              const dL = Math.abs(x - b.minX);
              const dR = Math.abs(b.maxX - x);
              const dT = Math.abs(z - b.minZ);
              const dB = Math.abs(b.maxZ - z);
              const m = Math.min(dL, dR, dT, dB);
              if (m === dL) totalPushX -= dL + radius;
              else if (m === dR) totalPushX += dR + radius;
              else if (m === dT) totalPushZ -= dT + radius;
              else totalPushZ += dB + radius;
            }
          }
        }
      }
    }
    return { hit, pushX: totalPushX, pushZ: totalPushZ };
  }

  public findNearestRoad(
    x: number,
    z: number,
    maxDist = 140
  ): { name: string; x: number; z: number; yaw: number; dist: number } | null {
    const cx = Math.floor(x / this.CELL_SIZE);
    const cz = Math.floor(z / this.CELL_SIZE);
    let bestD2 = maxDist * maxDist;
    let bestName = '';
    let bestX = x;
    let bestZ = z;
    let bestYaw = 0;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = this.roadGrid.get(this.cellKey(cx + dx, cz + dz));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const r = list[i];
          const p = r.p;
          for (let j = 0; j < p.length - 2; j += 2) {
            const ax = p[j], az = p[j + 1];
            const bx = p[j + 2], bz = p[j + 3];
            const vx = bx - ax, vz = bz - az;
            const l2 = vx * vx + vz * vz;
            if (l2 < 1e-4) continue;
            const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2));
            const px = ax + vx * t;
            const pz = az + vz * t;
            const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
            if (d2 < bestD2) {
              bestD2 = d2;
              bestName = r.n;
              bestX = px;
              bestZ = pz;
              bestYaw = Math.atan2(-vx, -vz);
            }
          }
        }
      }
    }

    if (bestD2 >= maxDist * maxDist) return null;
    return {
      name: bestName || '淡水市區道路',
      x: bestX,
      z: bestZ,
      yaw: bestYaw,
      dist: Math.sqrt(bestD2),
    };
  }

  public getDistrictName(x: number, z: number): string {
    const { lat, lng } = this.xzToLatLng(x, z);
    if (this.isWater(x, z)) return '淡水河水域';
    if (lng < 121.425 && lat < 25.171) return '八里・挖子尾';
    if (lng < 121.423 && lat >= 25.171 && lat < 25.181) return '淡江大橋・沙崙南';
    if (lng < 121.425 && lat >= 25.181) return '漁人碼頭・沙崙';
    if (lat >= 25.183 && lng >= 121.430) return '淡海新市鎮・萬家福';
    if (lat >= 25.172 && lat < 25.183 && lng >= 121.445) return '淡江大學・水源街';
    if (lat < 25.164 && lng >= 121.448) return '竿蓁林・紅樹林';
    if (lat >= 25.166 && lat < 25.174 && lng >= 121.434 && lng < 121.448) return '淡水老街・中正路';
    return '新北市淡水區';
  }
}
