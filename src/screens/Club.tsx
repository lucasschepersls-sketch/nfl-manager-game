import { AssistentePainel } from '../components/Assistente';
import { abrirDobra, Dobra } from '../components/Dobra';
import { ofertasBlocoAtivas } from '../game/bloco';
import { nomeAsset } from '../game/trades';
import { RelatorioDoRival } from '../components/RelatorioRival';
import { reencontros } from '../game/magoas';
import { chanceReuniao, reuniaoFeita } from '../game/reuniaoElenco';
import { GraficoTemporada } from '../components/GraficoTemporada';
import { paraRetro } from '../game/retrospectiva';
import { OFF_PLAYS } from '../game/playbook';
import { VestiarioChip } from '../components/VestiarioChip';
import { useMemo, useState } from 'react';
import { corrida, marcosProximos, type CorridaId } from '../game/premios';
import { MarcosAVista } from '../components/Patches';
import { weeksPlayed } from '../game/seasonStats';
import { usePersistentState } from '../state/persist';
import { chancesReuniao, META_TXT, ORCAMENTO_TXT, PEDIDO_TXT, reuniaoPendente, type MetaPosicao, type Orcamento, type Pedido } from '../game/donoreuniao';
import { contrapropostasAtivas } from '../game/agente';
import { riscoHoldout } from '../game/contracts';
import { useGame } from '../state/store';
import { LOCKER_INFO, weekKey, type LockerTalk } from '../game/locker';
import { climaDaPartida, jogoNoturno, mesDaRodada } from '../game/weather';
import { unitChemistry } from '../game/unitchem';
import {
  teamById, playersOf, capUsed, teamStrength, standings, validateRoster, fmtM,
  conferenceSeeds, playoffZone, fmtRecord,
} from '../game/season';
import { teamStage, teamChemistry, STAGE_ZONES, chemistryLabel, stageLabel } from '../game/franchise';
import { activeOwnerGoal, OWNER_STYLE_LABEL } from '../game/ownership';
import { donoDe, PERSONA, personaDe } from '../game/donos';
import { humorDe, nomeHumor } from '../game/dono';
import { disputaAtual } from '../game/disputa';
import { podeAbrirDia } from '../game/diaPrazo';
import { TeamCrest, Bar, Panel, SeqBadge } from '../components/ui';
import { DeadlineChip } from '../components/DeadlineChip';
import { isInformativa } from '../game/messaging';
import { prazosPerto } from '../game/resumoSemana';
import { capitaes } from '../game/capitaes';
import { discursoDaSemana, discursosRestantes, jogoGrande, opcoesDiscurso } from '../game/discurso';
import { UNIDADE_INFO } from '../game/unidades';
import { FOCOS, MAX_FOCOS, focosAtivos, focoSugerido, type FocoPlano } from '../game/gameplan';
import type { GameState, Team } from '../game/types';
import { CorridaPlayoffs } from '../components/CorridaPlayoffs';
import { SEMANA_CORRIDA } from '../game/corrida';

