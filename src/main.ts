import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PedestrianSystem } from './ai/pedestrianSystem';
import { PoliceSystem } from './ai/policeSystem';
import { NpcTrafficSystem } from './ai/trafficSystem';
import { SoundEngine } from './audio/soundEngine';
import { WEAPON_META, WeaponsSystem } from './combat/weaponsSystem';
import { TAMSUI_LANDMARKS } from './config/mapBounds';
import { getVehicleSpec, VEHICLE_CATALOG } from './config/vehicles';
import { FxManager } from './effects/fxManager';
import { MissionSystem } from './missions/missionSystem';
import { AnimatedHumanInstance, glbRegistry } from './models/glbRegistry';
import { MultiplayerManager } from './net/multiplayer';
import {
  applyVehicleVisualState,
  createInitialVehicleState,
  PlayerInput,
  stepOnFootPhysics,
  stepVehiclePhysics,
} from './physics/vehiclePhysics';
import {
  CameraMode,
  OnFootState,
  TimeOfDay,
  VehicleId,
  VehiclePhysicsState,
  VehicleVisual,
  WeaponId,
} from './types';
import { GtaMinimap } from './ui/minimap';
import { Google3DSatelliteModal } from './world/googleSatelliteModal';
import { SkyAtmosphere } from './world/skyAtmosphere';
import { TamsuiWorldMesh } from './world/tamsuiWorldMesh';
import { TaiwanTrafficSignals } from './world/trafficSignals';
import { TamsuiWorldData } from './world/worldData';

// ================= DOM =================
const canvas = document.getElementById('three-canvas') as HTMLCanvasElement;
const nameplateLayer = document.getElementById('nameplate-layer')!;
const crosshairEl = document.getElementById('crosshair')!;
const loadingScreen = document.getElementById('loading-screen')!;
const loaderFill = document.getElementById('loader-fill')!;
const loaderStatus = document.getElementById('loader-status')!;
const hudEl = document.getElementById('hud')!;
const toastBanner = document.getElementById('toast-banner')!;
const actionPrompt = document.getElementById('action-prompt')!;

const hudStreet = document.getElementById('hud-street')!;
const hudDistrict = document.getElementById('hud-district')!;
const hudAlt = document.getElementById('hud-alt')!;
const hudFps = document.getElementById('hud-fps')!;
const hudOnlineCount = document.getElementById('hud-online-count')!;
const hudTimeLabel = document.getElementById('hud-time-label')!;
const hudCamLabel = document.getElementById('hud-cam-label')!;
const netDot = document.getElementById('net-dot')!;
const netStatus = document.getElementById('net-status')!;

const missionBanner = document.getElementById('mission-banner')!;
const missionTitle = document.getElementById('mission-title')!;
const missionTimer = document.getElementById('mission-timer')!;
const missionDesc = document.getElementById('mission-desc')!;

const wantedBar = document.getElementById('wanted-bar')!;
const hudCash = document.getElementById('hud-cash')!;
const barHp = document.getElementById('bar-hp')!;
const barNitro = document.getElementById('bar-nitro')!;
const btnClearWanted = document.getElementById('btn-clear-wanted')!;

const weaponBar = document.getElementById('weapon-bar')!;
const hudVehIcon = document.getElementById('hud-veh-icon')!;
const hudVehName = document.getElementById('hud-veh-name')!;
const hudVehSub = document.getElementById('hud-veh-sub')!;
const hudSpeed = document.getElementById('hud-speed')!;
const hudGear = document.getElementById('hud-gear')!;
const pillLights = document.getElementById('pill-lights')!;
const pillSiren = document.getElementById('pill-siren')!;
const pillHorn = document.getElementById('pill-horn')!;
const pillFoot = document.getElementById('pill-foot')!;

const minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
const gpsLabel = document.getElementById('gps-label')!;
const gpsDist = document.getElementById('gps-dist')!;
const chatLog = document.getElementById('chat-log')!;
const chatInput = document.getElementById('chat-input') as HTMLInputElement;

// ================= ENGINE OBJECTS =================
const world = new TamsuiWorldData();
const sound = new SoundEngine();
const googleSat = new Google3DSatelliteModal(document.getElementById('google-sat-box')!);

let renderer: THREE.WebGLRenderer;
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
let sky: SkyAtmosphere;
let worldMesh: TamsuiWorldMesh;
let signals: TaiwanTrafficSignals;
let fx: FxManager;
let weapons: WeaponsSystem;
let missions: MissionSystem;
let traffic: NpcTrafficSystem;
let pedestrians: PedestrianSystem;
let police: PoliceSystem;
let multiplayer: MultiplayerManager;
let minimap: GtaMinimap;

let currentVehicleId: VehicleId = 'ferrari-458';
let currentColor = getVehicleSpec('ferrari-458').defaultColor;
let playerVisual!: VehicleVisual;
let playerPhys!: VehiclePhysicsState;
let playerHuman!: AnimatedHumanInstance;

const onFoot: OnFootState = {
  active: false,
  position: new THREE.Vector3(),
  velocityY: 0,
  yaw: 0,
  speed: 0,
  sprinting: false,
  grounded: true,
  hp: 100,
  maxHp: 100,
  weapon: 'pistol',
};

let cash = 15000;
let cameraMode: CameraMode = 'gta';
let camYawRad = 0; // compass heading in rad (0 = North -Z, +PI/2 = East +X)
let camOrbitOffRad = 0;
let camPitchOff = 0;
let camZoom = 1.0;
const camSmoothPos = new THREE.Vector3();
const camSmoothLook = new THREE.Vector3();
let screenShake = 0;

let isDragging = false;
let dragMoved = false;
let mouseDownX = 0;
let mouseDownY = 0;
let lastMouseX = 0;
let lastMouseY = 0;
let mouseFiring = false;

let toastTimer = 0;
let streetTimer = 0;
let lastStreetName = '中正路 · 淡水老街';
let fpsFrames = 0;
let fpsAcc = 0;
let crashCooldown = 0;

let selectedGarageVeh: VehicleId = 'ferrari-458';
let selectedGarageColor = getVehicleSpec('ferrari-458').defaultColor;

