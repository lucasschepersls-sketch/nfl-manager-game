import { visitarProspecto } from '../game/visitas';
import { definirFisio } from '../game/fisio';
import { dispensarTreinador, liberarTreinador, promoverTreinador, responderTreinador } from '../game/treinadores';
import { resolverConflito, type LadoConflito } from '../game/conflitos';
import { assumirContrato } from '../game/tetoRivais';
import { definirMentoria } from '../game/mentores';
import { reunirElenco } from '../game/reuniaoElenco';
import { FOCUS_LABEL, MAX_INDIVIDUAL } from '../game/training';
import { responderDespedida } from '../game/despedida';
import { responderRetorno } from '../game/retorno';
import { responderConjunto } from '../game/conjunto';
import { responderHardKnocks } from '../game/hardknocks';
import { responderSuspensao } from '../game/suspensao';
import { escolherNome } from '../game/nomeEstadio';
import { alternarPoupar } from '../game/poupar';
import { acompanharSenior, type GrupoSenior } from '../game/seniorBowl';
import { responderIndicacao } from '../game/homemDoAno';
import { aposentarCamisa, chamarMentor, entrarRing, marcarDiaDaLenda, nomearEmbaixador } from '../game/legado';
import { createContext, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode, type Dispatch } from 'react';
import type { ModoPartida } from '../game/engine';
import { arrumar } from '../game/texto';
import { encerrarAvisos } from '../game/encerrar';
import { fazerPacto, responderImprensa, type RespostaImprensa } from '../game/holdout';
import type { AttrKey, ContractOffer, Focus, GameState, JobInterviewResponse, Player, Pos, PressResponse, PStatus, Screen, TradeAsset } from '../game/types';
import { zeroStats } from '../game/types';
import { marcarExcesso, travada } from '../game/excesso';
import { newGame, buildWorldFor, buildRivalries } from '../game/generate';
import type { PlayCall } from '../game/engine';
import { cancelPlayThrough, jaFalou, lockerTalk, usarAcao, playThroughPain, type LockerTalk } from '../game/locker';
import {
  advance, advanceOffPhase, applyTag, tagPendingFA, autoDraftAll, autoDraftUntilUser, autoFixRoster,
  enforceAllCompliance, generateNFLSchedule, hireScoutStaff, negotiateContract, newSeason, recordFranchiseHistories,
  releasePlayer, renewPlayer, renewStaff, setStatus, setTactics, signFA, signFAWithOffer,
  upgrade, userDraftPick, userMatchThisWeek, validateRoster, standings, draftStep, aiPickFor, type LivePlan, type RankMap,
} from '../game/season';
import { newSeed, Rng } from '../game/rng';
import { restructureContract } from '../game/contracts';
import { buildRealFreeAgents, hasRealRosters, setPlayerOvr } from '../game/realRosters';
import { autoStarters, setFormation } from '../game/formations';
import { assistenteCompleto, LISTA_TAREFAS, prepararSemana, TAREFAS, type Tarefa } from '../game/assistente';
import { DIFICULDADES, type Dificuldade } from '../game/dificuldade';
import { resolverFase } from '../game/resolver';
import { refazerMeta } from '../game/ownership';
import { separarIds } from '../game/ids';
import { colocarNoIr, curarLesoesVelhas, voltarDoIr } from '../game/injuries';
import { alternarFoco, type FocoPlano } from '../game/gameplan';
import { DEF_FORMS, OFF_FORMS, TEAMS_DEF } from '../game/data';
import { papelReal } from '../game/papel';
import { newSlotId, protegerSaves, writeSlot } from './saves';
import { marcarMudou } from './nuvem';
import { runCombine } from '../game/combine';
import { aiAjustarEstilos, setCoordStyle } from '../game/coordinators';
import { acceptTradeDown, acceptTradeUp, onClock, pedirMaisDraft } from '../game/livedraft';
import { conversarJogador, type OpcaoConversa } from '../game/termometro';
import { definirCapitao } from '../game/capitaes';
import type { Unidade } from '../game/unidades';
import { MUDOS_PADRAO, PERGUNTAS, type Pergunta } from '../game/decisoes';
import { responderDono, type RespostaDono } from '../game/dono';
import { proporComDisputa, responderDisputa } from '../game/disputa';
import { definirPlano, escolhaDoPlano, sugerirPlano } from '../game/planoDraft';
import { responderPedido } from '../game/pedidoTroca';
import { resolverAssedio } from '../game/messaging';
import { abrirDia, avancarHora, fecharDia } from '../game/diaPrazo';
import { cotacaoDespejo, despejarContrato, responderOferta } from '../game/aitrades';
import { ensureStaffMarket, hireStaff, releaseJune, renewAllPending, resolveOfferSheet, exerceOpcao5, runMinicamp, tenderRfa, type Intensidade } from '../game/offseason';
import { checkAchievements } from '../game/achievements';
import { simTargetReached, type SimTarget } from '../game/checks';
import { responderContra, executeProposal } from '../game/trades';
import { castCoachVote, castFanVote, recalculateWeightedVotes } from '../game/probowl';
import { prometer, type AlvoPromessa } from '../game/promessaDono';
import { definirMaximo, disputa, resolverLeilao, retirarProposta } from '../game/fabid';
import { abrirCamp, favorecer, pedirWaiver } from '../game/camp';
import { fazerReuniao, type MetaPosicao, type Orcamento, type Pedido } from '../game/donoreuniao';
import { alternarProtecao, rebaixarAoPS } from '../game/practicesquad';
import { alternarBloco, responderBloco } from '../game/bloco';
import { proporTripla, type Tripla } from '../game/tripla';
import { aceitarContraproposta, recusarContraproposta } from '../game/agente';
import { boardOrdenado, investigate, moverNoBoard, studyOpponent, toggleBoard, entrevistasDoCombine } from '../game/scouting';
import { initializeOwnerGoals } from '../game/ownership';
import { answerJobInterview, answerPressResponse, pickPressQuestion, markRead, toggleStar, toggleArchive, removeMessage, applyToJob, publishNews, responderEntrevista, assinarContrato, desistirEntrevista } from '../game/messaging';