export function ClubHomeScreen() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const [newsOnlyMine, setNewsOnlyMine] = usePersistentState('home.meuClube', true);
  const t = teamById(g, g.userTeam);
  const ownerGoal = activeOwnerGoal(g, g.userTeam);
  const { fase, semana, temporada } = g.settings;

  const roster = playersOf(g, g.userTeam);
  const ativos = roster.filter(p => (p.status !== 'PS' && p.status !== 'IR'));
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
  const mensagensPendentes = g.messages.filter(m => !m.isRead && !m.isArchived && !isInformativa(m));
  const urgentes = mensagensPendentes.filter(m => m.priority === 'urgent').length;

  const goalTone = ownerGoal?.status === 'achieved' ? 'var(--color-grass)' : ownerGoal?.status === 'missed' ? 'var(--color-blood)' : 'var(--color-gold)';
  const news = g.news.filter(n => !newsOnlyMine || n.teamIds?.includes(g.userTeam)).slice(0, 4);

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
            {fase === 'OFF' && (
              <button className="btn btn-gold btn-sm" onClick={() => dispatch({ type: 'SCREEN', screen: 'offseason' })}>
                Continuar offseason · fase {g.offPhase ?? 1}/4 »
              </button>
            )}
          </div>
        </div>
        {ownerGoal && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line2 px-5 py-2.5 text-[13px]"
            title={`${ownerGoal.description} · ${donoDe(g, t).nome}: ${PERSONA[personaDe(g, t.id)].nome}, ${PERSONA[personaDe(g, t.id)].txt}`}>
            <span className="text-faint">Meta de {donoDe(g, t).nome} <button className={`underline-offset-2 hover:underline ${humorDe(g).v <= -2 ? 'text-blood' : humorDe(g).v >= 2 ? 'text-grass' : 'text-dim'}`} onClick={() => dispatch({ type: 'SCREEN', screen: 'jobs' })}>({nomeHumor(humorDe(g).v)})</button></span>
            <b className="text-ink">{ownerGoal.title}</b>
            <div className="min-w-[120px] flex-1"><Bar pct={ownerGoal.progress} color={goalTone} /></div>
            <b style={{ color: goalTone }}>{ownerGoal.status === 'achieved' ? 'Cumprida' : ownerGoal.status === 'missed' ? 'Não atingida' : `${ownerGoal.progress}%`}</b>
          </div>
        )}
      </div>

      {fase === 'OFF' && <SeasonRecap g={g} />}
      {(fase === 'PO' || fase === 'OFF') && <HomePlayoffBracket g={g} />}

      {g.assistente === undefined && <AssistentePainel />}
      <ResumoSemana g={g} erros={chk.erros} podeDesfazer={!!st.semanaAnterior} />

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
                      return <div className="mt-0.5 text-[12.5px] text-dim" title="Previsão para o dia do jogo">{c.icon} {c.nome}{jogoNoturno(proximo.id, c.nome) ? ', à noite' : ''} <span className="text-faint">({efeito})</span></div>;
                    })()}
                  </div>
                  <TeamCrest cor={opp.cor} cor2={opp.cor2} sigla={opp.sigla} conf={opp.conf} size={48} />
                </div>

                <Dobra id="preparar" titulo="Preparar a partida" painel={false} resumo={resumoPreparo(g)}>
                <div className="pt-1">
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

                <RelatorioDoRival g={g} oppId={opp.id} />
                <PlanoDeJogo g={g} oppId={opp.id} />

                <div className="mt-3 border-t border-line2 pt-3">
                  {t.vestiario === weekKey(g)
                    ? <p className="flex flex-wrap items-center gap-2 text-[13px] text-dim">Conversa de vestiário feita nesta semana · moral {t.moral} · química {t.quimica} <VestiarioChip /></p>
                    : <div className="flex flex-wrap items-center gap-2">
                        <VestiarioChip className="mr-1" />
                        {(Object.keys(LOCKER_INFO) as LockerTalk[]).map(k => (
                          <button key={k} className="btn btn-sm btn-ghost" title={LOCKER_INFO[k].desc} onClick={() => dispatch({ type: 'LOCKER', talk: k })}>
                            {LOCKER_INFO[k].label}
                          </button>
                        ))}
                      </div>}
                  <DiscursoCapitao g={g} />
                  {fase === 'REG' && <ReuniaoElenco g={g} />}
                </div>
                </Dobra>
              </>
            ) : (
              <p className="text-[13px] text-dim">
                {fase === 'OFF' ? 'Sem jogos: janela de offseason (renovações, free agency e draft).' : 'Sem adversário definido para esta semana.'}
              </p>
            )}
          </Panel>
        )}

        <PrecisaDeVoce g={g} erros={chk.erros} />
        {fase === 'REG' && semana >= SEMANA_CORRIDA && <CorridaPlayoffs g={g} />}
      </div>

      {fase === 'PRE' && <ReuniaoDono g={g} />}
      {fase === 'PRE' && g.camp && g.camp.temporada === g.settings.temporada && g.camp.disputas.length > 0 && (
        <Dobra id="camp" titulo="Disputas de posição no training camp" resumo={g.camp.encerrado ? 'Encerradas' : `${g.camp.disputas.length} em aberto; a melhor pré-temporada fica com a vaga`}><CampPainel g={g} /></Dobra>
      )}
      {fase === 'REG' && weeksPlayed(g) >= 3 && (
        <Dobra id="corridas" titulo="Prêmios e marcos" resumo="Quem lidera a corrida a MVP e que marcas seus jogadores estão perto de bater">
          <div className="grid gap-4 p-3 lg:grid-cols-2"><CorridaMvp g={g} /><MarcosDoElenco g={g} /></div>
        </Dobra>
      )}
      {g.assistente !== undefined && fase !== 'OFF' && <AssistentePainel />}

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
/** Antes de um jogo grande, um capitão pode falar ao grupo. */
function DiscursoCapitao({ g }: { g: GameState }) {
  const { dispatch } = useGame();
  const motivo = jogoGrande(g), feito = discursoDaSemana(g), ops = opcoesDiscurso(g), restam = discursosRestantes(g);
  if (!motivo) return null;
  const nome = feito && g.players.find(p => p.id === feito.pid)?.nome;
  return (
    <div className="mt-3 border-t border-line2 pt-3 text-[13px]" data-discurso>
      <div className="text-dim">Jogo grande: {motivo}</div>
      {feito ? <p className={`mt-1 ${feito.ok ? 'text-grass' : 'text-blood'}`}>{nome} {feito.ok ? 'incendiou o grupo' : 'falou, mas a fala não pegou'}: {UNIDADE_INFO[feito.unidade].artigo} {feito.ok ? 'entra mais forte' : 'entra abaixo do normal'}.</p>
        : restam <= 0 ? <p className="mt-1 text-faint">Os capitães já fizeram todos os discursos desta temporada.</p>
        : !ops.length ? <p className="mt-1 text-faint">Sem capitão em condições de falar. Nomeie um em Elenco.</p>
        : <>
          <div className="mt-1.5 flex flex-wrap gap-2">{ops.map(o => (
            <button key={o.unidade} className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'DISCURSO', unidade: o.unidade })}>{o.p.nome} fala, {UNIDADE_INFO[o.unidade].label.toLowerCase()} ({o.chance}%)</button>))}</div>
          <p className="mt-1.5 text-[12px] text-faint">Se pegar, a unidade joga melhor e a moral sobe 2. Se não, acontece o contrário. Restam {restam} nesta temporada.</p>
        </>}
    </div>
  );
}

