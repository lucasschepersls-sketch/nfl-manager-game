/* ============================================================
 * Orquestração da temporada: calendário NFL, tabela, avanço de
 * semanas, playoffs, offseason guiada e o SISTEMA DE INFLAÇÃO.
 * ============================================================ */

import { semanaDeConflitos } from './conflitos';
import { fecharMentorias, revisarMentorias } from './mentores';
import { replacementPlayer } from './replacement';
import { resolvePlayThrough } from './locker';
import { diaDeVisitas } from './visitas';
import { somarGrupos, type Pergunta } from './decisoes';
import { espalharRumores } from './rumores';
import { runCombine, mockDraft, type MockPick } from './combine';
import { updateGameRecords, updateSeasonRecords } from './records';
import { climaDaPartida, mesDaRodada } from './weather';
import { avisarEspeciais, climaDoJogo, desgaste, fecharEspeciais } from './especiais';
import { SEDES } from './sedes';
import { revisarNobre } from './nobre';
import { escalaveis, rivaisPoupam } from './poupar';
import { cumprirSuspensoes, semanaDeSuspensoes } from './suspensao';
import { anoDoNome, fecharNome } from './nomeEstadio';
import { desfile, visitaCasaBranca } from './desfile';
import { abrirSeniorBowl, fecharSenior } from './seniorBowl';
import { abrirIndicacao } from './homemDoAno';
import { semanaDeConjunto } from './conjunto';
import { arrumar, minuscula } from './texto';
import { encerrarAvisos } from './encerrar';
import { episodioHardKnocks, pressaoHardKnocks } from './hardknocks';
import { guardarAposentado, semanaDeRetorno } from './retorno';
import { anunciarDespedidas, chanceDeParar, chanceNoFim, despedidasDoJogo, homenagear, vaiParar } from './despedida';
import { TRADE_DEADLINE_WEEK, prazoPassou } from './trades';
import { resolverCondicionais } from './condicional';
import { donoDe } from './donos';
import { trocarPorEspaco, aiAiTrade, aiDeadlineDeals, aiDespejoContratos, aiDraftDayTrades, ofertasParaUsuario, ofertasPorHoldout, ofertasPorUltimoAno } from './aitrades';
import { arquivarCurva } from './curvas';
import { registrarRecusa } from './agente';
import { anotarNegociacao, motivosRecusa } from './negociacoes';
import { semanaDoBloco } from './bloco';
import { semanaDoDono } from './dono';
import { atualizarMemoria, dancaDosGMs } from './gms';
import { vencerDisputa } from './disputa';
import { fecharVenda, porAVenda } from './venda';
import { fecharBalanco } from './balanco';
import { guardarClasse, revisarClasses } from './notaDraft';
import { fecharAno } from './fimDeAno';
import { julgarPromessa } from './promessaDono';
import { virarAnoRivais } from './rivalidade';
import { fotografarElenco } from './resumoOff';
import { semanaDeRumores } from './mercadoRumores';
import { semanaDePedidosTroca } from './pedidoTroca';
import { aceitaFirme, anotarRecusa, FECHA_COM, jaRecusou, msgRepetida } from './aceite';
import { resolverIncentivos } from './incentivos';
import { aiAjustarEstilos, evoluirComissao } from './coordinators';
import { valorTransicao, aiFranchiseTags, aiResolverHoldouts, emImpasse, encerrarImpasse, iniciarImpasse, holdoutsDeTag, registrarTag, semanaDeHoldout, tagSeguida, valorTag } from './holdout';
import { semanaDoPS } from './practicesquad';
import { abrirCamp, aoDispensar, resolverWaivers, semanaDeCamp } from './camp';
import { FA_LEILAO_OVR, registrarProposta, resolverLeilao } from './fabid';
import { computeCompPicks, draftValue, freezeProjection, logPick, overallPick, pickOwnerAt, POS_DRAFT_BONUS, roundSize } from './livedraft';
import { buildDigest } from './weekly';
import { registrarMapa } from './mapaAno';
import { curarTodos, tickInjuries } from './injuries';
import { focosAtivos } from './gameplan';
import { ajudaEmCampo, boaVontade } from './dificuldade';
import { resolverRotina } from './assistente';
import { addEvento, assinouAgora, aiCortesJunho, aiCorteParaEspaco, aiExtensoes, aiOpcao5, avisoHoldout, autoResolveOfferSheets, ensureStaffMarket, logOff, registrarCarreiraCoordenadores, avaliacaoCoordenadores, offseasonGrades, rollOfferSheets, suggestBase } from './offseason';
import type {
  Conf, ContractOffer, ContractStructure, Focus, FranchiseHistory, GameResult, GameState, LiveEvent, Match, Player, Pos, PowerRankingEntry, Rivalry, Screen, SeasonRecord, Staff, Team, TeamBox, TeamSeasonStats,
} from './types';
import { zeroStats, zeroTeamStats } from './types';
import { Rng, clamp, newSeed } from './rng';
import { computeOvr, genName, POS_ORDER, POS_STATS, PS_MAX, rookieSalary, rookieScale, salaryFor, startersFor } from './data';
import { bestFormations } from './formations';
export { autoStarters, bestFormations, setFormation, fillStarterHoles } from './formations';
import { autoStarters as autoStartersF } from './formations';
import type { Side } from './engine';
import { NFLMatchEngine, NeedDecision, type DecisionPoint, type ModoPartida, type PlayCall } from './engine';
import { applyDraftSurprise, entrevistasDoCombine, focarRegiao, resetScouting, scoutBudgetMaxFor } from './scouting';
import { registrarAposentado, registrarLideres } from './lideresFranquia';
import { alertaEnvelhecimento } from './valor';
import { anotarMoral, fecharPromessas, novaTemporadaMoral, pedidosDeConversa, registrarMoralSemana } from './termometro';
import { capitaes, capitaesPorUnidade, efeitoCapitaes, nomearCapitaesLiga, semanaCapitaesLiga } from './capitaes';
import { contextoMoral, moralDeInicio, moralDepoisDoJogo } from './equilibrio';
import { bonusPalavra } from './palavra';
import { lealdadeDe, pesosEscolha, procuraIA } from './personalidade';
import { incidentesForaDeCampo } from './ficha';
import { evoluirTreinadores, oferecerTreinador, virarAnoTreinadores } from './treinadores';
import { depoisDoReencontro, esquecerMagoas, guardarMagoa } from './magoas';
import { arquivarRetrospectiva } from './retrospectiva';
import { fotoSemana, montarResumoSemana } from './resumoSemana';
import { esfriarReporteres } from './press';
import { aplicarDiaDaLenda, bonusMentor, homenagensIA, inducaoHof, registrarLenda } from './legado';
import { anunciarPremios, bonusPremio, checarMarcos, registrarGaleria, registrarPremios } from './premios';
import { emptyProBowl, runWeeklyProBowlVoting, selectProBowlRoster, type WeekBox } from './probowl';
import {
  recordCoachEvaluation, sendBoardUpdate, agruparColetivas, registrarBalancoTreino, assediarCoordenador, resolverAssedio,
  checkUserFiring, checkEndSeasonFiring, generateAiCoachFirings, sendProBowlResults, sendSuperBowlMessage,
  sendInjuryMessage, sendDraftMessage, sendFreeAgentMessage, sendContractMessage, sendPostgameInterview, notify, resolveCoachVacancies, blackMonday, publishNews, interessa, autoArchiveInfo, ownerFiresCoordinator,
} from './messaging';
import { addChurn, adjustReputation, recalcChemistry } from './franchise';
import { junhoSplit,
  calcExpectations, franchiseTagValue, happinessVerdict,
  makeContract, noTopo, makeTagContract, negotiationHappiness, comporExtensao, extensaoAdiada, novatoHoje, shouldHoldout, shouldHoldin, deadCapIfCut, migrateLegacyContract,
  STRUCT_LABEL, salaryCurve, restructureContract, restructureSaving,
  mercadoDe,
} from './contracts';
import { playerExpectations, playerHappiness, staffExpectations, staffHappiness } from './negotiations';
import { activeOwnerGoal, finalizeOwnerGoals, rollOwnerGoalsForNextSeason, updateOwnerGoalProgress } from './ownership';
import { novaTemporadaDeTreino, semanaDeTreino, type ResultadoTreino } from './training';
import { computeStandings, tabelaComSeeds, rankDivision, conferenceOrder, generatePlayoffBracket, type TeamStanding } from './tiebreakers';

/* ================= helpers ================= */
export const teamById = (s: GameState, id: string): Team => s.teams.find(t => t.id === id)!;
export const playersOf = (s: GameState, teamId: string): Player[] => s.players.filter(p => p.teamId === teamId);
export const staffOf = (s: GameState, teamId: string): Staff[] => s.staff.filter(st => st.teamId === teamId);
export const fmtM = (v: number) => `${v <= -0.05 ? '−' : ''}$${Math.abs(v).toFixed(1).replace('.', ',')}M`;

/**
 * 🏈 Campanha no formato oficial W-L-T (vitória-derrota-empate).
 * O empate (T) só aparece quando houver ao menos 1, ex.: `11-6` ou `11-6-2`.
 */
export const fmtRecord = (v: number, d: number, e: number): string =>
  e > 0 ? `${v}-${d}-${e}` : `${v}-${d}`;

/** Cap hit atual: contrato estruturado (ano 1) ou salário simples. */
export const capHitOf = (p: Player) =>
  p.contract && p.contract.capHits.length ? p.contract.capHits[0] : p.salario;
/** Teto usado: salários + dead cap − rollover (o rollover funciona como crédito no teto do time). */
export const capUsed = (s: GameState, teamId: string) => {
  const t = teamById(s, teamId);
  return Math.round((playersOf(s, teamId).reduce((sum, p) => sum + capHitOf(p), 0) + (t.deadCap ?? 0) - (t.rollover ?? 0)) * 10) / 10;
};
/** Até 12% do teto que sobrou na temporada vira crédito na seguinte. */
export const ROLLOVER_MAX = 0.12;

export const crowdPressure = (t: Team) => {
  const h = t.histCampanha ?? [0.5];
  const recente = (h[0] ?? 0.5) * 0.5 + (h[1] ?? 0.4) * 0.3 + (h[2] ?? 0.3) * 0.2;
  return clamp(Math.round(t.hostilidade * 0.6 + recente * 100 * 0.4), 5, 99);
};

export const sideOf = (s: GameState, teamId: string): Side => ({
  team: teamById(s, teamId),
  players: escalaveis(s, teamId),
  staff: staffOf(s, teamId),
  pressao: crowdPressure(teamById(s, teamId)),
  focos: focosAtivos(s, teamId),
  capitaes: capitaesPorUnidade(s, teamId),
  ajuda: teamId === s.userTeam ? ajudaEmCampo(s) : 0,
});

/** Quanto cada posição pesa no saldo de pontos, medido em 1.800 campanhas simuladas com elencos embaralhados. */
const PESO_FORCA: Record<Pos, number> = { QB: 14, RB: 3, WR: 12, TE: 4, OL: 16, DL: 18, LB: 17, CB: 9, S: 8, K: 1, P: 0 };
/** Força do time que entra em campo, sem arredondar: os titulares saudáveis (ou quem os cobre), com o peso de cada posição. */
function forcaExata(s: GameState, teamId: string): number {
  const ativos = playersOf(s, teamId).filter(p => (p.status !== 'PS' && p.status !== 'IR') && p.lesao === 0);
  if (!ativos.length) return 50;
  let soma = 0;
  for (const [pos, n] of Object.entries(startersFor(teamById(s, teamId).tactics)) as [Pos, number][]) {
    if (!PESO_FORCA[pos] || !n) continue;
    const l = ativos.filter(p => p.pos === pos).sort((a, b) => (a.status === 'TIT' ? 0 : 1) - (b.status === 'TIT' ? 0 : 1) || b.ovr - a.ovr).slice(0, n);
    soma += PESO_FORCA[pos] * (l.reduce((a, p) => a + p.ovr, 0) + 45 * (n - l.length)) / n;   // vaga sem ninguém conta como improviso
  }
  const pesos = (Object.keys(PESO_FORCA) as Pos[]).filter(p => startersFor(teamById(s, teamId).tactics)[p]).reduce((a, p) => a + PESO_FORCA[p], 0);
  return soma / pesos;
}
export const teamStrength = (s: GameState, teamId: string): number => clamp(Math.round(forcaExata(s, teamId)), 40, 95);
/** Colocação de 1 a 32, sem empate: notas iguais se decidem nos decimais e, se preciso, pela reputação e pela sigla. */
export function colocacaoForca(s: GameState, teamId: string): number {
  const f = new Map(s.teams.map(t => [t.id, forcaExata(s, t.id)]));
  return [...s.teams].sort((a, b) => f.get(b.id)! - f.get(a.id)! || b.reputacao - a.reputacao || a.sigla.localeCompare(b.sigla)).findIndex(t => t.id === teamId) + 1;
}

export const pushNews = (s: GameState, rotulo: string, texto: string) => {
  const words = texto.toLocaleLowerCase('pt-BR').split(/[^a-z0-9]+/);
  const teamIds = s.teams.filter(t => words.includes(t.sigla.toLocaleLowerCase('pt-BR'))).map(t => t.id);
  publishNews(s, rotulo, texto, { teamIds });
};

function updateMediaNarratives(s: GameState, results: Match[]): void {
  const previous = new Map(s.narrativas.map(n => [`${n.type}:${n.affectedPlayerId ?? n.teamId}`, n]));
  const candidates: GameState['narrativas'] = [];
  const add = (type: GameState['narrativas'][number]['type'], teamId: string, headline: string, pressureLevel: number, affectedPlayerId?: string) => {
    const key = `${type}:${affectedPlayerId ?? teamId}`;
    const old = previous.get(key);
    candidates.push({ type, teamId, affectedPlayerId, weeksActive: (old?.weeksActive ?? 0) + 1, pressureLevel, headline });
  };

  const contractPlayer = [...s.players]
    .filter(p => p.teamId && p.contrato === 1 && p.ovr >= 78)
    .sort((a, b) => b.ovr - a.ovr)[0];
  if (contractPlayer) add('contract_year', contractPlayer.teamId!, `${contractPlayer.nome} entra em ano de contrato — cada snap pesa no próximo salário.`, 7, contractPlayer.id);

  const sophomore = [...s.players]
    .filter(p => p.teamId && !p.rookie && p.jogosCarreira >= 17 && p.jogosCarreira <= 34 && p.ovr >= 72)
    .sort((a, b) => b.ovr - a.ovr)[0];
  if (sophomore) add('sophomore_slump', sophomore.teamId!, `${sophomore.nome} enfrenta a cobrança do segundo ano — a liga já descobriu seus atalhos.`, 6, sophomore.id);

  const rookieQb = s.players.find(p => p.teamId && p.pos === 'QB' && p.rookie && p.status === 'TIT');
  if (rookieQb) add('rookie_qb', rookieQb.teamId!, `${rookieQb.nome} é o QB novato sob escrutínio máximo. Uma interceptação vira manchete.`, 8, rookieQb.id);

  const favorite = [...s.teams].sort((a, b) => teamStrength(s, b.id) - teamStrength(s, a.id))[0];
  if (favorite && teamStrength(s, favorite.id) >= 84) add('championship_or_bust', favorite.id, `${favorite.cidade} ${favorite.nome}: talento de campeão ou temporada perdida?`, 9);

  s.narrativas = candidates;
  for (const narrative of candidates) {
    const firstWeek = narrative.weeksActive === 1;
    const relevantResult = results.find(m => m.casa === narrative.teamId || m.fora === narrative.teamId);
    if (firstWeek && interessa(s, [narrative.teamId])) pushNews(s, 'MANCHETE', narrative.headline);
    if (narrative.type === 'championship_or_bust' && relevantResult?.jogada) {
      const home = relevantResult.casa === narrative.teamId;
      const won = home ? relevantResult.placarCasa! > relevantResult.placarFora! : relevantResult.placarFora! > relevantResult.placarCasa!;
      if (!won && relevantResult.placarCasa !== relevantResult.placarFora) pushNews(s, 'PRESSÃO', `${narrative.headline} A derrota aumenta a temperatura nos bastidores.`);
    }
  }
}

const resultado = (casa: string, a: number, fora: string, b: number) => a >= b ? `${casa} ${a}–${b} ${fora}` : `${fora} ${b}–${a} ${casa}`;
/** Nova York e Los Angeles têm dois times: só a cidade não diz quem jogou. */
const lugar = (s: GameState, t: Team) => s.teams.some(x => x.id !== t.id && x.cidade === t.cidade) ? `${t.cidade} ${t.nome}` : t.cidade;
function publishResultCoverage(s: GameState, results: Match[], userResult: GameResult | null, rng: Rng): void {
  const stories: { match: Match; weight: number; text: string }[] = [];
  for (const match of results) {
    if (match.placarCasa == null || match.placarFora == null) continue;
    const home = teamById(s, match.casa); const away = teamById(s, match.fora);
    const homeScore = match.placarCasa; const awayScore = match.placarFora;
    if (homeScore === awayScore) {
      const meu = match.casa === s.userTeam || match.fora === s.userTeam;
      stories.push({ match, weight: 95 + (meu ? 25 : 0), text: match.fase === 'PRE' ? `${home.sigla} e ${away.sigla} empatam em ${homeScore} a ${awayScore} no amistoso, sem prorrogação.` : rng.pick([
        `Nem a prorrogação resolveu: ${home.sigla} e ${away.sigla} empatam em ${homeScore} a ${awayScore}.`,
        // só na temporada regular: no amistoso não há prorrogação nem tabela
        `Empate raro na NFL: ${home.cidade} ${homeScore}–${awayScore} ${lugar(s, away)}. Na tabela, vale meia vitória para cada lado.`,
        `Dez minutos a mais e ninguém venceu. ${home.sigla} e ${away.sigla} dividem o resultado em ${homeScore} a ${awayScore}.`,
      ]) });
      continue;
    }
    const winner = homeScore > awayScore ? home : away;
    const loser = winner.id === home.id ? away : home;
    const winnerScore = Math.max(homeScore, awayScore); const loserScore = Math.min(homeScore, awayScore);
    const margin = winnerScore - loserScore; const total = winnerScore + loserScore;
    const upset = teamStrength(s, winner.id) + 8 < teamStrength(s, loser.id);
    const resultText = `${winner.sigla} ${winnerScore}–${loserScore} ${loser.sigla}`;
    const corrida = match.fase === 'REG' && home.conf === away.conf;
    const homeTeam = match.casa === s.userTeam;
    const awayTeam = match.fora === s.userTeam;
    const myGame = homeTeam || awayTeam;
    let text: string | null = null;
    let weight = 0;

    if (upset) {
      const options = [
        `Zebra na rodada: ${winner.cidade} ${winner.nome} surpreende ${loser.cidade} ${loser.nome} por ${resultText}.`,
        `A força do elenco não decidiu: ${winner.sigla} derruba ${loser.sigla} em uma das surpresas da semana (${resultText}).`,
        `Resultado inesperado em ${winner.estadioNome}: ${winner.sigla} supera o favorito ${loser.sigla} por ${winnerScore}–${loserScore}.`,
        `A rodada teve uma surpresa grande: ${lugar(s, winner)} venceu ${loser.cidade} ${corrida ? 'e mudou a conversa na conferência' : `por ${winnerScore}–${loserScore}`}.`,
        `Favorito tropeça: ${loser.sigla} não segura ${winner.sigla}, que aproveita a chance e vence por ${winnerScore}–${loserScore}.`,
      ];
      text = rng.pick(options); weight = 100;
    } else if (margin <= 3) {
      const options = [
        `Jogo decidido no detalhe: ${resultText}. ${corrida ? 'A diferença de uma posse muda a corrida da conferência.' : 'A diferença foi de uma posse.'}`,
        `Final apertado em ${winner.estadioNome}: ${winner.sigla} vence ${loser.sigla} por ${winnerScore}–${loserScore}.`,
        `A rodada entregou um duelo equilibrado: ${lugar(s, winner)} levou a melhor sobre ${lugar(s, loser)} por margem mínima.`,
        `Vitória de sobrevivência para ${winner.sigla}: ${loser.sigla} pressionou até o fim, mas o placar fechou em ${winnerScore}–${loserScore}.`,
        `Um detalhe separou as equipes. ${winner.sigla} sai com a vitória sobre ${loser.sigla} em confronto de margem mínima.`,
      ];
      text = rng.pick(options); weight = 82;
    } else if (total >= 58) {
      const options = [
        `Show ofensivo na rodada: ${resultText} em uma partida com ${total} pontos combinados.`,
        `As defesas não encontraram resposta: ${winner.sigla} e ${loser.sigla} somaram ${total} pontos, com vitória de ${winner.sigla}.`,
        `Ataque em alta: ${lugar(s, winner)} ultrapassa ${lugar(s, loser)} em uma das partidas mais produtivas da semana (${winnerScore}–${loserScore}).`,
        `Placar movimentado em ${winner.estadioNome}: ${winner.sigla} vence por ${winnerScore}–${loserScore} e oferece espetáculo à torcida.`,
      ];
      text = rng.pick(options); weight = 70;
    } else if (margin >= 21) {
      const options = [
        `${winner.sigla} controla o jogo e vence ${loser.sigla} por ${winnerScore}–${loserScore}; a diferença chama atenção na rodada.`,
        `Domínio de ${lugar(s, winner)}: a equipe abre vantagem cedo e fecha a partida contra ${lugar(s, loser)} por ${resultText}.`,
        `Vitória convincente para ${winner.sigla}. ${corrida ? `O resultado amplia a pressão sobre ${loser.sigla} na conferência.` : `${loser.sigla} não achou resposta: ${winnerScore}–${loserScore}.`}`,
        `A rodada teve placar elástico: ${lugar(s, winner)} supera ${lugar(s, loser)} por ${winnerScore}–${loserScore}.`,
      ];
      text = rng.pick(options); weight = 64;
    } else if (total <= 20) {
      const options = [
        `As defesas ditaram o ritmo: ${resultText} em um dos jogos de menor pontuação da semana.`,
        `Partida travada e decidida em poucas posses: ${winner.sigla} supera ${loser.sigla} por ${winnerScore}–${loserScore}.`,
        `A batalha defensiva ficou com ${lugar(s, winner)}; ${lugar(s, loser)} não encontrou espaço para reagir.`,
      ];
      text = rng.pick(options); weight = 58;
    }

    if (text) stories.push({ match, weight: weight + (myGame ? 25 : 0), text });
  }

  stories.sort((a, b) => b.weight - a.weight);
  const selected = [...stories.filter(story => story.match.casa === s.userTeam || story.match.fora === s.userTeam).slice(0, 1),
    ...rng.shuffle(stories.filter(story => story.match.casa !== s.userTeam && story.match.fora !== s.userTeam)).sort((a, b) => +interessa(s, [b.match.casa, b.match.fora]) - +interessa(s, [a.match.casa, a.match.fora])).slice(0, 1)];
  if (!selected.length && results.length) {
    const match = rng.pick(results);
    const home = teamById(s, match.casa); const away = teamById(s, match.fora);
    const homeScore = match.placarCasa ?? 0; const awayScore = match.placarFora ?? 0;
    selected.push({ match, weight: 1, text: match.fase !== 'REG' ? `${match.fase === 'PRE' ? 'Amistoso' : 'Playoffs'}: ${resultado(home.sigla, homeScore, away.sigla, awayScore)}.` : rng.pick([
      `A rodada segue redesenhando a tabela: ${home.sigla} ${homeScore}–${awayScore} ${away.sigla}.`,
      `Mais um capítulo na temporada: ${lugar(s, home)} e ${lugar(s, away)} se enfrentaram em uma partida que pesa na corrida por vaga.`,
      `Resultados da semana começam a separar os candidatos: ${home.sigla} ${homeScore}–${awayScore} ${away.sigla}.`,
    ]) });
  }

  for (const story of selected) {
    const result = userResult?.matchId === story.match.id ? userResult : null;
    const mvp = result?.rich.story.mvp;
    const text = mvp ? `${story.text} Destaque da partida: ${mvp.nome} (${mvp.pos}), ${mvp.linha}.` : story.text;
    pushNews(s, 'MANCHETE', text);
  }
}

