import * as THREE from 'three';

export type VehicleId =
  | 'ferrari-458'
  | 'altis-taxi'
  | 'taiwan-police'
  | 'gtr-r35'
  | 'benz-g63'
  | 'toyota-rav4'
  | 'veryca-truck'
  | 'tamsui-bus-r26'
  | 'honda-ct125'
  | 'sym-scooter-125'
  | 'tamsui-ferry'
  | 'nasc-blackhawk';

export type VehicleCategory = 'car' | 'moto' | 'bus' | 'truck' | 'boat' | 'heli';

export interface ColorSwatch {
  name: string;
  hex: string;
  secondary?: string;
}

export interface VehicleSpec {
  id: VehicleId;
  category: VehicleCategory;
  name: string;
  realModel: string;
  subtitle: string;
  tag: string;
  icon: string;
  maxSpeedKmh: number;
  accel: number;
  brake: number;
  turnRate: number;
  maxLeanDeg: number;
  mass: number;
  maxHp: number;
  width: number;
  length: number;
  height: number;
  wheelRadius: number;
  gears: number;
  engineType: 'ferrari-v8' | 'sedan-i4' | 'gtr-v6' | 'suv-v8' | 'diesel-bus' | 'cub-single' | 'scooter-cvt' | 'boat-diesel' | 'heli-turbine';
  defaultColor: string;
  secondaryColor?: string;
  hasSiren?: boolean;
  swatches: ColorSwatch[];
}

export interface VehicleVisual {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  spinWheels: THREE.Object3D[];
  frontSteerPivots: THREE.Object3D[];
  steeringHandle?: THREE.Object3D;
  headlightMats: THREE.MeshStandardMaterial[];
  brakeLightMats: THREE.MeshStandardMaterial[];
  sirenRedMat?: THREE.MeshStandardMaterial;
  sirenBlueMat?: THREE.MeshStandardMaterial;
  sirenRedLight?: THREE.PointLight;
  sirenBlueLight?: THREE.PointLight;
  mainRotor?: THREE.Object3D;
  tailRotor?: THREE.Object3D;
  riderGroup?: THREE.Group;
  paintMats: THREE.MeshPhysicalMaterial[];
  shadowMesh: THREE.Mesh;
  setColor: (hex: string) => void;
}

export interface VehiclePhysicsState {
  position: THREE.Vector3; // Three.js ENU: x=East, y=Alt(MSL), z=-North
  velocity: THREE.Vector3;
  yaw: number; // 0 = North (-Z), +PI/2 = West (-X), -PI/2 = East (+X); headingDeg = (-yaw*180/PI)%360
  pitch: number;
  roll: number;
  speed: number; // m/s signed along forward
  steerAngle: number;
  throttle: number;
  braking: boolean;
  handbraking: boolean;
  drifting: boolean;
  nitro: number; // 0..100
  boosting: boolean;
  lightsOn: boolean;
  sirenOn: boolean;
  hornOn: boolean;
  airborne: boolean;
  inWater: boolean;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  wheelSpin: number;
  rotorAngle: number;
}

export interface OnFootState {
  active: boolean;
  position: THREE.Vector3;
  yaw: number;
  speed: number;
  sprinting: boolean;
  hp: number;
  maxHp: number;
  walkCycle: number;
}

export interface LandmarkPOI {
  id: string;
  name: string;
  sub: string;
  lat: number;
  lng: number;
  heading: number;
  water?: boolean;
  icon: string;
}

export interface WorldRoad {
  id: number;
  n: string; // street name
  t: number; // tier 1=local, 2=arterial, 3=highway
  ow: number; // 0=two-way, 1=forward, -1=reverse
  l: number; // lanes
  br: number; // bridge flag
  p: number[]; // flat [x0, z0, x1, z1, ...]
}

export interface WorldWalkway {
  n: string;
  p: number[];
}

export interface BakedWorldJson {
  bbox: { south: number; west: number; north: number; east: number };
  origin: { lat: number; lng: number };
  mLat: number;
  mLng: number;
  elev: { rows: number; cols: number; data: number[] };
  roads: WorldRoad[];
  walkways: WorldWalkway[];
  buildings: [number, number, number, number][]; // [minX, minZ, maxX, maxZ]
}

export interface RemotePlayerPacket {
  id: string;
  name: string;
  veh: VehicleId;
  col: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pit: number;
  rol: number;
  spd: number;
  str: number;
  brk: number;
  lgt: number;
  srn: number;
  hrn: number;
  hp: number;
  want: number;
  foot: number;
  fx?: number;
  fy?: number;
  fz?: number;
  fyaw?: number;
  fspd?: number;
  t: number;
}

export interface RoomEventPacket {
  type: 'chat' | 'hit' | 'explode' | 'join';
  id: string;
  name: string;
  text?: string;
  targetId?: string;
  vx?: number;
  vy?: number;
  vz?: number;
  dmg?: number;
  x?: number;
  y?: number;
  z?: number;
  t: number;
}

export type CameraMode = 'chase' | 'low' | 'aerial' | 'topdown';
