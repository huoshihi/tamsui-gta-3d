import * as THREE from 'three';
import { TimeOfDay } from '../types';
import { TamsuiWorldData } from './worldData';

interface BuildingBucket {
  pos: number[];
  norm: number[];
  uv: number[];
  idx: number[];
  vCount: number;
}

function makeBucket(): BuildingBucket {
  return { pos: [], norm: [], uv: [], idx: [], vCount: 0 };
}

function pushQuad(
  b: BuildingBucket,
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number],
  n: [number, number, number],
  uSpan: number,
  vSpan: number
): void {
  const base = b.vCount;
  b.pos.push(...p0, ...p1, ...p2, ...p3);
  b.norm.push(...n, ...n, ...n, ...n);
  b.uv.push(0, 0, uSpan, 0, uSpan, vSpan, 0, vSpan);
  b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  b.vCount += 4;
}

function bucketToMesh(b: BuildingBucket, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  geo.setIndex(b.idx);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// High-res procedural Taiwanese Asphalt road texture (crisp at 1m from camera!)
function makeAsphaltTexture(lanes: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Dark weathered Taiwan asphalt base + fine aggregate speckle
  ctx.fillStyle = '#252930';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16000; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const shade = 26 + Math.floor(Math.abs(Math.sin(i * 3.17)) * 34);
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    ctx.fillRect(Math.abs(x) * 512, Math.abs(y) * 512, 2, 2);
  }

  // Subtle dark tire wear tracks in each lane
  ctx.fillStyle = 'rgba(10,12,16,0.22)';
  ctx.fillRect(110, 0, 70, 512);
  ctx.fillRect(332, 0, 70, 512);

  // Concrete sidewalks / shoulders on outer edges
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, 0, 28, 512);
  ctx.fillRect(484, 0, 28, 512);

  // Authentic Taiwan RED no-parking curb stripe (紅線) + white road edge line!
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(28, 0, 8, 512);
  ctx.fillRect(476, 0, 8, 512);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(42, 0, 7, 512);
  ctx.fillRect(463, 0, 7, 512);

  // Center double yellow lines (台灣雙黃線)
  ctx.fillStyle = '#facc15';
  ctx.fillRect(247, 0, 6, 512);
  ctx.fillRect(259, 0, 6, 512);

  // Dashed white lane dividers for multi-lane arterials/highways
  if (lanes >= 2) {
    ctx.fillStyle = '#f1f5f9';
    for (let y = 20; y < 512; y += 128) {
      ctx.fillRect(148, y, 5, 64);
      ctx.fillRect(359, y, 5, 64);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// High-res Taiwanese Architectural Facade Textures (with separate emissive night window map!)
function makeBuildingMaterials(style: number): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const ec = document.createElement('canvas');
  ec.width = 512;
  ec.height = 512;
  const ectx = ec.getContext('2d')!;
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 512, 512);

  if (style === 0) {
    // Style 0: 淡水老街紅磚騎樓 (Photorealistic dark weathered red brick + reflective glass windows + balconies)
    ctx.fillStyle = '#733428';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 14) {
      ctx.fillStyle = 'rgba(30,12,8,0.28)';
      ctx.fillRect(0, y, 512, 2);
      for (let x = (y % 28 === 0 ? 0 : 16); x < 512; x += 32) {
        ctx.fillStyle = ((x + y) % 64 === 0) ? 'rgba(160,80,58,0.22)' : 'rgba(30,12,8,0.22)';
        ctx.fillRect(x, y, 2, 14);
      }
    }
    for (let fy = 0; fy < 512; fy += 128) {
      // Concrete floor cornice + dark shadow underneath
      ctx.fillStyle = '#a89b8a';
      ctx.fillRect(0, fy, 512, 12);
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.fillRect(0, fy + 12, 512, 6);
      for (let wx = 32; wx < 480; wx += 96) {
        ctx.fillStyle = '#241a15';
        ctx.fillRect(wx - 4, fy + 26, 62, 74);
        const lit = ((wx * 7 + fy * 3) % 5) === 0;
        const grad = ctx.createLinearGradient(wx, fy + 30, wx + 54, fy + 96);
        if (lit) {
          grad.addColorStop(0, '#c89552');
          grad.addColorStop(1, '#755028');
        } else {
          grad.addColorStop(0, '#26384a');
          grad.addColorStop(0.5, '#172330');
          grad.addColorStop(1, '#0e1722');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(wx, fy + 30, 54, 66);
        // Glass specular reflection diagonal + aluminum mullions
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(wx + 4, fy + 32, 14, 62);
        ctx.fillStyle = '#332822';
        ctx.fillRect(wx + 26, fy + 30, 3, 66);
        ctx.fillRect(wx, fy + 62, 54, 3);
        if (lit) {
          ectx.fillStyle = '#d99648';
          ectx.fillRect(wx, fy + 30, 54, 66);
        }
      }
    }
  } else if (style === 1) {
    // Style 1: 台灣經典二丁掛磁磚公寓 (Weathered stone-beige tiles + dark reflective windows + AC units)
    ctx.fillStyle = '#a8a298';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(45,42,38,0.22)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 512; y += 16) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
    }
    for (let fy = 0; fy < 512; fy += 128) {
      ctx.fillStyle = '#7c828c';
      ctx.fillRect(0, fy, 512, 11);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(0, fy + 11, 512, 6);
      for (let wx = 26; wx < 480; wx += 96) {
        ctx.fillStyle = '#2c3440';
        ctx.fillRect(wx - 3, fy + 24, 66, 64);
        const lit = ((wx * 11 + fy * 5) % 4) === 0;
        const grad = ctx.createLinearGradient(wx, fy + 27, wx + 60, fy + 85);
        if (lit) {
          grad.addColorStop(0, '#d8b46c');
          grad.addColorStop(1, '#7a5e32');
        } else {
          grad.addColorStop(0, '#2a3d52');
          grad.addColorStop(1, '#121b26');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(wx, fy + 27, 60, 58);
        ctx.fillStyle = 'rgba(255,255,255,0.11)';
        ctx.fillRect(wx + 5, fy + 29, 14, 54);
        ctx.fillStyle = '#475569';
        ctx.fillRect(wx + 29, fy + 27, 3, 58);
        // AC compressor unit below window
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(wx + 6, fy + 92, 24, 18);
        ctx.fillStyle = '#334155';
        ctx.beginPath(); ctx.arc(wx + 18, fy + 101, 6, 0, Math.PI * 2); ctx.fill();
        if (lit) {
          ectx.fillStyle = '#e5b864';
          ectx.fillRect(wx, fy + 27, 60, 58);
        }
      }
    }
  } else if (style === 2) {
    // Style 2: 淡海新市鎮現代玻璃大樓 (Modern Danhai High-Rise Residential/Commercial)
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, 0, 512, 512);
    for (let fy = 0; fy < 512; fy += 128) {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, fy, 512, 18);
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, fy + 18, 512, 8);
      for (let wx = 18; wx < 500; wx += 82) {
        const lit = ((wx * 13 + fy * 7) % 3) === 0;
        ctx.fillStyle = lit ? '#bae6fd' : '#1e3a52';
        ctx.fillRect(wx, fy + 28, 68, 86);
        // Glass reflection diagonal streak
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(wx + 4, fy + 32, 16, 78);
        if (lit) {
          ectx.fillStyle = '#bae6fd';
          ectx.fillRect(wx, fy + 28, 68, 86);
        }
      }
    }
  } else {
    // Style 3: 淡江大學／公設建築 (Warm Sandstone & Horizontal Campus Ribbon Windows)
    ctx.fillStyle = '#d6c7b2';
    ctx.fillRect(0, 0, 512, 512);
    for (let fy = 0; fy < 512; fy += 128) {
      ctx.fillStyle = '#a8967e';
      ctx.fillRect(0, fy, 512, 14);
      ctx.fillStyle = '#1f2d3d';
      ctx.fillRect(16, fy + 34, 480, 62);
      for (let wx = 16; wx < 496; wx += 60) {
        ctx.fillStyle = '#d6c7b2';
        ctx.fillRect(wx, fy + 34, 6, 62);
        if (((wx + fy) % 120) === 0) {
          ectx.fillStyle = '#fde68a';
          ectx.fillRect(wx + 6, fy + 36, 52, 58);
        }
      }
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  map.colorSpace = THREE.SRGBColorSpace;

  const emap = new THREE.CanvasTexture(ec);
  emap.wrapS = THREE.RepeatWrapping;
  emap.wrapT = THREE.RepeatWrapping;
  emap.colorSpace = THREE.SRGBColorSpace;

  return new THREE.MeshStandardMaterial({
    map,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: emap,
    emissiveIntensity: 0.45,
    roughness: style === 2 ? 0.35 : 0.78,
    metalness: style === 2 ? 0.35 : 0.08,
  });
}

// Crisp Procedural Taiwanese Street Sign Texture (台灣招牌!)
function makeTaiwanSignMat(label: string, bg: string, fg: string): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 384);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 118, 374);
  ctx.fillStyle = fg;
  ctx.font = '900 54px "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const chars = [...label];
  const step = 330 / Math.max(1, chars.length);
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, 64, 34 + step * (idx + 0.5));
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: tex,
    emissive: new THREE.Color(bg),
    emissiveMap: tex,
    emissiveIntensity: 0.65,
    roughness: 0.35,
  });
}

