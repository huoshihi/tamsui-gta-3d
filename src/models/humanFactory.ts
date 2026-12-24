import * as THREE from 'three';
import { modelAssets } from './modelAssets';

export interface HumanRig {
  root: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  head: THREE.Group;
  animate: (dt: number, speedMps: number, panicked?: boolean) => void;
}

const SKIN_TONES = [0xf2c9a0, 0xe8b88a, 0xdca574, 0xf7d6b5];
const SHIRT_COLORS = [
  0xf8fafc, 0x1e293b, 0x2563eb, 0xdc2626, 0x059669,
  0xd97706, 0x7c3aed, 0xec4899, 0x475569, 0x0284c7,
];
const PANTS_COLORS = [0x1e3a5f, 0x1f2937, 0x374151, 0x78716c, 0x292524];
const HAIR_COLORS = [0x141418, 0x2c1e16, 0x3f2a1d];

// Shared geometries for fast 30+ simultaneous realistic pedestrians
const geoHead = new THREE.SphereGeometry(0.125, 14, 12);
const geoHair = new THREE.SphereGeometry(0.132, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62);
const geoTorso = new THREE.CapsuleGeometry(0.155, 0.36, 6, 12);
const geoLimbUpper = new THREE.CapsuleGeometry(0.052, 0.26, 5, 8);
const geoLegUpper = new THREE.CapsuleGeometry(0.068, 0.34, 5, 8);
const geoShoe = new THREE.BoxGeometry(0.10, 0.08, 0.22);
const geoBackpack = new THREE.BoxGeometry(0.26, 0.34, 0.14);

export function buildHumanRig(options?: {
  role?: 'player' | 'civilian' | 'student' | 'police';
  shirtHex?: number;
  seed?: number;
}): HumanRig {
  const role = options?.role ?? 'civilian';
  const s = options?.seed ?? Math.floor(Math.random() * 10000);
  const pick = <T,>(arr: T[], off: number): T => arr[(s + off) % arr.length];

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Soft ground shadow
  const shadowGeo = new THREE.PlaneGeometry(0.95, 0.95);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: modelAssets.shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    })
  );
  shadow.position.y = 0.03;
  root.add(shadow);

  const skinMat = new THREE.MeshStandardMaterial({ color: pick(SKIN_TONES, 1), roughness: 0.72 });
  const shirtColor =
    options?.shirtHex ??
    (role === 'player'
      ? 0x111827
      : role === 'police'
      ? 0x1e3a8a
      : pick(SHIRT_COLORS, 3));
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: role === 'police' ? 0x0f172a : pick(PANTS_COLORS, 5),
    roughness: 0.85,
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: pick(HAIR_COLORS, 7), roughness: 0.8 });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: role === 'player' ? 0xef4444 : 0xf1f5f9,
    roughness: 0.65,
  });

  // Torso
  const torso = new THREE.Mesh(geoTorso, shirtMat);
  torso.position.set(0, 1.12, 0);
  body.add(torso);

  // Jacket collar / Police neon vest
  if (role === 'police') {
    const vest = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.38, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x84cc16, emissive: 0x365314, roughness: 0.5 })
    );
    vest.position.set(0, 1.14, 0);
    body.add(vest);
  } else if (role === 'student' || (role === 'civilian' && s % 3 === 0) || role === 'player') {
    const bp = new THREE.Mesh(
      geoBackpack,
      new THREE.MeshStandardMaterial({ color: role === 'player' ? 0xdc2626 : 0x334155, roughness: 0.75 })
    );
    bp.position.set(0, 1.15, 0.18);
    body.add(bp);
  }

  // Head + Hair / Cap
  const head = new THREE.Group();
  head.position.set(0, 1.56, 0);
  const skull = new THREE.Mesh(geoHead, skinMat);
  const hair = new THREE.Mesh(geoHair, hairMat);
  hair.position.y = 0.02;
  head.add(skull, hair);

  if (role === 'police' || role === 'player') {
    const capMat = new THREE.MeshStandardMaterial({
      color: role === 'police' ? 0x0f172a : 0xdc2626,
      roughness: 0.6,
    });
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 12), capMat);
    capTop.position.set(0, 0.11, 0);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.02, 0.14), capMat);
    brim.position.set(0, 0.08, -0.11);
    head.add(capTop, brim);
  }
  body.add(head);

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.22, 1.32, 0);
  const lArmMesh = new THREE.Mesh(geoLimbUpper, shirtMat);
  lArmMesh.position.y = -0.18;
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
  lHand.position.y = -0.36;
  leftArm.add(lArmMesh, lHand);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.22, 1.32, 0);
  const rArmMesh = new THREE.Mesh(geoLimbUpper, shirtMat);
  rArmMesh.position.y = -0.18;
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
  rHand.position.y = -0.36;
  rightArm.add(rArmMesh, rHand);
  body.add(leftArm, rightArm);

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.095, 0.84, 0);
  const lLegMesh = new THREE.Mesh(geoLegUpper, pantsMat);
  lLegMesh.position.y = -0.36;
  const lShoe = new THREE.Mesh(geoShoe, shoeMat);
  lShoe.position.set(0, -0.78, -0.04);
  leftLeg.add(lLegMesh, lShoe);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.095, 0.84, 0);
  const rLegMesh = new THREE.Mesh(geoLegUpper, pantsMat);
  rLegMesh.position.y = -0.36;
  const rShoe = new THREE.Mesh(geoShoe, shoeMat);
  rShoe.position.set(0, -0.78, -0.04);
  rightLeg.add(rLegMesh, rShoe);
  body.add(leftLeg, rightLeg);

  let phase = (s % 100) * 0.06;

  return {
    root,
    body,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    head,
    animate(dt: number, speedMps: number, panicked = false) {
      if (speedMps > 0.15) {
        const freq = panicked ? 12.5 : Math.min(11, 3.8 + speedMps * 1.45);
        phase += dt * freq;
        const swing = panicked ? 0.92 : Math.min(0.82, 0.25 + speedMps * 0.11);
        leftLeg.rotation.x = Math.sin(phase) * swing;
        rightLeg.rotation.x = -Math.sin(phase) * swing;
        if (panicked) {
          leftArm.rotation.x = -2.4 + Math.sin(phase) * 0.45;
          rightArm.rotation.x = -2.4 - Math.sin(phase) * 0.45;
        } else {
          leftArm.rotation.x = -Math.sin(phase) * swing * 0.78;
          rightArm.rotation.x = Math.sin(phase) * swing * 0.78;
        }
        body.position.y = Math.abs(Math.sin(phase)) * (panicked ? 0.09 : 0.05);
      } else {
        phase += dt * 1.8;
        leftLeg.rotation.x *= 0.82;
        rightLeg.rotation.x *= 0.82;
        leftArm.rotation.x *= 0.82;
        rightArm.rotation.x *= 0.82;
        body.position.y = Math.sin(phase) * 0.012;
      }
    },
  };
}
