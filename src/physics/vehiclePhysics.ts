import * as THREE from 'three';
import { getVehicleSpec } from '../config/vehicles';
import { OnFootState, TimeOfDay, VehicleId, VehiclePhysicsState, VehicleVisual } from '../types';
import { TamsuiWorldData } from '../world/worldData';

export interface PlayerInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
  boost: boolean;
  jump: boolean;
  horn: boolean;
}

export interface PhysicsStepEvents {
  buildingImpact: number;
  waterSplash: boolean;
  drifting: boolean;
}

export function createInitialVehicleState(
  vehicleId: VehicleId,
  x: number,
  y: number,
  z: number,
  yaw: number
): VehiclePhysicsState {
  const spec = getVehicleSpec(vehicleId);
  return {
    position: new THREE.Vector3(x, y, z),
    velocity: new THREE.Vector3(),
    yaw,
    pitch: 0,
    roll: 0,
    speed: 0,
    steerAngle: 0,
    throttle: 0,
    braking: false,
    handbraking: false,
    drifting: false,
    nitro: 100,
    boosting: false,
    lightsOn: true,
    sirenOn: !!spec.isPolice,
    hornOn: false,
    airborne: false,
    inWater: false,
    hp: spec.maxHp,
    maxHp: spec.maxHp,
    destroyed: false,
    wheelSpin: 0,
    suspBounce: 0,
    suspVel: 0,
  };
}