/** Completa campos que saves de versões antigas não têm. Devolve null se não for um save válido. */
export function normalizeSave(s: GameState | null): GameState | null {
  try {
    if (!s || !s.teams || !s.players || !s.settings) return null;
    if (!Array.isArray(s.news)) s.news = [];
    separarIds(s);
    for (const p of [...s.players, ...(s.faPool ?? [])]) if (p.pot < p.ovr) p.pot = p.ovr;
    // carreiras de antes dos papéis de LB: quem já jogou na NFL ganha o papel dos números reais
    for (const p of [...s.players, ...(s.faPool ?? [])]) if (p.pos === 'LB' && p.pressao === undefined) { const r = papelReal(p.hist); if (r !== undefined) p.pressao = r; }
    if (!Array.isArray(s.hallOfFame)) s.hallOfFame = [];
    if (!Array.isArray(s.seasonStorylines)) s.seasonStorylines = [];
    if (!Array.isArray(s.opponentScouting)) s.opponentScouting = [];
    if (!Array.isArray(s.rivalries) || s.rivalries.length === 0) s.rivalries = buildRivalries(s.teams);
    for (const rivalry of s.rivalries) {
      rivalry.gamesPlayed ??= 0;
      rivalry.team1Wins ??= 0;
      rivalry.team2Wins ??= 0;
      rivalry.draws ??= 0;
    }
    if (!Array.isArray(s.narrativas)) s.narrativas = [];
    if (!Array.isArray(s.campeoes)) s.campeoes = [];
    if (!s.historico) s.historico = {};
    for (const p of [...s.players, ...(s.faPool ?? []), ...(s.draftClass ?? [])]) {
      p.stats = { ...zeroStats(), ...p.stats };
      p.careerStats = { ...zeroStats(), ...p.careerStats };
    }
    for (const t of s.teams) { const d = TEAMS_DEF.find(x => x.sigla === t.sigla); if (d) { t.cor = d.cor; t.cor2 = d.cor2; } }
    if (s.settings.fase === 'OFF') ensureStaffMarket(s);
    if (s.settings.fase === 'OFF' && (s.offPhase ?? 0) >= 2 && s.draftClass?.length && !s.draftClass.some(p => p.scout?.combine)) { runCombine(s, new Rng(newSeed())); entrevistasDoCombine(s); }
    for (const history of Object.values(s.historico)) {
      history.superBowls ??= 0;
      history.superBowlAppearances ??= 0;
      history.playoffAppearances ??= 0;
      history.divisionTitles ??= 0;
      history.winningSeasons ??= 0;
      history.losingSeasons ??= 0;
      history.bestRecord ??= '—';
      history.worstRecord ??= '—';
      history.longestWinStreak ??= 0;
      history.longestLoseStreak ??= 0;
      history.seasons = Array.isArray(history.seasons) ? history.seasons : [];
      if (!history.allTimeLeaders) history.allTimeLeaders = { passingYds: null, passingTds: null, rushYds: null, rushTds: null, receivingYds: null, sacks: null, tackles: null };
      else for (const key of ['passingYds', 'passingTds', 'rushYds', 'rushTds', 'receivingYds', 'sacks', 'tackles'] as const) history.allTimeLeaders[key] ??= null;
    }
    if (!Array.isArray(s.faPool)) s.faPool = [];
    if (!s.faInicioTemporada && s.settings.fase !== 'OFF') s.faInicioTemporada = s.faPool.map(p => p.id);
    // no máximo um holdout por time (saves antigos podiam ter vários)
    const holdouts = new Map<string, Player>();
    for (const p of s.players) if (p.holdout && p.teamId) {
      const atual = holdouts.get(p.teamId);
      if (!atual) { holdouts.set(p.teamId, p); continue; }
      const sai = p.ovr > atual.ovr ? atual : p;
      sai.holdout = false;
      if (sai === atual) holdouts.set(p.teamId, p);
    }
    // base de free agents reais ampliada: entra nos saves antigos quem ainda não está na liga
    if (!s.faReal2 && hasRealRosters() && s.players.some(p => /^r\d/.test(p.id))) {
      const nomes = new Set([...s.players, ...s.faPool].map(p => p.nome));
      buildRealFreeAgents(new Rng(newSeed())).forEach((p, i) => {
        if (nomes.has(p.nome)) return;
        p.id = `rfa2-${i}`;
        s.faPool.push(p);
      });
      s.faReal2 = true;
    }
    if (!Array.isArray(s.draftClass)) s.draftClass = [];
    if (!Array.isArray(s.staff)) s.staff = [];
    if (!Array.isArray(s.jobOpenings)) s.jobOpenings = [];
    if (!Array.isArray(s.ownerGoals)) s.ownerGoals = [];
    if (typeof s.coachFired !== 'boolean') s.coachFired = false;
    for (const team of s.teams) {
      if (s.jobOpenings.some(job => job.teamId === team.id && !job.isFilled)) continue;
      if (!s.staff.some(member => member.teamId === team.id && member.funcao === 'Técnico Principal')) {
        s.staff.push({
          id: `hc-${team.id}`, teamId: team.id,
          nome: team.id === s.userTeam && !s.coachFired ? 'Você' : `Técnico ${team.sigla}`,
          funcao: 'Técnico Principal', nivel: 3, experiencia: 12, salario: 1.5,
          bonus: 0, contrato: 2, moral: 70,
          ...(team.id === s.userTeam && !s.coachFired ? { isHuman: true } : {}),
        });
      }
    }
    if (!s.coachFired && !s.staff.some(member => member.isHuman)) {
      const userCoach = s.staff.find(member => member.teamId === s.userTeam && member.funcao === 'Técnico Principal');
      if (userCoach) { userCoach.nome = 'Você'; userCoach.isHuman = true; }
    }
    if (typeof s.scoutBudget !== 'number') { s.scoutBudget = 10; s.scoutBudgetMax = 10; }
    // saves antigos podem não ter posse de picks nem log de trocas
    if (!Array.isArray(s.pickOwners)) {
      s.pickOwners = Array.from({ length: 7 }, () =>
        Array.from({ length: 32 }, (_, slot) => ({
          owner: s.teams[slot % s.teams.length].id,
          from: null,
        })));
    }
    if (!Array.isArray(s.tradeLog)) s.tradeLog = [];
    if (!Array.isArray(s.teamSeasonStats)) s.teamSeasonStats = [];
    if (!Array.isArray(s.powerRankings)) s.powerRankings = [];
    if (!s.probowl) s.probowl = { season: s.settings.temporada, lastWeek: 0, votes: [], userFanVote: null, userCoachVote: null, announced: false };
    s.probowl.userCoachVote ??= null;
    recalculateWeightedVotes(s);
    if (!s.trainingState) s.trainingState = { focus: s.focus ?? 'FISICO', intensity: 'NORMAL', playersTraining: [] };
    curarLesoesVelhas(s);
    // saves antigos: preenche campos novos de PlayerStats e TeamSeasonStats
    for (const p of s.players) {
      p.stats = { ...zeroStats(), ...p.stats };
      p.careerStats = { ...zeroStats(), ...p.careerStats };
      if (typeof p.lesaoTotal !== 'number') p.lesaoTotal = p.lesao > 0 ? p.lesao : 0;
      if (typeof p.clutchRating !== 'number') p.clutchRating = p.ovr > 85 ? 80 : 70;
      if (typeof p.careerProBowls !== 'number') p.careerProBowls = 0;
      if (typeof p.careerChampionships !== 'number') p.careerChampionships = 0;
      if (typeof p.anosNoTime !== 'number') p.anosNoTime = p.teamId ? Math.max(0, Math.min(8, p.idade - 22)) : 0;
    }
    for (const t of s.teams) {
      if (typeof t.quimica !== 'number') t.quimica = 65;
      if (typeof t.teamChurn !== 'number') t.teamChurn = 0;
      if (typeof t.reputacao !== 'number') t.reputacao = Math.max(30, Math.min(85, Math.round(50 + ((t.moral ?? 50) - 50) * 0.35)));
      if (!t.tactics.playbook) t.tactics.playbook = 'balanced';
    }
    initializeOwnerGoals(s);
    /* Repara calendário incompleto (bug antigo gerava 16 jogos p/ alguns times).
       Só regenera se nenhuma partida da temporada regular foi jogada. */
    try {
      const regPlayed = s.matches.some(m => m.fase === 'REG' && m.jogada);
      if (!regPlayed) {
        const cnt = new Map<string, number>();
        for (const m of s.matches) if (m.fase === 'REG') {
          cnt.set(m.casa, (cnt.get(m.casa) ?? 0) + 1);
          cnt.set(m.fora, (cnt.get(m.fora) ?? 0) + 1);
        }
        // detecta time jogando 2x na mesma semana (bug antigo de agendamento)
        const perWeek = new Map<number, Set<string>>();
        let weekConflict = false;
        for (const m of s.matches) if (m.fase === 'REG') {
          const set = perWeek.get(m.rodada) ?? new Set<string>();
          if (set.has(m.casa) || set.has(m.fora)) { weekConflict = true; break; }
          set.add(m.casa); set.add(m.fora);
          perWeek.set(m.rodada, set);
        }
        if (weekConflict || s.teams.some(t => (cnt.get(t.id) ?? 0) !== 17)) {
          const rng = new Rng(newSeed());
          const ranks: RankMap = new Map();
          for (const conf of ['AFC', 'NFC'] as const) {
            for (let d = 0; d < 4; d++) {
              const div = s.teams.filter(t => t.conf === conf && t.div === d)
                .sort((a, b) => (b.histCampanha?.[0] ?? 0.5) - (a.histCampanha?.[0] ?? 0.5));
              div.forEach((t, i) => ranks.set(t.id, i + 1));
            }
          }
          const kept = s.matches.filter(m => m.fase !== 'REG');
          const reg = generateNFLSchedule(
            s.teams.map(t => ({ id: t.id, conf: t.conf, div: t.div })),
            s.settings.temporada, ranks, rng, s.campeoes.filter(c => c.temporada < s.settings.temporada).pop()?.teamId ?? 'sea',
          );
          s.matches = [...kept, ...reg];
          publishNews(s, 'LIGA', 'Calendário da temporada regular regenerado (17 jogos por franquia).');
        }
      }
    } catch { /* mantém o calendário salvo se o reparo falhar */ }
    if (s.settings.fase === 'OFF') recordFranchiseHistories(s);
    return s;
  } catch {
    return null;
  }
}

