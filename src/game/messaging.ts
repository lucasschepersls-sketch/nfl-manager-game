import { arrumar } from './texto';
import { soNoAnoQueVem, tempoFora } from './injuries';
import { vestiario } from './holdout';
import { registrarRamo } from './treinadores';
import { FOCUS_LABEL, INTENSIDADE_INFO, recomendacoesTreino, resumoTreino, textoAttrs, type ResultadoTreino } from './training';
/* ============================================================
 * 📧 Sistema de Mensagens / Inbox centralizado.
 * Substitui os toasts por mensagens persistentes + avaliação da
 * diretoria, demissão, recolocação e resultados Pro Bowl/Super Bowl.
 * Autocontido: importa apenas types/rng/tiebreakers (sem ciclo com season).
 * ============================================================ */

import type {
  CoachPerformance, GameResult, GameState, JobInterviewResponse, JobOpening, Message, MessageAction,
  MessageCategory, MessagePriority, PressResponse, Team, Entrevista, EntrevistaOpcao, EntrevistaPergunta, EntrevistaRival,
} from './types';
import { Rng, clamp } from './rng';
import { computeStandings, tabelaComSeeds } from './tiebreakers';
import { derrotasSeguidas } from './capitaes';
import { ATTR_FULL, genName, genNameUnico } from './data';
import { nomesStaff } from './offseason';
import { pacienciaReuniao } from './donoreuniao';
import { folgaDaPromessa } from './promessaDono';
import { donoDe } from './donos';
import { folgaDoDono } from './dono';
import { pacienciaDificuldade, semDemissao } from './dificuldade';
import { anotarMarco } from './linhaTempo';
import { activeOwnerGoal, ownerGoalScore } from './ownership';
import { applyPressTone, buildPressQuestions, lembrarReporter, mancheteResposta, perguntaIgnorada, postRedes, pressActions, pressPicks, resolvePressPromise, TONE_LABEL, type PressQuestion } from './press';

/* ---------- metadados de categoria (ícone, rótulo, cor) ---------- */
export const CATEGORY_META: Record<MessageCategory, { label: string; icon: string; color: string }> = {
  front_office: { label: 'Diretoria', icon: '🏢', color: 'var(--color-gold)' },
  training: { label: 'Treino', icon: '🏋️', color: 'var(--color-grass)' },
  injury: { label: 'Lesões', icon: '⚕️', color: 'var(--color-blood)' },
  trade: { label: 'Trocas', icon: '🔄', color: 'var(--color-ice)' },
  contract: { label: 'Contratos', icon: '✍️', color: 'var(--color-goldhi)' },
  agent: { label: 'Agentes', icon: '🤝', color: 'var(--color-ice)' },
  scouting: { label: 'Scouting', icon: '🔍', color: 'var(--color-grass)' },
  media: { label: 'Mídia', icon: '📰', color: 'var(--color-dim)' },
  pro_bowl: { label: 'Pro Bowl', icon: '⭐', color: 'var(--color-goldhi)' },
  super_bowl: { label: 'Super Bowl', icon: '🏆', color: 'var(--color-gold)' },
  job: { label: 'Carreira', icon: '💼', color: 'var(--color-blood)' },
};

export const PRIORITY_META: Record<MessagePriority, { label: string; color: string }> = {
  urgent: { label: 'URGENTE', color: 'var(--color-blood)' },
  normal: { label: 'Normal', color: 'var(--color-gold)' },
  low: { label: 'Baixa', color: 'var(--color-faint)' },
};

export interface NewsContext {
  priority?: 'high' | 'normal' | 'low';
  teamIds?: string[];
  playerIds?: string[];
  matchId?: number;
}

const NEWS_HIGH_LABELS = new Set(['SUPER BOWL', 'ELIMINAÇÃO', 'APOSENTADORIAS', 'RFA PERDIDO', 'CAP']);

/** Notícia de rotina só entra se tocar seu time ou um rival de divisão; as grandes da liga entram sempre. */
export function interessa(s: GameState, ids: (string | null | undefined)[]): boolean {
  const eu = s.teams.find(t => t.id === s.userTeam);
  return !!eu && ids.some(id => { const t = s.teams.find(x => x.id === id); return !!t && t.conf === eu.conf && t.div === eu.div; });
}

/** Publica uma manchete com contexto de temporada e impede duplicatas na mesma semana. */
export function publishNews(s: GameState, rotulo: string, texto: string, context: NewsContext = {}): void {
  texto = arrumar(texto);
  const same = s.news.find(n => n.rotulo === rotulo && n.texto === texto &&
    (n.season ?? s.settings.temporada) === s.settings.temporada &&
    (n.week ?? s.settings.semana) === s.settings.semana);
  if (same) return;
  const id = s.news.reduce((max, item) => Math.max(max, item.id), 0) + 1;
  s.news.unshift({
    id,
    rotulo,
    texto,
    season: s.settings.temporada,
    week: s.settings.semana,
    createdAt: Date.now(),
    priority: context.priority ?? (NEWS_HIGH_LABELS.has(rotulo) ? 'high' : 'normal'),
    teamIds: context.teamIds,
    playerIds: context.playerIds,
    matchId: context.matchId,
  });
  if (s.news.length > 300) s.news.length = 300;
}

/* ---------- helpers locais (evitam importar season.ts) ---------- */
const teamOf = (s: GameState, id: string): Team => s.teams.find(t => t.id === id)!;
const playersOf = (s: GameState, id: string) => s.players.filter(p => p.teamId === id);
const capUsed = (s: GameState, id: string) =>
  Math.round(playersOf(s, id).reduce((sum, p) => sum + p.salario, 0) * 10) / 10;

let seq = 0;
function nextId(s: GameState): number {
  const max = s.messages.reduce((m, x) => Math.max(m, x.id), 1000);
  seq++;
  return max + seq;
}

/* ---------- criação de mensagem ---------- */
export interface NotifyOpts {
  category: MessageCategory;
  sender: string;
  senderIcon?: string;
  subject: string;
  body: string;
  priority?: MessagePriority;
  dataPayload?: Record<string, unknown>;
  availableActions?: MessageAction[];
  alsoNews?: string; // rótulo para espelhar no feed de notícias
}

export function notify(s: GameState, o: NotifyOpts): Message {
  const msg: Message = {
    id: nextId(s),
    season: s.settings.temporada,
    week: s.settings.semana,
    category: o.category,
    priority: o.priority ?? 'normal',
    isRead: false,
    isArchived: false,
    isStarred: false,
    sender: o.sender,
    senderIcon: o.senderIcon ?? CATEGORY_META[o.category].icon,
    subject: arrumar(o.subject),
    body: arrumar(o.body),
    dataPayload: o.dataPayload,
    availableActions: o.availableActions?.map(a => ({ ...a, label: arrumar(a.label) })),
    createdAt: Date.now() + seq,
  };
  s.messages.unshift(msg);
  if (s.messages.length > 120) s.messages.length = 120; // teto de memória
  return msg;
}

/* ---------- boas-vindas (chamado no newGame) ---------- */
export function createWelcomeMessage(userTeamId: string, team: Team): Message {
  return {
    id: 1, season: 2026, week: 0,
    category: 'front_office', priority: 'normal',
    isRead: false, isArchived: false, isStarred: true,
    sender: 'Diretoria', senderIcon: '🏢',
    subject: `Bem-vindo ao ${team.cidade} ${team.nome}`,
    body: `A diretoria confia no seu trabalho para liderar o ${team.cidade} ${team.nome}. ` +
      `Seu desempenho será avaliado semanalmente em cinco frentes: campanha, playoffs, ` +
      `desenvolvimento de jogadores, gestão do teto salarial e relação com a mídia. ` +
      `Resultados ruins e avaliação baixa podem custar o seu cargo — mas uma boa temporada abre portas na liga.`,
    createdAt: Date.now(),
  };
}

/** Depois de uma temporada ruim, o dono exige a cabeça de um coordenador (o da pior unidade). */
export function ownerFiresCoordinator(s: GameState, rng: Rng): string | null {
  const tab = [...computeStandings(s).values()];
  const me = tab.find(r => r.teamId === s.userTeam);
  if (!me || !(me.wins + me.losses + me.ties)) return null;
  if (me.winPct > 0.36 || !rng.chance(0.65)) return null;
  const rankPf = [...tab].sort((a, b) => b.pf - a.pf).findIndex(r => r.teamId === s.userTeam);
  const rankPc = [...tab].sort((a, b) => a.pa - b.pa).findIndex(r => r.teamId === s.userTeam);
  const funcao = rankPf >= rankPc ? 'Coordenador Ofensivo' : 'Coordenador Defensivo';
  const c = s.staff.find(x => x.teamId === s.userTeam && x.funcao === funcao);
  if (!c) return null;
  c.teamId = '';
  s.staff.push({
    id: `st${nextId(s)}`, teamId: s.userTeam, nome: genNameUnico(rng, nomesStaff(s)), funcao,
    nivel: Math.max(1, c.nivel - 1), experiencia: rng.int(1, 6), salario: 0.8, bonus: 0, contrato: 1, moral: 60, estilo: c.estilo,
  });
  const unidade = funcao === 'Coordenador Ofensivo' ? `o ataque foi o ${rankPf + 1}º em pontos` : `a defesa foi a ${rankPc + 1}ª em pontos sofridos`;
  notify(s, {
    category: 'front_office', sender: donoDe(s, teamOf(s, s.userTeam)).nome, senderIcon: '👔', priority: 'urgent',
    subject: `${c.nome} demitido por ${donoDe(s, teamOf(s, s.userTeam)).nome}`,
    body: `Depois de ${me.wins}-${me.losses}${me.ties ? `-${me.ties}` : ''}, ${donoDe(s, teamOf(s, s.userTeam)).nome} não esperou: ${unidade} e ${c.nome} (${funcao}) está fora. Um interino assume; contrate um substituto no mercado de técnicos da offseason. Mais uma temporada assim e a pressão recai sobre você.`,
    availableActions: [{ id: 'goto-off', label: 'Mercado de técnicos', kind: 'goto', screen: 'offseason' }],
    alsoNews: 'DEMISSÃO',
  });
  return c.nome;
}

/* ---------- operações do inbox ---------- */
export function markRead(s: GameState, id: number): void {
  const m = s.messages.find(x => x.id === id);
  if (m && !m.isRead) { m.isRead = true; m.readAt = Date.now(); }
}
export function toggleStar(s: GameState, id: number): void {
  const m = s.messages.find(x => x.id === id);
  if (m) m.isStarred = !m.isStarred;
}
export function toggleArchive(s: GameState, id: number): void {
  const m = s.messages.find(x => x.id === id);
  if (m) m.isArchived = !m.isArchived;
}
export function removeMessage(s: GameState, id: number): void {
  s.messages = s.messages.filter(x => x.id !== id);
}
/** Mensagens informativas: sem ação pendente, não urgentes, sem estrela. A avaliação semanal já aparece no topo da caixa. */
export const isInformativa = (m: Message): boolean =>
  !m.isStarred && (m.priority !== 'urgent' || !!m.dataPayload?.perf) && !(m.availableActions ?? []).some(a => a.kind !== 'dismiss' && a.kind !== 'goto');