export * from './schedule';
import { generateNFLSchedule, initialRanks, type RankMap } from './schedule';

/**
 * 🧹 Reset de Pré-temporada: ao virar para a temporada regular, zera tudo que os
 * dois amistosos acumularam — estatísticas de jogadores, acumuladores de franquia,
 * power rankings, narrativas e storylines. Estatísticas de carreira são preservadas.
 */
export function resetPreseasonStats(s: GameState): void {
  // estatísticas da temporada (mantém carreira e jogos de carreira)
  for (const p of [...s.players, ...s.faPool]) {
    p.stats = zeroStats();
  }
  // acumuladores por franquia
  s.teamSeasonStats = s.teams.map(t => zeroTeamStats(t.id, s.settings.temporada));
  // rankings e narrativas da pré-temporada
  s.powerRankings = [];
  s.seasonStorylines = [];
  s.narrativas = [];
  pushNews(s, 'RESET', 'Classificação e estatísticas zeradas após a Pré-temporada. A temporada regular começa limpa — todos os times 0-0.');
}

export * from './standings';
import { conferenceSeeds, generatePowerRankings, recordPowerRankings, standings, updateSeasonStorylines, teamStatsTable, getTeamStats, divisionTable, conferenceTable, playoffZone, type TableRow } from './standings';

/* ================= avanço de semana ================= */
export interface AdvanceOutcome { match?: GameResult; eliminado?: boolean; }

function mergeStats(s: GameState, r: GameResult, importantGame: boolean, rivalry?: Rivalry, playoffGame = false) {
  aplicarDiaDaLenda(s, r.casaId);
  // como na NFL, playoffs não somam nas estatísticas da temporada: prêmios, recordes e carreira contam só os 17 jogos
  if (!playoffGame) for (const [pid, delta] of Object.entries(r.statDeltas)) {
    const p = s.players.find(x => x.id === pid);
    if (!p) continue;
    for (const [k, v] of Object.entries(delta)) (p.stats as unknown as Record<string, number>)[k] = ((p.stats as unknown as Record<string, number>)[k] ?? 0) + v;
  }
  // estatísticas acumuladas da temporada por franquia
  const acc = (teamId: string, tb: TeamBox, oppPts: number) => {
    const st = getTeamStats(s, teamId);
    st.pointsScored += tb.pts;
    st.totalYards += tb.yds;
    st.passingYards += tb.passYds;
    st.rushingYards += tb.rushYds;
    st.turnovers += tb.tos;
    st.thirdAtt += tb.thirdAtt;
    st.thirdConv += tb.thirdConv;
    st.pointsAllowed += oppPts;
    for (const l of r.rich.lines) {
      if (l.teamId === teamId) { st.sacks += l.sacks ?? 0; st.interceptions += l.intDef ?? 0; }
    }
  };
  if (!playoffGame) { acc(r.casaId, r.rich.casa, r.placarFora); acc(r.foraId, r.rich.fora, r.placarCasa); }
  for (const pid of r.participantes) {
    const p = s.players.find(x => x.id === pid);
    if (p) { if (!playoffGame) p.stats.jogos++; p.jogosCarreira++; }
  }
  for (const inj of r.lesoes) {
    const p = s.players.find(x => x.id === inj.playerId);
    if (p) {   // o motor já marca a lesão no jogador: aqui só confirma e avisa
      p.lesao = inj.semanas; p.lesaoTotal = inj.semanas; p.lesaoTipo = inj.tipo;
      // mensagem para o usuário quando uma estrela do seu time se lesiona
      // lesão curta aparece no resumo da semana
      if (p.teamId === s.userTeam && p.ovr >= 78 && inj.semanas >= 4) {
        sendInjuryMessage(s, p, inj.semanas, inj.tipo);
      }
    }
  }
  const winner = r.placarCasa > r.placarFora ? r.casaId : r.placarFora > r.placarCasa ? r.foraId : null;
  for (const id of [r.casaId, r.foraId]) {
    const t = teamById(s, id);
    const venceu = id === winner;
    const perdeu = winner !== null && !venceu;
    const delta = venceu ? (importantGame ? 5 : 3) : perdeu ? -3 : 0;
    t.moral = clamp(t.moral + delta, 25, 95);
    const ultimos = s.matches.filter(m => m.jogada && (m.casa === id || m.fora === id)).slice(-3);
    const derrotasSeguidas = ultimos.length === 3 && ultimos.every(m => {
      const emCasa = m.casa === id;
      return emCasa ? m.placarCasa! < m.placarFora! : m.placarFora! < m.placarCasa!;
    });
    const criticaMidia = derrotasSeguidas ? -2 : 0;
    const ctxMoral = contextoMoral(s, id);
    for (const p of playersOf(s, id)) {
      let playerDelta = delta + criticaMidia + (rivalry ? (venceu ? 3 : perdeu ? -2 : 0) : 0);
      const line = r.rich.lines.find(l => l.id === p.id);
      if (p.pos === 'QB' && p.status === 'RES' && (line?.snaps ?? 0) > 0) playerDelta -= 10;
      p.moral = moralDepoisDoJogo(s, p, playerDelta, ctxMoral);
    }
  }
  if (rivalry) {
    rivalry.gamesPlayed++;
    if (winner === r.casaId) {
      if (rivalry.team1Id === r.casaId) rivalry.team1Wins++;
      else rivalry.team2Wins++;
    } else if (winner === r.foraId) {
      if (rivalry.team1Id === r.foraId) rivalry.team1Wins++;
      else rivalry.team2Wins++;
    } else rivalry.draws++;
    rivalry.intensity = Math.min(10, rivalry.intensity + 1);
    if (playoffGame || [r.casaId, r.foraId].includes(s.userTeam)) pushNews(s, 'RIVALIDADE', `Clássico de alta tensão: ${teamById(s, r.casaId).sigla} × ${teamById(s, r.foraId).sigla} atraiu atenção máxima da mídia.`);
  }
  if (playoffGame) {
    for (const playerId of r.participantes) {
      const player = s.players.find(p => p.id === playerId);
      if (!player) continue;
      player.clutchRating = clamp(player.clutchRating + 5, 0, 100);
      if (winner && player.teamId === (winner === r.casaId ? r.casaId : r.foraId))
        player.clutchRating = clamp(player.clutchRating + 3, 0, 100);
    }
  }
}

function gameRevenue(s: GameState, m: Match, attendance: number): { total: number; tickets: number; tv: number } {
  const ticketPrice = 0.00008; // $80 por ingresso, valores do jogo em milhões
  const tickets = Math.round(attendance * ticketPrice * 100) / 100;
  const tv = Math.round(s.settings.tvDeal * 0.02 * 100) / 100;
  return { total: Math.round((tickets + tv) * 100) / 100, tickets, tv };
}

/** Partida do usuário jogada lance a lance: semente e escolhas feitas na tela de partida. */
export interface LivePlan { matchId: string; seed: number; decisions: PlayCall[]; /** o resto da partida fica com o coordenador */ auto?: boolean; modo?: ModoPartida; /** perguntas desligadas: o coordenador decide */ mudos?: Pergunta[] }

/** A liga da semana sai da semente da sua partida: dá para mostrar os outros jogos ao vivo e registrar os mesmos placares. */
const sementeLiga = (plan: LivePlan) => (plan.seed ^ 0x5bd1e995) >>> 0;
/** Cada jogo tem o próprio sorteio: o resultado não depende da ordem nem das suas decisões. */
const sementeDoJogo = (liga: number, id: string) => { let h = liga >>> 0; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0; return h; };

/** O que acontece antes dos jogos da semana e pode mexer nos elencos: volta de lesão e trocas da IA. */
function prepararRodada(s: GameState, rng: Rng) {
  const { fase, semana } = s.settings;
  tickInjuries(s);
  autoArchiveInfo(s);
  if (fase === 'REG' && rng.chance(0.3)) aiAiTrade(s, rng);
  if (fase === 'REG') { aiDeadlineDeals(s, rng); aiDespejoContratos(s, rng); ofertasParaUsuario(s, rng); }
  if (fase === 'REG' && (semana === TRADE_DEADLINE_WEEK - 2 || semana === TRADE_DEADLINE_WEEK) && !prazoPassou(s)) {
    const faltam = TRADE_DEADLINE_WEEK - semana;
    pushNews(s, 'TRADE DEADLINE', faltam === 0 ? 'Hoje é o trade deadline: depois desta semana, só trocas de jogador por jogador.' : `Faltam ${faltam} semana${faltam > 1 ? 's' : ''} para o trade deadline (semana ${TRADE_DEADLINE_WEEK}).`);
  }
}

const rivalidadeDe = (s: GameState, m: Match) => s.rivalries.find(r =>
  (r.team1Id === m.casa && r.team2Id === m.fora) || (r.team1Id === m.fora && r.team2Id === m.casa));
/** O motor de uma partida da semana, igual na prévia e no registro. */
function motorDaPartida(s: GameState, m: Match, rng: Rng, plan?: LivePlan, fillAuto = true) {
  const { fase, semana } = s.settings, rivalry = rivalidadeDe(s, m), neutro = fase === 'PO' && semana === 4;
  const homeRow = standings(s).find(row => row.teamId === m.casa);
  return new NFLMatchEngine(sideOf(s, m.casa), sideOf(s, m.fora), rng, {
    neutro: neutro || !!m.sede, publico: m.sede ? SEDES[m.sede].publico : undefined, desgaste: { casa: desgaste(s, m, m.casa), fora: desgaste(s, m, m.fora) }, rivalry, postseason: fase === 'PO', semProrrogacao: fase === 'PRE',
    attendanceBoost: ((homeRow?.v ?? 0) >= 10 ? 0.10 : 0) + (rivalry ? 0.15 : 0) + (teamStrength(s, m.fora) >= 84 ? 0.05 : 0) + (m.feriado || m.nobre || despedidasDoJogo(s, m).length ? 0.10 : 0),
    opponentScouted: s.opponentScouting.some(r => r.teamId === (m.casa === s.userTeam ? m.fora : m.casa) && r.season === s.settings.temporada),
    clima: climaDoJogo(m, teamById(s, m.casa).sigla, mesDaRodada(fase, semana), neutro),
    ...(plan ? { control: { teamId: s.userTeam, decisions: plan.decisions, fillAuto, modo: plan.modo, mudos: plan.mudos, ensaiadas: teamById(s, s.userTeam).ensaiadas } } : {}),
  });
}

export function advance(s0: GameState, plan?: LivePlan): { state: GameState; out: AdvanceOutcome; trainingResults?: ResultadoTreino[] } {
  const s = structuredClone(s0);
  const out: AdvanceOutcome = {};
  const { fase, semana } = s.settings;
  const openJobsAtStart = new Set(s.jobOpenings.filter(job => !job.isFilled).map(job => job.id));

  const isUser = (m: Match) => m.casa === s.userTeam || m.fora === s.userTeam;

  // Nos playoffs, garante que os jogos da rodada atual existam como partidas jogáveis.
  if (fase === 'PO') syncPlayoffMatches(s);

  const weekMatches = s.matches.filter(m => m.fase === fase && m.rodada === semana && !m.jogada);

  const foto = fotoSemana(s), liga = plan ? sementeLiga(plan) : newSeed(), rng = new Rng(liga);
  prepararRodada(s, rng);
  const results: Match[] = [];
  const weekGames: GameResult[] = [];
  const weekBoxes: WeekBox[] = [];
  let userRes: GameResult | null = null;

  // Mapa para acumular snaps da semana por jogador
  const snapsPorJogadorSemana = new Map<string, number>();

  let superBowlResult: GameResult | null = null;
  for (const m of weekMatches) {
    const user = isUser(m);
    const rivalry = rivalidadeDe(s, m), lance = user && plan && plan.matchId === m.id ? plan : undefined;
    const engine = motorDaPartida(s, m, new Rng(lance ? lance.seed : sementeDoJogo(liga, m.id)), lance);
    const faseLabel = fase === 'PRE' ? `Pré-temporada, semana ${semana}` : fase === 'REG' ? `Semana ${semana}` : `Playoffs — ${s.bracket?.[semana - 1]?.nome ?? ''}`;
    const r = engine.simulate(m.id, faseLabel);
    m.placarCasa = r.placarCasa; m.placarFora = r.placarFora; m.jogada = true;
    m.publico = r.publico;
    const revenue = gameRevenue(s, m, r.publico);
    m.receitaBilheteria = revenue.tickets; m.receitaTV = revenue.tv; m.receitaCasa = revenue.total;
    const homeTeam = teamById(s, m.casa);
    homeTeam.dinheiro = Math.round((homeTeam.dinheiro + revenue.total) * 100) / 100;
    mergeStats(s, r, fase === 'PO' || (fase === 'REG' && semana >= 15), rivalry, fase === 'PO');
    if (fase !== 'PRE') updateGameRecords(s, r);
    results.push({ ...m });
    weekGames.push(r);
    
    // Acumula snaps dos jogadores
    for (const line of r.rich.lines) {
      const current = snapsPorJogadorSemana.get(line.id) ?? 0;
      snapsPorJogadorSemana.set(line.id, current + (line.snaps ?? 0));
    }
    
    if (fase === 'REG') weekBoxes.push({ casaId: m.casa, foraId: m.fora, rich: r.rich });
    if (fase === 'PO' && semana === 4) superBowlResult = r; // Super Bowl: guarda p/ MVP e destaques
    if (user) { userRes = r; out.match = r; }
  }
  if (fase === 'REG') updateSeasonRecords(s);
  if (fase !== 'PRE') { cumprirSuspensoes(s, new Set(weekGames.flatMap(r => [r.casaId, r.foraId]))); }
  updateMediaNarratives(s, results);
  publishResultCoverage(s, results, userRes, rng);
  fecharEspeciais(s, weekGames);
  for (const m of weekMatches) homenagear(s, m);
  if (userRes && fase !== 'PRE') {
    const rivalry = s.rivalries.some(item => (item.team1Id === userRes!.casaId && item.team2Id === userRes!.foraId)
      || (item.team1Id === userRes!.foraId && item.team2Id === userRes!.casaId));
    sendPostgameInterview(s, userRes, rivalry, rng);
  }
  if (userRes?.decisoes?.grupos && fase !== 'PRE') {
    const l = (s.decisoesAnos ??= []);
    let a = l.find(x => x.ano === s.settings.temporada);
    if (!a) { l.push(a = { ano: s.settings.temporada, jogos: 0, grupos: {} }); if (l.length > 6) l.shift(); }
    a.jogos++; somarGrupos(a.grupos, userRes.decisoes.grupos);
  }
  updateOwnerGoalProgress(s);
  recordPowerRankings(s, semana);
  if (fase !== 'PRE' && weekGames.length) {
    const titulo = fase === 'REG' ? `Semana ${semana}` : `Playoffs: ${s.bracket?.[semana - 1]?.nome ?? `rodada ${semana}`}`;
    s.digest = buildDigest(s, weekGames, titulo);
    registrarMapa(s, weekGames);
  }
  updateSeasonStorylines(s);
  s.weekResults = results.filter(m => !isUser(m));
  s.lastResult = userRes;
  const sacrificios = resolvePlayThrough(s, rng);
  if (fase === 'REG') aiInSeasonSignings(s, rng);
  const agravou = sacrificios.filter(n => n.includes('agravou'));
  if (agravou.length) notify(s, {
    category: 'injury', sender: 'Departamento médico', senderIcon: '⚕',
    subject: 'Lesão agravada no sacrifício',
    body: agravou.join(' '), priority: 'urgent',
  });

  // 🏆 Pro Bowl: votação após cada semana da temporada regular
  if (fase === 'REG') runWeeklyProBowlVoting(s, semana, weekBoxes);
  
  // 💪 Treino semanal: todos os times treinam; o seu recebe relatório quando algo muda
  let trainingResults: ResultadoTreino[] = [];
  let semanaTreino: ReturnType<typeof semanaDeTreino> | undefined;
  const txtCapitaes = fase === 'REG' ? efeitoCapitaes(s, !!userRes) : null;
  if (fase === 'REG') semanaCapitaesLiga(s);
  if (fase === 'REG' || fase === 'PRE') {
    const snapsObj = Object.fromEntries(snapsPorJogadorSemana);
    semanaTreino = semanaDeTreino(s, rng, snapsObj, emImpasse);   // em holdout ou hold-in não treina
    trainingResults = semanaTreino.meus;
    const les = semanaTreino.lesao, pLes = les && les.semanas >= 4 ? s.players.find(p => p.teamId === s.userTeam && p.nome === les.nome) : undefined;
    if (pLes && pLes.ovr >= 78) sendInjuryMessage(s, pLes, les!.semanas, `${pLes.lesaoTipo ?? 'lesão'} no treino`);
    registrarMoralSemana(s);
    pedidosDeConversa(s, rng);
    if (fase === 'REG') { semanaDeConflitos(s, rng); incidentesForaDeCampo(s, rng); }
  }

  if (fase === 'PRE' || fase === 'REG') { resolverWaivers(s); semanaDeHoldout(s, rng); ofertasPorHoldout(s, rng); ofertasPorUltimoAno(s, rng); }
  semanaDoPS(s, rng);
  if (fase === 'PRE') { semanaDeConjunto(s, rng); episodioHardKnocks(s, rng); semanaDeCamp(s, rng, semana >= 2); } else pressaoHardKnocks(s, userRes);
  if (fase === 'PRE' || (fase === 'REG' && semana === 9)) aiAjustarEstilos(s);   // fim do camp e depois do prazo de trocas
  if (fase === 'REG' && (semana === 6 || semana === 13)) aiExtensoes(s, rng);
  if (fase === 'REG' && semana === 10) avisoHoldout(s);
  // 🗒️ resumo da semana (o cartão da Visão Geral)
  const resumo = montarResumoSemana(s, foto, { fase, semana, jogo: userRes ? (() => { const casa = userRes.casaId === s.userTeam; return { casa, opp: casa ? userRes.foraId : userRes.casaId, meu: casa ? userRes.placarCasa : userRes.placarFora, deles: casa ? userRes.placarFora : userRes.placarCasa }; })() : undefined, treino: semanaTreino, sacrificio: sacrificios, capitaes: txtCapitaes });
  s.resumoSemana = resumo;
  if (resumo.jogo && fase !== 'PRE') depoisDoReencontro(s, resumo.jogo.opp, resumo.jogo.meu, resumo.jogo.deles, userRes?.statDeltas);
  (s.resumos ??= []).push(resumo);
  if (fase === 'PRE') {
    if (semana >= 2) {
      resetPreseasonStats(s);   // 🧹 zera classificação e stats antes da temporada regular
      s.settings.fase = 'REG'; s.settings.semana = 1;
      nomearCapitaesLiga(s, true); avisarEspeciais(s); fecharNome(s);
      pushNews(s, 'TEMPORADA REGULAR', 'A pré-temporada acabou! 18 semanas valem a vaga nos playoffs. Semana 18 é 100% divisão.');
    } else s.settings.semana++;
    semanaDoBloco(s, rng); vencerDisputa(s);
  } else if (fase === 'REG') {
    // 📧 um único resumo semanal reúne avaliação e pressão da diretoria.
    const perf = recordCoachEvaluation(s);
    sendBoardUpdate(s, perf);
    const antesNota = s.coachHistory[s.coachHistory.length - 2]?.overallRating;
    resumo.diretoria = { nota: perf.overallRating, d: antesNota == null ? 0 : perf.overallRating - antesNota };
    // 📧 demissões de técnicos da IA abrem vagas no mercado
    generateAiCoachFirings(s, rng);
    // 📧 segurança do cargo do usuário (pode ser demitido)
    checkUserFiring(s, rng);

    if (semana >= 18) {
      selectProBowlRoster(s);   // 🏆 anuncia o roster do Pro Bowl
      registrarPremios(s);      // 🏅 votação dos prêmios fecha com a temporada regular
      sendProBowlResults(s);
      startPlayoffs(s);
    }
    else s.settings.semana++;
    if (userRes) { const c = userRes.casaId === s.userTeam; semanaDoDono(s, c ? userRes.foraId : userRes.casaId, (userRes.placarCasa - userRes.placarFora) * (c ? 1 : -1), semana); }
    atualizarMemoria(s); vencerDisputa(s); if (semana === 12) porAVenda(s, rng);
    anunciarDespedidas(s, rng); revisarNobre(s); rivaisPoupam(s); abrirIndicacao(s); semanaDeSuspensoes(s, rng); semanaDeRetorno(s, rng); resolverRotina(s, rng);
    semanaDeRumores(s, rng); semanaDePedidosTroca(s, rng); semanaDoBloco(s, rng);
  } else if (fase === 'PO') {
    if (semana >= 3) anunciarPremios(s);   // NFL Honors: semana do Super Bowl
    // Se não há jogos do usuário nesta semana, simula os jogos dos outros times
    if (weekMatches.length === 0 && s.bracket && semana <= s.bracket.length) {
      const round = s.bracket[semana - 1];
      if (round) {
        // Simula jogos não jogados desta rodada
        for (const j of round.jogos) {
          if (j.jogada) continue;
          // Encontra ou cria o match correspondente
          const match = s.matches.find(m =>
            m.fase === 'PO' && m.rodada === semana &&
            ((m.casa === j.casa && m.fora === j.fora) || (m.casa === j.fora && m.fora === j.casa))
          );
          if (match && !match.jogada) {
            const engine = new NFLMatchEngine(sideOf(s, match.casa), sideOf(s, match.fora), rng, {
              postseason: true, clima: climaDaPartida(teamById(s, match.casa).sigla, mesDaRodada('PO', semana), match.id, semana === 4),
            });
            const r = engine.simulate(match.id, `Playoffs — ${round.nome}`);
            match.placarCasa = r.placarCasa;
            match.placarFora = r.placarFora;
            match.jogada = true;
            match.publico = r.publico;
            mergeStats(s, r, true, undefined, true);
            if (semana === 4) superBowlResult = r;
          }
        }
      }
    }

    // sincroniza os placares da rodada no bracket e avança para a próxima fase.
    // Isolado em try/catch: uma falha na construção da próxima rodada NÃO pode
    // derrubar a simulação — os jogos já simulados devem sempre aparecer.
    try {
      if (s.bracket && s.bracket.length) {
        const roundsBefore = s.bracket.length;
        const playedRound = s.bracket[semana - 1];
        syncRoundResults(s, semana);
        const roundsAfter = s.bracket.length;

        // A sincronização do round também cria exatamente a próxima fase.
        if (roundsAfter > roundsBefore) {
          const nova = s.bracket[s.bracket.length - 1];
          const stillIn = nova.jogos.some(j => j.casa === s.userTeam || j.fora === s.userTeam);
          // só para quem jogou esta rodada: fora dos playoffs, ou eliminado antes, não há sonho para acabar de novo
          if (!stillIn && playedRound.jogos.some(j => j.casa === s.userTeam || j.fora === s.userTeam)) {
            const t = teamById(s, s.userTeam);
            pushNews(s, 'ELIMINAÇÃO', `Fim de sonho: ${t.cidade} ${t.nome} cai nos playoffs.`);
            out.eliminado = true;
          }
        }

        // O campeão é registrado por syncRoundResults; aqui enviamos só o resumo da final.
        const superBowl = playedRound?.nome === 'Super Bowl' ? playedRound.jogos[0] : undefined;
        if (superBowl?.jogada) {
          const champion = s.campeoes.find(c => c.temporada === s.settings.temporada)?.teamId;
          if (champion) sendSuperBowlMessage(s, champion, superBowlResult ?? undefined);
        }
      }
    } catch (err) {
      console.error('[TAG] Falha ao progredir rodada dos playoffs (semana ' + semana + '):', err);
    }

    s.settings.semana++;
    syncPlayoffMatches(s);   // prepara as partidas da nova rodada no calendário jogável
    if (s.settings.semana > 4) endSeason(s, rng);
  }
  for (const job of s.jobOpenings) {
    if (!job.isFilled && openJobsAtStart.has(job.id)) job.weeksOpen = (job.weeksOpen ?? 0) + 1;
  }
  resolveCoachVacancies(s, rng);
  return { state: encerrarAvisos(s), out, trainingResults };
}

