import * as THREE from 'three';
import {
  DEFAULT_GOOGLE_MAPS_API_KEY,
  TAMSUI_BBOX,
} from '../config/mapBounds';
import { TamsuiWorldData } from './worldData';

const STORAGE_KEY = 'tamsui_gta_gmaps_key';

export interface CameraTargetState {
  x: number;
  y: number;
  z: number;
  headingDeg: number; // 0 = North, 90 = East, 180 = South, 270 = West
  tiltDeg: number; // 0 = straight down, 90 = horizontal
  rangeMeters: number;
}

export class GoogleMap3DController {
  private container: HTMLElement;
  private mapEl: any = null;
  private mapMode: 'SATELLITE' | 'HYBRID' = 'SATELLITE';
  private apiKey: string;
  private ready = false;
  public authFailed = false;
  public lastError = '';

  public onAuthError?: (reason: string) => void;
  public onReady?: () => void;

  constructor(container: HTMLElement) {
    this.container = container;
    const saved = localStorage.getItem(STORAGE_KEY)?.trim();
    const urlKey = new URLSearchParams(window.location.search).get('key')?.trim();
    this.apiKey = urlKey || saved || DEFAULT_GOOGLE_MAPS_API_KEY;
  }

  public getApiKey(): string {
    return this.apiKey;
  }

  public saveApiKey(newKey: string): void {
    const trimmed = newKey.trim();
    if (!trimmed) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, trimmed);
    }
    window.location.reload();
  }

  public async init(initialLat: number, initialLng: number, initialAlt: number): Promise<void> {
    (window as any).gm_authFailure = () => {
      this.authFailed = true;
      this.lastError = 'Google Maps API 金鑰授權失敗或網域未加入白名單 (RefererNotAllowedMapError)';
      this.onAuthError?.(this.lastError);
    };

    // Intercept console.error briefly to detect RefererNotAllowedMapError cleanly
    const origErr = console.error.bind(console);
    console.error = (...args: unknown[]) => {
      const msg = args.map(String).join(' ');
      if (msg.includes('RefererNotAllowedMapError') || msg.includes('ApiNotActivatedMapError') || msg.includes('InvalidKeyMapError')) {
        this.authFailed = true;
        this.lastError = msg.split('\n')[0];
        this.onAuthError?.(this.lastError);
      }
      origErr(...args);
    };

    await this.loadGoogleMapsBootstrap(this.apiKey);
    const g = (window as any).google;
    if (!g?.maps?.importLibrary) {
      throw new Error('Google Maps JS API 載入失敗');
    }

    const { Map3DElement, MapMode } = await g.maps.importLibrary('maps3d');
    const el = new Map3DElement({
      center: { lat: initialLat, lng: initialLng, altitude: initialAlt },
      range: 34,
      tilt: 64,
      heading: 312,
      mode: MapMode ? MapMode.SATELLITE : 'SATELLITE',
      defaultUIHidden: true,
      bounds: {
        north: TAMSUI_BBOX.north + 0.015,
        south: TAMSUI_BBOX.south - 0.015,
        east: TAMSUI_BBOX.east + 0.015,
        west: TAMSUI_BBOX.west - 0.015,
      },
    });
    el.style.width = '100%';
    el.style.height = '100%';
    el.style.display = 'block';
    this.container.innerHTML = '';
    this.container.appendChild(el);
    this.mapEl = el;
    this.ready = true;
    this.onReady?.();
  }

  private loadGoogleMapsBootstrap(key: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if ((window as any).google?.maps?.importLibrary) {
        resolve();
        return;
      }
      const w = window as any;
      w.google = w.google || {};
      w.google.maps = w.google.maps || {};
      const script = document.createElement('script');
      script.async = true;
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=beta&libraries=maps3d&loading=async&callback=__tamsuiGmapsInit`;
      w.__tamsuiGmapsInit = () => resolve();
      script.onerror = () => reject(new Error('無法載入 Google Maps 3D Maps API 指令碼'));
      document.head.appendChild(script);
    });
  }

  public toggleMode(): 'SATELLITE' | 'HYBRID' {
    this.mapMode = this.mapMode === 'SATELLITE' ? 'HYBRID' : 'SATELLITE';
    if (this.mapEl) {
      this.mapEl.mode = this.mapMode;
    }
    return this.mapMode;
  }

  public getMode(): 'SATELLITE' | 'HYBRID' {
    return this.mapMode;
  }

  // Exact pixel-locked synchronization between Google Map3DElement and Three.js PerspectiveCamera!
  // Calibrated directly against Google Map3DElement (vertical FOV = map.fov || 35 deg, MSL altitude).
  public syncCamera(
    state: CameraTargetState,
    threeCamera: THREE.PerspectiveCamera,
    world: TamsuiWorldData
  ): void {
    const headingNorm = ((state.headingDeg % 360) + 360) % 360;
    const tiltClamped = Math.max(8, Math.min(82, state.tiltDeg));
    const rangeClamped = Math.max(12, Math.min(900, state.rangeMeters));

    let activeFov = 35;
    if (this.ready && this.mapEl) {
      const { lat, lng } = world.xzToLatLng(state.x, state.z);
      this.mapEl.center = { lat, lng, altitude: state.y };
      this.mapEl.heading = headingNorm;
      this.mapEl.tilt = tiltClamped;
      this.mapEl.range = rangeClamped;
      const reportedFov = Number(this.mapEl.fov);
      if (Number.isFinite(reportedFov) && reportedFov > 10 && reportedFov < 110) {
        activeFov = reportedFov;
      }
    }

    if (Math.abs(threeCamera.fov - activeFov) > 0.05) {
      threeCamera.fov = activeFov;
      threeCamera.updateProjectionMatrix();
    }

    const T = (tiltClamped * Math.PI) / 180;
    const H = (headingNorm * Math.PI) / 180;
    const horiz = rangeClamped * Math.sin(T);
    const vert = rangeClamped * Math.cos(T);

    // Three.js ENU: +X = East, +Y = Up, -Z = North
    // Camera looking in direction (sin H, -cos H) sits behind target by (-sin H, +cos H)
    threeCamera.position.set(
      state.x - horiz * Math.sin(H),
      state.y + vert,
      state.z + horiz * Math.cos(H)
    );
    threeCamera.up.set(0, 1, 0);
    threeCamera.lookAt(state.x, state.y, state.z);
    threeCamera.updateMatrixWorld();
  }
}
