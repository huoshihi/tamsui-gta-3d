import * as THREE from 'three';
import { getVehicleSpec } from '../config/vehicles';
import { VehicleId, VehicleVisual } from '../types';
import { modelAssets } from './modelAssets';

// Shared automotive materials & geometries for high performance with realistic PBR rendering
const rubberMat = new THREE.MeshStandardMaterial({
  color: 0x16181d,
  roughness: 0.86,
  metalness: 0.08,
});
const alloyMat = new THREE.MeshStandardMaterial({
  color: 0xd8dee9,
  roughness: 0.22,
  metalness: 0.9,
});
const darkAlloyMat = new THREE.MeshStandardMaterial({
  color: 0x2b303a,
  roughness: 0.28,
  metalness: 0.85,
});
const chromeMat = new THREE.MeshStandardMaterial({
  color: 0xf1f5f9,
  roughness: 0.1,
  metalness: 0.96,
});
const brakeDiscMat = new THREE.MeshStandardMaterial({
  color: 0x9ca3af,
  roughness: 0.35,
  metalness: 0.85,
});
const caliperRedMat = new THREE.MeshStandardMaterial({
  color: 0xdc2626,
  roughness: 0.3,
  metalness: 0.5,
});
const darkTrimMat = new THREE.MeshStandardMaterial({
  color: 0x1b1f26,
  roughness: 0.62,
  metalness: 0.22,
});
const grilleMat = new THREE.MeshStandardMaterial({
  color: 0x101216,
  roughness: 0.5,
  metalness: 0.65,
});
const interiorMat = new THREE.MeshStandardMaterial({
  color: 0x22262e,
  roughness: 0.82,
  metalness: 0.1,
});
const leatherSeatMat = new THREE.MeshStandardMaterial({
  color: 0x2e2a28,
  roughness: 0.68,
  metalness: 0.08,
});
const glassMat = new THREE.MeshPhysicalMaterial({
  color: 0x0f1a24,
  roughness: 0.06,
  metalness: 0.15,
  clearcoat: 1.0,
  clearcoatRoughness: 0.05,
  transparent: true,
  opacity: 0.68,
});

function makePaintMat(hex: string, roughness = 0.22, metalness = 0.42): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    roughness,
    metalness,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
  });
}

function makeHeadlightMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0xfff5d6),
    emissiveIntensity: 1.8,
    roughness: 0.12,
    metalness: 0.1,
  });
}

function makeBrakeMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: new THREE.Color(0xff1a1a),
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.2,
  });
}

function makeContactShadow(width: number, length: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width * 1.48, length * 1.32);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: modelAssets.shadowTexture,
    transparent: true,
    depthWrite: false,
    opacity: 0.82,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.04;
  return mesh;
}

// High-detail realistic automotive wheel with beveled rubber tire, recessed 5-spoke rim, brake disc & caliper
function buildRealisticWheel(
  radius: number,
  width: number,
  darkRim = false,
  spokes = 5,
  redCaliper = true
): THREE.Group {
  const wheel = new THREE.Group();

  // Tire tread cylinder + rounded sidewalls via Lathe/Torus
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 22);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, rubberMat);
  wheel.add(tire);

  const sidewallGeo = new THREE.TorusGeometry(radius * 0.78, radius * 0.22, 10, 22);
  sidewallGeo.rotateY(Math.PI / 2);
  const swL = new THREE.Mesh(sidewallGeo, rubberMat);
  swL.position.x = width * 0.24;
  const swR = swL.clone();
  swR.position.x = -width * 0.24;
  wheel.add(swL, swR);

  // Outer alloy rim barrel
  const rimR = radius * 0.66;
  const rimMat = darkRim ? darkAlloyMat : alloyMat;
  const rimGeo = new THREE.CylinderGeometry(rimR, rimR, width * 0.86, 18);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wheel.add(rim);

  // Inner dark recess behind spokes
  const recessGeo = new THREE.CylinderGeometry(rimR * 0.88, rimR * 0.88, width * 0.9, 16);
  recessGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(recessGeo, grilleMat));

  // Brake disc
  const discGeo = new THREE.CylinderGeometry(rimR * 0.72, rimR * 0.72, width * 0.22, 16);
  discGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(discGeo, brakeDiscMat));

  if (redCaliper) {
    const cal = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.34, rimR * 0.42, rimR * 0.25),
      caliperRedMat
    );
    cal.position.set(0, rimR * 0.35, -rimR * 0.35);
    wheel.add(cal);
  }

  // Sculpted spokes on both sides
  for (let i = 0; i < spokes; i++) {
    const ang = (i / spokes) * Math.PI * 2;
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.96, rimR * 0.16, rimR * 0.92),
      rimMat
    );
    spoke.rotation.x = ang;
    spoke.position.set(0, Math.sin(ang) * rimR * 0.42, Math.cos(ang) * rimR * 0.42);
    wheel.add(spoke);
  }

  // Center hubcap
  const hubGeo = new THREE.CylinderGeometry(rimR * 0.2, rimR * 0.2, width * 1.01, 12);
  hubGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(hubGeo, chromeMat));

  return wheel;
}

// Helper: Extrude a realistic 2D automotive side silhouette along the vehicle's width (X axis)!
// Profile coordinates are in (zForwardNegative => +xShape is Rear, -xShape is Front; yShape is Height)!
function extrudeSideProfile(
  points: [number, number][],
  width: number,
  mat: THREE.Material,
  bevelSize = 0.09,
  bevelThickness = 0.11
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const innerW = Math.max(0.1, width - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerW,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 3,
    curveSegments: 8,
  });
  // ExtrudeGeometry extrudes along +Z, with shape in XY.
  // Rotate +PI/2 around Y so shape X maps to -Z (wait: rotateY(-PI/2) maps shape X -> +Z, extrude Z -> -X)
  geo.translate(0, 0, -innerW / 2);
  geo.rotateY(-Math.PI / 2);
  // After rotateY(-PI/2): (sx, sy, sz) -> (-sz, sy, sx). So sx = Z (positive = rear, negative = front)!
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