/* ================= playoffs ================= */
function startPlayoffs(s: GameState) {
  s.settings.fase = 'PO'; s.settings.semana = 1;
  const jogos = () => {
    const out: { casa: string; fora: string; pc: number | null; pf: number | null; jogada: boolean }[] = [];
    for (const conf of ['AFC', 'NFC'] as Conf[]) {
      const seeds = conferenceSeeds(s, conf);
      const g = (n: number) => seeds[n - 1].teamId;
      out.push({ casa: g(3), fora: g(6), pc: null, pf: null, jogada: false });
      out.push({ casa: g(4), fora: g(5), pc: null, pf: null, jogada: false });
      out.push({ casa: g(2), fora: g(7), pc: null, pf: null, jogada: false });
    }
    return out;
  };
  const confrontos = jogos();
  if (!confrontos.length) {
    // segurança: sem matchups válidos, volta para a offseason sem quebrar
    console.error('[TAG] startPlayoffs: nenhum matchup de Wild Card gerado.');
    endSeason(s, new Rng(newSeed()));
    return;
  }
  s.bracket = [{ nome: 'Wild Card', jogos: confrontos }];
  for (const conf of ['AFC', 'NFC'] as Conf[]) {
    const seeds = conferenceSeeds(s, conf);
    const one = teamById(s, seeds[0].teamId);
    pushNews(s, 'PLAYOFFS', `${one.cidade} ${one.nome} é o seed #1 da ${conf} e folga no Wild Card.`);
  }
  syncPlayoffMatches(s);   // cria as partidas jogáveis da rodada 1 imediatamente
}

function nextRound(s: GameState) {
  const nomes = ['Wild Card', 'Divisional', 'Final de Conferência', 'Super Bowl'];
  const idx = s.bracket!.length - 1;
  const round = s.bracket![idx];
  const map = new Map<Conf, { teamId: string; seed: number }[]>();
  for (const conf of ['AFC', 'NFC'] as Conf[]) map.set(conf, conferenceSeeds(s, conf));

  const winners: { casa: string; fora: string }[] = round.jogos.map(j => ({
    casa: (j.pc ?? 0) >= (j.pf ?? 0) ? j.casa : j.fora,
    fora: (j.pc ?? 0) >= (j.pf ?? 0) ? j.fora : j.casa,
  }));
  const winByConf = new Map<Conf, string[]>();
  for (const conf of ['AFC', 'NFC'] as Conf[]) {
    const seeds = map.get(conf)!;
    const seedOf = new Map(seeds.map(x => [x.teamId, x.seed]));
    const ws = winners.filter(w => seedOf.has(w.casa)).map(w => w.casa);
    winByConf.set(conf, ws.sort((a, b) => seedOf.get(a)! - seedOf.get(b)!));
  }

  const next: { casa: string; fora: string; pc: number | null; pf: number | null; jogada: boolean }[] = [];
  if (nomes[idx + 1] === 'Super Bowl') {
    const a = winByConf.get('AFC')![0]; const b = winByConf.get('NFC')![0];
    const casa = s.settings.temporada % 2 === 0 ? a : b;
    next.push({ casa, fora: casa === a ? b : a, pc: null, pf: null, jogada: false });
  } else {
    for (const conf of ['AFC', 'NFC'] as Conf[]) {
      const seeds = map.get(conf)!;
      const seedOf = new Map(seeds.map(x => [x.teamId, x.seed]));
      const ws = winByConf.get(conf)!;
      if (nomes[idx + 1] === 'Divisional') {
        const one = seeds[0].teamId;
        const orderedWinners = [...ws].sort((a, b) => seedOf.get(a)! - seedOf.get(b)!);
        const lowestSeedWinner = orderedWinners[orderedWinners.length - 1]!;
        const remainingWinners = orderedWinners.filter(teamId => teamId !== lowestSeedWinner);
        next.push({ casa: one, fora: lowestSeedWinner, pc: null, pf: null, jogada: false });
        next.push({ casa: remainingWinners[0]!, fora: remainingWinners[1]!, pc: null, pf: null, jogada: false });
      } else {
        const sorted = [...ws].sort((a, b) => seedOf.get(a)! - seedOf.get(b)!);
        next.push({ casa: sorted[0], fora: sorted[1], pc: null, pf: null, jogada: false });
      }
    }
  }
  s.bracket!.push({ nome: nomes[idx + 1], jogos: next });
}

/** Garante que os jogos da rodada atual de playoffs existam como partidas jogáveis. */
function syncPlayoffMatches(s: GameState) {
  if (!s.bracket) return;
  const rodada = s.settings.semana;
  const round = s.bracket[rodada - 1];
  if (!round) return;
  for (const j of round.jogos) {
    const exists = s.matches.some(m =>
      m.fase === 'PO' && m.rodada === rodada &&
      ((m.casa === j.casa && m.fora === j.fora) || (m.casa === j.fora && m.fora === j.casa)));
    if (!exists) {
      s.matches.push({
        id: `po-${rodada}-${j.casa}-${j.fora}`,
        fase: 'PO', rodada,
        casa: j.casa, fora: j.fora,
        placarCasa: null, placarFora: null, jogada: false,
      });
    }
  }
}

/** Grava os resultados das partidas jogadas no bracket e gera a próxima fase quando a rodada fecha. */
function syncRoundResults(s: GameState, rodada: number) {
  if (!s.bracket) return;
  const idx = rodada - 1;
  if (idx < 0 || idx >= s.bracket.length) return;
  const round = s.bracket[idx];
  for (const j of round.jogos) {
    if (j.jogada) continue;
    const m = s.matches.find(x =>
      x.fase === 'PO' && x.rodada === rodada &&
      ((x.casa === j.casa && x.fora === j.fora) || (x.casa === j.fora && x.fora === j.casa)) &&
      x.jogada);
    if (!m) continue;
    j.pc = m.casa === j.casa ? m.placarCasa : m.placarFora;
    j.pf = m.casa === j.casa ? m.placarFora : m.placarCasa;
    j.jogada = true;
  }
  if (round.jogos.every(j => j.jogada)) {
    if (round.nome === 'Super Bowl') {
      const sb = round.jogos[0];
      const champ = (sb.pc ?? 0) >= (sb.pf ?? 0) ? sb.casa : sb.fora;
      s.campeoes.push({ temporada: s.settings.temporada, teamId: champ });
      const c = teamById(s, champ);
      pushNews(s, 'SUPER BOWL', `${c.cidade} ${c.nome} é o CAMPEÃO da temporada ${s.settings.temporada}! 🏆`);
    } else {
      nextRound(s);
    }
  }
}

/* ================= fim de temporada → offseason ================= */
/** Grava uma retrospectiva por franquia; é idempotente para suportar saves antigos. */
export function recordFranchiseHistories(s: GameState): void {
  s.historico ??= {};
  const table = standings(s);
  const seeds = new Map<string, number>();
  for (const conf of ['AFC', 'NFC'] as Conf[]) {
    for (const entry of conferenceSeeds(s, conf)) seeds.set(entry.teamId, entry.seed);
  }
  const sb = s.matches.find(m => m.fase === 'PO' && m.rodada === 4 && m.jogada);
  const champId = s.campeoes.find(c => c.temporada === s.settings.temporada)?.teamId;
  const lastRound = new Map<string, number>();
  for (const m of s.matches) if (m.fase === 'PO' && m.jogada) {
    lastRound.set(m.casa, Math.max(lastRound.get(m.casa) ?? 0, m.rodada));
    lastRound.set(m.fora, Math.max(lastRound.get(m.fora) ?? 0, m.rodada));
  }
  const roundName = (round: number) => ['Não classificou', 'Wild Card', 'Divisional', 'Final de Conferência', 'Super Bowl'][round] ?? 'Playoffs';
  const streaks = new Map<string, { win: number; loss: number }>();
  for (const team of s.teams) {
    let win = 0; let loss = 0; let bestWin = 0; let bestLoss = 0;
    const games = s.matches.filter(m => m.fase === 'REG' && m.jogada && (m.casa === team.id || m.fora === team.id)).sort((a, b) => a.rodada - b.rodada);
    for (const m of games) {
      const won = m.casa === team.id ? (m.placarCasa ?? 0) > (m.placarFora ?? 0) : (m.placarFora ?? 0) > (m.placarCasa ?? 0);
      const lost = m.casa === team.id ? (m.placarCasa ?? 0) < (m.placarFora ?? 0) : (m.placarFora ?? 0) < (m.placarCasa ?? 0);
      win = won ? win + 1 : 0; loss = lost ? loss + 1 : 0;
      bestWin = Math.max(bestWin, win); bestLoss = Math.max(bestLoss, loss);
    }
    streaks.set(team.id, { win: bestWin, loss: bestLoss });
  }

  for (const team of s.teams) {
    const history = s.historico[team.id] ?? {
      superBowls: 0, superBowlAppearances: 0, playoffAppearances: 0, divisionTitles: 0,
      winningSeasons: 0, losingSeasons: 0, bestRecord: '—', worstRecord: '—',
      longestWinStreak: 0, longestLoseStreak: 0,
      allTimeLeaders: { passingYds: null, passingTds: null, rushYds: null, rushTds: null, receivingYds: null, sacks: null, tackles: null },
      seasons: [],
    } satisfies FranchiseHistory;
    if (history.seasons.some(entry => entry.temporada === s.settings.temporada)) { s.historico[team.id] = history; continue; }
    const row = table.find(entry => entry.teamId === team.id);
    if (!row) continue;
    const seed = seeds.get(team.id) ?? null;
    const finish = champId === team.id ? 'Campeão'
      : sb && (sb.casa === team.id || sb.fora === team.id) ? 'Vice-campeão'
        : roundName(lastRound.get(team.id) ?? 0);
    const coach = s.staff.find(member => member.teamId === team.id && member.funcao === 'Técnico Principal')?.nome ?? '—';
    const record: SeasonRecord = {
      temporada: s.settings.temporada, vitorias: row.v, derrotas: row.d, empates: row.e,
      pf: row.pf, pc: row.pc, playoffs: seed != null, divisionTitle: seed != null && seed <= 4,
      superBowl: champId === team.id, seed, playoffFinish: finish, coach,
    };
    history.seasons.push(record);
    history.seasons.sort((a, b) => a.temporada - b.temporada);
    history.superBowls = history.seasons.filter(entry => entry.superBowl).length;
    history.superBowlAppearances = history.seasons.filter(entry => entry.playoffFinish === 'Vice-campeão' || entry.superBowl).length;
    history.playoffAppearances = history.seasons.filter(entry => entry.playoffs).length;
    history.divisionTitles = history.seasons.filter(entry => entry.divisionTitle).length;
    history.winningSeasons = history.seasons.filter(entry => entry.vitorias > entry.derrotas).length;
    history.losingSeasons = history.seasons.filter(entry => entry.vitorias < entry.derrotas).length;
    const pct = (entry: SeasonRecord) => (entry.vitorias + entry.empates * 0.5) / Math.max(1, entry.vitorias + entry.derrotas + entry.empates);
    const best = [...history.seasons].sort((a, b) => pct(b) - pct(a))[0];
    const worst = [...history.seasons].sort((a, b) => pct(a) - pct(b))[0];
    const fmt = (entry: SeasonRecord) => `${entry.vitorias}-${entry.derrotas}${entry.empates ? `-${entry.empates}` : ''} (${entry.temporada})`;
    history.bestRecord = fmt(best); history.worstRecord = fmt(worst);
    const streak = streaks.get(team.id)!;
    history.longestWinStreak = Math.max(history.longestWinStreak, streak.win);
    history.longestLoseStreak = Math.max(history.longestLoseStreak, streak.loss);
    history.allTimeLeaders = {
      passingYds: seasonLeader(history.allTimeLeaders.passingYds, team.id, s, 'py'),
      passingTds: seasonLeader(history.allTimeLeaders.passingTds, team.id, s, 'ptd'),
      rushYds: seasonLeader(history.allTimeLeaders.rushYds, team.id, s, 'ry'),
      rushTds: seasonLeader(history.allTimeLeaders.rushTds, team.id, s, 'rtd'),
      receivingYds: seasonLeader(history.allTimeLeaders.receivingYds, team.id, s, 'recYds'),
      sacks: seasonLeader(history.allTimeLeaders.sacks, team.id, s, 'sacks'),
      tackles: seasonLeader(history.allTimeLeaders.tackles, team.id, s, 'tackles'),
    };
    const reputationChange = champId === team.id ? 5 : sb && (sb.casa === team.id || sb.fora === team.id) ? 3
      : seed != null ? 2 : row.v >= 9 ? 1 : row.d - row.v >= 3 ? -2 : 0;
    const reputation = adjustReputation(s, team.id, reputationChange);
    if (team.id === s.userTeam && reputation.after !== reputation.before) {
      pushNews(s, 'REPUTAÇÃO', `A temporada altera a reputação da franquia: ${reputation.before} → ${reputation.after} (${reputationChange > 0 ? '+' : ''}${reputationChange}).`);
    }
    s.historico[team.id] = history;
  }
}

function seasonLeader(
  previous: { nome: string; valor: number } | null, teamId: string, s: GameState, key: keyof Player['stats'],
): { nome: string; valor: number } | null {
  let best = previous;
  for (const p of s.players) {
    if (p.teamId !== teamId) continue;
    const value = p.stats[key];
    if (value > (best?.valor ?? 0)) best = { nome: p.nome, valor: value };
  }
  return best;
}

/** Despesas anuais pagas do caixa: comissão técnica, manutenção do estádio e do CT, operação. */
export const UPKEEP = { estadio: 3, centroTreino: 2.5, operacao: 3 };
export function seasonExpenses(s: GameState, t: Team): { staff: number; estadio: number; centroTreino: number; operacao: number; total: number } {
  const staff = Math.round(staffOf(s, t.id).reduce((sum, m) => sum + m.salario, 0) * 10) / 10;
  const estadio = t.estadio * UPKEEP.estadio;
  const centroTreino = t.centroTreino * UPKEEP.centroTreino;
  const operacao = UPKEEP.operacao;
  return { staff, estadio, centroTreino, operacao, total: Math.round((staff + estadio + centroTreino + operacao) * 10) / 10 };
}

function payExpenses(s: GameState): void {
  for (const t of s.teams) {
    const e = seasonExpenses(s, t);
    t.dinheiro = Math.round((t.dinheiro - e.total) * 10) / 10;
    if (t.id === s.userTeam)
      pushNews(s, 'FINANÇAS', `Despesas da temporada: ${fmtM(e.total)} (comissão ${fmtM(e.staff)}, estádio ${fmtM(e.estadio)}, CT ${fmtM(e.centroTreino)}, operação ${fmtM(e.operacao)}). Caixa agora: ${fmtM(t.dinheiro)}.`);
  }
}

/** Rivais com caixa sobrando reformam o CT ou o estádio, o que estiver mais atrasado: sem isto só o seu clube evolui. */
const RESERVA_IA = 40, CT_MAX_IA = 4;
function obrasDosRivais(s: GameState, rng: Rng): void {
  for (const t of s.teams) {
    if (t.id === s.userTeam) continue;
    const kind = t.centroTreino <= t.estadio && t.centroTreino < CT_MAX_IA ? 'centroTreino' : 'estadio', custo = UPGRADE_COST(t[kind]);
    if (t[kind] >= 5 || t.dinheiro < custo + RESERVA_IA || !rng.chance(0.4)) continue;
    t.dinheiro = Math.round((t.dinheiro - custo) * 10) / 10; t[kind]++;
  }
}

/** Última idade de auge por posição: a queda começa depois dela. */
export const PICO_POS: Record<Pos, number> = { RB: 26, WR: 29, TE: 29, OL: 31, DL: 29, LB: 28, CB: 28, S: 29, QB: 33, K: 36, P: 36 };

