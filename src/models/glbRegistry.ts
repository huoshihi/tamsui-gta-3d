import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getVehicleSpec } from '../config/vehicles';
import { VehicleId, VehicleVisual } from '../types';

export interface AnimatedHumanInstance {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: {
    idle?: THREE.AnimationAction;
    walk?: THREE.AnimationAction;
    run?: THREE.AnimationAction;
  };
  currentClip: 'idle' | 'walk' | 'run';
  update: (dt: number, speedMps: number, panicked?: boolean) => void;
}

class GlbRegistry {
  private loader: GLTFLoader;
  private cache = new Map<string, { scene: THREE.Group; animations: THREE.AnimationClip[] }>();
  private loadingPromises = new Map<string, Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>>();
  public shadowTexture!: THREE.CanvasTexture;
  private texCache = new Map<string, THREE.CanvasTexture>();

  constructor() {
    this.loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath('./draco/');
    this.loader.setDRACOLoader(draco);
    this.loader.setMeshoptDecoder(MeshoptDecoder);
  }

  public initTextures(): void {
    if (this.shadowTexture) return;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 16, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0,0,0,0.78)');
    grad.addColorStop(0.62, 'rgba(0,0,0,0.42)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    this.shadowTexture = new THREE.CanvasTexture(c);
    this.shadowTexture.colorSpace = THREE.SRGBColorSpace;
  }

