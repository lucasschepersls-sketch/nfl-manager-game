import { useGame } from '../state/store';
import { Panel } from '../components/ui';
import { PressActions } from '../components/PressActions';
import { coletivaPendente, soNaMidia } from '../game/messaging';
import { nivelRelacao, reporteres } from '../game/press';
import { usePersistentState } from '../state/persist';
import type { NewsItem } from '../game/types';

const MANCHETES = new Set(['ENTREVISTA', 'IMPRENSA', 'REENCONTRO', 'MANCHETE', 'PRESSÃO', 'REPUTAÇÃO', 'RIVALIDADE', 'HOLDOUT', 'MARCO', 'RECORDE']);
const quando = (n: { season?: number; week?: number }, ano: number) =>
  `${n.season != null && n.season !== ano ? `${n.season}, ` : ''}${n.week ? `sem. ${n.week}` : 'offseason'}`;

/** Mídia: coletiva a responder, coletivas anteriores, manchetes e reações nas redes. */
export function MediaScreen() {
  const { st } = useGame();
  const g = st.game!;
  const ano = g.settings.temporada;
  const [soMeu, setSoMeu] = usePersistentState('midia.meuClube', true);
  const pendentes = g.messages.filter(coletivaPendente).sort((a, b) => b.createdAt - a.createdAt);
  const passadas = g.messages.filter(soNaMidia).sort((a, b) => b.season - a.season || b.week - a.week || b.createdAt - a.createdAt);
  const redes = g.news.filter(n => n.rotulo === 'REDES').slice(0, 15);
  const manchetes = g.news.filter(n => MANCHETES.has(n.rotulo) && (!soMeu || n.teamIds?.includes(g.userTeam))).slice(0, 20);
  const linha = (n: NewsItem) => (
    <article key={n.id} className="flex gap-3 border-b border-line2 px-4 py-2.5 last:border-b-0">
      <p className="min-w-0 flex-1 text-[13px] leading-relaxed text-ink">{n.texto}</p>
      <span className="shrink-0 text-[11.5px] text-faint">{quando(n, ano)}</span>
    </article>
  );
  const reps = reporteres(g);
  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
      <div className="space-y-5">
        <Panel title="Coletiva da semana">
          {pendentes.length === 0
            ? <p className="text-[13px] text-dim">Nenhuma coletiva esperando resposta. Elas só acontecem em jogo grande ou crise.</p>
            : pendentes.map(m => (
              <div key={m.id}>
                <div className="text-[15px] font-semibold text-ink">{m.subject}</div>
                <p className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-dim">{m.body}</p>
                <PressActions msg={m} />
              </div>))}
        </Panel>
        <Panel title="Coletivas anteriores">
          {passadas.length === 0 ? <p className="text-[13px] text-faint">Nenhuma ainda.</p> : (
            <div className="max-h-[560px] overflow-y-auto">
              {passadas.map((m, i) => (
                <details key={m.id} open={i === 0 && !pendentes.length} className="border-b border-line2 py-2 last:border-b-0">
                  <summary className="cursor-pointer text-[13px]"><b className="text-ink">{m.subject}</b> <span className="text-[11.5px] text-faint">{quando({ season: m.season, week: m.week }, ano)}</span></summary>
                  <p className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-dim">{m.body}</p>
                </details>))}
            </div>)}
        </Panel>
      </div>
      <div className="space-y-5">
        <Panel title="Manchetes" pad={false} right={
          <button className={`btn btn-sm ${soMeu ? 'btn-gold' : 'btn-ghost'}`} aria-pressed={soMeu} onClick={() => setSoMeu(v => !v)}>Meu clube</button>}>
          {manchetes.length === 0 ? <p className="p-4 text-[13px] text-faint">Nenhuma manchete recente.</p> : <div className="max-h-[420px] overflow-y-auto">{manchetes.map(linha)}</div>}
        </Panel>
        <Panel title="Repórteres" pad={false}>
          <table className="tbl"><tbody>{reps.map(r => {
            const n = nivelRelacao(r.v), [nome, veiculo] = r.nome.split(', ');
            return (
              <tr key={r.nome}>
                <td>{nome} <span className="text-[12px] text-faint">{veiculo}</span></td>
                <td className={`num ${n === 'hostil' ? 'text-blood' : n === 'proxima' ? 'text-grass' : 'text-dim'}`}>{n === 'hostil' ? 'Hostil' : n === 'proxima' ? 'Próxima' : 'Neutra'} {r.v > 0 ? `+${r.v}` : r.v}</td>
              </tr>);
          })}</tbody></table>
          <p className="border-t border-line2 px-4 py-2 text-[12px] text-faint">Responder aproxima; desconversar ou deixar sem resposta afasta. Relação hostil endurece perguntas e manchetes e pode custar reputação; relação próxima alivia uma cobrança ignorada. A cada temporada, a memória cai pela metade.</p>
        </Panel>
        <Panel title="Nas redes" pad={false}>
          {redes.length === 0 ? <p className="p-4 text-[13px] text-faint">Os jogadores reagem às suas coletivas por aqui.</p> : <div className="max-h-[420px] overflow-y-auto">{redes.map(linha)}</div>}
        </Panel>
      </div>
    </div>
  );
}
