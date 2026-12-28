import type { Conf, GameState, Match, Team } from './types';
import { teamStrength } from './season';
import { computeStandings } from './tiebreakers';

export interface TeamForecast {
  teamId: string;
  division: number;
  divisionTitle: number;
  conferenceTitle: number;
  playoffs: number;
  superBowl: number;
  seed: number[];
  draftPick: { low: number; median: number; high: number };
  projectedWins: number;
}

export interface ForecastReport {
  season: number;
  iterations: number;
  gamesPlayed: number;
  gamesRemaining: number;
  byTeam: Map<string, TeamForecast>;
}

export const logistic = (ratingDiff: number) => 1 / (1 + Math.exp(-ratingDiff / 8.5));
const pct = (n: number, total: number) => Math.round((n / total) * 100);

/** Stable pseudo-random stream: the forecast does not jump on every React render. */
export function makeRandom(seed: number) {
  let value = seed >>> 0 || 0x6d2b79f5;
  return () => {
    value ^= value << 13; value ^= value >>> 17; value ^= value << 5;
    return (value >>> 0) / 0x1_0000_0000;
  };
}

export function teamPowers(g: GameState): Map<string, number> {
  const powers = new Map<string, number>();
  for (const team of g.teams) {
    const current = teamStrength(g, team.id);
    const coaches = g.staff.filter(s => s.teamId === team.id && ['Técnico Principal', 'Coordenador Ofensivo', 'Coordenador Defensivo'].includes(s.funcao));
    const coachBonus = coaches.length
      ? (coaches.reduce((sum, coach) => sum + coach.nivel, 0) / coaches.length - 3) * 1.2
      : 0;
    const recent = g.matches.filter(m => m.fase === 'REG' && m.jogada && (m.casa === team.id || m.fora === team.id))
      .sort((a, b) => b.rodada - a.rodada).slice(0, 5);
    const form = recent.length ? recent.reduce((sum, match) => {
      const home = match.casa === team.id;
      const scored = home ? match.placarCasa! : match.placarFora!;
      const conceded = home ? match.placarFora! : match.placarCasa!;
      return sum + (scored > conceded ? 1 : scored === conceded ? 0.5 : 0);
    }, 0) / recent.length : 0.5;
    powers.set(team.id, current + coachBonus + (form - 0.5) * 4);
  }
  return powers;
}

interface SimTeam { wins: number; ties: number; }
const simPct = (r: SimTeam) => r.wins + r.ties * 0.5;

function quantile(values: number[], p: number): number {
  if (!values.length) return 32;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))];
}

/**
 * Simula a tabela restante, título divisional, chave de playoffs, Super Bowl e ordem do Draft.
 * Esta função apenas lê GameState e nunca altera save, partidas ou classificação persistida.
 */
