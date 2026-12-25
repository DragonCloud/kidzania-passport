import type { Completion, Visit } from '../types/models';
import { localDateISO } from './format';
import { dateStartMs } from './visits';

/**
 * 單次入園回顧：全部由現有 Visit 與 Completion 推導，不寫入任何資料。
 *
 * 「首次完成」只看時間：該職業在這筆完成之前沒有任何完成紀錄（不論 visitId、不論是否辦護照前）。
 * completedAt 相同時以 id 排序，讓結果固定。
 * 辦護照前的章照樣算收集數；這裡完全不涉及護照點數。
 */

export interface ReviewCompletion {
  completion: Completion;
  /** 這筆是該職業有史以來第一筆完成 */
  isFirst: boolean;
}

export interface VisitReview {
  visit: Visit;
  /** 第幾次入園（1 起算；依 visitDate、createdAt） */
  visitNumber: number;
  /** 歸入這次入園（visitId 相符）的完成紀錄，舊→新 */
  items: ReviewCompletion[];
  /** 這次完成的不同職業數 */
  jobCount: number;
  /** 其中首次完成的職業數（該職業第一次完成就在這次入園裡） */
  firstJobCount: number;
  /** 蓋章次數（同一職業重複完成會多算） */
  stampCount: number;
  /** 同一天、沒有 visitId 的完成紀錄（未歸入這次入園；僅標示，不自動修改） */
  unassigned: ReviewCompletion[];
  /** 截至這次入園結束，累計完成過的不同職業數（含同日未歸入者） */
  cumulativeJobCount: number;
}

function byTime(a: Completion, b: Completion): number {
  return a.completedAt - b.completedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** 每個職業最早那一筆完成紀錄的 id */
export function firstCompletionIds(completions: Completion[]): Set<string> {
  const seen = new Set<string>();
  const firsts = new Set<string>();
  for (const c of [...completions].sort(byTime)) {
    if (!seen.has(c.jobId)) {
      seen.add(c.jobId);
      firsts.add(c.id);
    }
  }
  return firsts;
}

/** 入園先後（舊→新） */
export function visitsChronological(visits: Visit[]): Visit[] {
  return [...visits].sort((a, b) => (a.visitDate === b.visitDate ? a.createdAt - b.createdAt : a.visitDate < b.visitDate ? -1 : 1));
}

export function buildVisitReview(visit: Visit, visits: Visit[], completions: Completion[]): VisitReview {
  const firsts = firstCompletionIds(completions);
  const tag = (c: Completion): ReviewCompletion => ({ completion: c, isFirst: firsts.has(c.id) });

  const items = completions.filter((c) => c.visitId === visit.id).sort(byTime).map(tag);
  const unassigned = completions
    .filter((c) => !c.visitId && localDateISO(c.completedAt) === visit.visitDate)
    .sort(byTime)
    .map(tag);

  const jobs = new Set(items.map((i) => i.completion.jobId));
  const firstJobs = new Set(items.filter((i) => i.isFirst).map((i) => i.completion.jobId));

  // 累計截止點：這次入園當天結束，或這次最後一筆完成（取較晚者；完成時間可能被手動改過）
  const dayEnd = dateStartMs(visit.visitDate) + 86_400_000;
  const cutoff = Math.max(dayEnd, ...items.map((i) => i.completion.completedAt + 1));
  const cumulative = new Set(completions.filter((c) => c.completedAt < cutoff).map((c) => c.jobId));

  const idx = visitsChronological(visits).findIndex((v) => v.id === visit.id);
  return {
    visit,
    visitNumber: idx + 1,
    items,
    jobCount: jobs.size,
    firstJobCount: firstJobs.size,
    stampCount: items.length,
    unassigned,
    cumulativeJobCount: cumulative.size,
  };
}

export interface VisitReviewRow {
  visit: Visit;
  visitNumber: number;
  jobCount: number;
  firstJobCount: number;
}

/** 護照頁「入園紀錄」清單（新→舊） */
export function buildVisitRows(visits: Visit[], completions: Completion[]): VisitReviewRow[] {
  const firsts = firstCompletionIds(completions);
  const rows = visitsChronological(visits).map((visit, i): VisitReviewRow => {
    const mine = completions.filter((c) => c.visitId === visit.id);
    return {
      visit,
      visitNumber: i + 1,
      jobCount: new Set(mine.map((c) => c.jobId)).size,
      firstJobCount: new Set(mine.filter((c) => firsts.has(c.id)).map((c) => c.jobId)).size,
    };
  });
  return rows.reverse();
}