/** O que já está definido para o próximo jogo, em uma linha. */
function resumoPreparo(g: GameState): string {
  const focos = focosAtivos(g, g.userTeam).map(f => FOCOS[f].label.toLowerCase()), falou = teamById(g, g.userTeam).vestiario === weekKey(g);
  const itens = [focos.length ? `Focos: ${focos.join(' e ')}` : g.assistente?.plano ? 'A comissão define o foco da defesa' : 'Sem foco definido'];
  if (falou) itens.push('vestiário já ouviu você'); else if (g.assistente?.vestiario) itens.push('a comissão cuida do vestiário');
  if (jogoGrande(g)) itens.push('jogo grande');
  return itens.join(' · ');
}

/** Até 2 focos para a semana; o motor aplica e a narração do jogo mostra o plano. */
function PlanoDeJogo({ g, oppId }: { g: GameState; oppId: string }) {
  const { dispatch } = useGame();
  const ativos = focosAtivos(g, g.userTeam);
  const sug = focoSugerido(g, oppId);
  return (
    <div id="plano-de-jogo" className="mt-3 scroll-mt-24 border-t border-line2 pt-3">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[13px]">
        <span className="text-faint">Plano de jogo <span className="text-[12px]">(até {MAX_FOCOS} focos)</span></span>
        {sug && !ativos.includes(sug) && <span className="text-[12px] text-dim">O scouting sugere: <b className="text-ink">{FOCOS[sug].label}</b></span>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {(Object.keys(FOCOS) as FocoPlano[]).map(f => (
          <button key={f} title={FOCOS[f].desc} aria-pressed={ativos.includes(f)} onClick={() => dispatch({ type: 'FOCO', foco: f })}
            className={`btn btn-sm ${ativos.includes(f) ? 'btn-gold' : 'btn-ghost'}`}>
            {FOCOS[f].lado === 'def' ? '🛡' : '🏈'} {FOCOS[f].label}{f === sug ? ' ★' : ''}
          </button>
        ))}
      </div>
      <div className="mb-1.5 mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px]">
        <span className="text-faint">Jogadas ensaiadas <span className="text-[12px]">(até 3 · valem no controle completo)</span></span>
        <span className="text-[12px] text-dim">Chamadas no jogo, rendem mais; o resto do playbook segue igual.</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {OFF_PLAYS.map(p => {
          const on = !!g.teams.find(t => t.id === g.userTeam)?.ensaiadas?.includes(p.id);
          return (
            <button key={p.id} title={p.desc} aria-pressed={on} onClick={() => dispatch({ type: 'ENSAIAR', id: p.id })}
              className={`btn btn-sm ${on ? 'btn-gold' : 'btn-ghost'}`}>{on ? '⭐ ' : ''}{p.nome}</button>
          );
        })}
      </div>
    </div>
  );
}

/** Tudo que espera uma decisão sua, num lugar só; o resto da home é contexto. */
function ReuniaoDono({ g }: { g: GameState }) {
  const { dispatch } = useGame();
  const [orc, setOrc] = useState<Orcamento>('normal');
  const [meta, setMeta] = useState<MetaPosicao>('aceitar');
  const [ped, setPed] = useState<Pedido>('nenhum');
  const goal = activeOwnerGoal(g);
  if (g.reuniao?.temporada === g.settings.temporada) return (
    <Dobra id="reuniao-feita" titulo={`Reunião com ${donoDe(g, teamById(g, g.userTeam)).nome}`} resumo={`Feita. ${g.reuniao.resumo.join(' ')}`}>
      <ul className="space-y-0.5 px-4 py-3 text-[13px] text-dim">{g.reuniao.resumo.map((r, i) => <li key={i}>{r}</li>)}</ul>
    </Dobra>
  );
  if (!reuniaoPendente(g) || !goal) return null;
  const ch = chancesReuniao(g, orc, meta);
  const grupo = <T extends string>(titulo: string, ops: Record<T, string>, v: T, set: (x: T) => void, extra?: (k: T) => string) => (
    <fieldset className="min-w-[220px] flex-1">
      <legend className="mb-1 text-[12px] text-faint">{titulo}</legend>
      {(Object.keys(ops) as T[]).map(k => (
        <label key={k} className="flex cursor-pointer items-start gap-2 py-0.5 text-[13px]">
          <input type="radio" className="mt-1" checked={v === k} onChange={() => set(k)} />
          <span className={v === k ? 'text-ink' : 'text-dim'}>{ops[k]}{extra?.(k)}</span>
        </label>
      ))}
    </fieldset>
  );
  return (
    <Dobra id="reuniao" titulo={`Reunião com ${donoDe(g, teamById(g, g.userTeam)).nome}`} resumo="Negocie orçamento, meta e investimento, uma vez por ano">
      <div className="px-4 py-3">
      <p className="mb-3 text-[13px] text-dim">Meta proposta: <b className="text-ink">{goal.title}</b>. {goal.description}</p>
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        {grupo('Orçamento da temporada', ORCAMENTO_TXT, orc, setOrc)}
        {grupo('A meta', META_TXT, meta, setMeta, k => k === 'aliviar' ? ` · ${ch.aliviar}%` : '')}
        {grupo('Pedido de investimento', PEDIDO_TXT, ped, setPed, k => k !== 'nenhum' ? ` · ${ch.pedido}%` : '')}
      </div>
      <button className="btn btn-gold mt-3" onClick={() => dispatch({ type: 'REUNIAO', orcamento: orc, meta, pedido: ped })}>Fazer a reunião</button>
      </div>
    </Dobra>
  );
}

function CampPainel({ g }: { g: GameState }) {
  const { dispatch } = useGame();
  const c = g.camp!;
  if (!c.disputas.length) return null;
  return (
    <Panel title="Training camp: disputas de posição" right={<span className="text-[12px] text-faint">{c.encerrado ? 'encerrado' : `decide no fim da semana 2`}</span>} pad={false}>
      {c.disputas.map(d => {
        const tit = g.players.find(p => p.id === d.titularId), des = g.players.find(p => p.id === d.desafianteId);
        if (!tit || !des) return null;
        const pct = 50 + d.placar / 2;
        return (
          <div key={d.pos} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line2 px-4 py-2 text-[13px] last:border-b-0">
            <b className="w-8 text-faint">{d.pos}</b>
            <button className={`btn btn-sm ${d.favorito === 'titular' ? 'btn-gold' : 'btn-ghost'}`} disabled={c.encerrado} title="Dar mais snaps com o 1º time" onClick={() => dispatch({ type: 'CAMP_FAVORECER', pos: d.pos, quem: 'titular' })}>{tit.nome} · {tit.ovr}</button>
            <div className="relative h-2 min-w-[90px] flex-1 overflow-hidden rounded bg-raise" title={d.placar > 0 ? `${des.nome} à frente` : d.placar < 0 ? `${tit.nome} à frente` : 'Empatados'}>
              <div className="absolute inset-y-0 left-0 bg-ice" style={{ width: `${100 - pct}%` }} />
              <div className="absolute inset-y-0 right-0 bg-gold" style={{ width: `${pct}%` }} />
            </div>
            <button className={`btn btn-sm ${d.favorito === 'desafiante' ? 'btn-gold' : 'btn-ghost'}`} disabled={c.encerrado} title="Dar mais snaps com o 1º time" onClick={() => dispatch({ type: 'CAMP_FAVORECER', pos: d.pos, quem: 'desafiante' })}>{des.nome} · {des.ovr}{des.idade <= 24 ? ' (jovem)' : ''}</button>
          </div>
        );
      })}
      <p className="px-4 py-2 text-[12px] text-faint">Clique num nome para dar a ele mais snaps com o primeiro time. Quem fechar a pré-temporada na frente fica com a vaga.</p>
    </Panel>
  );
}

function ResumoSemana({ g, erros, podeDesfazer }: { g: GameState; erros: string[]; podeDesfazer: boolean }) {
  const { dispatch } = useGame();
  const r = g.lastResult;
  const linhas: { k: string; txt: string; cor?: string }[] = [];
  if (r && (r.casaId === g.userTeam || r.foraId === g.userTeam)) {
    const casa = r.casaId === g.userTeam;
    const meu = casa ? r.placarCasa : r.placarFora, deles = casa ? r.placarFora : r.placarCasa;
    const opp = teamById(g, casa ? r.foraId : r.casaId);
    const res = meu > deles ? 'Vitória' : meu < deles ? 'Derrota' : 'Empate';
    linhas.push({ k: 'r', txt: `${res} por ${meu} a ${deles} ${casa ? 'contra' : 'fora, contra'} o ${opp.sigla}.`, cor: meu > deles ? 'var(--color-grass)' : meu < deles ? 'var(--color-blood)' : undefined });
  }
  const lesNovos = playersOf(g, g.userTeam).filter(p => p.lesao > 0 && p.status !== 'IR').sort((a, b) => b.ovr - a.ovr);
  const rs = g.resumoSemana?.ano === g.settings.temporada ? g.resumoSemana : undefined;
  if (!rs) {
    if (lesNovos.length) linhas.push({ k: 'l', txt: `${lesNovos.length} lesionado(s): ${lesNovos.slice(0, 2).map(p => `${p.nome} (${p.lesao} sem.)`).join(', ')}${lesNovos.length > 2 ? '…' : ''}` });
    else if (r) linhas.push({ k: 'l', txt: 'Ninguém se machucou.' });
  }
  const ofertas = (g.ofertasTroca?.length ?? 0) + (g.ofertasBloco?.length ?? 0);
  if (erros.length || ofertas) linhas.push({ k: 'p', txt: erros.length ? `Pendência: ${erros[0]}` : `${ofertas} oferta(s) de troca esperando resposta.`, cor: erros.length ? 'var(--color-blood)' : undefined });
  const digest = g.digest && g.digest.temporada === g.settings.temporada ? g.digest : null;
  if (!r && !digest) return null;
  return (
    <div className="panel">
    <div className="flex flex-wrap items-start gap-x-6 gap-y-2 px-5 py-3">
      <div className="min-w-0 flex-1 space-y-0.5 text-[13.5px]">
        <div className="text-[12px] text-faint">Sua semana</div>
        {linhas.map(l => <div key={l.k} className="truncate" style={l.cor ? { color: l.cor } : undefined}>{l.txt}</div>)}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        {digest && (
          <button className="max-w-[260px] truncate text-right text-[12.5px] text-gold hover:underline" onClick={() => dispatch({ type: 'SCREEN', screen: 'jornal' })} title={digest.manchete}>
            📰 {digest.manchete} »
          </button>
        )}
        {podeDesfazer && (
          <button className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'UNDO_WEEK' })} title="Volta ao estado antes da última semana jogada (Shift+U)">↩ Desfazer semana</button>
        )}
      </div>
    </div>
    {rs && <SemanasAnteriores g={g} atual={rs} />}
    </div>
  );
}