/** Arquiva informativas com mais de 1 semana. */
export function autoArchiveInfo(s: GameState, todas = false): number {
  const agora = s.settings.temporada * 40 + s.settings.semana;
  let n = 0;
  for (const m of s.messages) {
    if (m.isArchived || !isInformativa(m)) continue;
    const idade = Math.abs(agora - (m.season * 40 + m.week));
    // informativa não pede nada: sai da caixa depois de uma semana, lida ou não (vira histórico no arquivo)
    if (todas || idade >= 1) { m.isArchived = true; m.isRead = true; n++; }
  }
  return n;
}
/** Coletiva esperando sua resposta (fica na caixa e na tela Mídia). */
export const coletivaPendente = (m: Message): boolean => !!m.dataPayload?.pressConference && !!m.availableActions?.length;
/** Coletiva encerrada ou resumo de temporada: só aparece na tela Mídia. */
export const soNaMidia = (m: Message): boolean =>
  (!!m.dataPayload?.pressConference && !m.availableActions?.length) || (m.sender === 'Sala de imprensa' && m.senderIcon === '🗂️');

/* ================= avaliação da diretoria ================= */
export function evaluateCoach(s: GameState): CoachPerformance {
  const id = s.userTeam;
  const st = tabelaComSeeds(s);
  const me = st.get(id);
  const team = teamOf(s, id);

  // 1) campanha (35%)
  const winPct = me ? me.winPct : 0;
  const expectation = team.histCampanha?.[0] ?? 0.5;
  const winPctScore = clamp(Math.round(winPct * 100 + (winPct - expectation) * 40), 0, 100);

  // 2) progresso de playoffs (25%)
  let playoffProgressScore = 0;
  if (s.settings.fase === 'PO') {
    playoffProgressScore = clamp(60 + s.settings.semana * 10, 0, 100);
  } else if (me) {
    if (!(me.wins + me.losses + me.ties)) playoffProgressScore = 50;   // ninguém jogou: a ordem ainda não quer dizer nada
    else if (me.playoffSeed != null) playoffProgressScore = clamp(100 - (me.playoffSeed - 1) * 8, 55, 100);
    else playoffProgressScore = clamp(48 - me.gamesBehind * 2, 20, 48);
  }

  // 3) desenvolvimento de jogadores (15%)
  const young = playersOf(s, id).filter(p => (p.status !== 'PS' && p.status !== 'IR') && p.idade <= 25);
  const playing = young.filter(p => p.stats.jogos > 0).length;
  const devRatio = young.length ? playing / young.length : 0.5;
  const intensityBonus = s.trainingState.intensity === 'INTENSO' ? 12 : s.trainingState.intensity === 'NORMAL' ? 6 : 0;
  const playerDevelopmentScore = clamp(Math.round(devRatio * 80 + intensityBonus), 0, 100);

  // 4) gestão do cap (15%)
  const used = capUsed(s, id);
  const space = s.settings.cap - used;
  let capManagementScore = 100;
  if (space < 0) capManagementScore = clamp(Math.round(60 + space), 0, 60);      // estourado
  else if (space > 70) capManagementScore = 70;                                   // dinheiro parado
  else capManagementScore = clamp(Math.round(100 - Math.abs(space - 25)), 60, 100);

  // 5) relação com a mídia (10%) — moral do time + sequência recente
  const recentSeq = (me ? undefined : undefined); void recentSeq;
  const mediaRelationsScore = clamp(Math.round(team.moral), 0, 100);

  const ownerGoalRating = ownerGoalScore(s, id);
  const overallRating = Math.round(
    winPctScore * 0.30 + playoffProgressScore * 0.23 +
    playerDevelopmentScore * 0.13 + capManagementScore * 0.14 +
    mediaRelationsScore * 0.08 + ownerGoalRating * 0.12,
  );

  return {
    season: s.settings.temporada, week: s.settings.semana,
    winPctScore, playoffProgressScore, playerDevelopmentScore,
    capManagementScore, mediaRelationsScore, overallRating, ownerGoalScore: ownerGoalRating,
    isFired: false,
  };
}

/** Registra a avaliação semanal no histórico (teto de 60 entradas). */
export function recordCoachEvaluation(s: GameState): CoachPerformance {
  const perf = evaluateCoach(s);
  s.coachHistory.push(perf);
  if (s.coachHistory.length > 60) s.coachHistory.shift();
  return perf;
}

/* ================= demissão do usuário ================= */
export function checkUserFiring(s: GameState, rng: Rng): boolean {
  if (s.coachFired || s.settings.fase !== 'REG' || semDemissao(s)) return false;
  if (s.settings.semana < 8) return false; // dá tempo de engrenar
  const last = s.coachHistory[s.coachHistory.length - 1];
  if (!last) return false;
  void rng;
  // demissão determinística: avaliação abaixo de 30 após a semana 8
  const folga = (s.contratoTecnico?.paciencia ?? 0) + pacienciaReuniao(s) + folgaDaPromessa(s) + folgaDoDono(s) + pacienciaDificuldade(s);
  if (last.overallRating >= 30 - folga) return false;
  
  s.coachFired = true;
  anotarMarco(s, 'demitido', s.userTeam, `Demitido do ${teamOf(s, s.userTeam).cidade} ${teamOf(s, s.userTeam).nome}`);
  last.isFired = true;
  last.fireReason = 'Avaliação da diretoria abaixo de 30/100 — confiança esgotada.';
  const team = teamOf(s, s.userTeam);
  createCoachVacancy(s, s.userTeam, 'user_fired');
  notify(s, {
    category: 'job',
    sender: 'Diretoria',
    priority: 'urgent',
    subject: `Você foi demitido do ${team.cidade} ${team.nome}`,
    body: `Após ${s.settings.semana} semanas e uma avaliação de ${last.overallRating}/100, a diretoria decidiu ` +
      `encerrar seu ciclo. ${last.fireReason} Sua carreira continua: há vagas abertas na liga. ` +
      `Acesse a tela de Carreira para se candidatar a um novo comando.`,
    dataPayload: { perf: last },
    availableActions: [{ id: 'goto_jobs', label: 'Ver vagas abertas', kind: 'goto', screen: 'jobs' }],
  });
  // garante vagas no mercado para recolocação
  generateAiCoachFirings(s, rng, 3);
  return true;
}

/* ---------- demissão de FIM DE TEMPORADA (avaliação do ano completo) ---------- */
export function checkEndSeasonFiring(s: GameState, rng: Rng): boolean {
  if (s.coachFired || s.settings.fase !== 'OFF' || semDemissao(s)) return false;
  // média das avaliações da temporada
  const seasonEvals = s.coachHistory.filter(c => c.season === s.settings.temporada);
  if (!seasonEvals.length) return false;
  const avg = seasonEvals.reduce((a, c) => a + c.overallRating, 0) / seasonEvals.length;

  // campanha final
  const st = tabelaComSeeds(s);
  const me = st.get(s.userTeam);
  const winPct = me ? me.winPct : 0;
  const madePlayoffs = me ? me.playoffSeed != null : false;

  // não demite se foi aos playoffs ou avaliação média decente
  const folga = (s.contratoTecnico?.paciencia ?? 0) + pacienciaReuniao(s) + folgaDaPromessa(s) + folgaDoDono(s) + pacienciaDificuldade(s);
  if (madePlayoffs || avg >= 40 - folga) return false;
  // só demite com avaliação média baixa E campanha ruim (probabilístico)
  if (avg >= 35 - folga || winPct >= 0.3) return false;
  if (!rng.chance(0.7)) return false;

  s.coachFired = true;
  anotarMarco(s, 'demitido', s.userTeam, `Demitido do ${teamOf(s, s.userTeam).cidade} ${teamOf(s, s.userTeam).nome}`);
  const last = seasonEvals[seasonEvals.length - 1];
  if (last) { last.isFired = true; last.fireReason = 'Temporada abaixo das expectativas — avaliação média ' + Math.round(avg) + '/100.'; }
  const team = teamOf(s, s.userTeam);
  createCoachVacancy(s, s.userTeam, 'user_fired');
  notify(s, {
    category: 'job',
    sender: 'Diretoria',
    priority: 'urgent',
    subject: `Fim de temporada: você foi demitido do ${team.cidade} ${team.nome}`,
    body: `A diretoria fez o balanço da temporada ${s.settings.temporada} e, com uma avaliação média de ` +
      `${Math.round(avg)}/100 e aproveitamento de ${Math.round(winPct * 100)}%, decidiu encerrar seu ciclo. ` +
      `Sua carreira continua: há vagas abertas na liga para a próxima temporada.`,
    dataPayload: { perf: last ?? undefined },
    availableActions: [{ id: 'goto_jobs', label: 'Ver vagas abertas', kind: 'goto', screen: 'jobs' }],
  });
  generateAiCoachFirings(s, rng, 3);
  return true;
}

/* ================= vagas abertas (técnicos da IA demitidos) ================= */
function teamQualityOf(s: GameState, teamId: string): JobOpening['teamQuality'] {
  const st = computeStandings(s);
  const me = st.get(teamId);
  const hist = teamOf(s, teamId).histCampanha?.[0] ?? 0.5;
  const w = me ? me.winPct : hist;
  if (w >= 0.6) return 'contender';
  if (w >= 0.5) return 'playoff_team';
  if (w >= 0.35) return 'rebuilding';
  return 'disaster';
}
function rosterQualityOf(s: GameState, teamId: string): JobOpening['rosterQuality'] {
  const ativos = playersOf(s, teamId).filter(p => (p.status !== 'PS' && p.status !== 'IR'));
  const top = [...ativos].sort((a, b) => b.ovr - a.ovr).slice(0, 22);
  const avg = top.length ? top.reduce((a, p) => a + p.ovr, 0) / top.length : 60;
  if (avg >= 80) return 'elite';
  if (avg >= 72) return 'good';
  if (avg >= 64) return 'average';
  return 'poor';
}

export const ROSTER_QUALITY_LABEL: Record<JobOpening['rosterQuality'], string> = {
  elite: 'Elite',
  good: 'Bom',
  average: 'Regular',
  poor: 'Fraco',
};

