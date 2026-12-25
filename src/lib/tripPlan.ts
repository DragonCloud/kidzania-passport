import type { Completion, Floor, Job } from '../types/models';
import { eligibility, fullYears, type Eligibility } from './age';
import { jobById, JOBS } from './jobs';

/**
 * 到訪前預排清單（v0.4 起）。只存在本機 settings 的 `tripPlan`，不同步。
 * 順序＝同樓層內的陣列順序；樓層從職業資料取，不另存。
 */
export interface PlanItem {
  jobId: string;
  /** epoch ms；之後出現同職業且 completedAt ≥ addedAt 的完成紀錄，就算這次已完成 */
  addedAt: number;
}

export interface TripPlan {
  v: 1;
  /** 預計入園日 'YYYY-MM-DD'；null＝用今天算年齡 */
  visitDate: string | null;
  /** 先走哪一層 */
  floorFirst: Floor;
  items: PlanItem[];
}

export function emptyPlan(): TripPlan {
  return { v: 1, visitDate: null, floorFirst: 1, items: [] };
}

function isISODate(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** 讀取時清理：不存在的 jobId、重複項、壞掉的欄位一律丟棄；整體不是計畫時回 null */
export function sanitizePlan(raw: unknown): TripPlan | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<Record<keyof TripPlan, unknown>>;
  if (r.v !== 1) return null;
  const seen = new Set<string>();
  const items: PlanItem[] = [];
  if (Array.isArray(r.items)) {
    for (const it of r.items as unknown[]) {
      if (!it || typeof it !== 'object') continue;
      const { jobId, addedAt } = it as Partial<PlanItem>;
      if (typeof jobId !== 'string' || !jobById(jobId) || seen.has(jobId)) continue;
      seen.add(jobId);
      items.push({ jobId, addedAt: typeof addedAt === 'number' && Number.isFinite(addedAt) ? addedAt : 0 });
    }
  }
  return {
    v: 1,
    visitDate: isISODate(r.visitDate) ? r.visitDate : null,
    floorFirst: r.floorFirst === 2 ? 2 : 1,
    items,
  };
}

// ───────── 年齡 ─────────

/** 生日 + minAge 年；2/29 生日在平年以 3/1 計（與 age.ts 規則一致）。生日格式錯誤回 null */
export function unlockDate(birthday: string, minAge: number): string | null {
  if (!isISODate(birthday)) return null;
  const [y, m, d] = birthday.split('-').map(Number) as [number, number, number];
  const ty = y + minAge;
  let tm = m;
  let td = d;
  if (m === 2 && d === 29 && !(ty % 4 === 0 && (ty % 100 !== 0 || ty % 400 === 0))) {
    tm = 3;
    td = 1;
  }
  return `${String(ty).padStart(4, '0')}-${String(tm).padStart(2, '0')}-${String(td).padStart(2, '0')}`;
}

/** 計畫用的年齡基準日：預計入園日，沒填就用今天 */
export function basisDate(plan: Pick<TripPlan, 'visitDate'> | null, today: string): string {
  return plan?.visitDate ?? today;
}

/** 基準日當天的滿歲；沒有生日或生日晚於基準日回 null */
export function ageOnBasis(birthday: string | null, basis: string): number | null {
  return birthday ? fullYears(birthday, basis) : null;
}

/** 年齡未到或超齡，不能放進清單 */
export function isBlocked(e: Eligibility): boolean {
  return e === 'locked' || e === 'tooOld';
}

// ───────── 順序 ─────────

function floorRank(floor: Floor | null, first: Floor): number {
  if (floor === null) return 2;
  return floor === first ? 0 : 1;
}

/** 依樓層分組（先走的樓層在前、不跨樓層交錯），組內保持陣列順序 */
export function orderedItems(plan: TripPlan): PlanItem[] {
  const idx = new Map(plan.items.map((it, i) => [it, i]));
  return [...plan.items].sort(
    (a, b) =>
      floorRank(jobById(a.jobId)?.floor ?? null, plan.floorFirst) - floorRank(jobById(b.jobId)?.floor ?? null, plan.floorFirst) ||
      idx.get(a)! - idx.get(b)!,
  );
}

/** jobId → 順序（1 起算，連號） */
export function orderMap(plan: TripPlan | null): Map<string, number> {
  const m = new Map<string, number>();
  if (plan) orderedItems(plan).forEach((it, i) => m.set(it.jobId, i + 1));
  return m;
}

const byMapNo = (a: Job, b: Job) => (a.mapNo ?? 999) - (b.mapNo ?? 999);

function jobIndex(id: string): number {
  return JOBS.findIndex((j) => j.id === id);
}

/** 官方地圖編號順序（同編號依 CSV 順序） */
function autoCompare(a: PlanItem, b: PlanItem): number {
  const ja = jobById(a.jobId)!;
  const jb = jobById(b.jobId)!;
  return byMapNo(ja, jb) || jobIndex(a.jobId) - jobIndex(b.jobId);
}