/** Navega pelos resumos desta temporada; ao jogar outra semana, volta para o mais novo. */
function SemanasAnteriores({ g, atual }: { g: GameState; atual: NonNullable<GameState['resumoSemana']> }) {
  const chave = `${atual.ano}-${atual.fase}-${atual.semana}`;
  const l = g.resumos?.length ? g.resumos : [atual];
  const [pos, setPos] = useState<{ chave: string; volta: number }>({ chave, volta: 0 });
  const volta = pos.chave === chave ? Math.min(pos.volta, l.length - 1) : 0;
  const rs = volta === 0 ? atual : l[l.length - 1 - volta];
  const ir = (n: number) => setPos({ chave, volta: n });
  const [grafico, setGrafico] = usePersistentState('club.grafico', false);
  const nome = `${rs.fase === 'PRE' ? 'Pré-temporada, semana' : rs.fase === 'PO' ? 'Playoffs, rodada' : 'Semana'} ${rs.semana}`;
  const j = rs.jogo;
  return (<>
    {l.length > 1 && (
      <div className="flex flex-wrap items-center gap-2 border-t border-line2 px-5 pt-2.5 text-[12.5px]" data-semanas>
        <button className="btn btn-sm btn-ghost" aria-label="Semana anterior" disabled={volta >= l.length - 1} onClick={() => ir(volta + 1)}>‹</button>
        <b className="text-ink">{nome}</b>
        <button className="btn btn-sm btn-ghost" aria-label="Semana seguinte" disabled={volta === 0} onClick={() => ir(volta - 1)}>›</button>
        {volta > 0 && <>
          <span className={j ? j.meu > j.deles ? 'text-grass' : j.meu < j.deles ? 'text-blood' : 'text-dim' : 'text-faint'}>{j ? `${j.meu > j.deles ? 'Vitória' : j.meu < j.deles ? 'Derrota' : 'Empate'} por ${j.meu} a ${j.deles} ${j.casa ? 'contra' : 'fora, contra'} o ${teamById(g, j.opp).sigla}` : 'Folga'}</span>
          <button className="text-gold hover:underline" onClick={() => ir(0)}>Voltar à última</button>
        </>}
        <button className="ml-auto text-gold hover:underline" aria-expanded={grafico} onClick={() => setGrafico(!grafico)}>{grafico ? 'Fechar gráfico' : 'Gráfico da temporada'}</button>
      </div>
    )}
    <DetalheSemana g={g} rs={rs} antiga={volta > 0} />
    {grafico && l.length > 1 && <div className="border-t border-line2 px-5 py-3"><GraficoTemporada g={g} l={paraRetro(l)} /></div>}
  </>);
}