function createCoachVacancy(s: GameState, teamId: string, reason: string): JobOpening | null {
  if (s.jobOpenings.some(job => job.teamId === teamId && !job.isFilled)) return null;
  const departing = s.staff.find(member => member.teamId === teamId && member.funcao === 'Técnico Principal');
  if (departing) {
    departing.teamId = '';
    if (!departing.isHuman) s.staff = s.staff.filter(member => member.id !== departing.id);
  }
  // interino segura o cargo até a franquia contratar (a promoção dispensa o interino)
  s.staff.push({
    id: `st${nextId(s)}`, teamId, nome: `${genName(new Rng(nextId(s)))} (interino)`, funcao: 'Técnico Principal',
    nivel: 1, experiencia: 3, salario: 0.8, bonus: 0, contrato: 1, moral: 55,
  });
  const quality = teamQualityOf(s, teamId);
  const roster = rosterQualityOf(s, teamId);
  const picks: number[] = [];
  for (let round = 0; round < 3; round++) {
    const row = s.pickOwners[round];
    if (row && row.some(cell => cell.owner === teamId && !cell.consumed)) picks.push(round + 1);
  }
  const expectations: JobOpening['expectations'] = quality === 'contender' ? 'win_now'
    : quality === 'playoff_team' ? 'develop_young_players' : 'rebuild';
  const payroll = s.players.filter(player => player.teamId === teamId)
    .reduce((total, player) => total + (player.contract?.capHits[0] ?? player.salario), 0);
  const opening: JobOpening = {
    id: nextId(s), season: s.settings.temporada, week: s.settings.semana, teamId, reason,
    teamQuality: quality, rosterQuality: roster,
    capSpace: Math.round((s.settings.cap - payroll) * 10) / 10,
    draftPicks: picks, expectations,
    pressureLevel: quality === 'disaster' ? 9 : quality === 'rebuilding' ? 6 : quality === 'playoff_team' ? 4 : 3,
    isFilled: false, filledByUser: false, weeksOpen: 0,
  };
  s.jobOpenings.unshift(opening);
  return opening;
}

export function generateAiCoachFirings(s: GameState, rng: Rng, forceMin = 0): number {
  if (s.settings.fase !== 'REG' || s.settings.semana < 4) return 0;
  let created = 0;
  const st = computeStandings(s);
  for (const t of s.teams) {
    if (t.id === s.userTeam) continue;
    if (s.jobOpenings.some(j => j.teamId === t.id && !j.isFilled)) continue; // já tem vaga
    const me = st.get(t.id);
    const winPct = me ? me.winPct : 0;
    const chance = winPct < 0.15 ? 0.18 : winPct < 0.25 ? 0.07 : 0;
    if (created < forceMin ? false : !rng.chance(chance)) continue;

    const opening = createCoachVacancy(s, t.id, 'fired_coach');
    if (!opening) continue;
    created++;
    notify(s, {
      category: 'media',
      sender: 'Mídia NFL',
      subject: `Técnico do ${t.cidade} ${t.nome} é demitido`,
      body: `Após uma campanha de ${Math.round(winPct * 100)}% de aproveitamento, o ${t.cidade} ${t.nome} ` +
        `dispensou seu treinador. A vaga está aberta e a diretoria busca um novo nome. ` +
        `Qualidade do elenco: ${ROSTER_QUALITY_LABEL[opening.rosterQuality]}. Se a vaga permanecer aberta por uma semana, a franquia preencherá o cargo por conta própria.`,
      priority: 'low',
      dataPayload: { teamId: t.id },
    });
  }
  return created;
}

/** "Black Monday": ao fim da temporada regular, campanhas ruins custam o emprego de técnicos da IA. */
export function blackMonday(s: GameState, rng: Rng): string[] {
  const st = computeStandings(s);
  const demitidos: string[] = [];
  for (const t of s.teams) {
    if (t.id === s.userTeam) continue;
    if (s.jobOpenings.some(j => j.teamId === t.id && !j.isFilled)) continue;
    const w = st.get(t.id)?.winPct ?? 0.5;
    const chance = w < 0.25 ? 0.65 : w < 0.36 ? 0.3 : 0;
    if (!rng.chance(chance)) continue;
    if (createCoachVacancy(s, t.id, 'fired_coach')) demitidos.push(t.sigla);
  }
  if (demitidos.length) publishNews(s, 'BLACK MONDAY', `${demitidos.length} técnico(s) demitido(s) após a temporada: ${demitidos.join(', ')}. Coordenadores da liga são os favoritos às vagas.`);
  return demitidos;
}

function staffCoachCandidates(s: GameState): GameState['staff'] {
  return s.staff.filter(member => member.teamId && member.funcao !== 'Técnico Principal' && !member.isHuman)
    .sort((a, b) => {
      const roleScore = (role: string) => role.startsWith('Coordenador') ? 100 : 0;
      return roleScore(b.funcao) + b.nivel * 10 + b.experiencia * 0.2
        - roleScore(a.funcao) - a.nivel * 10 - a.experiencia * 0.2;
    });
}

function promoteStaffToCoach(s: GameState, jobId: number, staffId: string, rng: Rng): { ok: boolean; msg: string } {
  const job = s.jobOpenings.find(opening => opening.id === jobId && !opening.isFilled);
  const candidate = s.staff.find(member => member.id === staffId);
  if (!job) return { ok: false, msg: 'Esta vaga já foi preenchida.' };
  if (!candidate || !candidate.teamId || candidate.funcao === 'Técnico Principal' || candidate.isHuman)
    return { ok: false, msg: 'Esse profissional não está disponível para promoção.' };

  const sourceTeamId = candidate.teamId;
  const formerRole = candidate.funcao;
  const oldCoach = s.staff.find(member => member.teamId === job.teamId && member.funcao === 'Técnico Principal');
  if (oldCoach) {
    if (oldCoach.nome.endsWith('(interino)')) s.staff = s.staff.filter(m => m.id !== oldCoach.id);
    else { oldCoach.teamId = ''; oldCoach.isHuman = false; }
  }
  candidate.teamId = job.teamId;
  candidate.funcao = 'Técnico Principal';
  candidate.contrato = Math.max(1, candidate.contrato);
  candidate.salario = Math.round(Math.max(candidate.salario, 1.2) * 10) / 10;
  candidate.moral = Math.min(95, candidate.moral + 8);
  job.isFilled = true;
  job.filledByUser = false;
  teamOf(s, job.teamId).moral = Math.max(teamOf(s, job.teamId).moral, 55);

  s.staff.push({
    id: `st${nextId(s)}`, teamId: sourceTeamId, nome: genNameUnico(rng, nomesStaff(s)), funcao: formerRole,
    // seu time fica com um interino; os outros contratam no mercado, com o mesmo leque de níveis do início da liga
    nivel: sourceTeamId === s.userTeam ? Math.max(1, candidate.nivel - 1) : rng.weighted([1, 2, 3, 4], [1, 4, 4, 1.5]), experiencia: rng.int(1, 8),
    salario: Math.round(Math.max(0.7, candidate.salario * 0.7) * 10) / 10,
    bonus: 0, contrato: 2, moral: 65,
  });
  const source = teamOf(s, sourceTeamId);
  const destination = teamOf(s, job.teamId);
  const ganhaPick = sourceTeamId !== job.teamId && formerRole.startsWith('Coordenador');
  if (ganhaPick) (s.compStaff ??= []).push({ teamId: sourceTeamId, nome: candidate.nome, para: job.teamId });
  if (sourceTeamId === s.userTeam) {
    if (job.teamId !== s.userTeam) registrarRamo(s, { id: candidate.id, nome: candidate.nome, cargo: formerRole.toLowerCase(), teamId: s.userTeam, ano: s.settings.temporada });
    notify(s, {
      category: 'job', sender: 'Diretoria', senderIcon: '🏢', priority: 'urgent',
      subject: `${candidate.nome} deixa a sua comissão`,
      body: `Seu ${formerRole.toLowerCase()} ${candidate.nome} aceitou ser técnico principal do ${destination.cidade} ${destination.nome}. Um interino assumiu a função; veja o mercado de técnicos na offseason para trazer alguém melhor.${ganhaPick ? ' Como compensação, você recebe uma escolha extra de 3ª rodada no próximo draft.' : ''}`,
      availableActions: [{ id: 'goto-staff', label: 'Ver comissão', kind: 'goto', screen: 'staff' }],
      alsoNews: 'COMISSÃO',
    });
  }
  notify(s, {
    category: 'job', sender: 'Mídia NFL',
    subject: `${destination.sigla} promove ${candidate.nome} a técnico principal`,
    body: `O ${destination.cidade} ${destination.nome} preencheu a vaga com uma promoção interna da liga. O ${source.cidade} ${source.nome} contratou um substituto para a comissão${ganhaPick ? ' e ganha uma escolha compensatória de 3ª rodada' : ''}.`,
    priority: 'normal', dataPayload: { teamId: job.teamId },
  });
  return { ok: true, msg: `${candidate.nome} assume o comando do ${destination.sigla}.` };
}

/** Fim da temporada: time sem técnico tenta levar seu coordenador de 4 ou 5 estrelas. A decisão é sua, até o fim das renovações. */
export function assediarCoordenador(s: GameState, rng: Rng): void {
  s.assedio = undefined;
  if (s.coachFired) return;
  const vagas = s.jobOpenings.filter(j => !j.isFilled && j.reason === 'fired_coach' && j.teamId !== s.userTeam && s.entrevista?.jobId !== j.id);
  const c = s.staff.filter(m => m.teamId === s.userTeam && m.funcao.startsWith('Coordenador') && m.nivel >= 4).sort((a, b) => b.nivel - a.nivel)[0];
  if (!vagas.length || !c || !rng.chance(c.nivel === 5 ? 0.7 : 0.4)) return;
  const job = rng.pick(vagas), t = teamOf(s, job.teamId);
  const salario = Math.round(c.salario * 1.5 * 10) / 10, bonus = Math.round(Math.max(3, c.salario * 2) * 10) / 10;
  s.assedio = { staffId: c.id, jobId: job.id, teamId: job.teamId, bonus, salario };
  notify(s, {
    category: 'job', sender: 'Diretoria', senderIcon: '🏢', priority: 'urgent',
    subject: `${t.sigla} quer ${c.nome} como técnico principal`,
    body: `O ${t.cidade} ${t.nome} demitiu o técnico e quer levar ${c.nome}, seu ${c.funcao.toLowerCase()} (${'★'.repeat(c.nivel)}).\n\n` +
      `• Segurar: bônus de $${bonus.toFixed(1)}M do caixa, salário de $${c.salario.toFixed(1)}M para $${salario.toFixed(1)}M por ano e contrato de 3 anos.\n` +
      `• Liberar: um interino assume, e você ganha uma escolha extra de 3ª rodada no próximo draft.\n\nSem resposta até você encerrar as renovações, ele vai embora.`,
    dataPayload: { assedio: c.id },
    availableActions: [
      { id: 'assedio_fica', label: `Segurar ($${bonus.toFixed(1)}M)`, kind: 'assedio', segurar: true },
      { id: 'assedio_vai', label: 'Liberar (+ pick de 3ª)', kind: 'assedio', segurar: false },
    ],
  });
}

