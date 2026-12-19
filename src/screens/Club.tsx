import { useState } from 'react';
import { useGame } from '../state/store';
import { LOCKER_INFO, weekKey, type LockerTalk } from '../game/locker';
import { climaDaPartida, mesDaRodada } from '../game/weather';
import { unitChemistry } from '../game/unitchem';
import {
  teamById, playersOf, capUsed, teamStrength, standings, validateRoster, fmtM,
  conferenceSeeds, playoffZone, fmtRecord,
} from '../game/season';
import { teamStage, teamChemistry, STAGE_ZONES, chemistryLabel, stageLabel } from '../game/franchise';
import { activeOwnerGoal, OWNER_STYLE_LABEL } from '../game/ownership';
import { TeamCrest, Bar, Panel, SeqBadge } from '../components/ui';
import { DeadlineChip } from '../components/DeadlineChip';
import type { GameState, Team } from '../game/types';

export function ClubHomeScreen() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const [newsOnlyMine, setNewsOnlyMine] = useState(false);
  const t = teamById(g, g.userTeam);
  const ownerGoal = activeOwnerGoal(g, g.userTeam);
  const { fase, semana, temporada } = g.settings;

  const roster = playersOf(g, g.userTeam);
  const ativos = roster.filter(p => p.status !== 'PS');
  const cap = capUsed(g, g.userTeam);
  const forca = teamStrength(g, g.userTeam);
  const lesionados = roster.filter(p => p.lesao > 0);
  const chk = validateRoster(g);
  const proximo = g.matches.find(m =>
    !m.jogada && m.fase === fase && m.rodada === semana &&
    (m.casa === g.userTeam || m.fora === g.userTeam));
  const oppId = proximo ? (proximo.casa === g.userTeam ? proximo.fora : proximo.casa) : null;
  const opp = oppId ? teamById(g, oppId) : null;
  const opponentReport = oppId ? g.opponentScouting.find(r => r.teamId === oppId && r.season === g.settings.temporada) : undefined;
  const reportPlayers = opponentReport?.keyPlayers.map(id => g.players.find(p => p.id === id)).filter(Boolean) ?? [];
  const emCasa = proximo ? proximo.casa === g.userTeam : false;

  // nome da rodada atual nos playoffs (Wild Card, Divisional, etc.)
  const roundNome = fase === 'PO' && g.bracket ? g.bracket[semana - 1]?.nome : null;
  // usuário eliminado: está nos playoffs mas não tem nenhum jogo futuro no bracket
  const temJogoFuturo = g.bracket?.some(round => round.jogos.some(j =>
    !j.jogada && (j.casa === g.userTeam || j.fora === g.userTeam))) ?? false;
  const eliminado = fase === 'PO' && !temJogoFuturo;
  const mensagensPendentes = g.messages.filter(m => !m.isRead && !m.isArchived);
  const urgentes = mensagensPendentes.filter(m => m.priority === 'urgent').length;

  const goalTone = ownerGoal?.status === 'achieved' ? 'var(--color-grass)' : ownerGoal?.status === 'missed' ? 'var(--color-blood)' : 'var(--color-gold)';
  const news = g.news.filter(n => !newsOnlyMine || n.teamIds?.includes(g.userTeam)).slice(0, 6);

  return (
    <div className="space-y-4">
      {/* banner da franquia: identidade, números rápidos, meta do dono e atalhos */}
      <div className="relative overflow-hidden rounded-[3px] border border-line border-l-[5px] bg-panel" style={{ borderLeftColor: t.cor }}>
        <div className="flex flex-wrap items-center gap-4 px-5 py-4">
          <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={56} />
          <div className="min-w-0">
            <div className="font-hand text-[32px] leading-none">{t.cidade} {t.nome}</div>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-dim">
              <span>Força <b className="text-ink">{forca}</b></span>
              <span>Elenco <b className={ativos.length === 53 ? 'text-grass' : 'text-blood'}>{ativos.length}/53</b></span>
              <span>Lesionados <b className={lesionados.length ? 'text-blood' : 'text-ink'}>{lesionados.length}</b></span>
              <span>Reputação <b className="text-ink">{t.reputacao}</b></span>
              <span>Cap livre <b className={g.settings.cap - cap < 0 ? 'text-blood' : 'text-grass'}>{fmtM(g.settings.cap - cap)}</b></span>
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <DeadlineChip />
            {!chk.ok && (
              <button className="btn btn-danger btn-sm" onClick={() => dispatch({ type: 'SCREEN', screen: fase === 'OFF' ? 'offseason' : 'elenco' })}
                title={chk.erros.join('\n')}>
                ⚠ {chk.erros.length} pendência{chk.erros.length > 1 ? 's' : ''}
              </button>
            )}
            {fase === 'OFF' && (
              <button className="btn btn-gold btn-sm" onClick={() => dispatch({ type: 'SCREEN', screen: 'offseason' })}>
                Continuar offseason · fase {g.offPhase ?? 1}/4 »
              </button>
            )}
            {mensagensPendentes.length > 0 && (
              <button className={`btn btn-sm ${urgentes ? 'btn-danger' : 'btn-ghost'}`} onClick={() => dispatch({ type: 'SCREEN', screen: 'inbox' })}>
                ✉ {mensagensPendentes.length} nova{mensagensPendentes.length === 1 ? '' : 's'}{urgentes ? ` · ${urgentes} urgente${urgentes === 1 ? '' : 's'}` : ''}
              </button>
            )}
          </div>
        </div>
        {ownerGoal && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line2 px-5 py-2.5 text-[13px]"
            title={`${ownerGoal.description} · Dono ${OWNER_STYLE_LABEL[t.ownerStyle ?? 'balanced']}`}>
            <span className="text-faint">Meta da diretoria</span>
            <b className="text-ink">{ownerGoal.title}</b>
            <div className="min-w-[120px] flex-1"><Bar pct={ownerGoal.progress} color={goalTone} /></div>
            <b style={{ color: goalTone }}>{ownerGoal.status === 'achieved' ? 'Cumprida' : ownerGoal.status === 'missed' ? 'Não atingida' : `${ownerGoal.progress}%`}</b>
          </div>
        )}
      </div>

      {fase === 'OFF' && <SeasonRecap g={g} />}
      {(fase === 'PO' || fase === 'OFF') && <HomePlayoffBracket g={g} />}

      {g.digest && g.digest.temporada === g.settings.temporada && (
        <button className="panel flex w-full items-center gap-4 px-5 py-3 text-left hover:bg-raise"
          onClick={() => dispatch({ type: 'SCREEN', screen: 'jornal' })}>
          <span className="text-[22px]" aria-hidden>📰</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] text-faint">Jornal da rodada, {g.digest.titulo}</span>
            <span className="block truncate text-[14.5px] font-semibold text-ink">{g.digest.manchete}</span>
          </span>
          <span className="text-[13px] text-gold">Ler »</span>
        </button>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {/* próximo jogo, com estudo do adversário e conversa de vestiário */}
        {eliminado ? (
          <PlayoffTracker g={g} className="lg:col-span-2" />
        ) : (
          <Panel title="Próximo jogo" className="lg:col-span-2">
            {opp && proximo ? (
              <>
                <div className="flex items-center gap-5">
                  <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={48} />
                  <div className="flex-1 text-center">
                    <div className="font-disp text-[20px] font-extrabold">{emCasa ? 'vs' : '@'} {opp.cidade} {opp.nome}</div>
                    <div className="text-[12.5px] text-dim">
                      {fase === 'PO' && roundNome ? roundNome : `Semana ${semana}`} · {emCasa ? 'em casa' : 'fora'} · força {teamStrength(g, opp.id)}
                    </div>
                    {(() => {
                      const casaT = g.teams.find(x => x.id === proximo.casa)!;
                      const c = climaDaPartida(casaT.sigla, mesDaRodada(fase, semana), proximo.id, fase === 'PO' && semana === 4);
                      const efeito = c.pass <= -5 ? 'atrapalha o passe e os chutes' : c.fg <= -4 ? 'atrapalha os chutes' : c.run <= -2 ? 'pesa na corrida' : 'sem efeito';
                      return <div className="mt-0.5 text-[12.5px] text-dim" title="Previsão para o dia do jogo">{c.icon} {c.nome} <span className="text-faint">({efeito})</span></div>;
                    })()}
                  </div>
                  <TeamCrest cor={opp.cor} cor2={opp.cor2} sigla={opp.sigla} conf={opp.conf} size={48} />
                </div>

                <div className="mt-4 border-t border-line2 pt-3">
                  {!opponentReport ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[13px] text-dim">Estudar o adversário dá +3% na defesa (1 ponto de scouting).</span>
                      <button className="btn btn-sm btn-ghost border-ice/60 text-ice" disabled={g.scoutBudget < 1} onClick={() => dispatch({ type: 'STUDY_OPPONENT', teamId: opp.id })}>
                        {g.scoutBudget < 1 ? 'Sem pontos' : 'Estudar adversário'}
                      </button>
                    </div>
                  ) : (
                    <div className="grid gap-2 text-[12.5px] sm:grid-cols-3">
                      <div><span className="text-faint">Forças </span>{opponentReport.strengths.map(item => <div key={item} className="text-blood">+ {item}</div>)}</div>
                      <div><span className="text-faint">Fraquezas </span>{opponentReport.weaknesses.map(item => <div key={item} className="text-grass">− {item}</div>)}</div>
                      <div><span className="text-faint">Tendências</span><div className="text-ink">Passe {opponentReport.passRate}% · corrida na 1ª {opponentReport.runOnFirstDown}%</div><div className="text-dim">Marcar: {reportPlayers.map(player => player?.nome).join(', ')}</div></div>
                    </div>
                  )}
                </div>

                <div className="mt-3 border-t border-line2 pt-3">
                  {t.vestiario === weekKey(g)
                    ? <p className="text-[13px] text-dim">Conversa de vestiário feita nesta semana · moral {t.moral} · química {t.quimica}</p>
                    : <div className="flex flex-wrap items-center gap-2">
                        <span className="mr-1 text-[13px] text-faint">Vestiário:</span>
                        {(Object.keys(LOCKER_INFO) as LockerTalk[]).map(k => (
                          <button key={k} className="btn btn-sm btn-ghost" title={LOCKER_INFO[k].desc} onClick={() => dispatch({ type: 'LOCKER', talk: k })}>
                            {LOCKER_INFO[k].label}
                          </button>
                        ))}
                      </div>}
                </div>
              </>
            ) : (
              <p className="text-[13px] text-dim">
                {fase === 'OFF' ? 'Sem jogos: janela de offseason (renovações, free agency e draft).' : 'Sem adversário definido para esta semana.'}
              </p>
            )}
          </Panel>
        )}

        <MiniStandings g={g} />
      </div>

      <Panel title="Notícias" pad={false} right={
        <button className={`btn btn-sm ${newsOnlyMine ? 'btn-gold' : 'btn-ghost'}`} onClick={() => setNewsOnlyMine(v => !v)} aria-pressed={newsOnlyMine}>
          {newsOnlyMine ? 'Meu clube ✓' : 'Meu clube'}
        </button>
      }>
        {news.length === 0 && <div className="p-5 text-center text-[13px] text-faint">Nenhuma notícia ainda.</div>}
        {news.map(n => (
          <article key={n.id} className="flex gap-3 border-b border-line2 px-4 py-2.5 last:border-b-0">
            <span className={`tag mt-[2px] h-fit shrink-0 ${n.priority === 'high' ? 'border-blood/50 text-blood' : 'border-gold/40 text-gold'}`}>{n.rotulo}</span>
            <p className="min-w-0 flex-1 text-[13px] leading-relaxed text-ink">{n.texto}</p>
            <span className="shrink-0 text-[11.5px] text-faint">{n.week ? `S${n.week}` : 'Off'}</span>
          </article>
        ))}
      </Panel>
    </div>
  );
}

