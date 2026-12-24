import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PedestrianSystem } from './ai/pedestrianSystem';
import { PoliceSystem } from './ai/policeSystem';
import { NpcTrafficSystem } from './ai/trafficSystem';
import { SoundEngine } from './audio/soundEngine';
import { TAMSUI_LANDMARKS } from './config/mapBounds';
import { getVehicleSpec, VEHICLE_CATALOG } from './config/vehicles';
import { FxManager } from './effects/fxManager';
import { buildHumanRig, HumanRig } from './models/humanFactory';
import { modelAssets } from './models/modelAssets';
import { buildVehicleVisual } from './models/vehicleFactory';
import { MultiplayerManager } from './net/multiplayer';
import {
  applyVehicleVisualState,
  createInitialVehicleState,
  PlayerInput,
  stepOnFootPhysics,
  stepVehiclePhysics,
} from './physics/vehiclePhysics';
import { CameraMode, OnFootState, VehicleId, VehiclePhysicsState, VehicleVisual } from './types';
import { GtaMinimap } from './ui/minimap';
import { GoogleMap3DController } from './world/googleMap3D';
import { TamsuiWorldData } from './world/worldData';

// ================= DOM ELEMENTS =================
const map3dRoot = document.getElementById('map-3d-root')!;
const threeCanvas = document.getElementById('three-canvas') as HTMLCanvasElement;
const nameplateLayer = document.getElementById('nameplate-layer')!;
const loadingScreen = document.getElementById('loading-screen')!;
const loaderFill = document.getElementById('loader-fill')!;
const loaderStatus = document.getElementById('loader-status')!;
const hudEl = document.getElementById('hud')!;
const authBanner = document.getElementById('auth-banner')!;
const authBannerMsg = document.getElementById('auth-banner-msg')!;
const toastBanner = document.getElementById('toast-banner')!;
const actionPrompt = document.getElementById('action-prompt')!;

const hudStreet = document.getElementById('hud-street')!;
const hudDistrict = document.getElementById('hud-district')!;
const hudAlt = document.getElementById('hud-alt')!;
const hudFps = document.getElementById('hud-fps')!;
const hudOnlineCount = document.getElementById('hud-online-count')!;
const hudCamLabel = document.getElementById('hud-cam-label')!;
const netDot = document.getElementById('net-dot')!;
const netStatus = document.getElementById('net-status')!;

const wantedBar = document.getElementById('wanted-bar')!;
const hudCash = document.getElementById('hud-cash')!;
const barHp = document.getElementById('bar-hp')!;
const barNitro = document.getElementById('bar-nitro')!;
const btnClearWanted = document.getElementById('btn-clear-wanted')!;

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

// ================= STATE =================
const world = new TamsuiWorldData();
const map3d = new GoogleMap3DController(map3dRoot);
const sound = new SoundEngine();

let renderer: THREE.WebGLRenderer;
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
let fx: FxManager;
let traffic: NpcTrafficSystem;
let pedestrians: PedestrianSystem;
let police: PoliceSystem;
let multiplayer: MultiplayerManager;
let minimap: GtaMinimap;

let currentVehicleId: VehicleId = 'ferrari-458';
let currentColor = getVehicleSpec('ferrari-458').defaultColor;
let playerVisual!: VehicleVisual;
let playerPhys!: VehiclePhysicsState;
let playerHuman!: HumanRig;
const onFoot: OnFootState = {
  active: false,
  position: new THREE.Vector3(),
  yaw: 0,
  speed: 0,
  sprinting: false,
  hp: 100,
  maxHp: 100,
  walkCycle: 0,
};

let cash = 12500;
let cameraMode: CameraMode = 'chase';
let camHeadingDeg = 312;
let camOrbitOffsetDeg = 0;
let camTiltOffsetDeg = 0;
let camZoomMult = 1.0;
let isDraggingOrbit = false;
let lastMouseX = 0;
let lastMouseY = 0;
let toastTimer = 0;
let streetPollTimer = 0;
let lastStreetName = '中正路 · 淡水老街';
let fpsFrames = 0;
let fpsAcc = 0;
let crashCooldown = 0;
let selectedGarageVeh: VehicleId = 'ferrari-458';
let selectedGarageColor = getVehicleSpec('ferrari-458').defaultColor;

const keys = new Set<string>();

function showToast(msg: string, duration = 3.2): void {
  toastBanner.textContent = msg;
  toastBanner.classList.remove('hidden');
  toastTimer = duration;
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
  const els = wantedBar.querySelectorAll('.star');
  els.forEach((el, idx) => {
    el.classList.toggle('active', idx < stars);
  });
  wantedBar.classList.toggle('evading', evading && stars > 0);
  btnClearWanted.classList.toggle('hidden', stars === 0);
}

