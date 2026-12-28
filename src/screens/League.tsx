import { SeloJogo } from '../components/SeloJogo';
import { despedidasDoJogo } from '../game/despedida';
import { andamento, textoIncentivo } from '../game/incentivos';
import { PlayerLink } from '../components/PlayerCard';
import { useState, type ReactNode } from 'react';
import { useGame } from '../state/store';
import { teamById, fmtM, teamStrength, playersOf, UPGRADE_COST, seasonExpenses } from '../game/season';
import type { Player, PowerRankingEntry } from '../game/types';
import { Panel, TeamCrest, Ovr, TimeSigla } from '../components/ui';

/* ============================ CALENDÁRIO ============================ */
export function ScheduleScreen() {
  const { st } = useGame();
  const g = st.game!;
  const { fase, semana } = g.settings;
  const t = teamById(g, g.userTeam);

  const userMatches = g.matches.filter(m => m.casa === g.userTeam || m.fora === g.userTeam);
  const pre = userMatches.filter(m => m.fase === 'PRE');
  const reg = userMatches.filter(m => m.fase === 'REG').sort((a, b) => a.rodada - b.rodada);
  const po = userMatches.filter(m => m.fase === 'PO').sort((a, b) => a.rodada - b.rodada);
  const poNomes = ['Wild Card', 'Divisional', 'Final de Conferência', 'Super Bowl'];

  const divCount = reg.filter(m => {
    const opp = teamById(g, m.casa === g.userTeam ? m.fora : m.casa);
    return t.conf === opp.conf && t.div === opp.div;
  }).length;
  const interCount = reg.filter(m => {
    const opp = teamById(g, m.casa === g.userTeam ? m.fora : m.casa);
    return t.conf !== opp.conf;
  }).length;

  const row = (m: typeof reg[number], label: string, current: boolean) => {
    const isHome = m.casa === g.userTeam;
    const opp = teamById(g, isHome ? m.fora : m.casa);
    const mine = isHome ? m.placarCasa : m.placarFora;
    const theirs = isHome ? m.placarFora : m.placarCasa;
    const res = !m.jogada ? null : mine! > theirs! ? 'V' : mine! < theirs! ? 'D' : 'E';
    const isDiv = m.fase === 'REG' && t.conf === opp.conf && t.div === opp.div;
    const isInter = m.fase === 'REG' && t.conf !== opp.conf;
    return (
      <tr key={m.id} style={current ? { background: 'rgba(36,87,214,0.09)', boxShadow: 'inset 3px 0 0 var(--color-gold)' } : undefined}>
        <td className="font-mono text-[12px] text-faint">{label}</td>
        <td className="max-sm:!whitespace-normal">
          <span className="mr-1.5 inline-flex align-middle"><TeamCrest cor={opp.cor} cor2={opp.cor2} sigla={opp.sigla} conf={opp.conf} size={16} /></span>
          {opp.cidade} <b>{opp.nome}</b>
          <span className="ml-2 inline-flex flex-wrap gap-1.5 align-middle max-sm:ml-0 max-sm:flex">
          <span className={`tag ${isHome ? 'border-grass/50 text-grass' : 'border-ice/50 text-ice'}`}>{m.sede ? 'NEUTRO' : isHome ? 'CASA' : 'FORA'}</span>
          <SeloJogo m={m} />
          {isHome && despedidasDoJogo(g, m).map(p => <span key={p.id} className="tag border-gold/60 text-gold">Despedida de {p.nome}</span>)}
          {isDiv && <span className="tag border-gold/60 text-gold" title="Jogo de divisão">DIV</span>}
          {isInter && <span className="tag border-blood/50 text-blood" title="Interconferência">{t.conf}×{opp.conf}</span>}
          </span>
        </td>
        <td className="num font-mono text-[13px]">
          {m.jogada
            ? <><b className={res === 'V' ? 'text-grass' : res === 'D' ? 'text-blood' : 'text-gold'}>{mine}</b><span className="text-faint"> × </span><b>{theirs}</b>
              <span className={`ml-2 inline-block w-5 text-center font-bold ${res === 'V' ? 'text-grass' : res === 'D' ? 'text-blood' : 'text-gold'}`}>{res}</span></>
            : <span className="text-faint">{current ? '▶ próximo' : '—'}</span>}
        </td>
      </tr>
    );
  };

  // intercala a linha de BYE (a semana 1-17 sem jogo)
  const semanasComJogo = new Set(reg.map(m => m.rodada));
  const byeWeek = [...Array(17)].map((_, i) => i + 1).find(w => !semanasComJogo.has(w)) ?? null;
  const corpo: ReactNode[] = [];
  let byeInserido = false;
  for (const m of reg) {
    if (byeWeek != null && !byeInserido && m.rodada > byeWeek) {
      corpo.push(
        <tr key="bye" className="opacity-90">
          <td className="font-mono text-[12px] text-faint">Sem. {String(byeWeek).padStart(2, '0')}</td>
          <td colSpan={2}><span className="tag border-gold/60 text-goldhi">BYE WEEK — folga (recuperação de lesionados)</span></td>
        </tr>,
      );
      byeInserido = true;
    }
    corpo.push(row(m, `Sem. ${String(m.rodada).padStart(2, '0')}`, fase === 'REG' && m.rodada === semana && !m.jogada));
  }

  return (
    <div className="space-y-5">
      <Panel title="Pré-temporada (amistosos)" pad={false}>
        <table className="tbl"><tbody>
          {pre.map(m => row(m, `Sem. ${m.rodada}`, fase === 'PRE' && m.rodada === semana && !m.jogada))}
        </tbody></table>
      </Panel>

      <Panel
        title="Temporada regular — 18 semanas (17 jogos + bye; semana 18 é 100% divisão)"
        pad={false}
        right={
          <span className="flex gap-2">
            <span className={`tag ${divCount === 6 ? 'border-grass/60 text-grass' : 'border-gold/60 text-gold'}`}>{divCount}/6 divisão</span>
            <span className="tag border-blood/50 text-blood">{interCount} interconf.</span>
            {byeWeek != null && <span className="tag border-gold/60 text-goldhi">bye Sem. {byeWeek}</span>}
          </span>
        }
      >
        <table className="tbl"><tbody>
          {corpo}
          {po.map(m => row(m, poNomes[m.rodada - 1] ?? `PO ${m.rodada}`, fase === 'PO' && m.rodada === semana && !m.jogada))}
        </tbody></table>
      </Panel>
    </div>
  );
}