export function resolverAssedio(s: GameState, segurar: boolean, rng: Rng): { ok: boolean; msg: string } {
  const a = s.assedio;
  if (!a) return { ok: false, msg: 'Essa proposta já foi resolvida.' };
  const c = s.staff.find(m => m.id === a.staffId && m.teamId === s.userTeam);
  const t = teamOf(s, s.userTeam);
  if (c && segurar && t.dinheiro < a.bonus) return { ok: false, msg: `Caixa insuficiente: o bônus é de $${a.bonus.toFixed(1)}M.` };
  s.assedio = undefined;
  let msg = 'O coordenador já não está na sua comissão; a proposta caiu.';
  if (c && segurar) {
    t.dinheiro = Math.round((t.dinheiro - a.bonus) * 100) / 100;
    c.salario = a.salario; c.contrato = Math.max(3, c.contrato); c.moral = Math.min(95, c.moral + 10);
    msg = `${c.nome} fica: bônus de $${a.bonus.toFixed(1)}M e contrato de ${c.contrato} anos.`;
    publishNews(s, 'COMISSÃO', `${c.nome} recusa o ${teamOf(s, a.teamId).sigla} e renova com o ${t.sigla}.`, { teamIds: [s.userTeam, a.teamId] });
  } else if (c) {
    msg = promoteStaffToCoach(s, a.jobId, c.id, rng).msg;
  }
  const m = s.messages.find(x => x.dataPayload?.assedio === a.staffId && x.availableActions?.length);
  if (m) { m.availableActions = undefined; m.isRead = true; m.body += `\n\n${msg}`; }
  // se ele ficou, o outro time contrata outra pessoa
  resolveCoachVacancies(s, rng, true);
  s.jobOpenings = s.jobOpenings.filter(j => j.isFilled || (s.coachFired && j.reason === 'user_fired'));
  return { ok: true, msg };
}

export function resolveCoachVacancies(s: GameState, rng: Rng, force = false): number {
  let filled = 0;
  for (const job of s.jobOpenings.filter(opening => !opening.isFilled
    && (force || (opening.weeksOpen ?? 0) >= 1)
    && s.assedio?.jobId !== opening.id
    && !(s.coachFired && opening.reason === 'user_fired')
    && !(s.entrevista && s.entrevista.jobId === opening.id && s.entrevista.resultado !== 'recusado'))) {
    const candidates = staffCoachCandidates(s);
    // Primeiro a franquia considera sua própria comissão; se não houver ninguém,
    // o mercado da liga oferece uma alternativa para a vaga não ficar aberta.
    const candidate = candidates.find(member => member.teamId === job.teamId) ?? candidates[0];
    if (!candidate) continue;
    closeJobInterview(s, job.id, 'A franquia encerrou o processo e avançou com uma solução interna.');
    const result = promoteStaffToCoach(s, job.id, candidate.id, rng);
    if (result.ok) filled++;
  }
  return filled;
}

function closeJobInterview(s: GameState, jobId: number, note: string): void {
  const pending = s.messages.find(message => message.dataPayload?.jobInterviewJobId === jobId
    && message.availableActions?.some(action => action.kind === 'job_interview'));
  if (!pending) return;
  pending.availableActions = undefined;
  pending.dataPayload = { ...pending.dataPayload, decision: 'closed' };
  pending.body += `\n\n${note}`;
}

function hireUserForJob(s: GameState, job: JobOpening): { ok: boolean; msg: string } {
  const team = teamOf(s, job.teamId);
  const oldTeam = teamOf(s, s.userTeam);
  const oldTeamId = s.userTeam;
  const humanCoach = s.staff.find(member => member.isHuman)
    ?? {
      id: `human-coach-${s.userTeam}`, teamId: oldTeamId, nome: 'Você', funcao: 'Técnico Principal' as const,
      nivel: 4, experiencia: 0, salario: 0, bonus: 0, contrato: 99, moral: 75, isHuman: true,
    };
  if (!s.staff.some(member => member.id === humanCoach.id)) s.staff.push(humanCoach);
  const displacedCoach = s.staff.find(member => member.teamId === job.teamId && member.funcao === 'Técnico Principal');
  if (displacedCoach && displacedCoach !== humanCoach) displacedCoach.teamId = '';
  if (humanCoach.teamId && humanCoach.teamId !== job.teamId) {
    const previousTeamId = humanCoach.teamId;
    humanCoach.teamId = '';
    createCoachVacancy(s, previousTeamId, 'human_left');
  }
  humanCoach.teamId = job.teamId;
  humanCoach.funcao = 'Técnico Principal';
  humanCoach.nome = 'Você';
  humanCoach.isHuman = true;
  job.isFilled = true;
  job.filledByUser = true;
  s.userTeam = job.teamId;
  anotarMarco(s, 'contratado', job.teamId, `Contratado pelo ${team.cidade} ${team.nome}`);
  s.coachFired = false;
  team.moral = Math.max(team.moral, 60);
  notify(s, {
    category: 'job', sender: 'Diretoria', senderIcon: '💼',
    subject: `Contratado! Você é o novo técnico do ${team.cidade} ${team.nome}`,
    body: `Após a entrevista, a diretoria escolheu seu projeto. Expectativa: ` +
      `${job.expectations === 'win_now' ? 'brigar pelo título agora' : job.expectations === 'rebuild' ? 'reconstruir o elenco' : 'desenvolver os jovens'}. ` +
      `Pressão do cargo: nível ${job.pressureLevel}/10. Você deixou o ${oldTeam.cidade} ${oldTeam.nome}. Boa sorte!`,
    priority: 'urgent',
    dataPayload: { teamId: job.teamId, expectations: job.expectations },
    availableActions: [{ id: 'goto_home', label: 'Assumir o comando', kind: 'goto', screen: 'home' }],
  });
  return { ok: true, msg: `✍️ Contratado pelo ${team.sigla}!` };
}

/* ================= recolocação (candidatura e entrevista) ================= */
function reacaoDe(fit: number): string {
  if (fit >= 8) return 'A diretoria trocou olhares de aprovação.';
  if (fit >= 3) return 'O dono acenou com a cabeça e anotou.';
  if (fit >= -2) return 'Anotaram sem demonstrar reação.';
  return 'O dono franziu a testa. Não era o que queria ouvir.';
}

function montarPerguntas(s: GameState, job: JobOpening): EntrevistaPergunta[] {
  const team = teamOf(s, job.teamId);
  const goal = activeOwnerGoal(s, job.teamId);
  const style = team.ownerStyle ?? 'balanced';
  const ambitious = !!goal && ['win_super_bowl', 'reach_super_bowl', 'win_division', 'make_playoffs'].includes(goal.kind);
  const dev = goal?.kind === 'develop_young_players';
  const op = (id: string, label: string, fit: number): EntrevistaOpcao => ({ id, label, fit: Math.round(fit), reacao: reacaoDe(Math.round(fit)) });
  const visao: EntrevistaPergunta = {
    tema: 'Visão',
    texto: dev ? 'Qual é seu plano para desenvolver o núcleo jovem?'
      : ambitious ? 'Como você transforma este elenco em candidato ao título?'
        : 'Como você equilibra resultado imediato, desenvolvimento e vestiário?',
    opcoes: [
      op('win_now', 'Vencer já: os melhores jogam e o plano muda semana a semana',
        (ambitious ? 9 : -3) + (job.expectations === 'win_now' ? 5 : 0) + (style === 'win_now' ? 4 : 0)),
      op('develop_youth', 'Desenvolver: snaps garantidos e planos individuais para os jovens',
        (dev ? 11 : 1) + (job.expectations !== 'win_now' ? 5 : -2) + (style === 'development' ? 4 : 0)),
      op('culture', 'Cultura: disciplina, identidade e um vestiário unido primeiro',
        (style === 'patient' || style === 'balanced' ? 6 : 1) + (team.moral < 55 ? 5 : 0)),
    ],
  };
  const elenco: EntrevistaPergunta = {
    tema: 'Elenco',
    texto: `Você tem ${fmtCap(job.capSpace)} de espaço no teto e ${job.draftPicks.length} pick(s) nas três primeiras rodadas. Por onde começa?`,
    opcoes: [
      op('fa', 'Free agency: usar o espaço no teto em veteranos prontos',
        (job.capSpace > 25 ? 7 : job.capSpace > 10 ? 2 : -5) + (job.expectations === 'win_now' ? 2 : 0)),
      op('draft', 'Draft: acumular escolhas e construir pela base',
        (job.expectations === 'win_now' ? -3 : 6) + (job.draftPicks.length >= 3 ? 3 : 0)),
      op('trocas', 'Trocas: transformar picks em peças para a janela atual',
        (job.expectations === 'win_now' ? 7 : -3) + (job.rosterQuality === 'elite' || job.rosterQuality === 'good' ? 3 : -2)),
    ],
  };
  const comissao: EntrevistaPergunta = {
    tema: 'Comissão',
    texto: 'E a comissão técnica? Mantém quem está aqui ou traz a sua gente?',
    opcoes: [
      op('manter', 'Manter a comissão atual e dar continuidade', team.moral >= 60 ? 6 : -2),
      op('trazer', 'Trazer meus coordenadores de confiança', (team.moral < 50 ? 7 : 1) + (style === 'win_now' ? 2 : 0)),
      op('promover', 'Promover assistentes da casa', (dev ? 5 : 1) + (style === 'patient' ? 4 : 0)),
    ],
  };
  return [visao, elenco, comissao];
}

function fmtCap(v: number): string { return `$${Math.round(v * 10) / 10}M`; }

export function chanceEntrevista(e: Entrevista): number {
  return clamp(Math.round(e.base + e.respostas.reduce((t, r) => t + r.fit, 0)), 8, 92);
}

