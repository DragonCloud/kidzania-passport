import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/Badge';
import { BottomSheet } from '../components/BottomSheet';
import { EconomyTag } from '../components/EconomyTag';
import { JobStatusBadges } from '../components/JobBadges';
import { PageHeader } from '../components/PageHeader';
import { IconSearch } from '../components/icons';
import { useCompletions } from '../hooks/useCompletions';
import { useTripPlan } from '../hooks/useTripPlan';
import { eligibility, formatAge, ageParts } from '../lib/age';
import { DEFAULT_FILTERS, filterJobs } from '../lib/filters';
import { formatFloor, formatISODate, formatKidzos, formatNtd } from '../lib/format';
import { JOBS, jobById } from '../lib/jobs';
import {
  addJob,
  autoArrange,
  clearDone,
  doneJobIds,
  isBlocked,
  moveJob,
  orderedItems,
  removeJob,
  setFloorFirst,
  setVisitDate,
  summarize,
  unlockDate,
} from '../lib/tripPlan';
import { updateTripPlan } from '../lib/tripPlanStore';
import type { Floor, Job } from '../types/models';

const btn = 'rounded-2xl bg-white px-3 py-2.5 text-sm font-bold shadow-sm ring-1 ring-ink/10 active:scale-[0.98] disabled:opacity-35';

export default function PlanPage() {
  const { plan, basis, planYears, birthday } = useTripPlan();
  const { completions } = useCompletions();
  const [pickerOpen, setPickerOpen] = useState(false);

  const items = useMemo(() => (plan ? orderedItems(plan) : []), [plan]);
  const done = useMemo(() => (plan ? doneJobIds(plan, completions) : new Set<string>()), [plan, completions]);
  const summary = useMemo(() => summarize(items, planYears, done), [items, planYears, done]);
  const floorFirst: Floor = plan?.floorFirst ?? 1;
  const usingToday = !plan?.visitDate;
  const age = birthday ? ageParts(birthday, basis) : null;

  return (
    <>
      <PageHeader title="這次想做" />
      <main className="mx-auto max-w-md px-4 pt-2 pb-[calc(6rem+env(safe-area-inset-bottom))]">
        <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-ink/5" aria-label="年齡計算日期">
          <label className="flex items-center justify-between gap-2 text-sm font-bold">
            預計入園日（選填）
            <input
              type="date"
              value={plan?.visitDate ?? ''}
              onChange={(e) => void updateTripPlan((p) => setVisitDate(p, e.target.value || null))}
              className="rounded-xl bg-ink/[0.05] px-2 py-1.5 text-base font-normal"
            />
          </label>
          <p className="mt-2 text-xs text-ink/60">
            年齡以 <b className="text-ink">{basis}</b>（{usingToday ? '今天，沒填預計入園日' : '預計入園日'}）計算
            {birthday ? (age ? `：${formatAge(age)}` : '：生日晚於這天，無法判斷') : '；尚未設定生日，無法判斷年齡'}。
          </p>
        </section>

        <section className="mt-3 rounded-2xl bg-ink p-4 text-white shadow-md" aria-label="摘要">
          <p className="text-sm text-white/70">
            共 <b className="text-xl text-white">{summary.total}</b> 項・已完成 {summary.done}/{summary.total}
            {summary.pending > 0 && `・待確認 ${summary.pending} 項`}
          </p>
          <dl className="mt-2 space-y-1 text-sm">
            <div className="flex justify-between gap-2">
              <dt className="text-white/70">預估時間</dt>
              <dd>
                {summary.minutes} 分{summary.minutesUnknown > 0 && `（另 ${summary.minutesUnknown} 項時長未公布）`}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-white/70">kidZos 淨增減</dt>
              <dd>
                {formatKidzos(summary.kidzos)}
                {summary.kidzosUnknown > 0 && `（另 ${summary.kidzosUnknown} 項未公布）`}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-white/70">自費</dt>
              <dd>{formatNtd(summary.ntd)}</dd>
            </div>
          </dl>
          {summary.blocked > 0 && <p className="mt-2 text-xs text-amber-200">另有 {summary.blocked} 項年齡未到，不計入預估。</p>}
        </section>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" className={btn} onClick={() => setPickerOpen(true)}>
            ＋ 加職業
          </button>
          <button type="button" className={btn} disabled={items.length < 2} onClick={() => void updateTripPlan(autoArrange)}>
            自動整理
          </button>
          <div className="flex rounded-2xl bg-ink/[0.06] p-1" role="group" aria-label="先走哪一層">
            {([1, 2] as const).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={floorFirst === f}
                onClick={() => void updateTripPlan((p) => setFloorFirst(p, f))}
                className={`flex-1 rounded-xl py-1.5 text-sm font-bold ${floorFirst === f ? 'bg-white shadow-sm' : 'text-ink/55'}`}
              >
                先 {f}F
              </button>
            ))}
          </div>
          <button type="button" className={btn} disabled={done.size === 0} onClick={() => void updateTripPlan((p) => clearDone(p, done))}>
            清掉已完成
          </button>
        </div>

        {items.length === 0 ? (
          <p className="mt-6 rounded-2xl bg-white p-8 text-center text-sm text-ink/60 ring-1 ring-ink/5">
            還沒有排任何職業。按「＋ 加職業」，或在總覽按職業卡右下角的 ☆。
          </p>
        ) : (
          <PlanList floors={[floorFirst, floorFirst === 1 ? 2 : 1]} items={items} planYears={planYears} birthday={birthday} done={done} />
        )}

        <p className="mt-6 text-center text-[11px] leading-relaxed text-ink/45">
          清單只存在這支手機（不同步）。已完成由蓋章紀錄自動判斷。實際條件以園區現場公告為準。
        </p>
      </main>

      <Picker open={pickerOpen} onClose={() => setPickerOpen(false)} />
    </>
  );
}

