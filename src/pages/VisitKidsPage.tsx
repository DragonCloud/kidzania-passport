import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Stamp, stampTilt } from '../components/Stamp';
import { useBlobState } from '../hooks/useBlobUrl';
import { useCompletions } from '../hooks/useCompletions';
import { useVisits } from '../hooks/useVisits';
import { jobById } from '../lib/jobs';
import { buildVisitReview, type ReviewCompletion } from '../lib/visitReview';

/** 開場句：首次完成數 > 0 用「學會了」，否則用不誇大的「完成了」 */
export function kidsIntro(firstJobCount: number, jobCount: number): string {
  return firstJobCount > 0 ? `你這次學會了 ${firstJobCount} 個新職業` : `你這次完成了 ${jobCount} 個職業`;
}

function StampPageCard({ item, visitNumber }: { item: ReviewCompletion; visitNumber: number }) {
  const c = item.completion;
  const name = jobById(c.jobId)?.nameZh ?? '職業體驗';
  const { url } = useBlobState(c.photoBlobId ?? c.thumbBlobId, { fetchIfMissing: true });
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
      <Stamp name={name} at={c.completedAt} index={visitNumber} size={200} tilt={stampTilt(c.id)} />
      <p className="text-4xl font-black">{name}</p>
      {item.isFirst && <p className="rounded-full bg-brand/10 px-4 py-1 text-lg font-black text-brand">第一次！</p>}
      {url && <img src={url} alt={`${name}的照片`} className="max-h-[38dvh] w-full rounded-3xl object-contain" />}
    </div>
  );
}

/** 給孩子看的回顧：/passport/visit/:id/kids。唯讀、全在畫面內，不放金額與餘額、不用孩子名字 */
export default function VisitKidsPage() {
  const { id } = useParams();
  const visits = useVisits();
  const { loaded, completions } = useCompletions();
  const visit = visits.find((v) => v.id === id);
  const scroller = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);

  const back = `/passport/visit/${id ?? ''}`;
  if (!visit) {
    return (
      <main className="mx-auto max-w-md px-4 py-10 text-center text-ink/60">
        {loaded ? '找不到這次入園紀錄。' : '載入中…'}
        <Link to="/passport" className="mt-4 block font-bold underline">
          回護照
        </Link>
      </main>
    );
  }

  const review = buildVisitReview(visit, visits, completions);
  // 第 0 頁開場、中間每枚章一頁、最後一頁收尾
  const total = review.items.length + 2;

  function go(to: number) {
    const el = scroller.current;
    if (!el) return;
    const n = Math.min(total - 1, Math.max(0, to));
    el.scrollTo({ left: n * el.clientWidth, behavior: 'smooth' });
  }

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-paper">
      <div className="safe-top mx-auto flex w-full max-w-md items-center justify-between px-3 py-2">
        <Link to={back} className="rounded-full bg-white px-4 py-2.5 text-sm font-bold ring-1 ring-ink/15">
          ‹ 回入園回顧
        </Link>
        <span className="text-sm font-bold text-ink/50 tabular-nums">
          {page + 1} / {total}
        </span>
      </div>

      <div
        ref={scroller}
        onScroll={(e) => setPage(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="mx-auto flex min-h-0 w-full max-w-md flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden"
        style={{ scrollbarWidth: 'none' }}
      >
        <section className="flex h-full w-full shrink-0 snap-center flex-col items-center justify-center gap-3 px-6 text-center">
          <p className="text-lg font-bold text-ink/60">第 {review.visitNumber} 次來 KidZania</p>
          <p className="text-5xl leading-tight font-black">{review.items.length === 0 ? '這次還沒有印章' : kidsIntro(review.firstJobCount, review.jobCount)}</p>
          {review.items.length > 0 && <p className="mt-2 text-lg text-ink/60">往右滑，看你的印章 ›</p>}
        </section>

        {review.items.map((i) => (
          <section key={i.completion.id} className="h-full w-full shrink-0 snap-center">
            <StampPageCard item={i} visitNumber={review.visitNumber} />
          </section>
        ))}

        <section className="flex h-full w-full shrink-0 snap-center flex-col items-center justify-center gap-3 px-6 text-center">
          <p className="text-5xl font-black">好棒！</p>
          <p className="text-xl font-bold text-ink/60">下次再來蓋更多章</p>
          <Link to={back} className="mt-4 rounded-2xl bg-brand px-8 py-4 text-lg font-bold text-white">
            回入園回顧
          </Link>
        </section>
      </div>

      <div className="mx-auto flex w-full max-w-md gap-3 px-4 pt-2 pb-[calc(16px+env(safe-area-inset-bottom))]">
        <button type="button" disabled={page <= 0} onClick={() => go(page - 1)} className="h-14 flex-1 rounded-2xl bg-white text-lg font-bold ring-1 ring-ink/15 disabled:opacity-30">
          ‹ 上一頁
        </button>
        <button type="button" disabled={page >= total - 1} onClick={() => go(page + 1)} className="h-14 flex-1 rounded-2xl bg-brand text-lg font-bold text-white disabled:opacity-30">
          下一頁 ›
        </button>
      </div>
    </div>
  );
}