function ReuniaoElenco({ g }: { g: GameState }) {
  const { dispatch } = useGame();
  const [aberto, setAberto] = useState(false);
  const feita = reuniaoFeita(g);
  if (feita) return feita.semana === g.settings.semana ? <p className="mt-2 text-[12.5px] text-dim">Reunião de elenco feita: {feita.deu ? <span className="text-grass">o clima virou</span> : <span className="text-blood">saiu do controle</span>}. Sem treino nesta semana.</p> : null;
  const { chance, fatores } = chanceReuniao(g);
  return (
    <div className="mt-2 text-[12.5px]" data-reuniao-elenco>
      <button className="btn btn-sm btn-ghost" aria-expanded={aberto} onClick={() => setAberto(v => !v)}>Reunião de elenco (1 por temporada)</button>
      {aberto && <div className="mt-2 border border-line2 px-3 py-2">
        <p><b>{chance}% de dar certo.</b> <span className="text-dim">Se der: moral do elenco +8 e química +3. Se não: −5 e −2. Nos dois casos, o time fica sem treino nesta semana.</span></p>
        <ul className="mt-1 text-dim">{fatores.map(f => <li key={f.txt}><b className={f.v > 0 ? 'text-grass' : 'text-blood'}>{f.v > 0 ? '+' : '−'}{Math.abs(f.v)}</b> {f.txt}</li>)}</ul>
        <button className="btn btn-sm btn-gold mt-2" onClick={() => dispatch({ type: 'REUNIAO_ELENCO' })}>Convocar a reunião</button>
      </div>}
    </div>
  );
}

