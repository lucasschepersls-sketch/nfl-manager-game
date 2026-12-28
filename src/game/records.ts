/** Recordes da liga (temporada e jogo), comparados às marcas reais da NFL. */
import type { GameResult, GameState, PlayerLine, PlayerStats } from './types';
import { publishNews } from './messaging';

export interface RecordMark { v: number; nome: string; teamId: string; ano: number; semana?: number }
export interface LeagueRecords {
  temporada: Partial<Record<SeasonStat, RecordMark>>;
  jogo: Partial<Record<GameStat, RecordMark>>;
}

export type SeasonStat = 'py' | 'ptd' | 'ry' | 'rtd' | 'rec' | 'recYds' | 'recTD' | 'sacks' | 'intDef' | 'tackles';
export type GameStat = 'py' | 'ptd' | 'ry' | 'recYds' | 'rec' | 'sacks';

export const SEASON_STATS: { k: SeasonStat; label: string; nfl: { v: number; nome: string; ano: number } }[] = [
  { k: 'py', label: 'Jardas de passe', nfl: { v: 5477, nome: 'Peyton Manning', ano: 2013 } },
  { k: 'ptd', label: 'TD de passe', nfl: { v: 55, nome: 'Peyton Manning', ano: 2013 } },
  { k: 'ry', label: 'Jardas de corrida', nfl: { v: 2105, nome: 'Eric Dickerson', ano: 1984 } },
  { k: 'rtd', label: 'TD de corrida', nfl: { v: 28, nome: 'LaDainian Tomlinson', ano: 2006 } },
  { k: 'rec', label: 'Recepções', nfl: { v: 149, nome: 'Michael Thomas', ano: 2019 } },
  { k: 'recYds', label: 'Jardas de recepção', nfl: { v: 1964, nome: 'Calvin Johnson', ano: 2012 } },
  { k: 'recTD', label: 'TD de recepção', nfl: { v: 23, nome: 'Randy Moss', ano: 2007 } },
  { k: 'sacks', label: 'Sacks', nfl: { v: 22.5, nome: 'T.J. Watt', ano: 2021 } },
  { k: 'intDef', label: 'Interceptações', nfl: { v: 14, nome: 'Dick "Night Train" Lane', ano: 1952 } },
  { k: 'tackles', label: 'Tackles', nfl: { v: 214, nome: 'Jamie Collins (combinados, não oficial)', ano: 2016 } },
];
export const GAME_STATS: { k: GameStat; label: string; nfl: { v: number; nome: string; ano: number } }[] = [
  { k: 'py', label: 'Jardas de passe', nfl: { v: 554, nome: 'Norm Van Brocklin', ano: 1951 } },
  { k: 'ptd', label: 'TD de passe', nfl: { v: 7, nome: 'Sid Luckman e outros', ano: 1943 } },
  { k: 'ry', label: 'Jardas de corrida', nfl: { v: 296, nome: 'Adrian Peterson', ano: 2007 } },
  { k: 'rec', label: 'Recepções', nfl: { v: 21, nome: 'Brandon Marshall', ano: 2009 } },
  { k: 'recYds', label: 'Jardas de recepção', nfl: { v: 336, nome: 'Willie "Flipper" Anderson', ano: 1989 } },
  { k: 'sacks', label: 'Sacks', nfl: { v: 7, nome: 'Derrick Thomas', ano: 1990 } },
];

const fmtN = (v: number) => (Number.isInteger(v) ? v.toLocaleString('pt-BR') : v.toFixed(1).replace('.', ','));
const rotulo = (l: string) => /^TD/.test(l) ? l.replace('TD', 'TDs') : l.toLowerCase();
const recs = (s: GameState): LeagueRecords => (s.recordes ??= { temporada: {}, jogo: {} });

/** Depois de cada partida: maiores marcas individuais num jogo. */
export function updateGameRecords(s: GameState, r: GameResult) {
  const R = recs(s);
  for (const l of r.rich.lines as PlayerLine[]) {
    for (const { k, label, nfl } of GAME_STATS) {
      const v = (l[k] as number | undefined) ?? 0;
      if (v <= 0 || v <= (R.jogo[k]?.v ?? 0)) continue;
      const antes = R.jogo[k];
      R.jogo[k] = { v, nome: l.nome, teamId: l.teamId, ano: s.settings.temporada, semana: s.settings.semana };
      if (v > nfl.v && (antes?.v ?? 0) <= nfl.v) publishNews(s, 'RECORDE', `${l.nome} faz ${fmtN(v)} ${rotulo(label)} num jogo e supera o recorde da NFL (${nfl.v}, ${nfl.nome}).`);
      else if (antes && (v >= nfl.v * 0.8)) publishNews(s, 'RECORDE', `Novo recorde da liga em um jogo: ${l.nome}, ${fmtN(v)} ${rotulo(label)}.`);
    }
  }
}

/** A cada semana: totais da temporada em andamento contra a melhor temporada da liga. */
export function updateSeasonRecords(s: GameState) {
  const R = recs(s);
  const ano = s.settings.temporada;
  for (const { k, label, nfl } of SEASON_STATS) {
    let best: { v: number; nome: string; teamId: string } | null = null;
    for (const p of s.players) {
      const v = p.stats[k as keyof PlayerStats];
      if (p.teamId && v > (best?.v ?? 0)) best = { v, nome: p.nome, teamId: p.teamId };
    }
    if (!best || best.v <= (R.temporada[k]?.v ?? 0)) continue;
    const antes = R.temporada[k];
    R.temporada[k] = { ...best, ano };
    const prev = antes?.v ?? 0;
    if (prev <= nfl.v && best.v > nfl.v) publishNews(s, 'RECORDE', `${best.nome} passa de ${fmtN(nfl.v)} ${rotulo(label)} na temporada e quebra o recorde da NFL de ${nfl.nome} (${nfl.ano}).`);
    else if (antes && antes.ano < ano) publishNews(s, 'RECORDE', `${best.nome} chega a ${fmtN(best.v)} ${rotulo(label)} e supera a melhor temporada da liga (${fmtN(antes.v)}, ${antes.nome} em ${antes.ano}).`);
  }
}
