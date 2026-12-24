import type { GameState, OwnerGoal, OwnerGoalKind, OwnerStyle, Team } from './types';
import { PERSONA, personaDe } from './donos';
import { Rng, clamp } from './rng';
import { tabelaComSeeds } from './tiebreakers';
import { teamStrength } from './season';
import { cobrancaDoDono } from './dificuldade';

export const OWNER_STYLE_LABEL: Record<OwnerStyle, string> = {
  win_now: 'Ambicioso',
  patient: 'Paciente',
  development: 'Formador',
  balanced: 'Equilibrado',
};

/** O perfil da meta segue o jeito do dono. */
const styleFromId = (s: GameState, teamId: string): OwnerStyle => PERSONA[personaDe(s, teamId)].estilo;

export function ensureOwnerProfiles(s: GameState): void {
  for (const team of s.teams) team.ownerStyle = styleFromId(s, team.id);
}

function rosterStrength(s: GameState, teamId: string): number {
  const top = s.players.filter(player => player.teamId === teamId && (player.status !== 'PS' && player.status !== 'IR'))
    .sort((a, b) => b.ovr - a.ovr).slice(0, 22);
  return top.length ? top.reduce((sum, player) => sum + player.ovr, 0) / top.length : 55;
}

function youngCoreSize(s: GameState, teamId: string): number {
  return s.players.filter(player => player.teamId === teamId && (player.status !== 'PS' && player.status !== 'IR') && player.idade <= 25).length;
}

function goalDetails(kind: OwnerGoalKind, target: number): { title: string; description: string } {
  switch (kind) {
    case 'win_super_bowl': return { title: 'Conquistar o Super Bowl', description: 'Leve a franquia ao título da NFL nesta temporada.' };
    case 'reach_super_bowl': return { title: 'Chegar ao Super Bowl', description: 'Conquiste a conferência e dispute o título da NFL.' };
    case 'make_playoffs': return { title: 'Classificar-se aos playoffs', description: 'Garanta uma vaga na pós-temporada.' };
    case 'win_division': return { title: 'Conquistar a divisão', description: 'Termine a temporada como campeão da divisão.' };
    case 'win_games': return { title: `Vencer ${target} jogos`, description: `Alcance pelo menos ${target} vitórias e mostre evolução na temporada.` };
    case 'develop_young_players': return { title: 'Desenvolver o núcleo jovem', description: `Dê participação relevante a ${target} jogadores de até 25 anos (8 jogos ou mais cada).` };
  }
}

function createGoal(s: GameState, team: Team): OwnerGoal {
  const style = team.ownerStyle ?? styleFromId(s, team.id);
  const strength = rosterStrength(s, team.id);
  const young = youngCoreSize(s, team.id);
  const lastRecord = team.histCampanha?.[0] ?? 0.5;
  const priorGoal = s.ownerGoals?.find(goal => goal.teamId === team.id && goal.season === s.settings.temporada - 1);
  let kind: OwnerGoalKind;
  let target = 0;

  if (style === 'win_now') {
    kind = strength >= 82 && lastRecord >= 0.45 ? 'win_super_bowl'
      : strength >= 76 ? 'reach_super_bowl' : 'make_playoffs';
  } else if (style === 'development') {
    kind = young >= 8 ? 'develop_young_players' : strength >= 72 ? 'make_playoffs' : 'win_games';
    target = kind === 'develop_young_players' ? Math.min(6, Math.max(3, Math.round(young * 0.28))) : 7;
  } else if (style === 'patient') {
    kind = strength < 76 && young >= 7 ? 'develop_young_players' : 'win_games';
    target = kind === 'develop_young_players' ? 4 : Math.max(6, Math.min(9, Math.round(7 + (lastRecord - 0.4) * 5)));
  } else if (strength >= 83 && lastRecord >= 0.5) {
    kind = 'win_division';
  } else if (strength >= 74 || lastRecord >= 0.5) {
    kind = 'make_playoffs';
  } else if (young >= 9 && strength < 73) {
    kind = 'develop_young_players'; target = 4;
  } else {
    kind = 'win_games'; target = Math.max(6, Math.min(8, Math.round(6 + strength / 40)));
  }

  // A meta frustrada muda a conversa do dono: equipes em queda recebem uma
  // meta de recuperação mais realista, enquanto elencos fortes seguem cobrados.
  if (priorGoal?.status === 'missed' && strength < 75 && (kind === 'win_super_bowl' || kind === 'reach_super_bowl')) {
    kind = 'make_playoffs';
  }
  // o dono sabe em que lugar da liga está o elenco: time fraco não recebe cobrança de título (a dificuldade mexe na régua)
  const lugar = s.teams.filter(t => teamStrength(s, t.id) > teamStrength(s, team.id)).length + 1 + (team.id === s.userTeam ? cobrancaDoDono(s) : 0);
  if (lugar > 10 && (kind === 'win_super_bowl' || kind === 'reach_super_bowl' || kind === 'win_division')) kind = 'make_playoffs';
  if (lugar > 22 && kind === 'make_playoffs') { kind = 'win_games'; target = lugar > 28 ? 6 : 7; }
  const details = goalDetails(kind, target);
  return { teamId: team.id, season: s.settings.temporada, kind, ...details, target, progress: 0, status: 'active' };
}

