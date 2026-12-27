/* Classificação, power rankings, storylines e estatísticas de time, extraído de season.ts. */
import type { Conf, GameState, PowerRankingEntry, TeamSeasonStats } from './types';
import { zeroTeamStats } from './types';
import { computeStandings, rankDivision, conferenceOrder, generatePlayoffBracket, type TeamStanding } from './tiebreakers';
import { teamById, teamStrength } from './season';
/* ================= classificação ================= */
export interface TableRow {
  desempate?: TeamStanding['desempate'];
  teamId: string; j: number; v: number; e: number; d: number;
  pf: number; pc: number; net: number; seq: string;
  /* métricas oficiais de desempate (NFL) — preenchidas via tiebreakers */
  winPct?: number; divPct?: number; confPct?: number;
  sov?: number; sos?: number;
  tiebreakNote?: string | null;
  tiebreakKey?: string;   // chave curta do critério de desempate (H2H, DIV, SOV…)
  gamesBehind?: number;   // jogos atrás do líder
  tiedAbove?: boolean;    // mesma campanha do time de cima
  divRec?: string;        // recorde dentro da divisão "4-2"
  isChamp?: boolean;
  seed?: number | null;
}
export { computeStandings, rankDivision, conferenceOrder, generatePlayoffBracket };
export function standings(s: GameState): TableRow[] {
  const rows: TableRow[] = s.teams.map(t => ({ teamId: t.id, j: 0, v: 0, e: 0, d: 0, pf: 0, pc: 0, net: 0, seq: '' }));
  const byId = new Map(rows.map(r => [r.teamId, r]));
  for (const m of s.matches) {
    // apenas partidas da temporada regular contam para a classificação
    if (m.fase !== 'REG') continue;
    if (!m.jogada || m.placarCasa == null || m.placarFora == null) continue;
    const rc = byId.get(m.casa)!; const rf = byId.get(m.fora)!;
    rc.j++; rf.j++;
    rc.pf += m.placarCasa; rc.pc += m.placarFora;
    rf.pf += m.placarFora; rf.pc += m.placarCasa;
    if (m.placarCasa > m.placarFora) { rc.v++; rf.d++; rc.seq += 'V '; rf.seq += 'D '; }
    else if (m.placarCasa < m.placarFora) { rf.v++; rc.d++; rf.seq += 'V '; rc.seq += 'D '; }
    else { rc.e++; rf.e++; rc.seq += 'E '; rf.seq += 'E '; }
  }
  for (const r of rows) { r.net = r.pf - r.pc; r.seq = r.seq.trim().split(' ').slice(-5).join(' '); }
  return rows;
}
/** Tabela da divisão ordenada pelos 15 tiebreakers oficiais da NFL. */
export function divisionTable(s: GameState, conf: Conf, div: number): TableRow[] {
  const st = computeStandings(s);
  const ordered = rankDivision(s, conf, div, st);
  const base = new Map(standings(s).map(r => [r.teamId, r]));
  return ordered.map((t: TeamStanding) => {
    const b = base.get(t.teamId)!;
    return {
      ...b,
      winPct: t.winPct, divPct: t.divPct, confPct: t.confPct,
      sov: t.sov, sos: t.sos,
      tiebreakNote: t.tiebreakNote ?? undefined, tiebreakKey: t.tiebreakKey, desempate: t.desempate,
      gamesBehind: t.gamesBehind, tiedAbove: t.tiedAbove,
      divRec: `${t.divWins}-${t.divLosses}${t.divTies ? `-${t.divTies}` : ''}`,
      isChamp: t.isDivisionChampion,
    };
  });
}

export interface LinhaVivo extends TableRow { /** vaga na conferência com os placares de agora (1 a 7) ou null */ vaga: number | null; /** posições ganhas (ou perdidas) na divisão desde o começo da rodada */ subiu: number }
type Placar = { matchId: string; pc: number; pf: number };
/** Cópia rasa do mundo com os jogos informados já encerrados nesses placares. */
export const comPlacares = (s: GameState, placares: Placar[]): GameState => { const p = new Map(placares.map(x => [x.matchId, x]));
  return { ...s, matches: s.matches.map(m => { const x = p.get(m.id); return x ? { ...m, jogada: true, placarCasa: x.pc, placarFora: x.pf } : m; }) }; };
