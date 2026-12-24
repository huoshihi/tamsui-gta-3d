import * as THREE from 'three';
import { getVehicleSpec } from '../config/vehicles';
import { OnFootState, VehicleId, VehiclePhysicsState, VehicleVisual } from '../types';
import { TamsuiWorldData } from '../world/worldData';

export interface PlayerInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
  boost: boolean;
  ascend: boolean;
  descend: boolean;
  horn: boolean;
}

export interface PhysicsStepEvents {
  buildingImpact: number; // >0 when crashed into real Tamsui building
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
    sirenOn: !!spec.hasSiren,
    hornOn: false,
    airborne: spec.category === 'heli',
    inWater: spec.category === 'boat',
    hp: spec.maxHp,
    maxHp: spec.maxHp,
    destroyed: false,
    wheelSpin: 0,
    rotorAngle: 0,
  };
}

export function stepVehiclePhysics(
  state: VehiclePhysicsState,
  vehicleId: VehicleId,
  input: PlayerInput,
  dt: number,
  world: TamsuiWorldData,
  timeSec: number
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

  // ================= HELICOPTER 3D FLIGHT =================
  if (spec.category === 'heli') {
    state.airborne = true;
    const yawRate = 1.65;
    state.yaw += steerInput * yawRate * dt;

    const fwdX = -Math.sin(state.yaw);
    const fwdZ = -Math.cos(state.yaw);
    const targetBoost = input.boost && state.nitro > 4 ? 1.38 : 1.0;
    state.boosting = targetBoost > 1.0 && (input.forward || input.ascend);
    state.nitro = state.boosting
      ? Math.max(0, state.nitro - dt * 22)
      : Math.min(100, state.nitro + dt * 10);

    const accel = spec.accel * targetBoost;
    if (input.forward) {
      state.velocity.x += fwdX * accel * dt;
      state.velocity.z += fwdZ * accel * dt;
    } else if (input.backward) {
      state.velocity.x -= fwdX * accel * 0.72 * dt;
      state.velocity.z -= fwdZ * accel * 0.72 * dt;
    }
    // Air drag
    const drag = Math.exp(-dt * 1.15);
    state.velocity.x *= drag;
    state.velocity.z *= drag;
    const horizSpd = Math.hypot(state.velocity.x, state.velocity.z);
    if (horizSpd > maxSpeedMps * targetBoost) {
      const s = (maxSpeedMps * targetBoost) / horizSpd;
      state.velocity.x *= s;
      state.velocity.z *= s;
    }

    // Vertical collective control (Space = up, Ctrl/Q = down)
    const vertTarget = (input.ascend ? 22 : 0) - (input.descend ? 20 : 0);
    state.velocity.y = THREE.MathUtils.lerp(state.velocity.y, vertTarget, Math.min(1, dt * 4.5));

    state.position.addScaledVector(state.velocity, dt);
    const groundY = world.getElevation(state.position.x, state.position.z);
    const minAlt = Math.max(2, groundY + 1.5);
    if (state.position.y < minAlt) {
      state.position.y = minAlt;
      if (state.velocity.y < 0) state.velocity.y = 0;
    }
    if (state.position.y > 320) state.position.y = 320;

    state.speed = state.velocity.x * fwdX + state.velocity.z * fwdZ;
    const pitchTarget = input.forward ? -0.22 : input.backward ? 0.16 : 0;
    const rollTarget = steerInput * 0.34;
    state.pitch = THREE.MathUtils.lerp(state.pitch, pitchTarget, Math.min(1, dt * 4));
    state.roll = THREE.MathUtils.lerp(state.roll, rollTarget, Math.min(1, dt * 4));
    state.rotorAngle += dt * 32;
    clampToWorldBounds(state, world);
    return events;
  }

  // ================= BOAT / TAMSUI FERRY =================
  if (spec.category === 'boat') {
    const accel = spec.accel * (input.boost && state.nitro > 4 ? 1.35 : 1.0);
    state.boosting = input.boost && input.forward && state.nitro > 4;
    state.nitro = state.boosting
      ? Math.max(0, state.nitro - dt * 20)
      : Math.min(100, state.nitro + dt * 11);

    if (input.forward) state.speed += accel * dt;
    else if (input.backward) state.speed -= spec.brake * 0.7 * dt;
    else state.speed *= Math.exp(-dt * 0.9);

    state.speed = THREE.MathUtils.clamp(state.speed, -maxSpeedMps * 0.35, maxSpeedMps * 1.35);
    const turnEff = Math.min(1, Math.abs(state.speed) / 4 + 0.25);
    const dirSign = state.speed >= -0.5 ? 1 : -1;
    state.yaw += steerInput * spec.turnRate * turnEff * dirSign * dt;

    const fwdX = -Math.sin(state.yaw);
    const fwdZ = -Math.cos(state.yaw);
    const nextX = state.position.x + fwdX * state.speed * dt;
    const nextZ = state.position.z + fwdZ * state.speed * dt;

    // Keep boats in water (or softly bounce off shorelines!)
    if (world.isWater(nextX, nextZ)) {
      state.position.x = nextX;
      state.position.z = nextZ;
    } else {
      state.speed *= -0.35;
      events.buildingImpact = 0.5;
    }
    state.position.y = 0.25 + Math.sin(timeSec * 2.4) * 0.14;
    state.velocity.set(fwdX * state.speed, 0, fwdZ * state.speed);
    state.pitch = Math.sin(timeSec * 2.0) * 0.03 + (state.speed / maxSpeedMps) * 0.06;
    state.roll = THREE.MathUtils.lerp(state.roll, -steerInput * 0.14 * turnEff, Math.min(1, dt * 4));
    state.inWater = true;
    clampToWorldBounds(state, world);
    return events;
  }

  // ================= LAND VEHICLES (CARS, MOTOS, TRUCKS, BUSES, POLICE) =================
  const boostMult = input.boost && input.forward && state.nitro > 3 && !state.destroyed ? 1.32 : 1.0;
  state.boosting = boostMult > 1.0;
  state.nitro = state.boosting
    ? Math.max(0, state.nitro - dt * 25)
    : Math.min(100, state.nitro + dt * (state.drifting ? 18 : 8));

  state.braking = false;
  state.handbraking = input.handbrake;

  if (!state.destroyed) {
    if (input.forward) {
      if (state.speed < -0.5) {
        state.speed += spec.brake * 1.4 * dt;
        state.braking = true;
      } else {
        const speedRatio = Math.max(0, state.speed / (maxSpeedMps * boostMult));
        const torqueCurve = Math.max(0.18, 1 - speedRatio * 0.72);
        state.speed += spec.accel * boostMult * torqueCurve * dt;
      }
      state.throttle = 1;
    } else if (input.backward) {
      if (state.speed > 0.6) {
        state.speed -= spec.brake * dt;
        state.braking = true;
      } else {
        state.speed -= spec.accel * 0.55 * dt;
      }
      state.throttle = -0.5;
    } else {
      state.throttle = 0;
      state.speed *= Math.exp(-dt * 0.85);
      if (Math.abs(state.speed) < 0.08) state.speed = 0;
    }

    if (input.handbrake) {
      state.braking = true;
      state.speed *= Math.exp(-dt * (Math.abs(steerInput) > 0 ? 1.6 : 4.2));
    }
  } else {
    state.speed *= Math.exp(-dt * 3.5);
  }

  state.speed = THREE.MathUtils.clamp(state.speed, -maxSpeedMps * 0.3, maxSpeedMps * boostMult);

  // Steering & GTA drift mechanics
  const absSpd = Math.abs(state.speed);
  const targetSteer = steerInput * 0.52;
  state.steerAngle = THREE.MathUtils.lerp(state.steerAngle, targetSteer, Math.min(1, dt * 11));

  const isDrifting =
    spec.category !== 'moto' &&
    input.handbrake &&
    absSpd > 9 &&
    Math.abs(steerInput) > 0;
  state.drifting = isDrifting;
  events.drifting = isDrifting;

  if (absSpd > 0.15) {
    const dir = state.speed >= 0 ? 1 : -1;
    const speedFactor = Math.min(1, absSpd / 6.5) * (1 / (1 + absSpd * 0.011));
    const driftBonus = isDrifting ? 1.42 : 1.0;
    state.yaw += steerInput * spec.turnRate * speedFactor * driftBonus * dir * dt;
  }

  const fwdX = -Math.sin(state.yaw);
  const fwdZ = -Math.cos(state.yaw);

  // Lateral grip blending (authentic drift slide when handbraking!)
  const targetVx = fwdX * state.speed;
  const targetVz = fwdZ * state.speed;
  const grip = isDrifting ? 2.4 : spec.category === 'moto' ? 12.0 : 8.5;
  state.velocity.x = THREE.MathUtils.lerp(state.velocity.x, targetVx, Math.min(1, dt * grip));
  state.velocity.z = THREE.MathUtils.lerp(state.velocity.z, targetVz, Math.min(1, dt * grip));

  state.position.x += state.velocity.x * dt;
  state.position.z += state.velocity.z * dt;

  // Real Tamsui OSM Building Collisions!
  const collR = Math.max(0.8, Math.min(spec.width, spec.length) * 0.55);
  const coll = world.resolveBuildingCollision(state.position.x, state.position.z, collR);
  if (coll.hit) {
    state.position.x += coll.pushX;
    state.position.z += coll.pushZ;
    const impact = absSpd;
    if (impact > 4) {
      events.buildingImpact = impact;
      state.hp = Math.max(0, state.hp - Math.min(28, impact * 0.65));
    }
    state.speed *= -0.28;
    state.velocity.multiplyScalar(-0.25);
  }

  // Water check (if land vehicle drives into Tamsui River off the pier!)
  if (world.isWater(state.position.x, state.position.z)) {
    state.inWater = true;
    events.waterSplash = true;
    state.speed *= Math.exp(-dt * 4.5);
  } else {
    state.inWater = false;
  }

  // Real Tamsui terrain elevation & hillside pitch/roll
  const groundY = world.getElevation(state.position.x, state.position.z);
  state.position.y = THREE.MathUtils.lerp(state.position.y, groundY, Math.min(1, dt * 16));

  const slope = world.getTerrainSlope(state.position.x, state.position.z, state.yaw);
  const accelSquat = (state.throttle * 0.035) - (state.braking && absSpd > 3 ? 0.055 : 0);
  state.pitch = THREE.MathUtils.lerp(state.pitch, slope.pitch + accelSquat, Math.min(1, dt * 8));

  const maxLeanRad = (spec.maxLeanDeg * Math.PI) / 180;
  const speedNorm = Math.min(1, absSpd / 18);
  const targetLean =
    spec.category === 'moto'
      ? steerInput * maxLeanRad * speedNorm // Motorcycles lean INTO the turn!
      : -steerInput * maxLeanRad * speedNorm; // Cars body-roll OUTWARD!
  state.roll = THREE.MathUtils.lerp(state.roll, slope.roll + targetLean, Math.min(1, dt * 8));

  state.wheelSpin += (state.speed * dt) / Math.max(0.2, spec.wheelRadius);
  clampToWorldBounds(state, world);
  return events;
}

