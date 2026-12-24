import { DEFAULT_GOOGLE_MAPS_API_KEY, TAMSUI_BBOX } from '../config/mapBounds';

const STORAGE_KEY = 'tamsui_gta_gmaps_key';

// On-demand Google Maps Platform 3D Maps Aerial Satellite View Modal!
// Uses the user's real Google Maps 3D API key to view live player coordinates in Photorealistic 3D!
export class Google3DSatelliteModal {
  private container: HTMLElement;
  private mapEl: any = null;
  private apiKey: string;
  private initialized = false;

  constructor(container: HTMLElement) {
    this.container = container;
    this.apiKey =
      new URLSearchParams(window.location.search).get('key')?.trim() ||
      localStorage.getItem(STORAGE_KEY)?.trim() ||
      DEFAULT_GOOGLE_MAPS_API_KEY;
  }

  public getApiKey(): string {
    return this.apiKey;
  }

  public saveApiKey(k: string): void {
    const t = k.trim();
    if (t) localStorage.setItem(STORAGE_KEY, t);
    else localStorage.removeItem(STORAGE_KEY);
    window.location.reload();
  }

  public async openAt(lat: number, lng: number, headingDeg: number): Promise<void> {
    if (!this.initialized) {
      await this.loadScript();
      const { Map3DElement, MapMode } = await (window as any).google.maps.importLibrary('maps3d');
      const el = new Map3DElement({
        center: { lat, lng, altitude: 25 },
        range: 220,
        tilt: 58,
        heading: headingDeg,
        mode: MapMode ? MapMode.HYBRID : 'HYBRID',
        bounds: {
          north: TAMSUI_BBOX.north + 0.01,
          south: TAMSUI_BBOX.south - 0.01,
          east: TAMSUI_BBOX.east + 0.01,
          west: TAMSUI_BBOX.west - 0.01,
        },
      });
      el.style.width = '100%';
      el.style.height = '100%';
      this.container.innerHTML = '';
      this.container.appendChild(el);
      this.mapEl = el;
      this.initialized = true;
    } else if (this.mapEl) {
      this.mapEl.center = { lat, lng, altitude: 25 };
      this.mapEl.heading = headingDeg;
      this.mapEl.range = 220;
      this.mapEl.tilt = 58;
    }
  }

  private loadScript(): Promise<void> {
    return new Promise((resolve, reject) => {
      if ((window as any).google?.maps?.importLibrary) {
        resolve();
        return;
      }
      const w = window as any;
      w.google = w.google || {};
      w.google.maps = w.google.maps || {};
      const s = document.createElement('script');
      s.async = true;
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(this.apiKey)}&v=beta&libraries=maps3d&loading=async&callback=__tamsuiG3dSat`;
      w.__tamsuiG3dSat = () => resolve();
      s.onerror = () => reject(new Error('Google Maps 3D API 載入失敗'));
      document.head.appendChild(s);
    });
  }
}