export function applyToJob(s: GameState, jobId: number, rng: Rng): { ok: boolean; msg: string } {
  void rng;
  const job = s.jobOpenings.find(j => j.id === jobId && !j.isFilled);
  if (!job) return { ok: false, msg: 'Esta vaga não está mais disponível.' };
  const team = teamOf(s, job.teamId);
  if (s.entrevista && !s.entrevista.resultado) return { ok: false, msg: 'Conclua a entrevista em andamento antes de solicitar outra.' };
  if (s.entrevista?.resultado === 'oferta') return { ok: false, msg: 'Você tem uma proposta de contrato aberta.' };
  const previous = s.messages.find(message => message.dataPayload?.jobInterviewJobId === jobId);
  if (previous?.dataPayload?.decision === 'rejected') return { ok: false, msg: 'Este clube já tomou uma decisão sobre sua candidatura.' };
  if (s.messages.some(message => message.availableActions?.some(action => action.kind === 'job_interview')))
    return { ok: false, msg: 'Conclua sua entrevista em andamento antes de solicitar outra.' };

  const rivais: EntrevistaRival[] = staffCoachCandidates(s).filter(m => m.teamId !== s.userTeam).slice(0, 3)
    .map(m => ({ nome: m.nome, funcao: m.funcao, sigla: teamOf(s, m.teamId).sigla, nivel: m.nivel }));
  const rating = s.coachHistory[s.coachHistory.length - 1]?.overallRating ?? 55;
  const reputation = teamOf(s, s.userTeam).reputacao;
  const forcaRivais = rivais.length ? rivais.reduce((t, r) => t + r.nivel, 0) / rivais.length : 2;
  const base = 49 + (rating - 50) * 0.62 + (reputation - 50) * 0.12 - job.pressureLevel * 2.2 - (3 + forcaRivais * 1.5);
  s.entrevista = { jobId, teamId: job.teamId, etapa: 0, perguntas: montarPerguntas(s, job), respostas: [], base: Math.round(base), rivais };
  notify(s, {
    category: 'job', sender: 'Diretoria', senderIcon: '💼',
    subject: `Entrevista marcada: ${team.cidade} ${team.nome}`,
    body: `A diretoria quer ouvir seu projeto em três perguntas: visão, elenco e comissão. ${rivais.length} outro(s) candidato(s) disputam a vaga. A conversa acontece na tela Vagas.`,
    priority: job.pressureLevel >= 8 ? 'urgent' : 'normal',
    dataPayload: { jobInterviewJobId: jobId, interviewTeamId: team.id },
    availableActions: [{ id: 'goto_jobs', label: 'Ir para a entrevista', kind: 'goto', screen: 'jobs' }],
  });
  return { ok: true, msg: `Entrevista marcada com o ${team.sigla}.` };
}

export function responderEntrevista(s: GameState, opcaoId: string, rng: Rng): { ok: boolean; msg: string } {
  const e = s.entrevista;
  if (!e || e.resultado) return { ok: false, msg: 'Nenhuma entrevista em andamento.' };
  const job = s.jobOpenings.find(j => j.id === e.jobId && !j.isFilled);
  if (!job) { s.entrevista = undefined; return { ok: false, msg: 'A vaga foi preenchida antes do fim da entrevista.' }; }
  const pergunta = e.perguntas[e.etapa];
  const opcao = pergunta?.opcoes.find(o => o.id === opcaoId);
  if (!opcao) return { ok: false, msg: 'Opção inválida.' };
  e.respostas.push({ opcaoId, fit: opcao.fit, reacao: opcao.reacao });
  e.etapa++;
  if (e.etapa < e.perguntas.length) return { ok: true, msg: opcao.reacao };
  const chance = chanceEntrevista(e);
  e.chanceFinal = chance;
  const team = teamOf(s, job.teamId);
  const msg = s.messages.find(m => m.dataPayload?.jobInterviewJobId === e.jobId);
  if (rng.chance(chance / 100)) {
    e.resultado = 'oferta';
    if (msg) msg.dataPayload = { ...msg.dataPayload, decision: 'offer', hiringChance: chance };
    return { ok: true, msg: `O ${team.sigla} quer você! Escolha o contrato.` };
  }
  e.resultado = 'recusado';
  if (msg) { msg.dataPayload = { ...msg.dataPayload, decision: 'rejected', hiringChance: chance }; msg.availableActions = undefined; }
  const vencedor = e.rivais[0];
  notify(s, {
    category: 'job', sender: 'Diretoria', senderIcon: '💼',
    subject: `${team.sigla} escolheu outro candidato`,
    body: `Com ${chance}% de chance calculada, a diretoria preferiu ${vencedor ? `${vencedor.nome} (${vencedor.funcao}, ${vencedor.sigla})` : 'outro nome'}. Respostas alinhadas à meta do dono e à expectativa do cargo pesam mais.`,
    priority: 'normal', dataPayload: { teamId: team.id, interviewDecision: 'rejected' },
  });
  return { ok: false, msg: `O ${team.sigla} escolheu outro candidato (${chance}%).` };
}

export interface OpcaoContrato { id: 'longo' | 'padrao' | 'curto'; anos: number; paciencia: number; rotulo: string; desc: string; }
export function opcoesContrato(e: Entrevista): OpcaoContrato[] {
  const ops: OpcaoContrato[] = [
    { id: 'padrao', anos: 4, paciencia: 2, rotulo: '4 anos', desc: 'Equilíbrio: um pouco mais de paciência da diretoria.' },
    { id: 'curto', anos: 2, paciencia: -4, rotulo: '2 anos + bônus', desc: 'Aposta em você: elenco e torcida animados (+8 moral, +3 reputação), mas a diretoria cobra mais rápido.' },
  ];
  if ((e.chanceFinal ?? 0) >= 45) ops.unshift({ id: 'longo', anos: 5, paciencia: 6, rotulo: '5 anos garantidos', desc: 'Segurança: a diretoria tolera uma temporada ruim antes de demitir.' });
  return ops;
}

export function assinarContrato(s: GameState, id: OpcaoContrato['id']): { ok: boolean; msg: string } {
  const e = s.entrevista;
  if (!e || e.resultado !== 'oferta') return { ok: false, msg: 'Nenhuma proposta aberta.' };
  const job = s.jobOpenings.find(j => j.id === e.jobId && !j.isFilled);
  const opcao = opcoesContrato(e).find(o => o.id === id);
  if (!job || !opcao) { s.entrevista = undefined; return { ok: false, msg: 'A proposta expirou.' }; }
  const r = hireUserForJob(s, job);
  const team = teamOf(s, job.teamId);
  if (opcao.id === 'curto') { team.moral = Math.min(100, team.moral + 8); team.reputacao = Math.min(100, team.reputacao + 3); }
  s.contratoTecnico = { anos: opcao.anos, ate: s.settings.temporada + opcao.anos - 1, paciencia: opcao.paciencia, rotulo: opcao.rotulo };
  const msg = s.messages.find(m => m.dataPayload?.jobInterviewJobId === e.jobId);
  if (msg) msg.dataPayload = { ...msg.dataPayload, decision: 'hired' };
  s.entrevista = undefined;
  return r;
}

export function desistirEntrevista(s: GameState): void {
  if (!s.entrevista) return;
  const msg = s.messages.find(m => m.dataPayload?.jobInterviewJobId === s.entrevista!.jobId);
  if (msg && !s.entrevista.resultado) msg.availableActions = undefined;
  s.entrevista = undefined;
}

export function answerJobInterview(s: GameState, jobId: number, response: JobInterviewResponse, rng: Rng): { ok: boolean; msg: string } {
  const message = s.messages.find(item => item.dataPayload?.jobInterviewJobId === jobId
    && item.availableActions?.some(action => action.kind === 'job_interview' && action.response === response));
  const job = s.jobOpenings.find(item => item.id === jobId && !item.isFilled);
  if (!message) return { ok: false, msg: 'Esta entrevista já foi respondida.' };
  if (!job) {
    closeJobInterview(s, jobId, 'A vaga foi encerrada antes da conclusão da entrevista.');
    return { ok: false, msg: 'Esta vaga não está mais disponível.' };
  }

  const team = teamOf(s, job.teamId);
  const goal = activeOwnerGoal(s, team.id);
  const ownerStyle = team.ownerStyle ?? 'balanced';
  const ambitiousGoal = goal && ['win_super_bowl', 'reach_super_bowl', 'win_division', 'make_playoffs'].includes(goal.kind);
  const developmentGoal = goal?.kind === 'develop_young_players';
  const selectedAction = message.availableActions?.find(item => item.kind === 'job_interview' && item.response === response);
  if (!selectedAction) return { ok: false, msg: 'Esta opção de entrevista já não está disponível.' };
  let fit = 0;
  if (response === 'win_now') fit = (ambitiousGoal ? 13 : -3) + (job.expectations === 'win_now' ? 8 : 0) + (ownerStyle === 'win_now' ? 5 : 0);
  if (response === 'develop_youth') fit = (developmentGoal ? 16 : 2) + (job.expectations === 'develop_young_players' || job.expectations === 'rebuild' ? 9 : 0) + (ownerStyle === 'development' ? 5 : 0);
  if (response === 'culture') fit = (ownerStyle === 'patient' || ownerStyle === 'balanced' ? 9 : 3) + (team.moral < 55 ? 6 : 0);
  const rating = s.coachHistory[s.coachHistory.length - 1]?.overallRating ?? 55;
  const reputation = teamOf(s, s.userTeam).reputacao;
  const otherCandidates = 2 + Math.min(3, Math.floor(job.pressureLevel / 3));
  const baseChance = 49 + (rating - 50) * 0.62 + (reputation - 50) * 0.12
    - job.pressureLevel * 2.2 - otherCandidates * 2;
  const chanceWithoutResponse = clamp(Math.round(baseChance), 8, 91);
  const chance = clamp(Math.round(baseChance + fit), 8, 91);
  const responseChanceEffect = chance - chanceWithoutResponse;
  const selected = rng.chance(chance / 100);
  message.availableActions = undefined;
  message.dataPayload = {
    ...message.dataPayload, chosenResponse: response, chosenResponseText: selectedAction.label,
    decision: selected ? 'hired' : 'rejected', responseChanceEffect, hiringChance: chance,
  };
  const effectLabel = responseChanceEffect > 0 ? `+${responseChanceEffect}` : `${responseChanceEffect}`;
  message.body += `\n\nSua proposta: “${selectedAction.label}”. Efeito da resposta: ${effectLabel} ponto(s) percentual(is) na chance de contratação. Chance final: ${chance}%.`;

  if (selected) {
    const result = hireUserForJob(s, job);
    return result;
  }
  notify(s, {
    category: 'job', sender: 'Diretoria', senderIcon: '💼',
    subject: `Decisão do ${team.cidade} ${team.nome}: outro nome foi escolhido`,
    body: `A diretoria agradeceu pela entrevista. Sua proposta — “${selectedAction.label}” — foi considerada. Mesmo com ${chance}% de chance calculada, o clube optou por outro candidato, mais alinhado à meta "${goal?.title ?? 'construir uma equipe competitiva'}" e à pressão atual do cargo.`,
    priority: 'normal', dataPayload: { teamId: team.id, interviewDecision: 'rejected' },
  });
  return { ok: false, msg: `A diretoria do ${team.sigla} escolheu outro candidato.` };
}