export function calculateForecasts(g: GameState, iterations = 1200): ForecastReport {
  const current = computeStandings(g);
  const powers = teamPowers(g);
  const remaining = g.matches.filter(m => m.fase === 'REG' && !m.jogada && m.placarCasa == null);
  const played = g.matches.filter(m => m.fase === 'REG' && m.jogada).length;
  const seasonSignature = g.matches.filter(m => m.fase === 'REG' && m.jogada)
    .reduce((sum, m) => sum + (m.placarCasa ?? 0) * 3 + (m.placarFora ?? 0) * 7 + m.rodada, g.settings.temporada * 97 + g.settings.semana * 13);
  const random = makeRandom(seasonSignature);
  const allTeams = g.teams;
  const divWins = new Map<string, number>();
  const confWins = new Map<string, number>();
  const playoffWins = new Map<string, number>();
  const sbWins = new Map<string, number>();
  const seedCounts = new Map<string, number[]>();
  const winSums = new Map<string, number>();
  const draftPicks = new Map<string, number[]>();
  for (const t of allTeams) {
    divWins.set(t.id, 0); confWins.set(t.id, 0); playoffWins.set(t.id, 0); sbWins.set(t.id, 0);
    seedCounts.set(t.id, Array(8).fill(0)); winSums.set(t.id, 0); draftPicks.set(t.id, []);
  }

  const playedPlayoff = new Map<string, string>();
  for (const match of g.matches.filter(m => m.fase === 'PO' && m.jogada && m.placarCasa != null && m.placarFora != null)) {
    const winner = match.placarCasa! > match.placarFora! ? match.casa : match.fora;
    playedPlayoff.set(`${match.rodada}:${[match.casa, match.fora].sort().join(':')}`, winner);
  }

  const gameWin = (a: Team, b: Team, home: Team | null): boolean => {
    const homeEdge = home ? 2.25 : 0;
    return random() < logistic((powers.get(a.id)! - powers.get(b.id)!) + (home?.id === a.id ? homeEdge : home?.id === b.id ? -homeEdge : 0));
  };

  for (let iteration = 0; iteration < iterations; iteration++) {
    const records = new Map<string, SimTeam>();
    for (const team of allTeams) {
      const r = current.get(team.id)!;
      records.set(team.id, { wins: r.wins, ties: r.ties });
    }
    for (const match of remaining) {
      const home = g.teams.find(t => t.id === match.casa)!;
      const away = g.teams.find(t => t.id === match.fora)!;
      const homeRecord = records.get(home.id)!; const awayRecord = records.get(away.id)!;
      const tieChance = 0.008;
      if (random() < tieChance) { homeRecord.ties++; awayRecord.ties++; }
      else if (gameWin(home, away, home)) homeRecord.wins++;
      else awayRecord.wins++;
    }
    for (const team of allTeams) winSums.set(team.id, winSums.get(team.id)! + simPct(records.get(team.id)!));

    const recordOrder = (a: Team, b: Team, extra: (x: Team) => number) => {
      const diff = simPct(records.get(b.id)!) - simPct(records.get(a.id)!);
      if (diff) return diff;
      const tie = extra(b) - extra(a);
      return tie || powers.get(b.id)! - powers.get(a.id)! || a.sigla.localeCompare(b.sigla);
    };
    const champs: Record<Conf, Team[]> = { AFC: [], NFC: [] };
    for (const conf of ['AFC', 'NFC'] as Conf[]) {
      for (let div = 0; div < 4; div++) {
        const group = allTeams.filter(team => team.conf === conf && team.div === div);
        const winner = [...group].sort((a, b) => recordOrder(a, b, team => current.get(team.id)!.divPct))[0];
        champs[conf].push(winner); divWins.set(winner.id, divWins.get(winner.id)! + 1);
      }
    }

    const seeds: Record<Conf, Team[]> = { AFC: [], NFC: [] };
    const seedOf = new Map<string, number>();
    for (const conf of ['AFC', 'NFC'] as Conf[]) {
      const divisionWinners = [...champs[conf]].sort((a, b) => recordOrder(a, b, team => current.get(team.id)!.confPct));
      const winners = new Set(divisionWinners.map(team => team.id));
      const wildcards = [...allTeams.filter(team => team.conf === conf && !winners.has(team.id))]
        .sort((a, b) => recordOrder(a, b, team => current.get(team.id)!.confPct)).slice(0, 3);
      const order = [...divisionWinners, ...wildcards];
      seeds[conf] = order;
      order.forEach((team, index) => {
        seedOf.set(team.id, index + 1);
        playoffWins.set(team.id, playoffWins.get(team.id)! + 1);
        seedCounts.get(team.id)![index + 1]++;
      });
    }

    const stage = new Map<string, number>(); // 0=fora; 1=WC; 2=divisional; 3=conference; 4=vice; 5=campeão
    const winnerOf = (a: Team, b: Team, round: number): Team => {
      const known = playedPlayoff.get(`${round}:${[a.id, b.id].sort().join(':')}`);
      const home = round < 4 ? (seedOf.get(a.id)! < seedOf.get(b.id)! ? a : b) : null;
      return known ? (known === a.id ? a : b) : gameWin(a, b, home) ? a : b;
    };
    const conferenceChamps: Team[] = [];
    for (const conf of ['AFC', 'NFC'] as Conf[]) {
      const order = seeds[conf];
      const bye = order[0];
      const pairs: [Team, Team][] = [[order[1], order[6]], [order[2], order[5]], [order[3], order[4]]];
      const wild = pairs.map(([a, b]) => winnerOf(a, b, 1));
      for (const [a, b] of pairs) {
        const winner = wild.find(team => team.id === a.id || team.id === b.id)!;
        stage.set(winner.id === a.id ? b.id : a.id, 1);
        stage.set(winner.id, 2);
      }
      const lowest = wild.reduce((a, b) => seedOf.get(a.id)! > seedOf.get(b.id)! ? a : b);
      const otherTwo = wild.filter(team => team.id !== lowest.id);
      const divisionalPairs: [Team, Team][] = [[bye, lowest], [otherTwo[0], otherTwo[1]]];
      const divisionalWinners = divisionalPairs.map(([a, b]) => winnerOf(a, b, 2));
      for (const [a, b] of divisionalPairs) {
        const winner = divisionalWinners.find(team => team.id === a.id || team.id === b.id)!;
        stage.set(winner.id, 3); stage.set(winner.id === a.id ? b.id : a.id, 2);
      }
      const conferenceChamp = winnerOf(divisionalWinners[0], divisionalWinners[1], 3);
      stage.set(divisionalWinners.find(team => team.id !== conferenceChamp.id)!.id, 3);
      stage.set(conferenceChamp.id, 4);
      confWins.set(conferenceChamp.id, confWins.get(conferenceChamp.id)! + 1);
      conferenceChamps.push(conferenceChamp);
    }
    const superBowlWinner = winnerOf(conferenceChamps[0], conferenceChamps[1], 4);
    const runnerUp = conferenceChamps.find(team => team.id !== superBowlWinner.id)!;
    stage.set(runnerUp.id, 4); stage.set(superBowlWinner.id, 5);
    sbWins.set(superBowlWinner.id, sbWins.get(superBowlWinner.id)! + 1);

    const draftOrder = [...allTeams].sort((a, b) => {
      const stageDiff = (stage.get(a.id) ?? 0) - (stage.get(b.id) ?? 0);
      if (stageDiff) return stageDiff;
      if ((stage.get(a.id) ?? 0) >= 4) return stageDiff || (stage.get(a.id)! - stage.get(b.id)!);
      return recordOrder(a, b, team => current.get(team.id)!.net) * -1;
    });
    draftOrder.forEach((team, index) => draftPicks.get(team.id)!.push(index + 1));
  }

  const byTeam = new Map<string, TeamForecast>();
  for (const team of allTeams) {
    const picks = draftPicks.get(team.id)!;
    byTeam.set(team.id, {
      teamId: team.id, division: team.div,
      divisionTitle: pct(divWins.get(team.id)!, iterations),
      conferenceTitle: pct(confWins.get(team.id)!, iterations),
      playoffs: pct(playoffWins.get(team.id)!, iterations),
      superBowl: pct(sbWins.get(team.id)!, iterations),
      seed: seedCounts.get(team.id)!.map((n, i) => i > 0 ? pct(n, iterations) : 0),
      draftPick: { low: quantile(picks, 0.2), median: quantile(picks, 0.5), high: quantile(picks, 0.8) },
      projectedWins: Math.round(winSums.get(team.id)! / iterations * 10) / 10,
    });
  }
  return { season: g.settings.temporada, iterations, gamesPlayed: played, gamesRemaining: remaining.length, byTeam };
}