export class TamsuiWorldMesh {
  public group = new THREE.Group();
  public buildingMats: THREE.MeshStandardMaterial[] = [];
  public signMats: THREE.MeshStandardMaterial[] = [];
  public lampGlowMat!: THREE.MeshStandardMaterial;
  public waterMesh!: THREE.Mesh;
  private waterTex!: THREE.CanvasTexture;

  constructor(scene: THREE.Scene, world: TamsuiWorldData) {
    this.buildTerrain(world);
    this.buildWater(world);
    this.buildRoads(world);
    this.buildBuildingsAndSigns(world);
    this.buildDanjiangBridge(world);
    this.buildLoversBridge(world);
    this.buildStreetFurniture(world);
    scene.add(this.group);
  }

  private buildTerrain(world: TamsuiWorldData): void {
    const w = world.maxX - world.minX;
    const d = world.maxZ - world.minZ;
    const segX = 130;
    const segZ = 100;
    const geo = new THREE.PlaneGeometry(w + 1600, d + 1600, segX, segZ);
    geo.rotateX(-Math.PI / 2);

    const cx = (world.minX + world.maxX) * 0.5;
    const cz = (world.minZ + world.maxZ) * 0.5;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const col = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + cx;
      const wz = pos.getZ(i) + cz;
      const inRiver = world.isWater(wx, wz);
      const h = inRiver ? -2.8 : world.getRawTerrainElevation(wx, wz);
      pos.setXYZ(i, wx, h - 0.16, wz);

      if (inRiver) {
        col.setHex(0x1b3847);
      } else if (h > 36) {
        // Lush emerald Datun / Guanyinshan foothills!
        col.setHex(0x3a5f3b);
      } else if (h > 14) {
        // Suburban hillside Tamsui (Tamkang / Danxin)
        col.setHex(0x526352);
      } else {
        // Coastal urban concrete / waterfront plazas
        col.setHex(0x646b73);
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    // Rich procedural urban concrete + hillside grass grain texture on terrain (eliminates flat gray floor!)
    const tc = document.createElement('canvas');
    tc.width = 256;
    tc.height = 256;
    const tctx = tc.getContext('2d')!;
    tctx.fillStyle = '#c8ccd0';
    tctx.fillRect(0, 0, 256, 256);
    tctx.strokeStyle = 'rgba(60,70,80,0.22)';
    tctx.lineWidth = 2;
    for (let g = 0; g < 256; g += 32) {
      tctx.beginPath(); tctx.moveTo(g, 0); tctx.lineTo(g, 256); tctx.stroke();
      tctx.beginPath(); tctx.moveTo(0, g); tctx.lineTo(256, g); tctx.stroke();
    }
    for (let i = 0; i < 4500; i++) {
      const gx = Math.abs((Math.sin(i * 12.98) * 43758.5) % 1) * 256;
      const gy = Math.abs((Math.sin(i * 78.23) * 43758.5) % 1) * 256;
      tctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(20,30,40,0.12)';
      tctx.fillRect(gx, gy, 3, 3);
    }
    const terrainTex = new THREE.CanvasTexture(tc);
    terrainTex.wrapS = THREE.RepeatWrapping;
    terrainTex.wrapT = THREE.RepeatWrapping;
    terrainTex.repeat.set(220, 180);
    terrainTex.colorSpace = THREE.SRGBColorSpace;

    const mat = new THREE.MeshStandardMaterial({
      map: terrainTex,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.04,
    });
    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    this.group.add(terrain);
  }

  private buildWater(world: TamsuiWorldData): void {
    // Animated subtle water ripples canvas normal/albedo
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#154d6d';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 600; i++) {
      const x = (i * 73) % 256;
      const y = (i * 41) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(125,211,252,0.14)' : 'rgba(12,42,64,0.22)';
      ctx.fillRect(x, y, 22, 3);
    }
    this.waterTex = new THREE.CanvasTexture(c);
    this.waterTex.wrapS = THREE.RepeatWrapping;
    this.waterTex.wrapT = THREE.RepeatWrapping;
    this.waterTex.repeat.set(90, 90);
    this.waterTex.colorSpace = THREE.SRGBColorSpace;

    const w = world.maxX - world.minX + 3500;
    const d = world.maxZ - world.minZ + 3500;
    const geo = new THREE.PlaneGeometry(w, d);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshPhysicalMaterial({
      map: this.waterTex,
      color: 0x1e6b8f,
      roughness: 0.14,
      metalness: 0.45,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.92,
    });
    this.waterMesh = new THREE.Mesh(geo, mat);
    this.waterMesh.position.set(
      (world.minX + world.maxX) * 0.5,
      0.15,
      (world.minZ + world.maxZ) * 0.5
    );
    this.waterMesh.receiveShadow = true;
    this.group.add(this.waterMesh);
  }