function DetalheSemana({ g, rs, antiga }: { g: GameState; rs: NonNullable<GameState['resumoSemana']>; antiga: boolean }) {
  const { dispatch } = useGame();
  const go = (screen: import('../game/types').Screen) => () => dispatch({ type: 'SCREEN', screen });
  const prazos = antiga ? [] : prazosPerto(g);
  const d = rs.moral.para - rs.moral.de;
  const sinal = (v: number) => (v > 0 ? `+${v}` : String(v));
  const cor = (v: number) => v > 0 ? 'text-grass' : v < 0 ? 'text-blood' : 'text-faint';
  const Bloco = ({ titulo, tela, children }: { titulo: string; tela: import('../game/types').Screen; children: React.ReactNode }) => (
    <div className="min-w-0 text-[13px] leading-relaxed">
      <button className="text-[12px] font-semibold text-dim hover:text-gold hover:underline" onClick={go(tela)}>{titulo}</button>
      {children}
    </div>
  );
  return (
    <div className="grid gap-x-6 gap-y-3 px-5 py-3 sm:grid-cols-2 lg:grid-cols-4" data-resumo-semana>
      <Bloco titulo="Moral" tela="elenco">
        <div>Média do elenco {rs.moral.para} <span className={cor(d)}>({d === 0 ? 'igual' : sinal(d)})</span></div>
        {rs.moral.subiu && <div className="text-dim">{rs.moral.subiu.nome} <span className="text-grass">{sinal(rs.moral.subiu.d)}</span></div>}
        {rs.moral.caiu && <div className="text-dim">{rs.moral.caiu.nome} <span className="text-blood">{sinal(rs.moral.caiu.d)}</span></div>}
        {rs.capitaes && <div className="text-dim">{rs.capitaes}</div>}
      </Bloco>
      <Bloco titulo="Lesões" tela="dm">
        {rs.lesoes.length === 0 && <div>Ninguém se machucou.</div>}
        {rs.lesoes.slice(0, 3).map(l => <div key={l.pid}>{l.nome} ({l.pos}): <span className="text-blood">{l.semanas} sem.</span></div>)}
        {rs.lesoes.length > 3 && <div className="text-faint">e mais {rs.lesoes.length - 3}</div>}
        {rs.voltaram.length > 0 && <div className="text-grass">Voltou: {rs.voltaram.slice(0, 3).join(', ')}{rs.voltaram.length > 3 ? ` e mais ${rs.voltaram.length - 3}` : ''}</div>}
        {rs.sacrificio.map((x, i) => <div key={i} className="text-dim">{x}</div>)}
      </Bloco>
      <Bloco titulo="Treino" tela="taticas">
        {rs.fase === 'PO' ? <div className="text-faint">Sem treino de evolução nos playoffs.</div> : rs.treino.length === 0 && <div>Ninguém subiu de nota.</div>}
        {rs.treino.slice(0, 3).map(x => <div key={x.nome}>{x.nome} <span className="text-grass">{x.de} → {x.para}</span></div>)}
        {rs.treino.length > 3 && <div className="text-faint">e mais {rs.treino.length - 3}</div>}
        {rs.treinoExtra.map(x => <div key={x} className="text-dim">{x}</div>)}
      </Bloco>
      <Bloco titulo="Diretoria e prazos" tela="inbox">
        {rs.diretoria && <div>Avaliação {rs.diretoria.nota}/100{rs.diretoria.d !== 0 && <span className={cor(rs.diretoria.d)}> ({sinal(rs.diretoria.d)})</span>}</div>}
        {prazos.map(x => <button key={x.txt} className="block text-left text-gold hover:underline" onClick={go('elenco')}>{x.txt}</button>)}
        {!antiga && prazos.length === 0 && <div className="text-dim">Nenhuma promessa perto de vencer.</div>}
      </Bloco>
    </div>
  );
}