const keys = new Set<string>();

function showToast(msg: string, dur = 3.2): void {
  toastBanner.textContent = msg;
  toastBanner.classList.remove('hidden');
  toastTimer = dur;
}

function addChatLine(name: string, text: string): void {
  const row = document.createElement('div');
  row.className = 'chat-line';
  const b = document.createElement('b');
  b.textContent = name + ':';
  row.appendChild(b);
  row.appendChild(document.createTextNode(' ' + text));
  chatLog.appendChild(row);
  while (chatLog.children.length > 24) chatLog.firstChild?.remove();
  chatLog.scrollTop = chatLog.scrollHeight;
}

function updateWantedUi(stars: number, evading: boolean): void {
  wantedBar.querySelectorAll('.star').forEach((el, idx) => el.classList.toggle('active', idx < stars));
  wantedBar.classList.toggle('evading', evading && stars > 0);
  btnClearWanted.classList.toggle('hidden', stars === 0);
}

function setWeapon(w: WeaponId): void {
  onFoot.weapon = w;
  weaponBar.querySelectorAll('.wpn-btn').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-wpn') === w);
  });
  updateVehicleHud();
}

function updateVehicleHud(): void {
  const spec = getVehicleSpec(currentVehicleId);
  weaponBar.classList.toggle('hidden', !onFoot.active);
  crosshairEl.classList.toggle('hidden', !onFoot.active || onFoot.weapon === 'fist');

  if (onFoot.active) {
    const wm = WEAPON_META[onFoot.weapon];
    hudVehIcon.textContent = wm.icon;
    hudVehName.textContent = `徒步 · ${wm.name}`;
    hudVehSub.textContent = '左鍵射擊 · 1~4 換武器 · Space 跳躍 · 靠近車按 F 搶車';
  } else {
    hudVehIcon.textContent = spec.icon;
    hudVehName.textContent = spec.name;
    hudVehSub.textContent = `${spec.realModel} · 按 F 下車`;
  }
}

async function spawnPlayerVehicle(
  id: VehicleId,
  color: string,
  x?: number,
  y?: number,
  z?: number,
  yaw?: number
): Promise<void> {
  const spec = getVehicleSpec(id);
  if (!glbRegistry.isLoaded(spec.glbFile)) {
    showToast(`⏳ 正在載入高精度實車模型：${spec.name}...`, 6);
    await glbRegistry.loadGlb(spec.glbFile);
  }

  const oldPos = playerPhys ? playerPhys.position.clone() : new THREE.Vector3();
  const oldYaw = playerPhys ? playerPhys.yaw : 0;
  const sx = x ?? oldPos.x;
  const sz = z ?? oldPos.z;
  const sy = y ?? world.getElevation(sx, sz) + 0.16;
  const sYaw = yaw ?? oldYaw;

  if (playerVisual) scene.remove(playerVisual.root);
  currentVehicleId = id;
  currentColor = color;
  playerVisual = glbRegistry.buildVehicleInstance(id, color, true);
  scene.add(playerVisual.root);

  playerPhys = createInitialVehicleState(id, sx, sy, sz, sYaw);
  onFoot.active = false;
  playerHuman.root.visible = false;
  applyVehicleVisualState(playerVisual, playerPhys, performance.now() * 0.001, sky.currentMode);
  updateVehicleHud();
  multiplayer.broadcastState(currentVehicleId, currentColor, playerPhys, onFoot, police.wantedLevel, true);
}

function teleportTo(lat: number, lng: number, headingDeg: number): void {
  const [x, z] = world.latLngToXZ(lat, lng);
  const road = world.findNearestRoad(x, z, 110);
  const tx = road ? road.x : x;
  const tz = road ? road.z : z;
  const ty = world.getElevation(tx, tz) + 0.16;
  const yaw = -(headingDeg * Math.PI) / 180;

  if (onFoot.active) {
    onFoot.position.set(tx, ty, tz);
    onFoot.yaw = yaw;
    onFoot.velocityY = 0;
  } else {
    playerPhys.position.set(tx, ty, tz);
    playerPhys.velocity.set(0, 0, 0);
    playerPhys.speed = 0;
    playerPhys.yaw = yaw;
    playerPhys.hp = playerPhys.maxHp;
    playerPhys.destroyed = false;
  }
  camYawRad = (headingDeg * Math.PI) / 180;
  camOrbitOffRad = 0;
  const dest = onFoot.active ? onFoot.position : playerPhys.position;
  camSmoothPos.set(dest.x - Math.sin(camYawRad) * 8, dest.y + 3, dest.z + Math.cos(camYawRad) * 8);
  camSmoothLook.copy(dest);
  traffic.reclusterAround(dest);
  pedestrians.reclusterAround(dest);
  streetTimer = 99;
}

function handleToggleVehicle(): void {
  if (!onFoot.active) {
    const spec = getVehicleSpec(currentVehicleId);
    onFoot.active = true;
    const lx = -Math.cos(playerPhys.yaw) * (spec.width * 0.72 + 0.9);
    const lz = Math.sin(playerPhys.yaw) * (spec.width * 0.72 + 0.9);
    onFoot.position.set(
      playerPhys.position.x + lx,
      world.getElevation(playerPhys.position.x + lx, playerPhys.position.z + lz) + 0.14,
      playerPhys.position.z + lz
    );
    onFoot.yaw = playerPhys.yaw;
    onFoot.speed = 0;
    onFoot.velocityY = 0;
    playerPhys.speed *= 0.25;
    playerHuman.root.visible = true;
    if (playerVisual.riderGroup) playerVisual.riderGroup.visible = false;
    updateVehicleHud();
    showToast('🚶 已下車步行 — 左鍵開火 (1~4 換槍/RPG) · 靠近 NPC 車按 F 搶車！');
  } else {
    const targetNpc = traffic.findNearestHijackable(onFoot.position, 8.0);
    if (targetNpc) {
      const id = targetNpc.vehicleId;
      const col = targetNpc.color;
      const pos = targetNpc.position.clone();
      const yaw = targetNpc.yaw;
      pedestrians.spawnEjectedDriver(pos, yaw + Math.PI * 0.5);
      traffic.removeNpc(targetNpc);
      spawnPlayerVehicle(id, col, pos.x, pos.y, pos.z, yaw);
      police.addCrime(28);
      cash += 200;
      showToast(`🚨 搶車成功：${getVehicleSpec(id).name}！（獲得通緝警星 ★）`);
      return;
    }
    if (onFoot.position.distanceTo(playerPhys.position) < 9.5) {
      onFoot.active = false;
      playerHuman.root.visible = false;
      if (playerVisual.riderGroup) playerVisual.riderGroup.visible = true;
      updateVehicleHud();
      showToast(`🚗 已上車：${getVehicleSpec(currentVehicleId).name}`);
    } else {
      showToast('附近沒有車輛！按 G 開啟車庫召喚 15 款實車。');
    }
  }
}