// Add interior cabin (seats, steering wheel, dashboard) visible through tinted glass!
function addCabinInterior(parent: THREE.Group, floorY: number, zCenter: number, width: number): void {
  const dash = new THREE.Mesh(new THREE.BoxGeometry(width * 0.78, 0.28, 0.45), interiorMat);
  dash.position.set(0, floorY + 0.42, zCenter - 0.65);
  parent.add(dash);

  const steer = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 16), darkTrimMat);
  steer.position.set(-width * 0.22, floorY + 0.52, zCenter - 0.38);
  steer.rotation.x = 0.35;
  parent.add(steer);

  for (const sx of [-width * 0.22, width * 0.22]) {
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.58, 0.14), leatherSeatMat);
    seatBack.position.set(sx, floorY + 0.45, zCenter + 0.15);
    seatBack.rotation.x = -0.18;
    const headRest = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.1), leatherSeatMat);
    headRest.position.set(sx, floorY + 0.80, zCenter + 0.19);
    parent.add(seatBack, headRest);
  }
}

function addPlate(
  parent: THREE.Group,
  code: string,
  style: 'car' | 'taxi' | 'bus' | 'moto',
  w: number,
  h: number,
  y: number,
  z: number,
  facingFront: boolean
): void {
  const mat = new THREE.MeshStandardMaterial({
    map: modelAssets.getPlateTexture(code, style),
    roughness: 0.35,
    metalness: 0.1,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(0, y, z);
  if (facingFront) mesh.rotation.y = Math.PI;
  parent.add(mesh);
}

function addWheelSet(
  bodyGroup: THREE.Group,
  wheelR: number,
  wheelW: number,
  halfTrack: number,
  frontZ: number,
  rearZ: number,
  spinWheels: THREE.Object3D[],
  frontSteerPivots: THREE.Object3D[],
  darkRim = false,
  spokes = 5,
  redCaliper = true
): void {
  const positions: [number, number, boolean][] = [
    [-halfTrack, frontZ, true],
    [halfTrack, frontZ, true],
    [-halfTrack, rearZ, false],
    [halfTrack, rearZ, false],
  ];
  for (const [wx, wz, isFront] of positions) {
    const wMesh = buildRealisticWheel(wheelR, wheelW, darkRim, spokes, redCaliper);
    if (isFront) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wheelR, wz);
      pivot.add(wMesh);
      bodyGroup.add(pivot);
      frontSteerPivots.push(pivot);
    } else {
      wMesh.position.set(wx, wheelR, wz);
      bodyGroup.add(wMesh);
    }
    spinWheels.push(wMesh);
  }
}

function addSideMirrors(parent: THREE.Group, halfW: number, y: number, z: number, paintMat: THREE.Material): void {
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.07), darkTrimMat);
    arm.position.set(s * (halfW + 0.05), y, z);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.11), paintMat);
    cap.position.set(s * (halfW + 0.12), y + 0.02, z + 0.02);
    parent.add(arm, cap);
  }
}

// ================= 1. REAL FERRARI 458 ITALIA (Official MIT GLB!) =================
function buildFerrari458(color: string): VehicleVisual {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const shadowMesh = makeContactShadow(1.94, 4.53);
  root.add(shadowMesh);

  const spinWheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  const headlightMats: THREE.MeshStandardMaterial[] = [];
  const brakeLightMats: THREE.MeshStandardMaterial[] = [];
  const paintMats: THREE.MeshPhysicalMaterial[] = [];

  const cloned = modelAssets.cloneFerrari();
  if (cloned) {
    const bodyPaint = makePaintMat(color, 0.16, 0.55);
    paintMats.push(bodyPaint);

    // Note: in Three.js ferrari.glb, car faces -Z already! Let's inspect & re-assign materials cleanly
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const name = mesh.name.toLowerCase();
        const matName = ((mesh.material as THREE.Material)?.name || '').toLowerCase();
        if (matName.includes('body') || name === 'body') {
          mesh.material = bodyPaint;
        } else if (matName.includes('glass') || name.includes('glass')) {
          mesh.material = glassMat;
        } else if (matName.includes('light') && (name.includes('rear') || name.includes('tail') || matName.includes('red'))) {
          const bm = makeBrakeMat();
          mesh.material = bm;
          brakeLightMats.push(bm);
        }
      }
    });

    // Extract actual Ferrari GLB wheel nodes for spinning & steering!
    for (const wName of ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']) {
      const wObj = cloned.getObjectByName(wName);
      if (wObj) {
        spinWheels.push(wObj);
      }
    }
    bodyGroup.add(cloned);

    // Add crisp glowing LED headlights & twin round taillights + Taiwan plate
    const hlMat = makeHeadlightMat();
    headlightMats.push(hlMat);
    for (const sx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.18), hlMat);
      hl.position.set(sx, 0.62, -2.02);
      hl.rotation.y = sx * 0.25;
      bodyGroup.add(hl);
    }
    const blMat = makeBrakeMat();
    brakeLightMats.push(blMat);
    for (const sx of [-0.68, 0.68]) {
      const tl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 16), blMat);
      tl.rotation.x = Math.PI / 2;
      tl.position.set(sx, 0.74, 2.21);
      bodyGroup.add(tl);
    }
    addPlate(bodyGroup, 'BFE-0458', 'car', 0.42, 0.18, 0.48, 2.24, false);
  } else {
    // High-detail fallback if GLB failed to load
    return buildGtrR35(color);
  }

  return {
    root,
    bodyGroup,
    spinWheels,
    frontSteerPivots,
    headlightMats,
    brakeLightMats,
    paintMats,
    shadowMesh,
    setColor: (hex: string) => paintMats.forEach((m) => m.color.set(hex)),
  };
}