function PrecisaDeVoce({ g, erros }: { g: GameState; erros: string[] }) {
  const [tudo, setTudo] = useState(false);
  const { dispatch } = useGame();
  const t = teamById(g, g.userTeam);
  const go = (screen: import('../game/types').Screen) => dispatch({ type: 'SCREEN', screen });
  const msgs = g.messages.filter(m => !m.isRead && !m.isArchived && !isInformativa(m)).sort((a, b) => (b.priority === 'urgent' ? 1 : 0) - (a.priority === 'urgent' ? 1 : 0) || b.createdAt - a.createdAt);
  const ofertas = g.ofertasTroca ?? [];
  const holdouts = playersOf(g, g.userTeam).filter(p => p.holdout || p.holdin);
  const itens: { k: string; txt: string; tom: 'blood' | 'gold'; acao: () => void; botao: string; alt?: { txt: string; acao: () => void } }[] = [
    ...erros.slice(0, 3).map((e, i) => ({ k: `e${i}`, txt: e, tom: 'blood' as const, acao: () => go(g.settings.fase === 'OFF' ? 'offseason' : 'elenco'), botao: 'Resolver' })),
    ...(erros.length > 3 ? [{ k: 'emais', txt: `+${erros.length - 3} pendência(s) de elenco`, tom: 'blood' as const, acao: () => go('elenco'), botao: 'Ver' }] : []),
    ...(podeAbrirDia(g) ? [{ k: 'prazo', txt: 'Dia do prazo final: acompanhe o mercado hora a hora', tom: 'blood' as const, acao: () => go('mercado-trocas'), botao: 'Abrir' }] : []),
    ...(disputaAtual(g) ? [{ k: 'disputa', txt: `${teamById(g, disputaAtual(g)!.rival).sigla} entrou na disputa por ${g.players.find(p => p.id === disputaAtual(g)!.alvo)?.nome}`, tom: 'blood' as const, acao: () => go('mercado-trocas'), botao: 'Responder' }] : []),
    ...ofertas.map(o => ({ k: o.id, txt: `${teamById(g, o.teamId).sigla} ${o.tipo === 'vender' ? 'quer um jogador seu' : 'oferece um jogador'} por uma ${o.round}ª rodada`, tom: 'gold' as const, acao: () => go('trades'), botao: 'Ver oferta' })),
    ...ofertasBlocoAtivas(g).map(o => ({ k: o.id, txt: `${teamById(g, o.teamId).sigla} paga ${o.receber.map(a => nomeAsset(g, a)).join(' e ')} por ${g.players.find(p => p.id === o.playerId)?.nome}`, tom: 'gold' as const, acao: () => go('mercado-trocas'), botao: 'Ver' })),
    ...(reuniaoPendente(g) ? [{ k: 'dono', txt: `${donoDe(g, t).nome} propõe a meta do ano: ${activeOwnerGoal(g)!.title}`, tom: 'gold' as const, acao: () => { abrirDobra('reuniao'); setTimeout(() => document.getElementById('dobra-reuniao')?.scrollIntoView({ behavior: 'smooth' }), 60); }, botao: 'Negociar', alt: { txt: 'Aceitar', acao: () => dispatch({ type: 'REUNIAO', orcamento: 'normal', meta: 'aceitar', pedido: 'nenhum' }) } }] : []),
    ...(capitaes(g).length === 0 && !g.assistente?.capitaes && (g.settings.fase === 'PRE' || (g.settings.fase === 'REG' && g.settings.semana <= 3)) ? [{ k: 'cap', txt: 'O time está sem capitães: escolha até 3', tom: 'gold' as const, acao: () => go('elenco'), botao: 'Escolher' }] : []),
    ...(() => {
      const m = g.settings.fase === 'OFF' || g.settings.fase === 'PRE' ? undefined : g.matches.find(x => !x.jogada && x.fase === g.settings.fase && x.rodada === g.settings.semana && (x.casa === g.userTeam || x.fora === g.userTeam));
      const r = m && reencontros(g, m.casa === g.userTeam ? m.fora : m.casa), x = r && (r.jogadores[0] ?? r.staff[0]);
      return x ? [{ k: 'reenc', txt: `Reencontro: ${x.nome}, ${x.magoa!.motivo} em ${x.magoa!.ano}, joga com algo a provar`, tom: 'gold' as const, acao: () => r!.jogadores[0] ? dispatch({ type: 'OPEN_CARD', playerId: r!.jogadores[0].id }) : go('calendario'), botao: 'Ver' }] : [];
    })(),
    ...contrapropostasAtivas(g).map(c => ({ k: `c${c.playerId}`, txt: `Contraproposta do agente de ${c.nome}`, tom: 'gold' as const, acao: () => go('negociacoes'), botao: 'Ver' })),
    ...(() => {
      // um holdout por time: avisa o mais valioso em risco
      const r = playersOf(g, g.userTeam).map(p => ({ p, r: riscoHoldout(p, g.settings.inflacao, g.settings.temporada) })).filter(x => x.r).sort((a, b) => b.p.ovr - a.p.ovr)[0];
      return r ? [{ k: `h${r.p.id}`, txt: `${r.p.nome} pode fazer holdout na offseason: ganha ${Math.round(r.r!.gap * 100)}% abaixo do mercado`, tom: 'gold' as const, acao: () => go('negociacoes'), botao: 'Estender' }] : [];
    })(),
    ...holdouts.map(p => ({ k: p.id, txt: `${p.nome} está em ${p.holdout ? 'holdout' : 'hold-in'}${p.holdoutSemanas ? ` há ${p.holdoutSemanas} semana(s)` : ''}: ${p.holdout ? 'não treina nem joga' : 'joga, mas não treina'}, moral ${p.moral}`, tom: p.holdout ? 'blood' as const : 'gold' as const, acao: () => go('negociacoes'), botao: 'Negociar' })),
    ...msgs.slice(0, 4).map(m => ({ k: `m${m.id}`, txt: m.subject, tom: (m.priority === 'urgent' ? 'blood' : 'gold') as 'blood' | 'gold', acao: () => go('inbox'), botao: 'Abrir' })),
  ];
  const seeds = conferenceSeeds(g, t.conf);
  const seed = seeds.find(x => x.teamId === g.userTeam)?.seed;
  const me = standings(g).find(r => r.teamId === g.userTeam);
  return (
    <Panel title="Precisa de você" pad={false} right={itens.length ? <span className="tag border-blood/50 text-blood">{itens.length}</span> : undefined}>
      {itens.length === 0 && <p className="px-4 py-4 text-[13px] text-dim">Nada pendente. Pode jogar a semana.</p>}
      {itens.slice(0, tudo ? undefined : 3).map(i => (
        <div key={i.k} className="flex flex-wrap items-center justify-end gap-2 border-b border-line2 px-4 py-2 text-[13px] last:border-b-0">
          <span className={`h-2 w-2 shrink-0 rounded-full ${i.tom === 'blood' ? 'bg-blood' : 'bg-gold'}`} />
          <span className="min-w-[130px] flex-1">{i.txt}</span>
          {i.alt && <button className="btn btn-sm btn-gold shrink-0" onClick={i.alt.acao}>{i.alt.txt}</button>}
          <button className="btn btn-sm btn-ghost shrink-0" onClick={i.acao}>{i.botao}</button>
        </div>
      ))}
      {itens.length > 3 && <button className="w-full px-4 py-2 text-left text-[12.5px] text-gold hover:underline" aria-expanded={tudo} onClick={() => setTudo(!tudo)}>{tudo ? 'Mostrar só as 3 primeiras' : `Ver mais ${itens.length - 3}`}</button>}
      {me && g.settings.fase !== 'OFF' && (
        <button className="flex w-full items-center justify-between border-t border-line2 px-4 py-2 text-left text-[12.5px] text-dim hover:bg-raise" onClick={() => go('classificacao')}>
          <span>{g.settings.fase === 'PRE' ? 'Pré-temporada não vale na tabela' : `${fmtRecord(me.v, me.d, me.e)} · ${seed ? `seed #${seed} da ${t.conf}` : `fora da zona de playoffs da ${t.conf}`}`}</span>
          <span className="text-gold">Classificação »</span>
        </button>
      )}
    </Panel>
  );
}

export function MiniStandings({ g }: { g: GameState }) {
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
                <td title={`${rt.cidade} ${rt.nome}`}><span className="inline-flex items-center gap-1.5"><TeamCrest {...rt} size={18} /><b>{rt.nome}</b></span></td>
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

const CORRIDAS: [CorridaId, string][] = [['mvp', 'MVP'], ['dpoy', 'DPOY'], ['oroy', 'Calouro ataque'], ['droy', 'Calouro defesa']];

function CorridaMvp({ g }: { g: GameState }) {
  const { dispatch } = useGame();
  const [aba, setAba] = usePersistentState<CorridaId>('home.corrida', 'mvp');
  const sem = weeksPlayed(g);
  const lista = useMemo(() => corrida(g, aba, Math.max(1, Math.floor(sem * 0.55))), [g, sem, aba]);
  if (sem < 3) return null;
  const meuIdx = lista.findIndex(x => x.teamId === g.userTeam);
  const sig = (id: string) => teamById(g, id).sigla;
  const linha = (x: typeof lista[number], i: number, meu: boolean) => (
    <div key={x.playerId} className={`flex items-center gap-2 border-b border-line2 px-4 py-2 text-[13px] last:border-b-0 ${meu ? 'bg-gold/10' : ''}`}>
      <span className="w-6 text-right font-semibold tabular-nums text-dim">{i + 1}º</span>
      <span className="min-w-0 flex-1 truncate"><b>{x.nome}</b> <span className="text-dim">{x.pos} · {sig(x.teamId)}</span></span>
      <span className="hidden truncate text-[12px] text-dim sm:inline">{x.linha}</span>
    </div>
  );
  return (
    <Panel title="Corrida aos prêmios" pad={false} right={<button className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'SCREEN', screen: 'premios' })}>Ver prêmios</button>}>
      <div role="tablist" aria-label="Prêmio" className="flex flex-wrap gap-1 border-b border-line2 px-4 py-2">
        {CORRIDAS.map(([id, nome]) => (
          <button key={id} role="tab" aria-selected={aba === id} className={`btn btn-sm ${aba === id ? 'btn-gold' : 'btn-ghost'}`} onClick={() => setAba(id)}>{nome}</button>
        ))}
      </div>
      {!lista.length && <p className="px-4 py-3 text-[12px] text-dim">Ninguém com jogos suficientes ainda.</p>}
      {lista.slice(0, 3).map((x, i) => linha(x, i, x.teamId === g.userTeam))}
      {meuIdx >= 3 && linha(lista[meuIdx], meuIdx, true)}
      {lista.length > 0 && meuIdx < 0 && <p className="px-4 py-2 text-[12px] text-dim">Nenhum jogador seu nesta corrida.</p>}
    </Panel>
  );
}

function MarcosDoElenco({ g }: { g: GameState }) {
  const lista = useMemo(() => playersOf(g, g.userTeam).flatMap(p => marcosProximos(g, p).map(m => ({ p, m }))).sort((a, b) => a.m.falta / a.m.meta - b.m.falta / b.m.meta).slice(0, 4), [g]);
  if (!lista.length) return null;
  return (
    <Panel title="Marcos à vista">
      {lista.map(({ p, m }) => <MarcosAVista key={p.id + m.id} lista={[m]} nome={p.nome} />)}
    </Panel>
  );
}