function fireCurrentWeapon(): void {
  if (!onFoot.active) return;
  const origin = onFoot.position.clone();
  origin.y += 1.42;
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  // Rotate character toward aim direction when shooting
  onFoot.yaw = Math.atan2(-dir.x, -dir.z);
  const fired = weapons.fire(onFoot.weapon, origin.addScaledVector(dir, 0.9), dir, traffic, police, pedestrians);
  if (fired) {
    sound.playGunshot(onFoot.weapon === 'rpg');
    if (onFoot.weapon === 'rpg') screenShake = Math.max(screenShake, 0.35);
  }
}

// ================= MODALS & UI =================
function closeAllModals(): void {
  document.querySelectorAll('.modal').forEach((m) => m.classList.add('hidden'));
}

function toggleModal(id: string): void {
  const el = document.getElementById(id)!;
  const open = el.classList.contains('hidden');
  closeAllModals();
  if (open) {
    el.classList.remove('hidden');
    if (id === 'modal-garage') renderGarage();
    if (id === 'modal-multiplayer') renderMpRoster();
    if (id === 'modal-google-sat') {
      const p = onFoot.active ? onFoot.position : playerPhys.position;
      const ll = world.xzToLatLng(p.x, p.z);
      const hDeg = ((camYawRad * 180) / Math.PI + 360) % 360;
      googleSat.openAt(ll.lat, ll.lng, hDeg).catch((e) => showToast('Google 3D 衛星載入失敗: ' + e.message));
    }
  }
}

function renderGarage(): void {
  const grid = document.getElementById('garage-grid')!;
  grid.innerHTML = '';
  for (const v of VEHICLE_CATALOG) {
    const card = document.createElement('div');
    card.className = 'veh-item' + (v.id === selectedGarageVeh ? ' selected' : '');
    const loadedBadge = glbRegistry.isLoaded(v.glbFile) ? '' : ' · 隨選載入';
    card.innerHTML = `
      <div class="veh-item-top">
        <span style="font-size:21px">${v.icon}</span>
        <span class="veh-item-tag">${v.tag} · ${v.maxSpeedKmh} km/h${loadedBadge}</span>
      </div>
      <div class="veh-item-name">${v.name}</div>
      <div class="veh-item-real">${v.realModel}</div>
      <div class="veh-item-sub">${v.subtitle}</div>
    `;
    card.onclick = () => {
      selectedGarageVeh = v.id;
      selectedGarageColor = v.defaultColor;
      renderGarage();
    };
    grid.appendChild(card);
  }

  const swRow = document.getElementById('swatch-row')!;
  swRow.innerHTML = '<span style="font-size:12px;color:#94a3b8">車身烤漆：</span>';
  for (const sw of getVehicleSpec(selectedGarageVeh).swatches) {
    const b = document.createElement('button');
    b.className = 'swatch-btn' + (sw.hex === selectedGarageColor ? ' active' : '');
    b.style.background = sw.hex;
    b.title = sw.name;
    b.onclick = () => { selectedGarageColor = sw.hex; renderGarage(); };
    swRow.appendChild(b);
  }
}

function renderLandmarks(): void {
  const list = document.getElementById('landmark-list')!;
  list.innerHTML = '';
  for (const lm of TAMSUI_LANDMARKS) {
    const row = document.createElement('div');
    row.className = 'lm-item';
    row.innerHTML = `
      <div class="lm-info">
        <strong>${lm.icon} ${lm.name}</strong>
        <span>${lm.sub}</span>
      </div>
      <div class="lm-actions">
        <button class="btn-ghost btn-gps">GPS</button>
        <button class="btn-accent btn-tp">傳送</button>
      </div>
    `;
    row.querySelector('.btn-gps')!.addEventListener('click', () => {
      const [gx, gz] = world.latLngToXZ(lm.lat, lm.lng);
      minimap.gpsTarget = { x: gx, z: gz, label: lm.name };
      gpsLabel.textContent = `GPS ➔ ${lm.name}`;
      closeAllModals();
      showToast(`🧭 GPS 已鎖定：${lm.name}`);
    });
    row.querySelector('.btn-tp')!.addEventListener('click', () => {
      teleportTo(lm.lat, lm.lng, lm.heading);
      closeAllModals();
      showToast(`📍 已抵達：${lm.name}`);
    });
    list.appendChild(row);
  }
}

function renderMpRoster(): void {
  const roster = document.getElementById('mp-roster')!;
  const count = multiplayer.peers.size + 1;
  document.getElementById('mp-count')!.textContent = String(count);
  hudOnlineCount.textContent = String(count);
  roster.innerHTML = '';

  const selfRow = document.createElement('div');
  selfRow.className = 'mp-row';
  selfRow.innerHTML = `<span>🟢 <b>${multiplayer.nickname}</b> (你) · ${getVehicleSpec(currentVehicleId).name}</span><span>房號 ${multiplayer.roomCode}</span>`;
  roster.appendChild(selfRow);

  const localPos = onFoot.active ? onFoot.position : playerPhys.position;
  for (const p of multiplayer.peers.values()) {
    const pPos = p.onFoot ? p.footPos : p.pos;
    const dist = Math.round(localPos.distanceTo(pPos));
    const spec = getVehicleSpec(p.veh);
    const row = document.createElement('div');
    row.className = 'mp-row';
    row.innerHTML = `<span>🔵 <b>${p.name}</b> · ${p.onFoot ? '🚶徒步' : spec.icon + ' ' + spec.name} (${dist}m)</span>`;
    const btn = document.createElement('button');
    btn.className = 'btn-ghost';
    btn.textContent = '傳送找他';
    btn.onclick = () => {
      const ll = world.xzToLatLng(pPos.x + 5, pPos.z + 5);
      teleportTo(ll.lat, ll.lng, 0);
      closeAllModals();
      showToast(`🚀 已傳送至 ${p.name} 身旁！`);
    };
    row.appendChild(btn);
    roster.appendChild(row);
  }
}