function SeasonRecap({ g }: { g: GameState }) {
  const row = standings(g).find(r => r.teamId === g.userTeam);
  const title = g.campeoes.find(c => c.temporada === g.settings.temporada);
  const champ = title ? teamById(g, title.teamId) : null;
  const sb = g.matches.find(m => m.fase === 'PO' && m.rodada === 4 && m.jogada);
  const playoffGames = g.matches.filter(m => m.fase === 'PO' && m.jogada && (m.casa === g.userTeam || m.fora === g.userTeam)).length;
  const madePlayoffs = playoffGames > 0;
  return (
    <Panel title={`Resumo da temporada ${g.settings.temporada}`} className="border-gold/40">
      <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-center">
        <div>
          <div className="font-disp text-[24px] font-extrabold text-goldhi">{champ ? `${champ.cidade} ${champ.nome} é campeão` : 'Temporada encerrada'}</div>
          <p className="mt-1 font-mono text-[12px] text-dim">
            {row ? `Sua campanha: ${fmtRecord(row.v, row.d, row.e)} · ${row.pf} pontos feitos · ${row.pc} cedidos.` : 'Não foi possível recuperar a campanha desta temporada.'}
            {' '}{madePlayoffs ? `Playoffs: ${playoffGames} jogo${playoffGames === 1 ? '' : 's'} disputado${playoffGames === 1 ? '' : 's'}.` : 'O time não chegou aos playoffs.'}
          </p>
        </div>
        {sb && <div className="border border-line2 bg-panel2 px-4 py-2 text-center">
          <div className="font-mono text-[11.5px] text-faint">Super Bowl</div>
          <div className="mt-1 font-disp text-[20px] font-bold">{teamById(g, sb.casa).sigla} <span className="text-goldhi">{sb.placarCasa}–{sb.placarFora}</span> {teamById(g, sb.fora).sigla}</div>
        </div>}
      </div>
    </Panel>
  );
}