export function RivalriesScreen() {
  const { st } = useGame();
  const g = st.game!;
  const rivalries = [...g.rivalries].sort((a, b) => b.intensity - a.intensity);
  return (
    <div className="space-y-5">
      <Panel title="Rivalidades da liga" right={<span className="font-mono text-[12px] text-dim">{rivalries.length} confrontos monitorados</span>} pad={false}>
        {rivalries.length === 0 ? (
          <div className="px-5 py-10 text-center font-mono text-[12.5px] text-faint">Nenhuma rivalidade registrada.</div>
        ) : (
          <div className="overflow-x-auto" role="region" aria-label="Tabela de rivalidades" tabIndex={0}>
          <table className="tbl">
            <thead><tr><th>Confronto</th><th>Histórico</th><th className="num" title="0–3 Moderada · 4–6 Forte · 7–8 Intensa · 9–10 Histórica">Intensidade</th><th className="num">Jogos</th><th className="num">Campanha</th></tr></thead>
            <tbody>{rivalries.map(r => {
              const one = teamById(g, r.team1Id); const two = teamById(g, r.team2Id);
              const intensity = Math.max(0, Math.min(10, r.intensity));
              const intensityTier = intensity >= 9 ? 'Histórica' : intensity >= 7 ? 'Intensa' : intensity >= 4 ? 'Forte' : 'Moderada';
              const intensityColor = intensity >= 9 ? 'bg-blood' : intensity >= 7 ? 'bg-gold' : intensity >= 4 ? 'bg-ice' : 'bg-grass';
              return <tr key={`${r.team1Id}-${r.team2Id}`}>
                <td><b><TimeSigla t={one} /></b> <span className="text-gold">×</span> <b><TimeSigla t={two} /></b><span className="ml-2 text-dim">{one.nome} · {two.nome}</span></td>
                <td className="text-dim">{r.history}</td>
                <td className="num">
                  <div className="inline-flex min-w-[132px] flex-col items-end gap-1">
                    <div className="flex items-center gap-2">
                      <span className="font-disp text-[12px] font-bold text-ink">{intensityTier}</span>
                      <span className="font-mono text-[11px] tabular-nums text-dim">{r.intensity}/10</span>
                    </div>
                    <div className="flex w-full gap-0.5" role="meter" aria-label="Intensidade da rivalidade" aria-valuemin={0} aria-valuemax={10} aria-valuenow={intensity} aria-valuetext={`Intensidade: ${r.intensity} de 10, ${intensityTier}`}>
                      {Array.from({ length: 10 }, (_, index) => <span key={index} className={`h-1.5 flex-1 border border-line2 ${index < intensity ? intensityColor : 'bg-panel2'}`} />)}
                    </div>
                  </div>
                </td>
                <td className="num">{r.gamesPlayed}</td>
                <td className="num font-mono text-ink">{r.team1Wins}–{r.team2Wins}{r.draws ? `–${r.draws}` : ''}</td>
              </tr>;
            })}</tbody>
          </table>
          </div>
        )}
      </Panel>
      <p className="font-mono text-[11.5px] text-faint">Rivalidades divisionais elevam a intensidade, o público e a atenção da mídia. Veteranos respondem melhor à pressão; jogadores jovens podem sentir o peso do clássico.</p>
    </div>
  );
}