function cycleTimeOfDay(): void {
  const mode: TimeOfDay = sky.cycleMode();
  worldMesh.setTimeOfDay(mode);
  const map: Record<TimeOfDay, string> = { sunset: '夕陽', day: '晴天', night: '夜景' };
  const ico: Record<TimeOfDay, string> = { sunset: '🌇', day: '☀️', night: '🌃' };
  hudTimeLabel.textContent = map[mode];
  document.getElementById('btn-time')!.firstChild!.textContent = `${ico[mode]} `;
  showToast(`已切換淡水天色：${map[mode]}`);
}

function cycleCameraMode(): void {
  const order: CameraMode[] = ['gta', 'close', 'hood', 'aerial'];
  cameraMode = order[(order.indexOf(cameraMode) + 1) % order.length];
  const labels: Record<CameraMode, string> = {
    gta: 'GTA追尾',
    close: '低角貼地',
    hood: '第一人稱',
    aerial: '高空俯瞰',
  };
  hudCamLabel.textContent = labels[cameraMode];
  camOrbitOffRad = 0;
  camPitchOff = 0;
  camZoom = 1.0;
}

function resetToNearestRoad(): void {
  const pos = onFoot.active ? onFoot.position : playerPhys.position;
  const road = world.findNearestRoad(pos.x, pos.z, 500);
  if (road) {
    const y = world.getElevation(road.x, road.z) + 0.16;
    if (onFoot.active) {
      onFoot.position.set(road.x, y, road.z);
    } else {
      playerPhys.position.set(road.x, y, road.z);
      playerPhys.velocity.set(0, 0, 0);
      playerPhys.speed = 0;
      playerPhys.yaw = road.yaw;
      playerPhys.hp = playerPhys.maxHp;
      playerPhys.destroyed = false;
    }
    camOrbitOffRad = 0;
    showToast(`🔄 已重置至：${road.name}`);
  }
}

function wireEvents(): void {
  document.getElementById('btn-garage')!.onclick = () => toggleModal('modal-garage');
  document.getElementById('btn-missions')!.onclick = () => toggleModal('modal-missions');
  document.getElementById('btn-landmarks')!.onclick = () => toggleModal('modal-landmarks');
  document.getElementById('btn-multiplayer')!.onclick = () => toggleModal('modal-multiplayer');
  document.getElementById('btn-google-sat')!.onclick = () => toggleModal('modal-google-sat');
  document.getElementById('btn-time')!.onclick = cycleTimeOfDay;
  document.getElementById('btn-cam')!.onclick = cycleCameraMode;
  document.getElementById('btn-reset')!.onclick = resetToNearestRoad;
  document.getElementById('btn-audio')!.onclick = () => {
    sound.unlock();
    sound.setMuted(!sound.muted);
    document.getElementById('btn-audio')!.textContent = sound.muted ? '🔇' : '🔊';
  };
  document.getElementById('minimap-frame')!.onclick = () => minimap.toggleZoom();
  document.getElementById('btn-mission-cancel')!.onclick = () => {
    missions.cancel();
    missionBanner.classList.add('hidden');
    minimap.gpsTarget = null;
    gpsLabel.textContent = '淡水實景雷達 (點擊縮放)';
    gpsDist.textContent = '';
  };

  document.querySelectorAll('[data-mission]').forEach((b) => {
    b.addEventListener('click', () => {
      const mid = b.getAttribute('data-mission') as any;
      missions.startMission(mid);
      closeAllModals();
    });
  });

  weaponBar.querySelectorAll('.wpn-btn').forEach((b) => {
    b.addEventListener('click', () => setWeapon(b.getAttribute('data-wpn') as WeaponId));
  });

  btnClearWanted.onclick = () => {
    if (cash >= 500) cash -= 500;
    police.clearWanted();
    showToast('⚡ 已消除所有警星通緝！');
  };

  document.getElementById('btn-spawn-vehicle')!.onclick = async () => {
    closeAllModals();
    await spawnPlayerVehicle(selectedGarageVeh, selectedGarageColor);
    showToast(`🚗 已領出：${getVehicleSpec(selectedGarageVeh).name}`);
  };

  document.getElementById('btn-mp-join')!.onclick = () => {
    const nick = (document.getElementById('mp-nick') as HTMLInputElement).value;
    const room = (document.getElementById('mp-room') as HTMLInputElement).value;
    multiplayer.joinRoom(room, nick);
    localStorage.setItem('tamsui_gta_nick', multiplayer.nickname);
    renderMpRoster();
    showToast(`👥 已加入多人房間：${multiplayer.roomCode}`);
  };

  document.getElementById('btn-mp-copy')!.onclick = () => {
    const u = new URL(window.location.href);
    u.searchParams.set('room', multiplayer.roomCode);
    navigator.clipboard?.writeText(u.toString());
    showToast(`📋 已複製房間邀請連結（${multiplayer.roomCode}）！`);
  };

  document.querySelectorAll('.modal-close').forEach((b) => {
    b.addEventListener('click', () => {
      const t = b.getAttribute('data-close');
      if (t) document.getElementById(t)?.classList.add('hidden');
    });
  });

  chatInput.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      if (chatInput.value.trim()) { multiplayer.sendChat(chatInput.value); chatInput.value = ''; }
      chatInput.blur();
    } else if (e.key === 'Escape') chatInput.blur();
  });

  window.addEventListener('keydown', (e) => {
    sound.unlock();
    if (document.activeElement?.tagName === 'INPUT') return;
    const c = e.code;
    keys.add(c);
    if (c === 'Enter') { e.preventDefault(); chatInput.focus(); return; }
    if (c === 'Escape') { closeAllModals(); return; }
    if (c === 'KeyF') handleToggleVehicle();
    else if (c === 'KeyG') toggleModal('modal-garage');
    else if (c === 'KeyN') toggleModal('modal-missions');
    else if (c === 'KeyM') toggleModal('modal-landmarks');
    else if (c === 'KeyP') toggleModal('modal-multiplayer');
    else if (c === 'KeyV') toggleModal('modal-google-sat');
    else if (c === 'KeyT') cycleTimeOfDay();
    else if (c === 'KeyC') cycleCameraMode();
    else if (c === 'KeyR') resetToNearestRoad();
    else if (c === 'Digit1') setWeapon('fist');
    else if (c === 'Digit2') setWeapon('pistol');
    else if (c === 'Digit3') setWeapon('rifle');
    else if (c === 'Digit4') setWeapon('rpg');
    else if (c === 'KeyL' && !onFoot.active) {
      playerPhys.lightsOn = !playerPhys.lightsOn;
      pillLights.classList.toggle('on', playerPhys.lightsOn);
    } else if (c === 'KeyX' && !onFoot.active) {
      playerPhys.sirenOn = !playerPhys.sirenOn;
      pillSiren.classList.toggle('on', playerPhys.sirenOn);
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); mouseFiring = false; });

  canvas.addEventListener('mousedown', (e) => {
    sound.unlock();
    if (e.button === 0 || e.button === 2) {
      isDragging = true;
      dragMoved = false;
      mouseDownX = lastMouseX = e.clientX;
      mouseDownY = lastMouseY = e.clientY;
      if (e.button === 0 && onFoot.active) {
        mouseFiring = true;
        fireCurrentWeapon();
      }
    }
  });
  window.addEventListener('mouseup', () => { isDragging = false; mouseFiring = false; });
  window.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    if (Math.hypot(e.clientX - mouseDownX, e.clientY - mouseDownY) > 6) dragMoved = true;
    if (dragMoved || !onFoot.active) {
      camOrbitOffRad += dx * 0.0045;
      camPitchOff = THREE.MathUtils.clamp(camPitchOff + dy * 0.003, -0.22, 0.42);
    }
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    camZoom = THREE.MathUtils.clamp(camZoom * (e.deltaY > 0 ? 1.08 : 0.92), 0.65, 2.2);
  }, { passive: true });
}

