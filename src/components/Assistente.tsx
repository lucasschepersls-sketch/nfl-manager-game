import { useGame } from '../state/store';
import { LISTA_TAREFAS, TAREFAS } from '../game/assistente';
import { DIFICULDADES, dificuldadeDe, type Dificuldade } from '../game/dificuldade';
import { Dobra } from './Dobra';

export function SeletorDificuldade({ valor, mudar }: { valor: Dificuldade; mudar: (d: Dificuldade) => void }) {
  return (
    <div>
      <div className="flex gap-1.5" role="radiogroup" aria-label="Dificuldade">
        {(Object.keys(DIFICULDADES) as Dificuldade[]).map(d => (
          <button key={d} role="radio" aria-checked={valor === d} className={`btn btn-sm flex-1 ${valor === d ? 'btn-gold' : 'btn-ghost'}`} onClick={() => mudar(d)}>{DIFICULDADES[d].label}</button>
        ))}
      </div>
      <p className="mt-1.5 text-[12.5px] leading-snug text-dim">{DIFICULDADES[valor].desc}</p>
    </div>
  );
}

/** O que a comissão faz por você, e a dificuldade da carreira. */
export function AssistentePainel() {
  const { st, dispatch } = useGame();
  const g = st.game!, feitas = LISTA_TAREFAS.filter(t => g.assistente?.[t]), suas = LISTA_TAREFAS.filter(t => !g.assistente?.[t]);
  const resumo = `${!feitas.length ? 'Você cuida de tudo' : !suas.length ? 'A comissão cuida das tarefas da semana' : `Com você: ${suas.map(t => TAREFAS[t].label.toLowerCase()).join(', ')}`} · ${DIFICULDADES[dificuldadeDe(g)].label}`;
  return (
    <>
      {g.assistente === undefined && g.settings.fase !== 'OFF' && (
        <div className="flex flex-wrap items-center gap-3 border border-gold/40 bg-gold/5 px-4 py-2.5 text-[13px]" data-convite-assistente>
          <span className="min-w-[220px] flex-1"><b>Novo: a comissão pode cuidar da semana por você.</b> <span className="text-dim">Titulares, treino, plano de jogo, vestiário e capitães. Você retoma qualquer uma quando quiser.</span></span>
          <button className="btn btn-sm btn-gold" onClick={() => dispatch({ type: 'ASSISTENTE', ligar: true })}>Deixar com a comissão</button>
          <button className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'ASSISTENTE', ligar: false })}>Eu cuido</button>
        </div>
      )}
      <Dobra id="assistente" titulo="Comissão e dificuldade" resumo={resumo}>
        <div className="grid gap-5 px-4 py-3.5 lg:grid-cols-[1.6fr_1fr]">
          <div>
            <p className="mb-2 text-[13px] text-dim">Marque o que a comissão faz antes de cada jogo. Se você mexer numa dessas tarefas, ela volta para você.</p>
            <div className="grid gap-x-5 gap-y-1.5 sm:grid-cols-2">
              {LISTA_TAREFAS.map(t => (
                <label key={t} className="flex cursor-pointer items-start gap-2 text-[13px]">
                  <input type="checkbox" className="mt-1" checked={!!g.assistente?.[t]} onChange={e => dispatch({ type: 'ASSISTENTE', tarefa: t, ligar: e.target.checked })} />
                  <span><b className="text-ink">{TAREFAS[t].label}</b> <span className="block text-[12.5px] leading-snug text-dim">{TAREFAS[t].desc}</span></span>
                </label>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 text-[13px] text-dim">Dificuldade da carreira</div>
            <SeletorDificuldade valor={dificuldadeDe(g)} mudar={nivel => dispatch({ type: 'DIFICULDADE', nivel })} />
          </div>
        </div>
      </Dobra>
    </>
  );
}

/** O que a comissão decidiu antes do último jogo e por quê. */
export function ComissaoFez() {
  const { st, dispatch } = useGame();
  const g = st.game!, r = g.relatorioComissao;
  if (!r || r.ano !== g.settings.temporada || !r.itens.length) return null;
  return (
    <div className="px-5 pb-2"><Dobra id="comissao-fez" painel={false} titulo="O que a comissão fez" resumo={r.itens.map(i => i.txt).join('. ')}>
      <ul className="space-y-2 pb-1.5 text-[13px]" data-comissao-fez>
        {r.itens.map((i, k) => { const t = i.tarefa; return (
          <li key={k} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="min-w-[200px] flex-1"><b className="text-ink">{i.txt}</b> <span className="text-dim">porque {i.porque}.</span></span>
            {t !== 'elenco' && g.assistente?.[t] && r.itens.findIndex(x => x.tarefa === t) === k && <button className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'ASSISTENTE', tarefa: t, ligar: false })}>Assumir {TAREFAS[t].label.toLowerCase()}</button>}
          </li>); })}
      </ul>
    </Dobra></div>
  );
}
