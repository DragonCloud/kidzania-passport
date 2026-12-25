import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { AppDB } from '../db/db';
import type { Completion } from '../types/models';
import { JOBS, jobById } from './jobs';
import {
  addJob,
  ageOnBasis,
  autoArrange,
  basisDate,
  clearDone,
  doneJobIds,
  emptyPlan,
  moveJob,
  orderedItems,
  orderMap,
  removeJob,
  sanitizePlan,
  setFloorFirst,
  setVisitDate,
  summarize,
  unlockDate,
  type TripPlan,
} from './tripPlan';
import { updateTripPlan } from './tripPlanStore';

// 虛構生日（不是真實孩子）
const BDAY = '2022-06-15';
const ids = (p: TripPlan) => orderedItems(p).map((it) => it.jobId);
const make = (jobIds: string[], patch: Partial<TripPlan> = {}): TripPlan => ({
  ...emptyPlan(),
  items: jobIds.map((jobId, i) => ({ jobId, addedAt: 100 + i })),
  ...patch,
});
const comp = (jobId: string, completedAt: number): Completion => ({ id: `${jobId}-${completedAt}`, jobId, completedAt });

describe('unlockDate', () => {
  it('生日 + minAge 年', () => {
    expect(unlockDate(BDAY, 5)).toBe('2027-06-15');
    expect(unlockDate(BDAY, 7)).toBe('2029-06-15');
  });
  it('2/29 生日在平年算 3/1，閏年維持 2/29', () => {
    expect(unlockDate('2020-02-29', 5)).toBe('2025-03-01');
    expect(unlockDate('2020-02-29', 4)).toBe('2024-02-29');
  });
  it('格式錯誤回 null', () => {
    expect(unlockDate('2022-13-40', 5)).toBeNull();
  });
});

describe('年齡基準日', () => {
  it('有預計入園日用入園日，沒填用今天', () => {
    expect(basisDate({ visitDate: '2027-07-01' }, '2026-12-25')).toBe('2027-07-01');
    expect(basisDate({ visitDate: null }, '2026-12-25')).toBe('2026-12-25');
    expect(basisDate(null, '2026-12-25')).toBe('2026-12-25');
  });
  it('同一份清單：今天 4 歲、入園日 5 歲', () => {
    expect(ageOnBasis(BDAY, '2027-06-14')).toBe(4);
    expect(ageOnBasis(BDAY, '2027-06-15')).toBe(5);
    expect(ageOnBasis(null, '2027-06-15')).toBeNull();
  });
});

describe('sanitizePlan', () => {
  it('丟掉不存在的職業與重複項，壞欄位用預設', () => {
    const p = sanitizePlan({
      v: 1,
      visitDate: 'abc',
      floorFirst: 9,
      items: [{ jobId: 'job-vet', addedAt: 1 }, { jobId: 'job-vet', addedAt: 2 }, { jobId: 'nope', addedAt: 3 }, null, { addedAt: 4 }],
    })!;
    expect(p.items).toEqual([{ jobId: 'job-vet', addedAt: 1 }]);
    expect(p.visitDate).toBeNull();
    expect(p.floorFirst).toBe(1);
  });
  it('不是計畫回 null', () => {
    expect(sanitizePlan(null)).toBeNull();
    expect(sanitizePlan({ v: 2 })).toBeNull();
    expect(sanitizePlan('x')).toBeNull();
  });
});

