import { useMemo } from 'react';
import { playersOf } from '../game/season';
import type { GameState, Pos } from '../game/types';

const EIXOS: { rot: string; pos: Pos[] }[] = [
  { rot: 'QB', pos: ['QB'] }, { rot: 'RB', pos: ['RB'] }, { rot: 'WR', pos: ['WR'] }, { rot: 'TE', pos: ['TE'] },
  { rot: 'OL', pos: ['OL'] }, { rot: 'DL', pos: ['DL'] }, { rot: 'LB', pos: ['LB'] }, { rot: 'CB', pos: ['CB'] },
  { rot: 'S', pos: ['S'] }, { rot: 'K/P', pos: ['K', 'P'] },
];
const MIN = 50, MAX = 90;

function notas(g: GameState, teamId: string) {
  const tit = playersOf(g, teamId).filter(p => p.status === 'TIT');
  return EIXOS.map(e => {
    const l = tit.filter(p => e.pos.includes(p.pos)).map(p => p.ovr);
    return l.length ? l.reduce((a, b) => a + b, 0) / l.length : MIN;
  });
}

/** Radar dos titulares por unidade: seu time contra a média da liga. */
export function UnitRadar({ g, teamId }: { g: GameState; teamId: string }) {
  const { meu, liga, rank } = useMemo(() => {
    const todos = g.teams.map(t => ({ id: t.id, v: notas(g, t.id) }));
    const meu = todos.find(t => t.id === teamId)!.v;
    const liga = EIXOS.map((_, i) => todos.reduce((s, t) => s + t.v[i], 0) / todos.length);
    const rank = EIXOS.map((_, i) => todos.filter(t => t.v[i] > meu[i]).length + 1);
    return { meu, liga, rank };
  }, [g, teamId]);
  const R = 96, C = 130, n = EIXOS.length;
  const pt = (i: number, v: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const r = (Math.max(0, Math.min(1, (v - MIN) / (MAX - MIN)))) * R;
    return [C + r * Math.cos(a), C + r * Math.sin(a)] as const;
  };
  const poly = (vs: number[]) => vs.map((v, i) => pt(i, v).join(',')).join(' ');
  return (
    <div className="flex flex-wrap items-center gap-4">
      <svg viewBox="0 0 260 260" className="h-[260px] w-[260px] shrink-0" role="img" aria-label="Radar das unidades contra a média da liga">
        {[60, 70, 80, 90].map(v => <polygon key={v} points={poly(EIXOS.map(() => v))} fill="none" className="stroke-line2" strokeWidth={1} />)}
        {EIXOS.map((_, i) => { const [x, y] = pt(i, MAX); return <line key={i} x1={C} y1={C} x2={x} y2={y} className="stroke-line2" strokeWidth={1} />; })}
        <polygon points={poly(liga)} fill="none" className="stroke-dim" strokeWidth={1.5} strokeDasharray="4 3" />
        <polygon points={poly(meu)} className="fill-gold/25 stroke-gold" strokeWidth={2} />
        {EIXOS.map((e, i) => {
          const [x, y] = pt(i, MAX + 7);
          const cor = rank[i] <= 8 ? 'fill-grass' : rank[i] >= 25 ? 'fill-blood' : 'fill-ink';
          return <text key={e.rot} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className={`${cor} text-[11px] font-semibold`}>{e.rot}</text>;
        })}
      </svg>
      <div className="min-w-[180px] flex-1 text-[12.5px]">
        <div className="mb-2 flex gap-4 text-[12px] text-dim">
          <span className="flex items-center gap-1.5"><span className="inline-block h-2 w-4 rounded-sm bg-gold" /> Seu time</span>
          <span className="flex items-center gap-1.5"><span className="inline-block w-4 border-t-2 border-dashed border-dim" /> Média da liga</span>
        </div>
        <table className="w-full">
          <tbody>
            {EIXOS.map((e, i) => {
              const d = meu[i] - liga[i];
              return (
                <tr key={e.rot} className="border-b border-line2 last:border-0">
                  <td className="py-0.5 font-semibold text-ink">{e.rot}</td>
                  <td className="text-right font-mono">{meu[i].toFixed(0)}</td>
                  <td className={`w-12 text-right font-mono ${d >= 2 ? 'text-grass' : d <= -2 ? 'text-blood' : 'text-faint'}`}>{d >= 0 ? '+' : ''}{d.toFixed(1)}</td>
                  <td className="w-12 text-right text-faint">{rank[i]}º</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
