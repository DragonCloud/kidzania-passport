import { db, newId, type AppDB } from '../db/db';
import { officialCropSize } from '../config/defaults';
import type { Floor } from '../types/models';
import { getSetting, setSetting } from './settings';

const KEY = { 1: 'officialMap1F', 2: 'officialMap2F' } as const;

/**
 * 使用者自行載入的官方地圖（只存這支手機的 IndexedDB，不在網站、不在 repo）。
 * 可載入「已裁好的官方圖」（範圍＝OFFICIAL_CROP_FRAMES）或舊的「PDF 整頁」圖，兩者都能對準圖釘。
 */
export async function saveOfficialMap(floor: Floor, image: Blob, d: AppDB = db): Promise<string> {
  const id = newId();
  await d.transaction('rw', d.blobs, d.settings, async () => {
    const old = await getSetting(KEY[floor], d);
    if (old) await d.blobs.delete(old);
    await d.blobs.add({ id, kind: 'official-map', mime: image.type || 'image/jpeg', data: image, createdAt: Date.now() });
    await setSetting(KEY[floor], id, d);
  });
  return id;
}

export async function removeOfficialMap(floor: Floor, d: AppDB = db): Promise<void> {
  await d.transaction('rw', d.blobs, d.settings, async () => {
    const old = await getSetting(KEY[floor], d);
    if (old) await d.blobs.delete(old);
    await setSetting(KEY[floor], null, d);
  });
}

/** 圖片長寬比與官方整頁（3509×2481 ≈ 1.414）差太多時提醒 */
export function looksLikeFullPage(width: number, height: number): boolean {
  const r = Math.max(width, height) / Math.min(width, height);
  return Math.abs(r - 3509 / 2481) < 0.06;
}

export type OfficialImageKind = 'crop' | 'page' | 'unknown';

/** 依長寬比判斷載入的是裁切圖、整頁圖，或都不像 */
export function classifyOfficialImage(floor: Floor, width: number, height: number): OfficialImageKind {
  if (!width || !height) return 'unknown';
  const r = width / height;
  const { width: cw, height: ch } = officialCropSize(floor);
  if (Math.abs(r / (cw / ch) - 1) < 0.03) return 'crop';
  if (Math.abs(r / (3509 / 2481) - 1) < 0.03) return 'page';
  return 'unknown';
}
