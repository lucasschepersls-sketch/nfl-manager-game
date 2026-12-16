import { useMemo, useState } from 'react';
import { useGame } from '../state/store';
import { teamById, fmtRecord } from '../game/season';
import { computeStandings } from '../game/tiebreakers';
import { calculateForecasts } from '../game/forecasts';
import { Panel, Bar, TeamCrest } from '../components/ui';
import type { Conf } from '../game/types';

const pctText = (value: number) => `${Math.round(value)}%`;

function Probability({ value, color = 'var(--color-grass)' }: { value: number; color?: string }) {
  return <div className="flex min-w-[108px] items-center gap-2"><Bar pct={value} color={color} /><b className="w-9 text-right font-mono text-[11px] tabular-nums text-ink">{pctText(value)}</b></div>;
}

export default function ForecastsScreen() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const [conf, setConf] = useState<Conf>(teamById(g, g.userTeam).conf);
  const report = useMemo(() => calculateForecasts(g), [g]);
  const standings = useMemo(() => computeStandings(g), [g]);
  const team = teamById(g, g.userTeam);
  const teamOdds = report.byTeam.get(team.id)!;
  const record = standings.get(team.id)!;
  const divisionTeams = g.teams.filter(item => item.conf === team.conf && item.div === team.div)
    .sort((a, b) => report.byTeam.get(b.id)!.divisionTitle - report.byTeam.get(a.id)!.divisionTitle);
  const confTeams = g.teams.filter(item => item.conf === conf)
    .sort((a, b) => report.byTeam.get(b.id)!.playoffs - report.byTeam.get(a.id)!.playoffs
      || report.byTeam.get(b.id)!.projectedWins - report.byTeam.get(a.id)!.projectedWins);
  const noUpcomingSeason = g.settings.fase === 'OFF' && report.gamesRemaining === 0;
  const phaseLabel = g.settings.fase === 'REG' ? `Semana ${g.settings.semana} de 18`
    : g.settings.fase === 'PRE' ? `Pré-temporada · semana ${g.settings.semana} de 2`
      : g.settings.fase === 'PO' ? 'Playoffs' : 'Offseason';

  const pctTile = (label: string, value: number, color: string, detail: string) => (
    <article className="border border-line2 bg-panel2 p-3">
      <div className="font-mono text-[10px] uppercase tracking-wider text-faint">{label}</div>
      <div className="mt-1 font-disp text-[32px] font-extrabold leading-none tabular-nums" style={{ color }}>{pctText(value)}</div>
      <div className="mt-2"><Bar pct={value} color={color} h={5} /></div>
      <div className="mt-1.5 font-body text-[11px] text-dim">{detail}</div>
    </article>
  );

  return <div className="space-y-4">
    <header className="panel flex flex-wrap items-center justify-between gap-4 border-l-2 border-l-gold px-4 py-3">
      <div className="flex items-center gap-3">
        <TeamCrest cor={team.cor} cor2={team.cor2} sigla={team.sigla} conf={team.conf} size={42} />
        <div><div className="font-mono text-[10px] uppercase tracking-[0.2em] text-faint">Previsões da liga · temporada {g.settings.temporada}</div>
          <h1 className="font-disp text-[26px] font-extrabold uppercase leading-tight">{team.cidade} {team.nome}</h1></div>
      </div>
      <div className="text-right"><div className="font-disp text-[18px] font-bold uppercase text-goldhi">{phaseLabel}</div>
        <div className="font-mono text-[10px] text-faint">{report.iterations.toLocaleString('pt-BR')} simulações · projeção aproximada</div></div>
    </header>

    {noUpcomingSeason ? <Panel title="Temporada encerrada">
      <p className="font-body text-[13px] leading-relaxed text-dim">As projeções da temporada {g.settings.temporada} foram encerradas. As probabilidades voltam quando a próxima temporada e seu calendário estiverem disponíveis.</p>
      <button className="btn btn-gold mt-3" onClick={() => dispatch({ type: 'SCREEN', screen: 'offseason' })}>Ver plano da offseason »</button>
    </Panel> : <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {pctTile('Chegar aos playoffs', teamOdds.playoffs, 'var(--color-grass)', `${teamOdds.projectedWins.toFixed(1).replace('.', ',')} vitórias projetadas`)}
        {pctTile('Vencer a divisão', teamOdds.divisionTitle, 'var(--color-goldhi)', `Atual: ${fmtRecord(record.wins, record.losses, record.ties)}`)}
        {pctTile('Vencer a conferência', teamOdds.conferenceTitle, 'var(--color-ice)', `${team.conf} · chegar ao Super Bowl`)}
        {pctTile('Campeão do Super Bowl', teamOdds.superBowl, 'var(--color-gold)', 'Probabilidade de conquistar o título')}
      </div>

      <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
        <Panel title="Faixa projetada no Draft" right={<span className="font-mono text-[10px] text-faint">20º–80º percentil</span>}>
          <div className="flex items-end gap-3">
            <div className="font-disp text-[44px] font-extrabold leading-none text-goldhi">#{teamOdds.draftPick.median}</div>
            <div className="pb-1 font-mono text-[12px] text-dim">mediana<br /><b className="text-ink">#{teamOdds.draftPick.low}–#{teamOdds.draftPick.high}</b> faixa provável</div>
          </div>
          <div className="mt-3 flex h-2 overflow-hidden border border-line2 bg-panel2" role="img" aria-label={`Faixa provável de escolha entre ${teamOdds.draftPick.low} e ${teamOdds.draftPick.high}, mediana ${teamOdds.draftPick.median}`}>
            <div className="h-full bg-gold/40" style={{ width: `${Math.max(2, teamOdds.draftPick.low / 32 * 100)}%` }} />
            <div className="h-full bg-goldhi" style={{ width: `${Math.max(2, (teamOdds.draftPick.high - teamOdds.draftPick.low) / 32 * 100)}%` }} />
            <div className="h-full bg-panel2" style={{ flex: 1 }} />
          </div>
          <p className="mt-2 font-body text-[11px] text-faint">A posição depende da campanha e do avanço nos playoffs. Quanto mais longe a equipe chegar, mais tarde será sua escolha.</p>
        </Panel>

        <Panel title={`Corrida pela divisão · ${team.conf} ${['Leste', 'Norte', 'Sul', 'Oeste'][team.div]}`} pad={false}>
          <div className="grid grid-cols-[1fr_58px_125px] gap-2 border-b border-line2 px-3 py-2 font-mono text-[9px] uppercase tracking-wider text-faint"><span>Franquia</span><span className="text-right">Vit. proj.</span><span className="text-right">Título da divisão</span></div>
          {divisionTeams.map(member => {
            const odds = report.byTeam.get(member.id)!; const standing = standings.get(member.id)!;
            return <div key={member.id} className={`grid grid-cols-[1fr_58px_125px] items-center gap-2 border-b border-line2 px-3 py-2 ${member.id === team.id ? 'bg-gold/5' : ''}`}>
              <div className="flex min-w-0 items-center gap-2"><TeamCrest cor={member.cor} cor2={member.cor2} sigla={member.sigla} conf={member.conf} size={22} /><div className="min-w-0 truncate font-body text-[12px]"><b>{member.sigla}</b><span className="ml-1.5 text-dim">{fmtRecord(standing.wins, standing.losses, standing.ties)}</span></div></div>
              <span className="text-right font-mono text-[11px] text-ink">{odds.projectedWins.toFixed(1)}</span><div className="flex justify-end"><Probability value={odds.divisionTitle} color={member.id === team.id ? 'var(--color-goldhi)' : 'var(--color-grass)'} /></div>
            </div>;
          })}
        </Panel>
      </div>

      <Panel title="Projeção de vagas nos playoffs" pad={false} right={<div className="flex gap-1">{(['AFC', 'NFC'] as Conf[]).map(c => <button key={c} className={`btn btn-sm ${conf === c ? 'btn-gold' : 'btn-ghost'}`} onClick={() => setConf(c)}>{c}</button>)}</div>}>
        <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>Ranking da chance</th><th>Franquia</th><th className="num">Vit. proj.</th><th>Chance de vaga</th><th className="num">Seed mais provável</th><th className="num">Escolha Draft</th></tr></thead><tbody>
          {confTeams.map((member, index) => {
            const odds = report.byTeam.get(member.id)!;
            const bestSeed = odds.seed.slice(1).reduce((best, chance, i, values) => chance > values[best - 1] ? i + 1 : best, 1);
            return <tr key={member.id} style={member.id === team.id ? { background: 'rgba(240,180,41,0.07)' } : undefined}>
              <td className={`num font-disp text-[18px] font-bold ${index < 7 ? 'text-grass' : 'text-faint'}`}>{index < 7 ? `#${index + 1}` : '—'}</td>
              <td><span className="inline-flex items-center gap-2"><TeamCrest cor={member.cor} cor2={member.cor2} sigla={member.sigla} conf={member.conf} size={22} /><b>{member.sigla}</b><span className="text-dim">{member.cidade} {member.nome}</span></span></td>
              <td className="num font-mono">{odds.projectedWins.toFixed(1)}</td>
              <td><Probability value={odds.playoffs} color={odds.playoffs >= 50 ? 'var(--color-grass)' : 'var(--color-ice)'} /></td>
              <td className="num font-mono text-dim">{odds.playoffs ? `#${bestSeed}` : '—'}</td>
              <td className="num font-mono text-goldhi">#{odds.draftPick.median}</td>
            </tr>;
          })}
        </tbody></table></div>
        <div className="border-t border-line2 px-3 py-2 font-body text-[10.5px] text-faint">Estimativas usam campanha atual, forma recente, força do elenco, comissão técnica, mando de campo, calendário restante e simulações de playoffs. Empates e critérios de desempate raros podem alterar a ordem projetada.</div>
      </Panel>
    </>}
  </div>;
}
