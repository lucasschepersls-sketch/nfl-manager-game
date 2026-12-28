/* Kit de gráficos em SVG puro: linha (com crosshair), barras horizontais, dispersão,
 * barras com marcador, faixa de calor e radar. Cores vêm das variáveis --series-* (index.css). */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** Largura real do contêiner, para o SVG desenhar em pixels (texto sempre do mesmo tamanho). */
function useWidth(fallback = 260) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(fallback);
  // mede antes de pintar: sem isso o gráfico nascia largo e a página pulava no celular
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    setW(Math.max(260, Math.round(el.clientWidth)));
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export const SERIES = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)'] as const;
const INK = (a: number) => `rgb(var(--ink-rgb) / ${a})`;

function niceTicks(min: number, max: number, n = 4) {
  if (min === max) { min -= 1; max += 1; }
  const raw = (max - min) / n;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= raw) ?? raw;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

/** Tooltip posicionado sobre o gráfico. */
function Tip({ x, y, w, children }: { x: number; y: number; w: number; children: ReactNode }) {
  const left = x > w - 160 ? undefined : x + 12;
  const right = x > w - 160 ? w - x + 12 : undefined;
  return <div className="chart-tip" style={{ left, right, top: Math.max(0, y - 10) }}>{children}</div>;
}

export function Legend({ items }: { items: { name: string; color: string; kind?: 'line' | 'rect' | 'dash' | 'dot' }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-dim">
      {items.map(i => (
        <span key={i.name} className="inline-flex items-center gap-1.5">
          {i.kind === 'rect' ? <span className="inline-block h-2.5 w-3 rounded-sm" style={{ background: i.color }} />
            : i.kind === 'dot' ? <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: i.color }} />
              : <span className="inline-block w-4" style={{ borderTop: `2px ${i.kind === 'dash' ? 'dashed' : 'solid'} ${i.color}` }} />}
          {i.name}
        </span>
      ))}
    </div>
  );
}