export function StorylinesScreen() {
  const { st } = useGame();
  const g = st.game!;
  const stories = g.seasonStorylines;
  return (
    <div className="space-y-5">
      <Panel title="Narrativas da temporada" right={<span className="font-mono text-[12px] text-dim">Semana {g.settings.semana}</span>}>
        {stories.length === 0 ? <div className="py-8 text-center font-mono text-[12.5px] text-faint">A temporada ainda não criou uma narrativa dominante.</div> : <div className="grid gap-3 md:grid-cols-2">{stories.map(story => <article key={story.type} className="border border-line2 bg-panel2 p-4"><div className="flex items-start justify-between gap-3"><h2 className="font-disp text-[18px] font-bold text-goldhi">{story.description}</h2><span className="tag shrink-0 border-ice/60 text-ice">{story.weeksActive} sem.</span></div><div className="mt-3 flex flex-wrap gap-1.5">{story.affectedTeams.map(teamId => { const team = teamById(g, teamId); return <span key={teamId} className="tag border-line text-dim"><TeamCrest cor={team.cor} cor2={team.cor2} sigla={team.sigla} conf={team.conf} size={15} /> {team.sigla}</span>; })}</div></article>)}</div>}
      </Panel>
      <p className="font-mono text-[11.5px] text-faint">As narrativas são recalculadas semanalmente conforme campanha, estatísticas e desempenho recente.</p>
    </div>
  );
}

const comparePositions: Player['pos'][] = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K', 'P'];

