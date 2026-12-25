import { db, type AppDB } from '../db/db';
import { emptyPlan, sanitizePlan, type TripPlan } from './tripPlan';

/** 讀－改－寫（同一個交易）。只寫 settings.tripPlan，不碰其他資料表 */
export async function updateTripPlan(fn: (plan: TripPlan) => TripPlan, d: AppDB = db): Promise<TripPlan> {
  return d.transaction('rw', d.settings, async () => {
    const row = await d.settings.get('tripPlan');
    const next = fn(sanitizePlan(row?.value) ?? emptyPlan());
    await d.settings.put({ key: 'tripPlan', value: next });
    return next;
  });
}