function PlanList({
  floors,
  items,
  planYears,
  birthday,
  done,
}: {
  floors: Floor[];
  items: { jobId: string }[];
  planYears: number | null;
  birthday: string | null;
  done: Set<string>;
}) {
  // 順序為跨樓層連號
  const numbers = new Map(items.map((it, i) => [it.jobId, i + 1]));
  return (
    <>
      {floors.map((floor) => {
        const group = items.filter((it) => jobById(it.jobId)?.floor === floor);
        if (group.length === 0) return null;
        return (
          <section key={floor} className="mt-5" aria-label={`${floor}F`}>
            <h2 className={`mb-1.5 text-sm font-black ${floor === 2 ? 'text-teal-700' : 'text-brand'}`}>{floor}F・{group.length} 項</h2>
            <ul className="space-y-2">
              {group.map((it, gi) => {
                const job = jobById(it.jobId)!;
                const e = eligibility(job, planYears);
                const locked = isBlocked(e);
                const unlock = locked && birthday && e === 'locked' && job.minAge !== null ? unlockDate(birthday, job.minAge) : null;
                const isDone = done.has(job.id);
                return (
                  <li key={job.id} className={`flex items-center gap-2 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-ink/5 ${isDone || locked ? 'opacity-60' : ''}`}>
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base font-black text-white tabular-nums ${isDone ? 'bg-emerald-600' : floor === 2 ? 'bg-teal-600' : 'bg-brand'}`}>
                      {isDone ? '✓' : numbers.get(job.id)}
                    </span>
                    <Link to={`/job/${job.id}`} className="min-w-0 flex-1">
                      <p className="truncate font-bold">{job.nameZh}</p>
                      <p className="truncate text-xs text-ink/55">
                        {job.mapNo !== null ? `${job.mapNo} 號・` : ''}
                        {job.venueZh}
                        {job.durationMin !== null ? `・${job.durationMin} 分` : '・時長未公布'}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        <EconomyTag job={job} />
                        {locked ? (
                          <Badge tone="locked">年齡未到{unlock ? `・${formatISODate(unlock)} 解鎖` : ''}</Badge>
                        ) : (
                          <JobStatusBadges job={job} eligibility={e} />
                        )}
                      </div>
                    </Link>
                    <div className="flex shrink-0 flex-col items-center">
                      <button
                        type="button"
                        aria-label={`${job.nameZh}上移`}
                        disabled={gi === 0}
                        onClick={() => void updateTripPlan((p) => moveJob(p, job.id, -1))}
                        className="h-9 w-11 rounded-lg text-lg active:bg-ink/5 disabled:opacity-25"
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        aria-label={`${job.nameZh}下移`}
                        disabled={gi === group.length - 1}
                        onClick={() => void updateTripPlan((p) => moveJob(p, job.id, 1))}
                        className="h-9 w-11 rounded-lg text-lg active:bg-ink/5 disabled:opacity-25"
                      >
                        ▼
                      </button>
                    </div>
                    <button
                      type="button"
                      aria-label={`把${job.nameZh}移出清單`}
                      onClick={() => void updateTripPlan((p) => removeJob(p, job.id))}
                      className="h-11 w-9 shrink-0 text-ink/45 active:text-ink"
                    >
                      ✕
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </>
  );
}

function Picker({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { plan, planYears, birthday, basis } = useTripPlan();
  const { stats } = useCompletions();
  const [q, setQ] = useState('');
  const [floor, setFloor] = useState<Floor | null>(null);
  const inPlan = useMemo(() => new Set(plan?.items.map((it) => it.jobId)), [plan]);

  const { todo, doneList, locked } = useMemo(() => {
    const rows = filterJobs(JOBS, { ...DEFAULT_FILTERS, view: 'all', q, floor }, planYears, stats);
    return {
      locked: rows.filter((r) => isBlocked(r.eligibility)),
      doneList: rows.filter((r) => !isBlocked(r.eligibility) && r.stats),
      todo: rows.filter((r) => !isBlocked(r.eligibility) && !r.stats),
    };
  }, [q, floor, planYears, stats]);

  const toggle = (id: string) =>
    void updateTripPlan((p) => (p.items.some((it) => it.jobId === id) ? removeJob(p, id) : addJob(p, id)));

  const row = (job: Job, extra?: string) => (
    <li key={job.id}>
      <button
        type="button"
        onClick={() => toggle(job.id)}
        aria-pressed={inPlan.has(job.id)}
        className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-2 text-left active:bg-ink/5"
      >
        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-sm font-black ${inPlan.has(job.id) ? 'bg-brand text-white' : 'ring-2 ring-ink/25'}`}>
          {inPlan.has(job.id) ? '✓' : ''}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">
            {job.nameZh}
            {(job.flag !== null || (job.minAge === null && job.maxAge === null)) && (
              <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 align-middle text-[10px] font-bold text-amber-900">待確認</span>
            )}
          </span>
          <span className="block truncate text-xs text-ink/55">
            {job.mapNo !== null ? `${job.mapNo} 號・` : ''}
            {job.venueZh}
            {extra ? `・${extra}` : ''}
          </span>
        </span>
      </button>
    </li>
  );

  const groups = ([1, 2] as const).map((f) => ({ f, rows: todo.filter((r) => r.job.floor === f) })).filter((g) => g.rows.length);

  return (
    <BottomSheet open={open} title="加職業" onClose={onClose}>
      <p className="text-xs text-ink/55">年齡以 {basis} 計算。</p>
      <label className="relative mt-2 block">
        <span className="sr-only">搜尋</span>
        <IconSearch className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-ink/40" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="搜尋職業、場館、品牌或編號"
          className="w-full rounded-2xl bg-white py-3 pr-3 pl-10 text-base ring-1 ring-ink/10 outline-none focus:ring-2 focus:ring-brand"
        />
      </label>
      <div className="mt-2 flex gap-1.5" role="group" aria-label="樓層">
        {([null, 1, 2] as const).map((f) => (
          <button
            key={String(f)}
            type="button"
            aria-pressed={floor === f}
            onClick={() => setFloor(f)}
            className={`rounded-full px-3 py-1.5 text-sm font-bold ${floor === f ? 'bg-ink text-white' : 'bg-ink/[0.06]'}`}
          >
            {f === null ? '全部' : `${f}F`}
          </button>
        ))}
      </div>

      {groups.length === 0 && <p className="py-6 text-center text-sm text-ink/55">沒有符合的待做職業</p>}
      {groups.map(({ f, rows }) => (
        <section key={f} className="mt-3">
          <h3 className="text-xs font-black text-ink/55">{formatFloor(f)}</h3>
          <ul>{rows.map((r) => row(r.job))}</ul>
        </section>
      ))}

      {doneList.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-bold text-ink/65">看已完成的（{doneList.length}）</summary>
          <ul>{doneList.map((r) => row(r.job, `已完成 ×${r.stats!.count}`))}</ul>
        </details>
      )}

      {locked.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-bold text-ink/65">年齡未到（{locked.length}）</summary>
          <ul className="mt-1 space-y-1">
            {locked.map(({ job, eligibility: e }) => {
              const unlock = birthday && e === 'locked' && job.minAge !== null ? unlockDate(birthday, job.minAge) : null;
              return (
                <li key={job.id} className="flex items-center justify-between gap-2 px-2 py-1.5 text-sm text-ink/55">
                  <span className="min-w-0 truncate">
                    {job.nameZh}
                    <span className="text-xs">（{formatFloor(job.floor)}）</span>
                  </span>
                  <span className="shrink-0 text-xs">{unlock ? `${formatISODate(unlock)} 解鎖` : e === 'tooOld' ? `超過 ${job.maxAge} 歲` : `${job.minAge} 歲解鎖`}</span>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </BottomSheet>
  );
}
