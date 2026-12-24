import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { TimeOfDay } from '../types';

export class SkyAtmosphere {
  public sky: Sky;
  public sunLight: THREE.DirectionalLight;
  public hemiLight: THREE.HemisphereLight;
  public rimLight: THREE.DirectionalLight;
  public sunDir = new THREE.Vector3();
  public currentMode: TimeOfDay = 'sunset';

  private scene: THREE.Scene;
  private renderer: THREE.WebGLRenderer;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.scene = scene;
    this.renderer = renderer;

    this.sky = new Sky();
    this.sky.scale.setScalar(18000);
    scene.add(this.sky);

    this.hemiLight = new THREE.HemisphereLight(0xfde68a, 0x334155, 0.9);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffb470, 2.8);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 360;
    const d = 115;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.7);
    this.rimLight.position.set(100, 90, 100);
    scene.add(this.rimLight);

    this.applyMode('sunset');
  }

  public applyMode(mode: TimeOfDay): void {
    this.currentMode = mode;
    const u = this.sky.material.uniforms;

    if (mode === 'sunset') {
      // Iconic Tamsui Golden Sunset over the Taiwan Strait — vivid golden-amber contrast!
      u['turbidity'].value = 10.0;
      u['rayleigh'].value = 3.2;
      u['mieCoefficient'].value = 0.012;
      u['mieDirectionalG'].value = 0.88;
      const phi = THREE.MathUtils.degToRad(90 - 5.8);
      const theta = THREE.MathUtils.degToRad(295);
      this.sunDir.setFromSphericalCoords(1, phi, theta);
      u['sunPosition'].value.copy(this.sunDir);

      this.sunLight.color.setHex(0xff9b4a);
      this.sunLight.intensity = 3.1;
      this.hemiLight.color.setHex(0xfcba77);
      this.hemiLight.groundColor.setHex(0x283548);
      this.hemiLight.intensity = 0.78;
      this.rimLight.color.setHex(0x60a5fa);
      this.rimLight.intensity = 0.55;
      this.scene.fog = new THREE.FogExp2(0xc4805a, 0.00048);
      this.renderer.toneMappingExposure = 0.96;
    } else if (mode === 'day') {
      u['turbidity'].value = 3.5;
      u['rayleigh'].value = 1.3;
      u['mieCoefficient'].value = 0.004;
      u['mieDirectionalG'].value = 0.78;
      const phi = THREE.MathUtils.degToRad(90 - 46);
      const theta = THREE.MathUtils.degToRad(220);
      this.sunDir.setFromSphericalCoords(1, phi, theta);
      u['sunPosition'].value.copy(this.sunDir);

      this.sunLight.color.setHex(0xfff9ee);
      this.sunLight.intensity = 3.1;
      this.hemiLight.color.setHex(0xdbeafe);
      this.hemiLight.groundColor.setHex(0x475569);
      this.hemiLight.intensity = 1.15;
      this.rimLight.color.setHex(0xbae6fd);
      this.rimLight.intensity = 0.55;
      this.scene.fog = new THREE.FogExp2(0xa5c8e6, 0.00038);
      this.renderer.toneMappingExposure = 1.05;
    } else {
      // Neon Tamsui Night!
      u['turbidity'].value = 10;
      u['rayleigh'].value = 0.4;
      u['mieCoefficient'].value = 0.002;
      u['mieDirectionalG'].value = 0.6;
      const phi = THREE.MathUtils.degToRad(90 + 6);
      const theta = THREE.MathUtils.degToRad(290);
      this.sunDir.setFromSphericalCoords(1, phi, theta);
      u['sunPosition'].value.copy(this.sunDir);

      this.sunLight.color.setHex(0x60a5fa);
      this.sunLight.intensity = 0.75;
      this.hemiLight.color.setHex(0x1e3a5f);
      this.hemiLight.groundColor.setHex(0x0f172a);
      this.hemiLight.intensity = 0.72;
      this.rimLight.color.setHex(0xf59e0b);
      this.rimLight.intensity = 0.45;
      this.scene.fog = new THREE.FogExp2(0x0b1224, 0.00095);
      this.renderer.toneMappingExposure = 1.12;
    }
  }

  public cycleMode(): TimeOfDay {
    const next: TimeOfDay =
      this.currentMode === 'sunset' ? 'day' : this.currentMode === 'day' ? 'night' : 'sunset';
    this.applyMode(next);
    return next;
  }

  // Keep crisp real-time sun shadows centered around the player!
  public updateShadowFocus(playerPos: THREE.Vector3): void {
    const sunOff = this.sunDir.clone().multiplyScalar(140);
    if (sunOff.y < 30) sunOff.y = 55;
    this.sunLight.position.copy(playerPos).add(sunOff);
    this.sunLight.target.position.copy(playerPos);
    this.sunLight.target.updateMatrixWorld();
  }
}