// ================= 2. NISSAN GT-R R35 =================
function buildGtrR35(color: string): VehicleVisual {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const shadowMesh = makeContactShadow(1.9, 4.71);
  root.add(shadowMesh);

  const paintMat = makePaintMat(color, 0.18, 0.52);
  const paintMats = [paintMat];
  const spinWheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  const hlMat = makeHeadlightMat();
  const blMat = makeBrakeMat();

  // Sculpted GT-R R35 side silhouette
  const lowerBody = extrudeSideProfile(
    [
      [-2.28, 0.24],
      [-2.22, 0.68],
      [-1.55, 0.84],
      [-0.85, 0.90],
      [1.35, 0.95],
      [2.22, 0.92],
      [2.30, 0.62],
      [2.26, 0.26],
      [-2.28, 0.24],
    ],
    1.86,
    paintMat,
    0.09,
    0.12
  );
  bodyGroup.add(lowerBody);

  // Sloped GT-R Greenhouse (cabin)
  const cabin = extrudeSideProfile(
    [
      [-0.88, 0.86],
      [-0.20, 1.34],
      [0.72, 1.33],
      [1.56, 0.92],
      [-0.88, 0.86],
    ],
    1.54,
    glassMat,
    0.05,
    0.08
  );
  bodyGroup.add(cabin);

  // Roof cap in body paint
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.06, 1.05), paintMat);
  roofCap.position.set(0, 1.37, 0.25);
  bodyGroup.add(roofCap);

  addCabinInterior(bodyGroup, 0.45, 0.2, 1.45);

  // Iconic GT-R carbon splitter, front V-grille & rear diffuser + quad titanium exhausts
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.07, 0.42), darkTrimMat);
  splitter.position.set(0, 0.22, -2.14);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 0.14), grilleMat);
  grille.position.set(0, 0.48, -2.28);
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.22, 0.2), darkTrimMat);
  diffuser.position.set(0, 0.30, 2.28);
  bodyGroup.add(splitter, grille, diffuser);

  for (const ex of [-0.58, -0.42, 0.42, 0.58]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 12), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, 0.27, 2.34);
    bodyGroup.add(pipe);
  }

  // Carbon GT-R rear wing
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.05, 0.28), darkTrimMat);
  wing.position.set(0, 1.15, 2.08);
  const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.18), darkTrimMat);
  strutL.position.set(-0.56, 1.03, 2.08);
  const strutR = strutL.clone();
  strutR.position.x = 0.56;
  bodyGroup.add(wing, strutL, strutR);

  // Sharp headlights & iconic GT-R QUAD ROUND TAILLIGHTS!
  for (const sx of [-0.68, 0.68]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.22), hlMat);
    hl.position.set(sx, 0.68, -2.20);
    hl.rotation.y = sx * 0.22;
    bodyGroup.add(hl);
  }
  for (const [rx, rad] of [
    [-0.68, 0.11],
    [-0.44, 0.085],
    [0.44, 0.085],
    [0.68, 0.11],
  ]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.025, 8, 16), blMat);
    ring.position.set(rx, 0.78, 2.34);
    bodyGroup.add(ring);
  }

  addSideMirrors(bodyGroup, 0.90, 0.96, -0.58, paintMat);
  addPlate(bodyGroup, 'GTR-0035', 'car', 0.42, 0.18, 0.52, 2.35, false);
  addPlate(bodyGroup, 'GTR-0035', 'car', 0.40, 0.17, 0.42, -2.35, true);

  addWheelSet(bodyGroup, 0.35, 0.27, 0.88, -1.36, 1.38, spinWheels, frontSteerPivots, true, 6, true);

  return {
    root,
    bodyGroup,
    spinWheels,
    frontSteerPivots,
    headlightMats: [hlMat],
    brakeLightMats: [blMat],
    paintMats,
    shadowMesh,
    setColor: (hex) => paintMats.forEach((m) => m.color.set(hex)),
  };
}