export function PowerRankingsScreen() {
  const { st } = useGame();
  const g = st.game!;
  const current = [...g.powerRankings].filter(snapshot => snapshot.season === g.settings.temporada).sort((a, b) => b.week - a.week)[0];
  const previous = current ? [...g.powerRankings].find(snapshot => snapshot.season === current.season && snapshot.week === current.week - 1) : undefined;
  const previousRanks = new Map((previous?.entries ?? []).map(entry => [entry.teamId, entry.rank]));
  const entries = current?.entries ?? [];
  return (
    <div className="space-y-5">
      <Panel title="Power Rankings" right={<span className="font-mono text-[12px] text-dim">{current ? `Semana ${current.week}` : 'Aguardando a primeira semana'}</span>} pad={false}>
        {!current ? (
          <div className="px-5 py-10 text-center font-mono text-[12.5px] text-faint">Simule uma semana para publicar o primeiro ranking de poder.</div>
        ) : (
          <table className="tbl">
            <thead><tr><th className="num">#</th><th>Franquia</th><th className="num">Score</th><th className="num">Semana anterior</th><th>Movimento</th></tr></thead>
            <tbody>{entries.map((entry: PowerRankingEntry) => {
              const team = teamById(g, entry.teamId);
              const oldRank = previousRanks.get(entry.teamId);
              const movement = oldRank == null ? null : oldRank - entry.rank;
              return <tr key={entry.teamId} style={entry.teamId === g.userTeam ? { background: 'rgba(36,87,214,0.08)' } : undefined}>
                <td className={`num font-disp text-[20px] font-bold ${entry.rank <= 3 ? 'text-goldhi' : 'text-dim'}`}>{entry.rank}</td>
                <td><span className="mr-2 inline-flex align-middle"><TeamCrest cor={team.cor} cor2={team.cor2} sigla={team.sigla} conf={team.conf} size={24} /></span><b>{team.sigla}</b> <span className="text-dim">{team.cidade} {team.nome}</span></td>
                <td className="num font-mono text-goldhi">{entry.score.toFixed(1)}</td>
                <td className="num font-mono text-dim">{oldRank ?? '—'}</td>
                <td className={movement == null ? 'text-faint' : movement > 0 ? 'text-grass' : movement < 0 ? 'text-blood' : 'text-dim'}>{movement == null ? 'NOVO' : movement > 0 ? `▲ ${movement}` : movement < 0 ? `▼ ${Math.abs(movement)}` : '—'}</td>
              </tr>;
            })}</tbody>
          </table>
        )}

      </Panel>
      <p className="font-mono text-[11.5px] text-faint">O score combina aproveitamento, diferencial de pontos, força do calendário e desempenho nos últimos três jogos.</p>
    </div>
  );
}

