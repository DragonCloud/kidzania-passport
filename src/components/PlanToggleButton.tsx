import { useTripPlan } from '../hooks/useTripPlan';
import { eligibility } from '../lib/age';
import { formatISODate } from '../lib/format';
import { addJob, isBlocked, removeJob, unlockDate } from '../lib/tripPlan';
import { updateTripPlan } from '../lib/tripPlanStore';
import type { Job } from '../types/models';

/** 詳情頁的「加入／移出這次想做」。年齡以清單的計算日期判斷 */
export function PlanToggleButton({ job }: { job: Job }) {
  const { plan, planYears, birthday, basis } = useTripPlan();
  const inPlan = !!plan?.items.some((it) => it.jobId === job.id);
  const e = eligibility(job, planYears);
  const blocked = isBlocked(e);

  if (blocked && !inPlan) {
    const unlock = birthday && job.minAge !== null && e === 'locked' ? unlockDate(birthday, job.minAge) : null;
    return (
      <p className="mt-3 rounded-2xl bg-stone-100 p-3 text-sm text-stone-600">
        以 {basis} 計算年齡未到，不能加入這次想做{unlock ? `（${formatISODate(unlock)} 解鎖）` : ''}。
      </p>
    );
  }
  return (
    <button
      type="button"
      onClick={() =>
        void updateTripPlan((p) => (p.items.some((it) => it.jobId === job.id) ? removeJob(p, job.id) : addJob(p, job.id)))
      }
      aria-pressed={inPlan}
      className={`mt-3 flex w-full items-center justify-center gap-1.5 rounded-2xl py-3 text-sm font-bold ring-1 ${
        inPlan ? 'bg-amber-50 text-amber-900 ring-amber-300' : 'bg-white ring-ink/10'
      }`}
    >
      {inPlan ? '★ 移出這次想做' : '☆ 加入這次想做'}
    </button>
  );
}