export type Action =
  | { type: 'NEW_GAME'; teamId: string; dificuldade?: Dificuldade; assistente?: boolean }
  | { type: 'DIFICULDADE'; nivel: Dificuldade }
  | { type: 'ASSISTENTE'; tarefa?: Tarefa; ligar: boolean }
  | { type: 'RESOLVER_FASE' }
  | { type: 'OPEN_CARD'; playerId: string; lista?: string[] }
  | { type: 'LIVE_CALL'; call: PlayCall }
  | { type: 'LIVE_AUTO' }
  | { type: 'LOCKER'; talk: LockerTalk }
  | { type: 'PLAY_HURT'; playerId: string; undo?: boolean }
  | { type: 'LIVE_COMMIT' }
  | { type: 'MODO_JOGO'; modo: ModoPartida }
  | { type: 'PERGUNTA'; pergunta: Pergunta; ligar: boolean }
  | { type: 'CLOSE_CARD' }
  | { type: 'LOAD_SAVE'; game: GameState; slotId: string }
  | { type: 'QUIT' }
  /** `direto`: simula e volta para a visão geral, sem passar pelo pós-jogo */
  | { type: 'CONTINUE'; auto?: boolean; direto?: boolean }
  | { type: 'SIM_INICIO'; target: SimTarget }
  | { type: 'SIM_PASSO'; parar?: boolean }
  | { type: 'UNDO' }
  | { type: 'COMPARE'; playerId: string | null }
  | { type: 'SEARCH'; mode: 'open' | 'compare' | null }
  | { type: 'COORD_STYLE'; role: 'Coordenador Ofensivo' | 'Coordenador Defensivo'; estilo: import('../game/coordinators').CoordStyle }
  | { type: 'DISMISS_RESULT' }
  | { type: 'SCREEN'; screen: Screen }
  | { type: 'SIGN'; playerId: string }
  | { type: 'RELEASE'; playerId: string }
  | { type: 'RENEW'; playerId: string }
  | { type: 'RESTRUCTURE'; playerId: string; voidYears?: number }
  | { type: 'TAG'; playerId: string; transicao?: boolean }
  | { type: 'TAG_PENDING'; playerId: string; transicao?: boolean }
  | { type: 'SET_STATUS'; playerId: string; status: PStatus }
  | { type: 'TACTICS'; corrida: number; agressividade: number }
  | { type: 'PLAYBOOK'; playbook: import('../game/types').PlaybookStyle }
  | { type: 'FORMATION'; ataque?: import('../game/types').OffForm; defesa?: import('../game/types').DefForm }
  | { type: 'AUTO_DEPTH' }
  | { type: 'DEPTH_AUTO_TOGGLE' }
  | { type: 'UNDO_WEEK' }
  | { type: 'FA_DIA' }
  | { type: 'PS_PROTEGER'; playerId: string }
  | { type: 'PS_REBAIXAR'; playerId: string }
  | { type: 'REUNIAO'; orcamento: Orcamento; meta: MetaPosicao; pedido: Pedido }
  | { type: 'CONTRA'; playerId: string; aceitar: boolean }
  | { type: 'CAMP_FAVORECER'; pos: Pos; quem: 'titular' | 'desafiante' }
  | { type: 'MULTA_HOLDOUT'; playerId: string; perdoar: boolean }
  | { type: 'IMPRENSA_IMPASSE'; playerId: string; resposta: RespostaImprensa }
  | { type: 'PACTO'; playerId: string }
  | { type: 'WAIVER_PEDIR'; playerId: string }
  | { type: 'FA_COBRIR'; playerId: string }
  | { type: 'FA_MAXIMO'; playerId: string; max: number | null }
  | { type: 'PROMETER'; alvo: AlvoPromessa | null; anos: number }
  | { type: 'FA_RETIRAR'; playerId: string }
  | { type: 'FOCO'; foco: FocoPlano }
  | { type: 'ENSAIAR'; id: import('../game/playbook').OffPlayId }
  | { type: 'LEGADO'; playerId: string; acao: 'ring' | 'camisa' | 'mentor' | 'embaixador' | 'dia' }
  | { type: 'IR'; playerId: string; voltar?: boolean }
  | { type: 'RESPOND_TRADE'; id: string; aceitar: boolean }
  | { type: 'SWAP_STARTER'; outId: string | null; inId: string }
  | { type: 'UPGRADE'; kind: 'estadio' | 'centroTreino' }
  | { type: 'FOCUS'; focus: Focus }
  | { type: 'TRAINING_INTENSITY'; intensity: 'LEVE' | 'NORMAL' | 'INTENSO' }
  | { type: 'TRAINING_INDIVIDUAL'; playerId: string }
  | { type: 'TRAINING_PLANO'; playerId: string; attr: AttrKey | null }
  | { type: 'DESPEJAR_CONTRATO'; playerId: string }
  | { type: 'DRAFT_PICK'; playerId: string; live?: boolean }
  | { type: 'DRAFT_STEP' }
  | { type: 'DRAFT_TIMEOUT' }
  | { type: 'BOARD_MOVE'; playerId: string; dir: -1 | 1 }
  | { type: 'CAPITAO'; playerId: string; nomear: boolean; unidade?: Unidade }
  | { type: 'ABRIR_COM'; screen: Screen; playerId: string }
  | { type: 'ASSEDIO'; segurar: boolean }
  | { type: 'CONFLITO'; lado: LadoConflito }
  | { type: 'ASSUMIR_CONTRATO'; playerId: string }
  | { type: 'MENTORIA'; mentor: string; pupilo: string; criar: boolean }
  | { type: 'REUNIAO_ELENCO' }
  | { type: 'TREINADOR'; playerId: string; acao: 'contratar' | 'recusar' | 'dispensar' | 'promover' | 'liberar' }
  | { type: 'VISITA'; playerId: string }
  | { type: 'FISIO'; playerId: string; entrar: boolean }
  | { type: 'CONVERSAR'; playerId: string; opcao: OpcaoConversa; iniciativa?: boolean }
  | { type: 'DRAFT_TRADE_DOWN'; teamId: string }
  | { type: 'DRAFT_TRADE_UP'; idx?: number }
  | { type: 'RESPONDER_DONO'; resposta: RespostaDono }
  | { type: 'DRAFT_PEDIR_MAIS'; teamId: string }
  | { type: 'RENEW_ALL'; minOvr: number }
  | { type: 'MINICAMP'; intensidade: Intensidade }
  | { type: 'HIRE_STAFF'; staffId: string; premium?: boolean }
  | { type: 'RELEASE_JUNE'; playerId: string }
  | { type: 'DRAFT_AUTO' }
  | { type: 'DRAFT_ALL' }
  | { type: 'ADVANCE_OFFPHASE' }
  | { type: 'START_SEASON' }
  | { type: 'NEGOTIATE'; playerId: string; offer: ContractOffer }
  | { type: 'SIGN_OFFER'; playerId: string; offer: ContractOffer }
  | { type: 'RENEW_STAFF'; staffId: string; offer: ContractOffer }
  | { type: 'TRADE_CONTRA'; aceitar: boolean }
  | { type: 'DISPUTA'; cobrir: boolean }
  /** sem rodada: sugere o plano inteiro */
  | { type: 'PLANO_DRAFT'; rodada?: number; pos?: Pos; alvo?: string }
  | { type: 'TRADE_TRIPLA'; troca: Tripla }
  | { type: 'BLOCO'; playerId: string }
  | { type: 'PEDIDO_TROCA'; playerId: string; negar: boolean }
  | { type: 'DESPEDIDA'; playerId: string; pedir: boolean }
  | { type: 'RETORNO'; playerId?: string }
  | { type: 'CAMP_RESP'; id: string }
  | { type: 'POUPAR' }
  | { type: 'DIA_PRAZO'; acao: 'abrir' | 'hora' | 'fechar' }
  | { type: 'BLOCO_RESP'; id: string; aceitar: boolean }
  | { type: 'TRADE_PROPOSE'; to: string; give: TradeAsset[]; get: TradeAsset[] }
  | { type: 'INVESTIGATE'; playerId: string }
  | { type: 'STUDY_OPPONENT'; teamId: string }
  | { type: 'TOGGLE_BOARD'; playerId: string }
  | { type: 'HIRE_SCOUT' }
  | { type: 'PROBOWL_VOTE'; playerId: string }
  | { type: 'TOAST_CLEAR' }
  | { type: 'EDIT_OVR'; playerId: string; ovr: number }
  | { type: 'SAVE_STATUS'; ok: boolean }
  | { type: 'MSG_READ'; id: number }
  | { type: 'MSG_STAR'; id: number }
  | { type: 'MSG_ARCHIVE'; id: number }
  | { type: 'TENDER_RFA'; playerId: string; nivel: 0 | 1 | 2 }
  | { type: 'OFFER_SHEET'; playerId: string; igualar: boolean }
  | { type: 'OPCAO5'; playerId: string }
  | { type: 'MSG_DELETE'; id: number }
  | { type: 'APPLY_JOB'; jobId: number }
  | { type: 'PRESS_RESPONSE'; messageId: number; response: PressResponse }
  | { type: 'PRESS_PICK'; messageId: number; pick: number }
  | { type: 'JOB_INTERVIEW'; jobId: number; response: JobInterviewResponse }
  | { type: 'ENTREVISTA_RESP'; opcaoId: string }
  | { type: 'ENTREVISTA_CONTRATO'; id: 'longo' | 'padrao' | 'curto' }
  | { type: 'ENTREVISTA_SAIR' };

