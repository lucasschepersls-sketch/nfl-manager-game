import type { GameState } from '../game/types';
import { rotuloSemana, type SemanaRetro } from '../game/retrospectiva';
import { teamById } from '../game/season';
import { Legend, LineChart, SERIES } from './charts';

/** Moral, avaliação da diretoria e resultados, semana a semana. */
export function GraficoTemporada({ g, l }: { g: GameState; l: SemanaRetro[] }) {
  const res = (r: SemanaRetro) => !r.jogo ? null : r.jogo.meu > r.jogo.deles ? 'V' : r.jogo.meu < r.jogo.deles ? 'D' : 'E';
  const series = [{ name: 'Moral', color: SERIES[0], values: l.map(r => r.moral as number | null) },
    ...(l.some(r => r.nota != null) ? [{ name: 'Diretoria', color: SERIES[1], values: l.map(r => r.nota ?? null) }] : [])];
  return (
    <div data-grafico-temporada>
      <Legend items={series.map(x => ({ name: x.name === 'Moral' ? 'Moral média do elenco' : 'Avaliação da diretoria', color: x.color }))} />
      <LineChart x={l.map(rotuloSemana)} series={series} yMin={20} yMax={100} height={190}
        note={i => { const j = l[i].jogo; return <div>{j ? `${{ V: 'Vitória', D: 'Derrota', E: 'Empate' }[res(l[i])!]} por ${j.meu} a ${j.deles} ${j.casa ? 'contra' : 'fora, contra'} o ${teamById(g, j.opp).sigla}` : 'Folga'}</div>; }} />
      <div className="mt-1 flex flex-wrap gap-1" aria-label="Resultados">
        {l.map((r, i) => { const x = res(r); return <span key={i} className={`inline-flex min-w-[34px] flex-col items-center border border-line2 px-1 py-0.5 text-[11px] ${x === 'V' ? 'text-grass' : x === 'D' ? 'text-blood' : 'text-faint'}`}>
          <b>{x ?? '–'}</b><span className="text-[10px] text-faint">{r.jogo ? teamById(g, r.jogo.opp).sigla : 'folga'}</span></span>; })}
      </div>
    </div>
  );
}