function endSeason(s: GameState, rng: Rng) {
  fotografarElenco(s);
  fecharBalanco(s);
  anunciarPremios(s);
  s.settings.fase = 'OFF'; s.settings.semana = 0;
  s.poupar = s.poupadosIA = undefined;
  payExpenses(s); obrasDosRivais(s, rng);
  // Dead cap da temporada encerrada já foi contabilizado; novos cortes agora contam para o próximo ano.
  // rollover: o espaço que sobrou nesta temporada passa para a próxima
  for (const team of s.teams) {
    const sobra = s.settings.cap - capUsed(s, team.id);
    team.rollover = Math.round(clamp(sobra, 0, s.settings.cap * ROLLOVER_MAX) * 10) / 10;
  }
  const meuRoll = teamById(s, s.userTeam).rollover ?? 0;
  if (meuRoll >= 1) pushNews(s, 'ROLLOVER', `${fmtM(meuRoll)} de espaço não usado passam para o teto da próxima temporada.`);
  for (const team of s.teams) { team.deadCap = team.deadCapProx ?? 0; team.deadCapProx = 0; }
  // quem passou a temporada inteira sem time se aposenta (exceto talentos raros ainda jovens)
  if (s.faInicioTemporada?.length) {
    const ini = new Set(s.faInicioTemporada);
    const antes = s.faPool.length;
    s.faPool = s.faPool.filter(p => !ini.has(p.id) || (p.ovr >= 75 && p.idade < 30));
    const saiu = antes - s.faPool.length;
    if (saiu) pushNews(s, 'APOSENTADORIAS', `${saiu} free agents que ficaram a temporada inteira sem time encerram a carreira.`);
  }
  s.faInicioTemporada = [];
  recordFranchiseHistories(s);

  const completedOwnerGoals = finalizeOwnerGoals(s);
  revisarClasses(s); fecharAno(s);
  const userOwnerGoal = completedOwnerGoals.find(goal => goal.teamId === s.userTeam);
  if (userOwnerGoal) {
    const team = teamById(s, s.userTeam);
    const achieved = userOwnerGoal.status === 'achieved';
    pushNews(s, 'DIRETORIA', `${team.sigla} ${achieved ? 'cumpriu' : 'não cumpriu'} a meta do dono: ${minuscula(userOwnerGoal.title)}.`);
    notify(s, {
      category: 'front_office', sender: 'Diretoria', senderIcon: '🏢',
      subject: `Meta da temporada: ${achieved ? 'cumprida' : 'não atingida'}`,
      body: `O ${team.cidade} ${team.nome} ${achieved ? 'atingiu' : 'não atingiu'} o objetivo "${userOwnerGoal.title}". ${userOwnerGoal.description}`,
      priority: achieved ? 'normal' : 'urgent',
      dataPayload: { ownerGoal: userOwnerGoal },
    });
  }

  // 📧 avaliação de fim de temporada: pode resultar em demissão
  resolverIncentivos(s);
  arquivarCurva(s);
  {
    const st = tabelaComSeeds(s);
    const camp = new Map(s.teams.map(t => [t.id, { winPct: st.get(t.id)?.winPct ?? 0.5, playoffs: st.get(t.id)?.playoffSeed != null }]));
    registrarCarreiraCoordenadores(s);
    const meus = evoluirComissao(s, camp, rng);
    if (meus.length) notify(s, { category: 'front_office', sender: 'Diretoria', senderIcon: '🏢', priority: 'normal', subject: 'Balanço da comissão técnica', body: meus.join('.\n') + '.', availableActions: [{ id: 'goto_staff', label: 'Ver comissão', kind: 'goto', screen: 'staff' }] });
  }
  evoluirTreinadores(s, rng);
  julgarPromessa(s); virarAnoRivais(s);
  if (!checkEndSeasonFiring(s, rng)) ownerFiresCoordinator(s, rng);
  blackMonday(s, rng);
  atualizarMemoria(s); dancaDosGMs(s, rng); fecharVenda(s, rng);
  assediarCoordenador(s, rng);
  resolveCoachVacancies(s, rng, true);
  
  // outras vagas fecham automaticamente; a vaga que demitiu o humano permanece como opção de retorno.
  s.jobOpenings = s.jobOpenings.filter(j => j.isFilled || s.assedio?.jobId === j.id || (s.coachFired && j.reason === 'user_fired'));
  if (s.coachFired) {
    notify(s, {
      category: 'job', sender: 'Agente', senderIcon: '🤝',
      subject: 'Temporada encerrada — você segue sem clube',
      body: 'A temporada acabou e você não assumiu um novo comando. Seu agente segue negociando: ' +
        'novas vagas devem abrir durante a próxima temporada conforme técnicos forem demitidos.',
      priority: 'urgent',
      availableActions: [{ id: 'goto_jobs', label: 'Ver vagas abertas', kind: 'goto', screen: 'jobs' }],
    });
  }
  
  const champion = s.campeoes[s.campeoes.length - 1]?.teamId;
  resolverCondicionais(s);
  const aposentados: string[] = [], empurrao = fecharMentorias(s);
  curarTodos(s);
  const sobraQB = s.players.filter(p => p.pos === 'QB' && p.teamId && p.ovr >= 85).length - QB_CRAQUES;
  for (const p of [...s.players]) {
    if (p.teamId) {
      const [a, b, c] = POS_STATS[p.pos];
      (p.hist ??= []).push([s.settings.temporada, p.teamId, p.ovr, p.stats.jogos, p.stats[a.k], p.stats[b.k], p.stats[c.k]]);
    }
    const career = p.careerStats ?? zeroStats();
    for (const key of Object.keys(p.stats) as (keyof typeof p.stats)[]) career[key] = (career[key] ?? 0) + (p.stats[key] ?? 0);
    p.careerStats = career;
    checarMarcos(s, p);
    if (champion && p.teamId === champion) { p.careerChampionships = (p.careerChampionships ?? 0) + 1; addEvento(p, s.settings.temporada, `Campeão do Super Bowl com ${teamById(s, champion).sigla}`); registrarGaleria(s, p, 'campeao'); }
    // a fama de decisivo esfria: sem novos playoffs, volta ao normal da carreira
    { const base = p.ovr > 85 ? 75 : 70; p.clutchRating = Math.round(base + (p.clutchRating - base) * 0.5); }
    p.idade++;
    const t = p.teamId ? teamById(s, p.teamId) : null;
    const ct = t ? t.centroTreino : 2;
    // curva de idade por posição (dados de carreira da NFL): RB cai cedo, QB e K/P duram muito mais
    const desloc = p.idade > 26 ? PICO_POS[p.pos] - 29 : 0;
    const ef = p.idade - desloc;
    let growth = ef <= 23 ? 2.1 : ef <= 26 ? 1.2 : ef <= 29 ? 0.2 : ef <= 31 ? -1.1 : ef <= 33 ? -2.3 : -3.6;
    // pico tardio alonga o platô, não cria crescimento depois dos 26
    if (p.idade > 26) growth = Math.min(growth, 0.2);
    growth += (ct - 2) * 0.45;
    growth += empurrao.get(p.id) ?? 0;   // mentoria ativa conta também na offseason
    growth += bonusMentor(s, p);   // lenda na comissão acelera os jovens da posição
    // QB titular dura muito: o freio aperta quando sobram craques (85+) na liga e solta quando faltam, para ficar perto de 15
    if (p.pos === 'QB' && p.idade > 26 && p.ovr >= 82) growth = Math.min(growth, clamp(-0.4 - sobraQB * 0.2, -1.4, 0.6));
    else if (p.pos === 'QB' && p.idade <= 26) growth += clamp(-sobraQB * 0.25, -1, 1.75);
    if (growth > 0 && p.ovr >= p.pot - 2) growth *= 0.25;
    // teto: quem já chegou ao potencial só oscila; a elite (88+) evolui mais devagar
    if (p.ovr >= p.pot) growth = Math.min(growth, -0.4);
    else if (growth > 0 && p.ovr >= 88) growth *= 0.5;
    // 💪 Playing time: jovens que entram em campo evoluem mais.
    // 0 jogos (banco) = 0.5× · temporada completa (17) = 1.3×.
    if (growth > 0 && p.idade <= 26) {
      const tempo = clamp(p.stats.jogos / 17, 0, 1);
      growth *= 0.5 + 0.8 * tempo;
    }
    const focusAttrs: Record<Focus, (keyof Player['attrs'])[]> = {
      CORRIDA: ['corrida', 'bloqueio'], PASSE: ['passe', 'recepcao'],
      DEFESA: ['tackle', 'velocidade'], FISICO: ['resistencia', 'velocidade'],
    };
    const focusKeys = t ? focusAttrs[s.focus] : [];
    for (const k of Object.keys(p.attrs) as (keyof Player['attrs'])[]) {
      let d = growth + rng.f(-1.6, 1.6);
      if (growth > 0 && focusKeys.includes(k) && p.idade <= 27) d += 1.1;
      p.attrs[k] = clamp(Math.round(p.attrs[k] + d), 25, 95);
    }
    p.ovr = computeOvr(p.pos, p.attrs);
    p.pot = Math.max(p.pot, p.ovr);   // passou do teto previsto: o teto era maior
    p.rookie = false;
    if (rng.chance(chanceNoFim(s, p, chanceDeParar(p, p.idade)))) {
      aposentados.push(p.nome);
      if (p.teamId) {
        const team = teamById(s, p.teamId);
        team.deadCap = Math.round(((team.deadCap ?? 0) + deadCapIfCut(p, 1)) * 10) / 10;
      }
      guardarAposentado(s, p); oferecerTreinador(s, p);
      registrarLenda(s, p);
      registrarLideres(s, p);
      // entra na cédula quem tem currículo: Pro Bowls, títulos e prêmios (MVP e All-Pro pesam mais)
      if (pontosHof(p.careerProBowls ?? 0, p.careerChampionships ?? 0, p.patches) >= 9)
        s.hallOfFame.push({ playerId: p.id, nome: p.nome, pos: p.pos, yearsRetired: 0, proBowls: p.careerProBowls ?? 0, championships: p.careerChampionships ?? 0, careerStats: { ...(p.careerStats ?? p.stats) },
          patches: p.patches ? [...p.patches] : undefined, times: [...new Set((p.hist ?? []).map(h => h[1]))], eventos: p.eventos?.filter(e => e.txt === 'Selecionado ao Pro Bowl' || e.txt.startsWith('Campeão do Super Bowl')),
          fanVotes: 0, mediaVotes: 0, playerVotes: 0, totalVotes: 0, inducted: false, jerseyRetired: false });
      registrarAposentado(s, p);
      s.players = s.players.filter(x => x.id !== p.id);
    }
  }
  homenagensIA(s);
  alertaEnvelhecimento(s);
  fecharPromessas(s);
  arquivarRetrospectiva(s);
  avaliacaoCoordenadores(s);
  registrarBalancoTreino(s);
  // agentes livres: a temporada entra na carreira junto com a dos jogadores com time
  for (const p of s.faPool) {
    if (!p.stats.jogos) continue;
    const career = p.careerStats ?? zeroStats();
    for (const key of Object.keys(p.stats) as (keyof typeof p.stats)[]) career[key] = (career[key] ?? 0) + (p.stats[key] ?? 0);
    p.careerStats = career;
  }
  if (aposentados.length)
    pushNews(s, 'APOSENTADORIAS', `${aposentados.length} veteranos penduram as chuteiras, incluindo ${aposentados.slice(0, 2).join(' e ')}.`);

  aiFranchiseTags(s, rng);
  for (const p of [...s.players]) {
    // consome a temporada que passou do contrato estruturado
    if (p.contract && p.contract.capHits.length > 1) {
      migrateLegacyContract(p);
      p.contract.bonusRemaining = Math.max(0, Math.round(((p.contract.bonusRemaining ?? p.contract.bonus) - (p.contract.bonusPerYear ?? 0)) * 10) / 10);
      p.contract.capHits.shift();
      if (p.contract.bonusPerYearApos && --p.contract.bonusPerYearApos.anos <= 0) {
        p.contract.bonusPerYear = p.contract.bonusPerYearApos.valor; p.contract.bonusPerYearApos = undefined;
      }
      const guarantees = p.contract.guaranteedSalaryByYear ?? [];
      guarantees.shift();
      p.contract.guaranteedSalaryByYear = guarantees;
      p.contract.years = p.contract.capHits.length;
      if (p.contract.saidaApos) p.contract.saidaApos = Math.max(0, p.contract.saidaApos - 1);
      p.contract.guaranteed = Math.round((p.contract.bonusRemaining + guarantees.reduce((sum, value) => sum + value, 0)) * 10) / 10;
      p.salario = p.contract.capHits[0];
    }
    p.contrato--;
    if (p.contrato > 0) continue;
    if (p.tag) {
      // franchise tag: 1 ano pelo valor de mercado da posição (top 5); transição: top 10 e risco de offer sheet
      const value = p.transicao ? valorTransicao(s, p) : valorTag(s, p);
      if (p.transicao) { p.transicaoAno = s.settings.temporada; p.transicao = undefined; }
      p.contrato = 1;
      p.salario = value;
      p.contract = makeTagContract(value);
      p.tag = false;
      continue;
    }
    p.exTitular = p.status === 'TIT';
    // void years: o bônus que ainda não foi contabilizado acelera como dead cap
    // o último ano já contabilizou a sua parcela do bônus
    const sobraBonus = (p.contract?.bonusRemaining ?? 0) - (p.contract?.bonusPerYear ?? 0);
    if (p.teamId && sobraBonus > 0.1 && p.contract?.voidYears) {
      const t = teamById(s, p.teamId);
      t.deadCap = Math.round(((t.deadCap ?? 0) + sobraBonus) * 10) / 10;
    }
    if (p.teamId === s.userTeam && p.moral < 50) guardarMagoa(s, p, 'liberado insatisfeito');
    p.origem = p.teamId ?? undefined;
    p.teamId = null; p.status = 'RES';
    p.contract = undefined;
    // RFA: menos de 3 temporadas completas (~51 jogos) — time de origem tem direito de match.
    // UFA: 3+ temporadas — livre para assinar com qualquer franquia.
    // A idade cobre veteranos reais com poucos jogos no cadastro (a linha ofensiva quase não tem estatística).
    p.rfa = p.jogosCarreira < 51 && p.idade <= 26;
    s.faPool.push(p);
    s.players = s.players.filter(x => x.id !== p.id);
  }

  // holdouts: estrelas em último ano mal pagas (happiness-baseline < 40%) se recusam a jogar
  // no máximo um holdout por time: o jogador mais valioso entre os insatisfeitos
  const holdouts: string[] = [];
  const porTime = new Map<string, Player>();
  const fortes = new Set<string>();
  for (const p of s.players) {
    if (!p.teamId) continue;
    if (emImpasse(p)) { porTime.set(p.teamId, p); continue; }
    const forte = shouldHoldout(p, s.settings.inflacao, s.settings.temporada);
    if (!forte && !shouldHoldin(p, s.settings.inflacao, s.settings.temporada)) continue;
    if (forte) fortes.add(p.id);
    const atual = porTime.get(p.teamId);
    // candidato a holdout tem prioridade sobre o de hold-in; depois, o mais valioso
    if (!atual || (!emImpasse(atual) && (Number(forte) - Number(fortes.has(atual.id)) || p.ovr - atual.ovr) > 0)) porTime.set(p.teamId, p);
  }
  for (const p of porTime.values()) { if (!emImpasse(p)) iniciarImpasse(s, p, false, !fortes.has(p.id)); if (p.holdout) holdouts.push(p.nome); }
  if (holdouts.length)
    pushNews(s, 'HOLDOUT', `${holdouts.slice(0, 3).join(', ')}${holdouts.length > 3 ? ` e mais ${holdouts.length - 3}` : ''} em holdout: ${holdouts.length === 1 ? 'recusa' : 'recusam'} jogar até renovar.`);

  s.offPhase = 1;
  s.draftState = null;
  ensureStaffMarket(s);
  pushNews(s, 'OFFSEASON', 'Fim dos playoffs! Offseason em 4 fases: 1) Renovações (renove quem teve o contrato encerrado) → 2) Free Agency → 3) Draft → 4) Elenco final.');
  desfile(s);
  abrirSeniorBowl(s, rng);
}

/** Currículo para o Hall of Fame: Pro Bowl 1, título 2, All-Pro 2 (2º time 1), OPOY/DPOY 3, MVP 5. */
export function pontosHof(proBowls: number, titulos: number, patches?: { id: string }[]): number {
  const n = (id: string) => patches?.filter(x => x.id === id).length ?? 0;
  return proBowls + titulos * 2 + n('allpro1') * 2 + n('allpro2') + (n('opoy') + n('dpoy')) * 3 + n('mvp') * 5;
}

/** Votos para entrar: passa cerca de metade dos candidatos fortes. */
export const VOTOS_HOF = 70;
function evaluateHallOfFame(s: GameState): void {
  // quem não foi eleito em 15 anos sai da cédula
  s.hallOfFame = s.hallOfFame.filter(e => e.inducted || e.yearsRetired < 15);
  for (const entry of s.hallOfFame) {
    if (entry.inducted) continue;
    entry.yearsRetired++;
    const stats = entry.careerStats;
    const eliteStats = stats.py >= 30000 || stats.ry >= 10000 || stats.recYds >= 10000 || stats.tackles >= 500;
    const n = (id: string) => entry.patches?.filter(x => x.id === id).length ?? 0;
    const pts = pontosHof(entry.proBowls, entry.championships, entry.patches);
    const eligible = entry.yearsRetired >= 5 && (pts >= 14 || (pts >= 9 && eliteStats));
    if (!eligible) continue;
    entry.fanVotes = Math.min(100, 50 + entry.proBowls * 3 + n('mvp') * 8);
    entry.mediaVotes = Math.min(100, 40 + n('allpro1') * 6 + n('allpro2') * 2 + (n('opoy') + n('dpoy')) * 6 + n('mvp') * 6 + (eliteStats ? 20 : 0));
    entry.playerVotes = Math.min(100, 50 + entry.championships * 10 + n('mvp') * 5 + n('allpro1') * 2);
    entry.totalVotes = Math.round(entry.fanVotes * 0.5 + entry.mediaVotes * 0.3 + entry.playerVotes * 0.2);
    if (entry.totalVotes >= VOTOS_HOF) { entry.inducted = true; entry.jerseyRetired = true; pushNews(s, 'HALL OF FAME', `${entry.nome} (${entry.pos}) foi imortalizado no Hall of Fame.`); inducaoHof(s, entry); }
  }
}

/* ---------- offseason guiada ---------- */
export const OFF_PHASES: { n: 1 | 2 | 3 | 4; titulo: string; desc: string; destino: Screen }[] = [
  { n: 1, titulo: 'Renovações', desc: 'Decida quem fica. Quem não renovar vai ao mercado.', destino: 'offseason' },
  { n: 2, titulo: 'Free Agency', desc: 'Contrate agentes livres para cobrir as carências.', destino: 'mercado' },
  { n: 3, titulo: 'Draft', desc: '7 rodadas de novatos, na ordem inversa da campanha.', destino: 'draft' },
  { n: 4, titulo: 'Elenco final', desc: 'Feche com 53 jogadores e dentro do cap.', destino: 'offseason' },
];

export function setupDraftOrder(s: GameState) {
  const st = standings(s);
  const champId = s.campeoes[s.campeoes.length - 1]?.teamId;
  const elimRound = new Map<string, number>();
  s.bracket?.forEach((r, i) => r.jogos.forEach(j => {
    if (!j.jogada) return;
    const loser = (j.pc ?? 0) >= (j.pf ?? 0) ? j.fora : j.casa;
    elimRound.set(loser, i + 1);
  }));
  if (champId) elimRound.set(champId, 5);
  const order = s.teams.map(t => t.id).sort((a, b) => {
    const ra = st.find(r => r.teamId === a)!; const rb = st.find(r => r.teamId === b)!;
    const ea = elimRound.get(a) ?? 0; const eb = elimRound.get(b) ?? 0;
    if (ea !== eb) return ea - eb;
    return (ra.v - rb.v) || (ra.net - rb.net);
  });
  s.draftState = { round: 1, pick: 0, order, done: false };
  freezeProjection(s);
  pushNews(s, 'DRAFT', `Ordem do Draft ${s.settings.temporada + 1}: ${teamById(s, order[0]).cidade} ${teamById(s, order[0]).nome} escolhe primeiro. Sua posição: ${order.indexOf(s.userTeam) + 1}.`);
}

export function aiFreeAgency(s: GameState, rng: Rng) {
  const matches = rfaMatchPass(s, rng);
  const disputas = biddingPass(s, rng);
  aiResolverHoldouts(s, rng);
  const ext = aiFrontLoadExtensions(s);
  if (ext.length) pushNews(s, 'EXTENSÃO', `Com espaço sobrando no teto, ${ext.slice(0, 3).join('; ')}${ext.length > 3 ? ` e mais ${ext.length - 3}` : ''}.`);
  if (matches.length)
    pushNews(s, 'RFA', `Direito de match exercido: ${matches.slice(0, 2).join('; ')}${matches.length > 2 ? `… e mais ${matches.length - 2}.` : '.'}`);
  if (disputas.length)
    pushNews(s, 'FREE AGENCY', `Mercado em leilão: ${disputas.slice(0, 3).join('; ')}${disputas.length > 3 ? `… e mais ${disputas.length - 3}.` : '.'}`);
}

/** Quantos QBs de nota 85 ou mais a liga costuma ter, como nos elencos reais do primeiro ano. */
const QB_CRAQUES = 15;

/** Times com muito espaço estendem jovens titulares antecipando dinheiro (contrato frontloaded), como na NFL. */
function aiFrontLoadExtensions(s: GameState): string[] {
  const out: string[] = [];
  for (const t of s.teams) {
    if (t.id === s.userTeam) continue;
    let guard = 0;
    while (s.settings.cap - capUsed(s, t.id) > s.settings.cap * 0.09 && guard++ < 3) {
      const alvo = playersOf(s, t.id).filter(p => p.status === 'TIT' && p.contrato <= 2 && !p.tag && !p.holdout && p.idade <= 28 && p.ovr >= 74
        && !novatoHoje(s, p))
        .sort((a, b) => b.ovr - a.ovr)[0];
      if (!alvo) break;
      const exp = calcExpectations(alvo, s.settings.inflacao);
      const base = Math.round(exp.aav * 1.05 * 10) / 10;
      const bonus = Math.round(base * 0.6 * 10) / 10;
      const novo = makeContract(ofertaIA(s, alvo, { years: 4, base, bonus, structure: 'FRONT' }, s.settings.cap * 0.97 - capUsed(s, t.id) + capHitOf(alvo)));
      if (capUsed(s, t.id) - capHitOf(alvo) + novo.capHits[0] > s.settings.cap * 0.97 || !cabeNoFuturo(s, t.id, novo.capHits, alvo)) break;
      alvo.contract = novo; alvo.contrato = 4; alvo.salario = novo.capHits[0];
      addEvento(alvo, s.settings.temporada, `Estende com ${t.sigla} · ${fmtM(base)}/ano por 4 anos`);
      if (alvo.ovr >= 82) out.push(`${t.sigla} estende ${alvo.nome} (${alvo.pos}, ${fmtM(base)}/ano)`);
    }
  }
  return out;
}