function updateVehicleHud(): void {
  const spec = getVehicleSpec(currentVehicleId);
  if (onFoot.active) {
    hudVehIcon.textContent = '🚶';
    hudVehName.textContent = '徒步探索淡水';
    hudVehSub.textContent = 'WASD 步行 · Shift 衝刺 · 靠近車按 F 上車/搶車';
  } else {
    hudVehIcon.textContent = spec.icon;
    hudVehName.textContent = spec.name;
    hudVehSub.textContent =
      spec.category === 'heli'
        ? 'Space 爬升 · Ctrl/Q 下降 · WASD 飛行'
        : spec.category === 'boat'
        ? '淡水河航行 · WASD 駕駛 · Shift 加速'
        : `${spec.realModel} · 按 F 下車`;
  }
}

function spawnPlayerVehicle(id: VehicleId, color: string, x?: number, y?: number, z?: number, yaw?: number): void {
  const spec = getVehicleSpec(id);
  const oldPos = playerPhys ? playerPhys.position.clone() : new THREE.Vector3();
  const oldYaw = playerPhys ? playerPhys.yaw : 0;

  let sx = x ?? oldPos.x;
  let sz = z ?? oldPos.z;
  let sy = y ?? world.getElevation(sx, sz);
  let sYaw = yaw ?? oldYaw;

  // If spawning a boat on land, automatically move to Tamsui River Pier!
  if (spec.category === 'boat' && !world.isWater(sx, sz)) {
    const riverPoi = TAMSUI_LANDMARKS.find((l) => l.water)!;
    [sx, sz] = world.latLngToXZ(riverPoi.lat, riverPoi.lng);
    sy = 0.25;
    sYaw = -(riverPoi.heading * Math.PI) / 180;
    showToast('⛴️ 已傳送至淡水河水域啟動渡輪！');
  } else if (spec.category !== 'boat' && spec.category !== 'heli' && world.isWater(sx, sz)) {
    const road = world.findNearestRoad(sx, sz, 600);
    if (road) {
      sx = road.x;
      sz = road.z;
      sy = world.getElevation(sx, sz);
      sYaw = road.yaw;
    }
  } else if (spec.category === 'heli') {
    sy = Math.max(sy + 8, world.getElevation(sx, sz) + 8);
  }

  if (playerVisual) scene.remove(playerVisual.root);
  currentVehicleId = id;
  currentColor = color;
  playerVisual = buildVehicleVisual(id, color);
  scene.add(playerVisual.root);

  playerPhys = createInitialVehicleState(id, sx, sy, sz, sYaw);
  onFoot.active = false;
  playerHuman.root.visible = false;
  applyVehicleVisualState(playerVisual, playerPhys, performance.now() * 0.001);
  updateVehicleHud();
  multiplayer.broadcastState(currentVehicleId, currentColor, playerPhys, onFoot, police.wantedLevel, true);
}

function teleportTo(lat: number, lng: number, headingDeg: number, isWater?: boolean): void {
  const [x, z] = world.latLngToXZ(lat, lng);
  const spec = getVehicleSpec(currentVehicleId);
  if (isWater && spec.category !== 'boat' && spec.category !== 'heli') {
    spawnPlayerVehicle('tamsui-ferry', getVehicleSpec('tamsui-ferry').defaultColor, x, 0.25, z, -(headingDeg * Math.PI) / 180);
    camHeadingDeg = headingDeg;
    return;
  }
  const road = !isWater && spec.category !== 'heli' ? world.findNearestRoad(x, z, 120) : null;
  const tx = road ? road.x : x;
  const tz = road ? road.z : z;
  const ty =
    spec.category === 'heli'
      ? world.getElevation(tx, tz) + 28
      : isWater
      ? 0.25
      : world.getElevation(tx, tz);
  const yaw = -(headingDeg * Math.PI) / 180;

  if (onFoot.active) {
    onFoot.position.set(tx, world.getElevation(tx, tz), tz);
    onFoot.yaw = yaw;
  } else {
    playerPhys.position.set(tx, ty, tz);
    playerPhys.velocity.set(0, 0, 0);
    playerPhys.speed = 0;
    playerPhys.yaw = yaw;
    playerPhys.hp = playerPhys.maxHp;
    playerPhys.destroyed = false;
  }
  camHeadingDeg = headingDeg;
  camOrbitOffsetDeg = 0;
  const destPos = onFoot.active ? onFoot.position : playerPhys.position;
  traffic.reclusterAround(destPos);
  pedestrians.reclusterAround(destPos);
  streetPollTimer = 99;
}