// ================= 3. TOYOTA COROLLA ALTIS TAXI & TAIWAN POLICE CRUISER =================
function buildSedan(color: string, variant: 'taxi' | 'police'): VehicleVisual {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const len = variant === 'police' ? 4.82 : 4.63;
  const wid = variant === 'police' ? 1.84 : 1.78;
  const shadowMesh = makeContactShadow(wid, len);
  root.add(shadowMesh);

  const paintMat = makePaintMat(color, 0.2, 0.42);
  const paintMats = [paintMat];
  const spinWheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  const hlMat = makeHeadlightMat();
  const blMat = makeBrakeMat();

  const lower = extrudeSideProfile(
    [
      [-2.24, 0.24],
      [-2.20, 0.66],
      [-1.45, 0.82],
      [-0.86, 0.88],
      [1.42, 0.92],
      [2.20, 0.88],
      [2.26, 0.56],
      [2.22, 0.26],
      [-2.24, 0.24],
    ],
    wid,
    paintMat,
    0.08,
    0.11
  );
  bodyGroup.add(lower);

  // Sedan cabin greenhouse
  const cabin = extrudeSideProfile(
    [
      [-0.92, 0.84],
      [-0.28, 1.40],
      [0.82, 1.39],
      [1.58, 0.90],
      [-0.92, 0.84],
    ],
    wid * 0.84,
    glassMat,
    0.05,
    0.07
  );
  bodyGroup.add(cabin);

  // Roof panel + B/C pillars
  const roof = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.74, 0.06, 1.18), paintMat);
  roof.position.set(0, 1.42, 0.26);
  bodyGroup.add(roof);

  addCabinInterior(bodyGroup, 0.44, 0.24, wid * 0.78);

  // Front grille & lower bumper intake
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.28, 0.14), grilleMat);
  grille.position.set(0, 0.46, -2.26);
  const chromeBar = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.05, 0.16), chromeMat);
  chromeBar.position.set(0, 0.66, -2.24);
  bodyGroup.add(grille, chromeBar);

  // Headlights & Taillights
  for (const sx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.18), hlMat);
    hl.position.set(sx, 0.66, -2.20);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.14), blMat);
    tl.position.set(sx, 0.74, 2.24);
    bodyGroup.add(hl, tl);
  }

  let sirenRedMat: THREE.MeshStandardMaterial | undefined;
  let sirenBlueMat: THREE.MeshStandardMaterial | undefined;
  let sirenRedLight: THREE.PointLight | undefined;
  let sirenBlueLight: THREE.PointLight | undefined;

  if (variant === 'taxi') {
    // Glowing yellow Taiwan TAXI roof sign
    const taxiTex = modelAssets.getDecalTexture('taxi_roof', 256, 96, (ctx, w, h) => {
      ctx.fillStyle = '#fde047';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#111827';
      ctx.font = '900 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TAXI', w / 2, 54);
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('55688 台灣大車隊', w / 2, 82);
    });
    const taxiSignMat = new THREE.MeshStandardMaterial({
      map: taxiTex,
      emissive: new THREE.Color(0xfacc15),
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.20, 0.22), taxiSignMat);
    sign.position.set(0, 1.54, 0.05);
    bodyGroup.add(sign);

    // Side door taxi fleet stripe
    const doorStripe = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.02, 0.09, 2.35), darkTrimMat);
    doorStripe.position.set(0, 0.62, 0.1);
    bodyGroup.add(doorStripe);

    addPlate(bodyGroup, 'TDA-8868', 'taxi', 0.42, 0.18, 0.50, 2.31, false);
    addPlate(bodyGroup, 'TDA-8868', 'taxi', 0.40, 0.17, 0.42, -2.31, true);
  } else {
    // REAL TAIWAN POLICE PANDA LIVERY (black hood/trunk/fenders + white doors + red-blue LED lightbar!)
    const policeBlackMat = makePaintMat('#111827', 0.22, 0.45);
    const blackHood = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.96, 0.12, 1.38), policeBlackMat);
    blackHood.position.set(0, 0.85, -1.48);
    const blackTrunk = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.96, 0.12, 0.82), policeBlackMat);
    blackTrunk.position.set(0, 0.90, 1.82);
    const pushBar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.16), darkTrimMat);
    pushBar.position.set(0, 0.50, -2.36);
    bodyGroup.add(blackHood, blackTrunk, pushBar);

    // Side door decals: 新北市政府警察局 POLICE 110
    const policeTex = modelAssets.getDecalTexture('tw_police_door', 512, 160, (ctx, w, h) => {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(0, 0, w, 24);
      ctx.fillRect(0, h - 22, w, 22);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, 24, w, 10);
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('新北市政府警察局', w / 2, 82);
      ctx.fillStyle = '#1d4ed8';
      ctx.font = '900 34px sans-serif';
      ctx.fillText('POLICE · 淡水交通分隊 110', w / 2, 126);
    });
    const doorDecalMat = new THREE.MeshStandardMaterial({ map: policeTex, roughness: 0.3 });
    for (const s of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 0.52), doorDecalMat);
      panel.position.set(s * (wid / 2 + 0.015), 0.62, 0.15);
      panel.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      bodyGroup.add(panel);
    }

    // Roof LED Police Lightbar (Red Left + White Center + Blue Right!)
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 0.24), darkTrimMat);
    barBase.position.set(0, 1.48, 0.16);
    sirenRedMat = new THREE.MeshStandardMaterial({
      color: 0xff2222,
      emissive: new THREE.Color(0xff1111),
      emissiveIntensity: 3.0,
      roughness: 0.1,
    });
    sirenBlueMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: new THREE.Color(0x1d4ed8),
      emissiveIntensity: 3.0,
      roughness: 0.1,
    });
    const redPod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.20), sirenRedMat);
    redPod.position.set(-0.34, 1.56, 0.16);
    const midPod = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.18), chromeMat);
    midPod.position.set(0, 1.55, 0.16);
    const bluePod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.20), sirenBlueMat);
    bluePod.position.set(0.34, 1.56, 0.16);

    sirenRedLight = new THREE.PointLight(0xff2222, 0, 14);
    sirenRedLight.position.set(-0.5, 2.0, 0.16);
    sirenBlueLight = new THREE.PointLight(0x2563eb, 0, 14);
    sirenBlueLight.position.set(0.5, 2.0, 0.16);

    bodyGroup.add(barBase, redPod, midPod, bluePod, sirenRedLight, sirenBlueLight);

    // Rear trunk POLICE 110 decal visible from GTA chase camera!
    const rearPoliceTex = modelAssets.getDecalTexture('tw_police_rear', 256, 64, (ctx, w, h) => {
      ctx.fillStyle = '#111827';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, 0, w, 6);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('POLICE · 110', w / 2, 46);
    });
    const rearBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(1.18, 0.24),
      new THREE.MeshStandardMaterial({ map: rearPoliceTex, roughness: 0.3 })
    );
    rearBadge.position.set(0, 0.78, 2.34);
    bodyGroup.add(rearBadge);

    addPlate(bodyGroup, 'APM-1108', 'car', 0.42, 0.18, 0.50, 2.34, false);
    addPlate(bodyGroup, 'APM-1108', 'car', 0.40, 0.17, 0.42, -2.31, true);
  }

  addSideMirrors(bodyGroup, wid / 2 - 0.02, 0.96, -0.58, paintMat);
  addWheelSet(bodyGroup, 0.33, 0.23, wid / 2 - 0.05, -1.36, 1.38, spinWheels, frontSteerPivots, variant === 'police', 5, variant === 'police');

  return {
    root,
    bodyGroup,
    spinWheels,
    frontSteerPivots,
    headlightMats: [hlMat],
    brakeLightMats: [blMat],
    sirenRedMat,
    sirenBlueMat,
    sirenRedLight,
    sirenBlueLight,
    paintMats,
    shadowMesh,
    setColor: (hex) => paintMats.forEach((m) => m.color.set(hex)),
  };
}