const structPorIdade = (idade: number): ContractStructure => idade >= 30 ? 'FRONT' : idade <= 27 ? 'BACK' : 'BALANCED';

/** Contrato da IA: time apertado no cap pede cláusula de corte nos contratos longos (paga 5% a mais por ano livre),
 *  desde que o contrato mais caro ainda caiba no espaço livre. */
export function ofertaIA(s: GameState, p: Player, pedida: ContractOffer, livre: number): ContractOffer {
  const o = noTopo(pedida, p, s.settings.cap);
  if (o.years < 3 || livre - o.base >= s.settings.cap * 0.08) return o;
  const n = Math.max(1, o.years - 2);
  const base = Math.round(o.base * (1 + 0.05 * (o.years - n)) * 10) / 10;
  const bonus = Math.round(o.bonus * base / Math.max(0.1, o.base) * 10) / 10;
  const com = { ...o, base, bonus, saidaApos: n };
  return makeContract(com).capHits[0] <= livre && noTopo(com, p, s.settings.cap) === com ? com : o;
}

/** Guarda a contratação para o ranking da free agency (só na offseason; renovação com o próprio time não conta). */
function registrarAssinatura(s: GameState, f: Player, teamId: string, aav: number, anos: number) {
  if (s.settings.fase !== 'OFF' || f.origem === teamId || f.ovr < 60) return;
  if (!s.faAssinaturas || s.faAssinaturas.temporada !== s.settings.temporada) {
    if (s.faAssinaturas?.lista.length) {
      const saldos: Record<string, number> = {};
      for (const [id, v] of saldosFA(s.faAssinaturas.lista, s.teams.map(t => t.id))) saldos[id] = v.score;
      s.faHistorico = [...(s.faHistorico ?? []).filter(h => h.temporada !== s.faAssinaturas!.temporada), { temporada: s.faAssinaturas.temporada, saldos }].slice(-12);
    }
    s.faAssinaturas = { temporada: s.settings.temporada, lista: [] };
  }
  s.faAssinaturas.lista.push({ id: f.id, teamId, de: f.origem, anos, aav: Math.round(aav * 10) / 10, mv: marketValue(f, s.settings.inflacao), ovr: f.ovr });
}

/** Nota do contrato: valor de mercado contra o que foi pago por ano (barato = A, caro = F). */
type AssinaturaFA = NonNullable<GameState['faAssinaturas']>['lista'][number];
/** Saldo da free agency por time: talento que chegou − talento que saiu, + custo-benefício das chegadas. */
export function saldosFA(lista: AssinaturaFA[], teamIds: string[]) {
  const mov = lista.filter(x => x.de !== x.teamId);
  const peso = (ovr: number) => Math.max(0, ovr - 60);
  const out = new Map<string, { chegou: AssinaturaFA[]; saiu: AssinaturaFA[]; score: number }>();
  for (const id of teamIds) {
    const chegou = mov.filter(x => x.teamId === id).sort((a, b) => b.ovr - a.ovr);
    const saiu = mov.filter(x => x.de === id).sort((a, b) => b.ovr - a.ovr);
    const cb = chegou.reduce((sum, x) => sum + (x.mv / Math.max(0.1, x.aav) - 1) * peso(x.ovr) * 0.5, 0);
    const score = Math.round(chegou.reduce((sum, x) => sum + peso(x.ovr), 0) - saiu.reduce((sum, x) => sum + peso(x.ovr), 0) + cb);
    out.set(id, { chegou, saiu, score });
  }
  return out;
}

export function notaContratoFA(x: { aav: number; mv: number; anos: number }, idade?: number): string {
  let r = x.mv / Math.max(0.1, x.aav);
  if (idade && idade >= 31 && x.anos >= 3) r -= 0.1;   // veterano com contrato longo pesa
  return r >= 1.06 ? 'A' : r >= 0.98 ? 'B' : r >= 0.9 ? 'C' : r >= 0.8 ? 'D' : 'F';
}

/** Assina um FA por um time (remove do pool, aplica contrato estruturado). */
export function assina(s: GameState, f: Player, teamId: string, base: number, years: number) {
  s.faPool = s.faPool.filter(x => x.id !== f.id);
  registrarAssinatura(s, f, teamId, base, years);
  if (f.origem && f.origem !== teamId && f.ovr >= 65 && !f.rfa) (s.faMov ??= []).push({ de: f.origem, para: teamId, ovr: f.ovr, nome: f.nome });
  f.teamId = teamId; f.status = 'RES'; f.origem = undefined; f.rfa = false; f.incentivo = undefined;
  // times da IA apertados no cap pedem cláusula de corte nos contratos longos (e pagam um pouco mais por ela)
  const o = teamId === s.userTeam ? { years, base, bonus: Math.round(base * years * 0.08 * 10) / 10, structure: structPorIdade(f.idade) }
    : ofertaIA(s, f, { years, base, bonus: Math.round(base * years * 0.08 * 10) / 10, structure: structPorIdade(f.idade) }, s.settings.cap - capUsed(s, teamId));
  f.salario = o.base; f.contrato = years;
  f.contract = makeContract(o);
  addEvento(f, s.settings.temporada, `Assina com ${teamById(s, teamId).sigla} · ${fmtM(o.base)}/ano por ${years} ano${years > 1 ? 's' : ''}${o.saidaApos ? ` (saída livre após o ano ${o.saidaApos})` : ''}`);
  s.players.push(f);
}

/** FASE 1 · passo 1 — times de origem exercem o direito de match sobre seus RFAs. */
function rfaMatchPass(s: GameState, rng: Rng): string[] {
  const feitos: string[] = [];
  for (const f of [...s.faPool]) {
    if (!f.rfa || !f.origem || f.origem === s.userTeam) continue; // RFAs do usuário ficam no mercado p/ match manual
    const t = s.teams.find(x => x.id === f.origem);
    if (!t) continue;
    const space = s.settings.cap - capUsed(s, t.id);
    const ativos = playersOf(s, t.id).filter(p => (p.status !== 'PS' && p.status !== 'IR')).length;
    const need = playersOf(s, t.id).filter(p => p.pos === f.pos && (p.status !== 'PS' && p.status !== 'IR')).length <= 2;
    const ask = marketValue(f, s.settings.inflacao);
    if (ativos >= 53 || space < ask) continue;
    if (f.ovr < 68 && !need && !rng.chance(0.25)) continue;
    assina(s, f, t.id, ask, calcExpectations(f, s.settings.inflacao).anos);
    feitos.push(`${t.sigla} segura ${f.nome} (${f.pos}, OVR ${f.ovr})`);
  }
  return feitos;
}

interface AiOffer { teamId: string; base: number; years: number; }

/** FASE 1 · passo 2 — GMs fazem ofertas simultâneas; o jogador escolhe
 *  (salário 60% · duração 20% · competitividade 20%). */
function biddingPass(s: GameState, rng: Rng): string[] {
  const offers = new Map<string, AiOffer[]>();
  for (const t of s.teams) {
    if (t.id === s.userTeam) continue;
    let space = s.settings.cap - capUsed(s, t.id);
    if (space < 1) continue;
    // quem tem muito espaço vai às compras (times reais gastam quase todo o teto)
    const moves = 1 + Math.min(4, Math.floor(space / (s.settings.cap * 0.06)));
    const reconstruindo = teamStrength(s, t.id) < 68;
    // GM considera: necessidade da posição, cap space, rating (e juventude se rebuild)
    const ranked = [...s.faPool].map(f => {
      const n = playersOf(s, t.id).filter(p => p.pos === f.pos && (p.status !== 'PS' && p.status !== 'IR')).length;
      const need = n <= 1 ? 22 : n <= 2 ? 12 : 0;
      const perfil = procuraIA(f);
      const juventude = reconstruindo ? Math.max(0, 27 - f.idade) * 1.6 : f.idade >= 28 ? 5 : 0;
      return { f, score: f.ovr + need + juventude + perfil + rng.f(0, 10) };
    }).sort((a, b) => b.score - a.score);

    let feitos = 0; let projetado = space;
    for (const { f } of ranked) {
      if (feitos >= moves) break;
      const ask = marketValue(f, s.settings.inflacao);
      const offerBase = Math.round(ask * rng.f(0.92, 1.12) * 10) / 10;
      if (offerBase > projetado) continue;
      const anos = clamp(calcExpectations(f, s.settings.inflacao).anos + (rng.chance(0.3) ? 1 : 0), 1, 5);
      if (offerBase > 4 && !cabeNoFuturo(s, t.id, hitsDaIA(f, offerBase, anos))) continue;
      const list = offers.get(f.id) ?? [];
      list.push({ teamId: t.id, base: offerBase, years: anos });
      offers.set(f.id, list);
      projetado -= offerBase; feitos++;
    }
  }

  const assinaturas: string[] = [];
  for (const [pid, list] of offers) {
    const f = s.faPool.find(x => x.id === pid);
    if (!f || !list.length) continue;
    const mv = Math.max(0.1, marketValue(f, s.settings.inflacao));
    const expAnos = Math.max(1, calcExpectations(f, s.settings.inflacao).anos);
    let best: AiOffer | null = null; let bestScore = -1;
    for (const o of list) {
      const sal = clamp(o.base / mv, 0.4, 1.4);
      const dur = clamp(o.years / expAnos, 0.4, 1.3);
      const comp = 0.5 + teamStrength(s, o.teamId) / 200 + ((s.teams.find(x => x.id === o.teamId)?.reputacao ?? 50) - 50) / 200;
      const w = pesosEscolha(f);
      const score = sal * w.sal + dur * w.dur + comp * w.comp + rng.f(0, 0.05);
      if (score > bestScore) { bestScore = score; best = o; }
    }
    if (!best) continue;
    const t = s.teams.find(x => x.id === best.teamId)!;
    const space = s.settings.cap - capUsed(s, t.id);
    const ativos = playersOf(s, t.id).filter(p => (p.status !== 'PS' && p.status !== 'IR')).length;
    if (ativos >= 53 || best.base > space || !cabeNoFuturo(s, t.id, hitsDaIA(f, best.base, clamp(best.years, 1, 5)))) continue;
    assina(s, f, t.id, best.base, clamp(best.years, 1, 5));
    if (f.ovr >= 74 || list.length >= 3)
      assinaturas.push(`${t.sigla} vence disputa de ${list.length} oferta${list.length > 1 ? 's' : ''} e leva ${f.nome} (${f.pos}, OVR ${f.ovr}, ${fmtM(best.base)}/ano)`);
  }
  return assinaturas;
}

/** RFAs do usuário que não tiveram match exercido são levados pela melhor oferta da IA. */
export function stealUnmatchedRfas(s: GameState, rng: Rng): number {
  let perdidos = 0;
  for (const f of [...s.faPool]) {
    if (!f.rfa || f.origem !== s.userTeam) continue;
    const ask = marketValue(f, s.settings.inflacao);
    const candidatos = s.teams.filter(t => t.id !== s.userTeam
      && playersOf(s, t.id).filter(p => (p.status !== 'PS' && p.status !== 'IR')).length < 53
      && s.settings.cap - capUsed(s, t.id) >= ask * 0.95);
    if (!candidatos.length) continue;
    const t = [...candidatos].sort((a, b) => (s.settings.cap - capUsed(s, b.id)) - (s.settings.cap - capUsed(s, a.id)))[0];
    assina(s, f, t.id, Math.round(ask * rng.f(0.95, 1.1) * 10) / 10, calcExpectations(f, s.settings.inflacao).anos);
    pushNews(s, 'RFA PERDIDO', `${f.nome} (${f.pos}, OVR ${f.ovr}) assina com ${t.cidade} ${t.nome} — o direito de match não foi exercido a tempo.`);
    perdidos++;
  }
  return perdidos;
}

/** IA faz scouting durante a offseason: cada GM "investiga" 2 prospectos do seu board. */
export function aiScoutingWave(s: GameState, rng: Rng) {
  if (!s.draftClass.length) return;
  for (const t of s.teams) {
    if (t.id === s.userTeam) continue;
    const alvos = [...s.draftClass].map(p => {
      const n = playersOf(s, t.id).filter(x => x.pos === p.pos && (x.status !== 'PS' && x.status !== 'IR')).length;
      // mesmo peso de posição do board de consenso; K/P quase nunca entram no radar dos GMs
      const kp = p.pos === 'K' || p.pos === 'P' ? 30 : 0;
      return { p, score: p.pot * 0.6 + p.ovr * 0.4 + POS_DRAFT_BONUS[p.pos] - kp + (n <= 2 ? 12 : 0) + rng.f(0, 8) };
    }).sort((a, b) => b.score - a.score).slice(0, 2);
    for (const { p } of alvos) {
      if (!p.scout) continue;
      p.scout.aiHeat = (p.scout.aiHeat ?? 0) + 1;
    }
  }
  const top = [...s.draftClass].sort((a, b) => (b.scout?.aiHeat ?? 0) - (a.scout?.aiHeat ?? 0))[0];
  pushNews(s, 'SCOUTING', `Os 31 GMs enviaram olheiros pelo país${top ? ` — ${top.nome} (${top.pos}, ${top.scout?.college}) é o nome mais cotado nos boards da liga.` : '.'}`);
}

export function advanceOffPhase(s: GameState): { ok: boolean; msg: string } {
  const r = passaFase(s);
  if (r.ok) { const rng = new Rng(newSeed()); semanaDePedidosTroca(s, rng); semanaDoBloco(s, rng); }
  return r;
}
function passaFase(s: GameState): { ok: boolean; msg: string } {
  const rng = new Rng(newSeed());
  const ph = s.offPhase ?? 1;
  if (s.settings.fase !== 'OFF') return { ok: false, msg: 'A offseason ainda não começou.' };
  if (ph === 1) {
    if (s.assedio) resolverAssedio(s, false, rng);
    fecharSenior(s);
    for (const p of pendentesDoUsuario(s)) logOff(s, 'saidas', p);
    const saem = pendentesDoUsuario(s).map(p => p.nome);
    const renovadosIA = aiReSignOwn(s, rng);
    aiOpcao5(s);
    if (renovadosIA) pushNews(s, 'RENOVAÇÕES', `Antes do mercado abrir, os outros 31 times renovaram ${renovadosIA} jogadores com contrato encerrado.`);
    if (saem.length) pushNews(s, 'FREE AGENCY', `Sem renovação, ${saem.slice(0, 3).join(', ')}${saem.length > 3 ? ` e mais ${saem.length - 3}` : ''} chegam ao mercado. RFAs ainda podem ser igualados.`);
    rollOfferSheets(s, rng);
    s.faMov = [];
    const combine = runCombine(s, rng);
    if (combine) pushNews(s, 'COMBINE', combine);
    focarRegiao(s); entrevistasDoCombine(s);
    diaDeVisitas(s, rng);
    espalharRumores(s, rng);
    aiScoutingWave(s, rng);
    s.offPhase = 2;
    for (const job of s.jobOpenings) if (!job.isFilled) job.weeksOpen = (job.weeksOpen ?? 0) + 1;
    resolveCoachVacancies(s, rng);
    pushNews(s, 'OFFSEASON', 'Renovações concluídas. Fase 2: Free Agency aberta.');
    return { ok: true, msg: 'Fase 2 — Free Agency aberta.' };
  }
  if (ph === 2) {
    resolverLeilao(s, new Rng(newSeed()), true);
    autoResolveOfferSheets(s);
    aiCorteParaEspaco(s);
    aiFreeAgency(s, rng);
    const perdidos = stealUnmatchedRfas(s, rng);
    setupDraftOrder(s);
    const comps = computeCompPicks(s);
    aiDraftDayTrades(s, rng);
    if (comps.length) {
      const meus = comps.filter(c => c.teamId === s.userTeam);
      pushNews(s, 'COMPENSATÓRIAS', `${comps.length} escolhas compensatórias distribuídas por perdas na Free Agency${meus.length ? ` — você recebe ${meus.map(c => `R${c.round} (por ${c.nome})`).join(', ')}` : ''}.`);
    }
    aiScoutingWave(s, rng);
    diaDeVisitas(s, rng);   // saves de antes das visitas: a liga faz a rodada agora
    espalharRumores(s, rng);
    s.offPhase = 3;
    pushNews(s, 'OFFSEASON', `Free Agency encerrada${perdidos ? ` — você perdeu ${perdidos} RFA(s) sem exercer o match` : ''}. Fase 3: Draft aberto em 7 rodadas.`);
    return { ok: true, msg: perdidos ? `Fase 3 aberta — você perdeu ${perdidos} RFA(s) sem exercer o match.` : 'Fase 3 — Draft aberto.' };
  }
  if (ph === 3) {
    if (!s.draftState?.done) return { ok: false, msg: 'Conclua as 7 rodadas do Draft antes de avançar.' };
    // todas as escolhas foram usadas no draft — não podem mais ser trocadas
    for (const round of s.pickOwners) for (const cell of round) cell.consumed = true;
    // quem não foi draftado vira free agent (UDFA)
    if (s.draftClass.length) {
      for (const p of s.draftClass) { p.teamId = null; p.status = 'RES'; p.udfa = s.settings.temporada; s.faPool.push(p); }
      pushNews(s, 'UDFA', `${s.draftClass.length} prospectos não draftados entram no mercado como free agents.`);
      s.draftClass = [];
    }
    for (const p of playersOf(s, s.userTeam)) if (p.rookie && p.jogosCarreira === 0) logOff(s, 'draftados', p, s.draftState?.log?.find(e => e.playerId === p.id)?.round);
    guardarClasse(s);
    aiCortesJunho(s);
    aiResolverHoldouts(s, rng);   // segunda rodada de conversas antes do camp
    s.offPhase = 4;
    pushNews(s, 'OFFSEASON', 'Draft encerrado. Fase 4: valide elenco (53) e salary cap.');
    return { ok: true, msg: 'Fase 4 — Validação final.' };
  }
  return { ok: false, msg: 'A offseason já foi concluída.' };
}

/* ---------- validação e auto-fix ---------- */
export interface RosterCheck { ok: boolean; erros: string[]; }
export interface RosterRule {
  id: string; label: string; ok: boolean; detalhe: string;
  destino?: Screen; acao?: string;
}

/** Validação final obrigatória: cada regra traz o diagnóstico e a ação sugerida. */
export function validateRosterDetailed(s: GameState): RosterRule[] {
  const roster = playersOf(s, s.userTeam);
  const ativosArr = roster.filter(p => (p.status !== 'PS' && p.status !== 'IR'));
  const ativos = ativosArr.length;
  const ps = roster.length - ativos;
  const cap = capUsed(s, s.userTeam);
  const espaco = Math.max(0, Math.round((s.settings.cap - cap) * 10) / 10);
  const nQB = ativosArr.filter(p => p.pos === 'QB').length;
  const nK = ativosArr.filter(p => p.pos === 'K').length;
  const nP = ativosArr.filter(p => p.pos === 'P').length;
  const offenseStarters = ativosArr.filter(p => p.status === 'TIT' && ['QB', 'RB', 'WR', 'TE', 'OL'].includes(p.pos)).length;
  const defenseStarters = ativosArr.filter(p => p.status === 'TIT' && ['DL', 'LB', 'CB', 'S'].includes(p.pos)).length;
  const kStarters = ativosArr.filter(p => p.pos === 'K' && p.status === 'TIT').length;
  const pStarters = ativosArr.filter(p => p.pos === 'P' && p.status === 'TIT').length;
  return [
    {
      id: 'off-starters', label: 'Até 11 titulares no ataque', ok: offenseStarters <= 11,
      detalhe: `${offenseStarters}/11 titulares ofensivos${offenseStarters > 11 ? ` — rebaixe ${offenseStarters - 11} jogador(es)` : ''}`,
      destino: 'elenco', acao: 'Gerenciar titulares',
    },
    {
      id: 'def-starters', label: 'Até 11 titulares na defesa', ok: defenseStarters <= 11,
      detalhe: `${defenseStarters}/11 titulares defensivos${defenseStarters > 11 ? ` — rebaixe ${defenseStarters - 11} jogador(es)` : ''}`,
      destino: 'elenco', acao: 'Gerenciar titulares',
    },
    {
      id: 'k-starter', label: 'Um kicker titular', ok: kStarters === 1,
      detalhe: kStarters === 1 ? 'definido' : `${kStarters ? `${kStarters} marcados` : 'nenhum marcado'} — marque exatamente um K como TIT`,
      destino: 'elenco', acao: 'Definir K titular',
    },
    {
      id: 'p-starter', label: 'Um punter titular', ok: pStarters === 1,
      detalhe: pStarters === 1 ? 'definido' : `${pStarters ? `${pStarters} marcados` : 'nenhum marcado'} — marque exatamente um P como TIT`,
      destino: 'elenco', acao: 'Definir P titular',
    },
    {
      id: 'roster', label: 'Elenco ativo com exatamente 53', ok: ativos === 53,
      detalhe: ativos > 53 ? `${ativos - 53} acima do limite — corte ${ativos - 53} jogador(es)`
        : ativos < 53 ? `${53 - ativos} abaixo — contrate ${53 - ativos} free agent(s)` : `${ativos}/53 jogadores`,
      destino: 'elenco', acao: 'Gerenciar Roster',
    },
    {
      id: 'cap', label: 'Folha salarial dentro do teto', ok: cap <= s.settings.cap,
      detalhe: cap > s.settings.cap
        ? `estourado em ${fmtM(Math.round((cap - s.settings.cap) * 10) / 10)} — reestruture ou corte`
        : `espaço livre de ${fmtM(espaco)}`,
      destino: 'negociacoes', acao: 'Reestruturar Contratos',
    },
    {
      id: 'qb', label: 'Ao menos 2 QBs', ok: nQB >= 2,
      detalhe: nQB < 2 ? `apenas ${nQB}/2 — contrate ${2 - nQB} QB(s)` : `${nQB}/2 — titular e reserva garantidos`,
      destino: 'mercado', acao: 'Contratar QB',
    },
    {
      id: 'k', label: 'Ao menos 1 Kicker', ok: nK >= 1,
      detalhe: nK < 1 ? 'nenhum K — contrate 1 Kicker' : `${nK}/1 — field goals garantidos`,
      destino: 'mercado', acao: 'Contratar K',
    },
    {
      id: 'p', label: 'Ao menos 1 Punter', ok: nP >= 1,
      detalhe: nP < 1 ? 'nenhum P — contrate 1 Punter' : `${nP}/1 — punts garantidos`,
      destino: 'mercado', acao: 'Contratar P',
    },
    {
      id: 'ps', label: 'Practice Squad até 10', ok: ps <= 10,
      detalhe: ps > 10 ? `${ps - 10} acima do limite — corte ${ps - 10}` : `${ps}/10 jogadores`,
      destino: 'elenco', acao: 'Gerenciar PS',
    },
  ].map(r => ({ ...r, detalhe: arrumar(r.detalhe) }) as RosterRule);
}