// ================= ENTER / EXIT / HIJACK (GTA `F` KEY) =================
function handleToggleVehicle(): void {
  if (!onFoot.active) {
    // Exit vehicle onto Tamsui street!
    const spec = getVehicleSpec(currentVehicleId);
    if (spec.category === 'boat' || (spec.category === 'heli' && playerPhys.position.y > world.getElevation(playerPhys.position.x, playerPhys.position.z) + 5)) {
      showToast('⚠️ 請先降落地面或靠岸再下車！');
      return;
    }
    onFoot.active = true;
    const leftX = -Math.cos(playerPhys.yaw) * (spec.width * 0.75 + 0.9);
    const leftZ = Math.sin(playerPhys.yaw) * (spec.width * 0.75 + 0.9);
    onFoot.position.set(
      playerPhys.position.x + leftX,
      world.getElevation(playerPhys.position.x + leftX, playerPhys.position.z + leftZ),
      playerPhys.position.z + leftZ
    );
    onFoot.yaw = playerPhys.yaw;
    onFoot.speed = 0;
    playerPhys.speed *= 0.25;
    playerHuman.root.visible = true;
    if (playerVisual.riderGroup) playerVisual.riderGroup.visible = false;
    updateVehicleHud();
    showToast('🚶 已下車步行 — 靠近任何 NPC 車輛按 F 可直接搶車！');
  } else {
    // 1. Check if near any NPC vehicle to HIJACK!
    const targetNpc = traffic.findNearestHijackable(onFoot.position, 8.0);
    if (targetNpc) {
      const npcVehId = targetNpc.vehicleId;
      const npcColor = targetNpc.color;
      const pos = targetNpc.position.clone();
      const yaw = targetNpc.yaw;
      pedestrians.spawnEjectedDriver(pos, yaw + Math.PI * 0.5);
      traffic.removeNpc(targetNpc);
      spawnPlayerVehicle(npcVehId, npcColor, pos.x, pos.y, pos.z, yaw);
      police.addCrime(28);
      cash += 150;
      showToast(`🚨 成功搶奪 ${getVehicleSpec(npcVehId).name}！（獲得通緝警星 ★）`);
      return;
    }

    // 2. Otherwise check if near own parked vehicle
    if (onFoot.position.distanceTo(playerPhys.position) < 9.5) {
      onFoot.active = false;
      playerHuman.root.visible = false;
      if (playerVisual.riderGroup) playerVisual.riderGroup.visible = true;
      updateVehicleHud();
      showToast(`🚗 已上車：${getVehicleSpec(currentVehicleId).name}`);
    } else {
      showToast('附近沒有車輛！靠近路邊 NPC 車輛或按 G 開啟車庫召喚載具。');
    }
  }
}

// ================= MODAL & UI BINDING =================
function closeAllModals(): void {
  document.querySelectorAll('.modal').forEach((m) => m.classList.add('hidden'));
}

function toggleModal(id: string): void {
  const el = document.getElementById(id)!;
  const willOpen = el.classList.contains('hidden');
  closeAllModals();
  if (willOpen) {
    el.classList.remove('hidden');
    if (id === 'modal-garage') renderGarage();
    if (id === 'modal-multiplayer') renderMpRoster();
    if (id === 'modal-settings') {
      (document.getElementById('cfg-api-key') as HTMLInputElement).value = map3d.getApiKey();
      document.getElementById('cfg-origin-hint')!.textContent = `${window.location.origin}/*`;
    }
  }
}

