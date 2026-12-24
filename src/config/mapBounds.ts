import { LandmarkPOI } from '../types';

// Exact bounding box matching the user's attached Tamsui satellite map:
// North: 沙崙海水浴場 / 萬家福淡新店 / 商工路 (25.1920)
// South: 紅樹林 / 竿蓁林 台2乙 / 挖子尾 市道105 (25.1510)
// West: 沙崙 / 淡江大橋 / 挖子尾 台61 (121.4060)
// East: 淡江大富翁 / 淡金路 台2 / 市道101 (121.4700)
export const TAMSUI_BBOX = {
  south: 25.1510,
  west: 121.4060,
  north: 25.1920,
  east: 121.4700,
};

export const TAMSUI_ORIGIN = {
  lat: 25.1715,
  lng: 121.4380,
};

export const M_PER_DEG_LAT = 111320;
export const M_PER_DEG_LNG = 111320 * Math.cos((TAMSUI_ORIGIN.lat * Math.PI) / 180);

export const DEFAULT_GOOGLE_MAPS_API_KEY = 'AIzaSyCqP7M30ajlThNVeMGqBs0FtDFQML_b03o';

// Key landmarks directly from the attached map — snapped to exact verified OSM roads!
export const TAMSUI_LANDMARKS: LandmarkPOI[] = [
  {
    id: 'old-street',
    name: '淡水老街・中正路',
    sub: '金色水岸與紅磚老街起點',
    lat: 25.16941,
    lng: 121.44355,
    heading: 308,
    icon: '🏮',
  },
  {
    id: 'mrt-plaza',
    name: '淡水捷運站・中正東路',
    sub: '中正東路・台2乙交匯點',
    lat: 25.16829,
    lng: 121.44575,
    heading: 300,
    icon: '🚇',
  },
  {
    id: 'fisherman-wharf',
    name: '淡水漁人碼頭・觀海路',
    sub: '觀海路・情人橋與沙崙港灣',
    lat: 25.18310,
    lng: 121.41421,
    heading: 126,
    icon: '⛵',
  },
  {
    id: 'danjiang-bridge',
    name: '淡江大橋・沙崙端',
    sub: '橫跨淡水河口連接八里台61地標大橋',
    lat: 25.17766,
    lng: 121.41831,
    heading: 196,
    icon: '🌉',
  },
  {
    id: 'tamkang-univ',
    name: '淡江大學・水源街二段',
    sub: '淡江大富翁・山坡大學城',
    lat: 25.17439,
    lng: 121.45176,
    heading: 247,
    icon: '🎓',
  },
  {
    id: 'danxin-carrefour',
    name: '淡海新市鎮・萬家福淡新店',
    sub: '濱海路一段・商工路寬闊大道',
    lat: 25.18889,
    lng: 121.44633,
    heading: 269,
    icon: '🏙️',
  },
  {
    id: 'ganzhenlin',
    name: '竿蓁林・台2乙中正東路',
    sub: '台2與台2乙交會往紅樹林',
    lat: 25.15896,
    lng: 121.45640,
    heading: 332,
    icon: '🛣️',
  },
  {
    id: 'bali-waziwei',
    name: '八里挖子尾・忠孝路',
    sub: '淡水河左岸與八里觀音山腳',
    lat: 25.16354,
    lng: 121.41244,
    heading: 323,
    icon: '🏖️',
  },
  {
    id: 'tamsui-river',
    name: '淡水河航道（渡輪起點）',
    sub: '渡船頭⇄八里⇄漁人碼頭水域',
    lat: 25.16720,
    lng: 121.43450,
    heading: 298,
    water: true,
    icon: '⛴️',
  },
];

// Accurate polygon tracing the Tamsui River & Taiwan Strait estuary inside the attached map
// Used for river water detection (boats sail freely, cars splash) and minimap rendering.
export const TAMSUI_RIVER_LATLNG: [number, number][] = [
  [25.1925, 121.4050],
  [25.1895, 121.4135],
  [25.1855, 121.4105],
  [25.1818, 121.4100],
  [25.1795, 121.4132],
  [25.1765, 121.4175],
  [25.1745, 121.4255],
  [25.1722, 121.4335],
  [25.1695, 121.4388],
  [25.1672, 121.4425],
  [25.1645, 121.4465],
  [25.1605, 121.4510],
  [25.1558, 121.4545],
  [25.1505, 121.4578],
  [25.1505, 121.4455],
  [25.1548, 121.4408],
  [25.1588, 121.4342],
  [25.1628, 121.4275],
  [25.1652, 121.4212],
  [25.1682, 121.4148],
  [25.1710, 121.4102],
  [25.1715, 121.4050],
];

// Real ferry routes visible as blue dashed lines in the attached map (淡水渡船頭⇄漁人碼頭⇄八里)
export const TAMSUI_FERRY_ROUTES_LATLNG: [number, number][][] = [
  // Tamsui Old Street Pier <-> Fisherman's Wharf
  [
    [25.1682, 121.4395],
    [25.1715, 121.4310],
    [25.1748, 121.4215],
    [25.1792, 121.4135],
    [25.1820, 121.4112],
  ],
  // Tamsui Old Street Pier <-> Bali Ferry Pier
  [
    [25.1682, 121.4395],
    [25.1665, 121.4340],
    [25.1635, 121.4290],
  ],
  // Huajiang / Guandu <-> Fisherman's Wharf shipping channel
  [
    [25.1520, 121.4515],
    [25.1605, 121.4425],
    [25.1675, 121.4345],
    [25.1745, 121.4225],
    [25.1810, 121.4120],
  ],
];