// ================= 4. MERCEDES-BENZ G63 & TOYOTA RAV4 SUV =================
function buildSuv(color: string, isG63: boolean): VehicleVisual {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const wid = isG63 ? 1.94 : 1.84;
  const len = isG63 ? 4.82 : 4.60;
  const shadowMesh = makeContactShadow(wid, len);
  root.add(shadowMesh);

  const paintMat = makePaintMat(color, isG63 ? 0.26 : 0.22, isG63 ? 0.45 : 0.38);
  const paintMats = [paintMat];
  const spinWheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  const hlMat = makeHeadlightMat();
  const blMat = makeBrakeMat();

  if (isG63) {
    // Iconic boxy G-Class silhouette
    const body = extrudeSideProfile(
      [
        [-2.28, 0.36],
        [-2.26, 1.18],
        [-0.86, 1.24],
        [-0.66, 1.94],
        [2.05, 1.94],
        [2.16, 1.18],
        [2.18, 0.38],
        [-2.28, 0.36],
      ],
      wid,
      paintMat,
      0.06,
      0.08
    );
    bodyGroup.add(body);

    // Tall G-Class windows
    const glassBox = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.03, 0.54, 2.52), glassMat);
    glassBox.position.set(0, 1.56, 0.68);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.86, 0.58, 0.08), glassMat);
    wind.position.set(0, 1.56, -0.76);
    wind.rotation.x = -0.22;
    bodyGroup.add(glassBox, wind);

    // Wide fender flares & side running boards
    for (const s of [-1, 1]) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 2.05), chromeMat);
      board.position.set(s * (wid / 2 + 0.06), 0.36, 0.05);
      // Iconic AMG side-exit twin chrome exhausts
      const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 10), chromeMat);
      ex.rotation.z = Math.PI / 2;
      ex.position.set(s * (wid / 2 + 0.08), 0.32, 0.92);
      bodyGroup.add(board, ex);
    }

    // Iconic round halo LED headlights + hood turn signal pods + rear spare tire cover!
    for (const sx of [-0.66, 0.66]) {
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 18), hlMat);
      halo.position.set(sx, 0.92, -2.31);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 16), hlMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(sx, 0.92, -2.30);
      const turnPod = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.16), darkTrimMat);
      turnPod.position.set(sx * 1.15, 1.24, -1.96);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.12), blMat);
      tl.position.set(sx * 1.05, 0.66, 2.22);
      bodyGroup.add(halo, lens, turnPod, tl);
    }
    // Panamericana vertical slat grille
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 0.12), grilleMat);
    grille.position.set(0, 0.92, -2.30);
    bodyGroup.add(grille);

    // Rear-mounted spare tire hard cover
    const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 20), paintMat);
    spareTire.rotation.x = Math.PI / 2;
    spareTire.position.set(0, 1.06, 2.32);
    const spareRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 20), chromeMat);
    spareRing.position.set(0, 1.06, 2.38);
    bodyGroup.add(spareTire, spareRing);

    addPlate(bodyGroup, 'AMG-6363', 'car', 0.42, 0.18, 0.48, -2.34, true);
    addWheelSet(bodyGroup, 0.41, 0.29, 0.94, -1.44, 1.44, spinWheels, frontSteerPivots, true, 6, true);
  } else {
    // Toyota RAV4 modern angular crossover SUV
    const lower = extrudeSideProfile(
      [
        [-2.24, 0.30],
        [-2.20, 0.82],
        [-1.35, 0.98],
        [-0.78, 1.04],
        [1.75, 1.08],
        [2.22, 0.96],
        [2.24, 0.34],
        [-2.24, 0.30],
      ],
      wid,
      paintMat,
      0.08,
      0.10
    );
    const cabin = extrudeSideProfile(
      [
        [-0.82, 1.00],
        [-0.22, 1.62],
        [1.36, 1.60],
        [2.05, 1.04],
        [-0.82, 1.00],
      ],
      wid * 0.84,
      glassMat,
      0.05,
      0.07
    );
    const roof = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.76, 0.06, 1.56), paintMat);
    roof.position.set(0, 1.64, 0.56);
    bodyGroup.add(lower, cabin, roof);

    // Roof rails & lower black SUV cladding
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 1.52), darkTrimMat);
      rail.position.set(s * 0.62, 1.69, 0.56);
      bodyGroup.add(rail);
    }
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.38, 0.14), grilleMat);
    grille.position.set(0, 0.64, -2.26);
    bodyGroup.add(grille);

    for (const sx of [-0.64, 0.64]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.18), hlMat);
      hl.position.set(sx, 0.84, -2.20);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.14), blMat);
      tl.position.set(sx, 0.96, 2.24);
      bodyGroup.add(hl, tl);
    }
    addPlate(bodyGroup, 'BNA-5288', 'car', 0.42, 0.18, 0.56, 2.28, false);
    addWheelSet(bodyGroup, 0.36, 0.24, 0.86, -1.34, 1.36, spinWheels, frontSteerPivots, false, 5, false);
  }

  addCabinInterior(bodyGroup, 0.64, 0.25, wid * 0.76);
  addSideMirrors(bodyGroup, wid / 2 - 0.02, 1.18, -0.52, paintMat);

  return {
    root,
    bodyGroup,
    spinWheels,
    frontSteerPivots,
    headlightMats: [hlMat],
    brakeLightMats: [blMat],
    paintMats,
    shadowMesh,
    setColor: (hex) => paintMats.forEach((m) => m.color.set(hex)),
  };
}

// ================= 5. 中華菱利 CMC VERYCA 藍色發財車 =================
function buildVerycaTruck(color: string): VehicleVisual {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const shadowMesh = makeContactShadow(1.68, 4.18);
  root.add(shadowMesh);

  const paintMat = makePaintMat(color, 0.26, 0.34);
  const paintMats = [paintMat];
  const spinWheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  const hlMat = makeHeadlightMat();
  const blMat = makeBrakeMat();

  // Classic Taiwanese cab-over front cabin
  const cab = extrudeSideProfile(
    [
      [-2.04, 0.28],
      [-2.02, 1.05],
      [-1.72, 1.82],
      [-0.58, 1.82],
      [-0.56, 0.28],
      [-2.04, 0.28],
    ],
    1.58,
    paintMat,
    0.06,
    0.08
  );
  bodyGroup.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.62, 0.08), glassMat);
  windshield.position.set(0, 1.44, -1.90);
  windshield.rotation.x = -0.34;
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(1.61, 0.56, 0.84), glassMat);
  sideWin.position.set(0, 1.44, -1.16);
  bodyGroup.add(windshield, sideWin);

  // Rear flatbed cargo tray (經典藍色發財車斗)
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.22, 2.58), darkTrimMat);
  chassis.position.set(0, 0.52, 0.74);
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.08, 2.55), paintMat);
  bedFloor.position.set(0, 0.70, 0.78);
  const sideWallL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 2.55), paintMat);
  sideWallL.position.set(-0.78, 0.94, 0.78);
  const sideWallR = sideWallL.clone();
  sideWallR.position.x = 0.78;
  const tailGate = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.42, 0.06), paintMat);
  tailGate.position.set(0, 0.94, 2.04);
  // Steel headache rack behind cab
  const rack = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.95, 0.07), darkTrimMat);
  rack.position.set(0, 1.38, -0.46);
  bodyGroup.add(chassis, bedFloor, sideWallL, sideWallR, tailGate, rack);

  // Realistic Taiwan cargo crates & blue tarp in the truck bed!
  const crateMat1 = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.7 });
  const crateMat2 = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.7 });
  const boxMat = new THREE.MeshStandardMaterial({ color: 0xc29b6c, roughness: 0.85 });
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.44, 0.55), crateMat1);
  c1.position.set(-0.36, 0.96, 0.05);
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.44, 0.55), crateMat2);
  c2.position.set(0.34, 0.96, 0.10);
  const c3 = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.54, 0.95), boxMat);
  c3.position.set(0, 1.01, 1.15);
  bodyGroup.add(c1, c2, c3);

  // Headlights, taillights & Taiwan white plate
  for (const sx of [-0.56, 0.56]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.16, 0.10), hlMat);
    hl.position.set(sx, 0.74, -2.06);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.10), blMat);
    tl.position.set(sx, 0.56, 2.06);
    bodyGroup.add(hl, tl);
  }
  addSideMirrors(bodyGroup, 0.78, 1.36, -1.72, darkTrimMat);
  addPlate(bodyGroup, 'RDE-2026', 'car', 0.40, 0.18, 0.52, 2.08, false);
  addPlate(bodyGroup, 'RDE-2026', 'car', 0.40, 0.18, 0.46, -2.08, true);

  addWheelSet(bodyGroup, 0.31, 0.21, 0.74, -1.28, 1.24, spinWheels, frontSteerPivots, false, 4, false);

  return {
    root,
    bodyGroup,
    spinWheels,
    frontSteerPivots,
    headlightMats: [hlMat],
    brakeLightMats: [blMat],
    paintMats,
    shadowMesh,
    setColor: (hex) => paintMats.forEach((m) => m.color.set(hex)),
  };
}

