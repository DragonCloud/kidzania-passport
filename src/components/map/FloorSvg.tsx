import { frameSize } from '../../config/defaults';
import type { Floor } from '../../types/models';
import { FLOOR_LAYOUT, designToFrame, type Box } from './floorLayout';

/**
 * 自繪 1F／2F 平面示意底圖（俯視、方正外框；參考官方地圖位置自行重畫，不含任何官方圖檔）。
 * 場館外框、街道、廣場的配置在 floorLayout.ts；圖釘位置由 jobs/facilities 的 x,y 決定。
 * viewBox 寬固定 1000，高依官方取景框比例換算，讓 x,y（0–1）可直接對應。
 */
export const VIEW_W = 1000;
export function viewH(floor: Floor): number {
  const { width, height } = frameSize(floor);
  return Math.round((VIEW_W * height) / width);
}

const TONE = {
  kids: { fill: '#fde7f0', stroke: '#f4b6cf', text: '#b04b7a' },
  food: { fill: '#fff1d6', stroke: '#f3d39a', text: '#a26a00' },
  plaza: { fill: '#e6f4ea', stroke: '#b5dcc0', text: '#2f7a4a' },
};
const BOX = {
  job: { fill: '#fffdf8', stroke: '#c9b48a', text: '#8a7550' },
  fac: { fill: '#fff0d2', stroke: '#e3b866', text: '#a26a00' },
  kids: { fill: '#fff3f8', stroke: '#eda7c4', text: '#b04b7a' },
  service: { fill: '#e8f1fb', stroke: '#a9c6e4', text: '#3d6a99' },
  plain: { fill: '#f6efe2', stroke: '#ddd0b6', text: '#b3a58e' },
} as const;

