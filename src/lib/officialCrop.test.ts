import { describe, expect, it } from 'vitest';
import { MAP_FRAMES, OFFICIAL_CROP_FRAMES, officialCropFraction, toOfficialCoord } from '../config/defaults';
import { FACILITIES, pinsForFloor } from './jobs';
import { classifyOfficialImage } from './officialMap';
import type { Floor } from '../types/models';

const FLOORS: Floor[] = [1, 2];

describe('官方裁切圖座標換算', () => {
  it('舊取景框四角對應到頁面像素再換成裁切框座標', () => {
    // 1F 舊框 [80,220,2680,1760]；新框 [70,500,2680,1638]
    const tl = toOfficialCoord(1, 0, 0);
    expect(tl.x).toBeCloseTo((80 - 70) / 2610, 6);
    expect(tl.y).toBeCloseTo((220 - 500) / 1138, 6);
    const br = toOfficialCoord(1, 1, 1);
    expect(br.x).toBeCloseTo(1, 6);
    expect(br.y).toBeCloseTo((1760 - 500) / 1138, 6);
    // 2F 舊框 [120,260,3380,1920]；新框 [90,700,3380,1780]
    const c = toOfficialCoord(2, 0.5, 0.5);
    expect(c.x).toBeCloseTo((120 + 0.5 * 3260 - 90) / 3290, 6);
    expect(c.y).toBeCloseTo((260 + 0.5 * 1660 - 700) / 1080, 6);
  });

  it('換算後的頁面位置不變（以公式反推）', () => {
    for (const floor of FLOORS) {
      const [ol, ot, or, ob] = MAP_FRAMES[floor];
      const [cl, ct, cr, cb] = OFFICIAL_CROP_FRAMES[floor];
      for (const [x, y] of [[0.2, 0.3], [0.77, 0.61]] as const) {
        const o = toOfficialCoord(floor, x, y);
        expect(cl + o.x * (cr - cl)).toBeCloseTo(ol + x * (or - ol), 6);
        expect(ct + o.y * (cb - ct)).toBeCloseTo(ot + y * (ob - ot), 6);
      }
    }
  });

  it('不改動 jobs/facilities 的 x,y，且有圖釘落在裁切框內', () => {
    for (const floor of FLOORS) {
      const pins = pinsForFloor(floor);
      const before = pins.map((p) => [p.x, p.y]);
      const inside = pins.filter((p) => {
        const o = toOfficialCoord(floor, p.x, p.y);
        return o.x >= 0 && o.x <= 1 && o.y >= 0 && o.y <= 1;
      });
      expect(inside.length).toBeGreaterThan(pins.length * 0.8);
      expect(pinsForFloor(floor).map((p) => [p.x, p.y])).toEqual(before);
    }
    expect(FACILITIES.every((f) => f.x >= 0 && f.x <= 1 && f.y >= 0 && f.y <= 1)).toBe(true);
  });

  it('整頁圖與裁切圖顯示同一個範圍', () => {
    const f = officialCropFraction(1);
    expect(f.left).toBeCloseTo(70 / 3509, 8);
    expect(f.top).toBeCloseTo(500 / 2481, 8);
    expect(f.width).toBeCloseTo(2610 / 3509, 8);
    expect(f.height).toBeCloseTo(1138 / 2481, 8);
  });
});

describe('官方圖種類判斷', () => {
  it('正確的裁切圖不會被當成對不準', () => {
    expect(classifyOfficialImage(1, 2610, 1138)).toBe('crop');
    expect(classifyOfficialImage(2, 3290, 1080)).toBe('crop');
    expect(classifyOfficialImage(1, 1305, 569)).toBe('crop'); // 縮小後仍同比例
  });
  it('整頁圖仍可用', () => {
    expect(classifyOfficialImage(1, 3509, 2481)).toBe('page');
    expect(classifyOfficialImage(2, 1755, 1241)).toBe('page');
  });
  it('其他比例（手機截圖、裁切圖放錯樓層）才警告', () => {
    expect(classifyOfficialImage(1, 1170, 2532)).toBe('unknown');
    expect(classifyOfficialImage(1, 3290, 1080)).toBe('unknown');
    expect(classifyOfficialImage(1, 0, 0)).toBe('unknown');
  });
});
