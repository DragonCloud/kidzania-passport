import { describe, expect, it } from 'vitest';
import jobs from '../../data/jobs.json';
import facilities from '../../data/facilities.json';
import { FLOOR_LAYOUT, designToFrame } from './floorLayout';
import { OFFICIAL_CROP_FRAMES, MAP_FRAMES, toOfficialCoord } from '../../config/defaults';
import type { Floor } from '../../types/models';

const FLOORS: Floor[] = [1, 2];
type P = { floor: number; x: number; y: number };
const pinMap = new Map<string, P>();
for (const j of jobs as (P & { mapNo: number | null })[]) if (j.mapNo != null) pinMap.set(`job:${j.mapNo}`, j);
for (const f of facilities as (P & { id: string })[]) pinMap.set(f.id, f);

describe('重畫示意圖的場館外框', () => {
  it('design units 與官方裁切座標互為反運算', () => {
    for (const floor of FLOORS) {
      const f = designToFrame(floor, 700, 300);
      const o = toOfficialCoord(floor, f.x, f.y);
      expect(o.x).toBeCloseTo(700 / 2000, 6);
    }
  });

  for (const floor of FLOORS) {
    const L = FLOOR_LAYOUT[floor];
    it(`${floor}F：每個外框都包住它的圖釘`, () => {
      for (const b of L.boxes) {
        const a = designToFrame(floor, b.r[0], b.r[1]);
        const c = designToFrame(floor, b.r[2], b.r[3]);
        for (const id of b.pins ?? []) {
          const p = pinMap.get(id);
          expect(p, `${b.id} 的圖釘 ${id} 不存在`).toBeTruthy();
          expect(p!.floor).toBe(floor);
          const ok = p!.x >= a.x - 0.002 && p!.x <= c.x + 0.002 && p!.y >= a.y - 0.002 && p!.y <= c.y + 0.002;
          expect(ok, `${b.id} 沒包住 ${id} (${p!.x},${p!.y}) 外框 x ${a.x.toFixed(3)}–${c.x.toFixed(3)} y ${a.y.toFixed(3)}–${c.y.toFixed(3)}`).toBe(true);
        }
      }
    });

    it(`${floor}F：每個職業編號與設施字母都有外框`, () => {
      const covered = new Set(L.boxes.flatMap((b) => b.pins ?? []));
      for (const [id, p] of pinMap) {
        if (p.floor !== floor || id === 'fac-1f-plaza') continue; // 中央廣場以圓形廣場表示
        expect(covered.has(id), `${id} 沒有外框`).toBe(true);
      }
    });

    it(`${floor}F：外框之間不重疊`, () => {
      const bs = L.boxes;
      for (let i = 0; i < bs.length; i++)
        for (let j = i + 1; j < bs.length; j++) {
          const a = bs[i]!.r;
          const b = bs[j]!.r;
          const overlap = Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1;
          expect(overlap, `${bs[i]!.id} 與 ${bs[j]!.id} 重疊`).toBe(false);
        }
    });
  }
});

/** 官方裁切圖（2000 單位寬）上各館編號／字母標籤的中心，人工量測 */
const OFFICIAL_LABELS_1F: Record<string, [number, number]> = {
  'job:1': [1387, 78], 'job:2': [1619, 667], 'job:3': [1498, 667], 'job:4': [1422, 667], 'job:5': [1278, 754],
  'job:6': [1043, 667], 'job:7': [825, 662], 'job:8': [695, 662], 'job:9': [369, 811], 'job:10': [283, 649],
  'job:11': [283, 553], 'job:12': [283, 459], 'job:13': [193, 151], 'job:14': [435, 73], 'job:15': [522, 73],
  'job:16': [686, 159], 'job:17': [686, 287], 'job:18': [774, 159], 'job:19': [970, 334], 'job:20': [970, 391],
  'job:21': [1098, 422], 'job:22': [1176, 422], 'job:23': [1135, 335], 'job:24': [1393, 335], 'job:25': [1465, 353],
  'job:26': [1528, 353], 'job:27': [1595, 408], 'job:28': [1435, 408], 'job:29': [1344, 408],
  'fac-1f-a': [1248, 85], 'fac-1f-b': [1456, 78], 'fac-1f-c': [1912, 433], 'fac-1f-d': [1920, 521], 'fac-1f-e': [1858, 637],
  'fac-1f-f': [1795, 687], 'fac-1f-g': [1717, 740], 'fac-1f-h': [773, 508], 'fac-1f-i': [696, 508], 'fac-1f-s': [1329, 335],
  'fac-1f-t': [1713, 394], 'fac-1f-r': [1073, 85],
  // 9 號館旁：廁所、醫療室、AED 圖示
  'fac-1f-restroom-west': [197, 810], 'fac-1f-clinic-west': [268, 810], 'fac-1f-aed-west': [268, 852],
};

describe('1F 圖釘對回官方圖標籤位置', () => {
  it('每個圖釘距官方標籤中心 ≤ 40 單位（官方圖疊圖模式也落在建築上）', () => {
    const [ml, mt, mr, mb] = MAP_FRAMES[1];
    const [cl, ct, cr] = OFFICIAL_CROP_FRAMES[1];
    const s = (cr - cl) / 2000;
    for (const [id, [lx, ly]] of Object.entries(OFFICIAL_LABELS_1F)) {
      const p = pinMap.get(id)!;
      expect(p, id).toBeTruthy();
      const dx = (ml + p.x * (mr - ml) - cl) / s;
      const dy = (mt + p.y * (mb - mt) - ct) / s;
      expect(Math.hypot(dx - lx, dy - ly), `${id} 偏離官方標籤 (${dx.toFixed(0)},${dy.toFixed(0)}) vs (${lx},${ly})`).toBeLessThanOrEqual(40);
    }
  });
});