  public async loadGlb(filename: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> {
    const existing = this.cache.get(filename);
    if (existing) return existing;
    let prom = this.loadingPromises.get(filename);
    if (!prom) {
      prom = this.loader.loadAsync(`./models/${filename}`).then((gltf) => {
        const entry = { scene: gltf.scene, animations: gltf.animations || [] };
        this.cache.set(filename, entry);
        return entry;
      });
      this.loadingPromises.set(filename, prom);
    }
    return prom;
  }

  // Preload core street models (instant start + rich realistic NPC traffic right away!)
  public async preloadCore(onProgress?: (pct: number, label: string) => void): Promise<void> {
    this.initTextures();
    const coreFiles = [
      'ferrari.glb',
      'toyota_corolla.glb',
      'police_charger.glb',
      'toyota_corolla_cross.glb',
      'honda_crv.glb',
      'mercedes_gclass.glb',
      'mazda_titan.glb',
      'honda_cb750.glb',
      'soldier.glb',
      'cesium_man.glb',
    ];
    let done = 0;
    await Promise.all(
      coreFiles.map((f) =>
        this.loadGlb(f).then(() => {
          done++;
          onProgress?.(done / coreFiles.length, f);
        })
      )
    );
  }

  public isLoaded(filename: string): boolean {
    return this.cache.has(filename);
  }

  public getDecalTexture(
    key: string,
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
  ): THREE.CanvasTexture {
    const cached = this.texCache.get(key);
    if (cached) return cached;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d')!, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.texCache.set(key, tex);
    return tex;
  }

  // Build an authentic real-world .glb vehicle instance, auto-scaled to exact meters & grounded at y=0!
  public buildVehicleInstance(
    id: VehicleId,
    colorOverride?: string,
    withHeadlightSpots = false
  ): VehicleVisual {
    const spec = getVehicleSpec(id);
    const entry = this.cache.get(spec.glbFile) ?? this.cache.get('ferrari.glb')!;

    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    // Contact shadow plane directly underneath tires
    const shGeo = new THREE.PlaneGeometry(spec.width * 1.35, spec.length * 1.18);
    shGeo.rotateX(-Math.PI / 2);
    const shadowMesh = new THREE.Mesh(
      shGeo,
      new THREE.MeshBasicMaterial({
        map: this.shadowTexture,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      })
    );
    shadowMesh.position.y = 0.04;
    root.add(shadowMesh);

    const cloned = entry.scene.clone(true);
    const paintMats: THREE.MeshStandardMaterial[] = [];
    const spinWheels: THREE.Object3D[] = [];
    const headlightGlows: THREE.MeshStandardMaterial[] = [];
    const brakeGlows: THREE.MeshStandardMaterial[] = [];

    // Measure raw bounds and normalize to exact real-world vehicle length (meters) + orient forward (-Z)!
    const rawBox = new THREE.Box3().setFromObject(cloned);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);
    const rawLen = Math.max(0.01, Math.max(rawSize.z, rawSize.x));
    const scale = spec.length / rawLen;

    const modelWrap = new THREE.Group();
    cloned.scale.setScalar(scale);
    cloned.rotation.y = spec.yawOffset;
    modelWrap.add(cloned);
    modelWrap.updateMatrixWorld(true);

    const normBox = new THREE.Box3().setFromObject(modelWrap);
    const normCenter = new THREE.Vector3();
    normBox.getCenter(normCenter);
    cloned.position.set(-normCenter.x, -normBox.min.y, -normCenter.z);

    // Clone materials selectively so each vehicle supports custom paint color & realistic clearcoat!
    const wantTint = Boolean(colorOverride || spec.isTaxi);
    const tintColor = new THREE.Color(colorOverride || spec.defaultColor);

    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const nameLow = mesh.name.toLowerCase();
        if (nameLow.includes('wheel_') || nameLow === 'wheel_fl' || nameLow === 'wheel_fr' || nameLow === 'wheel_rl' || nameLow === 'wheel_rr') {
          spinWheels.push(mesh);
        }

        const processMat = (m: THREE.Material): THREE.Material => {
          const mat = m.clone() as THREE.MeshStandardMaterial;
          const mn = (mat.name || '').toLowerCase();
          const isBodyPaint =
            mn.includes('body') ||
            mn.includes('paint') ||
            mn.includes('carpaint') ||
            mn.includes('primary') ||
            mn.includes('chassis') ||
            mn.includes('exterior') ||
            mn.includes('color') ||
            nameLow === 'body' ||
            (spec.isTaxi && !mn.includes('glass') && !mn.includes('window') && !mn.includes('tire') && !mn.includes('wheel') && !mn.includes('black') && !mn.includes('chrome') && !mn.includes('interior') && !mn.includes('light') && mat.color && (mat.color.r + mat.color.g + mat.color.b) > 1.2);

          if (isBodyPaint && mat.color) {
            if (wantTint) mat.color.copy(tintColor);
            if ('roughness' in mat) mat.roughness = Math.min(mat.roughness ?? 0.3, 0.24);
            if ('metalness' in mat) mat.metalness = Math.max(mat.metalness ?? 0.35, 0.45);
            paintMats.push(mat);
          }
          return mat;
        };

        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map(processMat);
        } else if (mesh.material) {
          mesh.material = processMat(mesh.material);
        }
      }
    });

    bodyGroup.add(modelWrap);

    // Add real working glowing headlight / brake light sprites & Taiwan plates/accessories!
    const hlMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xfff5d6),
      emissiveIntensity: 2.2,
    });
    const blMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: new THREE.Color(0xff1e1e),
      emissiveIntensity: 1.0,
    });
    headlightGlows.push(hlMat);
    brakeGlows.push(blMat);

    const halfW = spec.width * 0.34;
    const halfL = spec.length * 0.49;
    const lightY = spec.category === 'moto' ? 0.85 : Math.min(0.82, spec.height * 0.48);

    if (spec.category === 'moto') {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), hlMat);
      hl.position.set(0, lightY, -halfL + 0.1);
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.05), blMat);
      bl.position.set(0, lightY, halfL - 0.1);
      bodyGroup.add(hl, bl);
    } else {
      for (const s of [-1, 1]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.06), hlMat);
        hl.position.set(s * halfW, lightY, -halfL);
        const bl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, 0.06), blMat);
        bl.position.set(s * halfW, lightY + 0.08, halfL);
        bodyGroup.add(hl, bl);
      }
    }

    // Real dynamic SpotLight headlight beams for the player vehicle (lights up Tamsui streets at dusk/night!)
    let headlightSpotL: THREE.SpotLight | undefined;
    let headlightSpotR: THREE.SpotLight | undefined;
    if (withHeadlightSpots) {
      const makeBeam = (sx: number) => {
        const sp = new THREE.SpotLight(0xfff4d4, 0, 55, Math.PI / 5.5, 0.55, 1.3);
        sp.position.set(sx, lightY + 0.1, -halfL);
        const tgt = new THREE.Object3D();
        tgt.position.set(sx * 0.6, 0.2, -halfL - 22);
        bodyGroup.add(tgt);
        sp.target = tgt;
        bodyGroup.add(sp);
        return sp;
      };
      headlightSpotL = makeBeam(-halfW);
      headlightSpotR = makeBeam(halfW);
    }

    // Glowing Taiwan Taxi roof lightbox (`TAXI 55688 台灣大車隊`) on the real Toyota Corolla GLB!
    if (spec.isTaxi) {
      const taxiTex = this.getDecalTexture('tw_taxi_sign', 256, 96, (ctx, w, h) => {
        ctx.fillStyle = '#fde047';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 6;
        ctx.strokeRect(4, 4, w - 8, h - 8);
        ctx.fillStyle = '#111827';
        ctx.font = '900 44px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('TAXI', w / 2, 52);
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText('55688 台灣大車隊', w / 2, 82);
      });
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.19, 0.20),
        new THREE.MeshStandardMaterial({
          map: taxiTex,
          emissive: new THREE.Color(0xfacc15),
          emissiveIntensity: 1.1,
        })
      );
      sign.position.set(0, spec.height + 0.08, 0.05);
      bodyGroup.add(sign);
    }

    // Real Police Red/Blue Flashing LED Strobe Lights on the real Police Charger GLB!
    let sirenRedMat: THREE.MeshStandardMaterial | undefined;
    let sirenBlueMat: THREE.MeshStandardMaterial | undefined;
    let sirenRedLight: THREE.PointLight | undefined;
    let sirenBlueLight: THREE.PointLight | undefined;
    if (spec.isPolice) {
      sirenRedMat = new THREE.MeshStandardMaterial({
        color: 0xff2222,
        emissive: new THREE.Color(0xff1111),
        emissiveIntensity: 4.0,
      });
      sirenBlueMat = new THREE.MeshStandardMaterial({
        color: 0x2563eb,
        emissive: new THREE.Color(0x1d4ed8),
        emissiveIntensity: 4.0,
      });
      const redPod = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.18), sirenRedMat);
      redPod.position.set(-0.34, spec.height + 0.06, 0.08);
      const bluePod = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.18), sirenBlueMat);
      bluePod.position.set(0.34, spec.height + 0.06, 0.08);
      sirenRedLight = new THREE.PointLight(0xff1a1a, 0, 26);
      sirenRedLight.position.set(-0.5, spec.height + 0.5, 0.1);
      sirenBlueLight = new THREE.PointLight(0x2563eb, 0, 26);
      sirenBlueLight.position.set(0.5, spec.height + 0.5, 0.1);
      bodyGroup.add(redPod, bluePod, sirenRedLight, sirenBlueLight);
    }

    // Add realistic helmeted rider on motorcycles (Honda CB750 & Suzuki GSX-R 750)
    let riderGroup: THREE.Group | undefined;
    if (spec.category === 'moto') {
      riderGroup = new THREE.Group();
      const jMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
      const pMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
      const hMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.15, metalness: 0.35 });
      const vMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.08, metalness: 0.85 });
      const leanFwd = id === 'suzuki-gsxr750' ? -0.58 : -0.22;
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.35, 6, 12), jMat);
      torso.position.set(0, 1.18, 0.14);
      torso.rotation.x = leanFwd;
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), hMat);
      helmet.position.set(0, id === 'suzuki-gsxr750' ? 1.44 : 1.56, id === 'suzuki-gsxr750' ? -0.10 : 0.04);
      const visor = new THREE.Mesh(new THREE.SphereGeometry(0.148, 12, 10, -1.1, 2.2, 0.9, 0.9), vMat);
      visor.position.copy(helmet.position);
      visor.rotation.y = Math.PI;
      riderGroup.add(torso, helmet, visor);
      for (const s of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.42, 4, 8), jMat);
        arm.position.set(s * 0.21, 1.14, -0.16);
        arm.rotation.x = 1.1;
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.44, 4, 8), pMat);
        leg.position.set(s * 0.19, 0.72, 0.04);
        leg.rotation.x = 0.85;
        riderGroup.add(arm, leg);
      }
      bodyGroup.add(riderGroup);
    }

    return {
      root,
      bodyGroup,
      modelRoot: modelWrap,
      spinWheels,
      headlightSpotL,
      headlightSpotR,
      headlightGlows,
      brakeGlows,
      sirenRedMat,
      sirenBlueMat,
      sirenRedLight,
      sirenBlueLight,
      riderGroup,
      paintMats,
      shadowMesh,
      setColor: (hex: string) => paintMats.forEach((m) => m.color.set(hex)),
    };
  }

  // Build a REAL rigged animated 3D human at EXACT 1.72m real-world human height!
  // (Never use Box3 on SkinnedMesh pre-pose; use known exact native meters!)
  public buildRiggedHuman(variant: 'player' | 'civilian_m' | 'civilian_f' = 'player', tintHex?: number): AnimatedHumanInstance {
    const file =
      variant === 'player' ? 'soldier.glb' :
      variant === 'civilian_f' ? 'michelle.glb' : 'cesium_man.glb';
    const entry = this.cache.get(file) ?? this.cache.get('cesium_man.glb')!;
    const cloned = SkeletonUtils.clone(entry.scene);

    const root = new THREE.Group();
    // Exact calibrated native heights (Soldier = 1.80m, CesiumMan = 1.65m, Michelle = 1.72m)
    const sc = variant === 'player' ? 0.96 : variant === 'civilian_f' ? 0.01 : 1.04;
    cloned.scale.setScalar(sc);
    // Soldier faces -Z natively; CesiumMan & Michelle face +Z -> rotate PI so all face -Z!
    if (variant !== 'player') cloned.rotation.y = Math.PI;

    cloned.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const mesh = o as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (tintHex !== undefined && mesh.material && !Array.isArray(mesh.material)) {
          const mat = mesh.material.clone() as THREE.MeshStandardMaterial;
          if (mat.color) mat.color.lerp(new THREE.Color(tintHex), 0.38);
          mesh.material = mat;
        }
      }
    });
    root.add(cloned);

    // Contact shadow under feet
    const shGeo = new THREE.PlaneGeometry(0.85, 0.85);
    shGeo.rotateX(-Math.PI / 2);
    const sh = new THREE.Mesh(
      shGeo,
      new THREE.MeshBasicMaterial({ map: this.shadowTexture, transparent: true, depthWrite: false, opacity: 0.65 })
    );
    sh.position.y = 0.03;
    root.add(sh);

    const mixer = new THREE.AnimationMixer(cloned);
    const actions: AnimatedHumanInstance['actions'] = {};
    for (const clip of entry.animations) {
      const n = clip.name.toLowerCase();
      if (n.includes('idle')) actions.idle = mixer.clipAction(clip);
      else if (n.includes('walk')) actions.walk = mixer.clipAction(clip);
      else if (n.includes('run')) actions.run = mixer.clipAction(clip);
      else if (!actions.walk) actions.walk = mixer.clipAction(clip);
    }

    const initial = actions.walk ?? actions.idle;
    initial?.play();

    const inst: AnimatedHumanInstance = {
      root,
      mixer,
      actions,
      currentClip: actions.walk ? 'walk' : 'idle',
      update(dt: number, speedMps: number, panicked = false) {
        const want: 'idle' | 'walk' | 'run' =
          panicked || speedMps > 5.0 ? 'run' : speedMps > 0.35 ? 'walk' : 'idle';
        if (want !== inst.currentClip) {
          const prev = inst.actions[inst.currentClip];
          const next = inst.actions[want] ?? inst.actions.walk ?? inst.actions.idle;
          if (next && next !== prev) {
            next.reset().fadeIn(0.18).play();
            prev?.fadeOut(0.18);
          }
          inst.currentClip = want;
        }
        const timeScale =
          want === 'idle' ? 1.0 : Math.max(0.65, Math.min(2.2, speedMps / (want === 'run' ? 5.5 : 1.9)));
        mixer.update(dt * timeScale);
      },
    };
    return inst;
  }
}

export const glbRegistry = new GlbRegistry();