function renderGarage(): void {
  const grid = document.getElementById('garage-grid')!;
  grid.innerHTML = '';
  for (const v of VEHICLE_CATALOG) {
    const card = document.createElement('div');
    card.className = 'veh-item' + (v.id === selectedGarageVeh ? ' selected' : '');
    card.innerHTML = `
      <div class="veh-item-top">
        <span style="font-size:22px">${v.icon}</span>
        <span class="veh-item-tag">${v.tag} · ${v.maxSpeedKmh} km/h</span>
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
  swRow.innerHTML = '<span style="font-size:12px;color:#94a3b8">車身塗裝：</span>';
  const spec = getVehicleSpec(selectedGarageVeh);
  for (const sw of spec.swatches) {
    const b = document.createElement('button');
    b.className = 'swatch-btn' + (sw.hex === selectedGarageColor ? ' active' : '');
    b.style.background = sw.hex;
    b.title = sw.name;
    b.onclick = () => {
      selectedGarageColor = sw.hex;
      renderGarage();
    };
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
        <span>${lm.sub} (${lm.lat.toFixed(4)}, ${lm.lng.toFixed(4)})</span>
      </div>
      <div class="lm-actions">
        <button class="btn-ghost btn-gps">GPS 導航</button>
        <button class="btn-accent btn-tp">傳送</button>
      </div>
    `;
    row.querySelector('.btn-gps')!.addEventListener('click', () => {
      const [gx, gz] = world.latLngToXZ(lm.lat, lm.lng);
      minimap.gpsTarget = { x: gx, z: gz, label: lm.name };
      gpsLabel.textContent = `GPS ➔ ${lm.name}`;
      closeAllModals();
      showToast(`🧭 已設定 GPS 導航至：${lm.name}`);
    });
    row.querySelector('.btn-tp')!.addEventListener('click', () => {
      teleportTo(lm.lat, lm.lng, lm.heading, lm.water);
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
    const row = document.createElement('div');
    row.className = 'mp-row';
    const spec = getVehicleSpec(p.veh);
    row.innerHTML = `<span>🔵 <b>${p.name}</b> · ${p.onFoot ? '🚶徒步' : spec.icon + ' ' + spec.name} (${dist}m)</span>`;
    const btn = document.createElement('button');
    btn.className = 'btn-ghost';
    btn.textContent = '傳送找他';
    btn.onclick = () => {
      const ll = world.xzToLatLng(pPos.x + 5, pPos.z + 5);
      teleportTo(ll.lat, ll.lng, 0, spec.category === 'boat');
      closeAllModals();
      showToast(`🚀 已傳送至 ${p.name} 身旁！`);
    };
    row.appendChild(btn);
    roster.appendChild(row);
  }
}

function wireUiEvents(): void {
  document.getElementById('btn-garage')!.onclick = () => toggleModal('modal-garage');
  document.getElementById('btn-landmarks')!.onclick = () => toggleModal('modal-landmarks');
  document.getElementById('btn-multiplayer')!.onclick = () => toggleModal('modal-multiplayer');
  document.getElementById('btn-settings')!.onclick = () => toggleModal('modal-settings');
  document.getElementById('btn-auth-settings')!.onclick = () => toggleModal('modal-settings');
  document.getElementById('btn-auth-dismiss')!.onclick = () => authBanner.classList.add('hidden');

  document.getElementById('btn-cam')!.onclick = cycleCameraMode;
  document.getElementById('btn-map-mode')!.onclick = () => {
    const m = map3d.toggleMode();
    document.getElementById('btn-map-mode')!.textContent = m === 'HYBRID' ? '🗺️ 路標' : '🛰️ 實景';
    showToast(m === 'HYBRID' ? '已切換為 3D 衛星＋Google 街道路標模式' : '已切換為純淨 3D 衛星實景模式');
  };
  document.getElementById('btn-reset')!.onclick = resetToNearestRoad;
  document.getElementById('btn-audio')!.onclick = () => {
    sound.unlock();
    sound.setMuted(!sound.muted);
    document.getElementById('btn-audio')!.textContent = sound.muted ? '🔇' : '🔊';
  };
  document.getElementById('minimap-frame')!.onclick = () => minimap.toggleZoom();

  btnClearWanted.onclick = () => {
    if (cash >= 500) {
      cash -= 500;
      police.clearWanted();
      showToast('⚡ 已支付 $500 消除所有通緝警星！');
    } else {
      police.clearWanted();
      showToast('⚡ 通緝已重置！');
    }
  };

  document.getElementById('btn-spawn-vehicle')!.onclick = () => {
    spawnPlayerVehicle(selectedGarageVeh, selectedGarageColor);
    closeAllModals();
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
    const url = new URL(window.location.href);
    url.searchParams.set('room', multiplayer.roomCode);
    navigator.clipboard?.writeText(url.toString());
    showToast(`📋 已複製房間邀請連結（房號：${multiplayer.roomCode}）！`);
  };

  document.getElementById('btn-save-key')!.onclick = () => {
    const key = (document.getElementById('cfg-api-key') as HTMLInputElement).value;
    map3d.saveApiKey(key);
  };
  document.getElementById('btn-reset-key')!.onclick = () => map3d.saveApiKey('');

  document.querySelectorAll('.modal-close').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-close');
      if (target) document.getElementById(target)?.classList.add('hidden');
    });
  });

  // Chat input
  chatInput.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      if (chatInput.value.trim()) {
        multiplayer.sendChat(chatInput.value);
        chatInput.value = '';
      }
      chatInput.blur();
    } else if (e.key === 'Escape') {
      chatInput.blur();
    }
  });

  // Keyboard controls
  window.addEventListener('keydown', (e) => {
    sound.unlock();
    if (document.activeElement?.tagName === 'INPUT') return;

    const code = e.code;
    keys.add(code);

    if (code === 'Enter' || code === 'KeyT') {
      e.preventDefault();
      chatInput.focus();
      return;
    }
    if (code === 'Escape') {
      closeAllModals();
      return;
    }
    if (code === 'KeyF') handleToggleVehicle();
    else if (code === 'KeyG') toggleModal('modal-garage');
    else if (code === 'KeyM') toggleModal('modal-landmarks');
    else if (code === 'KeyP') toggleModal('modal-multiplayer');
    else if (code === 'KeyC') cycleCameraMode();
    else if (code === 'KeyR') resetToNearestRoad();
    else if (code === 'KeyL' && !onFoot.active) {
      playerPhys.lightsOn = !playerPhys.lightsOn;
      pillLights.classList.toggle('on', playerPhys.lightsOn);
    } else if (code === 'KeyX' && !onFoot.active) {
      playerPhys.sirenOn = !playerPhys.sirenOn;
      pillSiren.classList.toggle('on', playerPhys.sirenOn);
    }
  });

  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  // Mouse camera orbit & zoom directly on canvas
  threeCanvas.addEventListener('mousedown', (e) => {
    sound.unlock();
    if (e.button === 0 || e.button === 2) {
      isDraggingOrbit = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    }
  });
  window.addEventListener('mouseup', () => {
    isDraggingOrbit = false;
  });
  window.addEventListener('mousemove', (e) => {
    if (!isDraggingOrbit) return;
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    camOrbitOffsetDeg += dx * 0.28;
    camTiltOffsetDeg = THREE.MathUtils.clamp(camTiltOffsetDeg - dy * 0.2, -25, 16);
  });
  threeCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
  threeCanvas.addEventListener(
    'wheel',
    (e) => {
      camZoomMult = THREE.MathUtils.clamp(camZoomMult * (e.deltaY > 0 ? 1.08 : 0.92), 0.55, 2.4);
    },
    { passive: true }
  );
}

