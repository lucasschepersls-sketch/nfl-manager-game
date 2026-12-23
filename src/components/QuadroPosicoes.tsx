/** Quantos jogadores você tem em cada posição e onde falta gente: acompanha as assinaturas e as escolhas do draft. */
import { useMemo } from 'react';
import type { GameState, Pos } from '../game/types';
import { quadroPosicoes } from '../game/offseason';

export function QuadroPosicoes({ g, sel, onSel }: { g: GameState; sel: Pos | 'ALL'; onSel: (p: Pos | 'ALL') => void }) {
  const q = useMemo(() => quadroPosicoes(g), [g]), faltam = q.filter(x => x.tem < x.alvo), total = q.reduce((a, x) => a + x.tem, 0);
  return (
    <div className="panel px-3 py-3" data-quadro>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[13px]">
        <b className="text-ink">Seu elenco por posição</b>
        <span className={faltam.length ? 'text-blood' : 'text-grass'}>{faltam.length ? `Falta: ${faltam.map(x => `${x.alvo - x.tem} ${x.pos}`).join(', ')}` : 'Nenhuma posição abaixo do ideal'}</span>
        <span className="ml-auto text-[12px] text-faint">{total} jogadores ativos</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 xl:grid-cols-11">
        {q.map(x => { const falta = x.alvo - x.tem, on = sel === x.pos; return (
          <button key={x.pos} type="button" data-pos={x.pos} aria-pressed={on} onClick={() => onSel(on ? 'ALL' : x.pos)}
            aria-label={`${x.pos}: ${x.tem} de ${x.alvo}${falta > 0 ? `, ${falta === 1 ? 'falta' : 'faltam'} ${falta}` : ''}${x.propostas ? `, ${x.propostas} em proposta` : ''}. Filtrar a lista`}
            className={`rounded-md border px-2 py-1.5 text-left transition-colors ${on ? 'border-gold bg-gold/10' : falta > 0 ? 'border-blood/60 bg-blood/5 hover:border-blood' : 'border-line2 bg-panel2 hover:border-line'}`}>
            <span className="flex items-baseline justify-between gap-1"><b className="text-[12.5px] text-dim">{x.pos}</b><span className="tabular-nums"><b className={`text-[17px] ${falta > 0 ? 'text-blood' : 'text-ink'}`}>{x.tem}</b><span className="text-[11.5px] text-faint">/{x.alvo}</span></span></span>
            <span className="block whitespace-nowrap text-[11px] text-faint">{x.propostas ? <span className="text-goldhi">+{x.propostas} em proposta</span> : x.melhor ? `melhor ${x.melhor}` : 'ninguém'}</span>
          </button>); })}
      </div>
      <p className="mt-1.5 text-[11.5px] text-faint">Quantos você tem e o ideal por posição. Toque para filtrar a lista.</p>
    </div>
  );
}