export function TeamComparatorScreen() {
  const { st } = useGame();
  const g = st.game!;
  const [leftId, setLeftId] = useState(g.userTeam);
  const [rightId, setRightId] = useState(g.teams.find(t => t.id !== g.userTeam)?.id ?? g.teams[1].id);
  const left = teamById(g, leftId); const right = teamById(g, rightId);
  const leftPlayers = playersOf(g, leftId); const rightPlayers = playersOf(g, rightId);
  const leftStats = g.teamSeasonStats.find(s => s.teamId === leftId);
  const rightStats = g.teamSeasonStats.find(s => s.teamId === rightId);
  const stats = [
    ['Pontos', leftStats?.pointsScored ?? 0, rightStats?.pointsScored ?? 0],
    ['Jardas', leftStats?.totalYards ?? 0, rightStats?.totalYards ?? 0],
    ['Turnovers', leftStats?.turnovers ?? 0, rightStats?.turnovers ?? 0],
  ] as const;
  const rating = (players: Player[], positions: Player['pos'][]) => {
    const group = players.filter(p => positions.includes(p.pos) && (p.status !== 'PS' && p.status !== 'IR'));
    return group.length ? Math.round(group.reduce((sum, p) => sum + p.ovr, 0) / group.length) : 0;
  };
  const streak = (teamId: string) => {
    const games = g.matches.filter(m => m.jogada && (m.casa === teamId || m.fora === teamId)).sort((a, b) => b.rodada - a.rodada);
    if (!games.length) return '—';
    const first = games[0]; const home = first.casa === teamId;
    const result = home ? (first.placarCasa! > first.placarFora! ? 'V' : first.placarCasa! < first.placarFora! ? 'D' : 'E') : (first.placarFora! > first.placarCasa! ? 'V' : first.placarFora! < first.placarCasa! ? 'D' : 'E');
    let count = 0;
    for (const game of games) {
      const isHome = game.casa === teamId;
      const current = isHome ? (game.placarCasa! > game.placarFora! ? 'V' : game.placarCasa! < game.placarFora! ? 'D' : 'E') : (game.placarFora! > game.placarCasa! ? 'V' : game.placarFora! < game.placarCasa! ? 'D' : 'E');
      if (current !== result) break;
      count++;
    }
    return `${result}${count}`;
  };
  const rivalry = g.rivalries.find(r => (r.team1Id === leftId && r.team2Id === rightId) || (r.team1Id === rightId && r.team2Id === leftId));
  const comparisonBar = (label: string, a: number, b: number, max = Math.max(a, b, 1)) => (
    <div className="py-2">
      <div className="mb-1 flex justify-between font-mono text-[11px] text-dim"><span>{label}</span><span>{a} <span className="text-faint">×</span> {b}</span></div>
      <div className="flex h-2 gap-1"><i className="bg-gold" style={{ width: `${(a / max) * 50}%` }} /><i className="ml-auto bg-ice" style={{ width: `${(b / max) * 50}%` }} /></div>
    </div>
  );

  return (
    <div className="space-y-5">
      <Panel title="Comparador Head-to-Head" right={<span className="font-mono text-[12px] text-dim">pré-jogo</span>}>
        <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr] md:items-end">
          <select value={leftId} onChange={e => setLeftId(e.target.value)} className="border border-line bg-panel2 px-2.5 py-2 font-disp text-[15px] font-semibold text-ink">{g.teams.map(t => <option key={t.id} value={t.id}>{t.sigla} · {t.cidade} {t.nome}</option>)}</select>
          <span className="font-disp text-[20px] font-extrabold text-gold">VS</span>
          <select value={rightId} onChange={e => setRightId(e.target.value)} className="border border-line bg-panel2 px-2.5 py-2 font-disp text-[15px] font-semibold text-ink">{g.teams.map(t => <option key={t.id} value={t.id}>{t.sigla} · {t.cidade} {t.nome}</option>)}</select>
        </div>
      </Panel>

      <div className="grid gap-4 md:grid-cols-2">
        {[[left, leftPlayers], [right, rightPlayers]].map(([team, players]) => {
          const currentTeam = team as typeof left; const currentPlayers = players as Player[];
          return <Panel key={currentTeam.id} title={currentTeam.sigla} right={<TeamCrest cor={currentTeam.cor} cor2={currentTeam.cor2} sigla={currentTeam.sigla} conf={currentTeam.conf} size={34} />}>
            <div className="grid grid-cols-3 gap-2 text-center font-mono text-[11px]"><div><b className="block font-disp text-[26px] text-goldhi">{teamStrength(g, currentTeam.id)}</b>FORÇA</div><div><b className="block font-disp text-[26px] text-ink">{currentTeam.moral}</b>MORAL</div><div><b className="block font-disp text-[26px] text-grass">{streak(currentTeam.id)}</b>STREAK</div></div>
            <div className="mt-3 font-mono text-[11.5px] text-dim">{currentPlayers.filter(p => (p.status !== 'PS' && p.status !== 'IR')).length} ativos · {currentPlayers.filter(p => p.lesao > 0).length} lesionados</div>
          </Panel>;
        })}
      </div>

      <Panel title="Ratings médios por unidade">
        {comparisonBar('Ataque', rating(leftPlayers, ['QB', 'RB', 'WR', 'TE', 'OL']), rating(rightPlayers, ['QB', 'RB', 'WR', 'TE', 'OL']))}
        {comparisonBar('Defesa', rating(leftPlayers, ['DL', 'LB', 'CB', 'S']), rating(rightPlayers, ['DL', 'LB', 'CB', 'S']))}
      </Panel>

      <Panel title="Comparativo da temporada" pad={false}>
        <div className="grid gap-2 divide-y divide-line2 px-4 md:grid-cols-3 md:divide-x md:divide-y-0">{stats.map(([label, a, b]) => <div key={label} className="px-3 py-2">{comparisonBar(label, a, b)}</div>)}</div>
      </Panel>

      <Panel title="Matchup por posição" pad={false}>
        <table className="tbl"><thead><tr><th>POS</th><th><TimeSigla t={left} /></th><th className="num">OVR</th><th className="text-center">VS</th><th><TimeSigla t={right} /></th><th className="num">OVR</th></tr></thead><tbody>{comparePositions.map(pos => { const lp = leftPlayers.filter(p => p.pos === pos && (p.status !== 'PS' && p.status !== 'IR')).sort((a, b) => b.ovr - a.ovr)[0]; const rp = rightPlayers.filter(p => p.pos === pos && (p.status !== 'PS' && p.status !== 'IR')).sort((a, b) => b.ovr - a.ovr)[0]; return <tr key={pos}><td><b>{pos}</b></td><td>{lp?.nome ?? '—'}</td><td className="num"><Ovr v={lp?.ovr ?? 0} /></td><td className="text-center text-gold">×</td><td>{rp?.nome ?? '—'}</td><td className="num"><Ovr v={rp?.ovr ?? 0} /></td></tr>; })}</tbody></table>
      </Panel>

      <Panel title="Histórico do confronto">
        {rivalry ? <div className="grid grid-cols-3 gap-2 text-center font-mono"><div><b className="block font-disp text-[28px] text-goldhi">{rivalry.team1Id === leftId ? rivalry.team1Wins : rivalry.team2Wins}</b>{left.sigla}</div><div><b className="block font-disp text-[28px] text-dim">{rivalry.draws}</b>EMPATES</div><div><b className="block font-disp text-[28px] text-ice">{rivalry.team1Id === rightId ? rivalry.team1Wins : rivalry.team2Wins}</b>{right.sigla}</div></div> : <p className="font-mono text-[12px] text-faint">Nenhum histórico registrado.</p>}
      </Panel>
    </div>
  );
}

