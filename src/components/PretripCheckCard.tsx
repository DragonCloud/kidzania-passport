import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { formatDateTime } from '../lib/format';
import { backupAge, BACKUP_REMIND_DAYS, detectOffline, readLocalCounts, type BackupVerification, type OfflineState } from '../lib/pretrip';

type Tone = 'ok' | 'warn' | 'bad' | 'info';

const TONE: Record<Tone, { dot: string; label: string }> = {
  ok: { dot: 'bg-green-500', label: '正常' },
  warn: { dot: 'bg-amber-400', label: '注意' },
  bad: { dot: 'bg-red-500', label: '異常' },
  info: { dot: 'bg-ink/30', label: '不適用' },
};

function Row({ title, tone, children }: { title: string; tone: Tone; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 py-2.5">
      <span className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${TONE[tone].dot}`} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">
          {title}
          <span className="ml-2 text-xs font-normal text-ink/50">{TONE[tone].label}</span>
        </p>
        <div className="mt-0.5 text-xs leading-relaxed text-ink/65">{children}</div>
      </div>
    </li>
  );
}

/** 設定頁上方的「出發前檢查」：只讀本機資料，不連雲端 */
export function PretripCheckCard({
  familySynced,
  lastBackupAt,
  verification,
}: {
  familySynced: boolean;
  lastBackupAt: number | null;
  verification: BackupVerification | null;
}) {
  const counts = useLiveQuery(readLocalCounts, [], null);
  const [offline, setOffline] = useState<OfflineState | null>(null);
  useEffect(() => {
    void detectOffline().then(setOffline);
  }, []);

  const age = backupAge(lastBackupAt);
  const v = verification;

  return (
    <section className="mt-5" aria-label="出發前檢查">
      <h2 className="mb-2 px-1 text-sm font-bold text-ink/60">出發前檢查</h2>
      <div className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-ink/5">
        <ul className="divide-y divide-ink/5">
          <Row title="同步是否送完" tone={!familySynced ? 'info' : !counts ? 'info' : counts.outbox === 0 ? 'ok' : 'warn'}>
            {!familySynced
              ? '這支手機目前沒有家庭同步，資料只在本機。'
              : !counts
                ? '檢查中…'
                : counts.outbox === 0
                  ? '已送完，沒有待送的紀錄。'
                  : `還有 ${counts.outbox} 筆待送，連上網路後會自動送出。`}
          </Row>

          <Row title="照片是否上傳完" tone={!familySynced ? 'info' : !counts ? 'info' : counts.pendingPhotos === 0 ? 'ok' : 'warn'}>
            {!familySynced
              ? '沒有家庭同步，照片不會上傳，只在這支手機。'
              : !counts
                ? '檢查中…'
                : counts.pendingPhotos === 0
                  ? '照片都已上傳。'
                  : `還有 ${counts.pendingPhotos} 張照片尚未上傳。`}
          </Row>

          <Row title="最近一次備份" tone={age.state === 'ok' ? 'ok' : 'warn'}>
            {age.state === 'never'
              ? '還沒備份過。'
              : `${formatDateTime(lastBackupAt as number)}（${age.days === 0 ? '今天' : `${age.days} 天前`}）${
                  age.state === 'overdue' ? `，已超過 ${BACKUP_REMIND_DAYS} 天，建議先備份。` : ''
                }`}
          </Row>

          <Row title="離線是否可用" tone={offline === 'ready' ? 'ok' : offline === 'not-ready' ? 'warn' : 'info'}>
            {offline === 'ready' && '這支手機已有離線快取。想演練：開飛航模式後打開首頁（不會改任何資料）。'}
            {offline === 'not-ready' && '還沒有離線快取。請連上網路開啟一次首頁，等載入完成後再確認。'}
            {(offline === 'unknown' || offline === null) && '要在正式安裝的版本才能確認離線。'}
          </Row>

          <Row title="照片是否都在這支手機" tone={!counts ? 'info' : counts.cloudOnly === 0 ? 'ok' : 'warn'}>
            {!counts
              ? '檢查中…'
              : counts.cloudOnly === 0
                ? '照片都已在這支手機。'
                : `有 ${counts.cloudOnly} 張照片只在雲端、還沒下載到這支手機，匯出備份會略過。打開照片就會下載，下載後再備份才會包含。`}
          </Row>
        </ul>

        {v && (
          <div
            className={`mt-2 rounded-2xl p-3 text-xs leading-relaxed ring-1 ${v.ok ? 'bg-green-50 text-green-900 ring-green-200' : 'bg-red-50 text-red-900 ring-red-200'}`}
            role="status"
          >
            <p className="text-sm font-bold">{v.ok ? '備份已驗證 ✓' : '備份驗證不一致'}</p>
            <table className="mt-1 w-full text-left tabular-nums">
              <thead>
                <tr className="opacity-70">
                  <th className="font-normal">項目</th>
                  <th className="font-normal">本機</th>
                  <th className="font-normal">備份檔</th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ['入園', 'visits'],
                    ['完成紀錄', 'completions'],
                    ['帳目', 'ledger'],
                    ['照片（有原圖）', 'photos'],
                  ] as const
                ).map(([label, k]) => (
                  <tr key={k} className={v.expected[k] === v.actual[k] ? '' : 'font-bold'}>
                    <td>{label}</td>
                    <td>{v.expected[k]}</td>
                    <td>{v.actual[k]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!v.ok && <p className="mt-1">檔案仍已提供下載，建議稍後再匯出一次。</p>}
          </div>
        )}
      </div>
    </section>
  );
}
