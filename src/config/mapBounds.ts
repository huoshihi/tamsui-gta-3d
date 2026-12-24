import { LandmarkPOI } from '../types';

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

// Exact OSM road-snapped landmarks covering the entire attached map!
export const TAMSUI_LANDMARKS: LandmarkPOI[] = [
  {
    id: 'old-street',
    name: '淡水老街・中正路',
    sub: '紅磚騎樓、台灣招牌與金色水岸',
    lat: 25.16941,
    lng: 121.44355,
    heading: 308,
    icon: '🏮',
  },
  {
    id: 'mrt-plaza',
    name: '淡水捷運站・中正東路',
    sub: '台2乙交通樞紐與市區大道',
    lat: 25.16829,
    lng: 121.44575,
    heading: 300,
    icon: '🚇',
  },
  {
    id: 'danjiang-bridge',
    name: '淡江大橋・沙崙端',
    sub: '175m 單塔斜張地標大橋橫跨淡水河口',
    lat: 25.17766,
    lng: 121.41831,
    heading: 196,
    icon: '🌉',
  },
  {
    id: 'fisherman-wharf',
    name: '淡水漁人碼頭・觀海路',
    sub: '白色情人橋與沙崙港灣夕陽',
    lat: 25.18310,
    lng: 121.41421,
    heading: 126,
    icon: '⛵',
  },
  {
    id: 'tamkang-univ',
    name: '淡江大學・水源街二段',
    sub: '淡江大富翁・山坡大學城街區',
    lat: 25.17439,
    lng: 121.45176,
    heading: 247,
    icon: '🎓',
  },
  {
    id: 'danxin-carrefour',
    name: '淡海新市鎮・萬家福淡新店',
    sub: '濱海路一段・高樓林立寬闊大道',
    lat: 25.18889,
    lng: 121.44633,
    heading: 269,
    icon: '🏙️',
  },
  {
    id: 'ganzhenlin',
    name: '竿蓁林・台2乙中正東路',
    sub: '往紅樹林與淡金路交會主幹道',
    lat: 25.15896,
    lng: 121.45640,
    heading: 332,
    icon: '🛣️',
  },
  {
    id: 'bali-waziwei',
    name: '八里挖子尾・忠孝路',
    sub: '淡水河左岸與觀音山腳海岸道路',
    lat: 25.16354,
    lng: 121.41244,
    heading: 323,
    icon: '🏖️',
  },
];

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