/* ============================ CLASSIFICAÇÃO ============================ */

/* ============================ FINANÇAS ============================ */
export function DinheiroPainel() {
  const g = useGame().st.game!;
  const t = teamById(g, g.userTeam);
  const homeGames = g.matches.filter(m => m.casa === t.id && m.jogada).sort((a, b) => b.rodada - a.rodada);
  const receitaTotal = homeGames.reduce((sum, m) => sum + (m.receitaCasa ?? 0), 0);
  return (
    <div className="space-y-4">
      <Panel title="Receita por jogo" pad={false} right={<span className="font-mono text-[12px] text-goldhi">Total: {fmtM(Math.round(receitaTotal * 100) / 100)}</span>}>
        {homeGames.length === 0 ? (
          <p className="px-4 py-5 font-mono text-[12.5px] text-faint">Nenhum jogo em casa foi concluído.</p>
        ) : (
          <table className="tbl">
            <thead><tr><th>Jogo</th><th>Adversário</th><th className="num">Público</th><th className="num">Bilheteria</th><th className="num">TV</th><th className="num">Total</th></tr></thead>
            <tbody>{homeGames.map(m => {
              const opponent = teamById(g, m.fora);
              return <tr key={m.id}>
                <td className="font-mono text-dim">Sem. {m.rodada}</td>
                <td><b><TimeSigla t={opponent} /></b> {opponent.cidade} {opponent.nome}</td>
                <td className="num">{m.publico ? m.publico.toLocaleString('pt-BR') : '—'}</td>
                <td className="num text-goldhi">{m.receitaBilheteria != null ? fmtM(m.receitaBilheteria) : '—'}</td>
                <td className="num text-ice">{m.receitaTV != null ? fmtM(m.receitaTV) : '—'}</td>
                <td className="num font-bold text-grass">{m.receitaCasa != null ? fmtM(m.receitaCasa) : '—'}</td>
              </tr>;
            })}</tbody>
          </table>
        )}
      </Panel>

      {(() => {
        const e = seasonExpenses(g, t);
        const linhas: [string, number][] = [['Comissão técnica', e.staff], ['Manutenção do estádio', e.estadio], ['Manutenção do CT', e.centroTreino], ['Operação', e.operacao]];
        return (
          <Panel title="Despesas da temporada" right={<span className="font-mono text-[12px] text-blood">Total: {fmtM(e.total)}</span>}>
            <div className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
              {linhas.map(([label, v]) => (
                <div key={label} className="flex justify-between border-b border-line2 py-1.5 text-[13px]"><span className="text-dim">{label}</span><b className="text-ink">{fmtM(v)}</b></div>
              ))}
            </div>
            {!!t.naming?.valor && t.naming.ate >= g.settings.temporada && <p className="mt-3 text-[13px] text-dim">Nome do estádio: {t.naming.empresa} paga <b className="text-grass">{fmtM(t.naming.valor)}</b> por ano até {t.naming.ate}.</p>}
            <p className="mt-3 text-[12.5px] text-faint">
              Pagas do caixa no fim da temporada. Estádio e CT maiores rendem mais, mas custam mais para manter.
              Saldo previsto: <b className={receitaTotal - e.total >= 0 ? 'text-grass' : 'text-blood'}>{fmtM(Math.round((receitaTotal - e.total) * 10) / 10)}</b> com a receita até agora.
            </p>
          </Panel>
        );
      })()}

      {(() => {
        const comInc = g.players.filter(p => p.teamId === t.id && p.incentivo).sort((a, b) => b.incentivo!.valor - a.incentivo!.valor);
        if (!comInc.length) return null;
        const linhas = comInc.map(p => ({ p, a: andamento(g, p, p.incentivo!.tipo) }));
        const provavel = linhas.filter(l => l.a.status === 'batido' || l.a.status === 'no caminho').reduce((x, l) => x + l.p.incentivo!.valor, 0);
        const maximo = comInc.reduce((x, p) => x + p.incentivo!.valor, 0);
        const cor = { batido: 'text-grass', 'no caminho': 'text-gold', longe: 'text-faint', votação: 'text-ice' } as const;
        return (
          <Panel title="Incentivos por desempenho" pad={false}
            right={<span className="font-mono text-[12px] text-dim">provável {fmtM(Math.round(provavel * 10) / 10)} · máximo {fmtM(Math.round(maximo * 10) / 10)}</span>}>
            <table className="tbl">
              <thead><tr><th>Jogador</th><th>Meta</th><th className="num">Andamento</th><th className="num">Valor</th><th>Situação</th></tr></thead>
              <tbody>{linhas.map(({ p, a }) => (
                <tr key={p.id}>
                  <td><PlayerLink p={p} /></td>
                  <td className="text-dim">{textoIncentivo(p, p.incentivo!.tipo)}</td>
                  <td className="num">{p.incentivo!.tipo === 'probowl' ? '—' : <>{a.atual.toLocaleString('pt-BR')} <span className="text-faint">/ {a.alvo.toLocaleString('pt-BR')} · ritmo {a.proj.toLocaleString('pt-BR')}</span></>}</td>
                  <td className="num text-goldhi">{fmtM(p.incentivo!.valor)}</td>
                  <td className={cor[a.status]}>{a.status}</td>
                </tr>
              ))}</tbody>
            </table>
            <p className="px-4 py-2 text-[12px] text-faint">Pago do caixa no fim da temporada; o que for batido entra no cap do ano seguinte.</p>
          </Panel>
        );
      })()}

    </div>
  );
}

