import * as THREE from 'three';

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  grow: number;
  gravity: number;
}

export class FxManager {
  private particles: Particle[] = [];
  private scene: THREE.Scene;
  private geoBox = new THREE.SphereGeometry(0.32, 6, 6);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public spawnDriftSmoke(pos: THREE.Vector3, yaw: number): void {
    if (this.particles.length > 140) return;
    const rx = Math.cos(yaw) * 0.72;
    const rz = -Math.sin(yaw) * 0.72;
    for (const s of [-1, 1]) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.geoBox, mat);
      mesh.position.set(pos.x + rx * s, pos.y + 0.25, pos.z + rz * s);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.4, 1.2 + Math.random() * 1.0, (Math.random() - 0.5) * 1.4),
        life: 0,
        maxLife: 0.55 + Math.random() * 0.35,
        grow: 3.4,
        gravity: -0.4,
      });
    }
  }

  public spawnSparks(pos: THREE.Vector3, count = 12): void {
    for (let i = 0; i < count && this.particles.length < 180; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xfef08a : 0xf97316,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.geoBox, mat);
      mesh.scale.setScalar(0.35);
      mesh.position.set(pos.x, pos.y + 0.8, pos.z);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          4 + Math.random() * 8,
          (Math.random() - 0.5) * 14
        ),
        life: 0,
        maxLife: 0.38 + Math.random() * 0.28,
        grow: -0.4,
        gravity: 18,
      });
    }
  }

  public spawnExplosion(pos: THREE.Vector3): void {
    for (let i = 0; i < 26; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xfef08a : i % 3 === 1 ? 0xf97316 : 0x334155,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.geoBox, mat);
      mesh.scale.setScalar(1.2);
      mesh.position.set(pos.x, pos.y + 1.0, pos.z);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 18,
          5 + Math.random() * 14,
          (Math.random() - 0.5) * 18
        ),
        life: 0,
        maxLife: 0.8 + Math.random() * 0.65,
        grow: 4.5,
        gravity: 9.5,
      });
    }
  }

  public spawnWaterWake(pos: THREE.Vector3, yaw: number): void {
    if (this.particles.length > 140) return;
    const bx = Math.sin(yaw) * 4.5;
    const bz = Math.cos(yaw) * 4.5;
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.geoBox, mat);
    mesh.scale.set(1.8, 0.35, 1.8);
    mesh.position.set(pos.x + bx + (Math.random() - 0.5) * 1.4, 0.22, pos.z + bz + (Math.random() - 0.5) * 1.4);
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.3, (Math.random() - 0.5) * 1.6),
      life: 0,
      maxLife: 0.9,
      grow: 2.2,
      gravity: 0,
    });
  }

  public update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const frac = p.life / p.maxLife;
      const scaleAdd = Math.max(0.1, 1 + p.grow * frac);
      p.mesh.scale.setScalar(scaleAdd * 0.55);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - frac) * 0.85);
    }
  }
}
