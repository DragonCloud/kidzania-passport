import type { ChildProfile, Floor } from '../types/models';

/**
 * 注意：此 repo 是公開的。這裡不可寫入孩子的姓名、生日或任何個資，
 * 一律在首次開啟時由使用者輸入，只存在該裝置的 IndexedDB。
 */
export const EMPTY_CHILD: ChildProfile = { id: 'kid', name: '', birthday: null };

/** 官網「起始資金」：每次入園每位孩子 50 kidZos */
export const STARTING_KIDZOS = 50;

export const OFFICIAL_SITE = 'https://taipei.kidzania.com/tw-zh';

/**
 * 官方城市地圖 PDF 以 300 dpi 渲染（3509×2481 px）時的各樓層取景框 [left, top, right, bottom]。
 * jobs/facilities 的 x,y 皆是相對此框的 0–1 座標。
 * 本機載入官方圖時，用這個框裁切；自繪簡圖的 viewBox 也維持相同長寬比。
 */
export const OFFICIAL_PAGE_PX = { width: 3509, height: 2481 } as const;

export const MAP_FRAMES: Record<Floor, readonly [number, number, number, number]> = {
  1: [80, 220, 2680, 1760],
  2: [120, 260, 3380, 1920],
};

export function frameSize(floor: Floor): { width: number; height: number } {
  const [l, t, r, b] = MAP_FRAMES[floor];
  return { width: r - l, height: b - t };
}

/** 取景框在整頁中的比例位置（0–1），供裁切使用者上傳的官方圖 */
export function frameFraction(floor: Floor): { left: number; top: number; width: number; height: number } {
  const [l, t, r, b] = MAP_FRAMES[floor];
  const { width: W, height: H } = OFFICIAL_PAGE_PX;
  return { left: l / W, top: t / H, width: (r - l) / W, height: (b - t) / H };
}

/**
 * 顯示「官方圖」時使用的較緊取景框（同為 300 dpi 整頁像素）。
 * 已裁好的官方圖（1F 2610×1138、2F 3290×1080）就是這個框的內容；
 * 載入整頁圖時也裁成這個框，兩種圖看到的範圍一致。
 * 自繪示意圖仍使用 MAP_FRAMES，jobs/facilities 的 x,y 不變。
 */
export const OFFICIAL_CROP_FRAMES: Record<Floor, readonly [number, number, number, number]> = {
  1: [70, 500, 2680, 1638],
  2: [90, 700, 3380, 1780],
};

export function officialCropSize(floor: Floor): { width: number; height: number } {
  const [l, t, r, b] = OFFICIAL_CROP_FRAMES[floor];
  return { width: r - l, height: b - t };
}

/** 官方圖取景框在整頁中的比例位置（0–1） */
export function officialCropFraction(floor: Floor): { left: number; top: number; width: number; height: number } {
  const [l, t, r, b] = OFFICIAL_CROP_FRAMES[floor];
  const { width: W, height: H } = OFFICIAL_PAGE_PX;
  return { left: l / W, top: t / H, width: (r - l) / W, height: (b - t) / H };
}

/** 把相對舊取景框（MAP_FRAMES）的 0–1 座標，換算成相對官方裁切框的 0–1 座標（可能超出 0–1） */
export function toOfficialCoord(floor: Floor, x: number, y: number): { x: number; y: number } {
  const [ol, ot, or, ob] = MAP_FRAMES[floor];
  const [cl, ct, cr, cb] = OFFICIAL_CROP_FRAMES[floor];
  const pageX = ol + x * (or - ol);
  const pageY = ot + y * (ob - ot);
  return { x: (pageX - cl) / (cr - cl), y: (pageY - ct) / (cb - ct) };
}