export function EstruturaPainel() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const t = teamById(g, g.userTeam);
  const { cap, tvGrowth, tvDeal, inflacao, temporada } = g.settings;
  return (
    <div className="space-y-4">
        <Panel title="Estrutura">
          <div className="flex items-center justify-between py-1.5">
            <div>
              <div className="font-disp text-[16px] font-semibold ">Estádio <span className="text-gold">{'★'.repeat(t.estadio)}{'☆'.repeat(5 - t.estadio)}</span></div>
              <div className="font-mono text-[11.5px] text-faint">Aumenta bilheteria e pressão da torcida</div>
            </div>
            <button className="btn btn-sm" disabled={t.estadio >= 5 || t.dinheiro < UPGRADE_COST(t.estadio)}
              onClick={() => dispatch({ type: 'UPGRADE', kind: 'estadio' })}>
              {t.estadio >= 5 ? 'MÁX' : `Reformar ${fmtM(UPGRADE_COST(t.estadio))}`}
            </button>
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-line2 py-1.5">
            <div>
              <div className="font-disp text-[16px] font-semibold ">Centro de treinamento <span className="text-gold">{'★'.repeat(t.centroTreino)}{'☆'.repeat(5 - t.centroTreino)}</span></div>
              <div className="font-mono text-[11.5px] text-faint">Acelera o desenvolvimento na offseason</div>
            </div>
            <button className="btn btn-sm" disabled={t.centroTreino >= 5 || t.dinheiro < UPGRADE_COST(t.centroTreino)}
              onClick={() => dispatch({ type: 'UPGRADE', kind: 'centroTreino' })}>
              {t.centroTreino >= 5 ? 'MÁX' : `Modernizar ${fmtM(UPGRADE_COST(t.centroTreino))}`}
            </button>
          </div>
        </Panel>
      <Panel title="Economia da liga">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="border border-line2 bg-panel2 px-3.5 py-2.5">
            <div className="font-mono text-[11px] text-faint">Receita de TV</div>
            <div className="mt-0.5 font-disp text-[22px] font-bold text-goldhi">${tvDeal.toFixed(1).replace('.', ',')}B/ano</div>
          </div>
          <div className="border border-line2 bg-panel2 px-3.5 py-2.5">
            <div className="font-mono text-[11px] text-faint">Inflação acumulada</div>
            <div className="mt-0.5 font-disp text-[22px] font-bold text-grass">+{Math.round((inflacao - 1) * 100)}%</div>
          </div>
          <div className="border border-line2 bg-panel2 px-3.5 py-2.5">
            <div className="font-mono text-[11px] text-faint">Crescimento p/ {temporada + 1}</div>
            <div className="mt-0.5 font-disp text-[22px] font-bold text-ice">+{tvGrowth.toFixed(1).replace('.', ',')}%</div>
          </div>
          <div className="border border-line2 bg-panel2 px-3.5 py-2.5">
            <div className="font-mono text-[11px] text-faint">Cap projetado {temporada + 1}</div>
            <div className="mt-0.5 font-disp text-[22px] font-bold text-ink">{fmtM(Math.round(cap * (1 + tvGrowth / 100)))}</div>
          </div>
        </div>
        <p className="mt-3 font-mono text-[11.5px] leading-relaxed text-faint">
          A cada temporada: <b className="text-dim">novo cap = cap × (1 + crescimento da TV)</b>. Os pedidos de free agents e renovações sobem
          com a inflação ({Math.round((inflacao - 1) * 100)}% acumulado) — times com pouco espaço sofrem para renovar estrelas.
        </p>
      </Panel>

    </div>
  );
}
