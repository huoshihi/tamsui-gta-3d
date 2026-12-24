import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface LoadedModels {
  ferrariTemplate: THREE.Group | null;
  cesiumManScene: THREE.Group | null;
  cesiumManClips: THREE.AnimationClip[];
  shadowTexture: THREE.CanvasTexture;
  licensePlates: Map<string, THREE.CanvasTexture>;
  decals: Map<string, THREE.CanvasTexture>;
}

class ModelAssetStore {
  public loaded = false;
  public ferrariTemplate: THREE.Group | null = null;
  public cesiumManScene: THREE.Group | null = null;
  public cesiumManClips: THREE.AnimationClip[] = [];
  public shadowTexture!: THREE.CanvasTexture;
  private texCache = new Map<string, THREE.CanvasTexture>();

  public async preload(): Promise<void> {
    if (this.loaded) return;
    this.shadowTexture = this.createContactShadowTexture();

    const draco = new DRACOLoader();
    draco.setDecoderPath('./draco/');
    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);

    const tasks: Promise<void>[] = [
      loader
        .loadAsync('./models/ferrari.glb')
        .then((gltf) => {
          this.ferrariTemplate = gltf.scene;
          this.ferrariTemplate.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const m = obj as THREE.Mesh;
              m.castShadow = true;
              m.receiveShadow = true;
            }
          });
        })
        .catch((err) => {
          console.warn('Ferrari GLB load fallback:', err);
        }),
      loader
        .loadAsync('./models/cesium_man.glb')
        .then((gltf) => {
          this.cesiumManScene = gltf.scene;
          this.cesiumManClips = gltf.animations || [];
        })
        .catch((err) => {
          console.warn('CesiumMan GLB load fallback:', err);
        }),
    ];

    await Promise.all(tasks);
    draco.dispose();
    this.loaded = true;
  }

  public cloneFerrari(): THREE.Group | null {
    if (!this.ferrariTemplate) return null;
    const clone = this.ferrariTemplate.clone(true);
    clone.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((mat) => mat.clone());
        } else if (mesh.material) {
          mesh.material = mesh.material.clone();
        }
      }
    });
    return clone;
  }

  public cloneCesiumMan(): { root: THREE.Object3D; clips: THREE.AnimationClip[] } | null {
    if (!this.cesiumManScene) return null;
    return {
      root: SkeletonUtils.clone(this.cesiumManScene),
      clips: this.cesiumManClips,
    };
  }

  private createContactShadowTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.58, 'rgba(0, 0, 0, 0.42)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Real Taiwan license plates (white car plate, red-on-white taxi plate, green bus plate, white scooter plate)
  public getPlateTexture(code: string, style: 'car' | 'taxi' | 'bus' | 'moto' = 'car'): THREE.CanvasTexture {
    const key = `plate_${style}_${code}`;
    const cached = this.texCache.get(key);
    if (cached) return cached;

    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 112;
    const ctx = c.getContext('2d')!;

    ctx.fillStyle = style === 'bus' ? '#166534' : '#f8fafc';
    ctx.fillRect(0, 0, 256, 112);

    ctx.strokeStyle = style === 'taxi' ? '#dc2626' : style === 'bus' ? '#f8fafc' : '#1e293b';
    ctx.lineWidth = 7;
    ctx.strokeRect(6, 6, 244, 100);

    // Top small header bar
    ctx.fillStyle = style === 'taxi' ? '#b91c1c' : style === 'bus' ? '#dcfce7' : '#334155';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(style === 'taxi' ? '營業小客車' : style === 'bus' ? '淡水客運' : '台灣省 · 新北', 128, 28);

    ctx.fillStyle = style === 'taxi' ? '#dc2626' : style === 'bus' ? '#ffffff' : '#0f172a';
    ctx.font = '900 50px "Consolas", "Arial Black", sans-serif';
    ctx.fillText(code, 128, 86);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.texCache.set(key, tex);
    return tex;
  }

  public getDecalTexture(
    key: string,
    w: number,
    h: number,
    drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
  ): THREE.CanvasTexture {
    const cached = this.texCache.get(key);
    if (cached) return cached;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    drawFn(ctx, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.texCache.set(key, tex);
    return tex;
  }
}

export const modelAssets = new ModelAssetStore();