export function validateRoster(s: GameState): RosterCheck {
  const rules = validateRosterDetailed(s);
  const erros = rules.filter(r => !r.ok).map(r => `${r.label}: ${r.detalhe}.`);
  return { ok: erros.length === 0, erros };
}

/** Abaixo disso o time teria que contratar de novo logo em seguida. */
const MIN_APOS_CORTE = 46;
const estrelaParaAdiar = (s: GameState, teamId: string, minimo: number) => playersOf(s, teamId).filter(p => p.status !== 'PS' && p.status !== 'IR' && p.contract && !p.contract.restructured && capHitOf(p) >= s.settings.cap * minimo && p.idade <= 31)
    .sort((a, b) => capHitOf(b) - capHitOf(a))[0];
/** Quanto o time da IA ganha de teto se adiar o salário da maior estrela. */
export const folgaPossivel = (s: GameState, teamId: string, minimo = 0.04): number => { const e = estrelaParaAdiar(s, teamId, minimo); return e ? restructureSaving(e, 2) : 0; };
/** Antes de cortar, a IA reestrutura uma estrela com 2 void years (como os times reais fazem). */
export function reestruturarEstrela(s: GameState, teamId: string, minimo = 0.06): Player | null {
  const estrela = estrelaParaAdiar(s, teamId, minimo);
  if (!estrela || restructureSaving(estrela, 2) < 1.5) return null;
  const r = restructureContract(estrela, 2); if (!r.ok) return null;
  addEvento(estrela, s.settings.temporada, `Contrato reestruturado (2 void years) · libera ${fmtM(r.saved ?? 0)}`);
  return estrela;
}
export function enforceCapCompliance(s: GameState, teamId: string): Player[] {
  const cortados: Player[] = [];
  let guard = 0;
  while (capUsed(s, teamId) > s.settings.cap && guard++ < 80) {
    const roster = playersOf(s, teamId);
    const canCut = (p: Player) => capHitOf(p) - deadCapIfCut(p) > 0;
    const ps = roster.filter(p => p.status === 'PS' && canCut(p)).sort((a, b) => a.ovr - b.ovr);
    // quem acabou de assinar só sai em último caso (a IA não assina e corta o mesmo jogador)
    const res = roster.filter(p => p.status === 'RES' && !p.tag && canCut(p)).sort((a, b) => Number(assinouAgora(s, a)) - Number(assinouAgora(s, b)) || a.ovr - b.ovr);
    const tit = roster.filter(p => p.status === 'TIT' && !p.tag && canCut(p)).sort((a, b) => a.ovr - b.ovr);
    const ativos = roster.filter(p => (p.status !== 'PS' && p.status !== 'IR')).length;
    // reserva barato quase não libera teto: se cortar os que sobram não resolve, a conta é de um contrato caro
    const falta = capUsed(s, teamId) - s.settings.cap, ganho = (p: Player) => capHitOf(p) - deadCapIfCut(p), sobram = Math.max(0, ativos - MIN_APOS_CORTE);
    const bastam = res.slice(0, sobram).reduce((a, p) => a + ganho(p), 0) >= falta;
    if (!ps.length && !bastam && teamId !== s.userTeam && reestruturarEstrela(s, teamId)) continue;
    const caros = [...res, ...tit].filter(p => ganho(p) > 1.5 && !assinouAgora(s, p) && roster.filter(q => q.pos === p.pos && q.status !== 'PS' && q.status !== 'IR').length > POS_MIN[p.pos]);
    const caro = caros.filter(p => ganho(p) >= falta).sort((a, b) => a.ovr - b.ovr)[0] ?? caros.sort((a, b) => ganho(b) - ganho(a))[0];
    if (!ps.length && !bastam && (!caro || ganho(caro) < falta) && teamId !== s.userTeam && (trocarPorEspaco(s, teamId, falta, POS_MIN) || (!caro && reestruturarEstrela(s, teamId, 0.015)))) continue;
    const alvo = ps[0] ?? (bastam ? res[0] : caro) ?? (sobram ? res[0] ?? tit[0] : undefined)
      // último recurso da IA: corte pós-1º de junho, com o custo dividido em dois anos
      ?? (teamId !== s.userTeam ? [...res, ...tit].map(p => ({ p, g: capHitOf(p) - junhoSplit(p).agora })).filter(x => x.g > 1.5 && roster.filter(q => q.pos === x.p.pos && q.status !== 'PS' && q.status !== 'IR').length > POS_MIN[x.p.pos]).sort((a, b) => b.g - a.g)[0]?.p : undefined);
    if (!alvo) break;
    const team = teamById(s, teamId), custo = deadCapIfCut(alvo), junho = ganho(alvo) <= 1.5 && alvo !== ps[0] && !(bastam && alvo === res[0]) && teamId !== s.userTeam ? junhoSplit(alvo) : null;
    team.deadCap = Math.round(((team.deadCap ?? 0) + (junho ? junho.agora : custo)) * 10) / 10;
    if (junho) team.deadCapProx = Math.round(((team.deadCapProx ?? 0) + junho.prox) * 10) / 10;
    s.players = s.players.filter(x => x.id !== alvo.id);
    addEvento(alvo, s.settings.temporada, `Dispensado por ${teamById(s, teamId).sigla} (teto salarial)`);
    alvo.teamId = null; alvo.status = 'RES'; alvo.origem = teamId;
    s.faPool.push(alvo); aoDispensar(s, alvo, alvo.origem!);
    cortados.push(alvo);
  }
  return cortados;
}
export function enforceAllCompliance(s: GameState) {
  for (const t of s.teams) enforceCapCompliance(s, t.id);
}

/* ---------- elenco mínimo (IA e auto-fix) ---------- */
/** Mínimo por posição no elenco ativo: titulares + 1 reserva (K e P: 1). */
const POS_MIN: Record<Pos, number> = { QB: 2, RB: 2, WR: 4, TE: 2, OL: 7, DL: 6, LB: 4, CB: 4, S: 3, K: 1, P: 1 };

/** Quem sobra no mercado depois da free agency aceita bem menos do que pedia. */
/**
 * Durante a temporada, times da IA com titular fora por várias semanas
 * buscam no mercado alguém melhor que o reserva da posição.
 */
export function aiInSeasonSignings(s: GameState, rng: Rng): string[] {
  const feitas: string[] = [];
  for (const t of s.teams) {
    if (t.id === s.userTeam || !s.faPool.length) continue;
    const elenco = playersOf(s, t.id);
    // com um só RB inteiro o time contrata qualquer um: ninguém aguenta todas as corridas do ano
    const rbs = elenco.filter(p => p.pos === 'RB' && p.status !== 'PS'), curto = rbs.filter(p => p.status !== 'IR' && p.lesao === 0).length < 2 ? rbs.filter(p => p.lesao >= 2).sort((a, b) => b.ovr - a.ovr)[0] : undefined;
    if (!curto && !rng.chance(0.5)) continue;
    const fora = curto ?? elenco.filter(p => p.status === 'TIT' && p.lesao >= 3).sort((a, b) => b.ovr - a.ovr)[0];
    if (!fora) continue;
    const reserva = elenco.filter(p => p.pos === fora.pos && p.status === 'RES' && p.lesao === 0).sort((a, b) => b.ovr - a.ovr)[0];
    const space = s.settings.cap - capUsed(s, t.id);
    const alvo = s.faPool.filter(f => f.pos === fora.pos && !f.lesao && f.idade <= 35 && lateSigningSalary(f) <= space && (!!curto || f.ovr >= (reserva?.ovr ?? 0) + 3))
      .sort((a, b) => b.ovr - a.ovr)[0];
    if (!alvo) continue;
    const ativos = elenco.filter(p => (p.status !== 'PS' && p.status !== 'IR'));
    if (ativos.length >= 53) {
      const corte = ativos.filter(p => p.status === 'RES' && !p.tag && p.pos !== fora.pos && p.lesao === 0
        && ativos.filter(q => q.pos === p.pos).length > POS_MIN[p.pos]
        && lateSigningSalary(alvo) + deadCapIfCut(p) - capHitOf(p) <= space)   // a multa também ocupa teto
        .sort((a, b) => a.ovr - b.ovr)[0];
      if (!corte) continue;
      t.deadCap = Math.round(((t.deadCap ?? 0) + deadCapIfCut(corte)) * 10) / 10;
      s.players = s.players.filter(x => x.id !== corte.id);
      corte.teamId = null; corte.status = 'RES'; corte.origem = t.id;
      s.faPool.push(corte); aoDispensar(s, corte, corte.origem!);
    }
    signLate(s, alvo, t.id);
    const txt = `${t.sigla} contrata ${alvo.nome} (${alvo.pos}, OVR ${alvo.ovr}) para cobrir a lesão de ${fora.nome}.`;
    feitas.push(txt);
    if (alvo.ovr >= 85 || interessa(s, [t.id])) pushNews(s, 'CONTRATAÇÃO', txt);
  }
  return feitas;
}

export const lateSigningSalary = (f: Player) => Math.max(0.9, Math.round(f.salario * 0.5 * 10) / 10);

function signLate(s: GameState, f: Player, teamId: string) {
  s.faPool = s.faPool.filter(x => x.id !== f.id);
  f.teamId = teamId; f.status = 'RES'; f.contrato = 1; f.origem = undefined; f.rfa = false;
  f.salario = lateSigningSalary(f); f.contract = undefined;
  addEvento(f, s.settings.temporada, `Assina com ${teamById(s, teamId).sigla} · ${fmtM(f.salario)} por 1 ano`);
  s.players.push(f);
}

/**
 * Deixa o elenco ativo com exatamente 53 respeitando os mínimos por posição.
 * Se o mercado não tem ninguém na posição (comum com K e P), contrata um reposição de salário mínimo.
 * Devolve o que foi feito, para o auto-fix explicar ao usuário.
 */
export function fillRoster(s: GameState, teamId: string, rng: Rng, opts: { setStarters?: boolean } = {}): string[] {
  const feitas: string[] = [];
  const ativos = () => playersOf(s, teamId).filter(p => (p.status !== 'PS' && p.status !== 'IR'));
  const space = () => s.settings.cap - capUsed(s, teamId);
  const cortados = new Set<string>();   // quem foi cortado aqui não volta pelo salário de fim de mercado
  const assinados = new Set<string>();  // quem chegou agora não é cortado logo em seguida
  // guarda o mínimo para as vagas que ainda faltam: não gasta tudo numa estrela e depois corta
  const reserva = () => 0.9 * Math.max(0, 53 - ativos().length - 1);
  const melhorFA = (pos?: Pos) => s.faPool
    .filter(f => (!pos || f.pos === pos) && !f.lesao && !cortados.has(f.id) && lateSigningSalary(f) <= space() - reserva())
    .sort((a, b) => b.ovr - a.ovr)[0];

  // sem espaço: corta quem libera cap de verdade com o pior custo-benefício (reservas primeiro)
  const abreEspaco = (): boolean => {
    const estrela = teamId !== s.userTeam && reestruturarEstrela(s, teamId);
    if (estrela) { feitas.push(`reestruturação de ${estrela.nome}`); return true; }
    const candidatos = ativos().filter(p => !p.tag && !assinados.has(p.id) && (teamId === s.userTeam || !assinouAgora(s, p)) && capHitOf(p) - deadCapIfCut(p) >= 1.5
      && ativos().filter(q => q.pos === p.pos).length > POS_MIN[p.pos]);
    const ordem = (l: Player[]) => l.sort((a, b) => capHitOf(b) / b.ovr - capHitOf(a) / a.ovr)[0];
    const caro = ordem(candidatos.filter(p => p.status === 'RES')) ?? ordem(candidatos.filter(p => p.pos !== 'QB'));
    if (!caro) return false;
    const team = teamById(s, teamId);
    team.deadCap = Math.round(((team.deadCap ?? 0) + deadCapIfCut(caro)) * 10) / 10;
    s.players = s.players.filter(x => x.id !== caro.id);
    addEvento(caro, s.settings.temporada, `Dispensado por ${teamById(s, teamId).sigla} (teto salarial)`);
    caro.teamId = null; caro.status = 'RES'; caro.origem = teamId;
    s.faPool.push(caro); cortados.add(caro.id);
    feitas.push(`corte de ${caro.nome} para abrir espaço no teto`);
    return true;
  };

  // 1) mínimos por posição
  for (const pos of Object.keys(POS_MIN) as Pos[]) {
    let guard = 0;
    while (ativos().filter(p => p.pos === pos).length < POS_MIN[pos] && guard++ < 8) {
      // promove do practice squad antes de ir ao mercado
      const ps = playersOf(s, teamId).filter(p => p.status === 'PS' && p.pos === pos).sort((a, b) => b.ovr - a.ovr)[0];
      if (ps && ativos().length < 53) { ps.status = 'RES'; feitas.push(`${pos} promovido do PS (${ps.nome})`); continue; }
      let f = melhorFA(pos) ?? (space() >= 0.9 ? replacementPlayer(pos, rng) : undefined);
      if (!f && abreEspaco()) f = melhorFA(pos) ?? (space() >= 0.9 ? replacementPlayer(pos, rng) : undefined);
      // posição obrigatória: um substituto de salário mínimo entra mesmo com o teto estourado
      if (!f && (pos === 'K' || pos === 'P' || pos === 'QB')) f = replacementPlayer(pos, rng);
      if (!f) break;
      if (!s.faPool.includes(f)) s.faPool.push(f);
      signLate(s, f, teamId); assinados.add(f.id);
      feitas.push(`${pos} contratado (${f.nome})`);
    }
  }
  // 2) corta o excesso acima de 53 sem quebrar os mínimos
  let guard = 0;
  while (ativos().length > 53 && guard++ < 30) {
    const excesso = ativos().filter(p => !p.tag && ativos().filter(q => q.pos === p.pos).length > POS_MIN[p.pos])
      .sort((a, b) => (Number(assinados.has(a.id) || assinouAgora(s, a)) - Number(assinados.has(b.id) || assinouAgora(s, b))) || a.ovr - b.ovr);
    // o mais fraco cuja multa cabe no teto; quem vai para o practice squad não paga multa
    const livre = Math.max(0, space()), sobra = excesso.find(p => p.idade <= 25 || deadCapIfCut(p) - capHitOf(p) <= livre) ?? excesso[0];
    if (!sobra) break;
    const psCount = playersOf(s, teamId).filter(p => p.status === 'PS').length;
    if (psCount < PS_MAX && sobra.idade <= 25) { sobra.status = 'PS'; continue; }
    const team = teamById(s, teamId);
    team.deadCap = Math.round(((team.deadCap ?? 0) + deadCapIfCut(sobra)) * 10) / 10;
    s.players = s.players.filter(x => x.id !== sobra.id);
    addEvento(sobra, s.settings.temporada, `Dispensado por ${teamById(s, teamId).sigla}`);
    sobra.teamId = null; sobra.status = 'RES'; sobra.origem = teamId;
    s.faPool.push(sobra); aoDispensar(s, sobra, sobra.origem!);
    feitas.push(`corte de ${sobra.nome}`);
  }
  // 3) completa até 53 com o melhor que cabe no teto
  guard = 0;
  while (ativos().length < 53 && guard++ < 60) {
    // abaixo de 46 o time nem entra em campo: completa com salário mínimo mesmo sem espaço
    if (space() < 0.9 && !abreEspaco() && ativos().length >= 46) break;
    const f = melhorFA() ?? (space() >= 0.9 || ativos().length < 46 ? replacementPlayer(rng.pick(['WR', 'OL', 'DL', 'CB', 'LB'] as Pos[]), rng) : undefined);
    if (!f) break;
    if (!s.faPool.includes(f)) s.faPool.push(f);
    signLate(s, f, teamId); assinados.add(f.id);
  }
  // 4) titulares: os melhores de cada posição
  if (opts.setStarters) {
    const lista = ativos();
    for (const p of lista) if (p.status === 'TIT') p.status = 'RES';
    for (const [pos, n] of Object.entries(startersFor(teamById(s, teamId).tactics)) as [Pos, number][])
      lista.filter(p => p.pos === pos && !p.holdout).sort((a, b) => b.ovr - a.ovr).slice(0, n).forEach(p => { p.status = 'TIT'; });
  }
  return feitas;
}

/**
 * O mercado só guarda quem ainda pode ser contratado: até 220 free agents,
 * os melhores por posição, com reserva de especialistas. Sem isso o save
 * crescia ~300 KB por temporada e estourava o limite do navegador.
 */
export function pruneFaPool(s: GameState, max = 220): void {
  const vivos = s.faPool.filter(f => f.idade <= 35);
  const keep = new Set<string>();
  const porPos: Partial<Record<Pos, number>> = { QB: 10, K: 8, P: 8 };
  for (const [pos, n] of Object.entries(porPos) as [Pos, number][])
    vivos.filter(f => f.pos === pos).sort((a, b) => b.ovr - a.ovr).slice(0, n).forEach(f => keep.add(f.id));
  for (const f of [...vivos].sort((a, b) => b.ovr - a.ovr)) {
    if (keep.size >= max) break;
    keep.add(f.id);
  }
  s.faPool = s.faPool.filter(f => keep.has(f.id));
}

export function autoFixRoster(s: GameState): { msg: string } {
  const feitas: string[] = [];
  const cortesCap = enforceCapCompliance(s, s.userTeam);
  if (cortesCap.length) feitas.push(`${cortesCap.length} corte(s) para caber no cap`);

  const ajustes = fillRoster(s, s.userTeam, new Rng(newSeed()));
  if (ajustes.length) feitas.push(...ajustes.slice(0, 6), ...(ajustes.length > 6 ? [`e mais ${ajustes.length - 6} ajuste(s)`] : []));

  // Um especialista em cada função de special teams precisa começar a temporada titular.
  for (const pos of ['K', 'P'] as const) {
    const especialistas = playersOf(s, s.userTeam).filter(p => p.pos === pos && (p.status !== 'PS' && p.status !== 'IR'))
      .sort((a, b) => b.ovr - a.ovr);
    const titular = especialistas[0];
    if (titular) {
      for (const jogador of especialistas) jogador.status = jogador === titular ? 'TIT' : 'RES';
      feitas.push(`${pos} titular definido (${titular.nome})`);
    }
  }

  feitas.push(`elenco ativo em ${playersOf(s, s.userTeam).filter(p => (p.status !== 'PS' && p.status !== 'IR')).length}/53`);

  // 3) corta excesso de Practice Squad
  const psJog = playersOf(s, s.userTeam).filter(p => p.status === 'PS').sort((a, b) => a.ovr - b.ovr);
  while (psJog.length > 10) {
    const c = psJog.shift()!;
    const team = teamById(s, s.userTeam);
    team.deadCap = Math.round(((team.deadCap ?? 0) + deadCapIfCut(c)) * 10) / 10;
    s.players = s.players.filter(x => x.id !== c.id);
    c.teamId = null; s.faPool.push(c);
    feitas.push('1 corte no Practice Squad');
  }
  return { msg: feitas.length ? `Elenco acertado: ${feitas.join(', ')}.` : 'Nada a ajustar: elenco e teto já estão em ordem.' };
}

/* ---------- contratação de olheiro (aumenta o budget de scouting) ---------- */
export * from './draft';
import { aiPickFor } from './draft';

/* ============================================================
 * 💰 SISTEMA DE INFLAÇÃO DA LIGA
 * ============================================================
 * tv_revenue_growth_rate: 3–8% ao ano (aleatório).
 * A cada fim de temporada:
 *   novo_cap = cap_antigo × (1 + crescimento_tv)
 *   salários pedidos (FA e renovações) escalam com o índice de inflação
 *   → times com pouco cap space sofrem para renovar estrelas.
 * ============================================================ */