interface StoreState {
  game: GameState | null;
  screen: Screen;
  /** Slot onde o autosave grava o jogo aberto. */
  slotId: string | null;
  toast: string | null;
  /** Simulação de várias semanas em andamento: uma semana por passo, com a tela mostrando o progresso. */
  sim?: { alvo: SimTarget; semanas: number; inicio: GameState } | null;
  /** false quando o navegador recusou o último autosave (ex.: sem espaço). */
  saveOk?: boolean;
  /** Jogador com o cartão aberto. */
  cardId?: string | null;
  /** Jogadores da lista de onde o cartão foi aberto, na ordem da tela (setas). */
  cardLista?: string[];
  /** Jogador que a próxima tela deve abrir já escolhido (Renovar e Trocar, no cartão). */
  foco?: { playerId: string; n: number };
  /** Preferência: como jogar a partida (só assistir, momentos críticos ou controle completo). */
  modoJogo?: ModoPartida;
  /** perguntas desligadas nas partidas (preferência deste navegador) */
  mudos?: Mudos;
  /** Partida em andamento lance a lance (antes de a semana ser registrada). */
  live?: LivePlan | null;
  /** A partida recém-registrada já foi assistida (abre direto no placar final). */
  watched?: boolean;
  /** Última ação de elenco que pode ser desfeita. */
  undo?: { label: string; game: GameState } | null;
  /** Estado antes da última semana jogada (desfazer semana; não vai para o save). */
  semanaAnterior?: GameState | null;
  /** Segundo jogador no cartão (comparação lado a lado). */
  compareId?: string | null;
  /** Busca global aberta (para abrir um cartão ou escolher com quem comparar). */
  search?: 'open' | 'compare' | null;
}

type Mudos = Partial<Record<'criticos' | 'completo', Pergunta[]>>;
export const mudosDe = (m: Mudos | undefined, modo: 'criticos' | 'completo'): Pergunta[] => m?.[modo] ?? MUDOS_PADRAO[modo];

/** Antes do jogo: cobre lesões e vagas e faz as tarefas que você deixou com a comissão. */
function prepDepth(g: GameState): GameState {
  if (g.settings.fase === 'OFF') return g;
  const c = structuredClone(g);
  return prepararSemana(c) ? c : g;
}

function runAdvance(st: StoreState, plan?: LivePlan): StoreState {
  const { state, trainingResults } = advance(st.game!, plan);
  const screen: Screen = state.lastResult ? 'partida' : st.screen;
  // feedback visual dos jogadores que evoluíram
  let toastMsg: string | null = null;
  const subiram = (trainingResults ?? []).filter(t => t.ovrPara > t.ovrDe);
  if (subiram.length) toastMsg = `📈 Treino: ${subiram.slice(0, 3).map(t => `${t.nome} ${t.ovrDe}→${t.ovrPara}`).join(', ')}${subiram.length > 3 ? ` e +${subiram.length - 3}` : ''}`;
  // sem lance a lance, o pós-jogo abre direto no placar final (dá para rever pelo botão)
  // partida simulada direto (sem assistir): o pós-jogo abre no placar final
  return { ...st, game: state, screen, toast: toastMsg, watched: true, semanaAnterior: st.game };
}

const resumoSim = (g: GameState, semanas: number) => {
  const row = standings(g).find(x => x.teamId === g.userTeam), t = g.teams.find(x => x.id === g.userTeam)!;
  return `⏩ ${semanas} rodada(s) simulada(s). ${t.sigla}: ${row ? `${row.v}-${row.d}${row.e ? `-${row.e}` : ''}` : ''}.`;
};