function clampToWorldBounds(state: VehiclePhysicsState, world: TamsuiWorldData): void {
  const pad = 25;
  if (state.position.x < world.minX + pad) {
    state.position.x = world.minX + pad;
    state.speed *= 0.5;
  } else if (state.position.x > world.maxX - pad) {
    state.position.x = world.maxX - pad;
    state.speed *= 0.5;
  }
  if (state.position.z < world.minZ + pad) {
    state.position.z = world.minZ + pad;
    state.speed *= 0.5;
  } else if (state.position.z > world.maxZ - pad) {
    state.position.z = world.maxZ - pad;
    state.speed *= 0.5;
  }
}

export function stepOnFootPhysics(
  foot: OnFootState,
  input: PlayerInput,
  cameraHeadingDeg: number,
  dt: number,
  world: TamsuiWorldData
): void {
  const moveFwd = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
  const moveRight = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const mag = Math.hypot(moveFwd, moveRight);

  foot.sprinting = input.boost && mag > 0.1;
  const maxSpd = foot.sprinting ? 8.8 : 4.6;

  if (mag > 0.1) {
    const camRad = (cameraHeadingDeg * Math.PI) / 180;
    // Camera forward in ENU: (sin(H), -cos(H)), camera right: (cos(H), sin(H))
    const dx = (Math.sin(camRad) * moveFwd + Math.cos(camRad) * moveRight) / mag;
    const dz = (-Math.cos(camRad) * moveFwd + Math.sin(camRad) * moveRight) / mag;
    const targetYaw = Math.atan2(-dx, -dz);
    let diff = ((targetYaw - foot.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    foot.yaw += diff * Math.min(1, dt * 12);
    foot.speed = THREE.MathUtils.lerp(foot.speed, maxSpd, Math.min(1, dt * 10));

    foot.position.x += dx * foot.speed * dt;
    foot.position.z += dz * foot.speed * dt;

    const coll = world.resolveBuildingCollision(foot.position.x, foot.position.z, 0.55);
    if (coll.hit) {
      foot.position.x += coll.pushX;
      foot.position.z += coll.pushZ;
    }
  } else {
    foot.speed = THREE.MathUtils.lerp(foot.speed, 0, Math.min(1, dt * 12));
  }

  foot.position.x = THREE.MathUtils.clamp(foot.position.x, world.minX + 15, world.maxX - 15);
  foot.position.z = THREE.MathUtils.clamp(foot.position.z, world.minZ + 15, world.maxZ - 15);
  const gy = world.getElevation(foot.position.x, foot.position.z);
  foot.position.y = THREE.MathUtils.lerp(foot.position.y, gy, Math.min(1, dt * 14));
}

export function applyVehicleVisualState(
  visual: VehicleVisual,
  state: VehiclePhysicsState,
  timeSec: number
): void {
  visual.root.position.copy(state.position);
  visual.root.rotation.set(0, state.yaw, 0);
  visual.bodyGroup.rotation.set(state.pitch, 0, state.roll);

  for (const pivot of visual.frontSteerPivots) {
    pivot.rotation.y = state.steerAngle;
  }
  for (const w of visual.spinWheels) {
    w.rotation.x = -state.wheelSpin;
  }
  if (visual.mainRotor) {
    visual.mainRotor.rotation.y = state.rotorAngle;
  }
  if (visual.tailRotor) {
    visual.tailRotor.rotation.x = state.rotorAngle * 2.2;
  }
  for (const bm of visual.brakeLightMats) {
    bm.emissiveIntensity = state.braking ? 3.8 : 0.75;
  }
  for (const hm of visual.headlightMats) {
    hm.emissiveIntensity = state.lightsOn ? 2.4 : 0.2;
  }

  // Flashing Taiwan Police Red/Blue LED Lightbar!
  if (visual.sirenRedMat && visual.sirenBlueMat) {
    if (state.sirenOn) {
      const flash = Math.floor(timeSec * 9.5) % 2 === 0;
      visual.sirenRedMat.emissiveIntensity = flash ? 5.5 : 0.35;
      visual.sirenBlueMat.emissiveIntensity = flash ? 0.35 : 5.5;
      if (visual.sirenRedLight) visual.sirenRedLight.intensity = flash ? 6.0 : 0;
      if (visual.sirenBlueLight) visual.sirenBlueLight.intensity = flash ? 0 : 6.0;
    } else {
      visual.sirenRedMat.emissiveIntensity = 0.25;
      visual.sirenBlueMat.emissiveIntensity = 0.25;
      if (visual.sirenRedLight) visual.sirenRedLight.intensity = 0;
      if (visual.sirenBlueLight) visual.sirenBlueLight.intensity = 0;
    }
  }

  // Fade contact shadow smoothly when helicopter climbs high
  if (visual.shadowMesh) {
    visual.shadowMesh.visible = !state.airborne || state.position.y < 35;
  }
}