export function stepVehiclePhysics(
  state: VehiclePhysicsState,
  vehicleId: VehicleId,
  input: PlayerInput,
  dt: number,
  world: TamsuiWorldData
): PhysicsStepEvents {
  const spec = getVehicleSpec(vehicleId);
  const events: PhysicsStepEvents = {
    buildingImpact: 0,
    waterSplash: false,
    drifting: false,
  };

  state.hornOn = input.horn;
  const maxSpeedMps = spec.maxSpeedKmh / 3.6;
  const steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);

  const boostMult = input.boost && input.forward && state.nitro > 3 && !state.destroyed ? 1.32 : 1.0;
  state.boosting = boostMult > 1.0;
  state.nitro = state.boosting
    ? Math.max(0, state.nitro - dt * 24)
    : Math.min(100, state.nitro + dt * (state.drifting ? 22 : 9));

  state.braking = false;
  state.handbraking = input.handbrake;

  if (!state.destroyed) {
    if (input.forward) {
      if (state.speed < -0.5) {
        state.speed += spec.brake * 1.45 * dt;
        state.braking = true;
      } else {
        const sr = Math.max(0, state.speed / (maxSpeedMps * boostMult));
        const torque = Math.max(0.2, 1 - sr * 0.72);
        state.speed += spec.accel * boostMult * torque * dt;
      }
      state.throttle = 1;
    } else if (input.backward) {
      if (state.speed > 0.6) {
        state.speed -= spec.brake * dt;
        state.braking = true;
      } else {
        state.speed -= spec.accel * 0.52 * dt;
      }
      state.throttle = -0.5;
    } else {
      state.throttle = 0;
      state.speed *= Math.exp(-dt * 0.85);
      if (Math.abs(state.speed) < 0.08) state.speed = 0;
    }

    if (input.handbrake) {
      state.braking = true;
      state.speed *= Math.exp(-dt * (Math.abs(steerInput) > 0 ? 1.55 : 4.2));
    }
  } else {
    state.speed *= Math.exp(-dt * 3.5);
  }

  state.speed = THREE.MathUtils.clamp(state.speed, -maxSpeedMps * 0.28, maxSpeedMps * boostMult);

  const absSpd = Math.abs(state.speed);
  state.steerAngle = THREE.MathUtils.lerp(state.steerAngle, steerInput * 0.5, Math.min(1, dt * 11));

  const isDrifting =
    spec.category !== 'moto' &&
    input.handbrake &&
    absSpd > 8.5 &&
    Math.abs(steerInput) > 0;
  state.drifting = isDrifting;
  events.drifting = isDrifting;

  if (absSpd > 0.15) {
    const dir = state.speed >= 0 ? 1 : -1;
    const speedFactor = Math.min(1, absSpd / 6.0) * (1 / (1 + absSpd * 0.011));
    const driftBonus = isDrifting ? 1.45 : 1.0;
    state.yaw += steerInput * spec.turnRate * speedFactor * driftBonus * dir * dt;
  }

  const fwdX = -Math.sin(state.yaw);
  const fwdZ = -Math.cos(state.yaw);

  const grip = isDrifting ? 2.3 : spec.category === 'moto' ? 12.5 : 8.8;
  state.velocity.x = THREE.MathUtils.lerp(state.velocity.x, fwdX * state.speed, Math.min(1, dt * grip));
  state.velocity.z = THREE.MathUtils.lerp(state.velocity.z, fwdZ * state.speed, Math.min(1, dt * grip));

  state.position.x += state.velocity.x * dt;
  state.position.z += state.velocity.z * dt;

  // Real 3D Tamsui OSM Building Collisions (cars bounce cleanly off real textured buildings!)
  const collR = Math.max(0.85, Math.min(spec.width, spec.length) * 0.56);
  const coll = world.resolveBuildingCollision(state.position.x, state.position.z, collR);
  if (coll.hit) {
    state.position.x += coll.pushX;
    state.position.z += coll.pushZ;
    if (absSpd > 4) {
      events.buildingImpact = absSpd;
      state.hp = Math.max(0, state.hp - Math.min(30, absSpd * 0.7));
      state.suspVel -= Math.min(2.5, absSpd * 0.1);
    }
    state.speed *= -0.32;
    state.velocity.multiplyScalar(-0.3);
  }

  // Water check
  if (world.isWater(state.position.x, state.position.z)) {
    state.inWater = true;
    events.waterSplash = true;
    state.speed *= Math.exp(-dt * 4.5);
  } else {
    state.inWater = false;
  }

  // Real terrain elevation + spring suspension jounce! (flush on top of asphalt yOff=0.24)
  const groundY = world.getElevation(state.position.x, state.position.z) + 0.25;
  const deltaY = groundY - state.position.y;
  if (Math.abs(deltaY) > 0.08) {
    state.suspVel += THREE.MathUtils.clamp(deltaY * 14, -4, 4) * dt;
  }
  state.position.y = THREE.MathUtils.lerp(state.position.y, groundY, Math.min(1, dt * 18));

  // Damped spring suspension bounce
  state.suspVel += (-state.suspBounce * 68 - state.suspVel * 9.5) * dt;
  state.suspBounce = THREE.MathUtils.clamp(state.suspBounce + state.suspVel * dt, -0.16, 0.16);

  const slope = world.getTerrainSlope(state.position.x, state.position.z, state.yaw);
  const accelSquat = state.throttle * 0.032 - (state.braking && absSpd > 3 ? 0.055 : 0);
  state.pitch = THREE.MathUtils.lerp(state.pitch, slope.pitch + accelSquat, Math.min(1, dt * 8.5));

  const maxLeanRad = (spec.maxLeanDeg * Math.PI) / 180;
  const speedNorm = Math.min(1, absSpd / 18);
  const targetLean =
    spec.category === 'moto'
      ? steerInput * maxLeanRad * speedNorm
      : -steerInput * maxLeanRad * speedNorm;
  state.roll = THREE.MathUtils.lerp(state.roll, slope.roll + targetLean, Math.min(1, dt * 8.5));

  state.wheelSpin += (state.speed * dt) / Math.max(0.2, spec.wheelRadius);

  // Soft bounds clamp
  const pad = 25;
  state.position.x = THREE.MathUtils.clamp(state.position.x, world.minX + pad, world.maxX - pad);
  state.position.z = THREE.MathUtils.clamp(state.position.z, world.minZ + pad, world.maxZ - pad);

  return events;
}