export function activeOwnerGoal(s: GameState, teamId = s.userTeam): OwnerGoal | undefined {
  return s.ownerGoals?.find(goal => goal.teamId === teamId && goal.season === s.settings.temporada);
}

export function initializeOwnerGoals(s: GameState, rng?: Rng): void {
  ensureOwnerProfiles(s);
  s.ownerGoals ??= [];
  for (const team of s.teams) {
    if (!s.ownerGoals.some(goal => goal.teamId === team.id && goal.season === s.settings.temporada))
      s.ownerGoals.push(createGoal(s, team));
  }
}

/** Refaz a meta do usuário quando a dificuldade muda antes de a temporada valer. */
export function refazerMeta(s: GameState): void {
  const i = s.ownerGoals?.findIndex(g => g.teamId === s.userTeam && g.season === s.settings.temporada) ?? -1;
  if (i >= 0 && s.settings.fase === 'PRE' && s.reuniao?.temporada !== s.settings.temporada) s.ownerGoals![i] = createGoal(s, s.teams.find(t => t.id === s.userTeam)!);
}

export function rollOwnerGoalsForNextSeason(s: GameState, rng: Rng): void {
  s.ownerGoals ??= [];
  ensureOwnerProfiles(s);
  s.ownerGoals = s.ownerGoals.filter(goal => goal.season >= s.settings.temporada - 5);
  for (const team of s.teams) s.ownerGoals.push(createGoal(s, team));
}

function developmentProgress(s: GameState, teamId: string, target: number): number {
  const developed = s.players.filter(player => player.teamId === teamId && (player.status !== 'PS' && player.status !== 'IR')
    && player.idade <= 25 && player.stats.jogos >= 8).length;
  return target ? clamp(Math.round(developed / target * 100), 0, 100) : 100;
}

export function updateOwnerGoalProgress(s: GameState): void {
  if (!s.ownerGoals) return;
  const standings = tabelaComSeeds(s);
  for (const goal of s.ownerGoals.filter(item => item.season === s.settings.temporada && item.status === 'active')) {
    const row = standings.get(goal.teamId);
    if (!row) continue;
    const games = row.wins + row.losses + row.ties;
    const pace = games ? row.wins / games : 0;
    const playedShare = games / 18;
    switch (goal.kind) {
      case 'win_games': goal.progress = clamp(Math.round(row.wins / goal.target * 100), 0, 100); break;
      case 'develop_young_players': goal.progress = developmentProgress(s, goal.teamId, goal.target); break;
      case 'win_division': goal.progress = clamp(Math.round(50 + (0.5 - row.divRank) * 11 + pace * 20), 0, 95); break;
      case 'make_playoffs': goal.progress = clamp(Math.round(35 + (8 - row.confRank) * 5 + pace * 25 + playedShare * 10), 0, 95); break;
      case 'reach_super_bowl':
      case 'win_super_bowl': goal.progress = clamp(Math.round(pace * 40 + playedShare * 25 + (s.settings.fase === 'PO' ? s.settings.semana * 7 : 0)), 0, 95); break;
    }
  }
}

/** O time cumpriu esse objetivo na temporada? */
export const metaCumprida = (s: GameState, teamId: string, kind: OwnerGoalKind, season: number) => goalWasMet(s, { teamId, kind, season, target: 0 } as OwnerGoal);

function goalWasMet(s: GameState, goal: OwnerGoal): boolean {
  const row = tabelaComSeeds(s).get(goal.teamId);
  if (!row) return false;
  const champion = s.campeoes.some(entry => entry.temporada === goal.season && entry.teamId === goal.teamId);
  const reachedSuperBowl = s.bracket?.some(round => round.nome === 'Super Bowl'
    && round.jogos.some(game => game.casa === goal.teamId || game.fora === goal.teamId)) ?? false;
  switch (goal.kind) {
    case 'win_super_bowl': return champion;
    case 'reach_super_bowl': return reachedSuperBowl;
    case 'make_playoffs': return row.isPlayoffTeam;
    case 'win_division': return row.isDivisionChampion;
    case 'win_games': return row.wins >= goal.target;
    case 'develop_young_players': return developmentProgress(s, goal.teamId, goal.target) >= 100;
  }
}

export function finalizeOwnerGoals(s: GameState): OwnerGoal[] {
  if (!s.ownerGoals) return [];
  const current = s.ownerGoals.filter(goal => goal.season === s.settings.temporada && goal.status === 'active');
  for (const goal of current) {
    const achieved = goalWasMet(s, goal);
    goal.status = achieved ? 'achieved' : 'missed';
    goal.progress = achieved ? 100 : Math.min(99, goal.progress);
  }
  return current;
}

export function ownerGoalScore(s: GameState, teamId = s.userTeam): number {
  return activeOwnerGoal(s, teamId)?.progress ?? 50;
}