// ================= BOOT =================
async function boot(): Promise<void> {
  try {
    loaderFill.style.width = '14%';
    loaderStatus.textContent = '1/3 載入真實淡水 OSM 1,212 條道路、2,311 棟建築與 41 處紅綠燈...';
    await world.load();

    loaderFill.style.width = '36%';
    loaderStatus.textContent = '2/3 載入真實 .GLB 車輛與 Mixamo 骨骼人物模型...';
    await glbRegistry.preloadCore((pct, f) => {
      loaderFill.style.width = `${36 + Math.round(pct * 44)}%`;
      loaderStatus.textContent = `2/3 載入真實 3D 模型：${f} (${Math.round(pct * 100)}%)`;
    });

    loaderFill.style.width = '84%';
    loaderStatus.textContent = '3/3 建置寫實 3D 淡水街景、柏油路、淡江大橋與夕陽光影...';

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.35, 3200);

    // Studio PMREM reflections so metallic Ferrari/Porsche/Lambo clearcoat gleams!
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    sky = new SkyAtmosphere(scene, renderer);
    worldMesh = new TamsuiWorldMesh(scene, world);
    worldMesh.setTimeOfDay('sunset');
    signals = new TaiwanTrafficSignals(scene, world);

    fx = new FxManager(scene);
    traffic = new NpcTrafficSystem(scene, world, signals);
    pedestrians = new PedestrianSystem(scene, world);
    police = new PoliceSystem(scene, world);
    police.onWantedChange = updateWantedUi;

    weapons = new WeaponsSystem(scene, world, fx);
    weapons.onExplosion = (pos, shake) => {
      sound.playExplosion();
      screenShake = Math.max(screenShake, shake);
      multiplayer.sendExplosion(pos);
    };
    weapons.onVehicleDestroyed = (reward, label) => {
      cash += reward;
      showToast(`💥 ${label}！獲得 $${reward}`);
    };

    missions = new MissionSystem(scene, world);
    missions.onNotify = (m) => showToast(m, 3.8);
    missions.onComplete = (reward, title) => {
      cash += reward;
      missionBanner.classList.add('hidden');
      minimap.gpsTarget = null;
      gpsLabel.textContent = '淡水實景雷達 (點擊縮放)';
      gpsDist.textContent = '';
      showToast(`🏆 任務完成：${title}！獎金 +$${reward.toLocaleString()}`, 5.0);
    };
    missions.onTriggerWanted = (h) => police.addCrime(h);

    minimap = new GtaMinimap(minimapCanvas, world);
    multiplayer = new MultiplayerManager(scene, nameplateLayer);
    multiplayer.onStatusChange = (online, label) => {
      netDot.className = 'net-dot ' + (online ? 'online' : 'offline');
      netStatus.textContent = label;
    };
    multiplayer.onPeersChange = () => {
      hudOnlineCount.textContent = String(multiplayer.peers.size + 1);
      if (!document.getElementById('modal-multiplayer')!.classList.contains('hidden')) renderMpRoster();
    };
    multiplayer.onChat = (ev) => addChatLine(ev.name, ev.text || '');
    multiplayer.onRemoteHit = (ev) => {
      if (!onFoot.active && ev.vx !== undefined && ev.vz !== undefined) {
        playerPhys.velocity.x += ev.vx;
        playerPhys.velocity.z += ev.vz;
        playerPhys.hp = Math.max(0, playerPhys.hp - (ev.dmg ?? 12));
        fx.spawnSparks(playerPhys.position, 14);
        sound.playCrash(1.2);
        screenShake = 0.35;
        showToast(`💥 遭線上玩家 ${ev.name} 撞擊！`);
      }
    };
    multiplayer.onRemoteExplosion = (pos) => {
      fx.spawnExplosion(pos);
      sound.playExplosion();
    };

    window.addEventListener('resize', () => {
      renderer.setSize(window.innerWidth, window.innerHeight);
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    });

    // Spawn on real Tamsui Old Street / Zhongzheng Rd!
    const startPoi = TAMSUI_LANDMARKS[0];
    const [sx, sz] = world.latLngToXZ(startPoi.lat, startPoi.lng);
    const snap = world.findNearestRoad(sx, sz, 80);
    const ix = snap ? snap.x : sx;
    const iz = snap ? snap.z : sz;
    const iy = world.getElevation(ix, iz) + 0.16;
    const iyaw = snap ? snap.yaw : -(startPoi.heading * Math.PI) / 180;

    playerHuman = glbRegistry.buildRiggedHuman('player');
    playerHuman.root.visible = false;
    scene.add(playerHuman.root);

    await spawnPlayerVehicle('ferrari-458', '#cc0000', ix, iy, iz, iyaw);
    camYawRad = -iyaw;
    camSmoothPos.set(ix - Math.sin(camYawRad) * 8, iy + 2.8, iz + Math.cos(camYawRad) * 8);
    camSmoothLook.set(ix, iy + 1.4, iz);

    traffic.initAround(playerPhys.position);
    pedestrians.initAround(playerPhys.position);

    const urlRoom = new URLSearchParams(window.location.search).get('room') || 'TAMSUI-GTA';
    const savedNick = localStorage.getItem('tamsui_gta_nick') || `淡水車手${Math.floor(100 + Math.random() * 899)}`;
    (document.getElementById('mp-room') as HTMLInputElement).value = urlRoom.toUpperCase();
    (document.getElementById('mp-nick') as HTMLInputElement).value = savedNick;
    multiplayer.joinRoom(urlRoom, savedNick);

    renderLandmarks();
    renderGarage();
    wireEvents();

    loaderFill.style.width = '100%';
    loadingScreen.classList.add('hidden');
    hudEl.classList.remove('hidden');
    showToast('🌇 歡迎來到寫實淡水 3D GTA！G 換 15 款真車 · F 下車/搶車 · 1~4 武器 · N 接任務', 5.5);
    addChatLine('系統', `已進入淡水公開房間 [${multiplayer.roomCode}]，按 T 切換夕陽／晴天／夜景，按 V 開啟 Google 3D 衛星實景對照！`);

    requestAnimationFrame(mainLoop);
  } catch (err) {
    console.error(err);
    loaderStatus.textContent = '載入失敗：' + (err instanceof Error ? err.message : String(err));
  }
}