export interface Confronto { seed: number; /** null quando folga na primeira rodada */ adv: string | null; advSeed: number | null; emCasa: boolean }
/** Quem o time enfrentaria na wild card se a temporada regular acabasse agora; null se ficaria fora. */
export function confrontoHoje(s: GameState, teamId: string): Confronto | null {
  const conf = s.teams.find(t => t.id === teamId)!.conf, { bye, matchups } = generatePlayoffBracket(s, conf);
  if (bye?.teamId === teamId) return { seed: 1, adv: null, advSeed: null, emCasa: true };
  const m = matchups.find(x => x.casaId === teamId || x.foraId === teamId); if (!m) return null;
  const casa = m.casaId === teamId; return { seed: casa ? m.seedCasa : m.seedFora, adv: casa ? m.foraId : m.casaId, advSeed: casa ? m.seedFora : m.seedCasa, emCasa: casa };
}
/** A divisão como ficaria se os jogos da rodada acabassem com os placares informados. */
export function divisaoAoVivo(s: GameState, placares: Placar[], conf: Conf, div: number): LinhaVivo[] {
  const agora = comPlacares(s, placares);
  const antes = divisionTable(s, conf, div).map(r => r.teamId), vagas = new Map(conferenceSeeds(agora, conf).map(x => [x.teamId, x.seed]));
  return divisionTable(agora, conf, div).map((r, i) => ({ ...r, vaga: vagas.get(r.teamId) ?? null, subiu: antes.indexOf(r.teamId) - i }));
}

/** Conferência inteira ordenada (campeões 1–4 + wild cards 5–7 + bolha), com GB e desempates. */
export function conferenceTable(s: GameState, conf: Conf): TableRow[] {
  const st = computeStandings(s);
  const ordered = conferenceOrder(s, conf, st);
  const base = new Map(standings(s).map(r => [r.teamId, r]));
  return ordered.map((t: TeamStanding) => {
    const b = base.get(t.teamId)!;
    return {
      ...b,
      winPct: t.winPct, divPct: t.divPct, confPct: t.confPct,
      sov: t.sov, sos: t.sos,
      tiebreakNote: t.tiebreakNote ?? undefined, tiebreakKey: t.tiebreakKey, desempate: t.desempate,
      gamesBehind: t.gamesBehind, tiedAbove: t.tiedAbove,
      divRec: `${t.divWins}-${t.divLosses}${t.divTies ? `-${t.divTies}` : ''}`,
      isChamp: t.isDivisionChampion, seed: t.playoffSeed,
    };
  });
}
/**
 * Seeds 1–7 da conferência pelos tiebreakers oficiais.
 * Regra de ouro: campeões de divisão (1–4) SEMPRE à frente dos wild cards (5–7).
 */
/** Por que cada time da chave (e o primeiro de fora) está atrás do time de cima. */
export function explicaChave(s: GameState, conf: Conf): { teamId: string; seed: number; texto: string }[] {
  const o = conferenceOrder(s, conf), sig = (id: string) => s.teams.find(t => t.id === id)!.sigla, camp = (t: TeamStanding) => `${t.wins}-${t.losses}${t.ties ? `-${t.ties}` : ''}`;
  return o.slice(1, 8).map((t, i) => {
    const a = o[i], d = t.desempate, melhor = t.winPct > a.winPct + 1e-9;
    const texto = i === 3 ? `atrás de ${sig(a.teamId)}, que venceu a divisão${melhor ? `, mesmo com campanha melhor (${camp(t)} contra ${camp(a)})` : ''}`
      : d ? `mesma campanha de ${sig(d.acima)}: ${fraseDesempate(d)}` : `campanha pior que a de ${sig(a.teamId)} (${camp(t)} contra ${camp(a)})`;
    return { teamId: t.teamId, seed: i + 2, texto: i === 6 ? `fora da chave, ${texto}` : texto };
  });
}
const CRITERIO: Record<string, string> = { h2h: 'no confronto direto', div: 'nos jogos na divisão', common: 'nos jogos contra os mesmos adversários', conf: 'nos jogos na conferência', sov: 'no aproveitamento dos times que venceu', sos: 'no aproveitamento dos times que enfrentou', confPtsRank: 'no saldo de pontos na conferência', confPtsFor: 'em pontos marcados na conferência', confPtsAgainst: 'em pontos sofridos na conferência', leaguePtsRank: 'no saldo de pontos', ptsFor: 'em pontos marcados', ptsAgainst: 'em pontos sofridos', net: 'no saldo de pontos', oppNet: 'no saldo dos adversários' };
/** "perde no confronto direto (0-1 contra 1-0)" */
export const fraseDesempate = (d: NonNullable<TeamStanding['desempate']>) => d.key === 'coin' ? 'empate em tudo, decidido por sorteio'
  : d.outros?.length ? `empate de ${d.outros.length + 2} times, com ${d.outros.map(x => x.toUpperCase()).join(' e ')}: ${d.key === 'h2h' ? 'nos jogos entre eles' : 'contra os mesmos adversários'}, tem ${d.meu} e ${d.acima.toUpperCase()} tem ${d.dele}` : `perde ${CRITERIO[d.key] ?? `em ${d.nota}`} (${d.meu} contra ${d.dele})`;
export function conferenceSeeds(s: GameState, conf: Conf): { teamId: string; seed: number }[] {
  return conferenceOrder(s, conf)
    .filter(t => t.playoffSeed != null)
    .sort((a, b) => a.playoffSeed! - b.playoffSeed!)
    .map(t => ({ teamId: t.teamId, seed: t.playoffSeed! }));
}
export function playoffZone(s: GameState, conf: Conf): Set<string> {
  return new Set(conferenceSeeds(s, conf).map(x => x.teamId));
}