/* ================= linha ================= */
export interface LineSeries { name: string; color: string; values: (number | null)[]; dash?: boolean }
export function LineChart({ x, series, height = 200, fmt = v => String(Math.round(v)), yMin, yMax, refY, refLabel, xTitle, note }: {
  x: (string | number)[]; series: LineSeries[]; height?: number; fmt?: (v: number) => string;
  yMin?: number; yMax?: number; refY?: number; refLabel?: string; xTitle?: (i: number) => string; note?: (i: number) => ReactNode;
}) {
  const [ref, W] = useWidth();
  const [hi, setHi] = useState<number | null>(null);
  const H = height, L = 40, R = 64, T = 10, B = 24;
  const all = series.flatMap(s => s.values.filter((v): v is number => v != null)).concat(refY != null ? [refY] : []);
  if (!all.length || !x.length) return <p className="text-[13px] text-faint">Sem dados ainda.</p>;
  const ticks = niceTicks(yMin ?? Math.min(...all), yMax ?? Math.max(...all));
  const lo = ticks[0], hiV = ticks[ticks.length - 1];
  const px = (i: number) => L + (x.length === 1 ? (W - L - R) / 2 : (i / (x.length - 1)) * (W - L - R));
  const py = (v: number) => T + (1 - (v - lo) / (hiV - lo || 1)) * (H - T - B);
  const path = (vs: (number | null)[]) => vs.map((v, i) => v == null ? '' : `${i && vs[i - 1] != null ? 'L' : 'M'}${px(i)},${py(v)}`).join('');
  const passo = Math.max(1, Math.ceil(x.length / Math.max(3, Math.floor(W / 70))));
  const onMove = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((sx - L) / (W - L - R)) * (x.length - 1));
    setHi(Math.max(0, Math.min(x.length - 1, i)));
  };
  // rótulos no fim das linhas, afastados para não colidir
  const ends = series.map((s, k) => { const li = s.values.map((v, i) => v == null ? -1 : i).filter(i => i >= 0).pop() ?? -1; return { k, li, y: li >= 0 ? py(s.values[li]!) : 0 }; })
    .filter(e => e.li >= 0).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 13) ends[i].y = ends[i - 1].y + 13;
  const r = ref.current?.getBoundingClientRect();
  return (
    <div ref={ref} className="relative" onPointerMove={onMove} onPointerLeave={() => setHi(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block" role="img" aria-label={series.map(s => s.name).join(', ')}>
        {ticks.map(t => <g key={t}><line x1={L} x2={W - R} y1={py(t)} y2={py(t)} stroke={INK(0.08)} />
          <text x={L - 6} y={py(t) + 3.5} textAnchor="end" fontSize="10" fill={INK(0.55)}>{fmt(t)}</text></g>)}
        {refY != null && <g><line x1={L} x2={W - R} y1={py(refY)} y2={py(refY)} stroke={INK(0.35)} strokeDasharray="4 4" />
          {refLabel && <text x={L + 4} y={py(refY) - 4} fontSize="10" fill={INK(0.6)}>{refLabel}</text>}</g>}
        {x.map((lab, i) => i % passo === 0 || i === x.length - 1
          ? <text key={i} x={px(i)} y={H - 6} textAnchor="middle" fontSize="10" fill={INK(0.55)}>{lab}</text> : null)}
        {hi != null && <line x1={px(hi)} x2={px(hi)} y1={T} y2={H - B} stroke={INK(0.3)} />}
        {series.map(s => <path key={s.name} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2} strokeDasharray={s.dash ? '5 4' : undefined} strokeLinejoin="round" strokeLinecap="round" />)}
        {series.map(s => s.values.map((v, i) => v == null || (s.values.length > 24 && i !== hi) ? null
          : <circle key={s.name + i} cx={px(i)} cy={py(v)} r={i === hi ? 4.5 : 3} fill={s.color} stroke="var(--color-panel)" strokeWidth={2} />))}
        {ends.map(e => <text key={e.k} x={W - R + 6} y={e.y + 3.5} fontSize="10.5" fill={INK(0.8)}>{series[e.k].name.length > 10 ? series[e.k].name.slice(0, 10) + '…' : series[e.k].name}</text>)}
      </svg>
      {hi != null && r && (
        <Tip x={(px(hi) / W) * r.width} y={8} w={r.width}>
          <div className="mb-1 text-[11px] text-faint">{xTitle ? xTitle(hi) : x[hi]}</div>
          {series.map(s => s.values[hi] != null && <div key={s.name}><span className="k" style={{ background: s.color }} /><b>{fmt(s.values[hi]!)}</b> <span className="text-dim">{s.name}</span></div>)}
          {note?.(hi)}
        </Tip>
      )}
    </div>
  );
}

/* ================= barras horizontais ================= */
export interface BarRow { key: string; label: ReactNode; value: number; mine?: boolean; sub?: string; marker?: number }
export function BarRows({ rows, fmt = v => String(v), max, markerName }: { rows: BarRow[]; fmt?: (v: number) => string; max?: number; markerName?: string }) {
  const m = max ?? Math.max(1, ...rows.map(r => Math.max(r.value, r.marker ?? 0)));
  return (
    <div className="space-y-[2px]">
      {rows.map(r => (
        <div key={r.key} className="group grid grid-cols-[minmax(90px,38%)_1fr_auto] items-center gap-2 rounded px-1 py-[3px] text-[12.5px] hover:bg-panel2"
          title={`${r.sub ?? ''} ${fmt(r.value)}${r.marker != null && markerName ? ` · ${markerName} ${fmt(r.marker)}` : ''}`.trim()}>
          <span className={`min-w-0 truncate ${r.mine ? 'font-semibold text-ink' : 'text-dim'}`}>{r.label}</span>
          <span className="relative h-3.5">
            <span className="absolute inset-y-0 left-0 rounded-r-[4px]" style={{ width: `${(Math.max(0, r.value) / m) * 100}%`, background: r.mine ? 'var(--series-1)' : 'var(--series-neutral)' }} />
            {r.marker != null && <span className="absolute -inset-y-0.5 w-[2px] bg-ink" style={{ left: `calc(${(r.marker / m) * 100}% - 1px)` }} />}
          </span>
          <span className={`w-14 text-right font-mono tabular-nums ${r.mine ? 'text-ink' : 'text-dim'}`}>{fmt(r.value)}</span>
        </div>
      ))}
    </div>
  );
}

