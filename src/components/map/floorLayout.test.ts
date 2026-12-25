import { describe, expect, it } from 'vitest';
import jobs from '../../data/jobs.json';
import facilities from '../../data/facilities.json';
import { FLOOR_LAYOUT, designToFrame } from './floorLayout';
import { toOfficialCoord } from '../../config/defaults';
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