export function stepOnFootPhysics(
  foot: OnFootState,
  input: PlayerInput,
  cameraHeadingRad: number,
  dt: number,
  world: TamsuiWorldData
): void {
  const moveFwd = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
  const moveRight = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const mag = Math.hypot(moveFwd, moveRight);

  foot.sprinting = input.boost && mag > 0.1;
  const maxSpd = foot.sprinting ? 8.2 : 4.2;

  if (mag > 0.1) {
    // Camera forward in XZ: (sin(H), -cos(H)), camera right: (cos(H), sin(H))
    const dx = (Math.sin(cameraHeadingRad) * moveFwd + Math.cos(cameraHeadingRad) * moveRight) / mag;
    const dz = (-Math.cos(cameraHeadingRad) * moveFwd + Math.sin(cameraHeadingRad) * moveRight) / mag;
    const targetYaw = Math.atan2(-dx, -dz);
    let diff = ((targetYaw - foot.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    foot.yaw += diff * Math.min(1, dt * 13);
    foot.speed = THREE.MathUtils.lerp(foot.speed, maxSpd, Math.min(1, dt * 11));

    foot.position.x += dx * foot.speed * dt;
    foot.position.z += dz * foot.speed * dt;

    const coll = world.resolveBuildingCollision(foot.position.x, foot.position.z, 0.55);
    if (coll.hit) {
      foot.position.x += coll.pushX;
      foot.position.z += coll.pushZ;
    }
  } else {
    foot.speed = THREE.MathUtils.lerp(foot.speed, 0, Math.min(1, dt * 13));
  }

  // GTA Jump physics!
  const groundY = world.getElevation(foot.position.x, foot.position.z) + 0.24;
  if (input.jump && foot.grounded) {
    foot.velocityY = 6.2;
    foot.grounded = false;
  }
  foot.velocityY -= 17.5 * dt;
  foot.position.y += foot.velocityY * dt;
  if (foot.position.y <= groundY) {
    foot.position.y = groundY;
    foot.velocityY = 0;
    foot.grounded = true;
  }

  foot.position.x = THREE.MathUtils.clamp(foot.position.x, world.minX + 15, world.maxX - 15);
  foot.position.z = THREE.MathUtils.clamp(foot.position.z, world.minZ + 15, world.maxZ - 15);
}

export function applyVehicleVisualState(
  visual: VehicleVisual,
  state: VehiclePhysicsState,
  timeSec: number,
  timeOfDay: TimeOfDay
): void {
  visual.root.position.copy(state.position);
  visual.root.rotation.set(0, state.yaw, 0);
  visual.bodyGroup.position.y = state.suspBounce;
  visual.bodyGroup.rotation.set(state.pitch, 0, state.roll);

  for (const w of visual.spinWheels) {
    w.rotation.x = -state.wheelSpin;
  }

  const headBeamPower = state.lightsOn ? (timeOfDay === 'night' ? 42 : timeOfDay === 'sunset' ? 16 : 0) : 0;
  if (visual.headlightSpotL) visual.headlightSpotL.intensity = headBeamPower;
  if (visual.headlightSpotR) visual.headlightSpotR.intensity = headBeamPower;

  for (const hm of visual.headlightGlows) {
    hm.emissiveIntensity = state.lightsOn ? (timeOfDay === 'night' ? 3.8 : 2.0) : 0.15;
  }
  for (const bm of visual.brakeGlows) {
    bm.emissiveIntensity = state.braking ? 4.5 : 0.85;
  }

  if (visual.sirenRedMat && visual.sirenBlueMat) {
    if (state.sirenOn) {
      const f = Math.floor(timeSec * 10) % 2 === 0;
      visual.sirenRedMat.emissiveIntensity = f ? 6.0 : 0.3;
      visual.sirenBlueMat.emissiveIntensity = f ? 0.3 : 6.0;
      if (visual.sirenRedLight) visual.sirenRedLight.intensity = f ? 24 : 0;
      if (visual.sirenBlueLight) visual.sirenBlueLight.intensity = f ? 0 : 24;
    } else {
      visual.sirenRedMat.emissiveIntensity = 0.2;
      visual.sirenBlueMat.emissiveIntensity = 0.2;
      if (visual.sirenRedLight) visual.sirenRedLight.intensity = 0;
      if (visual.sirenBlueLight) visual.sirenBlueLight.intensity = 0;
    }
  }
}
