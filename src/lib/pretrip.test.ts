import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { AppDB } from '../db/db';
import { exportBackup, inspectBackup } from './backup';
import { saveChild } from './child';
import { addCompletion } from './completions';
import { backupAge, compareBackup, expectedBackupCounts, readLocalCounts } from './pretrip';
import { createVisit } from './visits';
import { kidsIntro } from '../pages/VisitKidsPage';

let n = 0;
const dbs: AppDB[] = [];
function device(): AppDB {
  const d = new AppDB(`pretrip-test-${++n}`);
  dbs.push(d);
  return d;
}
afterEach(async () => {
  for (const d of dbs.splice(0)) await d.delete();
});
const jpeg = (s: string) => new Blob([s], { type: 'image/jpeg' });

describe('pretrip', () => {
  it('backupAge', () => {
    const now = Date.UTC(2026, 11, 25);
    expect(backupAge(null, now)).toEqual({ state: 'never' });
    expect(backupAge(now - 3 * 86400_000, now)).toEqual({ state: 'ok', days: 3 });
    expect(backupAge(now - 15 * 86400_000, now)).toEqual({ state: 'overdue', days: 15 });
  });

  it('kidsIntro', () => {
    expect(kidsIntro(3, 5)).toBe('你這次學會了 3 個新職業');
    expect(kidsIntro(0, 2)).toBe('你這次完成了 2 個職業');
  });

  it('counts pending photos and cloud-only photos; export verification matches', async () => {
    const d = device();
    await saveChild({ name: '示範', birthday: '2022-06-15' }, d);
    const v = await createVisit({ visitDate: '2026-12-20' }, d);
    await addCompletion({ jobId: 'job-vet', visitId: v.id, photo: { full: jpeg('f'), thumb: jpeg('t') } }, d);
    await new Promise((r) => setTimeout(r, 20));
    // 一張只在雲端、無原圖的照片
    await d.blobs.put({ id: 'cloud1', kind: 'photo', mime: 'image/jpeg', createdAt: 1, remotePath: 'x/cloud1.jpg', uploaded: true });

    const c = await readLocalCounts(d);
    expect(c.cloudOnly).toBe(1);

    const expected = await expectedBackupCounts(d);
    const { blob } = await exportBackup({}, d);
    const ver = compareBackup(expected, await inspectBackup(blob));
    expect(ver.ok).toBe(true);
    expect(ver.actual.photos).toBe(expected.photos);

    const bad = compareBackup({ ...expected, completions: expected.completions + 1 }, await inspectBackup(blob));
    expect(bad.ok).toBe(false);
  });
});