export function newSeason(prev: GameState, buildWorld: (s: GameState, rng: Rng, ranks: RankMap) => { matches: Match[]; draftClass: Player[] }): GameState {
  const s = structuredClone(prev);
  const rng = new Rng(newSeed());
  evaluateHallOfFame(s);
  if (s.offLog) {
    const notas = offseasonGrades(s);
    pushNews(s, 'BOLETIM', `Boletim da offseason: ${notas.map(n => `${n.area} ${n.nota}`).join(' · ')}.`);
  }

  // ranks da temporada encerrada (para o calendário do ano seguinte)
  const st = standings(s);
  for (const t of s.teams) {
    const r = st.find(x => x.teamId === t.id);
    const ap = r && r.j > 0 ? clamp((r.v + r.e * 0.5) / r.j, 0, 1) : 0.5;
    t.histCampanha = [Math.round(ap * 100) / 100, ...(t.histCampanha ?? [])].slice(0, 3);
  }
  const ranks: RankMap = new Map();
  for (const conf of ['AFC', 'NFC'] as Conf[]) {
    for (let d = 0; d < 4; d++) {
      divisionTable(s, conf, d).forEach((r, i) => ranks.set(r.teamId, i + 1));
    }
  }

  /* ---- inflação: o cap cresce com a receita de TV ---- */
  const crescimento = s.settings.tvGrowth;                       // % projetado no ano anterior
  s.settings.cap = Math.round(s.settings.cap * (1 + crescimento / 100));
  s.settings.inflacao = Math.round(s.settings.inflacao * (1 + crescimento / 100) * 1000) / 1000;
  s.settings.tvDeal = Math.round(s.settings.tvDeal * (1 + crescimento / 100) * 100) / 100;
  const novaProjecao = Math.round(rng.f(3, 8) * 10) / 10;        // nova taxa p/ o próximo ano (3–8%)

  s.settings.temporada++;
  s.settings.fase = 'PRE';
  novaTemporadaDeTreino(s);
  agruparColetivas(s);
  novaTemporadaMoral(s);
  s.conflito = undefined; s.conflitosAno = []; s.conflitosFim = []; revisarMentorias(s); virarAnoTreinadores(s); esquecerMagoas(s);
  s.jaMentor = (s.jaMentor ?? []).filter(id => s.players.some(p => p.id === id));
  esfriarReporteres(s);
  if (s.capitaes) s.capitaes = { teamId: s.userTeam, ids: capitaes(s).map(p => p.id), un: s.capitaes.un };
  s.settings.semana = 1;

  // FAs também: senão quem assina na temporada seguinte chega com os números do ano anterior
  // (a carreira deles já foi somada no fim da temporada)
  for (const p of s.faPool) p.stats = zeroStats();
  curarTodos(s);   // inclui os estiramentos do minicamp
  for (const p of s.players) {
    p.stats = zeroStats(); p.tag = false;
    p.moral = moralDeInicio(p);
    if (p.teamId) p.anosNoTime = Math.min(10, p.anosNoTime + 1);  // +1 temporada de casa
  }
  for (const t of s.teams) {
    t.moral = 75;
    t.teamChurn = Math.max(0, t.teamChurn - 12);  // rotatividade esfria com o tempo
    recalcChemistry(s, t.id);                     // química se refaz com o elenco estável
  }
  s.teamSeasonStats = [];  // zera acumuladores de franquia para a nova temporada
  s.seasonStorylines = [];
  s.probowl = emptyProBowl(s.settings.temporada);  // nova votação do Pro Bowl

  const w = buildWorld(s, rng, ranks);
  s.matches = w.matches;
  s.draftClass = w.draftClass;
  // escala rookie acompanha a inflação do cap
  for (const p of s.draftClass) p.salario = Math.round(p.salario * s.settings.inflacao * 10) / 10;
  // salários dos FAs também sobem com a inflação (pedidos mais altos)
  for (const f of s.faPool) f.salario = Math.round(f.salario * s.settings.inflacao * 10) / 10;

  s.draftState = null;
  s.bracket = null;
  s.lastResult = null;
  s.weekResults = [];
  s.offPhase = undefined;
  s.staffMercado = undefined;
  s.faInicioTemporada = s.faPool.map(p => p.id);
  resetScouting(s);   // restaura o orçamento de scouting e zera relatórios

  // renova as escolhas de draft: cada franquia volta a deter as próprias picks
  s.pickOwners = s.pickOwnersFuturo ?? Array.from({ length: 7 }, () =>
    Array.from({ length: 32 }, (_, slot) => ({
      owner: s.teams[slot % s.teams.length].id,
      from: null,
    })));
  s.pickOwnersFuturo = undefined;  // as do ano seguinte nascem sob demanda, na primeira troca

  // completa elencos das IAs: 53 ativos, mínimos por posição (incluindo K e P) e titulares definidos
  // primeiro todos entram no teto, enquanto ainda há times com espaço para absorver contratos
  for (const t of s.teams) if (t.id !== s.userTeam) enforceCapCompliance(s, t.id);
  for (const t of s.teams) {
    if (t.id === s.userTeam) continue;
    fillRoster(s, t.id, rng, { setStarters: false });
    t.tactics = { ...t.tactics, ...bestFormations(s, t.id) };
    fillRoster(s, t.id, rng, { setStarters: true });
  }
  pruneFaPool(s);
  // compliance de cap
  for (const t of s.teams) {
    const cortados = enforceCapCompliance(s, t.id);
    if (cortados.length && t.id === s.userTeam) {
      const pior = [...cortados].sort((a, b) => b.ovr - a.ovr)[0];
      pushNews(s, 'CAP', `ALERTA: sua franquia iniciou acima do teto e cortou ${cortados.length} jogador(es), incluindo ${pior.nome} (${pior.pos}, OVR ${pior.ovr}).`);
    }
  }

  pushNews(s, 'ECONOMIA', `Acordo de TV rende $${s.settings.tvDeal.toFixed(1).replace('.', ',')}B/ano: salary cap sobe ${crescimento.toFixed(1).replace('.', ',')}% e vai a ${fmtM(s.settings.cap)}. Pedidos dos agentes livres já refletem a inflação. Projeção p/ ${s.settings.temporada + 1}: +${novaProjecao.toFixed(1).replace('.', ',')}%.`);
  pushNews(s, 'TEMPORADA', `Temporada ${s.settings.temporada} começa! Calendário oficial: 17 jogos em 18 semanas (semana 18 é 100% divisão).`);
  rollOwnerGoalsForNextSeason(s, rng);
  const userGoal = activeOwnerGoal(s, s.userTeam);
  if (userGoal) {
    const team = teamById(s, s.userTeam);
    pushNews(s, 'DIRETORIA', `Nova temporada, nova cobrança: ${donoDe(s, team).nome} (${team.sigla}) estabeleceu a meta "${userGoal.title}".`);
    notify(s, {
      category: 'front_office', sender: 'Diretoria', senderIcon: '🏢',
      subject: `Expectativa para ${s.settings.temporada}: ${userGoal.title}`,
      body: `${donoDe(s, team).nome}, ${donoDe(s, team).cargo} do ${team.cidade} ${team.nome}, definiu um novo objetivo para esta temporada: ${userGoal.description} A meta considera o momento atual da franquia e o resultado do último ano.`,
      priority: 'normal', dataPayload: { ownerGoal: userGoal },
    });
  }
  s.settings.tvGrowth = novaProjecao;
  // temporada nova começa com o depth chart montado; você só ajusta se quiser
  s.irRetornos = 0;
  if (s.depthAuto !== false) autoStartersF(s, s.userTeam);
  anoDoNome(s); visitaCasaBranca(s);
  abrirCamp(s); aiAjustarEstilos(s); holdoutsDeTag(s);
  s.waiverPedidos = [];
  for (const p of s.faPool) p.waiver = undefined;
  return s;
}

/* ================= renovações / free agency do usuário ================= */
export function marketValue(p: Player, inflacao = 1): number {
  return Math.max(0.6, Math.round(salaryCurve(p.ovr, mercadoDe(p), p.idade) * inflacao * (bonusPremio(p)?.mult ?? 1) * 10) / 10);
}

/** Focos de treinamento disponíveis no Centro de Treinamento. */
export const FOCUS_INFO: Record<Focus, { label: string; desc: string }> = {
  CORRIDA: { label: 'Jogo terrestre', desc: '+Corrida e +Bloqueio dos jovens' },
  PASSE: { label: 'Jogo aéreo', desc: '+Passe e +Recepção dos jovens' },
  DEFESA: { label: 'Defesa', desc: '+Tackle e +Velocidade dos jovens' },
  FISICO: { label: 'Condicionamento', desc: '+Resistência e +Velocidade para todos' },
};

export function canSign(s: GameState, p: Player): { ok: boolean; motivo: string } {
  if (p.waiver) return { ok: false, motivo: 'Em waivers nesta semana: faça um pedido e torça pela prioridade.' };
  const ativos = playersOf(s, s.userTeam).filter(x => (x.status !== 'PS' && x.status !== 'IR')).length;
  if (ativos >= 53) return { ok: false, motivo: 'Elenco ativo cheio (53).' };
  const usado = capUsed(s, s.userTeam);
  const custo = faInSeason(s) && !p.teamId ? playerExpectations(p, s.settings.inflacao, true).aav : p.salario;
  if (usado + custo > s.settings.cap)
    return { ok: false, motivo: `Sem espaço no cap: restam ${fmtM(Math.max(0, Math.round((s.settings.cap - usado) * 10) / 10))}.` };
  return { ok: true, motivo: '' };
}

/** Fase 1 da offseason: jogadores do usuário com contrato encerrado ainda podem renovar antes do mercado abrir. */
export const pendenteDoUsuario = (s: GameState, p: Player) =>
  s.settings.fase === 'OFF' && (s.offPhase ?? 1) === 1 && !p.teamId && p.origem === s.userTeam && p.contrato <= 0 && p.testaMercado !== s.settings.temporada;  // cortados não voltam por aqui
export const pendentesDoUsuario = (s: GameState) => s.faPool.filter(p => pendenteDoUsuario(s, p));

/** Franchise tag num jogador com contrato encerrado: 1 ano pela média dos top 5 da posição. Uma por offseason. */
export function tagPendingFA(s: GameState, playerId: string, transicao = false): { ok: boolean; msg: string } {
  const p = s.faPool.find(x => x.id === playerId);
  if (!p || !pendenteDoUsuario(s, p)) return { ok: false, msg: 'A franchise tag vale para seus jogadores com contrato encerrado, na fase de renovações.' };
  if (s.tagTemporada === s.settings.temporada) return { ok: false, msg: 'Você já usou a tag nesta offseason.' };
  const value = transicao ? valorTransicao(s, p) : valorTag(s, p);
  const seguida = tagSeguida(s, p);
  const usado = capUsed(s, s.userTeam);
  if (usado + value > s.settings.cap) return { ok: false, msg: `Sem espaço no cap para a tag (${fmtM(value)}). Restam ${fmtM(Math.max(0, Math.round((s.settings.cap - usado) * 10) / 10))}.` };
  s.faPool = s.faPool.filter(x => x.id !== p.id);
  p.teamId = s.userTeam; p.status = 'RES'; p.origem = undefined; p.rfa = false;
  p.contrato = 1; p.salario = value; p.contract = makeTagContract(value); p.tag = false; p.holdout = false;
  s.players.push(p);
  s.tagTemporada = s.settings.temporada;
  if (transicao) {
    p.transicaoAno = s.settings.temporada;
    logOff(s, 'renovados', p);
    pushNews(s, 'TAG DE TRANSIÇÃO', `${p.nome} recebe a tag de transição: ${fmtM(value)} por 1 ano. Outros times podem oferecer contrato; ${teamById(s, s.userTeam).sigla} tem o direito de igualar.`);
    addEvento(p, s.settings.temporada, `Tag de transição · ${fmtM(value)}`);
    return { ok: true, msg: `🏷 ${p.nome} recebe a tag de transição (${fmtM(value)}). Se alguém fizer uma offer sheet na Free Agency, você decide se iguala.` };
  }
  registrarTag(s, p);
  logOff(s, 'renovados', p);
  pushNews(s, 'FRANCHISE TAG', `${p.nome} recebe a franchise tag: 1 ano garantido por ${fmtM(value)} (${seguida ? '120% do salário anterior, 2ª tag seguida' : `média dos top 5 de ${p.pos}`}).`);
  addEvento(p, s.settings.temporada, `Franchise tag · ${fmtM(value)}`);
  return { ok: true, msg: `🏷 ${p.nome} fica mais um ano com a franchise tag (${fmtM(value)}).` };
}

/** Na virada para a Free Agency, os times da IA renovam parte dos próprios jogadores. */
/** Folha comprometida para os anos seguintes, com o contrato novo no lugar do atual: o GM não renova todo mundo de olho só neste ano. */
export function cabeNoFuturo(s: GameState, teamId: string, hits: number[], sai?: Player): boolean {
  const cresce = 1 + s.settings.tvGrowth / 100, elenco = playersOf(s, teamId).filter(p => p !== sai);
  return [0.92, 0.85, 0.8].every((limite, i) => {
    const novo = hits[i + 1] ?? 0; if (!novo) return true;
    const preso = elenco.reduce((a, p) => a + (p.contract?.capHits[i + 1] ?? 0), 0) + (i ? 0 : teamById(s, teamId).deadCapProx ?? 0);
    return preso + novo <= s.settings.cap * cresce ** (i + 1) * limite;
  });
}
/** Projeção do contrato que a IA assinaria com esse jogador. */
const hitsDaIA = (p: Player, base: number, years: number) => makeContract({ years, base, bonus: Math.round(base * years * 0.08 * 10) / 10, structure: structPorIdade(p.idade) }).capHits;

function aiReSignOwn(s: GameState, rng: Rng): number {
  let n = 0;
  for (const f of [...s.faPool]) {
    if (!f.origem || f.origem === s.userTeam || f.teamId) continue;
    const t = s.teams.find(x => x.id === f.origem);
    if (!t) continue;
    const folga = (s.settings.cap - capUsed(s, t.id)) / s.settings.cap;
    const chance = (f.ovr >= 80 ? 0.7 : f.ovr >= 72 ? 0.5 : f.idade <= 25 ? 0.35 : 0.15) + (folga > 0.15 ? 0.2 : 0);
    if (!rng.chance(chance)) continue;
    const exp = calcExpectations(f, s.settings.inflacao);
    const ativos = playersOf(s, t.id).filter(p => (p.status !== 'PS' && p.status !== 'IR')).length;
    if (ativos >= 53 || capUsed(s, t.id) + exp.aav > s.settings.cap || !cabeNoFuturo(s, t.id, hitsDaIA(f, exp.aav, exp.anos))) continue;
    assina(s, f, t.id, exp.aav, exp.anos);
    n++;
  }
  return n;
}

/** Free Agency: passo 2 da offseason e a temporada inteira (contratos curtos). */
/** Mercado aberto: na temporada, na fase 2 da offseason e de novo depois do draft (UDFAs e cortes de junho). */
export const faOpen = (s: GameState) => s.settings.fase !== 'OFF' || s.offPhase === 2 || s.offPhase === 4;
export const faInSeason = (s: GameState) => s.settings.fase !== 'OFF';
export const FA_MAX_ANOS_TEMPORADA = 2;

export function signFA(s: GameState, playerId: string): { ok: boolean; msg: string } {
  if (!faOpen(s)) return { ok: false, msg: 'A Free Agency abre após a fase de renovações.' };
  const p = s.faPool.find(x => x.id === playerId);
  if (!p) return { ok: false, msg: 'Jogador indisponível.' };
  const chk = canSign(s, p);
  if (!chk.ok) return { ok: false, msg: chk.motivo };
  const capBefore = s.settings.cap - capUsed(s, s.userTeam);
  s.faPool = s.faPool.filter(x => x.id !== playerId);
  p.teamId = s.userTeam; p.status = 'RES'; p.contrato = Math.max(1, p.contrato); p.origem = undefined;
  p.anosNoTime = 0;              // acabou de chegar — sem entrosamento ainda
  p.moral = clamp(p.moral + 12, 25, 95);
  s.players.push(p);
  addChurn(s, s.userTeam, 8);    // contratação mexe com a química do vestiário
  const reputation = adjustReputation(s, s.userTeam, p.ovr >= 85 ? 2 : p.ovr >= 75 ? 1 : 0);
  const capAfter = s.settings.cap - capUsed(s, s.userTeam);
  const t = teamById(s, s.userTeam);
  pushNews(s, 'CONTRATAÇÃO', `${t.cidade} ${t.nome} contrata ${p.nome} (${p.pos}, OVR ${p.ovr}) por ${fmtM(p.salario)}/ano. Cap livre: ${fmtM(capBefore)} → ${fmtM(capAfter)}; reputação: ${reputation.before} → ${reputation.after}.`);
  sendFreeAgentMessage(s, p.nome, p.pos, p.ovr, p.salario);
  return { ok: true, msg: `${p.nome} contratado!` };
}

export function releasePlayer(s: GameState, playerId: string): { ok: boolean; msg: string } {
  const p = s.players.find(x => x.id === playerId);
  if (!p || p.teamId !== s.userTeam) return { ok: false, msg: 'Jogador inválido.' };
  if (p.tag) return { ok: false, msg: 'Jogador com franchise tag não pode ser dispensado.' };
  const capBefore = s.settings.cap - capUsed(s, s.userTeam);
  const deadCap = deadCapIfCut(p);
  const team = teamById(s, s.userTeam);
  team.deadCap = Math.round(((team.deadCap ?? 0) + deadCap) * 10) / 10;
  const importantStarter = p.status === 'TIT' && p.ovr >= 80;
  s.players = s.players.filter(x => x.id !== playerId);
  if (importantStarter || p.moral < 50) guardarMagoa(s, p, 'dispensado');
  addEvento(p, s.settings.temporada, `Dispensado por ${teamById(s, s.userTeam).sigla}`);
  p.teamId = null; p.status = 'RES'; p.origem = s.userTeam;
  s.faPool.push(p); aoDispensar(s, p, s.userTeam);
  addChurn(s, s.userTeam, 6);    // corte abala o vestiário
  const reputation = importantStarter ? adjustReputation(s, s.userTeam, -2) : { before: team.reputacao, after: team.reputacao };
  const capAfter = s.settings.cap - capUsed(s, s.userTeam);
  const msg = `${p.nome} dispensado — dead cap ${fmtM(deadCap)}, cap livre ${fmtM(capBefore)} → ${fmtM(capAfter)}${importantStarter ? `, reputação ${reputation.before} → ${reputation.after}` : ''}.`;
  pushNews(s, 'DISPENSA', msg);
  return { ok: true, msg };
}

/** Contrata um free agent mediante oferta estruturada (Free Agency). */
export function signFAWithOffer(s: GameState, p: Player, offer: ContractOffer, forcar = false): { ok: boolean; msg: string; mudou?: boolean } {
  const renovacao = pendenteDoUsuario(s, p);
  if (!faOpen(s) && !renovacao) return { ok: false, msg: 'A Free Agency abre após a fase de renovações.' };
  const chk = canSign(s, p);
  if (!chk.ok) return { ok: false, msg: chk.motivo };
  const emTemporada = faInSeason(s);
  if (offer.years < 1 || offer.years > 5) return { ok: false, msg: 'Contratos têm de 1 a 5 anos.' };
  if (emTemporada && offer.years > FA_MAX_ANOS_TEMPORADA) return { ok: false, msg: `Durante a temporada, contratos de free agents vão até ${FA_MAX_ANOS_TEMPORADA} anos.` };
  if (offer.base <= 0) return { ok: false, msg: 'Salário-base precisa ser positivo.' };

  const usado = capUsed(s, s.userTeam);
  const novoHit = makeContract(offer).capHits[0];
  if (usado + novoHit > s.settings.cap) {
    return { ok: false, msg: `Cap insuficiente: a oferta pesa ${fmtM(novoHit)} no ano 1 e restam ${fmtM(Math.max(0, Math.round((s.settings.cap - usado) * 10) / 10))}.` };
  }

  const team = teamById(s, s.userTeam);
  const extraRenov = lealdadeDe(p) + bonusPalavra(s, p.id), vontade = boaVontade(s);   // lealdade ao clube e o peso da sua palavra
  const nota = (o: ContractOffer) => clamp(playerHappiness(p, o, s.settings.inflacao, team.reputacao, emTemporada).value + (renovacao ? extraRenov : 0) + vontade, 0, 100);
  const hap = { value: nota(offer) };
  if (!forcar && jaRecusou(s, p, offer, nota)) return { ok: false, msg: msgRepetida(p.nome) };
  const aceita = forcar || aceitaFirme(s, p.id, hap.value);
  const exp = emTemporada ? { ...playerExpectations(p, s.settings.inflacao, true), structure: 'BALANCED' as const } : calcExpectations(p, s.settings.inflacao);

  if (!aceita && !(!renovacao && !emTemporada && s.offPhase === 2 && p.ovr >= FA_LEILAO_OVR && !p.rfa && hap.value >= 35)) {
    const sug = suggestBase(p, offer, s.settings.inflacao, team.reputacao, emTemporada, vontade, FECHA_COM);
    anotarRecusa(s, p, offer);
    const motivos = motivosRecusa(s, p, offer, renovacao ? 'renovacao' : 'mercado');
    anotarNegociacao(s, p, offer, hap.value, 'recusou', motivos);
    if (renovacao) {
      const contra = suggestBase(p, offer, s.settings.inflacao, team.reputacao, false, extraRenov + vontade, FECHA_COM) ?? exp.aav * 1.15;
      return registrarRecusa(s, p, { years: exp.anos, base: Math.round(contra * 10) / 10, bonus: offer.bonus, structure: exp.structure }, hap.value, motivos);
    }
    return { ok: false, mudou: true, msg: `${p.nome} recusou (${hap.value}%)${motivos.length ? `. Pesou: ${motivos.join('; ')}` : ''}. O agente quer ${fmtM(exp.aav)}/ano por ${exp.anos} ano(s), ${STRUCT_LABEL[exp.structure].toLowerCase()}.${sug ? ` Sugestão: ${fmtM(sug)}/ano por ${emTemporada ? offer.years : exp.anos} ano(s) fecha.` : ' Hoje só dinheiro não o convence.'}` };
  }

  // estrelas na abertura da free agency: a proposta entra no leilão contra outros times
  if (!renovacao && !emTemporada && s.offPhase === 2 && p.ovr >= FA_LEILAO_OVR && !p.rfa) {
    anotarNegociacao(s, p, offer, hap.value, 'disputa');
    return registrarProposta(s, p, offer, hap.value);
  }
  return efetivarFA(s, p, offer, hap.value);
}