/* ================= dispersão ================= */
export interface Pt { id: string; x: number; y: number; label: string; sub?: string; mine?: boolean; rival?: boolean; onClick?: () => void }
export function Scatter({ pts, xName, yName, fmtX = v => String(v), fmtY = v => String(v), trend = true, height = 300 }: {
  pts: Pt[]; xName: string; yName: string; fmtX?: (v: number) => string; fmtY?: (v: number) => string; trend?: boolean | 'linear'; height?: number;
}) {
  const [ref, W] = useWidth();
  const [hi, setHi] = useState<Pt | null>(null);
  if (!pts.length) return <p className="text-[13px] text-faint">Sem jogadores neste filtro.</p>;
  const H = height, L = 44, R = 14, T = 10, B = 34;
  const xt = niceTicks(Math.min(...pts.map(p => p.x)), Math.max(...pts.map(p => p.x)));
  const yt = niceTicks(0, Math.max(...pts.map(p => p.y)));
  const px = (v: number) => L + ((v - xt[0]) / (xt[xt.length - 1] - xt[0] || 1)) * (W - L - R);
  const py = (v: number) => T + (1 - (v - yt[0]) / (yt[yt.length - 1] - yt[0] || 1)) * (H - T - B);
  // tendência: regressão exponencial simples (salário cresce rápido com a nota)
  let tr: string | null = null;
  if (trend === 'linear' && pts.length > 5) {
    // tendência linear: produção esperada para cada faixa de salário
    const n = pts.length, sx = pts.reduce((a, p) => a + p.x, 0), sy = pts.reduce((a, p) => a + p.y, 0);
    const sxx = pts.reduce((a, p) => a + p.x * p.x, 0), sxy = pts.reduce((a, p) => a + p.x * p.y, 0);
    const b = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1), a = (sy - b * sx) / n;
    const y0 = Math.max(yt[0], Math.min(yt[yt.length - 1], a + b * xt[0])), y1 = Math.max(yt[0], Math.min(yt[yt.length - 1], a + b * xt[xt.length - 1]));
    tr = `M${px(xt[0])},${py(y0)}L${px(xt[xt.length - 1])},${py(y1)}`;
  } else if (trend && pts.length > 5) {
    const ps = pts.filter(p => p.y > 0);
    const n = ps.length, sx = ps.reduce((a, p) => a + p.x, 0), sy = ps.reduce((a, p) => a + Math.log(p.y), 0);
    const sxx = ps.reduce((a, p) => a + p.x * p.x, 0), sxy = ps.reduce((a, p) => a + p.x * Math.log(p.y), 0);
    const b = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1), a = (sy - b * sx) / n;
    const xs = Array.from({ length: 30 }, (_, i) => xt[0] + (i / 29) * (xt[xt.length - 1] - xt[0]));
    tr = xs.map((v, i) => `${i ? 'L' : 'M'}${px(v)},${py(Math.min(yt[yt.length - 1], Math.exp(a + b * v)))}`).join('');
  }
  const r = ref.current?.getBoundingClientRect();
  const nivel = (p: Pt) => p.mine ? 2 : p.rival ? 1 : 0;
  const ordem = [...pts].sort((a, b) => nivel(a) - nivel(b));
  return (
    <div ref={ref} className="relative" onPointerLeave={() => setHi(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block" role="img" aria-label={`${yName} por ${xName}`}>
        {yt.map(t => <g key={t}><line x1={L} x2={W - R} y1={py(t)} y2={py(t)} stroke={INK(0.08)} /><text x={L - 6} y={py(t) + 3.5} textAnchor="end" fontSize="10" fill={INK(0.55)}>{fmtY(t)}</text></g>)}
        {xt.map(t => <text key={t} x={px(t)} y={H - 18} textAnchor="middle" fontSize="10" fill={INK(0.55)}>{fmtX(t)}</text>)}
        <text x={(L + W - R) / 2} y={H - 3} textAnchor="middle" fontSize="10.5" fill={INK(0.65)}>{xName}</text>
        {tr && <path d={tr} fill="none" stroke={INK(0.4)} strokeDasharray="5 4" strokeWidth={1.5} />}
        {ordem.map(p => (
          <g key={p.id} onPointerEnter={() => setHi(p)} onClick={p.onClick} style={{ cursor: p.onClick ? 'pointer' : undefined }}>
            <circle cx={px(p.x)} cy={py(p.y)} r={12} fill="transparent" />
            <circle cx={px(p.x)} cy={py(p.y)} r={p.mine ? 5 : p.rival ? 4.5 : 4} fill={p.mine ? 'var(--series-1)' : p.rival ? 'var(--series-2)' : 'var(--series-neutral)'} fillOpacity={p.mine || p.rival ? 1 : 0.7}
              stroke={hi?.id === p.id ? 'var(--color-ink)' : 'var(--color-panel)'} strokeWidth={hi?.id === p.id ? 2 : 1.5} />
          </g>
        ))}
      </svg>
      {hi && r && (
        <Tip x={(px(hi.x) / W) * r.width} y={(py(hi.y) / H) * r.height} w={r.width}>
          <div className="font-semibold">{hi.label}</div>
          {hi.sub && <div className="text-[11px] text-faint">{hi.sub}</div>}
          <div><b>{fmtY(hi.y)}</b> <span className="text-dim">{yName}</span> · <b>{fmtX(hi.x)}</b> <span className="text-dim">{xName}</span></div>
        </Tip>
      )}
    </div>
  );
}

/* ================= colunas verticais (com sinal) ================= */
export function Columns({ x, values, fmt = v => String(v), height = 150, xTitle }: { x: (string | number)[]; values: number[]; fmt?: (v: number) => string; height?: number; xTitle?: (i: number) => string }) {
  const [ref, W] = useWidth();
  const [hi, setHi] = useState<number | null>(null);
  if (!values.length) return <p className="text-[13px] text-faint">Sem dados ainda.</p>;
  const H = height, L = 40, R = 14, T = 8, B = 22;
  const yt = niceTicks(Math.min(0, ...values), Math.max(0, ...values));
  const py = (v: number) => T + (1 - (v - yt[0]) / (yt[yt.length - 1] - yt[0] || 1)) * (H - T - B);
  const slot = (W - L - R) / values.length;
  const bw = Math.min(slot, 44);
  const x0 = (i: number) => L + i * slot + (slot - bw) / 2;
  const passo = Math.max(1, Math.ceil(values.length / Math.max(3, Math.floor(W / 60))));
  const r = ref.current?.getBoundingClientRect();
  return (
    <div ref={ref} className="relative" onPointerLeave={() => setHi(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block" role="img">
        {yt.map(t => <g key={t}><line x1={L} x2={W - R} y1={py(t)} y2={py(t)} stroke={t === 0 ? INK(0.35) : INK(0.08)} /><text x={L - 6} y={py(t) + 3.5} textAnchor="end" fontSize="10" fill={INK(0.55)}>{fmt(t)}</text></g>)}
        {values.map((v, i) => {
          const y0 = py(0), y1 = py(v), h = Math.max(1, Math.abs(y1 - y0));
          return <g key={i} onPointerEnter={() => setHi(i)}>
            <rect x={L + i * slot} y={T} width={slot} height={H - T - B} fill="transparent" />
            <rect x={x0(i) + 1} y={Math.min(y0, y1)} width={Math.max(2, bw - 2)} height={h} rx={Math.min(4, bw / 3)}
              fill={v >= 0 ? 'var(--series-1)' : 'var(--series-2)'} opacity={hi == null || hi === i ? 1 : 0.6} />
            {(i % passo === 0 || i === values.length - 1) && <text x={x0(i) + bw / 2} y={H - 6} textAnchor="middle" fontSize="10" fill={INK(0.55)}>{x[i]}</text>}
          </g>;
        })}
      </svg>
      {hi != null && r && <Tip x={((x0(hi) + bw / 2) / W) * r.width} y={8} w={r.width}>
        <div className="text-[11px] text-faint">{xTitle ? xTitle(hi) : x[hi]}</div><b>{values[hi] > 0 ? '+' : ''}{fmt(values[hi])}</b>
      </Tip>}
    </div>
  );
}

/* ================= faixa de calor ================= */
export function HeatStrip({ rows, cols, cell, fmt, legend }: {
  rows: string[]; cols: string[]; cell: (r: number, c: number) => { v: number; n: number }; fmt: (v: number) => string; legend: [string, string];
}) {
  const data = rows.map((_, r) => cols.map((__, c) => cell(r, c)));
  const vs = data.flat().filter(d => d.n > 0).map(d => d.v);
  const lo = Math.min(0, ...vs), hi = Math.max(1, ...vs);
  const step = (v: number) => `var(--seq-${Math.max(0, Math.min(4, Math.round(((v - lo) / (hi - lo || 1)) * 4)))})`;
  return (
    <div>
      <div className="grid gap-[2px]" style={{ gridTemplateColumns: `minmax(80px,auto) repeat(${cols.length}, 1fr)` }}>
        <span />
        {cols.map(c => <span key={c} className="pb-1 text-center text-[10.5px] text-faint">{c}</span>)}
        {rows.map((rn, r) => [
          <span key={rn} className="pr-2 text-[12px] text-dim">{rn}</span>,
          ...cols.map((cn, c) => {
            const d = data[r][c];
            const forte = d.n > 0 && (d.v - lo) / (hi - lo || 1) > 0.55;
            return <span key={rn + cn} tabIndex={0} title={`${rn} · ${cn}: ${d.n ? fmt(d.v) : 'sem jogadas'} (${d.n} séries)`}
              className="flex h-10 items-center justify-center rounded-[4px] font-mono text-[11.5px] outline-offset-1 hover:outline hover:outline-2 hover:outline-ink focus:outline focus:outline-2 focus:outline-ink"
              style={{ background: d.n ? step(d.v) : 'var(--color-panel2)', color: forte ? '#fff' : 'var(--color-ink)' }}>
              {d.n ? fmt(d.v) : '–'}
            </span>;
          }),
        ])}
      </div>
      <div className="mt-2 flex items-center gap-2 text-[11px] text-faint">
        <span>{legend[0]}</span>{[0, 1, 2, 3, 4].map(i => <span key={i} className="h-2.5 w-6 rounded-sm" style={{ background: `var(--seq-${i})` }} />)}<span>{legend[1]}</span>
      </div>
    </div>
  );
}

/* ================= radar ================= */
export function Radar({ axes, series, min = 40, max = 99, size = 240 }: {
  axes: string[]; series: { name: string; color: string; values: number[]; dash?: boolean }[]; min?: number; max?: number; size?: number;
}) {
  const [hi, setHi] = useState<number | null>(null);
  const C = size / 2, R = size / 2 - 28, n = axes.length;
  const pt = (i: number, v: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const r = Math.max(0, Math.min(1, (v - min) / (max - min))) * R;
    return [C + r * Math.cos(a), C + r * Math.sin(a)] as const;
  };
  const poly = (vs: number[]) => vs.map((v, i) => pt(i, v).join(',')).join(' ');
  return (
    <div className="relative inline-block">
      <svg viewBox={`0 0 ${size} ${size}`} style={{ width: size, height: size }} role="img" aria-label={`Radar: ${series.map(s => s.name).join(' x ')}`}>
        {[0.25, 0.5, 0.75, 1].map(f => <polygon key={f} points={poly(axes.map(() => min + f * (max - min)))} fill="none" stroke={INK(0.1)} />)}
        {axes.map((a, i) => { const [x, y] = pt(i, max); const [lx, ly] = pt(i, max + (max - min) * 0.16);
          return <g key={a} onPointerEnter={() => setHi(i)} onPointerLeave={() => setHi(null)}>
            <line x1={C} y1={C} x2={x} y2={y} stroke={hi === i ? INK(0.5) : INK(0.1)} />
            <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize="10" fill={INK(0.75)} fontWeight={hi === i ? 700 : 500}>{a}</text>
          </g>; })}
        {series.map(s => <polygon key={s.name} points={poly(s.values)} fill={s.color} fillOpacity={0.12} stroke={s.color} strokeWidth={2} strokeDasharray={s.dash ? '4 3' : undefined} strokeLinejoin="round" />)}
      </svg>
      {hi != null && (
        <div className="chart-tip" style={{ left: 8, top: 8 }}>
          <div className="mb-1 text-[11px] text-faint">{axes[hi]}</div>
          {series.map(s => <div key={s.name}><span className="k" style={{ background: s.color }} /><b>{Math.round(s.values[hi])}</b> <span className="text-dim">{s.name}</span></div>)}
        </div>
      )}
    </div>
  );
}
