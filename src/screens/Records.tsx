import { useGame } from '../state/store';
import { Panel, TeamCrest } from '../components/ui';
import { GAME_STATS, SEASON_STATS, type RecordMark } from '../game/records';
import type { HistoryLeader } from '../game/types';

const fmt = (v: number) => (Number.isInteger(v) ? v.toLocaleString('pt-BR') : v.toFixed(1));

export function RecordsScreen() {
  const { st } = useGame();
  const g = st.game!;
  const R = g.recordes ?? { temporada: {}, jogo: {} };
  const team = (id: string) => g.teams.find(t => t.id === id);

  const Row = ({ label, m, nfl, jogo }: { label: string; m?: RecordMark; nfl: { v: number; nome: string; ano: number }; jogo?: boolean }) => {
    const t = m && team(m.teamId);
    const pct = m ? Math.min(100, (m.v / nfl.v) * 100) : 0;
    const bateu = m && m.v > nfl.v;
    return (
      <tr>
        <td><b>{label}</b></td>
        <td>
          {m && t ? (
            <span className="inline-flex items-center gap-2">
              <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={18} />
              <span>{m.nome}</span>
              <span className="text-faint">{m.ano}{jogo && m.semana ? `, sem. ${m.semana}` : ''}</span>
            </span>
          ) : <span className="text-faint">Ainda sem marca</span>}
        </td>
        <td className={`num ${bateu ? 'text-grass font-bold' : ''}`}>{m ? fmt(m.v) : '–'}</td>
        <td className="min-w-[110px]">
          <div className="h-1.5 rounded-full bg-[rgb(var(--ink-rgb)_/_0.1)]">
            <div className={`h-1.5 rounded-full ${bateu ? 'bg-grass' : 'bg-gold'}`} style={{ width: `${pct}%` }} />
          </div>
        </td>
        <td className="num">{fmt(nfl.v)}</td>
        <td className="text-dim">{nfl.nome} ({nfl.ano})</td>
      </tr>
    );
  };

  const h = g.historico?.[g.userTeam];
  const leaders: [string, HistoryLeader | null | undefined][] = h ? [
    ['Jardas de passe', h.allTimeLeaders.passingYds], ['TD de passe', h.allTimeLeaders.passingTds],
    ['Jardas de corrida', h.allTimeLeaders.rushYds], ['TD de corrida', h.allTimeLeaders.rushTds],
    ['Jardas de recepção', h.allTimeLeaders.receivingYds], ['Sacks', h.allTimeLeaders.sacks], ['Tackles', h.allTimeLeaders.tackles],
  ] : [];

  return (
    <div className="space-y-5">
      <Panel title="Recordes da liga em uma temporada" pad={false}>
        <div className="overflow-x-auto">
          <table className="tbl"><thead><tr><th>Marca</th><th>Recordista na liga</th><th className="num">Valor</th><th>Rumo ao recorde da NFL</th><th className="num">NFL</th><th>Dono do recorde real</th></tr></thead>
            <tbody>{SEASON_STATS.map(x => <Row key={x.k} label={x.label} m={R.temporada[x.k]} nfl={x.nfl} />)}</tbody></table>
        </div>
      </Panel>
      <Panel title="Recordes da liga em um jogo" pad={false}>
        <div className="overflow-x-auto">
          <table className="tbl"><thead><tr><th>Marca</th><th>Recordista na liga</th><th className="num">Valor</th><th>Rumo ao recorde da NFL</th><th className="num">NFL</th><th>Dono do recorde real</th></tr></thead>
            <tbody>{GAME_STATS.map(x => <Row key={x.k} label={x.label} m={R.jogo[x.k]} nfl={x.nfl} jogo />)}</tbody></table>
        </div>
      </Panel>
      <Panel title="Melhores temporadas da franquia" pad={false}>
        {leaders.length === 0 ? <p className="px-4 py-6 text-[13px] text-faint">Os recordes da franquia aparecem depois da primeira temporada completa.</p> : (
          <table className="tbl"><thead><tr><th>Marca</th><th>Jogador</th><th className="num">Valor</th></tr></thead>
            <tbody>{leaders.map(([l, x]) => <tr key={l}><td><b>{l}</b></td><td>{x?.nome ?? <span className="text-faint">–</span>}</td><td className="num">{x ? fmt(x.valor) : '–'}</td></tr>)}</tbody></table>
        )}
      </Panel>
      <p className="text-[12.5px] text-dim">As marcas da liga contam a partir do início desta carreira (temporada regular e playoffs). Quando alguém supera um recorde real da NFL, a notícia sai no feed.</p>
    </div>
  );
}