function cycleCameraMode(): void {
  const order: CameraMode[] = ['chase', 'low', 'aerial', 'topdown'];
  cameraMode = order[(order.indexOf(cameraMode) + 1) % order.length];
  const labels: Record<CameraMode, string> = {
    chase: '追尾',
    low: '貼地',
    aerial: '高空',
    topdown: '俯視',
  };
  hudCamLabel.textContent = labels[cameraMode];
  camOrbitOffsetDeg = 0;
  camTiltOffsetDeg = 0;
  camZoomMult = 1.0;
}

function resetToNearestRoad(): void {
  const curPos = onFoot.active ? onFoot.position : playerPhys.position;
  const spec = getVehicleSpec(currentVehicleId);
  if (spec.category === 'boat') {
    const riverPoi = TAMSUI_LANDMARKS.find((l) => l.water)!;
    teleportTo(riverPoi.lat, riverPoi.lng, riverPoi.heading, true);
    showToast('⛴️ 已重置回淡水河航道！');
    return;
  }
  const road = world.findNearestRoad(curPos.x, curPos.z, 500);
  if (road) {
    const y = world.getElevation(road.x, road.z);
    if (onFoot.active) {
      onFoot.position.set(road.x, y, road.z);
    } else {
      playerPhys.position.set(road.x, spec.category === 'heli' ? y + 18 : y, road.z);
      playerPhys.velocity.set(0, 0, 0);
      playerPhys.speed = 0;
      playerPhys.yaw = road.yaw;
      playerPhys.hp = playerPhys.maxHp;
      playerPhys.destroyed = false;
    }
    camOrbitOffsetDeg = 0;
    showToast(`🔄 已重置至：${road.name}`);
  }
}