export function generatePowerRankings(s: GameState): PowerRankingEntry[] {
  const table = standings(s);
  const scoreFor = (teamId: string) => {
    const row = table.find(x => x.teamId === teamId)!;
    const played = s.matches.filter(m => m.jogada && (m.casa === teamId || m.fora === teamId));
    const opponents = played.map(m => m.casa === teamId ? m.fora : m.casa);
    const sos = opponents.length ? opponents.reduce((sum, id) => sum + teamStrength(s, id), 0) / opponents.length / 100 : 0.5;
    const recent = played.slice(-3);
    const recentPerformance = recent.length ? recent.reduce((sum, m) => {
      const home = m.casa === teamId;
      return sum + (home ? (m.placarCasa! > m.placarFora! ? 1 : m.placarCasa === m.placarFora ? 0.5 : 0) : (m.placarFora! > m.placarCasa! ? 1 : m.placarFora === m.placarCasa ? 0.5 : 0));
    }, 0) / recent.length : 0.5;
    return row.v / Math.max(1, row.j) * 40 + row.net * 0.1 + sos * 20 + recentPerformance * 30;
  };
  return s.teams.map(t => ({ teamId: t.id, rank: 0, score: Math.round(scoreFor(t.id) * 10) / 10 }))
    .sort((a, b) => b.score - a.score || teamStrength(s, b.teamId) - teamStrength(s, a.teamId))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export function recordPowerRankings(s: GameState, week: number): void {
  if (s.powerRankings.some(snapshot => snapshot.season === s.settings.temporada && snapshot.week === week)) return;
  s.powerRankings.push({ season: s.settings.temporada, week, entries: generatePowerRankings(s) });
}

export function updateSeasonStorylines(s: GameState): void {
  const table = standings(s);
  const next: GameState['seasonStorylines'] = [];
  const previous = new Map(s.seasonStorylines.map(story => [story.type, story]));
  const add = (type: GameState['seasonStorylines'][number]['type'], description: string, affectedTeams: string[]) => {
    const old = previous.get(type);
    next.push({ type, description, affectedTeams, weeksActive: (old?.weeksActive ?? 0) + 1 });
  };
  for (const conf of ['AFC', 'NFC'] as Conf[]) {
    const teams = table.filter(row => teamById(s, row.teamId).conf === conf && row.v >= 8);
    if (teams.length >= 3) add('strong_division', `${conf} domina a temporada: ${teams.length} times já alcançaram 8 vitórias.`, teams.map(row => row.teamId));
  }
  const rookie = s.players.filter(p => p.rookie && p.pos === 'QB' && p.teamId && p.stats.py >= 2000 && p.stats.jogos <= 8).sort((a, b) => b.stats.py - a.stats.py)[0];
  if (rookie) add('rookie_record', `${rookie.nome} está quebrando recordes: ${rookie.stats.py} jardas nas primeiras ${rookie.stats.jogos} partidas.`, [rookie.teamId!]);
  const historicDefense = s.teams.map(team => {
    const games = table.find(row => row.teamId === team.id)?.j ?? 0;
    const stats = s.teamSeasonStats.find(row => row.teamId === team.id);
    return { team, average: stats && games ? stats.pointsAllowed / games : 99 };
  }).filter(row => row.average < 15).sort((a, b) => a.average - b.average)[0];
  if (historicDefense) add('historic_defense', `A defesa dos ${historicDefense.team.nome} permite ${historicDefense.average.toFixed(1)} pontos por jogo — ritmo histórico.`, [historicDefense.team.id]);
  for (const conf of ['AFC', 'NFC'] as Conf[]) {
    const leaders = table.filter(row => teamById(s, row.teamId).conf === conf).sort((a, b) => (b.v + b.e * 0.5) - (a.v + a.e * 0.5) || b.net - a.net).slice(0, 3);
    if (leaders.length === 3 && leaders[0].v === leaders[2].v) add('seed_race', `Corrida pelo #1 seed na ${conf}: três franquias estão empatadas com ${leaders[0].v} vitórias.`, leaders.map(row => row.teamId));
  }
  s.seasonStorylines = next;
}

/* ================= estatísticas acumuladas da temporada ================= */
/** Retorna (ou cria) o acumulador de estatísticas de uma franquia. */
export function getTeamStats(s: GameState, teamId: string): TeamSeasonStats {
  let st = s.teamSeasonStats.find(x => x.teamId === teamId);
  if (!st) { st = zeroTeamStats(teamId, s.settings.temporada); s.teamSeasonStats.push(st); }
  return st;
}
/** Todas as franquias com seus acumuladores (times sem jogo ainda aparecem zerados). */
export function teamStatsTable(s: GameState): TeamSeasonStats[] {
  return s.teams.map(t => {
    const found = s.teamSeasonStats.find(x => x.teamId === t.id);
    return found ?? zeroTeamStats(t.id, s.settings.temporada);
  });
}