// ================= 6. 淡水客運 紅26 低底盤公車 (Full 10.6m Tamsui City Bus!) =================
function buildTamsuiBus(color: string, accent = '#ea580c'): VehicleVisual {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const shadowMesh = makeContactShadow(2.6, 10.8);
  root.add(shadowMesh);

  const paintMat = makePaintMat(color, 0.24, 0.22);
  const accentMat = makePaintMat(accent, 0.25, 0.28);
  const greenStripeMat = makePaintMat('#16a34a', 0.28, 0.2);
  const paintMats = [paintMat];
  const spinWheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  const hlMat = makeHeadlightMat();
  const blMat = makeBrakeMat();

  // Main low-floor bus shell (10.6m x 2.5m x 2.95m)
  const shell = extrudeSideProfile(
    [
      [-5.26, 0.36],
      [-5.28, 1.35],
      [-5.12, 2.95],
      [5.18, 2.95],
      [5.26, 1.30],
      [5.22, 0.36],
      [-5.26, 0.36],
    ],
    2.48,
    paintMat,
    0.08,
    0.10
  );
  bodyGroup.add(shell);

  // Iconic Tamsui Bus orange & green side stripes
  const orangeBand = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.42, 10.42), accentMat);
  orangeBand.position.set(0, 0.96, 0);
  const greenBand = new THREE.Mesh(new THREE.BoxGeometry(2.53, 0.14, 10.42), greenStripeMat);
  greenBand.position.set(0, 0.68, 0);
  bodyGroup.add(orangeBand, greenBand);

  // Panoramic dark bus windows & huge front windshield
  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(2.52, 1.15, 9.55), glassMat);
  sideGlass.position.set(0, 2.12, 0.12);
  const frontWind = new THREE.Mesh(new THREE.BoxGeometry(2.32, 1.55, 0.10), glassMat);
  frontWind.position.set(0, 1.98, -5.24);
  frontWind.rotation.x = -0.07;
  bodyGroup.add(sideGlass, frontWind);

  // Rooftop air conditioning unit
  const acUnit = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.32, 4.2), paintMat);
  acUnit.position.set(0, 3.16, 0.3);
  bodyGroup.add(acUnit);

  // Glowing Amber LED Front Destination Matrix: 「紅26 漁人碼頭 ⇄ 淡水捷運站」
  const ledTex = modelAssets.getDecalTexture('bus_led_r26', 512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f59e0b';
    ctx.font = '900 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('紅26  漁人碼頭 ⇄ 捷運淡水站', w / 2, 66);
  });
  const ledMat = new THREE.MeshStandardMaterial({
    map: ledTex,
    emissive: new THREE.Color(0xf59e0b),
    emissiveMap: ledTex,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });
  const ledBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 0.36), ledMat);
  ledBoard.position.set(0, 2.74, -5.24);
  ledBoard.rotation.y = Math.PI;
  bodyGroup.add(ledBoard);

  // Side company banner
  const sideTex = modelAssets.getDecalTexture('bus_side_tamsui', 512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('淡 水 客 運  TAMSUI BUS  紅26', w / 2, 64);
  });
  const sideDecalMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.3 });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.40), sideDecalMat);
    p.position.set(s * 1.27, 0.96, 0);
    p.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    bodyGroup.add(p);
  }

  for (const sx of [-0.92, 0.92]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.10), hlMat);
    hl.position.set(sx, 0.74, -5.28);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.10), blMat);
    tl.position.set(sx * 1.05, 1.05, 5.26);
    bodyGroup.add(hl, tl);
  }
  addPlate(bodyGroup, 'KKA-2601', 'bus', 0.48, 0.22, 0.62, 5.29, false);
  addPlate(bodyGroup, 'KKA-2601', 'bus', 0.48, 0.22, 0.54, -5.31, true);

  addWheelSet(bodyGroup, 0.50, 0.34, 1.12, -3.15, 2.85, spinWheels, frontSteerPivots, false, 6, false);

  return {
    root,
    bodyGroup,
    spinWheels,
    frontSteerPivots,
    headlightMats: [hlMat],
    brakeLightMats: [blMat],
    paintMats,
    shadowMesh,
    setColor: (hex) => paintMats.forEach((m) => m.color.set(hex)),
  };
}