/* ================= Pro Bowl (por conferência) ================= */
export interface ProBowlPick { playerId: string; nome: string; pos: string; sigla: string; starter: boolean; }

/** Monta os elencos do Pro Bowl separados por conferência (AFC / NFC). */
export function proBowlRosterByConference(s: GameState): { afc: ProBowlPick[]; nfc: ProBowlPick[] } {
  const afc: ProBowlPick[] = []; const nfc: ProBowlPick[] = [];
  for (const v of s.probowl.votes) {
    if (s.settings.temporada !== v.season) continue;
    if (!v.isStarter && !v.isReserve) continue;
    const p = s.players.find(x => x.id === v.playerId);
    if (!p || !p.teamId) continue;
    const t = teamOf(s, p.teamId);
    const pick: ProBowlPick = { playerId: p.id, nome: p.nome, pos: p.pos, sigla: t.sigla, starter: !!v.isStarter };
    (t.conf === 'AFC' ? afc : nfc).push(pick);
  }
  const ord = (a: ProBowlPick, b: ProBowlPick) => Number(b.starter) - Number(a.starter) || a.pos.localeCompare(b.pos);
  return { afc: afc.sort(ord), nfc: nfc.sort(ord) };
}

export function sendProBowlResults(s: GameState): void {
  const mine = s.probowl.votes.filter(v => {
    if (s.settings.temporada !== v.season) return false;
    const p = s.players.find(x => x.id === v.playerId);
    return p && p.teamId === s.userTeam && (v.isStarter || v.isReserve);
  });
  const starters = mine.filter(v => v.isStarter);
  const reserves = mine.filter(v => v.isReserve);
  const { afc, nfc } = proBowlRosterByConference(s);
  notify(s, {
    category: 'pro_bowl',
    sender: 'Liga', senderIcon: '⭐',
    subject: mine.length
      ? `Pro Bowl: ${mine.length} jogador(es) do seu time selecionados!`
      : 'Pro Bowl: elencos definidos — nenhum atleta seu foi escolhido',
    body:
      `A votação de fãs, jogadores e técnicos, com pesos iguais e desempate pelo voto dos fãs, definiu os elencos do Pro Bowl da temporada ${s.settings.temporada}.\n\n` +
      `A seleção tem ${afc.length} atletas da AFC e ${nfc.length} da NFC. ` +
      (mine.length
        ? `Seu time terá ${starters.length} titular(es) e ${reserves.length} reserva(s).`
        : `Nenhum atleta do seu elenco foi selecionado.`),
    priority: mine.length ? 'normal' : 'low',
    dataPayload: {
      afc, nfc,
      starters: starters.map(v => ({ playerId: v.playerId, nome: s.players.find(x => x.id === v.playerId)?.nome ?? '—' })),
      reserves: reserves.map(v => ({ playerId: v.playerId, nome: s.players.find(x => x.id === v.playerId)?.nome ?? '—' })),
    },
    availableActions: [{ id: 'view-pro-bowl', label: 'Ver seleções e votação', kind: 'goto', screen: 'probowl' }],
  });
}

/* ================= Super Bowl (com MVP e destaques) ================= */
export function sendSuperBowlMessage(s: GameState, champTeamId: string, result?: GameResult): void {
  const champ = teamOf(s, champTeamId);
  const isUser = champTeamId === s.userTeam;
  
  // detalhes da partida: placar, MVP e jogada do jogo (quando disponíveis)
  const mvp = result?.rich.story.mvp ?? null;
  const jogada = result?.rich.story.jogada ?? null;
  const placar = result ? `${result.placarCasa} × ${result.placarFora}` : '';
  const siglaCasa = result ? teamOf(s, result.casaId).sigla : '';
  const siglaFora = result ? teamOf(s, result.foraId).sigla : '';

  const detalhes: string[] = [];
  if (placar) detalhes.push(`Placar final: ${siglaCasa} ${result!.placarCasa} × ${result!.placarFora} ${siglaFora}.`);
  if (mvp) detalhes.push(`🏅 MVP do Super Bowl: ${mvp.nome} (${mvp.pos}) — ${mvp.linha}.`);
  if (jogada) detalhes.push(`⚡ Jogada do jogo: ${jogada.texto}`);

  const corpo = isUser
    ? `O ${champ.cidade} ${champ.nome} conquistou o título da temporada ${s.settings.temporada}! ` +
      `A diretoria, a torcida e a cidade celebram o seu trabalho. Seu nome entra para a história da franquia.`
    : `O ${champ.cidade} ${champ.nome} levantou o troféu da temporada ${s.settings.temporada}. ` +
      `A liga parabeniza o campeão. A próxima temporada começa em breve — prepare seu elenco.`;
  
  notify(s, {
    category: 'super_bowl',
    sender: 'Liga',
    senderIcon: '🏆',
    subject: isUser
      ? `🏆 CAMPEÕES! ${champ.cidade} ${champ.nome} vence o Super Bowl!`
      : `Super Bowl: ${champ.cidade} ${champ.nome} é o campeão da temporada ${s.settings.temporada}`,
    body: corpo + (detalhes.length ? `\n\n${detalhes.join('\n')}` : ''),
    priority: 'urgent',
    dataPayload: {
      champTeamId, temporada: s.settings.temporada, isUser,
      mvp: mvp ? { nome: mvp.nome, pos: mvp.pos, linha: mvp.linha } : null,
      jogada: jogada?.texto ?? null,
      placar: placar || null,
    },
    availableActions: isUser ? [{ id: 'goto_home', label: 'Celebrar com o time', kind: 'goto', screen: 'home' }] : undefined,
  });
}

/* ================= lesões graves ================= */
/** Só pede atenção quando a comissão não cobre: fora por 8 semanas ou mais, quarterback, ou nenhum reserva à altura. */
export function sendInjuryMessage(s: GameState, p: GameState['players'][number], weeks: number, tipo: string): void {
  const playerName = p.nome, pos = p.pos, fim = soNoAnoQueVem(s, weeks), prazo = fim ? 'pelo resto da temporada' : tempoFora(weeks);
  const sub = s.players.filter(x => x.teamId === p.teamId && x.id !== p.id && x.pos === p.pos && !x.lesao && !x.holdout && (x.status === 'RES' || x.status === 'TIT')).sort((a, b) => (a.status === 'RES' ? 0 : 1) - (b.status === 'RES' ? 0 : 1) || b.ovr - a.ovr)[0];
  const coberta = s.depthAuto !== false && weeks < 8 && pos !== 'QB' && sub?.status === 'RES' && p.ovr - sub.ovr <= 15;
  notify(s, {
    category: 'injury',
    sender: 'Departamento Médico',
    subject: `Lesão: ${playerName} fora ${prazo}`,
    body: `${playerName} (${pos}) sofreu ${tipo.toLowerCase()} e fica fora ${prazo}. ${fim ? 'Ele se recupera na offseason e começa a próxima temporada à disposição. ' : ''}` +
      (coberta ? `A comissão põe ${sub.nome} (${sub.ovr}) no lugar enquanto isso.` : `${sub?.status === 'RES' ? `O melhor reserva é ${sub.nome} (${sub.ovr}).` : 'Não há reserva saudável na posição.'} Vale olhar o mercado ou o practice squad.`),
    priority: weeks >= 4 && !coberta ? 'urgent' : 'normal',
    dataPayload: { playerName, pos, weeks, tipo },
    availableActions: [{ id: 'goto_dm', label: 'Ver departamento médico', kind: 'goto', screen: 'dm' }],
  });
}

/* ================= 1) BALANÇO DO TREINO ================= */
/** Fim da temporada: balanço do treino no ano (fica no centro de treinamento, não na caixa de mensagens). */
export function registrarBalancoTreino(s: GameState): void {
  const st = s.trainingState;
  const res = resumoTreino(s);
  if (!res.length) return;
  const meus = new Map(s.players.filter(p => p.teamId === s.userTeam).map(p => [p.id, p]));
  const top = [...res].filter(r => meus.has(r.playerId)).sort((a, b) => b.ovr - a.ovr || b.pontos - a.pontos).slice(0, 5);
  const totalPts = res.reduce((a, r) => a + r.pontos, 0), totalOvr = res.reduce((a, r) => a + Math.max(0, r.ovr), 0);
  const ind = res.filter(r => r.individual);
  const outros = res.filter(r => !r.individual && r.pontos > 0);
  const mediaInd = ind.length ? ind.reduce((a, r) => a + r.pontos, 0) / ind.length : 0;
  const mediaOut = outros.length ? outros.reduce((a, r) => a + r.pontos, 0) / outros.length : 0;
  const linhasInd = ind.map(r => {
    const alvo = st.planos?.[r.playerId];
    const noAlvo = alvo ? r.attrs[alvo] ?? 0 : 0;
    return `• ${r.nome} (${r.pos}): +${r.ovr} de OVR, ${r.pontos} pontos${alvo ? `, ${noAlvo} em ${ATTR_FULL[alvo]}` : ''}`;
  });
  const proximos = [...meus.values()].filter(p => p.idade <= 24 && p.pot - p.ovr >= 6 && !st.playersTraining.includes(p.id))
    .sort((a, b) => (b.pot - b.ovr) - (a.pot - a.ovr)).slice(0, 3);
  const lesoes = st.lesoesTreino?.length ?? 0;
  const conselhos: string[] = [];
  if (ind.length && mediaInd < mediaOut * 1.3) conselhos.push('O programa individual rendeu pouco acima dos outros: troque por jovens com mais espaço até o potencial.');
  if (proximos.length) conselhos.push(`Candidatos ao programa individual no próximo ano: ${proximos.map(p => `${p.nome} (${p.pos}, ${p.ovr}/${p.pot})`).join(', ')}.`);
  if (lesoes >= 3) conselhos.push(`${lesoes} lesões no treino: considere a intensidade normal ou leve na reta final.`);
  if (st.intensity === 'LEVE' && !lesoes) conselhos.push('Treino leve o ano todo poupou o elenco, mas custou evolução: experimente o normal.');
  conselhos.push(...recomendacoesTreino(s).slice(0, 1));
  const texto = [
      `O treino rendeu ${totalPts} pontos de atributo e +${totalOvr} de OVR somados no elenco (sem contar o envelhecimento da offseason).`,
      top.length ? `Quem mais evoluiu:\n${top.map(r => `• ${r.nome} (${r.pos}): +${r.ovr} OVR, ${textoAttrs(r.attrs)}`).join('\n')}` : '',
      ind.length ? `Programa individual (média ${mediaInd.toFixed(1)} pontos por jogador, contra ${mediaOut.toFixed(1)} dos demais):\n${linhasInd.join('\n')}` : '',
      conselhos.length ? `Para o próximo ano:\n${conselhos.map(c => `• ${c}`).join('\n')}` : '',
    ].filter(Boolean).join('\n\n');
  const bal = (st.balancos ??= []).filter(x => x.ano !== s.settings.temporada);
  bal.push({ ano: s.settings.temporada, texto });
  st.balancos = bal.slice(-5);
}

