import { useMemo } from 'react';
import { useChild } from './useChild';
import { useSetting } from './useSetting';
import { useToday } from './useToday';
import { ageOnBasis, basisDate, orderMap, sanitizePlan, type TripPlan } from '../lib/tripPlan';

export interface TripPlanState {
  plan: TripPlan | null;
  /** 年齡計算用的日期（預計入園日，沒填用今天） */
  basis: string;
  /** 基準日當天的滿歲；沒有生日為 null */
  planYears: number | null;
  birthday: string | null;
  /** jobId → 順序（1 起算） */
  order: Map<string, number>;
}

export function useTripPlan(): TripPlanState {
  const raw = useSetting('tripPlan');
  const plan = useMemo(() => sanitizePlan(raw), [raw]);
  const today = useToday();
  const { child } = useChild();
  const basis = basisDate(plan, today);
  const planYears = ageOnBasis(child.birthday, basis);
  const order = useMemo(() => orderMap(plan), [plan]);
  return { plan, basis, planYears, birthday: child.birthday, order };
}