// ================= 7. HONDA CT125 HUNTER CUB & SYM/YAMAHA 125 SCOOTER (with realistic rider!) =================
function buildMotorcycle(color: string, isScooter: boolean): VehicleVisual {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const shadowMesh = makeContactShadow(0.95, 2.15);
  root.add(shadowMesh);

  const paintMat = makePaintMat(color, 0.2, 0.45);
  const paintMats = [paintMat];
  const spinWheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  const hlMat = makeHeadlightMat();
  const blMat = makeBrakeMat();

  const wheelR = isScooter ? 0.25 : 0.30;
  const wheelW = isScooter ? 0.12 : 0.10;

  // Steering fork assembly (pivots on turn!)
  const steerGroup = new THREE.Group();
  steerGroup.position.set(0, wheelR, -0.66);
  bodyGroup.add(steerGroup);
  frontSteerPivots.push(steerGroup);

  const frontWheel = buildRealisticWheel(wheelR, wheelW, true, isScooter ? 5 : 8, true);
  steerGroup.add(frontWheel);
  spinWheels.push(frontWheel);

  // Twin front fork tubes + handlebars + mirrors
  for (const fx of [-0.09, 0.09]) {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 10), chromeMat);
    fork.position.set(fx, 0.34, 0.10);
    fork.rotation.x = -0.34;
    steerGroup.add(fork);
  }
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.68, 10), darkTrimMat);
  handle.rotation.z = Math.PI / 2;
  handle.position.set(0, 0.72, 0.22);
  steerGroup.add(handle);

  // Rear wheel
  const rearWheel = buildRealisticWheel(wheelR, wheelW * 1.1, true, isScooter ? 5 : 8, false);
  rearWheel.position.set(0, wheelR, 0.66);
  bodyGroup.add(rearWheel);
  spinWheels.push(rearWheel);

  if (!isScooter) {
    // HONDA CT125 HUNTER CUB iconic underbone frame, round headlight, high scrambler exhaust & big rear rack!
    const frame = extrudeSideProfile(
      [
        [-0.45, 0.42],
        [-0.36, 0.88],
        [-0.12, 0.60],
        [0.42, 0.78],
        [0.86, 0.78],
        [0.72, 0.42],
        [-0.45, 0.42],
      ],
      0.24,
      paintMat,
      0.03,
      0.04
    );
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.38), darkAlloyMat);
    engine.position.set(0, 0.36, -0.04);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.12, 0.48), leatherSeatMat);
    seat.position.set(0, 0.82, 0.18);
    // Iconic big matte-black CT125 rear cargo rack
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.46), darkTrimMat);
    rack.position.set(0, 0.84, 0.68);
    // High-mounted right scrambler exhaust & chrome heat shield
    const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.05, 10), darkTrimMat);
    exh.rotation.x = Math.PI / 2;
    exh.position.set(0.19, 0.66, 0.34);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.10, 0.55), chromeMat);
    shield.position.set(0.23, 0.67, 0.38);
    // Round LED headlamp
    const hlHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.10, 16), darkTrimMat);
    hlHousing.rotation.x = Math.PI / 2;
    hlHousing.position.set(0, 0.64, 0.04);
    const hlLens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.03, 16), hlMat);
    hlLens.rotation.x = Math.PI / 2;
    hlLens.position.set(0, 0.64, -0.01);
    steerGroup.add(hlHousing, hlLens);
    bodyGroup.add(frame, engine, seat, rack, exh, shield);
  } else {
    // SYM DRGBT / YAMAHA CYGNUS 125 SPORT TAIWAN SCOOTER
    const frontShield = extrudeSideProfile(
      [
        [-0.78, 0.42],
        [-0.56, 0.96],
        [-0.22, 0.94],
        [-0.30, 0.34],
        [0.24, 0.34],
        [0.86, 0.78],
        [0.92, 0.62],
        [0.44, 0.34],
        [-0.78, 0.42],
      ],
      0.44,
      paintMat,
      0.04,
      0.06
    );
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.72), leatherSeatMat);
    seat.position.set(0, 0.80, 0.28);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.48), darkTrimMat);
    floor.position.set(0, 0.38, -0.10);
    // Sharp twin LED sport headlights
    for (const sx of [-0.12, 0.12]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.08), hlMat);
      hl.position.set(sx, 0.68, -0.74);
      hl.rotation.z = sx * 1.4;
      bodyGroup.add(hl);
    }
    const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.68, 10), darkTrimMat);
    exh.rotation.x = Math.PI / 2 - 0.18;
    exh.position.set(0.24, 0.40, 0.48);
    bodyGroup.add(frontShield, seat, floor, exh);
  }

  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.06), blMat);
  tl.position.set(0, 0.76, 0.92);
  bodyGroup.add(tl);
  addPlate(bodyGroup, isScooter ? 'MNB-5168' : 'NJU-0125', 'moto', 0.24, 0.14, 0.56, 0.96, false);

  // Realistic articulated rider wearing helmet & jacket!
  const riderGroup = new THREE.Group();
  const jacketMat = new THREE.MeshStandardMaterial({ color: isScooter ? 0x1e293b : 0x3b4d3b, roughness: 0.75 });
  const jeansMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.85 });
  const helmetMat = makePaintMat(isScooter ? '#f8fafc' : '#23272e', 0.15, 0.3);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.34, 6, 12), jacketMat);
  torso.position.set(0, 1.18, 0.16);
  torso.rotation.x = -0.22;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), helmetMat);
  helmet.position.set(0, 1.56, 0.08);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.148, 14, 10, -Math.PI * 0.35, Math.PI * 0.7, Math.PI * 0.3, Math.PI * 0.32), glassMat);
  visor.position.copy(helmet.position);
  visor.rotation.y = Math.PI;
  riderGroup.add(torso, helmet, visor);

  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.42, 4, 8), jacketMat);
    arm.position.set(s * 0.22, 1.15, -0.14);
    arm.rotation.x = 1.05;
    arm.rotation.z = -s * 0.18;
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.34, 4, 8), jeansMat);
    thigh.position.set(s * 0.16, 0.80, -0.02);
    thigh.rotation.x = 1.2;
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.34, 4, 8), jeansMat);
    shin.position.set(s * 0.17, 0.54, -0.10);
    riderGroup.add(arm, thigh, shin);
  }
  bodyGroup.add(riderGroup);

  return {
    root,
    bodyGroup,
    spinWheels,
    frontSteerPivots,
    steeringHandle: steerGroup,
    headlightMats: [hlMat],
    brakeLightMats: [blMat],
    riderGroup,
    paintMats,
    shadowMesh,
    setColor: (hex) => paintMats.forEach((m) => m.color.set(hex)),
  };
}

// ================= 8. 淡水渡輪 順風號 (Real Tamsui–Bali Double-Deck River Ferry!) =================
function buildTamsuiFerry(color: string, accent = '#0369a1'): VehicleVisual {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const shadowMesh = makeContactShadow(3.6, 10.6);
  shadowMesh.position.y = 0.08;
  root.add(shadowMesh);

  const hullMat = makePaintMat(color, 0.32, 0.18);
  const stripeMat = makePaintMat(accent, 0.3, 0.25);
  const deckWoodMat = new THREE.MeshStandardMaterial({ color: 0x8b6239, roughness: 0.78 });
  const paintMats = [hullMat];
  const hlMat = makeHeadlightMat();
  const blMat = makeBrakeMat();

  // Streamlined V-hull profile
  const hull = extrudeSideProfile(
    [
      [-5.1, 1.35],
      [-4.2, 0.15],
      [4.7, 0.18],
      [4.9, 1.25],
      [-5.1, 1.35],
    ],
    3.2,
    hullMat,
    0.12,
    0.25
  );
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.34, 9.2), stripeMat);
  stripe.position.set(0, 0.96, 0.05);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.12, 8.8), deckWoodMat);
  deck.position.set(0, 1.38, 0.2);

  // Passenger cabin & upper bridge
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.28, 5.4), hullMat);
  cabin.position.set(0, 2.02, 0.45);
  const cabinWin = new THREE.Mesh(new THREE.BoxGeometry(2.70, 0.64, 4.9), glassMat);
  cabinWin.position.set(0, 2.15, 0.45);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.95, 2.2), hullMat);
  bridge.position.set(0, 3.08, -0.65);
  const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(2.20, 0.48, 1.75), glassMat);
  bridgeWin.position.set(0, 3.16, -0.78);
  bodyGroup.add(hull, stripe, deck, cabin, cabinWin, bridge, bridgeWin);

  // Orange lifebuoys & navigation mast
  const buoyMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
  for (const s of [-1, 1]) {
    for (const bz of [-1.2, 1.6]) {
      const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 8, 14), buoyMat);
      buoy.rotation.y = Math.PI / 2;
      buoy.position.set(s * 1.42, 1.82, bz);
      bodyGroup.add(buoy);
    }
  }
  const searchlight = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), hlMat);
  searchlight.position.set(0, 3.66, -1.55);
  bodyGroup.add(searchlight);

  // Ferry name decal
  const ferryTex = modelAssets.getDecalTexture('tamsui_ferry_banner', 512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('順 風 號  淡水 ⇄ 八里 ⇄ 漁人碼頭', w / 2, 62);
  });
  const bannerMat = new THREE.MeshStandardMaterial({ map: ferryTex, roughness: 0.35 });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.36), bannerMat);
    p.position.set(s * 1.67, 0.96, 0.2);
    p.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    bodyGroup.add(p);
  }

  return {
    root,
    bodyGroup,
    spinWheels: [],
    frontSteerPivots: [],
    headlightMats: [hlMat],
    brakeLightMats: [blMat],
    paintMats,
    shadowMesh,
    setColor: (hex) => paintMats.forEach((m) => m.color.set(hex)),
  };
}