// ================= BOOTSTRAP =================
async function boot(): Promise<void> {
  try {
    loaderFill.style.width = '18%';
    loaderStatus.textContent = '1/3 載入真實淡水 OSM 道路網、建築碰撞與地形海拔...';
    await world.load();

    loaderFill.style.width = '48%';
    loaderStatus.textContent = '2/3 載入高精度 PBR 真實交通工具 3D 模型 (Ferrari 458 / 台灣實車)...';
    await modelAssets.preload();

    // Setup Three.js transparent WebGL2 PBR overlay synced to Google Maps 3D
    renderer = new THREE.WebGLRenderer({
      canvas: threeCanvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.4, 3500);

    // Photorealistic PMREM studio/sky reflections for metallic car clearcoat paint!
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Realistic Tamsui afternoon sunlight matching Google Maps 3D satellite shadows
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x475569, 1.05);
    const sun = new THREE.DirectionalLight(0xfff7ed, 2.2);
    sun.position.set(160, 260, 120);
    const rim = new THREE.DirectionalLight(0x93c5fd, 0.75);
    rim.position.set(-140, 120, -160);
    scene.add(hemi, sun, rim);

    window.addEventListener('resize', () => {
      renderer.setSize(window.innerWidth, window.innerHeight);
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    });

    // Spawn at iconic Tamsui Old Street / MRT Waterfront entrance (wide open view of Google 3D Tamsui!)
    const startPoi = TAMSUI_LANDMARKS[0];
    const [sx, sz] = world.latLngToXZ(startPoi.lat, startPoi.lng);
    const roadSnap = world.findNearestRoad(sx, sz, 80);
    const initX = roadSnap ? roadSnap.x : sx;
    const initZ = roadSnap ? roadSnap.z : sz;
    const initY = world.getElevation(initX, initZ);
    const initYaw = roadSnap ? roadSnap.yaw : -(startPoi.heading * Math.PI) / 180;
    const initLL = world.xzToLatLng(initX, initZ);

    loaderFill.style.width = '76%';
    loaderStatus.textContent = '3/3 啟動 Google Maps Platform 3D Maps 淡水實景渲染...';

    map3d.onAuthError = (reason) => {
      authBannerMsg.textContent = `${reason}。目前網域為 ${window.location.origin} — 請確認此網域已加入 Google Cloud Console API 金鑰 HTTP 參照網址白名單，或點擊設定更換金鑰。`;
      authBanner.classList.remove('hidden');
    };
    await map3d.init(initLL.lat, initLL.lng, initY + 1.4);

    // Initialize game subsystems
    fx = new FxManager(scene);
    traffic = new NpcTrafficSystem(scene, world);
    pedestrians = new PedestrianSystem(scene, world);
    police = new PoliceSystem(scene, world);
    police.onWantedChange = updateWantedUi;
    minimap = new GtaMinimap(minimapCanvas, world);

    multiplayer = new MultiplayerManager(scene, nameplateLayer);
    multiplayer.onStatusChange = (online, label) => {
      netDot.className = 'net-dot ' + (online ? 'online' : 'offline');
      netStatus.textContent = label;
    };
    multiplayer.onPeersChange = () => {
      hudOnlineCount.textContent = String(multiplayer.peers.size + 1);
      if (!document.getElementById('modal-multiplayer')!.classList.contains('hidden')) {
        renderMpRoster();
      }
    };
    multiplayer.onChat = (ev) => addChatLine(ev.name, ev.text || '');
    multiplayer.onRemoteHit = (ev) => {
      if (!onFoot.active && ev.vx !== undefined && ev.vz !== undefined) {
        playerPhys.velocity.x += ev.vx;
        playerPhys.velocity.z += ev.vz;
        playerPhys.hp = Math.max(0, playerPhys.hp - (ev.dmg ?? 12));
        fx.spawnSparks(playerPhys.position, 14);
        sound.playCrash(1.2);
        showToast(`💥 被線上玩家 ${ev.name} 撞擊！`);
      }
    };

    // Build player human rig + initial Ferrari 458 Italia!
    playerHuman = buildHumanRig({ role: 'player', seed: 42 });
    playerHuman.root.visible = false;
    scene.add(playerHuman.root);
    spawnPlayerVehicle('ferrari-458', '#cc0000', initX, initY, initZ, initYaw);
    camHeadingDeg = ((-initYaw * 180) / Math.PI + 360) % 360;

    // Spawn real-road Tamsui NPC traffic & sidewalk pedestrians!
    traffic.initAround(playerPhys.position);
    pedestrians.initAround(playerPhys.position);

    // Auto-join multiplayer room (from ?room= URL param or default TAMSUI-GTA)
    const urlRoom = new URLSearchParams(window.location.search).get('room') || 'TAMSUI-GTA';
    const savedNick = localStorage.getItem('tamsui_gta_nick') || `淡水車手${Math.floor(100 + Math.random() * 899)}`;
    (document.getElementById('mp-room') as HTMLInputElement).value = urlRoom.toUpperCase();
    (document.getElementById('mp-nick') as HTMLInputElement).value = savedNick;
    multiplayer.joinRoom(urlRoom, savedNick);

    renderLandmarks();
    renderGarage();
    wireUiEvents();

    loaderFill.style.width = '100%';
    loadingScreen.classList.add('hidden');
    hudEl.classList.remove('hidden');
    showToast('🌆 歡迎來到真實淡水 3D GTA！WASD 駕駛 · G 換 12 款實車 · F 下車/搶車', 5.0);
    addChatLine('系統', `已進入淡水公開房間 [${multiplayer.roomCode}]，分享連結即可與好友同場實時連線！`);

    requestAnimationFrame(mainLoop);
  } catch (err) {
    console.error(err);
    loaderStatus.textContent = '載入錯誤：' + (err instanceof Error ? err.message : String(err));
  }
}

// ================= MAIN 60FPS GAME LOOP =================
let prevTime = performance.now();