export function FloorSvg({ floor }: { floor: Floor }) {
  const H = viewH(floor);
  const L = FLOOR_LAYOUT[floor];
  const accent = floor === 1 ? '#e8572a' : '#0d9488';
  const px = (dx: number, dy: number) => {
    const f = designToFrame(floor, dx, dy);
    return { x: f.x * VIEW_W, y: f.y * H };
  };
  /** design 長度 → viewBox 長度（x、y 比例相同） */
  const len = (d: number) => px(d, 0).x - px(0, 0).x;
  const rect = (r: readonly [number, number, number, number]) => {
    const a = px(r[0], r[1]);
    const b = px(r[2], r[3]);
    return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
  };
  const path = (pts: number[]) => {
    const out: string[] = [];
    for (let i = 0; i < pts.length; i += 2) {
      const p = px(pts[i]!, pts[i + 1]!);
      out.push(`${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    }
    return out.join(' ') + ' Z';
  };
  // floor 字串（M x,y H x V y …）轉成 viewBox 路徑
  const floorPath = (() => {
    const tokens = L.floor.match(/[MHVZ][^MHVZ]*/g) ?? [];
    let cx = 0;
    let cy = 0;
    const out: string[] = [];
    for (const t of tokens) {
      const c = t[0]!;
      const n = t.slice(1).trim().split(/[ ,]+/).filter(Boolean).map(Number);
      if (c === 'M') [cx, cy] = [n[0]!, n[1]!];
      else if (c === 'H') cx = n[0]!;
      else if (c === 'V') cy = n[0]!;
      else {
        out.push('Z');
        continue;
      }
      const p = px(cx, cy);
      out.push(`${c === 'M' ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    }
    return out.join(' ');
  })();

  const label = (b: Box) => {
    const { x, y, w, h } = rect(b.r);
    const col = BOX[b.kind].text;
    const out = [];
    const fs = b.text.length > 2 ? 12 : 14;
    const tw = b.text.length * fs * 0.62;
    if (b.text && w > tw + 6) {
      const at = b.at ?? 'bl';
      const right = at === 'tr' || at === 'br';
      const top = at === 'tl' || at === 'tr';
      out.push(
        <text
          key="t"
          x={right ? x + w - 4 : x + 4}
          y={top ? y + fs + 1 : y + h - 5}
          textAnchor={right ? 'end' : 'start'}
          fontSize={fs}
          fontWeight="800"
          fill={col}
          opacity="0.85"
        >
          {b.text}
        </text>,
      );
    }
    if (b.name && w > b.name.length * 13 + 8 && h > 40) {
      out.push(
        <text key="n" x={x + w / 2} y={y + h - 5} textAnchor="middle" fontSize="12" fontWeight="700" fill={col} opacity="0.7">
          {b.name}
        </text>,
      );
    }
    return out;
  };

  return (
    <svg viewBox={`0 0 ${VIEW_W} ${H}`} className="block h-auto w-full select-none" role="img" aria-label={`${floor} 樓平面示意圖`} data-testid={`floor-svg-${floor}`}>
      <rect x="0" y="0" width={VIEW_W} height={H} fill="#f6efe2" />

      {/* 地面 */}
      <path d={floorPath} fillRule="evenodd" fill="#fbf3e3" stroke="#d8c7a6" strokeWidth="3" strokeLinejoin="round" data-layer="floor" />

      {/* 廣場、座位區、幼兒區 */}
      {L.zones.map((z, i) => {
        const t = TONE[z.tone];
        const common = { fill: t.fill, stroke: t.stroke, strokeWidth: 2, strokeDasharray: '6 5', opacity: z.tone === 'plaza' ? 0.7 : 1 };
        const lab = z.labelAt ? px(z.labelAt[0], z.labelAt[1]) : null;
        return (
          <g key={i} data-layer="zone">
            {z.poly ? <path d={path(z.r as number[])} strokeLinejoin="round" {...common} /> : (() => {
              const r = rect(z.r as unknown as [number, number, number, number]);
              return <rect x={r.x} y={r.y} width={r.w} height={r.h} rx="10" {...common} />;
            })()}
            {z.label && lab && (
              <text x={lab.x} y={lab.y} fontSize="14" fontWeight="800" fill={t.text}>
                {z.label}
              </text>
            )}
          </g>
        );
      })}

      {/* 街道 */}
      {L.road &&
        (() => {
          const o = rect(L.road.outer);
          const rad = len(L.road.radius);
          return (
            <g data-layer="road">
              <rect x={o.x} y={o.y} width={o.w} height={o.h} rx={rad} fill="#e3dccd" stroke="#cfc4ae" strokeWidth="2" />
              <rect x={o.x + len(22)} y={o.y + len(22)} width={o.w - len(44)} height={o.h - len(44)} rx={rad * 0.7} fill="none" stroke="#fbf3e3" strokeWidth="1.5" strokeDasharray="9 9" />
              {L.road.islands.map((r, i) => {
                const b = rect(r);
                return <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx={len(26)} fill="#fbf3e3" stroke="#cfc4ae" strokeWidth="2" />;
              })}
              {(L.crosswalks ?? []).map(([cx, cy, dir], i) => {
                const c = px(cx, cy);
                const bars = [-9, -3, 3, 9];
                return (
                  <g key={i} stroke="#fffaf1" strokeWidth="2.5" opacity="0.9">
                    {bars.map((d) => (dir === 'h' ? <line key={d} x1={c.x + d * 1.6} y1={c.y - 9} x2={c.x + d * 1.6} y2={c.y + 9} /> : <line key={d} x1={c.x - 9} y1={c.y + d * 1.6} x2={c.x + 9} y2={c.y + d * 1.6} />))}
                  </g>
                );
              })}
            </g>
          );
        })()}

      {/* 羅盤廣場 */}
      {L.compass &&
        (() => {
          const c = px(L.compass.cx, L.compass.cy);
          const r = len(L.compass.r);
          return (
            <g data-layer="compass">
              <circle cx={c.x} cy={c.y} r={r} fill={TONE.plaza.fill} stroke={TONE.plaza.stroke} strokeWidth="3" />
              <circle cx={c.x} cy={c.y} r={r * 0.5} fill="none" stroke={TONE.plaza.stroke} strokeWidth="2" />
              <path d={`M${c.x},${c.y - r * 0.9} L${c.x + r * 0.16},${c.y} L${c.x},${c.y + r * 0.9} L${c.x - r * 0.16},${c.y} Z M${c.x - r * 0.9},${c.y} L${c.x},${c.y - r * 0.16} L${c.x + r * 0.9},${c.y} L${c.x},${c.y + r * 0.16} Z`} fill={TONE.plaza.stroke} opacity="0.7" />
              <text x={c.x} y={c.y + r + 18} textAnchor="middle" fontSize="15" fontWeight="800" fill={TONE.plaza.text}>
                {L.compass.label}
              </text>
            </g>
          );
        })()}

      {/* 場館外框 */}
      <g data-layer="boxes">
        {L.boxes.map((b) => {
          const { x, y, w, h } = rect(b.r);
          const t = BOX[b.kind];
          return (
            <g key={b.id} data-box={b.id}>
              <rect x={x} y={y} width={w} height={h} rx="4" fill={t.fill} stroke={t.stroke} strokeWidth="2" />
              {label(b)}
            </g>
          );
        })}
      </g>

      {/* 樓梯／電梯 */}
      {(L.stairs ?? []).map((s, i) => {
        const { x, y, w, h } = rect(s.r);
        return (
          <g key={i} data-layer="stairs">
            <rect x={x} y={y} width={w} height={h} rx="4" fill="#e3f2e8" stroke="#8cc3a0" strokeWidth="2" />
            <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" fontSize="11" fontWeight="800" fill="#2f7a4a">
              {s.text}
            </text>
          </g>
        );
      })}

      {/* 入口／出口 */}
      {(L.gates ?? []).map((g, i) => {
        const a = px(g.x, g.y);
        const b = px(g.x, g.toY);
        const sign = g.dir === 'down' ? 1 : -1;
        return (
          <g key={i} data-layer="gate">
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={accent} strokeWidth="5" strokeLinecap="round" />
            <path d={`M${b.x - 9},${b.y - sign * 12} L${b.x},${b.y} L${b.x + 9},${b.y - sign * 12}`} fill="none" stroke={accent} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <g transform={`translate(${a.x} ${a.y + (g.dir === 'down' ? -4 : 4)})`}>
              <rect x="-30" y="-15" width="60" height="30" rx="15" fill={accent} />
              <text y="5.5" textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff">
                {g.text}
              </text>
            </g>
          </g>
        );
      })}

      <text x={VIEW_W - 28} y={H - 14} textAnchor="end" fontSize="13" fill="#a8997f">
        {floor}F 示意圖・依官方地圖位置繪製
      </text>
      <text x="30" y="100" fontSize="46" fontWeight="900" fill={accent} opacity="0.18">
        {floor}F
      </text>
    </svg>
  );
}
