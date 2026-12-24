import * as THREE from 'three';

export type VehicleId =
  | 'ferrari-458'
  | 'lamborghini-svj'
  | 'porsche-911-gt3'
  | 'nissan-gtr'
  | 'bmw-m4'
  | 'toyota-ae86'
  | 'altis-taxi'
  | 'taiwan-police'
  | 'corolla-cross'
  | 'honda-crv'
  | 'mercedes-gclass'
  | 'toyota-hilux'
  | 'mazda-titan'
  | 'honda-cb750'
  | 'suzuki-gsxr750';

export type VehicleCategory = 'supercar' | 'sports' | 'sedan' | 'suv' | 'truck' | 'moto';

export type TimeOfDay = 'sunset' | 'day' | 'night';

export type WeaponId = 'fist' | 'pistol' | 'rifle' | 'rpg';

export type CameraMode = 'gta' | 'close' | 'hood' | 'aerial';

export interface ColorSwatch {
  name: string;
  hex: string;
}

export interface VehicleSpec {
  id: VehicleId;
  category: VehicleCategory;
  glbFile: string;
  yawOffset: number; // 0 for -Z native (Ferrari), Math.PI for +Z native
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
  engineType: 'ferrari-v8' | 'lambo-v12' | 'gtr-v6' | 'sedan-i4' | 'suv-v8' | 'diesel-truck' | 'moto-i4';
  defaultColor: string;
  isTaxi?: boolean;
  isPolice?: boolean;
  swatches: ColorSwatch[];
}

export interface VehicleVisual {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  modelRoot: THREE.Object3D;
  spinWheels: THREE.Object3D[];
  headlightSpotL?: THREE.SpotLight;
  headlightSpotR?: THREE.SpotLight;
  headlightGlows: THREE.MeshStandardMaterial[];
  brakeGlows: THREE.MeshStandardMaterial[];
  sirenRedMat?: THREE.MeshStandardMaterial;
  sirenBlueMat?: THREE.MeshStandardMaterial;
  sirenRedLight?: THREE.PointLight;
  sirenBlueLight?: THREE.PointLight;
  riderGroup?: THREE.Group;
  paintMats: THREE.MeshStandardMaterial[];
  shadowMesh: THREE.Mesh;
  setColor: (hex: string) => void;
}

export interface VehiclePhysicsState {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  steerAngle: number;
  throttle: number;
  braking: boolean;
  handbraking: boolean;
  drifting: boolean;
  nitro: number;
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
  suspBounce: number;
  suspVel: number;
}

export interface OnFootState {
  active: boolean;
  position: THREE.Vector3;
  velocityY: number;
  yaw: number;
  speed: number;
  sprinting: boolean;
  grounded: boolean;
  hp: number;
  maxHp: number;
  weapon: WeaponId;
}

export interface LandmarkPOI {
  id: string;
  name: string;
  sub: string;
  lat: number;
  lng: number;
  heading: number;
  icon: string;
}

export interface WorldRoad {
  id: number;
  n: string;
  t: number;
  ow: number;
  l: number;
  br: number;
  p: number[];
}

export interface WorldWalkway {
  n: string;
  p: number[];
}

export interface RichBuilding {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  height: number;
  style: number; // 0=red-brick old street, 1=taiwan tile, 2=modern tower, 3=campus
}

export interface TrafficSignalSpec {
  x: number;
  z: number;
  yaw: number;
}

export interface BakedWorldJson {
  bbox: { south: number; west: number; north: number; east: number };
  origin: { lat: number; lng: number };
  mLat: number;
  mLng: number;
  elev: { rows: number; cols: number; data: number[] };
  roads: WorldRoad[];
  walkways: WorldWalkway[];
  buildings: number[][];
  signals?: number[][];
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
  type: 'chat' | 'hit' | 'explode';
  id: string;
  name: string;
  text?: string;
  targetId?: string;
  vx?: number;
  vz?: number;
  dmg?: number;
  x?: number;
  y?: number;
  z?: number;
  t: number;
}