function mainLoop(now: number): void {
  requestAnimationFrame(mainLoop);
  const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
  prevTime = now;
  const timeSec = now * 0.001;

  // FPS counter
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

  const typing = document.activeElement?.tagName === 'INPUT';
  const input: PlayerInput = typing
    ? { forward: false, backward: false, left: false, right: false, handbrake: false, boost: false, ascend: false, descend: false, horn: false }
    : {
        forward: keys.has('KeyW') || keys.has('ArrowUp'),
        backward: keys.has('KeyS') || keys.has('ArrowDown'),
        left: keys.has('KeyA') || keys.has('ArrowLeft'),
        right: keys.has('KeyD') || keys.has('ArrowRight'),
        handbrake: keys.has('Space'),
        boost: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        ascend: keys.has('Space') || keys.has('KeyE'),
        descend: keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyQ'),
        horn: keys.has('KeyH'),
      };

  // Q / E keyboard camera orbit when driving cars/on foot
  const spec = getVehicleSpec(currentVehicleId);
  if (!typing && spec.category !== 'heli') {
    if (keys.has('KeyQ')) camOrbitOffsetDeg -= 95 * dt;
    if (keys.has('KeyE')) camOrbitOffsetDeg += 95 * dt;
  }

  // 1. Update Player Physics (On-Foot vs Vehicle)
  if (onFoot.active) {
    stepOnFootPhysics(onFoot, input, camHeadingDeg, dt, world);
    playerHuman.root.position.copy(onFoot.position);
    playerHuman.root.rotation.y = onFoot.yaw;
    playerHuman.animate(dt, onFoot.speed, false);
    // Keep parked vehicle smoothly damped
    playerPhys.speed *= Math.exp(-dt * 4);
    applyVehicleVisualState(playerVisual, playerPhys, timeSec);
  } else {
    const ev = stepVehiclePhysics(playerPhys, currentVehicleId, input, dt, world, timeSec);
    applyVehicleVisualState(playerVisual, playerPhys, timeSec);

    if (ev.drifting && Math.abs(playerPhys.speed) > 9) {
      fx.spawnDriftSmoke(playerPhys.position, playerPhys.yaw);
    }
    if (spec.category === 'boat' && Math.abs(playerPhys.speed) > 4) {
      fx.spawnWaterWake(playerPhys.position, playerPhys.yaw);
    }
    if (ev.buildingImpact > 6 && crashCooldown <= 0) {
      crashCooldown = 0.45;
      fx.spawnSparks(playerPhys.position, 14);
      sound.playCrash(Math.min(1.6, ev.buildingImpact / 15));
    }
    if (ev.waterSplash && spec.category !== 'boat' && spec.category !== 'heli') {
      showToast('🌊 掉入淡水河！自動拖吊回最近道路...');
      resetToNearestRoad();
    }
    if (playerPhys.hp <= 0 && !playerPhys.destroyed) {
      playerPhys.destroyed = true;
      fx.spawnExplosion(playerPhys.position);
      sound.playCrash(2.0);
      showToast('💥 車輛嚴重受損！2 秒後自動免費修復重生...');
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
  const activeRadius = onFoot.active ? 0.6 : Math.max(1.1, spec.length * 0.42);
  const activeSpeed = onFoot.active ? onFoot.speed : playerPhys.speed;

  // 2. Update Real-Road NPC Traffic (with collision & GTA Wanted triggers)
  traffic.update(dt, activePos, activeSpeed, activeRadius, timeSec, (npc, impact) => {
    if (onFoot.active || crashCooldown > 0) return;
    crashCooldown = 0.4;
    if (impact > 5) {
      playerPhys.speed *= 0.45;
      playerPhys.hp = Math.max(0, playerPhys.hp - Math.min(20, impact * 0.6));
      fx.spawnSparks(activePos.clone().lerp(npc.position, 0.5), 14);
      sound.playCrash(Math.min(1.5, impact / 14));
      if (impact > 9) {
        police.addCrime(24);
        showToast(`💥 撞擊 ${getVehicleSpec(npc.vehicleId).name}！警方已獲報`);
      }
    }
  });

  // 3. Update Real-Sidewalk NPC Pedestrians
  pedestrians.update(
    dt,
    activePos,
    activeSpeed,
    !onFoot.active,
    !onFoot.active && (playerPhys.hornOn || playerPhys.sirenOn),
    () => {
      police.addCrime(45);
      sound.playCrash(0.8);
      showToast('🚨 撞倒路人！通緝等級大幅上升！');
    }
  );

  // 4. Update Taiwan Police Pursuit AI
  police.update(dt, activePos, activeRadius, timeSec, (impact, pushX, pushZ) => {
    if (crashCooldown > 0) return;
    crashCooldown = 0.5;
    if (!onFoot.active) {
      playerPhys.velocity.x += pushX;
      playerPhys.velocity.z += pushZ;
      playerPhys.hp = Math.max(0, playerPhys.hp - 9);
      fx.spawnSparks(activePos, 14);
      sound.playCrash(1.2);
    }
  });

  // 5. Update Multiplayer & Player-to-Player Collisions
  multiplayer.broadcastState(currentVehicleId, currentColor, playerPhys, onFoot, police.wantedLevel);
  multiplayer.update(dt, camera, activePos, timeSec);

  if (!onFoot.active && crashCooldown <= 0) {
    for (const peer of multiplayer.peers.values()) {
      if (peer.onFoot) continue;
      const d = activePos.distanceTo(peer.pos);
      if (d < activeRadius + 2.2 && Math.abs(playerPhys.speed) > 6) {
        crashCooldown = 0.55;
        const inv = 1 / Math.max(0.1, d);
        const pushX = (peer.pos.x - activePos.x) * inv * Math.abs(playerPhys.speed) * 0.65;
        const pushZ = (peer.pos.z - activePos.z) * inv * Math.abs(playerPhys.speed) * 0.65;
        multiplayer.sendHit(peer.id, pushX, pushZ, Math.min(25, Math.abs(playerPhys.speed)));
        fx.spawnSparks(activePos.clone().lerp(peer.pos, 0.5), 14);
        sound.playCrash(1.2);
        playerPhys.speed *= 0.55;
      }
    }
  }

  // 6. Update Particle FX & Sound
  fx.update(dt);
  const speedKmh = Math.round(Math.abs(activeSpeed) * 3.6);
  sound.update(
    currentVehicleId,
    speedKmh,
    onFoot.active,
    !onFoot.active && playerPhys.boosting,
    (!onFoot.active && playerPhys.sirenOn) || police.wantedLevel > 0,
    !onFoot.active && playerPhys.hornOn,
    timeSec
  );

  // 7. Synchronize Google Maps 3D + Three.js Camera (Pixel-Locked!)
  const desiredHeadingDeg = ((-activeYaw * 180) / Math.PI + 360) % 360;
  // Auto-recenter orbit smoothly while moving
  if (!isDraggingOrbit && Math.abs(activeSpeed) > 3) {
    camOrbitOffsetDeg = THREE.MathUtils.lerp(camOrbitOffsetDeg, 0, Math.min(1, dt * 1.4));
  }
  const targetCamH = (desiredHeadingDeg + camOrbitOffsetDeg + 360) % 360;
  let hDiff = ((targetCamH - camHeadingDeg + 540) % 360) - 180;
  camHeadingDeg = (camHeadingDeg + hDiff * Math.min(1, dt * (onFoot.active ? 5.5 : 4.8)) + 360) % 360;

  let baseRange = 30;
  let baseTilt = 64;
  let targetAltOff = 1.6;
  if (onFoot.active) {
    baseRange = 19;
    baseTilt = 62;
    targetAltOff = 1.3;
  } else if (spec.category === 'bus' || spec.category === 'boat') {
    baseRange = 46;
    baseTilt = 62;
    targetAltOff = 2.6;
  } else if (spec.category === 'heli') {
    baseRange = 54;
    baseTilt = 60;
    targetAltOff = 2.2;
  } else {
    baseRange = 28 + Math.min(16, speedKmh * 0.06);
    baseTilt = 65;
  }

  if (cameraMode === 'low') {
    baseRange *= 0.72;
    baseTilt = 72;
  } else if (cameraMode === 'aerial') {
    baseRange *= 2.1;
    baseTilt = 52;
  } else if (cameraMode === 'topdown') {
    baseRange *= 2.8;
    baseTilt = 16;
  }

  map3d.syncCamera(
    {
      x: activePos.x,
      y: activePos.y + targetAltOff,
      z: activePos.z,
      headingDeg: camHeadingDeg,
      tiltDeg: baseTilt + camTiltOffsetDeg,
      rangeMeters: baseRange * camZoomMult,
    },
    camera,
    world
  );

  // 8. Render Three.js PBR layer directly on top of Google Maps 3D
  renderer.render(scene, camera);

  // 9. Update Minimap & HUD
  minimap.render(activePos, camHeadingDeg, activeYaw, traffic.vehicles, police.units, multiplayer.peers, timeSec);

  hudSpeed.textContent = String(speedKmh);
  hudCash.textContent = `$ ${cash.toLocaleString()}`;
  const hpPct = onFoot.active ? (onFoot.hp / onFoot.maxHp) * 100 : (playerPhys.hp / playerPhys.maxHp) * 100;
  barHp.style.width = `${Math.max(0, Math.min(100, hpPct))}%`;
  barNitro.style.width = `${Math.max(0, Math.min(100, playerPhys.nitro))}%`;

  if (onFoot.active) {
    hudGear.textContent = onFoot.sprinting ? 'RUN' : 'WALK';
  } else if (playerPhys.speed < -0.5) {
    hudGear.textContent = 'R';
  } else if (speedKmh < 3) {
    hudGear.textContent = 'N';
  } else {
    const g = Math.min(spec.gears, Math.max(1, Math.ceil((speedKmh / spec.maxSpeedKmh) * spec.gears)));
    hudGear.textContent = `${g}`;
  }

  pillHorn.classList.toggle('on', !onFoot.active && playerPhys.hornOn);
  pillSiren.classList.toggle('on', !onFoot.active && playerPhys.sirenOn);
  pillFoot.classList.toggle('on', onFoot.active);

  // Context prompt when near hijackable NPC car on foot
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

  // GPS distance & Street-Name live lookup (every 0.35s)
  streetPollTimer += dt;
  if (streetPollTimer >= 0.35) {
    streetPollTimer = 0;
    const nearRoad = world.findNearestRoad(activePos.x, activePos.z, 120);
    lastStreetName = nearRoad?.name || world.getDistrictName(activePos.x, activePos.z);
    hudStreet.textContent = world.isWater(activePos.x, activePos.z) ? '淡水河航道' : lastStreetName;
    hudDistrict.textContent = world.getDistrictName(activePos.x, activePos.z);
    hudAlt.textContent = `海拔 ${Math.round(activePos.y)}m`;

    if (minimap.gpsTarget) {
      const d = Math.round(Math.hypot(minimap.gpsTarget.x - activePos.x, minimap.gpsTarget.z - activePos.z));
      if (d < 28) {
        showToast(`🏁 已抵達目的地：${minimap.gpsTarget.label}！（獎勵 $500）`);
        cash += 500;
        minimap.gpsTarget = null;
        gpsLabel.textContent = '淡水實景雷達 (點擊縮放)';
        gpsDist.textContent = '';
      } else {
        gpsDist.textContent = d >= 1000 ? `${(d / 1000).toFixed(2)} km` : `${d} m`;
      }
    }
  }
}

boot();
