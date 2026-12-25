import { useEffect, useState } from 'react';
import { officialCropFraction } from '../../config/defaults';
import { useBlobUrl } from '../../hooks/useBlobUrl';
import { classifyOfficialImage, type OfficialImageKind } from '../../lib/officialMap';
import type { Floor } from '../../types/models';

/** 讀出本機官方圖的種類（裁切圖／整頁圖）；尚未讀完時回傳 null */
export function useOfficialImage(floor: Floor, blobId: string | null): { url: string; kind: OfficialImageKind } | null {
  const url = useBlobUrl(blobId);
  const [dims, setDims] = useState<{ url: string; w: number; h: number } | null>(null);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    const img = new Image();
    img.onload = () => alive && setDims({ url, w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => alive && setDims({ url, w: 0, h: 0 });
    img.src = url;
    return () => {
      alive = false;
    };
  }, [url]);
  if (!url || dims?.url !== url) return null;
  return { url, kind: classifyOfficialImage(floor, dims.w, dims.h) };
}

/**
 * 使用者在「這支手機」自行載入的官方地圖，圖檔只存在 IndexedDB，不在網站裡。
 * 顯示範圍固定為 OFFICIAL_CROP_FRAMES：
 * - 已裁好的圖（kind=crop／unknown）直接填滿，不再裁切；
 * - 舊的整頁圖（kind=page）依同一個框裁切。
 * 容器長寬比由呼叫端依該框設定。
 */
export function OfficialMapImage({ floor, url, kind }: { floor: Floor; url: string; kind: OfficialImageKind }) {
  const f = officialCropFraction(floor);
  return (
    <div className="absolute inset-0 overflow-hidden bg-white">
      <img
        src={url}
        alt={`${floor} 樓官方地圖（本機）`}
        draggable={false}
        className="absolute max-w-none select-none"
        style={
          kind === 'page'
            ? { width: `${100 / f.width}%`, left: `${(-f.left / f.width) * 100}%`, top: `${(-f.top / f.height) * 100}%` }
            : { width: '100%', height: '100%', left: 0, top: 0 }
        }
      />
    </div>
  );
}