/** 自動整理：樓層分組，組內依官方地圖編號 */
export function autoArrange(plan: TripPlan): TripPlan {
  const items = orderedItems(plan);
  const groups = new Map<number, PlanItem[]>();
  for (const it of items) {
    const rank = floorRank(jobById(it.jobId)?.floor ?? null, plan.floorFirst);
    groups.set(rank, [...(groups.get(rank) ?? []), it]);
  }
  const next = [...groups.keys()].sort().flatMap((k) => groups.get(k)!.sort(autoCompare));
  return { ...plan, items: next };
}

/** 加入職業。該樓層目前是自動順序時，插在編號對的位置；手動排過就加到該樓層最後 */
export function addJob(plan: TripPlan, jobId: string, now: number = Date.now()): TripPlan {
  const job = jobById(jobId);
  if (!job || plan.items.some((it) => it.jobId === jobId)) return plan;
  const item: PlanItem = { jobId, addedAt: now };
  const sameFloor = plan.items.filter((it) => jobById(it.jobId)?.floor === job.floor);
  const sorted = sameFloor.every((it, i) => i === 0 || autoCompare(sameFloor[i - 1]!, it) <= 0);
  let items: PlanItem[];
  if (sorted) {
    const after = sameFloor.filter((it) => autoCompare(it, item) <= 0).at(-1);
    const before = sameFloor.find((it) => autoCompare(it, item) > 0);
    if (after) {
      const at = plan.items.indexOf(after) + 1;
      items = [...plan.items.slice(0, at), item, ...plan.items.slice(at)];
    } else if (before) {
      const at = plan.items.indexOf(before);
      items = [...plan.items.slice(0, at), item, ...plan.items.slice(at)];
    } else items = [...plan.items, item];
  } else {
    const last = sameFloor.at(-1)!;
    const at = plan.items.indexOf(last) + 1;
    items = [...plan.items.slice(0, at), item, ...plan.items.slice(at)];
  }
  return { ...plan, items };
}

export function removeJob(plan: TripPlan, jobId: string): TripPlan {
  return { ...plan, items: plan.items.filter((it) => it.jobId !== jobId) };
}

/** 在同樓層內上移（-1）／下移（+1）；已在邊界不動 */
export function moveJob(plan: TripPlan, jobId: string, dir: -1 | 1): TripPlan {
  const job = jobById(jobId);
  if (!job) return plan;
  const group = plan.items.filter((it) => jobById(it.jobId)?.floor === job.floor);
  const gi = group.findIndex((it) => it.jobId === jobId);
  const other = group[gi + dir];
  if (gi < 0 || !other) return plan;
  const items = [...plan.items];
  const a = items.indexOf(group[gi]!);
  const b = items.indexOf(other);
  [items[a], items[b]] = [items[b]!, items[a]!];
  return { ...plan, items };
}

export function setFloorFirst(plan: TripPlan, floor: Floor): TripPlan {
  return { ...plan, floorFirst: floor };
}

export function setVisitDate(plan: TripPlan, date: string | null): TripPlan {
  return { ...plan, visitDate: date !== null && isISODate(date) ? date : null };
}

// ───────── 已完成（由 completions 推導，不另存） ─────────

/** 這次清單中已完成的 jobId：同職業且 completedAt ≥ addedAt 的完成紀錄 */
export function doneJobIds(plan: TripPlan, completions: Completion[]): Set<string> {
  const addedAt = new Map(plan.items.map((it) => [it.jobId, it.addedAt]));
  const done = new Set<string>();
  for (const c of completions) {
    const t = addedAt.get(c.jobId);
    if (t !== undefined && c.completedAt >= t) done.add(c.jobId);
  }
  return done;
}

export function clearDone(plan: TripPlan, done: Set<string>): TripPlan {
  return { ...plan, items: plan.items.filter((it) => !done.has(it.jobId)) };
}

// ───────── 摘要（空白數值不補） ─────────

export interface PlanSummary {
  total: number;
  done: number;
  /** 年齡未到而不計入預估的項數 */
  blocked: number;
  /** 待確認（官方標待確認或年齡未知） */
  pending: number;
  /** 只加總有公布的時長（分鐘） */
  minutes: number;
  /** 時長未公布的項數 */
  minutesUnknown: number;
  /** 只加總有公布的 kidZos 淨增減（自費職業不使用 kidZos，不算未公布） */
  kidzos: number;
  kidzosUnknown: number;
  /** 自費新臺幣加總 */
  ntd: number;
}

export function summarize(items: PlanItem[], age: number | null, done: Set<string>): PlanSummary {
  const s: PlanSummary = { total: items.length, done: 0, blocked: 0, pending: 0, minutes: 0, minutesUnknown: 0, kidzos: 0, kidzosUnknown: 0, ntd: 0 };
  for (const it of items) {
    const job = jobById(it.jobId);
    if (!job) continue;
    if (done.has(it.jobId)) s.done += 1;
    const e = eligibility(job, age);
    if (job.flag !== null || e === 'unknown') s.pending += 1;
    if (isBlocked(e)) {
      s.blocked += 1;
      continue;
    }
    if (job.durationMin === null) s.minutesUnknown += 1;
    else s.minutes += job.durationMin;
    if (job.ntdFee !== null) s.ntd += job.ntdFee;
    else if (job.kidzoDelta === null) s.kidzosUnknown += 1;
    else s.kidzos += job.kidzoDelta;
  }
  return s;
}
