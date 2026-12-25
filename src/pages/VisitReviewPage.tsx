import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageHeader } from '../components/PageHeader';
import { PhotoViewer } from '../components/PhotoViewer';
import { useBlobUrl } from '../hooks/useBlobUrl';
import { useCompletions } from '../hooks/useCompletions';
import { useLedger } from '../hooks/useLedger';
import { useVisits } from '../hooks/useVisits';
import { updateCompletion } from '../lib/completions';
import { summarizeCosts } from '../lib/costs';
import { formatISODate, formatKidzos, formatNtd } from '../lib/format';
import { jobById } from '../lib/jobs';
import { buildVisitReview, type ReviewCompletion } from '../lib/visitReview';
import type { Completion } from '../types/models';

function Row({ item, onOpen, onAssign }: { item: ReviewCompletion; onOpen: (c: Completion) => void; onAssign?: (c: Completion) => void }) {
  const c = item.completion;
  const job = jobById(c.jobId);
  const thumb = useBlobUrl(c.thumbBlobId);
  const time = new Intl.DateTimeFormat('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false }).format(c.completedAt);
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-white p-2.5 shadow-sm ring-1 ring-ink/5">
      {c.thumbBlobId ? (
        <button type="button" onClick={() => onOpen(c)} className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-ink/5" aria-label="看照片">
          {thumb && <img src={thumb} alt="" className="h-full w-full object-cover" loading="lazy" />}
        </button>
      ) : (
        <div className="h-14 w-14 shrink-0 rounded-xl bg-ink/[0.04]" aria-hidden />
      )}
      <Link to={`/job/${c.jobId}`} className="min-w-0 flex-1">
        <p className="truncate font-bold">{job?.nameZh ?? '職業體驗'}</p>
        <p className="text-xs text-ink/50 tabular-nums">{time}</p>
      </Link>
      {item.isFirst && <span className="shrink-0 rounded-full bg-brand/10 px-2 py-0.5 text-xs font-bold text-brand">首次</span>}
      {onAssign && (
        <button type="button" onClick={() => onAssign(c)} className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-bold ring-1 ring-ink/15">
          歸入這次
        </button>
      )}
    </li>
  );
}

/** 單次入園回顧：/passport/visit/:id。唯一的寫入是使用者按「歸入這次」確認後的 updateCompletion */
export default function VisitReviewPage() {
  const { id } = useParams();
  const visits = useVisits();
  const { loaded, completions } = useCompletions();
  const visit = visits.find((v) => v.id === id);
  const { entries, kidzos } = useLedger(visit?.id ?? '__none__');
  const [viewing, setViewing] = useState<Completion | null>(null);
  const [assigning, setAssigning] = useState<Completion | null>(null);
  const [busy, setBusy] = useState(false);

  if (!visit) {
    return (
      <>
        <PageHeader title="入園回顧" />
        <main className="mx-auto max-w-md px-4 py-10 text-center text-ink/60">{loaded ? '找不到這次入園紀錄。' : '載入中…'}</main>
      </>
    );
  }

  const review = buildVisitReview(visit, visits, completions);
  const twd = summarizeCosts([visit], entries, { visitId: visit.id }).twd.total;

  async function assign() {
    if (!assigning || !visit) return;
    setBusy(true);
    try {
      await updateCompletion(assigning.id, { visitId: visit.id });
      setAssigning(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="入園回顧" />
      <main className="mx-auto max-w-md px-4 pt-1 pb-28">
        <section className="rounded-3xl bg-ink p-5 text-white shadow-md">
          <p className="text-sm text-white/65">
            第 {review.visitNumber} 次入園・{formatISODate(visit.visitDate)}
          </p>
          <p className="mt-1 text-4xl font-black tabular-nums">
            {review.jobCount}
            <span className="ml-1.5 text-base font-bold text-white/70">個職業</span>
          </p>
          <p className="mt-1 text-sm text-white/80">
            其中 <b className="tabular-nums">{review.firstJobCount}</b> 個是第一次完成
            {review.stampCount !== review.jobCount && `（共蓋 ${review.stampCount} 枚章）`}
          </p>
          <div className="mt-4 flex gap-4 text-xs text-white/70">
            <span>kidZos 餘額 {formatKidzos(kidzos, false)}</span>
            <span>花費 {formatNtd(twd)}</span>
          </div>
        </section>

        <section className="mt-3 grid grid-cols-2 gap-2 text-center" aria-label="累計">
          <div className="rounded-2xl bg-white py-3 shadow-sm ring-1 ring-ink/5">
            <p className="text-xs text-ink/55">入園次數</p>
            <p className="mt-0.5 text-2xl font-black tabular-nums">第 {review.visitNumber} 次</p>
          </div>
          <div className="rounded-2xl bg-white py-3 shadow-sm ring-1 ring-ink/5">
            <p className="text-xs text-ink/55">累計完成職業</p>
            <p className="mt-0.5 text-2xl font-black tabular-nums">{review.cumulativeJobCount}</p>
          </div>
        </section>

        {review.items.length > 0 && (
          <Link to={`/passport/visit/${visit.id}/kids`} className="mt-4 block rounded-2xl bg-brand py-3 text-center font-bold text-white">
            給孩子看 ›
          </Link>
        )}

        <h2 className="mt-6 mb-2 text-sm font-bold text-ink/60">這次的印章與照片</h2>
        {review.items.length === 0 ? (
          <p className="rounded-2xl bg-white p-6 text-center text-sm text-ink/50 ring-1 ring-ink/5">這次入園還沒有歸入的印章。</p>
        ) : (
          <ul className="space-y-2">
            {review.items.map((i) => (
              <Row key={i.completion.id} item={i} onOpen={setViewing} />
            ))}
          </ul>
        )}

        {review.unassigned.length > 0 && (
          <>
            <h2 className="mt-6 mb-1 text-sm font-bold text-ink/60">同一天、未歸入這次入園</h2>
            <p className="mb-2 text-xs text-ink/50">這些印章沒有指定入園，不計入上面的數字。需要的話可自行歸入。</p>
            <ul className="space-y-2">
              {review.unassigned.map((i) => (
                <Row key={i.completion.id} item={i} onOpen={setViewing} onAssign={setAssigning} />
              ))}
            </ul>
          </>
        )}

        <Link to={`/passport/wallet?visit=${visit.id}`} className="mt-6 block rounded-2xl bg-white py-3 text-center text-sm font-bold ring-1 ring-ink/10">
          看這次的 kidZos 錢包 ›
        </Link>
      </main>

      <PhotoViewer completion={viewing} onClose={() => setViewing(null)} />
      <ConfirmDialog
        open={!!assigning}
        title="歸入這次入園？"
        confirmLabel="歸入"
        busy={busy}
        onCancel={() => setAssigning(null)}
        onConfirm={() => void assign()}
      >
        <p>
          「{jobById(assigning?.jobId ?? '')?.nameZh ?? '這筆紀錄'}」會改成屬於 {formatISODate(visit.visitDate)} 這次入園，它自動產生的帳也會一起歸入這次的錢包。
        </p>
      </ConfirmDialog>
    </>
  );
}