  private buildRoads(world: TamsuiWorldData): void {
    const buckets: [BuildingBucket, BuildingBucket, BuildingBucket] = [
      makeBucket(), // tier 1 local
      makeBucket(), // tier 2 arterial
      makeBucket(), // tier 3 highway & bridge
    ];

    for (const r of world.roads) {
      const tierIdx = Math.max(0, Math.min(2, r.t - 1));
      const halfW = r.t === 3 ? 6.8 : r.t === 2 ? 5.2 : 3.5;
      const yOff = r.t === 3 ? 0.24 : r.t === 2 ? 0.18 : 0.12;
      const b = buckets[tierIdx];
      const p = r.p;

      let vAccum = 0;
      for (let i = 0; i < p.length - 2; i += 2) {
        const ax0 = p[i], az0 = p[i + 1];
        const bx0 = p[i + 2], bz0 = p[i + 3];
        const totalDx = bx0 - ax0, totalDz = bz0 - az0;
        const totalLen = Math.hypot(totalDx, totalDz);
        if (totalLen < 0.5) continue;
        const rx = (-totalDz / totalLen) * halfW;
        const rz = (totalDx / totalLen) * halfW;

        // Subdivide long segments (e.g. Danjiang Bridge & Tamkang hills) so roads conform smoothly!
        const steps = Math.max(1, Math.ceil(totalLen / 18));
        for (let s = 0; s < steps; s++) {
          const t0 = s / steps;
          const t1 = (s + 1) / steps;
          const ax = ax0 + totalDx * t0, az = az0 + totalDz * t0;
          const bx = ax0 + totalDx * t1, bz = az0 + totalDz * t1;
          const segLen = totalLen / steps;
          const ay = world.getElevation(ax, az) + yOff;
          const by = world.getElevation(bx, bz) + yOff;

          const vNext = vAccum + segLen / 12;
          const base = b.vCount;
          b.pos.push(
            ax - rx, ay, az - rz,
            ax + rx, ay, az + rz,
            bx + rx, by, bz + rz,
            bx - rx, by, bz - rz
          );
          b.norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
          b.uv.push(0, vAccum, 1, vAccum, 1, vNext, 0, vNext);
          b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          b.vCount += 4;
          vAccum = vNext;
        }
      }
    }

    const mats = [
      new THREE.MeshStandardMaterial({ map: makeAsphaltTexture(1), roughness: 0.85, metalness: 0.05 }),
      new THREE.MeshStandardMaterial({ map: makeAsphaltTexture(2), roughness: 0.82, metalness: 0.06 }),
      new THREE.MeshStandardMaterial({ map: makeAsphaltTexture(2), roughness: 0.78, metalness: 0.08 }),
    ];

    for (let i = 0; i < 3; i++) {
      if (buckets[i].vCount > 0) {
        const m = bucketToMesh(buckets[i], mats[i]);
        m.castShadow = false;
        this.group.add(m);
      }
    }
  }