function reducerCore(st: StoreState, a: Action): StoreState {
  switch (a.type) {
    case 'NEW_GAME': {
      const game = newGame(a.teamId, newSeed());
      enforceAllCompliance(game);
      game.faInicioTemporada = game.faPool.map(p => p.id);
      if (game.settings.fase === 'PRE') abrirCamp(game);
      aiAjustarEstilos(game);
      game.dificuldade = a.dificuldade ?? 'facil'; refazerMeta(game);
      game.assistente = a.assistente === false ? {} : assistenteCompleto();
      return { game, screen: 'home', slotId: newSlotId(), toast: null, modoJogo: st.modoJogo, mudos: st.mudos };
    }
    case 'LOAD_SAVE': {
      const game = normalizeSave(a.game);
      if (!game) return { ...st, toast: 'Este save não pôde ser aberto.' };
      return { game, screen: 'home', slotId: a.slotId, toast: null, modoJogo: st.modoJogo, mudos: st.mudos };
    }
    case 'QUIT':
      return { game: null, screen: 'home', slotId: null, toast: null, modoJogo: st.modoJogo, mudos: st.mudos, live: null };
    case 'CONTINUE': {
      if (!st.game) return st;
      if (st.live) return { ...st, screen: 'partida' };
      const gp = prepDepth(st.game);
      st = { ...st, game: gp };
      if (!a.auto) {
        // toda partida do usuário é assistida ao vivo; o modo define o quanto ele controla
        const m = userMatchThisWeek(gp);
        if (m) return { ...st, screen: 'partida', live: { matchId: m.id, seed: newSeed(), decisions: [], modo: st.modoJogo ?? 'assistir', mudos: st.modoJogo === 'criticos' || st.modoJogo === 'completo' ? mudosDe(st.mudos, st.modoJogo) : [] } };
      }
      const depois = runAdvance(st);
      return a.direto ? { ...depois, screen: 'home' } : depois;
    }
    case 'SIM_INICIO':
      if (!st.game || st.live || st.sim) return st;
      return { ...st, screen: 'home', sim: { alvo: a.target, semanas: 0, inicio: st.game } };
    case 'SIM_PASSO': {
      if (!st.game || !st.sim) return st;
      const { alvo, semanas, inicio } = st.sim;
      const chegou = (g: GameState, n: number) => n >= 30 || simTargetReached(g, alvo) || g.settings.temporada !== inicio.settings.temporada || (alvo !== 'fim' && !!g.coachFired);
      if (!a.parar && !chegou(st.game, semanas)) {
        const g = advance(prepDepth(st.game)).state;
        if (!chegou(g, semanas + 1)) return { ...st, game: g, sim: { ...st.sim, semanas: semanas + 1 } };
        return { ...st, game: g, sim: null, watched: true, semanaAnterior: inicio, toast: resumoSim(g, semanas + 1) };
      }
      return { ...st, sim: null, watched: true, semanaAnterior: semanas ? inicio : st.semanaAnterior, toast: resumoSim(st.game, semanas) };
    }
    case 'DIFICULDADE': {
      if (!st.game) return st;
      const g = structuredClone(st.game); g.dificuldade = a.nivel; refazerMeta(g);
      return { ...st, game: g, toast: `Dificuldade: ${DIFICULDADES[a.nivel].label}.` };
    }
    case 'ASSISTENTE': {
      if (!st.game) return st;
      const lista = a.tarefa ? [a.tarefa] : LISTA_TAREFAS;
      return { ...st, game: { ...st.game, assistente: { ...st.game.assistente, ...Object.fromEntries(lista.map(t => [t, a.ligar])) } } };
    }
    case 'RESOLVER_FASE': {
      if (!st.game) return st;
      const g = structuredClone(st.game), r = resolverFase(g);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'UNDO_WEEK':
      if (!st.semanaAnterior || st.live) return st;
      return { ...st, game: st.semanaAnterior, semanaAnterior: null, undo: null, screen: 'home', watched: false,
        toast: `↩ Semana desfeita: de volta a ${st.semanaAnterior.settings.fase === 'REG' ? `semana ${st.semanaAnterior.settings.semana}` : st.semanaAnterior.settings.fase}.` };
    case 'UNDO':
      if (!st.undo) return st;
      return { ...st, game: st.undo.game, undo: null, toast: `↩ Desfeito: ${st.undo.label}.` };
    case 'COMPARE':
      return { ...st, compareId: a.playerId, search: null };
    case 'COORD_STYLE': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = setCoordStyle(g, a.role, a.estilo);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'SEARCH':
      return { ...st, search: a.mode };
    case 'LIVE_CALL':
      if (!st.live) return st;
      return { ...st, live: { ...st.live, decisions: [...st.live.decisions, a.call] } };
    case 'LOCKER':
    case 'PLAY_HURT': {
      if (!st.game) return st;
      if (st.live) return { ...st, toast: 'Termine a partida em andamento antes de mexer no elenco.' };
      const g = structuredClone(st.game);
      const r = a.type === 'LOCKER' ? lockerTalk(g, a.talk) : a.undo ? cancelPlayThrough(g, a.playerId) : playThroughPain(g, a.playerId);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'LIVE_AUTO':
      if (!st.live) return st;
      return { ...st, live: { ...st.live, auto: true } };
    case 'LIVE_COMMIT': {
      if (!st.game || !st.live) return st;
      return { ...runAdvance(st, st.live), live: null, watched: true };
    }
    case 'PERGUNTA': {
      const modo = st.live?.modo ?? st.modoJogo;
      if (modo !== 'criticos' && modo !== 'completo') return st;
      const mudos: Mudos = { ...st.mudos, [modo]: [...mudosDe(st.mudos, modo).filter(x => x !== a.pergunta), ...(a.ligar ? [] : [a.pergunta])] };
      try { localStorage.setItem('tagm-mudos', JSON.stringify(mudos)); } catch { /* preferência só nesta aba */ }
      const nome = PERGUNTAS[a.pergunta].label;
      return { ...st, mudos, toast: a.ligar ? `${nome}: você volta a decidir${st.live ? ' na próxima partida' : ''}.` : `${nome}: o coordenador decide ${st.live ? 'a partir da próxima partida' : 'sozinho'}.` };
    }
    case 'MODO_JOGO': {
      try { localStorage.setItem('tagm-modo', a.modo); } catch { /* preferência só nesta aba */ }
      return { ...st, modoJogo: a.modo, toast: MODO_TOAST[a.modo] };
    }
    case 'DISMISS_RESULT':
      return { ...st, screen: 'home' };
    case 'SCREEN':
      return { ...st, screen: a.screen, foco: undefined };
    case 'SIGN': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = signFA(g, a.playerId);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'RELEASE': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = releasePlayer(g, a.playerId);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'RENEW': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r: { ok: boolean; msg: string; mudou?: boolean } = renewPlayer(g, a.playerId);
      return { ...st, game: r.ok || r.mudou ? g : st.game, toast: r.msg };
    }
    case 'RESTRUCTURE': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = restructureContract(g.players.find(p => p.id === a.playerId)!, a.voidYears ?? 0);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'TAG': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const ok = applyTag(g, a.playerId, a.transicao);
      return { ...st, game: ok ? g : st.game, toast: ok ? (a.transicao ? 'Tag de transição aplicada: vale na próxima offseason.' : 'Franchise tag aplicada.') : 'Não foi possível aplicar a tag.' };
    }
    case 'TAG_PENDING': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = tagPendingFA(g, a.playerId, a.transicao);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'SET_STATUS': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      setStatus(g, a.playerId, a.status);
      return { ...st, game: g };
    }
    case 'TACTICS': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      setTactics(g, a.corrida, a.agressividade);
      return { ...st, game: g, toast: 'Plano de jogo atualizado.' };
    }
    case 'PLAYBOOK': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const team = g.teams.find(t => t.id === g.userTeam);
      if (team) team.tactics.playbook = a.playbook;
      return { ...st, game: g, toast: `Playbook: ${a.playbook.replace('_', ' ')}.` };
    }
    case 'FORMATION': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      setFormation(g, a.ataque, a.defesa);
      autoStarters(g, g.userTeam);
      const nome = a.ataque ? OFF_FORMS[a.ataque].label : a.defesa ? DEF_FORMS[a.defesa].label : '';
      return { ...st, game: g, toast: `Formação ${nome}: titulares redefinidos.` };
    }
    case 'SWAP_STARTER': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const entra = g.players.find(p => p.id === a.inId);
      if (a.outId) setStatus(g, a.outId, 'RES');
      setStatus(g, a.inId, 'TIT');
      const ok = entra && g.players.find(p => p.id === a.inId)?.status === 'TIT';
      return { ...st, game: ok ? g : st.game, toast: ok ? `${entra!.nome} é titular.` : 'Troca não permitida (limite de 11 titulares por lado ou elenco cheio).' };
    }
    case 'RESPOND_TRADE': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = responderOferta(g, a.id, a.aceitar);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'IR': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = a.voltar ? voltarDoIr(g, a.playerId) : colocarNoIr(g, a.playerId);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'LEGADO': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const fn = { ring: entrarRing, camisa: aposentarCamisa, mentor: chamarMentor, embaixador: nomearEmbaixador, dia: marcarDiaDaLenda }[a.acao];
      const erro = fn(g, a.playerId);
      if (erro) return { ...st, toast: erro };
      const ok = { ring: 'Homenagem no Ring of Honor feita.', camisa: 'Camisa aposentada.', mentor: 'Comissão técnica atualizada.', embaixador: 'Novo embaixador do clube.', dia: 'Dia da lenda marcado para o próximo jogo em casa.' }[a.acao];
      return { ...st, game: g, toast: ok };
    }
    case 'ENSAIAR': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const t = g.teams.find(x => x.id === g.userTeam)!;
      const cur = t.ensaiadas ?? [];
      if (cur.includes(a.id)) { t.ensaiadas = cur.filter(x => x !== a.id); return { ...st, game: g }; }
      if (cur.length >= 3) return { ...st, toast: 'Já há 3 jogadas ensaiadas: desmarque uma antes.' };
      t.ensaiadas = [...cur, a.id];
      return { ...st, game: g };
    }
    case 'FOCO': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      return { ...st, game: g, toast: alternarFoco(g, a.foco) };
    }
    case 'DEPTH_AUTO_TOGGLE': {
      if (!st.game) return st;
      const on = st.game.depthAuto === false;
      return { ...st, game: { ...st.game, depthAuto: on }, toast: on ? 'Depth chart automático ligado: lesões e vagas são cobertas antes de cada jogo.' : 'Depth chart automático desligado.' };
    }
    case 'AUTO_DEPTH': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      autoStarters(g, g.userTeam);
      return { ...st, game: g, toast: 'Depth chart montado com os melhores saudáveis.' };
    }
    case 'UPGRADE': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = upgrade(g, a.kind);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'FOCUS': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      g.focus = a.focus;
      g.trainingState.focus = a.focus;
      return { ...st, game: g, toast: `Foco do treino: ${FOCUS_LABEL[a.focus].toLowerCase()}.` };
    }
    case 'TRAINING_INTENSITY': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      g.trainingState.intensity = a.intensity;
      return { ...st, game: g, toast: `Intensidade de treino: ${a.intensity.toLowerCase()}.` };
    }
    case 'TRAINING_PLANO': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const planos = (g.trainingState.planos ??= {});
      if (a.attr) planos[a.playerId] = a.attr; else delete planos[a.playerId];
      return { ...st, game: g };
    }
    case 'TRAINING_INDIVIDUAL': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const l = g.trainingState.playersTraining ?? [];
      const p = g.players.find(x => x.id === a.playerId);
      if (l.includes(a.playerId)) { g.trainingState.playersTraining = l.filter(x => x !== a.playerId); return { ...st, game: g, toast: `${p?.nome ?? 'Jogador'} saiu do programa individual.` }; }
      if (l.length >= MAX_INDIVIDUAL) return { ...st, toast: `O programa individual comporta ${MAX_INDIVIDUAL} jogadores. Tire alguém antes.` };
      g.trainingState.playersTraining = [...l, a.playerId];
      return { ...st, game: g, toast: `${p?.nome ?? 'Jogador'} entrou no programa individual.` };
    }
    case 'DESPEJAR_CONTRATO': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const c = cotacaoDespejo(g, a.playerId);
      if (!c.ok) return { ...st, toast: c.motivo ?? 'Não foi possível repassar o contrato.' };
      const txt = despejarContrato(g, a.playerId);
      return txt ? { ...st, game: g, toast: txt } : st;
    }
    case 'ASSUMIR_CONTRATO': {
      if (!st.game) return st;
      if (st.live) return { ...st, toast: 'Termine a partida em andamento antes.' };
      const g = structuredClone(st.game), r = assumirContrato(g, a.playerId);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'DRAFT_PICK': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = userDraftPick(g, a.playerId, a.live);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'DRAFT_STEP': {
      if (!st.game?.draftState || st.game.draftState.done) return st;
      const g = structuredClone(st.game);
      draftStep(g);
      return { ...st, game: g };
    }
    case 'DRAFT_TIMEOUT': {
      if (!st.game?.draftState || onClock(st.game) !== st.game.userTeam) return st;
      const g = structuredClone(st.game);
      const doPlano = escolhaDoPlano(g), doBoard = doPlano ? undefined : boardOrdenado(g)[0];
      const p = doPlano?.p ?? doBoard ?? aiPickFor(g, g.userTeam);
      if (!p) return st;
      const r = userDraftPick(g, p.id, true);
      return { ...st, game: r.ok ? g : st.game, toast: r.ok ? `⏱ O relógio zerou: ${doPlano ? `o scout seguiu o plano da sala de guerra e escolheu ${p.nome}` : doBoard ? `o scout seguiu seu board e escolheu ${p.nome}` : `a sala de guerra escolheu ${p.nome}`}.` : r.msg };
    }
    case 'TREINADOR':
    case 'VISITA':
    case 'FISIO':
    case 'CONFLITO':
    case 'MENTORIA':
    case 'REUNIAO_ELENCO': {
      if (!st.game) return st;
      if (st.live) return { ...st, toast: 'Termine a partida em andamento antes.' };
      const g = structuredClone(st.game), rng = new Rng(newSeed());
      const r = a.type === 'VISITA' ? visitarProspecto(g, a.playerId) : a.type === 'FISIO' ? definirFisio(g, a.playerId, a.entrar)
        : a.type === 'TREINADOR' ? (a.acao === 'promover' ? promoverTreinador(g, a.playerId) : a.acao === 'liberar' ? liberarTreinador(g, a.playerId) : a.acao === 'dispensar' ? dispensarTreinador(g, a.playerId) : responderTreinador(g, a.playerId, a.acao === 'contratar')) : a.type === 'CONFLITO' ? resolverConflito(g, a.lado, rng) : a.type === 'MENTORIA' ? (g.mentoriasMinhas = true, definirMentoria(g, a.mentor, a.pupilo, a.criar))
        : reunirElenco(g, rng);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'CAPITAO':
    case 'ASSEDIO': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = a.type === 'CAPITAO' ? definirCapitao(g, a.playerId, a.nomear, a.unidade) : resolverAssedio(g, a.segurar, new Rng(newSeed()));
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'CONVERSAR': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      // conversa que parte de você gasta a ação de vestiário da semana; responder a quem procurou, não
      const gasta = a.iniciativa && g.settings.fase !== 'OFF';
      if (gasta && jaFalou(g)) return { ...st, toast: 'Você já usou a ação de vestiário desta semana.' };
      const r = conversarJogador(g, a.playerId, a.opcao);
      if (r.ok && gasta) usarAcao(g);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'BOARD_MOVE': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      moverNoBoard(g, a.playerId, a.dir);
      return { ...st, game: g };
    }
    case 'DRAFT_TRADE_UP':
    case 'RENEW_ALL':
    case 'MINICAMP':
    case 'HIRE_STAFF':
    case 'RELEASE_JUNE': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = a.type === 'DRAFT_TRADE_UP' ? acceptTradeUp(g, a.idx)
        : a.type === 'RENEW_ALL' ? renewAllPending(g, a.minOvr)
          : a.type === 'MINICAMP' ? runMinicamp(g, a.intensidade)
            : a.type === 'HIRE_STAFF' ? hireStaff(g, a.staffId, a.premium)
              : releaseJune(g, a.playerId);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'DRAFT_PEDIR_MAIS': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = pedirMaisDraft(g, a.teamId, new Rng(newSeed()).next());
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'DRAFT_TRADE_DOWN': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = acceptTradeDown(g, a.teamId);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'DRAFT_AUTO': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      autoDraftUntilUser(g);
      return { ...st, game: g };
    }
    case 'DRAFT_ALL': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      autoDraftAll(g);
      return { ...st, game: g };
    }
    case 'ADVANCE_OFFPHASE': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = advanceOffPhase(g);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'START_SEASON': {
      if (!st.game) return st;
      // bloqueio obrigatório: só inicia com todas as validações da Fase 4 passando
      const chk = validateRoster(st.game);
      if (!chk.ok) return { ...st, toast: `Não dá para iniciar: ${chk.erros[0]}` };
      const g = newSeason(st.game, buildWorldFor);
      return { ...st, game: g, screen: 'home', toast: `Temporada ${g.settings.temporada} iniciada!` };
    }
    case 'TRADE_PROPOSE': {
      if (!st.game) return st;
      const { g, r } = proporComDisputa(st.game, { from: st.game.userTeam, to: a.to, give: a.give, get: a.get }, new Rng(newSeed()));
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'TRADE_TRIPLA': {
      if (!st.game) return st;
      const g = structuredClone(st.game), r = proporTripla(g, a.troca, new Rng(newSeed()));
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'DIA_PRAZO': {
      if (!st.game) return st;
      const g = structuredClone(st.game), rng = new Rng(newSeed());
      if (a.acao === 'abrir') { if (!abrirDia(g, rng)) return st; } else if (a.acao === 'hora') { if (!avancarHora(g, rng)) return st; } else fecharDia(g);
      return { ...st, game: g };
    }
    case 'RESPONDER_DONO': {
      if (!st.game) return st;
      const g = structuredClone(st.game), r = responderDono(g, a.resposta);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'PEDIDO_TROCA': {
      if (!st.game) return st;
      const g = structuredClone(st.game), r = responderPedido(g, a.playerId, a.negar);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'DESPEDIDA': {
      if (!st.game) return st;
      const g = structuredClone(st.game), r = responderDespedida(g, a.playerId, a.pedir, new Rng(newSeed()));
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'RETORNO': {
      if (!st.game) return st;
      const g = structuredClone(st.game), r = responderRetorno(g, a.playerId, new Rng(newSeed()));
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'POUPAR': {
      if (!st.game) return st;
      const g = structuredClone(st.game), r = alternarPoupar(g);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'CAMP_RESP': {
      if (!st.game) return st;
      const g = structuredClone(st.game), r = a.id.startsWith('hk_') ? responderHardKnocks(g, a.id) : a.id.startsWith('su_') ? responderSuspensao(g, a.id) : a.id.startsWith('ne_') ? escolherNome(g, a.id) : a.id.startsWith('sb_') ? acompanharSenior(g, a.id.slice(3) as GrupoSenior) : a.id.startsWith('hd_') ? responderIndicacao(g, a.id.slice(3)) : responderConjunto(g, a.id);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'BLOCO': {
      if (!st.game) return st;
      const g = structuredClone(st.game), r = alternarBloco(g, a.playerId);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'BLOCO_RESP': {
      if (!st.game) return st;
      const g = structuredClone(st.game), r = responderBloco(g, a.id, a.aceitar, new Rng(newSeed()));
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'DISPUTA': {
      if (!st.game) return st;
      const g = structuredClone(st.game), r = responderDisputa(g, a.cobrir, new Rng(newSeed()));
      return { ...st, game: g, toast: r.msg };
    }
    case 'PLANO_DRAFT': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      if (a.rodada == null) sugerirPlano(g); else definirPlano(g, a.rodada, a.pos, a.alvo);
      return { ...st, game: g };
    }
    case 'TRADE_CONTRA': {
      if (!st.game) return st;
      const g = structuredClone(st.game), r = responderContra(g, a.aceitar, new Rng(newSeed()));
      return { ...st, game: g, toast: r.msg };
    }
    case 'INVESTIGATE': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = investigate(g, a.playerId);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'STUDY_OPPONENT': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = studyOpponent(g, a.teamId);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'TOGGLE_BOARD': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = toggleBoard(g, a.playerId);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'HIRE_SCOUT': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = hireScoutStaff(g);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'PROBOWL_VOTE': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const isHumanCoach = g.staff.some(member => member.isHuman && member.funcao === 'Técnico Principal');
      const r = isHumanCoach ? castCoachVote(g, a.playerId) : castFanVote(g, a.playerId);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'NEGOTIATE': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r: { ok: boolean; msg: string; mudou?: boolean } = negotiateContract(g, a.playerId, a.offer);
      return { ...st, game: r.ok || r.mudou ? g : st.game, toast: r.msg };
    }
    case 'IMPRENSA_IMPASSE':
    case 'PACTO': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = a.type === 'PACTO' ? fazerPacto(g, a.playerId) : responderImprensa(g, a.playerId, a.resposta);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'MULTA_HOLDOUT': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const p = g.players.find(x => x.id === a.playerId && x.teamId === g.userTeam);
      if (!p) return st;
      p.multaPerdoada = a.perdoar || undefined;
      return { ...st, game: g, toast: a.perdoar ? `Multas de ${p.nome} perdoadas: o caixa não recebe nada, mas o atrito com o agente cresce menos.` : `${p.nome} volta a ser multado a cada semana fora.` };
    }
    case 'CAMP_FAVORECER':
    case 'WAIVER_PEDIR': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = a.type === 'CAMP_FAVORECER' ? favorecer(g, a.pos, a.quem) : pedirWaiver(g, a.playerId);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'CONTRA': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = a.aceitar ? aceitarContraproposta(g, a.playerId) : recusarContraproposta(g, a.playerId);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'REUNIAO': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = fazerReuniao(g, a.orcamento, a.meta, a.pedido, new Rng(newSeed()));
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'PS_PROTEGER':
    case 'PS_REBAIXAR': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = a.type === 'PS_PROTEGER' ? alternarProtecao(g, a.playerId) : rebaixarAoPS(g, a.playerId);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'FA_MAXIMO':
    case 'PROMETER': {
      if (!st.game) return st;
      const g = structuredClone(st.game), r = a.type === 'PROMETER' ? prometer(g, a.alvo, a.anos) : definirMaximo(g, a.playerId, a.max);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'FA_COBRIR': {
      if (!st.game) return st;
      const g = structuredClone(st.game), pr = g.faLeilao?.propostas.find(x => x.playerId === a.playerId), p = g.faPool.find(x => x.id === a.playerId), c = pr && disputa(g, pr).cobrir;
      if (!pr || !p || !c) return { ...st, toast: 'Não há como cobrir só com salário: tente bônus ou incentivo.' };
      const r = signFAWithOffer(g, p, { ...pr.offer, ...c });
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'FA_DIA':
    case 'FA_RETIRAR': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = a.type === 'FA_DIA' ? resolverLeilao(g, new Rng(newSeed())) : retirarProposta(g, a.playerId);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'SIGN_OFFER': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const fa = g.faPool.find(p => p.id === a.playerId);
      if (!fa) return { ...st, toast: 'Jogador indisponível.' };
      const r: { ok: boolean; msg: string; mudou?: boolean } = signFAWithOffer(g, fa, a.offer);
      return { ...st, game: r.ok || r.mudou ? g : st.game, toast: r.msg };
    }
    case 'RENEW_STAFF': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = renewStaff(g, a.staffId, a.offer);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'MSG_READ': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      markRead(g, a.id);
      return { ...st, game: g };
    }
    case 'MSG_STAR': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      toggleStar(g, a.id);
      return { ...st, game: g };
    }
    case 'MSG_ARCHIVE': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      toggleArchive(g, a.id);
      return { ...st, game: g };
    }
    case 'TENDER_RFA': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = tenderRfa(g, a.playerId, a.nivel);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'OFFER_SHEET': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = resolveOfferSheet(g, a.playerId, a.igualar);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'OPCAO5': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = exerceOpcao5(g, a.playerId);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'MSG_DELETE': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      removeMessage(g, a.id);
      return { ...st, game: g };
    }
    case 'APPLY_JOB': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = applyToJob(g, a.jobId, new Rng(newSeed()));
      return { ...st, game: g, toast: r.msg, screen: r.ok ? 'jobs' : st.screen };
    }
    case 'ENTREVISTA_RESP': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = responderEntrevista(g, a.opcaoId, new Rng(newSeed()));
      return { ...st, game: g, toast: r.msg };
    }
    case 'ENTREVISTA_CONTRATO': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = assinarContrato(g, a.id);
      return { ...st, game: g, toast: r.msg, screen: r.ok ? 'home' : st.screen };
    }
    case 'ENTREVISTA_SAIR': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      desistirEntrevista(g);
      return { ...st, game: g };
    }
    case 'PRESS_PICK': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = pickPressQuestion(g, a.messageId, a.pick);
      return r.ok ? { ...st, game: g } : { ...st, toast: r.msg };
    }
    case 'PRESS_RESPONSE': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = answerPressResponse(g, a.messageId, a.response);
      return { ...st, game: r.ok ? g : st.game, toast: r.msg };
    }
    case 'JOB_INTERVIEW': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const r = answerJobInterview(g, a.jobId, a.response, new Rng(newSeed()));
      return { ...st, game: g, toast: r.msg, screen: r.ok && g.userTeam !== st.game.userTeam ? 'home' : st.screen };
    }
    case 'EDIT_OVR': {
      if (!st.game) return st;
      const g = structuredClone(st.game);
      const p = [...g.players, ...g.faPool, ...g.draftClass].find(x => x.id === a.playerId);
      if (!p) return st;
      const antes = p.ovr;
      setPlayerOvr(p, a.ovr);
      return { ...st, game: g, toast: antes === p.ovr ? null : `Nota de ${p.nome}: ${antes} → ${p.ovr}.` };
    }
    case 'SAVE_STATUS':
      if ((st.saveOk ?? true) === a.ok) return st;
      return { ...st, saveOk: a.ok, toast: a.ok ? 'Save automático voltou a funcionar.' : 'O navegador recusou o save automático (sem espaço). Sem a cópia na conta, exporte a carreira para não perder.' };
    case 'OPEN_CARD':
      return { ...st, cardId: a.playerId, cardLista: a.lista, compareId: null, search: null };
    case 'ABRIR_COM':
      return { ...st, screen: a.screen, foco: { playerId: a.playerId, n: (st.foco?.n ?? 0) + 1 }, cardId: null, cardLista: undefined, compareId: null };
    case 'CLOSE_CARD':
      return { ...st, cardId: null, cardLista: undefined, compareId: null };
    case 'TOAST_CLEAR':
      return { ...st, toast: null };
    default:
      return st;
  }
}

