/** "Jornal da rodada": placares, melhores lances, MVP da semana e quem subiu ou caiu no power ranking. */
import { momentosDaRodada, type MomentoRodada } from './momentos';
import type { GameResult, GameState, PlayerLine, Pos } from './types';

export interface WeeklyDigest {
  temporada: number; fase: string; semana: number; titulo: string;
  placares: { casa: string; fora: string; pc: number; pf: number }[];
  lances: { texto: string; teamId: string }[];
  mvp: { nome: string; pos: Pos; teamId: string; linha: string; playerId: string } | null;
  sobe: { teamId: string; de: number; para: number }[];
  cai: { teamId: string; de: number; para: number }[];
  manchete: string;
  /** lances mais decisivos dos outros jogos, para rever no campo */
  momentos?: MomentoRodada[];
}

const nota = (l: PlayerLine) => (l.py ?? 0) * 0.04 + (l.ptd ?? 0) * 4 - (l.int ?? 0) * 3 + (l.ry ?? 0) * 0.1 + (l.rtd ?? 0) * 6
  + (l.recYds ?? 0) * 0.1 + (l.recTD ?? 0) * 6 + (l.rec ?? 0) * 0.5 + (l.sacks ?? 0) * 4 + (l.intDef ?? 0) * 5 + (l.tackles ?? 0) * 0.6 + (l.ff ?? 0) * 3 + (l.defTD ?? 0) * 6;

const linhaDe = (l: PlayerLine) => {
  const p: string[] = [];
  if (l.att) p.push(`${l.cmp}/${l.att}, ${l.py} jd, ${l.ptd ?? 0} TD`);
  if (l.ry) p.push(`${l.ry} jd corrida${l.rtd ? `, ${l.rtd} TD` : ''}`);
  if (l.rec) p.push(`${l.rec} rec, ${l.recYds} jd${l.recTD ? `, ${l.recTD} TD` : ''}`);
  if (l.sacks) p.push(`${l.sacks} sacks`);
  if (l.intDef) p.push(`${l.intDef} INT`);
  if (l.defTD) p.push(`${l.defTD} TD de retorno`);
  if (l.tackles && !p.length) p.push(`${l.tackles} tackles`);
  return p.join(' · ');
};

export function buildDigest(s: GameState, rs: GameResult[], titulo: string): WeeklyDigest {
  const { temporada, fase, semana } = s.settings;
  const placares = rs.map(r => ({ casa: r.casaId, fora: r.foraId, pc: r.placarCasa, pf: r.placarFora }));
  const lances = rs.map(r => r.rich?.story?.jogada).filter((j): j is { texto: string; teamId: string } => !!j)
    .sort((a, b) => (b.texto.includes('TOUCHDOWN') ? 1 : 0) - (a.texto.includes('TOUCHDOWN') ? 1 : 0)
      || (parseInt(b.texto.match(/(\d+) jardas/)?.[1] ?? '0') - parseInt(a.texto.match(/(\d+) jardas/)?.[1] ?? '0')))
    .slice(0, 5);
  let best: PlayerLine | null = null;
  for (const r of rs) for (const l of r.rich?.lines ?? []) if (!best || nota(l) > nota(best)) best = l;
  const mvp = best ? { nome: best.nome, pos: best.pos, teamId: best.teamId, linha: linhaDe(best), playerId: best.id } : null;

  const snaps = s.powerRankings.filter(p => p.season === temporada);
  const atual = snaps[snaps.length - 1], antes = snaps[snaps.length - 2];
  const mov: { teamId: string; de: number; para: number }[] = [];
  if (atual && antes) for (const e of atual.entries) {
    const o = antes.entries.find(x => x.teamId === e.teamId);
    if (o && o.rank !== e.rank) mov.push({ teamId: e.teamId, de: o.rank, para: e.rank });
  }
  const sobe = mov.filter(m => m.para < m.de).sort((a, b) => (b.de - b.para) - (a.de - a.para)).slice(0, 3);
  const cai = mov.filter(m => m.para > m.de).sort((a, b) => (b.para - b.de) - (a.para - a.de)).slice(0, 3);

  const sig = (id: string) => s.teams.find(t => t.id === id)?.sigla ?? id.toUpperCase();
  const goleada = [...placares].sort((a, b) => Math.abs(b.pc - b.pf) - Math.abs(a.pc - a.pf))[0];
  const manchete = mvp
    ? `${mvp.nome} (${sig(mvp.teamId)}) é o destaque da rodada: ${mvp.linha}.`
    : goleada ? `${sig(goleada.pc > goleada.pf ? goleada.casa : goleada.fora)} atropela na rodada.` : 'Rodada movimentada na liga.';
  return { temporada, fase, semana, titulo, placares, lances, mvp, sobe, cai, manchete, momentos: momentosDaRodada(rs, s.userTeam) };
}