/** Aplica a assinatura do free agent com o usuário (já aceita). */
export function efetivarFA(s: GameState, p: Player, offer: ContractOffer, hapValue: number): { ok: boolean; msg: string } {
  const renovacao = pendenteDoUsuario(s, p);
  const team = teamById(s, s.userTeam);
  const hap = { value: hapValue };
  const usado = capUsed(s, s.userTeam);
  const capBefore = s.settings.cap - usado;
  anotarNegociacao(s, p, offer, hapValue, 'aceitou');
  s.faPool = s.faPool.filter(x => x.id !== p.id);
  if (!renovacao) registrarAssinatura(s, p, s.userTeam, offer.base + offer.bonus / Math.max(1, offer.years), offer.years);
  if (!renovacao && p.origem && p.origem !== s.userTeam && p.ovr >= 65 && !p.rfa && s.settings.fase === 'OFF') (s.faMov ??= []).push({ de: p.origem, para: s.userTeam, ovr: p.ovr, nome: p.nome });
  p.teamId = s.userTeam; p.status = 'RES'; p.origem = undefined;
  p.contract = makeContract(offer);
  p.incentivo = offer.incentivo?.valor ? { ...offer.incentivo, anos: offer.years } : undefined;
  p.contrato = offer.years;
  p.salario = offer.base;
  encerrarImpasse(s, p, renovacao ? 'renovou' : `assinou com ${teamById(s, s.userTeam).sigla}`); p.holdout = false; p.atrito = undefined; p.multaPerdoada = undefined; p.recusou = undefined;
  p.rfa = false;
  if (!renovacao) p.anosNoTime = 0;
  addEvento(p, s.settings.temporada, `${renovacao ? 'Renova com' : 'Assina com'} ${teamById(s, s.userTeam).sigla} · ${fmtM(offer.base)}/ano por ${offer.years} ano${offer.years > 1 ? 's' : ''}`);
  p.moral = clamp(p.moral + 12, 25, 95);
  if (renovacao) anotarMoral(s, p, 12, 'renovou o contrato');
  s.players.push(p);
  if (renovacao) {
    logOff(s, 'renovados', p);
    pushNews(s, 'RENOVAÇÃO', `${p.nome} (${p.pos}, OVR ${p.ovr}) renova com ${team.cidade} ${team.nome}: ${offer.years} ano(s), ${fmtM(offer.base)}/ano.`);
    sendContractMessage(s, p.nome, p.pos, offer.years, offer.base);
    return { ok: true, msg: `✍️ ${p.nome} renovou! (${hap.value}%)` };
  }
  logOff(s, 'contratados', p);
  addChurn(s, s.userTeam, 8);
  const reputation = adjustReputation(s, s.userTeam, p.ovr >= 85 ? 2 : p.ovr >= 75 ? 1 : 0);
  const capAfter = s.settings.cap - capUsed(s, s.userTeam);
  pushNews(s, 'CONTRATAÇÃO', `${team.cidade} ${team.nome} contrata ${p.nome} (${p.pos}, OVR ${p.ovr}): ${offer.years} ano(s), ${fmtM(offer.base)}/ano, ${STRUCT_LABEL[offer.structure].toLowerCase()}${offer.bonus > 0 ? `, ${fmtM(offer.bonus)} de luvas` : ''} (felicidade ${hap.value}%). Cap livre: ${fmtM(capBefore)} → ${fmtM(capAfter)}; reputação: ${reputation.before} → ${reputation.after}.`);
  sendContractMessage(s, p.nome, p.pos, offer.years, offer.base);
  return { ok: true, msg: `✍️ ${p.nome} contratado! (${hap.value}%)` };
}

/** Renovação de contrato da comissão técnica. */
export function renewStaff(s: GameState, staffId: string, offer: ContractOffer): { ok: boolean; msg: string } {
  if (s.settings.fase === 'OFF' && (s.offPhase ?? 1) !== 1)
    return { ok: false, msg: 'A fase de renovações já foi encerrada.' };
  const st = s.staff.find(x => x.id === staffId && x.teamId === s.userTeam);
  if (!st) return { ok: false, msg: 'Profissional inválido.' };
  if (st.contrato > 2) return { ok: false, msg: 'Renovação antecipada vale para contratos com ≤2 anos restantes.' };
  const t = teamById(s, s.userTeam);
  if (t.dinheiro < offer.bonus) return { ok: false, msg: `Caixa insuficiente para o bônus (tem ${fmtM(t.dinheiro)}).` };
  const hap = staffHappiness(st, offer);
  if (!aceitaFirme(s, st.id, hap.value))
    return { ok: false, msg: `Recusada! ${st.nome} pede ~${fmtM(staffExpectations(st).aav)}/ano. Felicidade: ${hap.value}%. Só uma oferta melhor muda a resposta.` };
  t.dinheiro = Math.round((t.dinheiro - offer.bonus) * 10) / 10;
  st.salario = offer.base; st.bonus = offer.bonus; st.contrato = offer.years;
  pushNews(s, 'COMISSÃO', `${st.nome} (${st.funcao}) renova: ${offer.years} ano(s), ${fmtM(offer.base)}/ano.`);
  return { ok: true, msg: `✍️ ${st.nome} renovou!` };
}

/* ================= 💼 negociações (sistema de contratos) ================= */

/**
 * Apresenta uma oferta estruturada ao jogador e resolve com a fórmula de
 * happiness (±10 de personalidade). Vale para renovação e extensão antecipada.
 */
export function negotiateContract(
  s: GameState, playerId: string, o: ContractOffer, forcar = false,
): { ok: boolean; msg: string; aceita?: boolean; hap?: number } {
  // vale a offseason inteira: a fase 1 só limita quem já ficou sem contrato
  const p = s.players.find(x => x.id === playerId);
  if (!p || p.teamId !== s.userTeam) return { ok: false, msg: 'Jogador inválido.' };
  if (p.tag) return { ok: false, msg: 'Jogador com franchise tag — a tag já define o contrato.' };
  if (vaiParar(s, p)) return { ok: false, msg: `${p.nome} para no fim da temporada e não assina contrato novo.` };
  if (p.contrato > 2) return { ok: false, msg: 'Extensão antecipada só é permitida com ≤2 anos restantes no contrato.' };
  const abre = novatoHoje(s, p);
  if (abre) return { ok: false, msg: `Contrato de novato: a extensão abre no fim da temporada de ${abre}.` };
  if (o.years < 1 || o.years > 5) return { ok: false, msg: 'Contratos têm de 1 a 5 anos.' };
  if (o.base <= 0) return { ok: false, msg: 'Salário-base precisa ser positivo.' };

  // fora da offseason, a extensão começa só quando o contrato atual acabar: não pesa no cap deste ano
  const adiada = extensaoAdiada(s.settings.fase, p.contract);
  const usadoSemEle = capUsed(s, s.userTeam) - capHitOf(p);
  const capBefore = s.settings.cap - (usadoSemEle + capHitOf(p));
  const novoHit = makeContract(o).capHits[0];
  if (!adiada && usadoSemEle + novoHit > s.settings.cap) {
    return {
      ok: false,
      msg: `Cap insuficiente: a oferta pesa ${fmtM(novoHit)} no ano 1 e restam ${fmtM(Math.max(0, Math.round((s.settings.cap - usadoSemEle) * 10) / 10))}.`,
    };
  }

  const nota = (x: ContractOffer) => negotiationHappiness(p, x, s.settings.inflacao, { lealdade: true, palavra: bonusPalavra(s, p.id) + boaVontade(s) });
  const hap = nota(o);
  if (!forcar && p.semExtensao === s.settings.temporada) return { ok: false, msg: `${p.nome} encerrou as conversas até o fim da temporada.` };
  if (!forcar && jaRecusou(s, p, o, x => nota(x).total)) return { ok: false, msg: msgRepetida(p.nome) };
  const aceita = forcar || aceitaFirme(s, p.id, hap.total);
  const veredicto = happinessVerdict(hap.total);

  if (!aceita) {
    anotarRecusa(s, p, o);
    p.moral = clamp(p.moral - 4, 25, 95);
    anotarMoral(s, p, -4, 'recusou sua proposta de contrato');
    const motivos = motivosRecusa(s, p, o, 'extensao');
    anotarNegociacao(s, p, o, hap.total, 'recusou', motivos);
    pushNews(s, 'NEGOCIAÇÃO', `${p.nome} recusa a oferta de extensão${motivos.length ? `. Pesou: ${motivos.join('; ')}` : ''}.`);
    {
      const e = calcExpectations(p, s.settings.inflacao);
      let b = Math.max(0.5, o.base);
      for (; b <= o.base * 3 + 5; b = Math.round((b * 1.04 + 0.1) * 10) / 10)
        if (nota({ ...o, years: e.anos, structure: e.structure, base: b }).total >= FECHA_COM) break;
      return registrarRecusa(s, p, { years: e.anos, base: Math.round(b * 10) / 10, bonus: o.bonus, structure: e.structure }, hap.total, motivos);
    }
  }

  anotarNegociacao(s, p, o, hap.total, 'aceitou');
  const moralBefore = p.moral;
  if (adiada && p.contract) {
    const restam = p.contract.capHits.length;
    p.contract = comporExtensao(p.contract, makeContract(o));
    p.contrato = restam + o.years;
  } else {
    p.contract = makeContract(o);
    p.contrato = o.years;
    p.salario = o.base;
  }
  p.incentivo = o.incentivo?.valor ? { ...o.incentivo, anos: p.contrato } : undefined;
  addEvento(p, s.settings.temporada, `Estende contrato · ${fmtM(o.base)}/ano por ${o.years} ano${o.years > 1 ? 's' : ''}${adiada ? ` (a partir de ${s.settings.temporada + p.contrato - o.years})` : ''}`);
  encerrarImpasse(s, p, `extensão (${fmtM(o.base)}/ano × ${o.years})`); p.atrito = undefined; p.multaPerdoada = undefined;
  p.moral = clamp(p.moral + 8, 25, 95);
  anotarMoral(s, p, 8, 'ganhou extensão de contrato');
  const reputation = adjustReputation(s, s.userTeam, p.ovr >= 85 ? 1 : 0);
  const capAfter = s.settings.cap - capUsed(s, s.userTeam);
  pushNews(
    s, 'CONTRATO',
    `${p.nome} (${p.pos}, OVR ${p.ovr}) assina: ${o.years} ano(s), ${fmtM(o.base)}/ano, ${STRUCT_LABEL[o.structure].toLowerCase()}` +
    (o.bonus > 0 ? `, ${fmtM(o.bonus)} de luvas` : '') + ` (felicidade ${hap.total}%). Cap livre: ${fmtM(capBefore)} → ${fmtM(capAfter)}; moral do jogador: ${moralBefore} → ${p.moral}; reputação da franquia: ${reputation.before} → ${reputation.after}.`,
  );
  return { ok: true, msg: `${p.nome} assinou! ${o.years} ano(s) por ${fmtM(o.base)}/ano (${hap.total}%).`, aceita, hap: hap.total };
}

/** Atalho: renova na hora pela expectativa do agente (usa o sistema de happiness). */
export function renewPlayer(s: GameState, playerId: string): { ok: boolean; msg: string } {
  const p = s.players.find(x => x.id === playerId);
  if (!p || p.teamId !== s.userTeam) return { ok: false, msg: 'Jogador inválido.' };
  if (p.contrato > 2) return { ok: false, msg: 'Renovação antecipada só com ≤2 anos restantes.' };
  if (p.tag) return { ok: false, msg: 'Jogador com franchise tag.' };
  const exp = calcExpectations(p, s.settings.inflacao);
  return negotiateContract(s, playerId, {
    years: exp.anos,
    base: exp.aav,
    bonus: Math.round(exp.aav * exp.anos * 0.1 * 10) / 10,
    structure: exp.structure,
  });
}

/** Franchise Tag: 1 ano, salário médio dos top 5 da posição na liga. */
export function applyTag(s: GameState, playerId: string, transicao = false): boolean {
  const p = s.players.find(x => x.id === playerId);
  if (!p || p.teamId !== s.userTeam || p.contrato !== 1 || p.tag || s.tagTemporada === s.settings.temporada) return false;
  if (transicao) {
    p.tag = true; p.transicao = true;
    s.tagTemporada = s.settings.temporada;
    addEvento(p, s.settings.temporada, 'Recebe a tag de transição');
    pushNews(s, 'TAG DE TRANSIÇÃO', `${p.nome} vai receber a tag de transição (${fmtM(valorTransicao(s, p))}): outros times poderão oferecer contrato e o clube terá o direito de igualar.`);
    return true;
  }
  const value = valorTag(s, p);
  p.tag = true;
  registrarTag(s, p);
  addEvento(p, s.settings.temporada, 'Recebe a franchise tag');
  s.tagTemporada = s.settings.temporada;
  p.contract = makeTagContract(value);
  pushNews(s, 'FRANCHISE TAG', `${p.nome} recebe a franchise tag: 1 ano garantido por ${fmtM(value)} (média dos top 5 de ${p.pos}).`);
  return true;
}

const ATQ: Player['pos'][] = ['QB', 'RB', 'WR', 'TE', 'OL'], DEFESA: Player['pos'][] = ['DL', 'LB', 'CB', 'S'];
/** Por que o jogador não pode ir para esta situação agora (null = pode). */
export function motivoStatus(s: GameState, p: Player, status: Player['status']): string | null {
  const roster = playersOf(s, s.userTeam);
  if (p.status === 'PS' && status !== 'PS' && roster.filter(x => x.status !== 'PS' && x.status !== 'IR').length >= 53) return 'O elenco já tem 53 ativos';
  if (p.status !== 'PS' && p.status !== 'IR' && status === 'PS' && roster.filter(x => x.status === 'PS').length >= 10) return 'O practice squad já tem 10 jogadores';
  if (status === 'TIT' && p.status !== 'TIT') {
    const tit = roster.filter(x => x.status === 'TIT'), un = [ATQ, DEFESA].find(u => u.includes(p.pos));
    if (un ? tit.filter(x => un.includes(x.pos)).length >= 11 : tit.some(x => x.pos === p.pos)) return un ? 'Já há 11 titulares nessa unidade: mande um para a reserva antes' : 'Já há um titular nessa posição';
  }
  return null;
}
export function setStatus(s: GameState, playerId: string, status: Player['status']) {
  const p = s.players.find(x => x.id === playerId);
  if (p && p.teamId === s.userTeam && !motivoStatus(s, p, status)) p.status = status;
}

export function setTactics(s: GameState, corrida: number, agressividade: number) {
  const t = teamById(s, s.userTeam);
  t.tactics = { ...t.tactics, corrida, agressividade };
}

export const UPGRADE_COST = (nivel: number) => Math.round((18 + nivel * 14) * 10) / 10;
export function upgrade(s: GameState, kind: 'estadio' | 'centroTreino'): { ok: boolean; msg: string } {
  const t = teamById(s, s.userTeam);
  const nivel = t[kind];
  if (nivel >= 5) return { ok: false, msg: 'Já está no nível máximo.' };
  const cost = UPGRADE_COST(nivel);
  if (t.dinheiro < cost) return { ok: false, msg: `Caixa insuficiente: precisa de ${fmtM(cost)}.` };
  t.dinheiro = Math.round((t.dinheiro - cost) * 10) / 10;
  t[kind] = nivel + 1;
  pushNews(s, 'ESTRUTURA', `${kind === 'estadio' ? 'Estádio' : 'Centro de treinamento'} melhorado para o nível ${nivel + 1} (${fmtM(cost)}).`);
  return { ok: true, msg: `${kind === 'estadio' ? 'Estádio' : 'CT'} agora é nível ${nivel + 1}!` };
}

/** Jogo do usuário nesta semana, se houver (nos playoffs, já com o chaveamento montado). */
export function userMatchThisWeek(s: GameState): Match | null {
  const { fase, semana } = s.settings;
  if (fase === 'OFF') return null;
  const pend = (x: GameState) => x.matches.find(m => m.fase === fase && m.rodada === semana && !m.jogada && (m.casa === x.userTeam || m.fora === x.userTeam)) ?? null;
  if (fase !== 'PO') return pend(s);
  const c = structuredClone(s);
  syncPlayoffMatches(c);
  return pend(c);
}

export type LivePreview =
  | { status: 'need'; point: DecisionPoint; events: LiveEvent[]; placar: { casa: number; fora: number } }
  | { status: 'done'; result: GameResult };

/**
 * Simula a partida do usuário até a próxima escolha pendente, numa cópia do jogo.
 * Mesma semente e mesmas escolhas reproduzem exatamente a partida que advance() vai registrar.
 */
export function previewUserMatch(s0: GameState, plan: LivePlan): LivePreview {
  const s = structuredClone(s0);
  const { fase, semana } = s.settings;
  if (fase === 'PO') syncPlayoffMatches(s);
  const m = s.matches.find(x => x.id === plan.matchId);
  if (!m) throw new Error('partida não encontrada');
  prepararRodada(s, new Rng(sementeLiga(plan)));
  const engine = motorDaPartida(s, m, new Rng(plan.seed), plan, plan.auto || plan.modo === 'assistir');
  const faseLabel = fase === 'PRE' ? `Pré-temporada, semana ${semana}` : fase === 'REG' ? `Semana ${semana}` : `Playoffs — ${s.bracket?.[semana - 1]?.nome ?? ''}`;
  try {
    return { status: 'done', result: engine.simulate(m.id, faseLabel) };
  } catch (e) {
    if (e instanceof NeedDecision) return { status: 'need', point: e.point, events: e.partial, placar: e.placar };
    throw e;
  }
}

/** Placar de um jogo da rodada ao longo do relógio. */
export interface PlacarVivo { matchId: string; casa: string; fora: string; pontos: { clock: number; quarto: number; pc: number; pf: number }[]; fim: number; pc: number; pf: number }
/** Os outros jogos da rodada enquanto você joga: os mesmos que advance() vai registrar. Entrega um por vez para não travar a tela. */
export function* rodadaAoVivo(s0: GameState, plan: LivePlan): Generator<PlacarVivo> {
  const s = structuredClone(s0), { fase, semana } = s.settings, liga = sementeLiga(plan);
  if (fase === 'PO') syncPlayoffMatches(s);
  const jogos = s.matches.filter(m => m.fase === fase && m.rodada === semana && !m.jogada && m.id !== plan.matchId);
  prepararRodada(s, new Rng(liga));
  for (const m of jogos) {
    const r = motorDaPartida(s, m, new Rng(sementeDoJogo(liga, m.id))).simulate(m.id, ''), pontos: PlacarVivo['pontos'] = [];
    let quarto = 1;
    for (const e of r.live) { if (e.kind === 'quarter') quarto = e.quarter ?? quarto; if (e.kind === 'score') pontos.push({ clock: e.clock, quarto, pc: e.placarCasa ?? 0, pf: e.placarFora ?? 0 }); }
    yield { matchId: m.id, casa: m.casa, fora: m.fora, pontos, fim: r.live[r.live.length - 1]?.clock ?? 3600, pc: r.placarCasa, pf: r.placarFora };
  }
}

/** Mock draft da 1ª rodada com a ordem atual (ou a projetada pela campanha). */
/** Times que escolhem antes da sua próxima vez (pela ordem do draft ou, antes dela, pela campanha). */
export function timesNaFrente(s: GameState): Set<string> {
  const minha = userPickNumbers(s)[0], out = new Set<string>();
  if (!minha) return out;
  let c = s;
  if (!s.draftState?.order) { c = { ...s, news: [] as GameState['news'] }; setupDraftOrder(c); }
  const d = c.draftState!, feitos = s.draftState && !d.done ? (d.round - 1) * 32 + d.pick : 0;
  for (let n = feitos; n < minha - 1; n++) out.add(pickOwnerAt(c, Math.floor(n / 32) + 1, n % 32));
  out.delete(s.userTeam);
  return out;
}

/** Números gerais (#1…#224) das escolhas que ainda são suas, na ordem atual ou projetada. */
export function userPickNumbers(s: GameState): number[] {
  let order = s.draftState?.order;
  if (!order) {
    const c = { ...s, news: [] as GameState['news'] };
    setupDraftOrder(c);
    order = c.draftState!.order;
  }
  const out: number[] = [];
  const feitos = s.draftState && !s.draftState.done ? (s.draftState.round - 1) * 32 + s.draftState.pick : 0;
  order.forEach((orig, i) => {
    const slot = s.teams.findIndex(t => t.id === orig);
    s.pickOwners?.forEach((round, r) => {
      const cell = round[slot];
      const n = r * 32 + i + 1;
      if (cell?.owner === s.userTeam && !cell.consumed && n > feitos) out.push(n);
    });
  });
  return out.sort((a, b) => a - b);
}
export function projectFirstRound(s: GameState): MockPick[] {
  let order = s.draftState?.order;
  if (!order) {
    const c = { ...s, news: [] as GameState['news'] };
    setupDraftOrder(c);
    order = c.draftState!.order;
  }
  // a 1ª rodada segue o dono atual de cada escolha (picks trocadas)
  const owners = order.map(orig => s.pickOwners?.[0]?.[s.teams.findIndex(t => t.id === orig)]?.owner ?? orig);
  return mockDraft(s, owners, aiPickFor);
}