/** Coletivas de temporadas passadas viram um único resumo por temporada (as favoritadas ficam como estão). */
export function agruparColetivas(s: GameState): void {
  const atual = s.settings.temporada;
  const velhas = s.messages.filter(m => m.dataPayload?.pressConference && m.season < atual && !m.isStarred);
  if (!velhas.length) return;
  const porAno = new Map<number, Message[]>();
  for (const m of velhas) porAno.set(m.season, [...(porAno.get(m.season) ?? []), m]);
  const ids = new Set(velhas.map(m => m.id));
  s.messages = s.messages.filter(m => !ids.has(m.id));
  for (const [ano, lista] of [...porAno.entries()].sort((a, b) => a[0] - b[0])) {
    lista.sort((a, b) => a.week - b.week);
    const comFala = lista.map(m => ({ m, falas: [...m.body.matchAll(/Você: “([^”]*)”/g)].map(x => x[1]) })).filter(x => x.falas.length);
    const linhas = comFala.map(({ m, falas }) => `Semana ${m.week}, ${m.subject.replace(/^Coletiva /, '')}\n${falas.map(f => `  “${f}”`).join('\n')}`);
    const semFala = lista.length - comFala.length;
    const msg = notify(s, {
      category: 'media', sender: 'Sala de imprensa', senderIcon: '🗂️',
      subject: `Coletivas de ${ano}: ${lista.length} entrevistas`,
      body: `Resumo das coletivas da temporada ${ano}: você falou em ${comFala.length} de ${lista.length}.${semFala ? ` ${semFala} ficaram sem nenhuma resposta.` : ''}${linhas.length ? `\n\n${linhas.join('\n\n')}` : ''}`,
      priority: 'low',
    });
    msg.season = ano; msg.week = lista[lista.length - 1].week; msg.isRead = true;
  }
}

/* ========== avaliação e pressão da diretoria (resumo semanal único) ========== */
export function sendBoardUpdate(s: GameState, perf: CoachPerformance): void {
  const team = teamOf(s, s.userTeam);
  const ownerGoal = activeOwnerGoal(s, s.userTeam);
  const st = tabelaComSeeds(s);
  const me = st.get(s.userTeam);
  const seedTxt = me?.playoffSeed != null ? `zona de playoffs (seed #${me.playoffSeed})` : 'fora da zona de playoffs';
  const last = s.coachHistory[s.coachHistory.length - 2];
  const trend = last ? perf.overallRating - last.overallRating : 0;
  const trendTxt = trend > 0 ? `em alta (+${trend})` : trend < 0 ? `em queda (${trend})` : 'estável';

  const verdict = perf.overallRating >= 75 ? 'excelente'
    : perf.overallRating >= 55 ? 'sólido'
      : perf.overallRating >= 40 ? 'instável' : 'preocupante';
  let pressure: string;
  if (perf.overallRating >= 65) pressure = 'A diretoria está satisfeita e o clima é de confiança. Mantenha o ritmo.';
  else if (perf.overallRating >= 45) pressure = 'A diretoria acompanha de perto e espera evolução nas próximas semanas.';
  else pressure = 'A diretoria está impaciente. Uma sequência ruim pode colocar seu cargo em risco.';

  // a nota da semana sai no resumo da Visão Geral; mensagem só quando o cargo está em risco
  for (const m of s.messages) if (m.dataPayload?.perf && !m.isStarred) { m.isRead = true; m.isArchived = true; }   // a nota nova substitui a antiga
  if (perf.overallRating >= 40) return;
  notify(s, {
    category: 'front_office',
    sender: 'Diretoria', senderIcon: '🏢',
    subject: `Avaliação da diretoria — Semana ${perf.week}`,
    body:
      `A diretoria avaliou seu trabalho à frente do ${team.cidade} ${team.nome} como ${verdict}: ` +
      `${perf.overallRating}/100 (${trendTxt}).\n\n` +
      `• Campanha: ${perf.winPctScore}/100 — ${seedTxt}\n` +
      `• Playoffs: ${perf.playoffProgressScore}/100\n` +
      `• Desenvolvimento do elenco: ${perf.playerDevelopmentScore}/100\n` +
      `• Gestão do teto salarial: ${perf.capManagementScore}/100\n` +
      `• Relação com a mídia: ${perf.mediaRelationsScore}/100\n\n` +
      (ownerGoal ? `• Meta do dono — ${ownerGoal.title}: ${ownerGoal.progress}%\n\n` : '') +
      `${pressure}`,
    priority: perf.overallRating < 40 ? 'urgent' : 'low',
    dataPayload: { perf },
    availableActions: [{ id: 'goto_standings', label: 'Ver classificação', kind: 'goto', screen: 'classificacao' }],
  });
}

/** Coletiva pós-jogo: três perguntas montadas a partir da partida, respondidas uma de cada vez. */
/** Coletiva só em jogo grande ou crise: até 4 na temporada regular, com 3 semanas de folga entre elas, e todas as dos playoffs. */
export const MAX_COLETIVAS = 2;
export function motivoColetiva(s: GameState, r: GameResult, rivalry: boolean): string | null {
  const { fase, semana, temporada } = s.settings;
  if (fase === 'PO') return semana === 4 ? 'depois do Super Bowl' : 'depois de um jogo de playoff';
  const c = s.imprensa?.coletivas?.ano === temporada ? s.imprensa.coletivas : undefined;
  if (fase !== 'REG' || (c && (c.n >= MAX_COLETIVAS || semana - c.ult < 5))) return null;
  const casa = r.casaId === s.userTeam, saldo = (r.placarCasa - r.placarFora) * (casa ? 1 : -1), rival = casa ? r.foraId : r.casaId;
  const seq = derrotasSeguidas(s);
  if (seq >= 3) return `${seq} derrotas seguidas`;
  if (saldo <= -21) return 'uma derrota pesada';
  const x = computeStandings(s).get(rival);
  if (saldo > 0 && x && x.wins + x.losses + x.ties >= 6 && x.winPct >= 0.75) return 'vitória sobre um dos melhores da liga';
  // clássico só rende coletiva se foi decidido em uma posse, já na segunda metade
  return rivalry && semana >= 10 && Math.abs(saldo) <= 8 ? 'clássico decidido no fim' : null;
}

export function sendPostgameInterview(s: GameState, result: GameResult, rivalry: boolean, rng: Rng): void {
  const promessa = resolvePressPromise(s, result);
  if (promessa) {
    publishNews(s, 'ENTREVISTA', promessa, { teamIds: [s.userTeam] });
  }
  // coletiva antiga sem resposta se encerra: na caixa fica só a da semana
  for (const m of s.messages) if (coletivaPendente(m)) {
    const feitas = (m.dataPayload!.feitas as number[]) ?? [];
    ((m.dataPayload!.questions as PressQuestion[]) ?? []).forEach((q, i) => { if (!feitas.includes(i)) lembrarReporter(s, q.reporter, 'ignorada'); });
    m.availableActions = undefined; m.isRead = true;
    m.body += '\n\nA coletiva terminou com perguntas sem resposta.';
    m.dataPayload = { ...m.dataPayload, fase: 'fim', done: true };
  }
  const motivo = motivoColetiva(s, result, rivalry);
  if (!motivo) return;
  const ano = s.settings.temporada, { questions, won, empate, my, against, opp } = buildPressQuestions(s, result, rivalry, rng);
  const c = s.imprensa!.coletivas;
  s.imprensa!.coletivas = { ano, n: (c?.ano === ano ? c.n : 0) + (s.settings.fase === 'REG' ? 1 : 0), ult: s.settings.semana };
  const responder = Math.min(RESPOSTAS_COLETIVA, questions.length);
  notify(s, {
    category: 'media', sender: 'Sala de imprensa', senderIcon: '🎙️',
    subject: `Coletiva ${empate ? `após o empate com ${opp.sigla}` : won ? `após a vitória sobre ${opp.sigla}` : `após a derrota para ${opp.sigla}`} · ${my}–${against}`,
    body: `${motivo[0].toUpperCase()}${motivo.slice(1)}. Jogo contra ${opp.cidade} ${opp.nome}. ${questions.length === 1 ? '1 repórter levantou' : `${questions.length} repórteres levantaram`} a mão e há tempo para ${responder} resposta(s). Escolha a quem responder: o resto sai nas manchetes como pergunta que você evitou.`,
    priority: (!won && !empate && Math.abs(my - against) >= 20) || rivalry ? 'normal' : 'low',
    dataPayload: { pressConference: true, matchId: result.matchId, teamId: s.userTeam, outcome: won ? 'win' : empate ? 'tie' : 'loss', questions, fase: 'escolha', feitas: [], responder },
    availableActions: pressPicks(questions, []),
  });
}

const RESPOSTAS_COLETIVA = 2;

/** Escolhe a próxima pergunta a responder na coletiva. */
export function pickPressQuestion(s: GameState, messageId: number, idx: number): { ok: boolean; msg: string } {
  const message = s.messages.find(item => item.id === messageId && item.dataPayload?.pressConference === true);
  const qs = message?.dataPayload?.questions as PressQuestion[] | undefined;
  if (!message || !qs || message.dataPayload?.fase !== 'escolha' || !qs[idx]) return { ok: false, msg: 'Esta coletiva já terminou.' };
  const feitas = (message.dataPayload.feitas as number[]) ?? [];
  if (feitas.includes(idx)) return { ok: false, msg: 'Você já respondeu essa.' };
  const q = qs[idx];
  message.body += `\n\n${feitas.length + 1}. ${q.reporter ?? 'Repórter'}:\n“${q.q}”`;
  message.availableActions = pressActions(q, idx);
  message.dataPayload = { ...message.dataPayload, fase: 'resposta', atual: idx };
  return { ok: true, msg: `Pergunta de ${q.reporter ?? 'repórter'}.` };
}