const UNDOABLE: Partial<Record<Action['type'], string>> = {
  IR: 'IR',
  SIGN: 'contratação', SIGN_OFFER: 'contratação', RELEASE: 'corte', TRADE_PROPOSE: 'troca', TRADE_CONTRA: 'troca', TRADE_TRIPLA: 'troca', BLOCO_RESP: 'troca',
  RESTRUCTURE: 'reestruturação', TAG: 'franchise tag', RENEW: 'renovação',
  TAG_PENDING: 'franchise tag', RENEW_ALL: 'renovação em lote', HIRE_STAFF: 'contratação de técnico',
  ADVANCE_OFFPHASE: 'avanço de fase', RESOLVER_FASE: 'decisões da comissão', DRAFT_ALL: 'draft automático',
  RELEASE_JUNE: 'corte pós-1º de junho', TENDER_RFA: 'tender', OFFER_SHEET: 'offer sheet', OPCAO5: 'opção de 5º ano', RESPOND_TRADE: 'troca', ASSUMIR_CONTRATO: 'troca', DRAFT_TRADE_UP: 'troca no Draft', DRAFT_TRADE_DOWN: 'troca no Draft',
};
/** Ações que não mexem no jogo e por isso não apagam o "desfazer". */
const KEEPS_UNDO = new Set<Action['type']>(['SEARCH', 'SCREEN', 'ABRIR_COM', 'TOAST_CLEAR', 'OPEN_CARD', 'CLOSE_CARD', 'COMPARE', 'SAVE_STATUS', 'UNDO', 'MODO_JOGO', 'PERGUNTA']);

