import { useGame } from '../state/store';
import { Panel, PosBadge, TeamCrest } from '../components/ui';
import { PlayerLink } from '../components/PlayerCard';
import { ReplayRodada } from '../components/ReplayRodada';

export function WeeklyScreen() {
  const { st } = useGame();
  const g = st.game!;
  const d = g.digest;
  const team = (id: string) => g.teams.find(t => t.id === id)!;
  const Crest = ({ id, size = 20 }: { id: string; size?: number }) => {
    const t = team(id);
    return <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={size} />;
  };
  if (!d) {
    return <Panel title="Jornal da rodada"><p className="text-[13px] text-dim">O jornal sai depois da primeira rodada da temporada regular.</p></Panel>;
  }
  return (
    <div className="space-y-5">
      <section className="panel px-6 py-5">
        <div className="text-[12.5px] text-faint">Temporada {d.temporada}, {d.titulo}</div>
        <h1 className="font-hand mt-1 text-[24px] leading-tight text-ink sm:text-[30px]">{d.mvp && d.manchete.startsWith(d.mvp.nome) ? <><PlayerLink p={{ id: d.mvp.playerId, nome: d.mvp.nome }} />{d.manchete.slice(d.mvp.nome.length)}</> : d.manchete}</h1>
        {d.mvp && !d.manchete.startsWith(d.mvp.nome) && <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[13.5px]"><Crest id={d.mvp.teamId} size={24} /><span className="text-dim">MVP da rodada:</span><PosBadge pos={d.mvp.pos} /><PlayerLink p={{ id: d.mvp.playerId, nome: d.mvp.nome }} className="font-semibold" />{!d.manchete.includes(d.mvp.linha) && <span className="text-dim">{d.mvp.linha}</span>}</div>}
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-5">
          <Panel title={d.momentos?.length ? 'Melhores momentos dos outros jogos' : 'Melhores lances'}>
            {d.momentos?.length ? <ReplayRodada key={`${d.temporada}-${d.fase}-${d.semana}`} g={g} momentos={d.momentos} /> : d.lances.length === 0 ? <p className="text-[13px] text-faint">Rodada sem jogadas longas.</p> : (
              <ol className="space-y-2.5">
                {d.lances.map((l, i) => (
                  <li key={i} className="flex items-start gap-3 text-[13.5px]">
                    <span className="font-hand w-5 text-[20px] leading-none text-gold">{i + 1}</span>
                    <Crest id={l.teamId} />
                    <span>{l.texto}</span>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
          <Panel title="Quem subiu e quem caiu">
            {!d.sobe.length && !d.cai.length ? <p className="text-[13px] text-faint">Sem mudanças.</p> : (
              <div className="grid grid-cols-2 gap-x-6">
                {[d.sobe, d.cai].map((l, i) => <div key={i}>{l.map(m => (
                  <div key={m.teamId} className="flex items-center gap-2 py-1 text-[13px]"><Crest id={m.teamId} /><b>{team(m.teamId).sigla}</b><span className={`ml-auto whitespace-nowrap ${i ? 'text-blood' : 'text-grass'}`}>{i ? '▼' : '▲'} {m.de}º → {m.para}º</span></div>
                ))}</div>)}
              </div>)}
          </Panel>
        </div>
        <Panel title="Placares" pad={false}>
          <table className="tbl"><tbody>
            {d.placares.map((p, i) => {
              const venceu = p.pc > p.pf ? p.casa : p.pf > p.pc ? p.fora : null;
              const mine = p.casa === g.userTeam || p.fora === g.userTeam;
              return (
                <tr key={i} className={mine ? 'bg-raise' : ''}>
                  <td><span className="inline-flex items-center gap-2"><Crest id={p.fora} /><span className={venceu === p.fora ? 'font-bold' : 'text-dim'}>{team(p.fora).sigla}</span></span></td>
                  <td className="num">{p.pf}</td>
                  <td className="text-center text-faint">@</td>
                  <td className="num">{p.pc}</td>
                  <td><span className="inline-flex items-center gap-2"><span className={venceu === p.casa ? 'font-bold' : 'text-dim'}>{team(p.casa).sigla}</span><Crest id={p.casa} /></span></td>
                </tr>
              );
            })}
          </tbody></table>
        </Panel>
      </div>
    </div>
  );
}