// ================= MAIN LOOP =================
let prevTime = performance.now();

function mainLoop(now: number): void {
  requestAnimationFrame(mainLoop);
  const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
  prevTime = now;
  const timeSec = now * 0.001;

  fpsFrames++;
  fpsAcc += dt;
  if (fpsAcc >= 0.5) {
    hudFps.textContent = `${Math.round(fpsFrames / fpsAcc)} FPS`;
    fpsFrames = 0;
    fpsAcc = 0;
  }
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) toastBanner.classList.add('hidden');
  }
  if (crashCooldown > 0) crashCooldown -= dt;
  if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 1.8);

  const typing = document.activeElement?.tagName === 'INPUT';
  const input: PlayerInput = typing
    ? { forward: false, backward: false, left: false, right: false, handbrake: false, boost: false, jump: false, horn: false }
    : {
        forward: keys.has('KeyW') || keys.has('ArrowUp'),
        backward: keys.has('KeyS') || keys.has('ArrowDown'),
        left: keys.has('KeyA') || keys.has('ArrowLeft'),
        right: keys.has('KeyD') || keys.has('ArrowRight'),
        handbrake: keys.has('Space'),
        boost: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        jump: keys.has('Space'),
        horn: keys.has('KeyH'),
      };

  if (!typing) {
    if (keys.has('KeyQ')) camOrbitOffRad -= 1.8 * dt;
    if (keys.has('KeyE')) camOrbitOffRad += 1.8 * dt;
  }
  if (mouseFiring && onFoot.active && (onFoot.weapon === 'rifle' || onFoot.weapon === 'pistol')) {
    fireCurrentWeapon();
  }

  // World updates
  worldMesh.update(dt);
  signals.update();

  // 1. Player Physics
  const spec = getVehicleSpec(currentVehicleId);
  if (onFoot.active) {
    stepOnFootPhysics(onFoot, input, camYawRad + camOrbitOffRad, dt, world);
    playerHuman.root.position.copy(onFoot.position);
    playerHuman.root.rotation.y = onFoot.yaw;
    playerHuman.update(dt, onFoot.speed, onFoot.sprinting);
    playerPhys.speed *= Math.exp(-dt * 4);
    applyVehicleVisualState(playerVisual, playerPhys, timeSec, sky.currentMode);
  } else {
    const ev = stepVehiclePhysics(playerPhys, currentVehicleId, input, dt, world);
    applyVehicleVisualState(playerVisual, playerPhys, timeSec, sky.currentMode);

    if (ev.drifting && Math.abs(playerPhys.speed) > 8.5) {
      fx.spawnDriftSmoke(playerPhys.position, playerPhys.yaw);
    }
    if (ev.buildingImpact > 6 && crashCooldown <= 0) {
      crashCooldown = 0.45;
      fx.spawnSparks(playerPhys.position, 14);
      sound.playCrash(Math.min(1.6, ev.buildingImpact / 15));
      screenShake = Math.max(screenShake, Math.min(0.45, ev.buildingImpact / 45));
    }
    if (ev.waterSplash) {
      showToast('🌊 衝入淡水河！自動拖吊回最近道路...');
      resetToNearestRoad();
    }
    if (playerPhys.hp <= 0 && !playerPhys.destroyed) {
      playerPhys.destroyed = true;
      fx.spawnExplosion(playerPhys.position);
      sound.playExplosion();
      screenShake = 0.9;
      showToast('💥 車輛爆炸！2 秒後自動修復重生...');
      window.setTimeout(() => {
        if (playerPhys.destroyed) {
          playerPhys.hp = playerPhys.maxHp;
          playerPhys.destroyed = false;
          resetToNearestRoad();
        }
      }, 2200);
    }
  }

  const activePos = onFoot.active ? onFoot.position : playerPhys.position;
  const activeYaw = onFoot.active ? onFoot.yaw : playerPhys.yaw;
  const activeRadius = onFoot.active ? 0.6 : Math.max(1.1, spec.length * 0.43);
  const activeSpeed = onFoot.active ? onFoot.speed : playerPhys.speed;

  // Keep real sun shadow map centered on player!
  sky.updateShadowFocus(activePos);

  // 2. NPC Traffic, Pedestrians, Police, Weapons & Missions
  traffic.update(dt, activePos, activeSpeed, activeRadius, (npc, impact) => {
    if (onFoot.active || crashCooldown > 0) return;
    crashCooldown = 0.4;
    if (impact > 5) {
      playerPhys.speed *= 0.45;
      playerPhys.hp = Math.max(0, playerPhys.hp - Math.min(20, impact * 0.6));
      fx.spawnSparks(activePos.clone().lerp(npc.position, 0.5), 14);
      sound.playCrash(Math.min(1.5, impact / 14));
      screenShake = Math.max(screenShake, 0.28);
      if (traffic.damageNpc(npc, impact * 5, activePos)) {
        weapons.triggerBlast(npc.position, traffic, police, pedestrians);
      }
      if (impact > 9) {
        police.addCrime(24);
        showToast(`💥 撞擊 ${getVehicleSpec(npc.vehicleId).name}！警方接獲報案`);
      }
    }
  });

  pedestrians.update(
    dt, activePos, activeSpeed, !onFoot.active,
    !onFoot.active && (playerPhys.hornOn || playerPhys.sirenOn),
    () => {
      police.addCrime(45);
      sound.playCrash(0.8);
      showToast('🚨 撞倒路人！通緝警星上升！');
    }
  );

  police.update(dt, activePos, activeRadius, timeSec, (_imp, pushX, pushZ) => {
    if (crashCooldown > 0) return;
    crashCooldown = 0.5;
    if (!onFoot.active) {
      playerPhys.velocity.x += pushX;
      playerPhys.velocity.z += pushZ;
      playerPhys.hp = Math.max(0, playerPhys.hp - 10);
      fx.spawnSparks(activePos, 14);
      sound.playCrash(1.2);
      screenShake = Math.max(screenShake, 0.32);
    }
  });

  weapons.update(dt, traffic, police, pedestrians);
  missions.update(dt, activePos, timeSec);
  fx.update(dt);

  // 3. Multiplayer
  multiplayer.broadcastState(currentVehicleId, currentColor, playerPhys, onFoot, police.wantedLevel);
  multiplayer.update(dt, camera, activePos, timeSec);

  if (!onFoot.active && crashCooldown <= 0) {
    for (const peer of multiplayer.peers.values()) {
      if (peer.onFoot) continue;
      const d = activePos.distanceTo(peer.pos);
      if (d < activeRadius + 2.2 && Math.abs(playerPhys.speed) > 6) {
        crashCooldown = 0.55;
        const inv = 1 / Math.max(0.1, d);
        multiplayer.sendHit(
          peer.id,
          (peer.pos.x - activePos.x) * inv * Math.abs(playerPhys.speed) * 0.65,
          (peer.pos.z - activePos.z) * inv * Math.abs(playerPhys.speed) * 0.65,
          Math.min(25, Math.abs(playerPhys.speed))
        );
        fx.spawnSparks(activePos.clone().lerp(peer.pos, 0.5), 14);
        sound.playCrash(1.2);
        playerPhys.speed *= 0.55;
      }
    }
  }

  // 4. Audio
  const speedKmh = Math.round(Math.abs(activeSpeed) * 3.6);
  sound.update(
    currentVehicleId, speedKmh, onFoot.active, !onFoot.active && playerPhys.boosting,
    (!onFoot.active && playerPhys.sirenOn) || police.wantedLevel > 0,
    !onFoot.active && playerPhys.hornOn, timeSec
  );

  // 5. TRUE GTA V STREET-LEVEL CAMERA! (Low behind-the-car framing, horizon & buildings towering up!)
  const targetHeading = -activeYaw;
  if (!isDragging && Math.abs(activeSpeed) > 3 && !onFoot.active) {
    camOrbitOffRad = THREE.MathUtils.lerp(camOrbitOffRad, 0, Math.min(1, dt * 1.8));
  }
  let hDiff = ((targetHeading - camYawRad + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (hDiff < -Math.PI) hDiff += Math.PI * 2;
  if (!onFoot.active) {
    camYawRad += hDiff * Math.min(1, dt * 5.2);
  }

  const finalH = camYawRad + camOrbitOffRad;
  const fwdX = Math.sin(finalH);
  const fwdZ = -Math.cos(finalH);

  // Dynamic GTA Speed FOV (58° cruising -> 70° Nitro boost!)
  const targetFov = cameraMode === 'hood' ? 68 : 58 + Math.min(13, (speedKmh / 240) * 10 + (!onFoot.active && playerPhys.boosting ? 5 : 0));
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 6));
    camera.updateProjectionMatrix();
  }

  const desiredPos = new THREE.Vector3();
  const desiredLook = new THREE.Vector3();

  if (onFoot.active) {
    // Classic GTA V Over-The-Shoulder Third-Person Camera!
    const dist = 4.3 * camZoom;
    const pitchH = 2.0 + camPitchOff * 3.2;
    const rightX = Math.cos(finalH) * 0.55;
    const rightZ = Math.sin(finalH) * 0.55;
    desiredPos.set(activePos.x - fwdX * dist + rightX, activePos.y + pitchH, activePos.z - fwdZ * dist + rightZ);
    desiredLook.set(activePos.x + fwdX * 16 + rightX, activePos.y + 1.55 - camPitchOff * 6, activePos.z + fwdZ * 16 + rightZ);
  } else if (cameraMode === 'hood') {
    // Real GTA First-Person Hood/Windshield Camera!
    const hY = spec.category === 'moto' ? 1.48 : spec.height + 0.14;
    desiredPos.set(activePos.x + fwdX * 0.35, activePos.y + hY, activePos.z + fwdZ * 0.35);
    desiredLook.set(activePos.x + fwdX * 26, activePos.y + hY - 0.5, activePos.z + fwdZ * 26);
  } else {
    let dist = (spec.category === 'moto' ? 5.6 : 7.6) * camZoom;
    let height = (spec.category === 'moto' ? 2.1 : 2.55) + camPitchOff * 6.5;
    if (cameraMode === 'close') { dist *= 0.74; height = 1.72 + camPitchOff * 4.5; }
    else if (cameraMode === 'aerial') { dist = 24 * camZoom; height = 14 + camPitchOff * 10; }

    desiredPos.set(activePos.x - fwdX * dist, activePos.y + height, activePos.z - fwdZ * dist);
    desiredLook.set(activePos.x + fwdX * 10, activePos.y + (spec.category === 'moto' ? 1.2 : 1.35), activePos.z + fwdZ * 10);
  }

  // Prevent camera clipping below ground
  const camGround = world.getElevation(desiredPos.x, desiredPos.z) + 0.85;
  if (desiredPos.y < camGround) desiredPos.y = camGround;

  const camLerp = cameraMode === 'hood' ? 1 : Math.min(1, dt * 11);
  camSmoothPos.lerp(desiredPos, camLerp);
  camSmoothLook.lerp(desiredLook, camLerp);

  camera.position.copy(camSmoothPos);
  if (screenShake > 0.01) {
    camera.position.x += (Math.random() - 0.5) * screenShake * 0.7;
    camera.position.y += (Math.random() - 0.5) * screenShake * 0.7;
  }
  camera.lookAt(camSmoothLook);

  // 6. Render crisp 3D Tamsui scene!
  renderer.render(scene, camera);

  // 7. HUD & Minimap
  const camHeadingDeg = ((finalH * 180) / Math.PI + 360) % 360;
  const missionWp = missions.getCurrentWaypoint();
  if (missionWp) {
    minimap.gpsTarget = { x: missionWp.x, z: missionWp.z, label: missionWp.name, isMission: true };
  }
  minimap.render(activePos, camHeadingDeg, activeYaw, traffic.vehicles, police.units, multiplayer.peers, timeSec);

  if (missions.active) {
    missionBanner.classList.remove('hidden');
    missionTitle.textContent = missions.active.title;
    missionTimer.textContent = `${Math.ceil(missions.active.timeLeft)}s`;
    missionDesc.textContent = missionWp ? `前往目標：${missionWp.name}` : missions.active.desc;
  } else {
    missionBanner.classList.add('hidden');
  }

  hudSpeed.textContent = String(speedKmh);
  hudCash.textContent = `$ ${cash.toLocaleString()}`;
  barHp.style.width = `${Math.max(0, Math.min(100, onFoot.active ? onFoot.hp : (playerPhys.hp / playerPhys.maxHp) * 100))}%`;
  barNitro.style.width = `${Math.max(0, Math.min(100, playerPhys.nitro))}%`;

  if (onFoot.active) hudGear.textContent = onFoot.sprinting ? 'RUN' : 'WALK';
  else if (playerPhys.speed < -0.5) hudGear.textContent = 'R';
  else if (speedKmh < 3) hudGear.textContent = 'N';
  else hudGear.textContent = String(Math.min(spec.gears, Math.max(1, Math.ceil((speedKmh / spec.maxSpeedKmh) * spec.gears))));

  pillHorn.classList.toggle('on', !onFoot.active && playerPhys.hornOn);
  pillSiren.classList.toggle('on', !onFoot.active && playerPhys.sirenOn);
  pillFoot.classList.toggle('on', onFoot.active);

  if (onFoot.active) {
    const nearNpc = traffic.findNearestHijackable(onFoot.position, 8.0);
    if (nearNpc) {
      actionPrompt.textContent = `按 [F] 搶奪駕駛：${getVehicleSpec(nearNpc.vehicleId).icon} ${getVehicleSpec(nearNpc.vehicleId).name}`;
      actionPrompt.classList.remove('hidden');
    } else if (onFoot.position.distanceTo(playerPhys.position) < 9.5) {
      actionPrompt.textContent = `按 [F] 回到你的 ${getVehicleSpec(currentVehicleId).name}`;
      actionPrompt.classList.remove('hidden');
    } else {
      actionPrompt.classList.add('hidden');
    }
  } else {
    actionPrompt.classList.add('hidden');
  }

  streetTimer += dt;
  if (streetTimer >= 0.35) {
    streetTimer = 0;
    const nearRoad = world.findNearestRoad(activePos.x, activePos.z, 120);
    lastStreetName = nearRoad?.name || world.getDistrictName(activePos.x, activePos.z);
    hudStreet.textContent = lastStreetName;
    hudDistrict.textContent = world.getDistrictName(activePos.x, activePos.z);
    hudAlt.textContent = `海拔 ${Math.round(activePos.y)}m`;

    if (minimap.gpsTarget) {
      const d = Math.round(Math.hypot(minimap.gpsTarget.x - activePos.x, minimap.gpsTarget.z - activePos.z));
      gpsLabel.textContent = `${minimap.gpsTarget.isMission ? '🎯' : 'GPS'} ${minimap.gpsTarget.label}`;
      gpsDist.textContent = d >= 1000 ? `${(d / 1000).toFixed(2)} km` : `${d} m`;
      if (!minimap.gpsTarget.isMission && d < 26) {
        showToast(`🏁 已抵達：${minimap.gpsTarget.label}！（+$500）`);
        cash += 500;
        minimap.gpsTarget = null;
        gpsLabel.textContent = '淡水實景雷達 (點擊縮放)';
        gpsDist.textContent = '';
      }
    }
  }
}

boot();
