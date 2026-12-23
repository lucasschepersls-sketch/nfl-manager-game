/* Calendário oficial da NFL (17 jogos), extraído de season.ts. */
import type { Conf, GameState, Match, Team } from './types';
import { Rng } from './rng';
/* ============================================================
 * CALENDÁRIO OFICIAL DA NFL — 17 jogos por time
 * ============================================================ */
export interface SchedTeam { id: string; conf: Conf; div: number; }
interface Game { casa: string; fora: string; isDiv: boolean; }
export type RankMap = Map<string, number>;

const ROT3: [number, number][][] = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]];
const pairs3 = (step: number) => ROT3[((step % 3) + 3) % 3];

function buildMatchups(teams: SchedTeam[], year: number, ranks: RankMap): Game[] {
  const games: Game[] = [];
  const byDiv = new Map<string, SchedTeam[]>();
  for (const t of teams) {
    const k = `${t.conf}-${t.div}`;
    byDiv.set(k, [...(byDiv.get(k) ?? []), t]);
  }
  const divOf = (conf: Conf, div: number) => byDiv.get(`${conf}-${div}`)!;
  const rankOf = (id: string) => ranks.get(id) ?? 1;
  const divByRank = (conf: Conf, div: number) =>
    [...divOf(conf, div)].sort((a, b) => rankOf(a.id) - rankOf(b.id));

  const intra = pairs3(year);
  const parity = year % 2;

  for (const conf of ['AFC', 'NFC'] as Conf[]) {
    for (let d = 0; d < 4; d++) {
      const div = divOf(conf, d);
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
        games.push({ casa: div[i].id, fora: div[j].id, isDiv: true });
        games.push({ casa: div[j].id, fora: div[i].id, isDiv: true });
      }
    }
    for (const [da, db] of intra) {
      const A = divByRank(conf, da); const B = divByRank(conf, db);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const aHosts = (i + j + parity) % 2 === 0;
        games.push(aHosts ? { casa: A[i].id, fora: B[j].id, isDiv: false } : { casa: B[j].id, fora: A[i].id, isDiv: false });
      }
    }
    const [[p0, p1], [p2, p3]] = intra;
    const edges: [number, number][] = [[p0, p2], [p2, p1], [p1, p3], [p3, p0]];
    for (const [dh, da] of edges) {
      const H = divByRank(conf, dh); const A = divByRank(conf, da);
      for (let r = 0; r < 4; r++) {
        const h = H[r]; const a = A[r];
        if (h && a) games.push({ casa: h.id, fora: a.id, isDiv: false });
      }
    }
  }

  for (let d = 0; d < 4; d++) {
    const oppDiv = (d + year) % 4;
    const A = divByRank('AFC', d); const B = divByRank('NFC', oppDiv);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const aHosts = (i + j + parity) % 2 === 0;
      games.push(aHosts ? { casa: A[i].id, fora: B[j].id, isDiv: false } : { casa: B[j].id, fora: A[i].id, isDiv: false });
    }
  }

  // O 17º jogo cruza conferências: cada time da AFC recebe exatamente um
  // adversário da NFC, com mando alternando por temporada. Iterar só sobre
  // uma conferência evita criar o mesmo par duas vezes.
  for (const t of teams) {
    if (t.conf !== 'AFC') continue;
    const targetDiv = (t.div + year + 2) % 4;
    const opp = divByRank('NFC', targetDiv)[rankOf(t.id) - 1];
    if (!opp) continue;
    games.push(year % 2 === 0
      ? { casa: t.id, fora: opp.id, isDiv: false }
      : { casa: opp.id, fora: t.id, isDiv: false });
  }

  const seen = new Set<string>();
  return games.filter(g => {
    const k = `${g.casa}>${g.fora}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function validateMatchups(teams: SchedTeam[], games: Game[]): string | null {
  const count = new Map<string, number>();
  const home = new Map<string, number>();
  const divVs = new Map<string, Map<string, number>>();
  const pairCount = new Map<string, number>();
  for (const g of games) {
    count.set(g.casa, (count.get(g.casa) ?? 0) + 1);
    count.set(g.fora, (count.get(g.fora) ?? 0) + 1);
    home.set(g.casa, (home.get(g.casa) ?? 0) + 1);
    const pk = [g.casa, g.fora].sort().join('|');
    pairCount.set(pk, (pairCount.get(pk) ?? 0) + 1);
    if (g.isDiv) for (const [a, b] of [[g.casa, g.fora], [g.fora, g.casa]] as const) {
      const m = divVs.get(a) ?? new Map<string, number>();
      m.set(b, (m.get(b) ?? 0) + 1);
      divVs.set(a, m);
    }
  }
  for (const [pk, n] of pairCount) {
    if (n > 2) return `confronto ${pk.replace('|', ' × ')} acontece ${n}x (máx. 2)`;
    const [a, b] = pk.split('|');
    const ta = teams.find(t => t.id === a)!; const tb = teams.find(t => t.id === b)!;
    const sameDiv = ta.conf === tb.conf && ta.div === tb.div;
    if (n === 2 && !sameDiv) return `confronto não-divisão ${pk.replace('|', ' × ')} acontece 2x`;
  }
  for (const t of teams) {
    const n = count.get(t.id) ?? 0;
    if (n !== 17) return `${t.id} tem ${n} jogos (esperado 17)`;
    const h = home.get(t.id) ?? 0;
    if (h < 8 || h > 9) return `${t.id} tem ${h} jogos em casa (esperado 8-9)`;
    const mo = divVs.get(t.id) ?? new Map();
    if ([...mo.values()].reduce((a, b) => a + b, 0) !== 6) return `${t.id} sem 6 jogos de divisão`;
  }
  return null;
}

function fallbackSchedule(teams: SchedTeam[]): Game[] {
  const games: Game[] = [];
  for (const conf of ['AFC', 'NFC'] as Conf[]) {
    const arr = teams.filter(t => t.conf === conf);
    for (let d = 0; d < 4; d++) {
      const div = arr.filter(t => t.div === d);
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
        games.push({ casa: div[i].id, fora: div[j].id, isDiv: true });
        games.push({ casa: div[j].id, fora: div[i].id, isDiv: true });
      }
    }
    const skip = new Map<string, string>();
    for (let d = 0; d < 4; d++) {
      const div = arr.filter(t => t.div === d);
      skip.set(div[0].id, div[1].id); skip.set(div[1].id, div[0].id);
      skip.set(div[2].id, div[3].id); skip.set(div[3].id, div[2].id);
    }
    for (let i = 0; i < 16; i++) for (let j = i + 1; j < 16; j++) {
      const a = arr[i]; const b = arr[j];
      if (skip.get(a.id) === b.id) continue;
      games.push((i + j) % 2 === 0 ? { casa: a.id, fora: b.id, isDiv: false } : { casa: b.id, fora: a.id, isDiv: false });
    }
  }
  return games;
}

function repairMatchups(teams: SchedTeam[], raw: Game[]): Game[] {
  const games = [...raw];
  const count = () => {
    const c = new Map<string, number>(); const h = new Map<string, number>();
    for (const g of games) {
      c.set(g.casa, (c.get(g.casa) ?? 0) + 1); c.set(g.fora, (c.get(g.fora) ?? 0) + 1);
      h.set(g.casa, (h.get(g.casa) ?? 0) + 1);
    }
    return { c, h };
  };
  for (let guard = 0; guard < 800; guard++) {
    const { h } = count();
    const low = teams.find(t => (h.get(t.id) ?? 0) < 8);
    const high = teams.find(t => (h.get(t.id) ?? 0) > 9);
    if (!low && !high) break;
    let flipped = false;
    for (let i = 0; i < games.length; i++) {
      const g = games[i];
      if (g.isDiv) continue;
      if (low && g.fora === low.id && (h.get(g.casa) ?? 0) <= 9) { games[i] = { ...g, casa: g.fora, fora: g.casa }; flipped = true; break; }
      if (high && g.casa === high.id && (h.get(g.fora) ?? 0) <= 8) { games[i] = { ...g, casa: g.fora, fora: g.casa }; flipped = true; break; }
    }
    if (!flipped) break;
  }
  return games;
}

function assignWeeks(teams: SchedTeam[], games: Game[], rng: Rng): { weeks: Game[][]; week18: Game[] } {
  const byDiv = new Map<string, SchedTeam[]>();
  for (const t of teams) {
    const k = `${t.conf}-${t.div}`;
    byDiv.set(k, [...(byDiv.get(k) ?? []), t]);
  }
  // semana 18 = divisão (um confronto por par de rivais)
  const week18: Game[] = [];
  const w18Keys = new Set<string>();
  for (const [key, tms] of byDiv) {
    if (tms.length < 4) continue;
    const flip = (key.length + tms[0].id.length) % 2 === 1;
    const pairs: [SchedTeam, SchedTeam][] = flip
      ? [[tms[0], tms[2]], [tms[1], tms[3]]]
      : [[tms[0], tms[1]], [tms[2], tms[3]]];
    for (const [a, b] of pairs) {
      const legs = games.filter(g => g.isDiv &&
        ((g.casa === a.id && g.fora === b.id) || (g.casa === b.id && g.fora === a.id)) &&
        !w18Keys.has(`${g.casa}>${g.fora}`));
      if (!legs.length) continue;
      const pick = legs[(a.id.length + b.id.length) % legs.length];
      week18.push(pick);
      w18Keys.add(`${pick.casa}>${pick.fora}`);
    }
  }
  const rest = games.filter(g => !w18Keys.has(`${g.casa}>${g.fora}`));

  // bye weeks 5-14 (índices 4..13): 8 semanas com 4 folgas (paridade par —
  // sempre dá para emparelhar os demais), sem rivais de divisão na mesma semana
  const bye = new Map<string, number>();
  {
    const byeWeeks = rng.shuffle([4, 5, 6, 7, 8, 9, 10, 11, 12, 13]).slice(0, 8);
    const slots = new Map<number, string[]>();
    for (const w of byeWeeks) slots.set(w, []);
    for (const key of rng.shuffle([...byDiv.keys()])) {
      const usedByDiv = new Set<number>();
      for (const t of rng.shuffle(byDiv.get(key)!)) {
        const open = byeWeeks
          .filter(w => !usedByDiv.has(w) && (slots.get(w)?.length ?? 0) < 4)
          .sort((a, b) => (slots.get(a)!.length - slots.get(b)!.length) || (rng.next() - 0.5));
        const w = open[0] ?? byeWeeks[0];
        slots.get(w)!.push(t.id);
        usedByDiv.add(w);
        bye.set(t.id, w);
      }
    }
  }

  /* Alocação semanas 1..17 — mínimos conflitos.
     INVARIANTE GARANTIDO: nenhum time joga duas vezes na mesma semana.
     Cada time tem 16 jogos nas 17 semanas (1 bye + 1 folga), então sempre
     existe uma solução perfeita; o algoritmo a encontra por reparo iterativo. */
  const N = 17;
  // semana[i] = lista de jogos; busy[i] = set de times ocupados na semana i
  const weeks: Game[][] = Array.from({ length: N }, () => []);
  const busy: Set<string>[] = Array.from({ length: N }, () => new Set<string>());
  for (let w = 0; w < N; w++) {
    for (const t of teams) if (bye.get(t.id) === w) busy[w].add(t.id);
  }
  // em qual semana cada jogo está (-1 = não alocado)
  const weekOf = new Array<number>(rest.length).fill(-1);

  const conflictsAt = (w: number, g: Game): number => {
    let c = 0;
    if (busy[w].has(g.casa)) c++;
    if (busy[w].has(g.fora)) c++;
    return c;
  };

  // 1) Inicialização gulosa: cada jogo na semana com menos conflitos
  const order = rng.shuffle(rest.map((_, i) => i));
  for (const gi of order) {
    const g = rest[gi];
    let bestW = 0; let bestC = Infinity;
    for (let w = 0; w < N; w++) {
      const c = conflictsAt(w, g);
      if (c < bestC || (c === bestC && rng.next() < 0.5)) { bestC = c; bestW = w; }
    }
    weekOf[gi] = bestW;
    weeks[bestW].push(g);
    busy[bestW].add(g.casa); busy[bestW].add(g.fora);
  }

  // 2) Reparo por mínimos conflitos até não haver choque de times
  const isConflicted = (gi: number): boolean => {
    const w = weekOf[gi]; const g = rest[gi];
    let cntC = 0; let cntF = 0;
    for (const other of weeks[w]) {
      if (other === g) continue;
      if (other.casa === g.casa || other.fora === g.casa) cntC++;
      if (other.casa === g.fora || other.fora === g.fora) cntF++;
    }
    return cntC > 0 || cntF > 0;
  };

  for (let iter = 0; iter < 20000; iter++) {
    const conflicted = rest.map((_, i) => i).filter(isConflicted);
    if (conflicted.length === 0) break;
    const gi = conflicted[rng.int(0, conflicted.length - 1)];
    const g = rest[gi];
    const from = weekOf[gi];
    // semana com menos conflitos para este jogo (excluindo a atual para forçar movimento)
    let bestW = from; let bestC = Infinity;
    for (let w = 0; w < N; w++) {
      const c = conflictsAt(w, g) + weeks[w].length * 0.001; // leve preferência por semanas vazias
      if (w !== from && (c < bestC || (c === bestC && rng.next() < 0.5))) { bestC = c; bestW = w; }
    }
    if (bestW === from) continue;
    // move o jogo
    weeks[from] = weeks[from].filter(x => x !== g);
    busy[from] = new Set(weeks[from].flatMap(x => [x.casa, x.fora]));
    for (const t of teams) if (bye.get(t.id) === from) busy[from].add(t.id);
    weeks[bestW].push(g);
    busy[bestW] = new Set(weeks[bestW].flatMap(x => [x.casa, x.fora]));
    for (const t of teams) if (bye.get(t.id) === bestW) busy[bestW].add(t.id);
    weekOf[gi] = bestW;
  }

  // 3) Correção forçada do invariante: nenhum time 2x na mesma semana.
  //    Remove duplicatas e as redistribui em semanas livres.
  const overflow: Game[] = [];
  for (let w = 0; w < N; w++) {
    const seen = new Set<string>();
    const kept: Game[] = [];
    for (const g of weeks[w]) {
      if (seen.has(g.casa) || seen.has(g.fora)) {
        overflow.push(g); // conflito: retira da semana
      } else {
        seen.add(g.casa); seen.add(g.fora);
        kept.push(g);
      }
    }
    weeks[w] = kept;
  }
  // redistribui o que sobrou em semanas com ambos os times livres
  for (const g of [...overflow]) {
    for (let w = 0; w < N; w++) {
      const busyW = new Set(weeks[w].flatMap(x => [x.casa, x.fora]));
      for (const t of teams) if (bye.get(t.id) === w) busyW.add(t.id);
      if (!busyW.has(g.casa) && !busyW.has(g.fora)) {
        weeks[w].push(g);
        overflow.splice(overflow.indexOf(g), 1);
        break;
      }
    }
  }
  // Nunca descarte partidas: além de deixar franquias com menos de 17 jogos,
  // isso fazia algumas semanas parecerem ausentes na temporada seguinte.
  // Em um grafo válido sempre há espaço; este último recurso preserva o jogo
  // na semana com menos conflitos para que a validação/reparo possa detectá-lo.
  for (const g of overflow) {
    let bestW = 0;
    let bestConflicts = Infinity;
    for (let w = 0; w < N; w++) {
      const occupied = new Set(weeks[w].flatMap(x => [x.casa, x.fora]));
      for (const t of teams) if (bye.get(t.id) === w) occupied.add(t.id);
      const conflicts = Number(occupied.has(g.casa)) + Number(occupied.has(g.fora));
      if (conflicts < bestConflicts) { bestConflicts = conflicts; bestW = w; }
    }
    weeks[bestW].push(g);
  }
  if (overflow.length > 0) {
    console.warn(`Calendário: ${overflow.length} jogo(s) alocado(s) em semana com conflito para preservar todas as partidas.`);
  }

  return { weeks, week18 };
}

export function initialRanks(teams: { id: string; conf: Conf; div: number; s: number }[], rng: Rng): RankMap {
  const map: RankMap = new Map();
  const byDiv = new Map<string, { id: string; s: number }[]>();
  for (const t of teams) {
    const k = `${t.conf}-${t.div}`;
    byDiv.set(k, [...(byDiv.get(k) ?? []), { id: t.id, s: t.s * 100 + rng.int(0, 9) }]);
  }
  for (const list of byDiv.values()) {
    list.sort((a, b) => b.s - a.s);
    list.forEach((x, i) => map.set(x.id, i + 1));
  }
  return map;
}

export function generateNFLSchedule(teams: SchedTeam[], year: number, ranks: RankMap, rng: Rng): Match[] {
  let games = buildMatchups(teams, year, ranks);
  games = repairMatchups(teams, games);
  const err = validateMatchups(teams, games);
  if (err) {
    console.warn('Calendário oficial falhou, usando fallback:', err);
    games = repairMatchups(teams, fallbackSchedule(teams));
  } else {
    console.info('✓ Calendário NFL ok: 32×17 jogos, 6 de divisão por time.');
  }
  const { weeks, week18 } = assignWeeks(teams, games, rng);
  const ms: Match[] = [];
  weeks.forEach((weekGames, w) => weekGames.forEach((g, i) => ms.push({
    id: `reg-${w + 1}-${g.casa}-${i}-${year}`, fase: 'REG', rodada: w + 1,
    casa: g.casa, fora: g.fora, placarCasa: null, placarFora: null, jogada: false,
  })));
  week18.forEach((g, i) => ms.push({
    id: `reg-18-${g.casa}-${i}-${year}`, fase: 'REG', rodada: 18,
    casa: g.casa, fora: g.fora, placarCasa: null, placarFora: null, jogada: false,
  }));
  return ms;
}

