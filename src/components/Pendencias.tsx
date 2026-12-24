import { useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from '../state/store';
import { pendencias, type Destino, type Pendencia } from '../game/pendencias';
import { abrirDobra } from './Dobra';

/** Aba que a tela de trocas deve abrir quando a pendência leva até ela. */
let abaPedida: string | undefined;
export const pegarAba = () => { const a = abaPedida; abaPedida = undefined; return a; };

export function useAgir() {
  const { st, dispatch } = useGame();
  return (d: Destino) => {
    if ('acao' in d) dispatch({ type: 'REUNIAO', orcamento: 'normal', meta: 'aceitar', pedido: 'nenhum' });
    else if ('cartao' in d) dispatch({ type: 'OPEN_CARD', playerId: d.cartao });
    else if ('dobra' in d) {
      if (st.screen !== 'home') dispatch({ type: 'SCREEN', screen: 'home' });
      setTimeout(() => { abrirDobra(d.dobra); setTimeout(() => document.getElementById(`dobra-${d.dobra}`)?.scrollIntoView({ behavior: 'smooth' }), 60); }, 60);
    } else {
      abaPedida = d.aba; dispatch({ type: 'SCREEN', screen: d.tela });
      if (d.aba) window.dispatchEvent(new Event('tagm-aba'));
    }
  };
}

export function LinhaPendencia({ i, agir }: { i: Pendencia; agir: (d: Destino) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 border-b border-line2 px-4 py-2 text-[13px] last:border-b-0">
      <span className={`h-2 w-2 shrink-0 rounded-full ${i.tom === 'agora' ? 'bg-blood' : 'bg-gold'}`} />
      <span className="min-w-[130px] flex-1">{i.txt}</span>
      {i.alt && <button className="btn btn-sm btn-gold shrink-0" onClick={() => agir(i.alt!.vai)}>{i.alt.txt}</button>}
      <button className="btn btn-sm btn-ghost shrink-0" onClick={() => agir(i.vai)}>{i.botao}</button>
    </div>
  );
}

/** Botão do topo: tudo o que espera você, de qualquer tela. */
export function BotaoPendencias() {
  const { st } = useGame();
  const g = st.game!, [aberto, setAberto] = useState(false), agir = useAgir(), caixa = useRef<HTMLDivElement>(null);
  const l = useMemo(() => pendencias(g), [g]), agora = l.filter(i => i.tom === 'agora'), depois = l.filter(i => i.tom === 'depois');
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); }, esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('mousedown', fora); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); };
  }, [aberto]);
  const ir = (d: Destino) => { if (!('acao' in d)) setAberto(false); agir(d); };
  const bloco = (titulo: string, itens: Pendencia[]) => itens.length > 0 && (
    <section><h3 className="px-4 pb-1 pt-3 text-[12.5px] font-semibold text-dim">{titulo}</h3>{itens.map(i => <LinhaPendencia key={i.k} i={i} agir={ir} />)}</section>
  );
  return (
    <div ref={caixa} className="sm:relative">
      <button className="btn btn-sm btn-ghost" data-pendencias aria-expanded={aberto} aria-label={l.length ? `${l.length} coisa${l.length > 1 ? 's' : ''} para resolver` : 'Nada para resolver'} title="O que falta fazer" onClick={() => setAberto(!aberto)}>
        <span className="hidden xl:inline">A fazer</span>
        <span className={`min-w-[18px] rounded-full px-1.5 text-center text-[12px] font-semibold tabular-nums ${agora.length ? 'bg-blood text-white' : l.length ? 'bg-gold text-white' : 'text-grass'}`}>{l.length || '✓'}</span>
      </button>
      {aberto && (
        <div className="absolute right-0 top-full z-50 mt-1 max-h-[70vh] w-[420px] overflow-y-auto rounded-lg border border-line bg-panel pb-1 text-left shadow-xl max-sm:left-3 max-sm:right-3 max-sm:w-auto" role="region" aria-label="O que falta fazer" data-lista-pendencias>
          {!l.length && <p className="px-4 py-4 text-[13px] text-dim">Nada pendente. Pode avançar.</p>}
          {bloco('Antes de avançar', agora)}{bloco('Quando quiser', depois)}
        </div>
      )}
    </div>
  );
}
