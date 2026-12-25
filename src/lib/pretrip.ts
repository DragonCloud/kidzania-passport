import { db, type AppDB } from '../db/db';
import type { ImportSummary } from './backup';

/**
 * 出發前檢查：全部是唯讀計算，不寫入任何資料、不連雲端。
 */

export const BACKUP_REMIND_DAYS = 14;

export interface LocalCounts {
  /** 待送筆數（outbox） */
  outbox: number;
  /** 尚未上傳的照片（沿用同步引擎 countPendingPhotos 的條件） */
  pendingPhotos: number;
  /** 只在雲端、原圖尚未下載到這支手機的照片（備份會略過） */
  cloudOnly: number;
}

export async function readLocalCounts(d: AppDB = db): Promise<LocalCounts> {
  const entries = await d.outbox.toArray();
  const ids = entries.filter((e) => e.tbl === 'blobs' && e.op === 'put').map((e) => e.rowId);
  const blobs = ids.length ? await d.blobs.bulkGet(ids) : [];
  return {
    outbox: entries.length,
    pendingPhotos: blobs.filter((b) => b && !b.uploaded && b.data && b.kind !== 'official-map').length,
    cloudOnly: await d.blobs
      .where('kind')
      .equals('photo')
      .filter((b) => !b.data)
      .count(),
  };
}

export type BackupAge = { state: 'never' } | { state: 'ok' | 'overdue'; days: number };

export function backupAge(lastBackupAt: number | null, now = Date.now()): BackupAge {
  if (lastBackupAt === null) return { state: 'never' };
  const days = Math.max(0, Math.floor((now - lastBackupAt) / 86400_000));
  return { state: now - lastBackupAt > BACKUP_REMIND_DAYS * 86400_000 ? 'overdue' : 'ok', days };
}

export type OfflineState = 'ready' | 'not-ready' | 'unknown';

/** 離線是否可用：正式版看 service worker 是否已控制頁面或 Cache Storage 已有預快取；開發模式無法確認 */
export async function detectOffline(): Promise<OfflineState> {
  if (import.meta.env.DEV) return 'unknown';
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return 'unknown';
  if (navigator.serviceWorker.controller) return 'ready';
  try {
    if (typeof caches !== 'undefined') {
      const keys = await caches.keys();
      if (keys.some((k) => k.includes('precache'))) return 'ready';
    }
    return 'not-ready';
  } catch {
    return 'unknown';
  }
}

/** 匯出當下，本機「應該」進入備份的筆數 */
export interface BackupExpectation {
  visits: number;
  completions: number;
  ledger: number;
  photos: number;
}

export async function expectedBackupCounts(d: AppDB = db): Promise<BackupExpectation> {
  const [visits, completions, ledger, photos] = await Promise.all([
    d.visits.count(),
    d.completions.count(),
    d.ledger.count(),
    // 有原圖的照片；官方地圖與尚未下載的雲端照片不算
    d.blobs
      .where('kind')
      .equals('photo')
      .filter((b) => !!b.data)
      .count(),
  ]);
  return { visits, completions, ledger, photos };
}

export interface BackupVerification {
  ok: boolean;
  expected: BackupExpectation;
  actual: Pick<ImportSummary, 'visits' | 'completions' | 'ledger' | 'photos'>;
}

export function compareBackup(expected: BackupExpectation, actual: BackupVerification['actual']): BackupVerification {
  const ok =
    expected.visits === actual.visits &&
    expected.completions === actual.completions &&
    expected.ledger === actual.ledger &&
    expected.photos === actual.photos;
  return {
    ok,
    expected,
    actual: { visits: actual.visits, completions: actual.completions, ledger: actual.ledger, photos: actual.photos },
  };
}