function HomePlayoffBracket({ g }: { g: GameState }) {
  const rounds = [
    { week: 1, label: 'Wild Card' }, { week: 2, label: 'Divisional' },
    { week: 3, label: 'Finais de conferência' }, { week: 4, label: 'Super Bowl' },
  ];
  return (
    <Panel title="Chaveamento dos playoffs" pad={false} right={<span className="font-mono text-[11.5px] text-faint">Resultados e próximos confrontos</span>}>
      <div className="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-4">
        {rounds.map(round => {
          const games = g.matches.filter(m => m.fase === 'PO' && m.rodada === round.week);
          const done = games.filter(m => m.jogada).length;
          return <section key={round.week} className="min-h-24 border border-line2 bg-panel2 p-2.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="font-disp text-[13px] font-bold text-ink">{round.label}</h3>
              <span className="font-mono text-[11.5px] text-faint">{games.length ? `${done}/${games.length}` : 'a definir'}</span>
            </div>
            {games.length === 0 ? <p className="font-mono text-[11.5px] text-faint">Confrontos ainda não definidos</p> : games.map((m, index) => {
              const home = teamById(g, m.casa); const away = teamById(g, m.fora);
              const hw = m.jogada && (m.placarCasa ?? 0) > (m.placarFora ?? 0);
              const aw = m.jogada && (m.placarFora ?? 0) > (m.placarCasa ?? 0);
              return <div key={m.id ?? `${round.week}-${index}`} className="mb-2 border-t border-line/70 pt-1.5 font-mono text-[11px]">
                <div className={`flex justify-between ${hw ? 'font-bold text-grass' : m.jogada ? 'text-faint' : 'text-ink'}`}><span>{home.sigla}</span><span>{m.jogada ? m.placarCasa : '—'}</span></div>
                <div className={`flex justify-between ${aw ? 'font-bold text-grass' : m.jogada ? 'text-faint' : 'text-ink'}`}><span>{away.sigla}</span><span>{m.jogada ? m.placarFora : '—'}</span></div>
              </div>;
            })}
          </section>;
        })}
      </div>
    </Panel>
  );
}