/** Contrato recusado por esta pessoa: serve para notar uma recusa nova. */
const recusas = (g: GameState | null, id: string | null | undefined) => JSON.stringify((g?.players.find(p => p.id === id) ?? g?.faPool.find(p => p.id === id))?.recusou ?? null);

/** Mexer numa tarefa da comissão devolve essa tarefa a você. */
const TAREFA_DA_ACAO: Partial<Record<Action['type'], Tarefa>> = {
  SWAP_STARTER: 'titulares', FORMATION: 'titulares', FOCUS: 'treino', TRAINING_INTENSITY: 'treino', TRAINING_PLANO: 'treino', TRAINING_INDIVIDUAL: 'treino', COORD_STYLE: 'treino',
};
function assumirTarefa(st: StoreState, a: Action, antes: GameState | null): StoreState {
  const t = a.type === 'SET_STATUS' && a.status !== 'PS' ? 'titulares' : TAREFA_DA_ACAO[a.type], g = st.game;
  if (!t || !g?.assistente?.[t] || g === antes) return st;
  return { ...st, game: { ...g, assistente: { ...g.assistente, [t]: false } }, toast: `${st.toast ? `${st.toast} ` : ''}Você assumiu ${TAREFAS[t].assumiu}.` };
}

export function reducer(st: StoreState, a: Action): StoreState {
  if (travada(st.game, a)) return a.type === 'DRAFT_STEP' || a.type === 'DRAFT_TIMEOUT' ? st : { ...st, search: null, toast: 'Antes de seguir, tire do elenco quem passou do limite.' };
  try {
    let next = assumirTarefa(reducerCore(st, a), a, st.game);
    if (next.toast && next.toast !== st.toast) next = { ...next, toast: arrumar(next.toast) };
    const marcado = marcarExcesso(st.game, next.game, a.type), conferido = marcado && marcado !== st.game ? encerrarAvisos(marcado) : marcado; if (conferido !== next.game) next = { ...next, game: conferido };
    if (next.game && next.game !== st.game && a.type !== 'LOAD_SAVE' && a.type !== 'NEW_GAME') {
      const liveWin = a.type === 'LIVE_COMMIT';
      const novas = checkAchievements(next.game, { liveWin });
      if (novas.length) {
        const txt = novas.map(n => `${n.icon} ${n.nome}`).join(', ');
        next = { ...next, toast: `Conquista desbloqueada: ${txt}!${next.toast ? ` ${next.toast}` : ''}` };
      }
    }
    // recusa não se desfaz: senão bastaria repetir a oferta até o outro time dizer sim
    const recusa = ((a.type === 'TRADE_PROPOSE' || a.type === 'TRADE_TRIPLA') && !next.game?.tradeLog[0]?.aceita) || (a.type === 'TRADE_CONTRA' && !a.aceitar) || (a.type === 'TRADE_PROPOSE' && !!next.game?.disputa)
      || ('playerId' in a && recusas(next.game, a.playerId) !== recusas(st.game, a.playerId) && !next.game?.players.some(p => p.id === a.playerId && !p.recusou));
    const label = recusa ? undefined : UNDOABLE[a.type];
    if (label && next.game !== st.game && st.game) {
      const id = 'playerId' in a ? a.playerId : null;
      const nome = id ? (st.game.players.find(p => p.id === id) ?? st.game.faPool.find(p => p.id === id))?.nome : null;
      return { ...next, undo: { label: nome ? `${label} de ${nome}` : label, game: st.game } };
    }
    if (!KEEPS_UNDO.has(a.type) && next.game !== st.game && st.undo) return { ...next, undo: null };
    return next;
  } catch (e) {
    console.error('TAG — erro na ação', a.type, e);
    return { ...st, sim: null, toast: 'Algo deu errado na simulação (save preservado).' };
  }
}