export function answerPressResponse(s: GameState, messageId: number, response: PressResponse): { ok: boolean; msg: string } {
  const message = s.messages.find(item => item.id === messageId && item.dataPayload?.pressConference === true);
  if (!message) return { ok: false, msg: 'Esta entrevista já foi respondida.' };
  const qs = message.dataPayload?.questions as PressQuestion[] | undefined;
  if (!qs) return answerLegacyPress(s, messageId, response);
  if (message.dataPayload?.fase === undefined) return answerSequencial(s, message, qs, response);
  if (message.dataPayload.fase !== 'resposta') return { ok: false, msg: 'Escolha uma pergunta primeiro.' };
  const idx = message.dataPayload.atual as number;
  const q = qs[idx];
  const answer = q?.answers.find(item => item.tone === response);
  if (!q || !answer) return { ok: false, msg: 'Esta entrevista já foi respondida.' };
  const won = message.dataPayload.outcome === 'win';
  const efeito = applyPressTone(s, q, response, won);
  const manchete = mancheteResposta(s, q, answer.label);
  lembrarReporter(s, q.reporter, response);
  message.body += `\n\nVocê: “${answer.label}”\n→ ${efeito}`;
  const redes = postRedes(s, q, response);
  if (redes) { publishNews(s, 'REDES', redes, { teamIds: [s.userTeam] }); message.body += `\n📱 ${redes}`; }
  const feitas = [...((message.dataPayload.feitas as number[]) ?? []), idx];
  const responder = (message.dataPayload.responder as number) ?? RESPOSTAS_COLETIVA;
  const team = teamOf(s, s.userTeam);
  publishNews(s, 'ENTREVISTA', manchete, { teamIds: [team.id] });
  if (feitas.length < responder && feitas.length < qs.length) {
    message.availableActions = pressPicks(qs, feitas);
    message.dataPayload = { ...message.dataPayload, fase: 'escolha', feitas, atual: undefined };
    return { ok: true, msg: `${TONE_LABEL[response]}: ${efeito}. Escolha a próxima pergunta.` };
  }
  message.availableActions = undefined;
  message.dataPayload = { ...message.dataPayload, fase: 'fim', feitas, done: true };
  const semResposta = qs.filter((_, i) => !feitas.includes(i));
  const ignoradas = semResposta.map(x => perguntaIgnorada(s, x));
  for (const q2 of semResposta) {
    const r = postRedes(s, q2, 'ignorada');
    if (r) { ignoradas.push(`📱 ${r}`); }
  }
  if (ignoradas.length) {
    message.body += `\n\nSem resposta, nas manchetes:\n${ignoradas.map(x => x.startsWith('📱') ? x : `• ${x}`).join('\n')}`;
    for (const txt of ignoradas) publishNews(s, txt.startsWith('📱') ? 'REDES' : 'ENTREVISTA', txt.replace(/^📱 /, ''), { teamIds: [team.id] });
  }
  message.body += `\n\nFim da coletiva. Vestiário ${vestiario(s, team.id)} · reputação ${team.reputacao}.`;
  return { ok: true, msg: `${TONE_LABEL[response]}: ${efeito}. Coletiva encerrada.` };
}

/** Coletivas salvas no formato antigo: perguntas em sequência, todas respondidas. */
function answerSequencial(s: GameState, message: Message, qs: PressQuestion[], response: PressResponse): { ok: boolean; msg: string } {
  const step = (message.dataPayload?.step as number) ?? 0;
  const q = qs[step];
  const answer = q?.answers.find(item => item.tone === response);
  if (!q || !answer || !message.availableActions?.length) return { ok: false, msg: 'Esta entrevista já foi respondida.' };
  const won = message.dataPayload?.outcome === 'win';
  const efeito = applyPressTone(s, q, response, won);
  message.body += `\n\nVocê: “${answer.label}”\n→ ${efeito}`;
  const proxima = qs[step + 1];
  if (proxima) {
    message.body += `\n\n${step + 2}. ${proxima.reporter ?? 'Outro repórter'}:\n“${proxima.q}”`;
    message.availableActions = pressActions(proxima, step + 1);
    message.dataPayload = { ...message.dataPayload, step: step + 1 };
  } else {
    message.availableActions = undefined;
    message.dataPayload = { ...message.dataPayload, step: step + 1, done: true };
  }
  return { ok: true, msg: `${TONE_LABEL[response]}: ${efeito}.` };
}

function answerLegacyPress(s: GameState, messageId: number, response: PressResponse): { ok: boolean; msg: string } {
  const message = s.messages.find(item => item.id === messageId && item.dataPayload?.pressConference === true);
  const action = message?.availableActions?.find(item => item.kind === 'press_response' && item.response === response);
  if (!message || !action) return { ok: false, msg: 'Esta entrevista já foi respondida.' };
  const team = teamOf(s, s.userTeam);
  const teamMoralBefore = team.moral;
  const teamReputationBefore = team.reputacao;
  // o vestiário ouve a coletiva: elogiar une o grupo, expor jogadores racha
  team.quimica = clamp(team.quimica + (response === 'credit_team' ? 2 : response === 'accountability' ? 1 : -2), 0, 100);
  let playersAffected = 0;
  let playerMoraleChange = 0;
  if (response === 'accountability') {
    team.moral = clamp(team.moral + 2, 25, 95);
    team.reputacao = clamp(team.reputacao + 1, 0, 100);
  } else if (response === 'credit_team') {
    team.moral = clamp(team.moral + 1, 25, 95);
    for (const player of s.players.filter(item => item.teamId === s.userTeam && (item.status !== 'PS' && item.status !== 'IR') && item.stats.jogos > 0)) {
      const before = player.moral;
      player.moral = clamp(player.moral + 1, 25, 95);
      if (player.moral !== before) { playersAffected++; playerMoraleChange += player.moral - before; }
    }
  } else {
    team.moral = clamp(team.moral - 2, 25, 95);
    for (const player of s.players.filter(item => item.teamId === s.userTeam && (item.status !== 'PS' && item.status !== 'IR') && item.stats.jogos > 0)) {
      const before = player.moral;
      player.moral = clamp(player.moral - 1, 25, 95);
      if (player.moral !== before) { playersAffected++; playerMoraleChange += player.moral - before; }
    }
  }
  const teamMoralChange = team.moral - teamMoralBefore;
  const reputationChange = team.reputacao - teamReputationBefore;
  const signed = (value: number) => value > 0 ? `+${value}` : String(value);
  const effects = [`Moral da equipe ${signed(teamMoralChange)}`];
  if (reputationChange) effects.push(`reputação ${signed(reputationChange)}`);
  if (playersAffected) effects.push(`moral ${signed(playerMoraleChange / playersAffected)} em ${playersAffected} jogador(es) que atuaram`);
  const effectText = effects.join(' · ');
  message.availableActions = undefined;
  message.dataPayload = { ...message.dataPayload, chosenResponse: response, chosenResponseText: action.label, effects: { teamMoralChange, reputationChange, playersAffected, playerMoraleChange } };
  message.body += `\n\nSua resposta: “${action.label}”. Efeito: ${effectText}. Moral atual do time: ${team.moral}/100.`;
  publishNews(s, 'ENTREVISTA', `Na coletiva, o técnico do ${team.sigla} declarou: “${action.label}” Efeito: ${effectText}. Moral do time: ${team.moral}/100.`, { teamIds: [team.id] });
  return { ok: true, msg: 'Resposta registrada na coletiva.' };
}

/* ================= 6) OUTROS TIPOS DE MENSAGENS ================= */

/* --- Contrato / renovação --- */
export function sendContractMessage(s: GameState, playerName: string, pos: string, years: number, base: number): void {
  notify(s, {
    category: 'contract',
    sender: 'Agente do Jogador', senderIcon: '✍️',
    subject: `Contrato fechado: ${playerName}`,
    body: `${playerName} (${pos}) assinou por ${years} temporada(s) a $${base.toFixed(1)}M/ano. ` +
      `O acordo foi registrado na liga e o cap hit já está computado.`,
    priority: 'normal',
    dataPayload: { playerName, pos, years, base },
    availableActions: [{ id: 'goto_negociacoes', label: 'Ver contratos', kind: 'goto', screen: 'negociacoes' }],
  });
}

/* --- Troca confirmada --- */
export function sendTradeMessage(s: GameState, partnerSigla: string, gave: string, got: string): void {
  notify(s, {
    category: 'trade',
    sender: 'Escritório da Liga', senderIcon: '🔄',
    subject: `Troca confirmada com o ${partnerSigla}`,
    body: `A liga homologou a troca.\n\nVocê enviou: ${gave}\nVocê recebeu: ${got}\n\n` +
      `Jogadores recém-chegados precisam de algumas semanas para ganhar entrosamento.`,
    priority: 'normal',
    dataPayload: { partnerSigla, gave, got },
    availableActions: [{ id: 'goto_trades', label: 'Central de trocas', kind: 'goto', screen: 'trades' }],
  });
}

/* --- Contratação na free agency --- */
export function sendFreeAgentMessage(s: GameState, playerName: string, pos: string, ovr: number, salary: number): void {
  notify(s, {
    category: 'agent',
    sender: 'Agente do Jogador', senderIcon: '🤝',
    subject: `Reforço contratado: ${playerName}`,
    body: `${playerName} (${pos}, OVR ${ovr}) aceitou sua proposta de $${salary.toFixed(1)}M/ano ` +
      `e já está integrado ao elenco. Avalie o encaixe tático na próxima partida.`,
    priority: 'normal',
    dataPayload: { playerName, pos, ovr, salary },
    availableActions: [{ id: 'goto_elenco', label: 'Ver elenco', kind: 'goto', screen: 'elenco' }],
  });
}

/* --- Escolha no draft --- */
export function sendDraftMessage(s: GameState, round: number, playerName: string, pos: string, college: string): void {
  notify(s, {
    category: 'scouting',
    sender: 'Scout Chefe', senderIcon: '🔍',
    subject: `Draft: ${playerName} selecionado na rodada ${round}`,
    body: `O ${s.teams.find(t => t.id === s.userTeam)?.sigla} usou a escolha da rodada ${round} em ` +
      `${playerName} (${pos}), vindo de ${college}. O novato assinou por 4 temporadas. ` +
      `Desenvolva-o com snaps e treino para atingir o potencial projetado.`,
    priority: 'normal',
    dataPayload: { round, playerName, pos, college },
    availableActions: [{ id: 'goto_elenco', label: 'Ver elenco', kind: 'goto', screen: 'elenco' }],
  });
}

/* --- Marco / recorde de um jogador --- */
export function sendMilestoneMessage(s: GameState, playerName: string, feito: string): void {
  notify(s, {
    category: 'media',
    sender: 'Mídia NFL', senderIcon: '📰',
    subject: `${playerName} atinge novo marco`,
    body: `${playerName} ${feito}. A imprensa destaca o momento do atleta e a torcida celebra. ` +
      `A valorização do jogador no mercado tende a subir.`,
    priority: 'low',
    dataPayload: { playerName, feito },
  });
}