/* ============ Momento da franquia: REBUILD ↔ CONTENDER + química ============ */
export function FranchiseMomentPanel({ g, teamId }: { g: GameState; teamId: string }) {
  const stage = teamStage(g, teamId);
  const chem = teamChemistry(g, teamId);
  const needleColor = stage.score >= 70 ? 'var(--color-goldhi)' : stage.score >= 40 ? 'var(--color-grass)' : 'var(--color-ice)';

  return (
    <Panel title="Momento da franquia">
      {/* gauge REBUILD ↔ CONTENDER */}
      <div className="mb-4">
        <div className="mb-1 flex justify-between font-disp text-[13px] font-bold ">
          <span className="text-ice">◄ Rebuild</span>
          <span style={{ color: needleColor }}>{stageLabel(stage.score)}</span>
          <span className="text-goldhi">Contender ►</span>
        </div>
        <div className="relative h-3 overflow-hidden rounded-sm border border-line2"
          style={{ background: 'linear-gradient(90deg, var(--color-ice), var(--color-grass), var(--color-goldhi))' }}>
          <div className="absolute top-[-3px] h-[18px] w-[3px] bg-ink"
            style={{ left: `calc(${stage.score}% - 1px)` }} />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-4">
          <div><div className="font-mono text-[11.5px] text-faint">Campanha</div><Bar pct={stage.factors.campanha * 100} color="var(--color-grass)" /></div>
          <div><div className="font-mono text-[11.5px] text-faint">Talento</div><Bar pct={stage.factors.talento * 100} color="var(--color-goldhi)" /></div>
          <div><div className="font-mono text-[11.5px] text-faint">Janela de idade</div><Bar pct={stage.factors.janela * 100} color="var(--color-ice)" /></div>
          <div><div className="font-mono text-[11.5px] text-faint">Núcleo jovem</div><Bar pct={stage.factors.nucleos * 100} color="var(--color-grass)" /></div>
        </div>
      </div>

      {/* química */}
      <div className="border-t border-line2 pt-3">
        <div className="mb-1 flex justify-between font-mono text-[11.5px] text-dim"><span>Química do vestiário</span><b className="text-ink">{chem.score}/100</b></div>
        <Bar pct={chem.score} color="var(--color-grass)" />
        <div className="mt-1 font-mono text-[11px] text-faint">{chemistryLabel(chem.score)} · QB–WR1: {chem.qbLink} ano{chem.qbLink === 1 ? '' : 's'}</div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {unitChemistry(g.players.filter(p => p.teamId === teamId)).map(u => (
            <div key={u.k} title={`Titulares juntos há ${u.anos} ano(s) em média. Efeito em campo: ${u.bonus >= 0 ? '+' : ''}${u.bonus.toFixed(1)} de rating.`}>
              <div className="mb-1 flex justify-between text-[12px] text-dim"><span>{u.label}</span><b className="text-ink">{u.score}</b></div>
              <Bar pct={u.score} color={u.bonus >= 0.5 ? 'var(--color-grass)' : u.bonus >= 0 ? 'var(--color-ice)' : 'var(--color-blood)'} />
              <div className="mt-0.5 text-[11px] text-faint">{u.anos} ano(s) juntos · {u.bonus >= 0 ? '+' : ''}{u.bonus.toFixed(1)} em campo</div>
            </div>
          ))}
        </div>
        <div className="mt-3 border-t border-line2 pt-2 font-mono text-[11.5px] text-faint">
          {STAGE_ZONES.map(z => z.nome).join(' · ')}
        </div>
      </div>
    </Panel>
  );
}