  private buildBuildingsAndSigns(world: TamsuiWorldData): void {
    const buckets = [makeBucket(), makeBucket(), makeBucket(), makeBucket()];
    const roofBucket = makeBucket();

    for (let i = 0; i < 4; i++) {
      this.buildingMats.push(makeBuildingMaterials(i));
    }
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9, metalness: 0.08 });

    // Collect sign positions along dense streetfronts
    const signSpots: { x: number; y: number; z: number; rotY: number }[] = [];

    for (let i = 0; i < world.buildings.length; i++) {
      const b = world.buildings[i];
      const cx = (b.minX + b.maxX) * 0.5;
      const cz = (b.minZ + b.maxZ) * 0.5;
      if (world.isWater(cx, cz)) continue;

      const baseY = world.getRawTerrainElevation(cx, cz) - 1.2;
      const topY = baseY + b.height + 1.2;
      const w = b.maxX - b.minX;
      const d = b.maxZ - b.minZ;
      const uW = Math.max(1, Math.round(w / 10));
      const uD = Math.max(1, Math.round(d / 10));
      const vH = Math.max(1, Math.round(b.height / 11));

      const bucket = buckets[Math.max(0, Math.min(3, b.style))];
      // 4 textured walls
      pushQuad(bucket, [b.minX, baseY, b.maxZ], [b.maxX, baseY, b.maxZ], [b.maxX, topY, b.maxZ], [b.minX, topY, b.maxZ], [0, 0, 1], uW, vH);
      pushQuad(bucket, [b.maxX, baseY, b.minZ], [b.minX, baseY, b.minZ], [b.minX, topY, b.minZ], [b.maxX, topY, b.minZ], [0, 0, -1], uW, vH);
      pushQuad(bucket, [b.maxX, baseY, b.maxZ], [b.maxX, baseY, b.minZ], [b.maxX, topY, b.minZ], [b.maxX, topY, b.maxZ], [1, 0, 0], uD, vH);
      pushQuad(bucket, [b.minX, baseY, b.minZ], [b.minX, baseY, b.maxZ], [b.minX, topY, b.maxZ], [b.minX, topY, b.minZ], [-1, 0, 0], uD, vH);
      // Roof
      pushQuad(roofBucket, [b.minX, topY, b.maxZ], [b.maxX, topY, b.maxZ], [b.maxX, topY, b.minZ], [b.minX, topY, b.minZ], [0, 1, 0], 1, 1);

      // Attach colorful hanging Taiwanese vertical shop signs to Old Street & mid-rise buildings!
      if ((b.style === 0 || b.style === 1) && i % 3 === 0 && signSpots.length < 280) {
        signSpots.push({
          x: b.maxX + 0.65,
          y: baseY + Math.min(b.height - 1.5, 6.2),
          z: cz,
          rotY: 0,
        });
      }
    }

    // Auto-fill authentic Taiwanese streetfront shophouses (騎樓街屋 + 招牌!) along arterial Tamsui roads where OSM footprints are sparse!
    let fillCount = 0;
    for (let rIdx = 0; rIdx < world.roads.length && fillCount < 420; rIdx++) {
      const r = world.roads[rIdx];
      if (r.t < 2 || r.br === 1 || (r.n && r.n.includes('淡江大橋'))) continue;
      const p = r.p;
      for (let i = 0; i < p.length - 2 && fillCount < 420; i += 2) {
        const ax = p[i], az = p[i + 1];
        const bx = p[i + 2], bz = p[i + 3];
        const dx = bx - ax, dz = bz - az;
        const len = Math.hypot(dx, dz);
        if (len < 22) continue;
        const rx = -dz / len, rz = dx / len;
        const yaw = Math.atan2(-dx, -dz);

        for (const side of [-1, 1]) {
          const mx = (ax + bx) * 0.5 + rx * (r.t === 3 ? 16.5 : 13.5) * side;
          const mz = (az + bz) * 0.5 + rz * (r.t === 3 ? 16.5 : 13.5) * side;
          if (world.isWater(mx, mz)) continue;
          // Skip if another road or OSM building already occupies this spot (clean setback from intersections!)
          const nr = world.findNearestRoad(mx, mz, 13.5);
          if (nr) continue;
          if (world.resolveBuildingCollision(mx, mz, 9.5).hit) continue;

          const bw = 9 + ((rIdx * 7 + i * 3) % 7);
          const bd = 9 + ((rIdx * 5 + i) % 5);
          const bh = 10 + ((rIdx * 13 + i * 7 + (side > 0 ? 5 : 0)) % 14);
          const by = world.getRawTerrainElevation(mx, mz) - 1.2;
          const topY = by + bh + 1.2;
          const styleIdx = (rIdx + i) % 3 === 0 ? 0 : (rIdx + i) % 3 === 1 ? 1 : 2;
          const bucket = buckets[styleIdx];

          const minX = mx - bw * 0.5, maxX = mx + bw * 0.5;
          const minZ = mz - bd * 0.5, maxZ = mz + bd * 0.5;
          const uW = Math.max(1, Math.round(bw / 9));
          const uD = Math.max(1, Math.round(bd / 9));
          const vH = Math.max(1, Math.round(bh / 10));
          pushQuad(bucket, [minX, by, maxZ], [maxX, by, maxZ], [maxX, topY, maxZ], [minX, topY, maxZ], [0, 0, 1], uW, vH);
          pushQuad(bucket, [maxX, by, minZ], [minX, by, minZ], [minX, topY, minZ], [maxX, topY, minZ], [0, 0, -1], uW, vH);
          pushQuad(bucket, [maxX, by, maxZ], [maxX, by, minZ], [maxX, topY, minZ], [maxX, topY, maxZ], [1, 0, 0], uD, vH);
          pushQuad(bucket, [minX, by, minZ], [minX, by, maxZ], [minX, topY, maxZ], [minX, topY, minZ], [-1, 0, 0], uD, vH);
          pushQuad(roofBucket, [minX, topY, maxZ], [maxX, topY, maxZ], [maxX, topY, minZ], [minX, topY, minZ], [0, 1, 0], 1, 1);

          // Hanging neon Taiwan sign facing the street!
          if (fillCount % 2 === 0) {
            signSpots.push({
              x: mx - rx * (bw * 0.52) * side,
              y: by + 6.4,
              z: mz - rz * (bd * 0.52) * side,
              rotY: yaw,
            });
          }
          fillCount++;
        }
      }
    }

    for (let i = 0; i < 4; i++) {
      if (buckets[i].vCount > 0) this.group.add(bucketToMesh(buckets[i], this.buildingMats[i]));
    }
    if (roofBucket.vCount > 0) this.group.add(bucketToMesh(roofBucket, roofMat));

    // Taiwanese Iconic Vertical Shop Signs (淡水阿給、魚丸湯、阿婆鐵蛋、24H便利商店...)
    const signSpecs: [string, string, string][] = [
      ['淡水阿給', '#dc2626', '#fef08a'],
      ['可口魚丸', '#0284c7', '#ffffff'],
      ['阿婆鐵蛋', '#b45309', '#fef3c7'],
      ['便利商店', '#16a34a', '#ffffff'],
      ['茶飲專賣', '#0d9488', '#ffffff'],
      ['夜市牛排', '#991b1b', '#fde047'],
      ['淡水老街', '#ea580c', '#ffffff'],
      ['機車維修行', '#1d4ed8', '#fef08a'],
    ];
    this.signMats = signSpecs.map(([l, bg, fg]) => makeTaiwanSignMat(l, bg, fg));
    const signGeo = new THREE.BoxGeometry(0.18, 3.6, 1.1);
    signSpots.forEach((sp, idx) => {
      const m = new THREE.Mesh(signGeo, this.signMats[idx % this.signMats.length]);
      m.position.set(sp.x, sp.y, sp.z);
      m.rotation.y = sp.rotY;
      this.group.add(m);
    });
  }

  // Iconic Full-Scale 3D Danjiang Bridge (Zaha Hadid Asymmetric Single-Pylon Cable-Stayed Bridge!)
  private buildDanjiangBridge(world: TamsuiWorldData): void {
    const [ax, az] = world.latLngToXZ(25.18063, 121.42038);
    const [bx, bz] = world.latLngToXZ(25.16761, 121.41418);
    const mx = ax + (bx - ax) * 0.48;
    const mz = az + (bz - az) * 0.48;
    const dx = bx - ax, dz = bz - az;
    const spanLen = Math.hypot(dx, dz);
    const yaw = Math.atan2(-dx, -dz);

    const bridgeGroup = new THREE.Group();
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.12 });
    const cableMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.7 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.6 });

    // Sculptural 175m curved single concrete pylon tower rising out of the Tamsui River!
    const towerY = 175;
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 5.2, towerY, 12), concreteMat);
      leg.position.set(mx + Math.cos(yaw) * s * 6.5, towerY * 0.5 - 4, mz - Math.sin(yaw) * s * 6.5);
      leg.rotation.z = s * 0.04;
      leg.castShadow = true;
      bridgeGroup.add(leg);
    }
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 4.5, 22, 12), concreteMat);
    crown.position.set(mx, towerY - 8, mz);
    bridgeGroup.add(crown);

    // Bridge concrete deck underside + side guardrails conforming to real deck arch
    const segs = 36;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const tm = (t0 + t1) * 0.5;
      const px = ax + dx * tm;
      const pz = az + dz * tm;
      const py = Math.pow(Math.sin(tm * Math.PI), 1.35) * 22;
      const segL = spanLen / segs + 1.5;

      const slab = new THREE.Mesh(new THREE.BoxGeometry(22, 1.4, segL), concreteMat);
      slab.position.set(px, py - 0.7, pz);
      slab.rotation.y = yaw;
      bridgeGroup.add(slab);

      for (const s of [-10.5, 10.5]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.15, segL), railMat);
        rail.position.set(px + Math.cos(yaw) * s, py + 0.55, pz - Math.sin(yaw) * s);
        rail.rotation.y = yaw;
        bridgeGroup.add(rail);
      }

      // Steel stay cables radiating from tower top down to bridge deck!
      if (i >= 4 && i <= segs - 4 && i % 2 === 0 && Math.abs(tm - 0.48) > 0.04) {
        const anchorTop = new THREE.Vector3(mx, towerY - 12 - Math.abs(tm - 0.48) * 65, mz);
        const anchorDeck = new THREE.Vector3(px, py + 0.8, pz);
        const cVec = anchorDeck.clone().sub(anchorTop);
        const cLen = cVec.length();
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, cLen, 6), cableMat);
        cable.position.copy(anchorTop).addScaledVector(cVec, 0.5);
        cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), cVec.normalize());
        bridgeGroup.add(cable);
      }
    }

    this.group.add(bridgeGroup);
  }

  // Iconic Fisherman's Wharf Lover's Bridge (淡水情人橋!)
  private buildLoversBridge(world: TamsuiWorldData): void {
    const [cx, cz] = world.latLngToXZ(25.1835, 121.4105);
    const whiteMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.25,
      roughness: 0.3,
    });
    const g = new THREE.Group();
    g.position.set(cx, 1.0, cz);
    g.rotation.y = 0.65;

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.8, 48, 12), whiteMat);
    mast.position.set(0, 24, 0);
    mast.rotation.z = -0.26;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(8, 1.2, 130), whiteMat);
    deck.position.set(0, 8, 0);
    g.add(mast, deck);

    for (let z = -52; z <= 52; z += 13) {
      if (Math.abs(z) < 6) continue;
      const top = new THREE.Vector3(5, 42, 0);
      const bot = new THREE.Vector3(0, 8.5, z);
      const v = bot.clone().sub(top);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, v.length(), 6), whiteMat);
      c.position.copy(top).addScaledVector(v, 0.5);
      c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
      g.add(c);
    }
    this.group.add(g);
  }

  // Instanced Taiwanese Streetlights & Lush Street Trees along real arterial roads!
  private buildStreetFurniture(world: TamsuiWorldData): void {
    const lampTransforms: THREE.Matrix4[] = [];
    const treeTransforms: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();

    for (let rIdx = 0; rIdx < world.roads.length; rIdx++) {
      const r = world.roads[rIdx];
      if (r.t < 2) continue;
      const p = r.p;
      for (let i = 0; i < p.length - 2; i += 2) {
        const ax = p[i], az = p[i + 1];
        const bx = p[i + 2], bz = p[i + 3];
        const dx = bx - ax, dz = bz - az;
        const len = Math.hypot(dx, dz);
        if (len < 18) continue;
        const rx = -dz / len, rz = dx / len;
        const yaw = Math.atan2(-dx, -dz);

        const steps = Math.min(6, Math.floor(len / 34));
        for (let s = 1; s <= steps; s++) {
          const t = s / (steps + 1);
          const side = s % 2 === 0 ? 1 : -1;
          const off = r.t === 3 ? 8.2 : 6.4;
          const lx = ax + dx * t + rx * off * side;
          const lz = az + dz * t + rz * off * side;
          if (world.isWater(lx, lz)) continue;
          const ly = world.getElevation(lx, lz);

          if (lampTransforms.length < 900) {
            dummy.position.set(lx, ly, lz);
            dummy.rotation.set(0, yaw + (side > 0 ? 0 : Math.PI), 0);
            dummy.scale.setScalar(1);
            dummy.updateMatrix();
            lampTransforms.push(dummy.matrix.clone());
          }
          const isBridgeRoad = r.br === 1 || Boolean(r.n && r.n.includes('淡江大橋'));
          if (!isBridgeRoad && treeTransforms.length < 1100 && (s + rIdx) % 2 === 0) {
            const tx = lx + rx * 2.4 * side;
            const tz = lz + rz * 2.4 * side;
            if (!world.isWater(tx, tz)) {
              dummy.position.set(tx, world.getElevation(tx, tz), tz);
              dummy.rotation.set(0, (s * 1.7 + rIdx) % 6.28, 0);
              const sc = 0.85 + ((s * 31 + rIdx) % 10) * 0.05;
              dummy.scale.set(sc, sc, sc);
              dummy.updateMatrix();
              treeTransforms.push(dummy.matrix.clone());
            }
          }
        }
      }
    }

    // Streetlight poles + glowing LED heads
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.7 });
    this.lampGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: new THREE.Color(0xfbbf24),
      emissiveIntensity: 1.4,
    });
    const poleGeo = new THREE.CylinderGeometry(0.10, 0.14, 7.6, 6);
    poleGeo.translate(0, 3.8, 0);
    const headGeo = new THREE.BoxGeometry(1.4, 0.22, 0.45);
    headGeo.translate(-0.7, 7.55, 0);

    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampTransforms.length);
    const headInst = new THREE.InstancedMesh(headGeo, this.lampGlowMat, lampTransforms.length);
    poleInst.frustumCulled = false;
    headInst.frustumCulled = false;
    lampTransforms.forEach((m, i) => {
      poleInst.setMatrixAt(i, m);
      headInst.setMatrixAt(i, m);
    });
    poleInst.instanceMatrix.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
    this.group.add(poleInst, headInst);

    // Street trees (trunks + lush rounded crowns)
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 3.2, 6);
    trunkGeo.translate(0, 1.6, 0);
    const crownGeo = new THREE.DodecahedronGeometry(2.4, 1);
    crownGeo.translate(0, 4.6, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92 });
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x2d6a3e, roughness: 0.88 });

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeTransforms.length);
    const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, treeTransforms.length);
    trunkInst.frustumCulled = false;
    crownInst.frustumCulled = false;
    crownInst.castShadow = true;
    treeTransforms.forEach((m, i) => {
      trunkInst.setMatrixAt(i, m);
      crownInst.setMatrixAt(i, m);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    this.group.add(trunkInst, crownInst);
  }

  public setTimeOfDay(mode: TimeOfDay): void {
    const winEm = mode === 'night' ? 1.55 : mode === 'sunset' ? 0.55 : 0.05;
    for (const m of this.buildingMats) m.emissiveIntensity = winEm;
    const signEm = mode === 'night' ? 1.75 : mode === 'sunset' ? 0.85 : 0.2;
    for (const m of this.signMats) m.emissiveIntensity = signEm;
    this.lampGlowMat.emissiveIntensity = mode === 'night' ? 3.5 : mode === 'sunset' ? 1.5 : 0.1;
  }

  public update(dt: number): void {
    this.waterTex.offset.x = (this.waterTex.offset.x + dt * 0.03) % 1;
    this.waterTex.offset.y = (this.waterTex.offset.y + dt * 0.02) % 1;
  }
}
