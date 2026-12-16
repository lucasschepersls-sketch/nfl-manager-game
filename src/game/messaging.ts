/* ============================================================
 * 📧 Sistema de Mensagens / Inbox centralizado.
 * Substitui os toasts por mensagens persistentes + avaliação da
 * diretoria, demissão, recolocação e resultados Pro Bowl/Super Bowl.
 * Autocontido: importa apenas types/rng/tiebreakers (sem ciclo com season).
 * ============================================================ */

import type {
  CoachPerformance, GameResult, GameState, JobInterviewResponse, JobOpening, Message, MessageAction,
  MessageCategory, MessagePriority, PressResponse, Team,
} from './types';
import { Rng, clamp } from './rng';
import { computeStandings } from './tiebreakers';
import { genName } from './data';
import { activeOwnerGoal, ownerGoalScore } from './ownership';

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

/** Publica uma manchete com contexto de temporada e impede duplicatas na mesma semana. */
export function publishNews(s: GameState, rotulo: string, texto: string, context: NewsContext = {}): void {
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
    subject: o.subject,
    body: o.body,
    dataPayload: o.dataPayload,
    availableActions: o.availableActions,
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
export function markAllRead(s: GameState, category?: MessageCategory): void {
  for (const m of s.messages) {
    if (category && m.category !== category) continue;
    if (!m.isRead) { m.isRead = true; m.readAt = Date.now(); }
  }
}
export const unreadCount = (s: GameState): number => s.messages.filter(m => !m.isRead && !m.isArchived).length;
export const unreadByCategory = (s: GameState): Partial<Record<MessageCategory, number>> => {
  const out: Partial<Record<MessageCategory, number>> = {};
  for (const m of s.messages) {
    if (m.isRead || m.isArchived) continue;
    out[m.category] = (out[m.category] ?? 0) + 1;
  }
  return out;
};

/* ================= avaliação da diretoria ================= */
export function evaluateCoach(s: GameState): CoachPerformance {
  const id = s.userTeam;
  const st = computeStandings(s);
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
    if (me.playoffSeed != null) playoffProgressScore = clamp(100 - (me.playoffSeed - 1) * 8, 55, 100);
    else playoffProgressScore = clamp(40 - me.gamesBehind * 3, 0, 45);
  }

  // 3) desenvolvimento de jogadores (15%)
  const young = playersOf(s, id).filter(p => p.status !== 'PS' && p.idade <= 25);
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
  if (s.coachFired || s.settings.fase !== 'REG') return false;
  if (s.settings.semana < 8) return false; // dá tempo de engrenar
  const last = s.coachHistory[s.coachHistory.length - 1];
  if (!last) return false;
  void rng;
  // demissão determinística: avaliação abaixo de 30 após a semana 8
  if (last.overallRating >= 30) return false;
  
  s.coachFired = true;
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
  if (s.coachFired || s.settings.fase !== 'OFF') return false;
  // média das avaliações da temporada
  const seasonEvals = s.coachHistory.filter(c => c.season === s.settings.temporada);
  if (!seasonEvals.length) return false;
  const avg = seasonEvals.reduce((a, c) => a + c.overallRating, 0) / seasonEvals.length;

  // campanha final
  const st = computeStandings(s);
  const me = st.get(s.userTeam);
  const winPct = me ? me.winPct : 0;
  const madePlayoffs = me ? me.playoffSeed != null : false;

  // não demite se foi aos playoffs ou avaliação média decente
  if (madePlayoffs || avg >= 40) return false;
  // só demite com avaliação média baixa E campanha ruim (probabilístico)
  if (avg >= 35 || winPct >= 0.3) return false;
  if (!rng.chance(0.7)) return false;

  s.coachFired = true;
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
  const ativos = playersOf(s, teamId).filter(p => p.status !== 'PS');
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
  if (oldCoach) { oldCoach.teamId = ''; oldCoach.isHuman = false; }
  candidate.teamId = job.teamId;
  candidate.funcao = 'Técnico Principal';
  candidate.contrato = Math.max(1, candidate.contrato);
  candidate.salario = Math.round(Math.max(candidate.salario, 1.2) * 10) / 10;
  candidate.moral = Math.min(95, candidate.moral + 8);
  job.isFilled = true;
  job.filledByUser = false;
  teamOf(s, job.teamId).moral = Math.max(teamOf(s, job.teamId).moral, 55);

  s.staff.push({
    id: `st${nextId(s)}`, teamId: sourceTeamId, nome: genName(rng), funcao: formerRole,
    nivel: Math.max(1, candidate.nivel - 1), experiencia: rng.int(1, 8),
    salario: Math.round(Math.max(0.7, candidate.salario * 0.7) * 10) / 10,
    bonus: 0, contrato: 2, moral: 65,
  });
  const source = teamOf(s, sourceTeamId);
  const destination = teamOf(s, job.teamId);
  notify(s, {
    category: 'job', sender: 'Mídia NFL',
    subject: `${destination.sigla} promove ${candidate.nome} a técnico principal`,
    body: `O ${destination.cidade} ${destination.nome} preencheu a vaga com uma promoção interna da liga. O ${source.cidade} ${source.nome} contratou um substituto para a comissão.`,
    priority: 'normal', dataPayload: { teamId: job.teamId },
  });
  return { ok: true, msg: `${candidate.nome} assume o comando do ${destination.sigla}.` };
}