const MODO_TOAST: Record<ModoPartida, string> = {
  assistir: 'Modo assistir: a partida corre sem parar e o coordenador decide tudo.',
  criticos: 'Momentos críticos: o jogo só para nas decisões que mais pesam.',
  completo: 'Controle completo: você chama cada jogada e toma todas as decisões da partida.',
};

const Ctx = createContext<{ st: StoreState; dispatch: Dispatch<Action> } | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [st, dispatch] = useReducer(reducer, null, (): StoreState => ({
    game: null,
    screen: 'home',
    slotId: null,
    mudos: (() => {
      try { const l = JSON.parse(localStorage.getItem('tagm-mudos') ?? '{}'); const ok = (x: unknown) => Array.isArray(x) ? x.filter((y): y is Pergunta => y in PERGUNTAS) : undefined; return { criticos: ok(l?.criticos), completo: ok(l?.completo) }; } catch { return {}; }
    })(),
    modoJogo: (() => {
      try {
        const m = localStorage.getItem('tagm-modo');
        if (m === 'assistir' || m === 'criticos' || m === 'completo') return m;
        return localStorage.getItem('tagm-live') === '1' ? 'criticos' : 'assistir';
      } catch { return 'assistir'; }
    })(),
    toast: null,
  }));

  useEffect(() => { if (st.slotId) protegerSaves(); }, [st.slotId]);

  // autosave: agrupa cliques seguidos e avisa se o navegador recusar (cota cheia)
  useEffect(() => {
    if (!st.game || !st.slotId) return;
    const game = st.game, slot = st.slotId;
    const t = setTimeout(() => {
      writeSlot(slot, game).then(ok => { dispatch({ type: 'SAVE_STATUS', ok }); marcarMudou(slot); });
    }, 500);
    return () => clearTimeout(t);
  }, [st.game, st.slotId]);

  // backup automático antes do draft: um save separado, para refazer as escolhas
  const prevGame = useRef<GameState | null>(null);
  useEffect(() => {
    const prev = prevGame.current;
    prevGame.current = st.game;
    if (!st.game || !st.slotId || !prev) return;
    if (!prev.draftState && st.game.draftState && prev.settings.temporada === st.game.settings.temporada)
      { const id = `${st.slotId}-draft`; writeSlot(id, prev, 'Backup antes do draft').then(() => marcarMudou(id)); }
  }, [st.game, st.slotId]);

  // auto-dismiss toast
  useEffect(() => {
    if (!st.toast) return;
    const t = setTimeout(() => dispatch({ type: 'TOAST_CLEAR' }), 4000);
    return () => clearTimeout(t);
  }, [st.toast]);

  const value = useMemo(() => ({ st, dispatch }), [st]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useGame() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useGame fora do GameProvider');
  return v;
}
