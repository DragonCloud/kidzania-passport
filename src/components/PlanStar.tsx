/** 職業卡右下角的「這次想做」☆ 切換（放在 Link 外面，不能巢狀在 <a> 裡） */
export function PlanStar({
  inPlan,
  disabled = false,
  name,
  onToggle,
}: {
  inPlan: boolean;
  disabled?: boolean;
  name: string;
  onToggle: () => void;
}) {
  if (disabled && !inPlan) return null;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={inPlan}
      aria-label={inPlan ? `把${name}移出這次想做` : `把${name}加入這次想做`}
      className={`absolute right-1 bottom-1 flex h-11 w-11 items-center justify-center rounded-full text-2xl leading-none active:bg-ink/5 ${
        inPlan ? 'text-amber-500' : 'text-ink/30'
      }`}
    >
      {inPlan ? '★' : '☆'}
    </button>
  );
}