export function resolveCoachVacancies(s: GameState, rng: Rng, force = false): number {
  let filled = 0;
  for (const job of s.jobOpenings.filter(opening => !opening.isFilled
    && (force || (opening.weeksOpen ?? 0) >= 1)
    && !(s.coachFired && opening.reason === 'user_fired'))) {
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
export function applyToJob(s: GameState, jobId: number, rng: Rng): { ok: boolean; msg: string } {
  const job = s.jobOpenings.find(j => j.id === jobId && !j.isFilled);
  if (!job) return { ok: false, msg: 'Esta vaga não está mais disponível.' };
  const team = teamOf(s, job.teamId);
  const previousApplication = s.messages.find(message => message.dataPayload?.jobInterviewJobId === jobId);
  if (previousApplication?.availableActions?.some(action => action.kind === 'job_interview'))
    return { ok: false, msg: 'Você já tem uma entrevista pendente. Responda pela caixa de mensagens.' };
  if (previousApplication?.dataPayload?.decision === 'rejected')
    return { ok: false, msg: 'Este clube já tomou uma decisão sobre sua candidatura.' };
  if (s.messages.some(message => message.availableActions?.some(action => action.kind === 'job_interview')))
    return { ok: false, msg: 'Conclua sua entrevista em andamento antes de solicitar outra.' };

  const ownerGoal = activeOwnerGoal(s, job.teamId);
  const question = ownerGoal?.kind === 'develop_young_players'
    ? 'Qual é seu plano para desenvolver o núcleo jovem e dar espaço aos prospectos?'
    : ownerGoal?.kind === 'win_super_bowl' || ownerGoal?.kind === 'reach_super_bowl'
      ? 'Como você pretende transformar o elenco atual em um candidato ao título?'
      : 'Como você equilibrará resultados imediatos, desenvolvimento e identidade do vestiário?';
  const interviewOptions: { response: JobInterviewResponse; label: string }[] = ownerGoal?.kind === 'develop_young_players'
    ? [
      { response: 'develop_youth', label: 'Criar planos individuais e reservar snaps para os jovens' },
      { response: 'culture', label: 'Manter veteranos como mentores e promover competição saudável' },
      { response: 'win_now', label: 'Usar os melhores disponíveis para buscar vitórias imediatas' },
    ]
    : ownerGoal?.kind === 'win_super_bowl' || ownerGoal?.kind === 'reach_super_bowl'
      ? [
        { response: 'win_now', label: 'Ajustar o elenco para competir pelo título já nesta temporada' },
        { response: 'develop_youth', label: 'Desenvolver jovens sem abrir mão da janela competitiva atual' },
        { response: 'culture', label: 'Fortalecer disciplina e identidade antes de prometer resultados' },
      ]
      : [
        { response: 'win_now', label: 'Priorizar vitórias e ajustar o plano semana a semana' },
        { response: 'develop_youth', label: 'Equilibrar resultados com evolução dos jovens' },
        { response: 'culture', label: 'Construir uma identidade consistente e um vestiário unido' },
      ];
  notify(s, {
    category: 'job', sender: 'Diretoria', senderIcon: '💼',
    subject: `Entrevista: ${team.cidade} ${team.nome}`,
    body: `A diretoria convidou você para uma entrevista. Meta do dono: ${ownerGoal?.description ?? 'construir uma equipe competitiva'}. ` +
      `Há outros candidatos na disputa e a pressão do cargo é ${job.pressureLevel}/10.\n\n“${question}”\n\nEscolha como apresentará seu projeto. A decisão será comunicada pela franquia.`,
    priority: job.pressureLevel >= 8 ? 'urgent' : 'normal',
    dataPayload: { jobInterviewJobId: jobId, interviewTeamId: team.id },
    availableActions: interviewOptions.map(option => ({
      id: `interview_${option.response}`, label: option.label, kind: 'job_interview' as const, jobId, response: option.response,
    })),
  });
  void rng;
  return { ok: true, msg: `Convite para entrevista recebido do ${team.sigla}. Responda em Mensagens.` };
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
export function sendInjuryMessage(s: GameState, playerName: string, pos: string, weeks: number, tipo: string): void {
  notify(s, {
    category: 'injury',
    sender: 'Departamento Médico',
    subject: `Lesão: ${playerName} fora por ${weeks} semana(s)`,
    body: `${playerName} (${pos}) sofreu ${tipo.toLowerCase()} e ficará afastado por aproximadamente ${weeks} semana(s). ` +
      `Ajuste seu elenco e considere o mercado ou o practice squad para repor a posição.`,
    priority: weeks >= 4 ? 'urgent' : 'normal',
    dataPayload: { playerName, pos, weeks, tipo },
    availableActions: [{ id: 'goto_dm', label: 'Ver departamento médico', kind: 'goto', screen: 'dm' }],
  });
}

/* ================= 1) RELATÓRIO DE TREINO (substitui o toast) ================= */
export interface TrainingDelta { playerId: string; nome: string; improvements: Record<string, number>; }
export function sendTrainingReport(s: GameState, results: TrainingDelta[]): void {
  if (!results.length) return;
  const top = [...results]
    .map(r => ({ ...r, total: Object.values(r.improvements).reduce((a, b) => a + b, 0) }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 6);
  const lines = top.map(r =>
    `${r.nome}: ${Object.entries(r.improvements).map(([k, v]) => `${k} +${v}`).join(', ')} (total +${r.total})`);
  const intensity = s.trainingState.intensity;
  notify(s, {
    category: 'training',
    sender: 'Coordenação de Treino', senderIcon: '🏋️',
    subject: `Relatório de treino — ${results.length} jogador(es) evoluíram`,
    body:
      `Sessão de treino (${intensity.toLowerCase()}) concluída. Destaques da semana:\n\n${lines.join('\n')}\n\n` +
      `Jogadores com mais snaps em campo evoluem mais rápido. Ajuste a intensidade e o foco ` +
      `na tela de Táticas & Treino para direcionar o desenvolvimento do elenco.`,
    priority: 'low',
    dataPayload: { results: top, intensity },
    availableActions: [{ id: 'goto_taticas', label: 'Ajustar treino', kind: 'goto', screen: 'taticas' }],
  });
}

/* ========== avaliação e pressão da diretoria (resumo semanal único) ========== */
export function sendBoardUpdate(s: GameState, perf: CoachPerformance): void {
  const team = teamOf(s, s.userTeam);
  const ownerGoal = activeOwnerGoal(s, s.userTeam);
  const st = computeStandings(s);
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

/** Coletiva pós-jogo com pergunta contextual e uma decisão real do técnico. */
export function sendPostgameInterview(s: GameState, result: GameResult, rivalry: boolean, rng: Rng): void {
  const home = result.casaId === s.userTeam;
  const myScore = home ? result.placarCasa : result.placarFora;
  const opponentScore = home ? result.placarFora : result.placarCasa;
  const won = myScore > opponentScore;
  const margin = Math.abs(myScore - opponentScore);
  const myBox = home ? result.rich.casa : result.rich.fora;
  const opponentBox = home ? result.rich.fora : result.rich.casa;
  const opponent = teamOf(s, home ? result.foraId : result.casaId);
  const recent = s.matches.filter(match => match.jogada && match.fase === s.settings.fase
    && (match.casa === s.userTeam || match.fora === s.userTeam))
    .sort((a, b) => b.rodada - a.rodada).slice(1, 4);
  const recentLosses = recent.filter(match => {
    const score = match.casa === s.userTeam ? match.placarCasa! : match.placarFora!;
    const against = match.casa === s.userTeam ? match.placarFora! : match.placarCasa!;
    return score < against;
  }).length;

  type PressTopic = { subject: string; question: string };
  let topics: PressTopic[];
  let focus: 'rivalry' | 'close_loss' | 'heavy_loss' | 'bounce_back' | 'clean_win' | 'turnovers' | 'high_scoring' | 'general_win' | 'general_loss' = won ? 'general_win' : 'general_loss';
  if (rivalry) {
    focus = 'rivalry';
    topics = [
      { subject: 'Coletiva: jogo de rivalidade', question: `O que esse resultado contra ${opponent.sigla} representa para o vestiário?` },
      { subject: 'Clássico divisional: repercussão', question: `A rivalidade com ${opponent.cidade} ${opponent.nome} voltou a pesar. Como você avalia a resposta do time?` },
      { subject: 'Após o clássico', question: `A torcida tratava este confronto como decisivo. O que você leva da partida?` },
    ];
  } else if (!won && margin <= 7) {
    focus = 'close_loss';
    topics = [
      { subject: 'Coletiva: derrota apertada', question: `O ${s.teams.find(t => t.id === s.userTeam)!.sigla} teve chances de buscar o resultado. O que faltou no fim?` },
      { subject: 'Margem mínima, cobrança máxima', question: 'A partida escapou por poucos pontos. Que ajuste faria diferença?' },
      { subject: 'Sala de imprensa: decisão no detalhe', question: 'Você viu mais um problema de execução ou de tomada de decisão nesta derrota?' },
    ];
  } else if (!won && margin >= 20) {
    focus = 'heavy_loss';
    topics = [
      { subject: 'Coletiva: resposta após derrota pesada', question: 'Como você vai recuperar a confiança do elenco depois de uma atuação tão difícil?' },
      { subject: 'Crise em campo', question: 'A equipe ficou atrás cedo e não conseguiu reagir. O que muda já para a próxima semana?' },
      { subject: 'Cobrança no vestiário', question: 'A margem no placar foi grande. Você assume a responsabilidade ou cobra uma resposta do grupo?' },
    ];
  } else if (won && recentLosses >= 2) {
    focus = 'bounce_back';
    topics = [
      { subject: 'Coletiva: reação da franquia', question: 'A vitória interrompe uma sequência ruim. O que mudou na preparação desta semana?' },
      { subject: 'Vitória para virar a página', question: 'Esse resultado pode mudar o clima do vestiário? Como manter o embalo?' },
      { subject: 'Resposta sob pressão', question: 'O time precisava de uma resposta. O que mais te agradou na reação?' },
    ];
  } else if (myBox.tos === 0 && won) {
    focus = 'clean_win';
    topics = [
      { subject: 'Coletiva: jogo sem turnovers', question: 'Sua equipe cuidou muito bem da bola. Isso foi prioridade no plano de jogo?' },
      { subject: 'Vitória controlada', question: 'A disciplina com a bola foi decisiva. O que explica essa execução?' },
    ];
  } else if (myBox.tos >= 3 || opponentBox.tos >= 3) {
    focus = 'turnovers';
    topics = [
      { subject: 'Coletiva: batalha de turnovers', question: 'As perdas de posse mudaram o jogo. Como você avalia a segurança da bola?' },
      { subject: 'A posse em debate', question: 'O controle da bola foi determinante hoje. Como corrigir esse ponto?' },
    ];
  } else if (myScore + opponentScore >= 58) {
    focus = 'high_scoring';
    topics = [
      { subject: 'Coletiva: noite de muitos pontos', question: 'Os ataques dominaram. Você sai satisfeito com o desempenho ofensivo?' },
      { subject: 'Jogo aberto até o fim', question: 'O placar subiu rápido. O que você gostaria de ajustar defensivamente?' },
    ];
  } else {
    topics = [
      { subject: won ? 'Coletiva após a vitória' : 'Coletiva após a derrota', question: won ? 'Qual foi o principal fator para conquistar este resultado?' : 'Qual será a prioridade para corrigir o desempenho?' },
      { subject: won ? 'A palavra do técnico' : 'Análise do vestiário', question: won ? 'O que mais te agradou na atuação do grupo?' : 'O que você espera ver de diferente na próxima partida?' },
      { subject: 'Entrevista pós-jogo', question: 'Que mensagem você deixa para o elenco antes da próxima semana?' },
    ];
  }
  const topic = rng.pick(topics);
  const responseChoices: Record<typeof focus, Record<PressResponse, string>> = {
    rivalry: {
      accountability: 'Eu assumo a responsabilidade pelo resultado, seja qual for.',
      credit_team: 'O elenco respondeu à rivalidade com entrega; o mérito é do grupo.',
      challenge: 'Esse capítulo acabou; vamos corrigir o que falta para o próximo duelo.',
    },
    close_loss: {
      accountability: 'A decisão final passa por mim; vou rever como conduzi os minutos decisivos.',
      credit_team: 'O grupo lutou até o fim; precisamos apoiar quem esteve em campo.',
      challenge: 'Vamos treinar execução em terceiras descidas e situações de fim de jogo.',
    },
    heavy_loss: {
      accountability: 'Eu preciso preparar melhor o time e assumo essa derrota.',
      credit_team: 'O elenco precisa reagir unido; vou ajudá-lo a virar a página.',
      challenge: 'A execução precisa melhorar em todas as fases, e vamos cobrar isso no treino.',
    },
    bounce_back: {
      accountability: 'A preparação parte de mim; agora precisamos sustentar esse padrão.',
      credit_team: 'O mérito é do grupo; os jogadores responderam à sequência adversa.',
      challenge: 'Uma vitória não basta; vou cobrar consistência semana após semana.',
    },
    clean_win: {
      accountability: 'A segurança da bola foi uma prioridade que eu estabeleci.',
      credit_team: 'Os jogadores executaram o plano e protegeram a bola.',
      challenge: 'Vamos manter esse cuidado sem perder agressividade.',
    },
    turnovers: {
      accountability: 'Eu assumo parte da responsabilidade pelo controle da bola.',
      credit_team: 'O grupo precisa transformar cada posse em vantagem para o time.',
      challenge: 'Vamos reforçar decisões e segurança da bola já nos treinos.',
    },
    high_scoring: {
      accountability: 'Eu preciso avaliar melhor os ajustes defensivos durante o jogo.',
      credit_team: 'O ataque nos colocou em posição; vamos apoiar a defesa na resposta.',
      challenge: 'Vamos corrigir as coberturas e os ajustes defensivos.',
    },
    general_win: {
      accountability: 'A preparação começa comigo; esse resultado é responsabilidade coletiva.',
      credit_team: 'O grupo executou e merece o crédito por essa vitória.',
      challenge: 'Vamos usar a vitória como padrão e buscar mais consistência.',
    },
    general_loss: {
      accountability: 'A responsabilidade pela preparação começa comigo.',
      credit_team: 'O elenco precisa aprender com este jogo e se apoiar.',
      challenge: 'Vamos corrigir os erros de execução antes da próxima partida.',
    },
  };
  const choices = responseChoices[focus];
  const opponentTitle = `${opponent.cidade} ${opponent.nome}`;
  notify(s, {
    category: 'media', sender: 'Mídia NFL', senderIcon: '🎙️',
    subject: `${topic.subject} · ${myScore}–${opponentScore}`,
    body: `Na entrevista após o jogo contra ${opponentTitle}, a repórter pergunta:\n\n“${topic.question}”\n\nSua resposta vai moldar o tom da cobertura e a reação imediata do vestiário.`,
    priority: (!won && margin >= 20) || rivalry ? 'normal' : 'low',
    dataPayload: { pressConference: true, matchId: result.matchId, teamId: s.userTeam, outcome: won ? 'win' : 'loss' },
    availableActions: [
      { id: 'press_accountability', label: choices.accountability, kind: 'press_response', response: 'accountability' },
      { id: 'press_credit', label: choices.credit_team, kind: 'press_response', response: 'credit_team' },
      { id: 'press_challenge', label: choices.challenge, kind: 'press_response', response: 'challenge' },
    ],
  });
}

export function answerPressResponse(s: GameState, messageId: number, response: PressResponse): { ok: boolean; msg: string } {
  const message = s.messages.find(item => item.id === messageId && item.dataPayload?.pressConference === true);
  const action = message?.availableActions?.find(item => item.kind === 'press_response' && item.response === response);
  if (!message || !action) return { ok: false, msg: 'Esta entrevista já foi respondida.' };
  const team = teamOf(s, s.userTeam);
  const teamMoralBefore = team.moral;
  const teamReputationBefore = team.reputacao;
  const quimicaBefore = team.quimica;
  // o vestiário ouve a coletiva: elogiar une o grupo, expor jogadores racha
  team.quimica = clamp(team.quimica + (response === 'credit_team' ? 2 : response === 'accountability' ? 1 : -2), 0, 100);
  let playersAffected = 0;
  let playerMoraleChange = 0;
  if (response === 'accountability') {
    team.moral = clamp(team.moral + 2, 25, 95);
    team.reputacao = clamp(team.reputacao + 1, 0, 100);
  } else if (response === 'credit_team') {
    team.moral = clamp(team.moral + 1, 25, 95);
    for (const player of s.players.filter(item => item.teamId === s.userTeam && item.status !== 'PS' && item.stats.jogos > 0)) {
      const before = player.moral;
      player.moral = clamp(player.moral + 1, 25, 95);
      if (player.moral !== before) { playersAffected++; playerMoraleChange += player.moral - before; }
    }
  } else {
    team.moral = clamp(team.moral - 2, 25, 95);
    for (const player of s.players.filter(item => item.teamId === s.userTeam && item.status !== 'PS' && item.stats.jogos > 0)) {
      const before = player.moral;
      player.moral = clamp(player.moral - 1, 25, 95);
      if (player.moral !== before) { playersAffected++; playerMoraleChange += player.moral - before; }
    }
  }
  const teamMoralChange = team.moral - teamMoralBefore;
  const reputationChange = team.reputacao - teamReputationBefore;
  const signed = (value: number) => value > 0 ? `+${value}` : String(value);
  const effects = [`Moral da equipe ${signed(teamMoralChange)}`, `Química ${signed(team.quimica - quimicaBefore)}`];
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