// ================= 9. 空勤總隊 UH-60M 黑鷹直升機 (NASC Taiwan Black Hawk!) =================
function buildBlackHawk(color: string, secondary = '#f8fafc'): VehicleVisual {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const shadowMesh = makeContactShadow(3.6, 10.5);
  root.add(shadowMesh);

  const paintMat = makePaintMat(color, 0.22, 0.38);
  const whiteMat = makePaintMat(secondary, 0.25, 0.25);
  const paintMats = [paintMat];
  const hlMat = makeHeadlightMat();
  const blMat = makeBrakeMat();

  // UH-60M sleek fuselage profile
  const fuselage = extrudeSideProfile(
    [
      [-4.6, 0.95],
      [-3.7, 1.55],
      [-2.2, 2.38],
      [1.8, 2.38],
      [2.8, 1.85],
      [2.5, 0.82],
      [-3.5, 0.80],
      [-4.6, 0.95],
    ],
    2.15,
    paintMat,
    0.14,
    0.22
  );
  bodyGroup.add(fuselage);

  // Iconic NASC white upper band & rescue door stripe
  const whiteStripe = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.42, 5.2), whiteMat);
  whiteStripe.position.set(0, 1.48, -0.6);
  const cockpitGlass = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.78, 1.65), glassMat);
  cockpitGlass.position.set(0, 1.78, -2.75);
  cockpitGlass.rotation.x = 0.24;
  const cabinWin = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.56, 2.65), glassMat);
  cabinWin.position.set(0, 1.78, -0.35);
  bodyGroup.add(whiteStripe, cockpitGlass, cabinWin);

  // Twin turbine engine nacelles on top
  for (const sx of [-0.62, 0.62]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 2.4, 12), darkTrimMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(sx, 2.48, -0.35);
    bodyGroup.add(pod);
  }

  // Tapered tail boom & vertical fin + horizontal stabilator
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.48, 5.6, 12), paintMat);
  boom.rotation.x = Math.PI / 2;
  boom.position.set(0, 1.68, 4.65);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.75, 0.88), paintMat);
  fin.position.set(0, 2.28, 7.25);
  fin.rotation.x = -0.22;
  const stab = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.08, 0.55), whiteMat);
  stab.position.set(0, 1.56, 7.35);
  bodyGroup.add(boom, fin, stab);

  // Landing skids / struts with wheels
  for (const sx of [-1.05, 1.05]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.95, 8), darkTrimMat);
    strut.position.set(sx, 0.62, -1.65);
    strut.rotation.z = sx * 0.35;
    const wheel = buildRealisticWheel(0.32, 0.18, true, 4, false);
    wheel.position.set(sx * 1.16, 0.32, -1.65);
    bodyGroup.add(strut, wheel);
  }

  // 4-blade Main Rotor
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 2.95, -0.45);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.62, 10), darkTrimMat);
  mast.position.y = -0.22;
  mainRotor.add(mast);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 6.2), darkTrimMat);
    blade.rotation.y = (i * Math.PI) / 2;
    blade.position.set(Math.sin((i * Math.PI) / 2) * 3.1, 0, Math.cos((i * Math.PI) / 2) * 3.1);
    mainRotor.add(blade);
  }
  bodyGroup.add(mainRotor);

  // 4-blade Tail Rotor
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.26, 2.68, 7.35);
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 1.25), darkTrimMat);
    b.rotation.x = (i * Math.PI) / 2;
    tailRotor.add(b);
  }
  bodyGroup.add(tailRotor);

  // NASC Beacon & Searchlight
  const sirenRedMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: new THREE.Color(0xff1111),
    emissiveIntensity: 3.0,
  });
  const sirenBlueMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0xfff5d6),
    emissiveIntensity: 2.5,
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), sirenRedMat);
  beacon.position.set(0, 3.18, 7.25);
  const search = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), hlMat);
  search.position.set(0, 0.72, -3.65);
  bodyGroup.add(beacon, search);

  return {
    root,
    bodyGroup,
    spinWheels: [],
    frontSteerPivots: [],
    headlightMats: [hlMat],
    brakeLightMats: [blMat],
    sirenRedMat,
    sirenBlueMat,
    mainRotor,
    tailRotor,
    paintMats,
    shadowMesh,
    setColor: (hex) => paintMats.forEach((m) => m.color.set(hex)),
  };
}

export function buildVehicleVisual(id: VehicleId, colorOverride?: string): VehicleVisual {
  const spec = getVehicleSpec(id);
  const col = colorOverride || spec.defaultColor;
  switch (id) {
    case 'ferrari-458':
      return buildFerrari458(col);
    case 'gtr-r35':
      return buildGtrR35(col);
    case 'altis-taxi':
      return buildSedan(col, 'taxi');
    case 'taiwan-police':
      return buildSedan(col, 'police');
    case 'benz-g63':
      return buildSuv(col, true);
    case 'toyota-rav4':
      return buildSuv(col, false);
    case 'veryca-truck':
      return buildVerycaTruck(col);
    case 'tamsui-bus-r26':
      return buildTamsuiBus(col, spec.secondaryColor);
    case 'honda-ct125':
      return buildMotorcycle(col, false);
    case 'sym-scooter-125':
      return buildMotorcycle(col, true);
    case 'tamsui-ferry':
      return buildTamsuiFerry(col, spec.secondaryColor);
    case 'nasc-blackhawk':
      return buildBlackHawk(col, spec.secondaryColor);
  }
}