describe('順序', () => {
  it('依樓層分組，先走的樓層在前；連號', () => {
    const p = make(['job-pilot', 'job-surgeon', 'job-paramedic']);
    expect(jobById('job-pilot')!.floor).toBe(2);
    expect(jobById('job-surgeon')!.floor).toBe(1);
    expect(ids(p)).toEqual(['job-surgeon', 'job-paramedic', 'job-pilot']);
    expect(ids(setFloorFirst(p, 2))[0]).toBe('job-pilot');
    expect([...orderMap(p).values()]).toEqual([1, 2, 3]);
  });
  it('加入：自動順序時依官方編號插入，重複加入不變', () => {
    let p = emptyPlan();
    for (const id of ['job-paramedic', 'job-surgeon']) p = addJob(p, id, 1);
    expect(jobById('job-surgeon')!.mapNo!).toBeLessThanOrEqual(jobById('job-paramedic')!.mapNo!);
    expect(ids(p)).toEqual(['job-surgeon', 'job-paramedic']);
    expect(addJob(p, 'job-surgeon')).toBe(p);
  });
  it('手動排過後新增加到該樓層最後', () => {
    let p = make(['job-surgeon', 'job-paramedic']);
    p = moveJob(p, 'job-surgeon', 1);
    expect(ids(p)).toEqual(['job-paramedic', 'job-surgeon']);
    p = addJob(p, 'job-esports', 5);
    const f = jobById('job-esports')!.floor;
    expect(ids(p).filter((i) => jobById(i)!.floor === f).at(-1)).toBe('job-esports');
  });
  it('上移／下移只在同樓層內，邊界不動', () => {
    const p = make(['job-surgeon', 'job-paramedic', 'job-pilot']);
    expect(moveJob(p, 'job-surgeon', -1)).toBe(p);
    expect(moveJob(p, 'job-paramedic', 1)).toBe(p); // 下一個在 2F，不跨樓層
    expect(moveJob(p, 'job-pilot', -1)).toBe(p);
    expect(ids(moveJob(p, 'job-paramedic', -1))).toEqual(['job-paramedic', 'job-surgeon', 'job-pilot']);
  });
  it('自動整理：樓層分組、組內依官方編號', () => {
    const p = make(['job-pilot', 'job-cabin-crew', 'job-paramedic', 'job-surgeon'], { floorFirst: 2 });
    const arranged = autoArrange(p);
    const list = ids(arranged).map((i) => jobById(i)!);
    expect(list.map((j) => j.floor)).toEqual([2, 2, 1, 1]);
    expect(list[0]!.mapNo!).toBeLessThanOrEqual(list[1]!.mapNo!);
    expect(list[2]!.mapNo!).toBeLessThanOrEqual(list[3]!.mapNo!);
  });
  it('移出', () => {
    expect(ids(removeJob(make(['job-surgeon', 'job-pilot']), 'job-surgeon'))).toEqual(['job-pilot']);
  });
  it('預計入園日設定與清除', () => {
    expect(setVisitDate(emptyPlan(), '2027-07-01').visitDate).toBe('2027-07-01');
    expect(setVisitDate(emptyPlan(), 'bad').visitDate).toBeNull();
    expect(setVisitDate(setVisitDate(emptyPlan(), '2027-07-01'), null).visitDate).toBeNull();
  });
});

describe('已完成由 completions 推導', () => {
  it('加入之後的完成才算；之前的不算', () => {
    const p = make(['job-surgeon', 'job-pilot']); // addedAt 100, 101
    const done = doneJobIds(p, [comp('job-surgeon', 99), comp('job-pilot', 101), comp('job-vet', 500)]);
    expect([...done]).toEqual(['job-pilot']);
    expect(ids(clearDone(p, done))).toEqual(['job-surgeon']);
  });
});

describe('summarize：空白不補', () => {
  it('披薩師傅（3 歲、待確認、時長空白）與大學（年齡與時長空白、待確認）', () => {
    const pizza = jobById('job-pizza-chef')!;
    const uni = jobById('job-kzu-university')!;
    expect(pizza.minAge).toBe(3);
    expect(pizza.flag).toBe('待確認');
    expect(uni.minAge).toBeNull();
    expect(uni.flag).toBe('待確認');
    const p = make(['job-pizza-chef', 'job-kzu-university']);
    const s = summarize(orderedItems(p), 4, new Set());
    expect(s.pending).toBe(2);
    expect(s.blocked).toBe(0);
    expect(s.minutesUnknown).toBe([pizza, uni].filter((j) => j.durationMin === null).length);
    expect(s.minutes).toBe([pizza, uni].reduce((n, j) => n + (j.durationMin ?? 0), 0));
  });
  it('年齡未到不計入預估；自費不算 kidZos 未公布', () => {
    const p = make(['job-esports', 'job-yakiniku', 'job-surgeon']);
    const s = summarize(orderedItems(p), 4, new Set(['job-surgeon']));
    const blockedCount = ['job-esports', 'job-yakiniku', 'job-surgeon'].filter((i) => jobById(i)!.minAge! > 4).length;
    expect(s.blocked).toBe(blockedCount);
    expect(s.done).toBe(1);
    const countedNtd = ['job-yakiniku'].filter((i) => jobById(i)!.minAge! <= 4).reduce((n, i) => n + (jobById(i)!.ntdFee ?? 0), 0);
    expect(s.ntd).toBe(countedNtd);
  });
  it('沒設定生日（age=null）全部計入', () => {
    const s = summarize(orderedItems(make(['job-esports'])), null, new Set());
    expect(s.blocked).toBe(0);
  });
  it('資料沒有被改動：披薩師傅、大學仍是 null 欄位', () => {
    expect(JOBS.find((j) => j.id === 'job-kzu-university')!.minAge).toBeNull();
  });
});

describe('updateTripPlan（本機 settings）', () => {
  it('只寫 settings.tripPlan，不碰其他資料表也不進 outbox', async () => {
    const d = new AppDB(`plan-test-${Math.random()}`);
    await updateTripPlan((p) => addJob(p, 'job-surgeon', 1), d);
    await updateTripPlan((p) => addJob(p, 'job-pilot', 2), d);
    const row = await d.settings.get('tripPlan');
    expect(sanitizePlan(row?.value)!.items.map((i) => i.jobId)).toEqual(['job-surgeon', 'job-pilot']);
    expect(await d.outbox.count()).toBe(0);
    expect(await d.completions.count()).toBe(0);
    expect(await d.ledger.count()).toBe(0);
    expect(await d.settings.count()).toBe(1);
  });
});