/* ============ Mini classificação da conferência ============ */
function MiniStandings({ g }: { g: GameState }) {
  const t = teamById(g, g.userTeam);
  const seeds = conferenceSeeds(g, t.conf);
  const seedOf = new Map(seeds.map(s => [s.teamId, s.seed]));
  const inZone = playoffZone(g, t.conf).has(g.userTeam);
  // ordem = playoff picture: seeds 1→7 primeiro, depois os demais por campanha
  const rows = standings(g)
    .filter(r => teamById(g, r.teamId).conf === t.conf)
    .sort((a, b) => {
      const sa = seedOf.get(a.teamId);
      const sb = seedOf.get(b.teamId);
      if (sa != null && sb != null) return sa - sb;   // ambos com seed: pela posição
      if (sa != null) return -1;                      // com seed vem antes
      if (sb != null) return 1;
      return (b.v + b.e * 0.5) - (a.v + a.e * 0.5) || b.net - a.net;  // sem seed: campanha
    })
    .slice(0, 9);

  return (
    <Panel title={`Classificação ${t.conf}`} pad={false}
      right={<span className={`tag ${inZone ? 'border-grass/50 text-grass' : 'border-line text-faint'}`}>{inZone ? 'Na zona' : 'Fora da zona'}</span>}>
      <table className="tbl">
        <thead><tr><th /> <th>Clube</th><th className="num">W-L-T</th><th className="num">+/−</th><th className="hidden xl:table-cell">Últ.3</th></tr></thead>
        <tbody>
          {rows.map(r => {
            const rt = teamById(g, r.teamId);
            const sd = seedOf.get(r.teamId);
            const me = r.teamId === g.userTeam;
            return (
              <tr key={r.teamId} style={me ? { background: 'rgba(36,87,214,0.07)' } : undefined}>
                <td className="w-8 font-mono text-[11px] text-gold">{sd ? `#${sd}` : ''}</td>
                <td title={`${rt.cidade} ${rt.nome}`}><span className="mr-2 inline-block h-[9px] w-[9px]" style={{ background: rt.cor }} /><b>{rt.nome}</b></td>
                <td className="num font-disp font-bold ">{fmtRecord(r.v, r.d, r.e)}</td>
                <td className="num">{r.net > 0 ? `+${r.net}` : r.net}</td>
                <td className="hidden xl:table-cell"><SeqBadge seq={r.seq.slice(-3)} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Panel>
  );
}

/* ============ Rastreador de playoffs (quando o usuário é eliminado) ============ */
function MatchupRow({ team, score, win, played, isChamp }: { team: Team; score: number | null; win: boolean; played: boolean; isChamp: boolean }) {
  return (
    <div className={`flex items-center gap-2 px-2 py-1.5 ${win ? 'bg-[rgba(18,133,90,0.10)]' : ''} ${isChamp ? 'bg-[rgba(36,87,214,0.12)]' : ''}`}>
      <TeamCrest cor={team.cor} cor2={team.cor2} sigla={team.sigla} conf={team.conf} size={20} />
      <span className={`flex-1 truncate font-mono text-[12px] ${win ? 'font-bold text-grass' : played ? 'text-dim' : 'text-ink'}`}>
        {team.sigla}
      </span>
      {isChamp && <span className="text-[13px]">🏆</span>}
      {played && <span className={`font-disp text-[15px] font-bold ${win ? 'text-grass' : 'text-faint'}`}>{score}</span>}
    </div>
  );
}

function PlayoffTracker({ g, className }: { g: GameState; className?: string }) {
  const champ = g.campeoes[g.campeoes.length - 1];
  const champTeam = champ ? teamById(g, champ.teamId) : null;
  return (
    <Panel title="Eliminado — acompanhe a reta final" className={className}>
      <p className="mb-3 font-mono text-[12px] text-dim">
        Sua campanha terminou, mas a disputa pelo anel continua. Simule as semanas para ver quem avança até o Super Bowl.
      </p>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {g.bracket?.map(round => (
          <div key={round.nome}>
            <div className="mb-2 border-b border-line2 pb-1 font-disp text-[13px] font-bold text-goldhi">{round.nome}</div>
            <div className="space-y-2.5">
              {round.jogos.map((j, i) => {
                const c = teamById(g, j.casa); const f = teamById(g, j.fora);
                const winC = j.jogada && (j.pc ?? 0) > (j.pf ?? 0);
                const winF = j.jogada && (j.pf ?? 0) > (j.pc ?? 0);
                const champC = !!champTeam && champTeam.id === c.id && round.nome === 'Super Bowl';
                const champF = !!champTeam && champTeam.id === f.id && round.nome === 'Super Bowl';
                return (
                  <div key={i} className="divide-y divide-line2 border border-line2 bg-panel2">
                    <MatchupRow team={c} score={j.pc} win={winC} played={j.jogada} isChamp={champC} />
                    <MatchupRow team={f} score={j.pf} win={winF} played={j.jogada} isChamp={champF} />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {champTeam && (
        <div className="mt-4 border border-gold/50 bg-[rgba(36,87,214,0.08)] p-3 text-center">
          <span className="font-disp text-[15px] font-bold text-goldhi">
            🏆 {champTeam.cidade} {champTeam.nome} — campeão da temporada {g.settings.temporada}
          </span>
        </div>
      )}
    </Panel>
  );
}
