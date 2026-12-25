import { MAP_FRAMES, OFFICIAL_CROP_FRAMES } from '../../config/defaults';
import type { Floor } from '../../types/models';

/**
 * 自繪平面示意圖的場館配置（我們自己畫的方正外框，不含任何官方圖檔）。
 *
 * 作圖時以「官方裁切圖寬 2000 單位」為參考尺度（design units，簡稱 D），
 * 僅用來量位置與比例；實際繪製、測試一律換算成相對 MAP_FRAMES 的 0–1 座標，
 * 與 jobs/facilities 的 x,y 同一座標系。
 * 1F 圖釘座標已對回官方圖上各館編號的位置，外框貼齊官方建築並包住圖釘。
 */
export const DESIGN_W = 2000;

/** design units → 相對 MAP_FRAMES 的 0–1 座標（toOfficialCoord 的反運算） */
export function designToFrame(floor: Floor, dx: number, dy: number): { x: number; y: number } {
  const [ml, mt, mr, mb] = MAP_FRAMES[floor];
  const [cl, ct, cr] = OFFICIAL_CROP_FRAMES[floor];
  const s = (cr - cl) / DESIGN_W; // 每個 D 對應的頁面像素
  return { x: (cl + dx * s - ml) / (mr - ml), y: (ct + dy * s - mt) / (mb - mt) };
}

export type BoxKind = 'job' | 'fac' | 'kids' | 'service' | 'plain';
export type LabelAt = 'tl' | 'tr' | 'bl' | 'br';

export interface Box {
  id: string;
  /** 外框內的編號／字母；空字串＝不寫 */
  text: string;
  /** 簡稱，放不下就不畫 */
  name?: string;
  kind: BoxKind;
  /** [x1, y1, x2, y2]，design units */
  r: readonly [number, number, number, number];
  /** 應落在此外框內的圖釘：job:<mapNo> 或設施 id */
  pins?: string[];
  at?: LabelAt;
}

const job = (n: number | string, r: Box['r'], extra: Partial<Box> = {}): Box => ({
  id: `job-${n}`,
  text: String(n),
  kind: 'job',
  r,
  pins: [`job:${n}`],
  ...extra,
});
const fac = (letter: string, floor: 1 | 2, r: Box['r'], name: string, extra: Partial<Box> = {}): Box => ({
  id: `fac-${letter}`,
  text: letter,
  name,
  kind: 'fac',
  r,
  pins: [`fac-${floor}f-${letter.toLowerCase()}`],
  ...extra,
});
const kid = (letter: string, r: Box['r'], name: string): Box => fac(letter, 1, r, name, { kind: 'kids' });
const svc = (id: string, r: Box['r'], name: string, pins: string[] = []): Box => ({ id, text: '', name, kind: 'service', r, pins });
const plain = (id: string, r: Box['r']): Box => ({ id, text: '', kind: 'plain', r });

export interface Rect {
  r: readonly [number, number, number, number];
}
export interface FloorLayout {
  /** 地面（可走區域）多邊形，design units；evenodd，可含挖空 */
  floor: string;
  /** 街道（車道）外框與其中的街區島 */
  road?: { outer: Rect['r']; radius: number; islands: Rect['r'][] };
  /** 廣場、座位區等色塊 */
  zones: { r: readonly [number, number, number, number] | number[]; tone: 'plaza' | 'kids' | 'food'; label?: string; poly?: boolean; labelAt?: [number, number] }[];
  boxes: Box[];
  /** 斑馬線：[中心x, 中心y, 方向] */
  crosswalks?: [number, number, 'h' | 'v'][];
  /** 圓形廣場（羅盤） */
  compass?: { cx: number; cy: number; r: number; label: string };
  /** 樓梯／電梯小圖示 */
  stairs?: { r: Box['r']; text: string }[];
  /** 入口／出口 */
  gates?: { x: number; y: number; toY: number; text: string; dir: 'up' | 'down' }[];
}

