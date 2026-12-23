import { useMemo, useState } from 'react';
import { usePersistentState } from '../state/persist';
import { useGame } from '../state/store';
import { teamById } from '../game/season';
import {
  qbRows, rbRows, recRows, defRows, kRows, pRows, teamRankRows,
  topBy, applyTeamFilter, minGamesToRank, passerRating, ypc, ypr, fgPct, puntAvg, thirdPct, perGame,
} from '../game/seasonStats';
import { Panel, PosBadge, TeamCrest, TimeSigla } from '../components/ui';
import { PlayerLink } from '../components/PlayerCard';
import type { StatsTab } from '../game/types';
import type { Pos } from '../game/types';

function TeamFilter({ conf, div, setConf, setDiv }: {
  conf: 'ALL' | 'AFC' | 'NFC'; div: number;
  setConf: (c: 'ALL' | 'AFC' | 'NFC') => void; setDiv: (d: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-mono text-[11px] text-faint">Conferência:</span>
      {(['ALL', 'AFC', 'NFC'] as const).map(c => (
        <button key={c} className={`btn btn-sm ${conf === c ? 'btn-gold' : 'btn-ghost'}`} onClick={() => setConf(c)}>{c}</button>
      ))}
      <span className="ml-3 font-mono text-[11px] text-faint">Divisão:</span>
      {[-1, 0, 1, 2, 3].map(d => (
        <button key={d} className={`btn btn-sm ${div === d ? 'btn-gold' : 'btn-ghost'}`} onClick={() => setDiv(d)}>
          {d < 0 ? 'Todas' : ['Leste', 'Norte', 'Sul', 'Oeste'][d]}
        </button>
      ))}
    </div>
  );
}

function Num({ v, hl }: { v: string | number; hl?: boolean }) {
  return <td className={`num ${hl ? 'highlight-num' : ''}`}>{v}</td>;
}

export default function StatsScreen({ tab }: { tab: StatsTab }) {
  const { st } = useGame();
  const g = st.game!;
  const [activeTab, setActiveTab] = useState<StatsTab>(tab);
  const [conf, setConf] = usePersistentState<'ALL' | 'AFC' | 'NFC'>('stats.conf', 'ALL');
  const [div, setDiv] = useState(-1);
  const [n, setN] = usePersistentState('stats.n', 20);
  const [position, setPosition] = usePersistentState<Pos | 'ALL'>('stats.pos', 'ALL');
  const positionOptions: Pos[] = activeTab === 'off' ? ['QB', 'RB', 'WR', 'TE']
    : activeTab === 'def' ? ['DL', 'LB', 'CB', 'S'] : activeTab === 'st' ? ['K', 'P', 'WR', 'RB'] : [];
  const selectedPosition: Pos | 'ALL' = position === 'ALL' || positionOptions.includes(position) ? position : 'ALL';

  const minG = minGamesToRank(g);

  const teams = useMemo(() => topBy(teamRankRows(g, conf, div), r => r.ts.pointsScored, 32), [g, conf, div]);
  const teamGames = useMemo(() => {
    const games = new Map<string, number>();
    for (const match of g.matches) {
      if (match.fase !== 'REG' || !match.jogada) continue;
      games.set(match.casa, (games.get(match.casa) ?? 0) + 1);
      games.set(match.fora, (games.get(match.fora) ?? 0) + 1);
    }
    return games;
  }, [g.matches]);

  const qbs = useMemo(() => topBy(applyTeamFilter(qbRows(g), conf, div).filter(r => selectedPosition === 'ALL' || r.p.pos === selectedPosition), r => r.p.stats.py, n), [g, conf, div, n, selectedPosition]);
  const rbs = useMemo(() => topBy(applyTeamFilter(rbRows(g), conf, div).filter(r => selectedPosition === 'ALL' || r.p.pos === selectedPosition), r => r.p.stats.ry, n), [g, conf, div, n, selectedPosition]);
  const recs = useMemo(() => topBy(applyTeamFilter(recRows(g), conf, div).filter(r => selectedPosition === 'ALL' || r.p.pos === selectedPosition), r => r.p.stats.recYds, n), [g, conf, div, n, selectedPosition]);
  const defs = useMemo(() => topBy(applyTeamFilter(defRows(g), conf, div).filter(r => selectedPosition === 'ALL' || r.p.pos === selectedPosition), r => r.p.stats.tackles + r.p.stats.sacks * 4 + r.p.stats.intDef * 5 + r.p.stats.safeties * 8, n), [g, conf, div, n, selectedPosition]);
  const kicks = useMemo(() => topBy(applyTeamFilter(kRows(g), conf, div).filter(r => selectedPosition === 'ALL' || r.p.pos === selectedPosition), r => r.p.stats.fgM, n), [g, conf, div, n, selectedPosition]);
  const punts = useMemo(() => topBy(applyTeamFilter(pRows(g), conf, div).filter(r => selectedPosition === 'ALL' || r.p.pos === selectedPosition), r => r.p.stats.puntYds, n), [g, conf, div, n, selectedPosition]);
  const returners = useMemo(() => topBy(applyTeamFilter(g.players.filter(p => p.teamId && (p.stats.puntReturns > 0 || p.stats.kickReturns > 0)).map(p => ({ p, t: teamById(g, p.teamId!) })), conf, div)
    .filter(r => selectedPosition === 'ALL' || r.p.pos === selectedPosition), r => r.p.stats.puntReturnYds + r.p.stats.kickReturnYds, n), [g, conf, div, n, selectedPosition]);

  const playerRow = (r: { p: typeof qbs[number]['p']; t: typeof qbs[number]['t'] }, i: number, cells: React.ReactNode) => (
    <tr key={r.p.id}>
      <td className="num text-faint">{i + 1}</td>
      <td><PosBadge pos={r.p.pos} /> <PlayerLink p={r.p} className="ml-1.5" />{r.p.stats.jogos < minG && <span className="tag ml-2 border-line text-faint" title={`Abaixo do mínimo de ${minG} jogos`}>*</span>}</td>
      <td><TimeSigla t={r.t} /></td>
      <td className="num">{r.p.stats.jogos}</td>
      {cells}
    </tr>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Categorias de rankings">
        {([['teams', 'Times'], ['off', 'Ofensiva'], ['def', 'Defensiva'], ['st', 'Special Teams']] as const).map(([key, label]) => (
          <button key={key} role="tab" aria-selected={activeTab === key}
            className={`btn btn-sm ${activeTab === key ? 'btn-gold' : 'btn-ghost'}`}
            onClick={() => { setActiveTab(key); setPosition('ALL'); }}>{label}</button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <TeamFilter conf={conf} div={div} setConf={setConf} setDiv={setDiv} />
          {positionOptions.length > 0 && <label className="flex items-center gap-2 font-mono text-[11px] text-faint">
            Posição:
            <select className="sel" value={selectedPosition} onChange={e => setPosition(e.target.value as Pos | 'ALL')}>
              <option value="ALL">Todas</option>
              {positionOptions.map(pos => <option key={pos} value={pos}>{pos}</option>)}
            </select>
          </label>}
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] text-faint">Top:</span>
          {[10, 20, 50].map(v => (
            <button key={v} className={`btn btn-sm ${n === v ? 'btn-gold' : 'btn-ghost'}`} onClick={() => setN(v)}>{v}</button>
          ))}
        </div>
      </div>

      {activeTab === 'teams' && (
        <Panel title="Ranking de times (pontos)" pad={false}>
          <table className="tbl">
            <thead><tr><th>#</th><th>Time</th><th className="num">J</th><th className="num">PTS</th><th className="num">Jardas</th><th className="num">Passe</th><th className="num">Corrida</th><th className="num">TOs</th><th className="num">3ª %</th></tr></thead>
            <tbody>
              {teams.map((r, i) => (
                <tr key={r.t.id}>
                  <td className="num text-faint">{i + 1}</td>
                  <td><span className="inline-flex items-center gap-1.5"><TeamCrest cor={r.t.cor} cor2={r.t.cor2} sigla={r.t.sigla} conf={r.t.conf} size={20} /><b>{r.t.cidade} {r.t.nome}</b></span></td>
                  <td className="num">{teamGames.get(r.t.id) ?? 0}</td>
                  <Num v={r.ts.pointsScored} hl />
                  <Num v={r.ts.totalYards} />
                  <Num v={r.ts.passingYards} />
                  <Num v={r.ts.rushingYards} />
                  <Num v={r.ts.turnovers} />
                  <Num v={`${thirdPct(r.ts.thirdConv, r.ts.thirdAtt)}%`} />
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      {activeTab === 'off' && (
        <>
          <Panel title={`Quarterbacks — jardas de passe (mín. ${minG} jogos)`} pad={false}>
            <table className="tbl">
              <thead><tr><th>#</th><th>Jogador</th><th>Time</th><th className="num">J</th><th className="num">Comp/Att</th><th className="num">Jardas</th><th className="num">TD</th><th className="num">INT</th><th className="num">Rating</th></tr></thead>
              <tbody>
                {qbs.map((r, i) => playerRow(r, i, <>
                  <Num v={`${r.p.stats.cmp}/${r.p.stats.att}`} />
                  <Num v={r.p.stats.py} hl />
                  <Num v={r.p.stats.ptd} />
                  <Num v={r.p.stats.int} />
                  <Num v={passerRating(r.p.stats.cmp, r.p.stats.att, r.p.stats.py, r.p.stats.ptd, r.p.stats.int)} />
                </>))}
              </tbody>
            </table>
          </Panel>
          <Panel title={`Corredores — jardas (mín. ${minG} jogos)`} pad={false}>
            <table className="tbl">
              <thead><tr><th>#</th><th>Jogador</th><th>Time</th><th className="num">J</th><th className="num">Car</th><th className="num">Jardas</th><th className="num">Méd</th><th className="num">TD</th></tr></thead>
              <tbody>
                {rbs.map((r, i) => playerRow(r, i, <>
                  <Num v={r.p.stats.car} />
                  <Num v={r.p.stats.ry} hl />
                  <Num v={ypc(r.p.stats.ry, r.p.stats.car)} />
                  <Num v={r.p.stats.rtd} />
                </>))}
              </tbody>
            </table>
          </Panel>
          <Panel title={`Receptores — jardas (mín. ${minG} jogos)`} pad={false}>
            <table className="tbl">
              <thead><tr><th>#</th><th>Jogador</th><th>Time</th><th className="num">J</th><th className="num">Rec</th><th className="num">Jardas</th><th className="num">Méd</th><th className="num">TD</th></tr></thead>
              <tbody>
                {recs.map((r, i) => playerRow(r, i, <>
                  <Num v={r.p.stats.rec} />
                  <Num v={r.p.stats.recYds} hl />
                  <Num v={ypr(r.p.stats.recYds, r.p.stats.rec)} />
                  <Num v={r.p.stats.recTD} />
                </>))}
              </tbody>
            </table>
          </Panel>
        </>
      )}

      {activeTab === 'def' && (
        <Panel title={`Defesa — tackles + sacks + INTs (mín. ${minG} jogos)`} pad={false}>
          <table className="tbl">
            <thead><tr><th>#</th><th>Jogador</th><th>Time</th><th className="num">J</th><th className="num">Tackles</th><th className="num">Sacks</th><th className="num">INT</th><th className="num">FF</th><th className="num">FR</th><th className="num">PD</th><th className="num">Safety</th></tr></thead>
            <tbody>
              {defs.map((r, i) => playerRow(r, i, <>
                <Num v={r.p.stats.tackles} hl />
                <Num v={r.p.stats.sacks} />
                <Num v={r.p.stats.intDef} />
                <Num v={r.p.stats.ff} />
                <Num v={r.p.stats.fumbleRec} />
                <Num v={r.p.stats.passesDefended} />
                <Num v={r.p.stats.safeties} />
              </>))}
            </tbody>
          </table>
        </Panel>
      )}

      {activeTab === 'st' && (
        <>
          <Panel title="Kickers — field goals" pad={false}>
            <table className="tbl">
            <thead><tr><th>#</th><th>Jogador</th><th>Time</th><th className="num">J</th><th className="num">FG</th><th className="num">%</th><th className="num">PAT</th><th className="num">Méd/jogo</th></tr></thead>
              <tbody>
                {kicks.map((r, i) => playerRow(r, i, <>
                  <Num v={`${r.p.stats.fgM}/${r.p.stats.fgT}`} hl />
                  <Num v={`${fgPct(r.p.stats.fgM, r.p.stats.fgT)}%`} />
                  <Num v={`${r.p.stats.extraPointsMade}/${r.p.stats.extraPointsAttempted}`} />
                  <Num v={perGame(r.p.stats.fgM, r.p.stats.jogos)} />
                </>))}
              </tbody>
            </table>
          </Panel>
          <Panel title="Retornos" pad={false}>
            <table className="tbl">
              <thead><tr><th>#</th><th>Jogador</th><th>Time</th><th className="num">J</th><th className="num">KR</th><th className="num">KR JD</th><th className="num">PR</th><th className="num">PR JD</th><th className="num">Média</th></tr></thead>
              <tbody>{returners.map((r, i) => playerRow(r, i, <>
                <Num v={r.p.stats.kickReturns} />
                <Num v={r.p.stats.kickReturnYds} />
                <Num v={r.p.stats.puntReturns} />
                <Num v={r.p.stats.puntReturnYds} hl />
                <Num v={puntAvg(r.p.stats.puntReturnYds + r.p.stats.kickReturnYds, r.p.stats.kickReturns + r.p.stats.puntReturns)} />
              </>))}</tbody>
            </table>
          </Panel>
          <Panel title="Punters — média" pad={false}>
            <table className="tbl">
              <thead><tr><th>#</th><th>Jogador</th><th>Time</th><th className="num">J</th><th className="num">Punts</th><th className="num">Média</th></tr></thead>
              <tbody>
                {punts.map((r, i) => playerRow(r, i, <>
                  <Num v={r.p.stats.punts} />
                  <Num v={puntAvg(r.p.stats.puntYds, r.p.stats.punts)} hl />
                </>))}
              </tbody>
            </table>
          </Panel>
        </>
      )}
    </div>
  );
}
