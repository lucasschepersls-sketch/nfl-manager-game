/** Aviso que segura o jogo quando uma troca deixa o elenco acima do limite. */
import { useEffect, useRef, useState } from 'react';
import { useGame } from '../state/store';
import { dispensaveis, sobraDaTroca } from '../game/excesso';
import { ROSTER_MAX } from '../game/data';
import { soNoAnoQueVem } from '../game/injuries';
import { fmtM } from '../game/season';
import { Ovr, PosBadge } from './ui';

const NA_VISTA = 6;
export function ExcessoElenco() {
  const { st, dispatch } = useGame(), g = st.game, n = g ? sobraDaTroca(g) : 0, [tudo, setTudo] = useState(false), caixa = useRef<HTMLDivElement>(null);
  useEffect(() => { if (n) caixa.current?.focus(); else setTudo(false); }, [n > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!g || !n) return null;
  const l = dispensaveis(g), ver = tudo ? l : l.slice(0, NA_VISTA);
  const trava = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const b = [...caixa.current!.querySelectorAll<HTMLElement>('button')], i = b.indexOf(document.activeElement as HTMLElement);
    if (e.shiftKey ? i <= 0 : i === b.length - 1) { e.preventDefault(); b[e.shiftKey ? b.length - 1 : 0]?.focus(); }
  };
  return (
    <div className="card-backdrop fixed inset-0 z-[75] flex items-center justify-center p-3" data-excesso={n}>
      <div ref={caixa} tabIndex={-1} onKeyDown={trava} role="dialog" aria-modal="true" aria-labelledby="ex-t" className="flex max-h-[calc(100dvh-24px)] w-full max-w-[560px] flex-col rounded-xl border border-line bg-panel shadow-2xl outline-none">
        <div className="px-5 pb-3 pt-5">
          <h2 id="ex-t" className="font-hand text-[24px] leading-tight text-ink">{n === 1 ? 'Falta tirar 1 jogador' : `Falta tirar ${n} jogadores`}</h2>
          <p className="mt-1 text-[13.5px] text-dim">A troca deixou o elenco com {ROSTER_MAX + n} ativos, e o limite é {ROSTER_MAX}. O jogo segue quando você resolver isso.</p>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto border-y border-line2">{ver.map(({ p, livra, saida }) => (
          <li key={p.id} className="flex items-center gap-2 border-b border-line2 px-5 py-2 text-[13px] last:border-0">
            <PosBadge pos={p.pos} /><Ovr v={p.ovr} />
            <span className="min-w-0 flex-1"><b className="block truncate font-semibold text-ink">{p.nome}</b>
              <span className="block text-[11.5px] text-faint">{p.idade} anos, {p.status === 'TIT' ? 'titular' : 'reserva'}{saida === 'ir' ? `, ${soNoAnoQueVem(g, p.lesao) ? 'fora do resto da temporada' : `fora por ${p.lesao} semanas`}` : saida === 'ps' ? '' : livra >= 0 ? `, libera ${fmtM(livra)} no cap` : `, custa ${fmtM(-livra)} no cap`}</span></span>
            <button className="btn btn-sm btn-ghost shrink-0" aria-label={`${saida === 'ir' ? 'Pôr no IR' : saida === 'ps' ? 'Mandar ao practice squad' : 'Dispensar'}: ${p.nome}`}
              onClick={() => dispatch(saida === 'ir' ? { type: 'IR', playerId: p.id } : saida === 'ps' ? { type: 'PS_REBAIXAR', playerId: p.id } : { type: 'RELEASE', playerId: p.id })}>{saida === 'ir' ? 'Pôr no IR' : saida === 'ps' ? 'Practice squad' : 'Dispensar'}</button>
          </li>))}</ul>
        <div className="flex flex-wrap items-center gap-2 px-5 py-3">
          {l.length > NA_VISTA && <button className="btn btn-sm btn-ghost" aria-expanded={tudo} onClick={() => setTudo(!tudo)}>{tudo ? 'Mostrar menos' : `Ver os ${l.length}`}</button>}
          {st.undo && <button className="btn btn-sm btn-ghost ml-auto" onClick={() => dispatch({ type: 'UNDO' })}>Desfazer {st.undo.label}</button>}
        </div>
      </div>
    </div>
  );
}