const L1: FloorLayout = {
  floor: 'M75,0 H1995 V905 H170 V540 H75 Z',
  road: {
    outer: [835, 250, 1822, 630],
    radius: 80,
    islands: [
      [880, 292, 1232, 588],
      [1278, 292, 1775, 588],
    ],
  },
  zones: [
    { r: [345, 215, 832, 625], tone: 'plaza' },
    { r: [1848, 335, 1992, 335, 1992, 850, 1700, 850, 1700, 660, 1848, 660], tone: 'kids', poly: true, label: '幼兒區', labelAt: [1850, 838] },
  ],
  crosswalks: [
    [1180, 270, 'h'], [1320, 270, 'h'], [1730, 270, 'h'],
    [858, 330, 'v'], [858, 525, 'v'], [1798, 330, 'v'], [1798, 525, 'v'],
    [945, 608, 'h'], [1180, 608, 'h'], [1320, 608, 'h'],
  ],
  compass: { cx: 530, cy: 440, r: 62, label: '中央廣場' },
  gates: [
    { x: 1280, y: -150, toY: 8, text: '入口', dir: 'down' },
    { x: 880, y: 225, toY: 262, text: '出口', dir: 'up' },
  ],
  boxes: [
    // 北側（上排）
    fac('L', 1, [80, 85, 158, 240], '', { at: 'br' }),
    fac('M', 1, [158, 60, 330, 135], '燒肉丼飯'),
    job(13, [158, 135, 232, 245]),
    plain('p-n1', [232, 135, 330, 215]),
    job(14, [385, 40, 484, 215]),
    job(15, [484, 40, 570, 215], { pins: ['job:15', 'fac-1f-atm-bank'] }),
    fac('N', 1, [570, 45, 815, 125], '咖啡廳'),
    plain('p-n2', [570, 125, 645, 215]),
    job(16, [645, 125, 730, 245]),
    job(18, [730, 125, 812, 250]),
    job(17, [645, 250, 730, 390]),
    plain('p-n3', [730, 250, 812, 390]),
    fac('O', 1, [815, 40, 862, 205], '出境局'),
    fac('P', 1, [862, 40, 912, 190], ''),
    fac('Q', 1, [912, 40, 965, 190], ''),
    fac('R', 1, [968, 55, 1160, 205], '禮品'),
    fac('A', 1, [1162, 55, 1337, 205], '報到櫃台'),
    job(1, [1340, 55, 1435, 210]),
    fac('B', 1, [1437, 55, 1480, 210], ''),
    plain('p-n4', [1480, 60, 1553, 210]),
    svc('wc-n', [1553, 60, 1698, 210], '廁所'),
    svc('wc-e', [1780, 60, 1990, 125], '廁所', ['fac-1f-restroom-east']),
    plain('fire', [1840, 125, 1990, 290]),
    plain('baby', [1840, 290, 1990, 335]),
    // 左側
    job(12, [230, 420, 340, 510]),
    job(11, [230, 510, 340, 600]),
    job(10, [230, 600, 340, 770]),
    fac('K', 1, [105, 280, 365, 415], '劇院'),
    fac('J', 1, [450, 630, 620, 800], '餐廳'),
    job(9, [295, 775, 445, 880]),
    svc('wc-w', [170, 770, 295, 880], '廁所・醫療', ['fac-1f-restroom-west', 'fac-1f-clinic-west', 'fac-1f-aed-west']),
    // 中央南側
    fac('I', 1, [660, 455, 760, 560], ''),
    fac('H', 1, [760, 455, 835, 560], ''),
    job(8, [660, 575, 795, 800]),
    job(7, [795, 575, 985, 800]),
    job(6, [1010, 630, 1220, 835]),
    job(5, [1225, 700, 1365, 795]),
    job(4, [1380, 630, 1455, 810]),
    job(3, [1455, 630, 1547, 810]),
    job(2, [1547, 630, 1695, 810]),
    // 西街區
    { id: 'job-19-20', text: '19・20', kind: 'job', r: [900, 305, 1055, 550], pins: ['job:19', 'job:20'] },
    job(23, [1060, 305, 1220, 385]),
    job(21, [1058, 390, 1137, 560]),
    job(22, [1137, 390, 1220, 560]),
    // 東街區
    fac('S', 1, [1285, 295, 1378, 358], ''),
    job(24, [1378, 295, 1435, 358]),
    job(25, [1435, 295, 1500, 358]),
    job(26, [1500, 295, 1565, 358]),
    plain('p-amb', [1565, 295, 1680, 358]),
    fac('T', 1, [1680, 295, 1755, 430], ''),
    plain('p-e1', [1680, 435, 1755, 555]),
    job(29, [1285, 375, 1408, 555]),
    job(28, [1408, 375, 1470, 555]),
    plain('p-e2', [1470, 375, 1527, 555]),
    job(27, [1527, 375, 1675, 555]),
    // 幼兒區
    kid('C', [1850, 345, 1990, 470], '星光舞台'),
    kid('D', [1880, 480, 1990, 598], ''),
    kid('E', [1850, 600, 1925, 690], ''),
    kid('F', [1780, 665, 1850, 765], ''),
    kid('G', [1706, 700, 1780, 800], ''),
  ],
};

const L2: FloorLayout = {
  // 走道（含挖空的中庭）；evenodd
  floor:
    'M220,45 H1765 V262 H1705 V665 H1010 V262 H220 Z ' + // 外輪廓
    'M1085,262 H1560 V350 H1085 Z', // 中庭挖空
  zones: [{ r: [1435, 385, 1560, 480], tone: 'food', label: '座位區', labelAt: [1497, 470] }],
  boxes: [
    fac('X', 2, [263, 50, 555, 200], '節奏派對館'),
    job(39, [615, 50, 748, 200]),
    job(38, [805, 50, 980, 200]),
    job(37, [980, 50, 1085, 200]),
    job(30, [1085, 50, 1355, 200]),
    job(31, [1355, 80, 1480, 200]),
    plain('p-n1', [1480, 95, 1625, 205]),
    fac('U', 2, [1690, 120, 1765, 262], ''),
    svc('wc-2f', [660, -15, 895, 48], '廁所', ['fac-2f-restroom-39']),
    fac('W', 2, [460, 250, 720, 410], '社區中心'),
    job(35, [858, 350, 1010, 432]),
    job(34, [858, 435, 1010, 640]),
    job(36, [1075, 350, 1350, 505]),
    job(33, [1075, 505, 1270, 665]),
    plain('p-s1', [1270, 570, 1345, 650]),
    fac('V', 2, [1350, 540, 1475, 665], '披薩店'),
    job(32, [1475, 540, 1625, 665], { at: 'tr' }),
  ],
  stairs: [
    { r: [178, 135, 220, 215], text: '梯' },
    { r: [1015, 565, 1070, 625], text: '梯' },
    { r: [1708, 470, 1752, 560], text: '梯' },
    { r: [558, 52, 610, 112], text: '電梯' },
    { r: [1620, 70, 1675, 175], text: '電梯' },
  ],
};

export const FLOOR_LAYOUT: Record<Floor, FloorLayout> = { 1: L1, 2: L2 };
