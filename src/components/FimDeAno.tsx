import { useGame } from '../state/store';
import { letraAno, prioridades } from '../game/fimDeAno';
import { teamById } from '../game/season';
import { Panel } from './ui';

export const COR_NOTA: Record<string, string> = { A: 'text-grass border-grass/60', B: 'text-grass border-grass/60', C: 'text-gold border-gold/60', D: 'text-blood border-blood/60', F: 'text-blood border-blood/60' };
export const Nota = ({ n, grande }: { n: string; grande?: boolean }) => <span className={`grid shrink-0 place-items-center border-2 font-disp font-extrabold ${grande ? 'h-16 w-16 text-[34px]' : 'h-7 w-7 text-[14px]'} ${COR_NOTA[n]}`}>{n}</span>;

const FRASE: Record<string, string> = { A: 'Um ano para lembrar.', B: 'Um bom ano.', C: 'Um ano mediano.', D: 'Um ano abaixo do esperado.', F: 'Um ano para esquecer.' };

/** Fim de temporada: como foi o ano e o que fazer primeiro na offseason. */
export function FimDeAno() {
  const { st, dispatch } = useGame();
  const g = st.game!, ano = g.settings.temporada, b = g.notasAno?.find(x => x.ano === ano), ant = (g.notasAno ?? []).filter(x => x.ano < ano).slice(-4), camp = g.campeoes.find(c => c.temporada === ano), dono = camp && teamById(g, camp.teamId), sb = g.matches.find(m => m.fase === 'PO' && m.rodada === 4 && m.jogada);
  const lista = prioridades(g);
  return (
    <div className="grid gap-4 lg:grid-cols-2" data-fim-de-ano>
      <Panel title={`Seu ${ano}`}>
        {b ? <>
          <div className="flex items-center gap-4">
            <Nota n={b.nota} grande />
            <div className="text-[13px] text-dim"><div className="text-[15px] font-semibold text-ink">{FRASE[b.nota]}</div>
              {ant.length > 0 && <div className="mt-0.5">Antes: {ant.map(x => `${x.ano} ${x.nota}`).join(', ')}</div>}</div>
          </div>
          <ul className="mt-3.5 space-y-1.5 border-t border-line2 pt-3 text-[13px]">
            {b.areas.map(x => <li key={x.area} className="flex items-center gap-2.5"><Nota n={letraAno(x.pts)} /><b className="w-[92px] shrink-0 text-ink">{x.area}</b><span className="min-w-0 text-dim">{x.txt}</span></li>)}
          </ul>
        </> : <p className="text-[13px] text-dim">A nota do ano começa a contar a partir da próxima temporada desta carreira.</p>}
        {dono && <p className="mt-3 border-t border-line2 pt-3 text-[13px] text-dim">Campeão: <b className="text-ink">{dono.cidade} {dono.nome}</b>{sb && ` (${teamById(g, sb.casa).sigla} ${sb.placarCasa}–${sb.placarFora} ${teamById(g, sb.fora).sigla})`}.</p>}
      </Panel>
      <Panel title="Por onde começar" pad={false}>
        <ol data-prioridades>
          {lista.map((p, i) => (
            <li key={p.titulo} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line2 px-4 py-3 last:border-b-0">
              <span className="font-hand w-5 shrink-0 text-[24px] leading-none text-gold">{i + 1}</span>
              <div className="min-w-[170px] flex-1 text-[13px]"><b className="text-[14px] text-ink">{p.titulo}</b><div className="text-dim">{p.porque}</div></div>
              <button className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'SCREEN', screen: p.tela })}>{p.botao}</button>
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}
