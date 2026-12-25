import { describe, expect, it } from 'vitest';
import type { Completion, Visit } from '../types/models';
import { buildVisitReview, buildVisitRows, firstCompletionIds } from './visitReview';
import { dateStartMs } from './visits';

const visit = (id: string, date: string, createdAt = 0): Visit => ({ id, visitDate: date, startingKidzos: 50, createdAt });
const at = (date: string, h: number) => dateStartMs(date) + h * 3_600_000;
const comp = (id: string, jobId: string, ms: number, visitId?: string, extra: Partial<Completion> = {}): Completion => ({
  id,
  jobId,
  completedAt: ms,
  visitId,
  ...extra,
});

const V1 = visit('v1', '2026-11-20');
const V2 = visit('v2', '2026-12-05');
const V3 = visit('v3', '2026-12-20');

describe('visit review', () => {
  it('multiple visits: numbering, counts, cumulative', () => {
    const cs = [
      comp('a', 'j1', at('2026-11-20', 10), 'v1'),
      comp('b', 'j2', at('2026-11-20', 11), 'v1'),
      comp('c', 'j2', at('2026-12-05', 10), 'v2'),
      comp('d', 'j3', at('2026-12-05', 11), 'v2'),
      comp('e', 'j4', at('2026-12-20', 10), 'v3'),
    ];
    const vs = [V3, V1, V2]; // 順序不影響
    const r1 = buildVisitReview(V1, vs, cs);
    const r2 = buildVisitReview(V2, vs, cs);
    const r3 = buildVisitReview(V3, vs, cs);
    expect([r1.visitNumber, r2.visitNumber, r3.visitNumber]).toEqual([1, 2, 3]);
    expect([r1.jobCount, r1.firstJobCount, r1.cumulativeJobCount]).toEqual([2, 2, 2]);
    expect([r2.jobCount, r2.firstJobCount, r2.cumulativeJobCount]).toEqual([2, 1, 3]); // j2 不是首次
    expect([r3.jobCount, r3.firstJobCount, r3.cumulativeJobCount]).toEqual([1, 1, 4]);
    expect(buildVisitRows(vs, cs).map((r) => [r.visitNumber, r.jobCount, r.firstJobCount])).toEqual([
      [3, 1, 1],
      [2, 2, 1],
      [1, 2, 2],
    ]);
  });

  it('first is by completedAt, not visitId', () => {
    // visitId 是 v2 的章，時間卻比 v1 的章晚 → 不是首次
    const cs = [comp('x', 'j1', at('2026-12-05', 9), 'v2'), comp('y', 'j1', at('2026-11-20', 9), 'v1')];
    const f = firstCompletionIds(cs);
    expect(f.has('y')).toBe(true);
    expect(f.has('x')).toBe(false);
    expect(buildVisitReview(V2, [V1, V2], cs).firstJobCount).toBe(0);
    // 之前的完成沒有 visitId，一樣讓這次不算首次
    const cs2 = [comp('p', 'j1', at('2026-11-01', 9)), comp('q', 'j1', at('2026-12-05', 9), 'v2')];
    expect(buildVisitReview(V2, [V2], cs2).firstJobCount).toBe(0);
  });

  it('same job repeated in one visit: one job, two stamps, first only once', () => {
    const cs = [comp('a', 'j1', at('2026-11-20', 10), 'v1'), comp('b', 'j1', at('2026-11-20', 15), 'v1')];
    const r = buildVisitReview(V1, [V1], cs);
    expect(r.stampCount).toBe(2);
    expect(r.jobCount).toBe(1);
    expect(r.firstJobCount).toBe(1);
    expect(r.items.map((i) => i.isFirst)).toEqual([true, false]);
  });

  it('same-day completions without visitId are listed separately, not counted', () => {
    const cs = [
      comp('a', 'j1', at('2026-11-20', 10), 'v1'),
      comp('o', 'j2', at('2026-11-20', 12)), // 沒有 visitId
      comp('z', 'j3', at('2026-11-21', 12)), // 不同天
    ];
    const r = buildVisitReview(V1, [V1], cs);
    expect(r.unassigned.map((i) => i.completion.id)).toEqual(['o']);
    expect(r.jobCount).toBe(1);
    expect(r.cumulativeJobCount).toBe(2); // 累計含同日未歸入，不含隔天
    expect(cs[1]!.visitId).toBeUndefined(); // 沒有被修改
  });

  it('stamps before the passport still count as collected', () => {
    // 回顧不看護照辦理時間：辦護照前（countsForPassport=false）的章照算職業數與首次
    const cs = [comp('a', 'j1', at('2026-11-20', 10), 'v1', { countsForPassport: false }), comp('b', 'j2', at('2026-11-20', 11), 'v1')];
    const r = buildVisitReview(V1, [V1], cs);
    expect([r.jobCount, r.firstJobCount, r.cumulativeJobCount]).toEqual([2, 2, 2]);
    expect(Object.keys(r)).not.toContain('passportPoints');
  });

  it('visit with no completions', () => {
    const r = buildVisitReview(V1, [V1], []);
    expect([r.jobCount, r.firstJobCount, r.cumulativeJobCount, r.visitNumber]).toEqual([0, 0, 0, 1]);
  });

  it('identical completedAt is deterministic', () => {
    const t = at('2026-11-20', 10);
    const f = firstCompletionIds([comp('b', 'j1', t, 'v1'), comp('a', 'j1', t, 'v1')]);
    expect([...f]).toEqual(['a']);
  });
});
