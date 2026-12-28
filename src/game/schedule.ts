/* Calendário oficial da NFL (17 jogos), extraído de season.ts. */
import type { Conf, GameState, Match, Team } from './types';
import { Rng } from './rng';
import { marcarNobre } from './nobre';
import { planejarEspeciais, semanaAcaoDeGracas, SEDES, type Fixo } from './sedes';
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
    // o nono jogo em casa é da NFC nos anos pares e da AFC nos ímpares
    games.push(year % 2 === 1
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

function assignWeeks(teams: SchedTeam[], games: Game[], rng: Rng, fixos: Map<Game, Fixo>, semLivre: number): { weeks: Game[][]; week18: Game[]; choques: number } {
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
        !fixos.has(g) && !w18Keys.has(`${g.casa}>${g.fora}`));
      if (!legs.length) continue;
      const pick = legs[(a.id.length + b.id.length) % legs.length];
      week18.push(pick);
      w18Keys.add(`${pick.casa}>${pick.fora}`);
    }
  }
  const rest = games.filter(g => !w18Keys.has(`${g.casa}>${g.fora}`));

  const N = 17, idx = new Map(teams.map((t, i) => [t.id, i])), divDe = new Map(teams.map(t => [t.id, `${t.conf}-${t.div}`]));
  /* Folgas em pares, nas semanas 5 a 14 e nunca na de Ação de Graças, até três pares por semana.
     Quem jogou longe costuma folgar logo na volta, junto com o adversário daquele jogo. */
  const presos = new Map<string, Set<number>>();
  for (const [g, f] of fixos) for (const id of [g.casa, g.fora]) presos.set(id, (presos.get(id) ?? new Set()).add(f.semana - 1));
  const abertas = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13].filter(w => w !== semLivre - 1), pares = new Map<number, number>(abertas.map(w => [w, 0]));
  const folgas: { a: string; b: string; w: number }[] = [], comFolga = new Set<string>();
  const folgar = (a: string, b: string, w: number) => { folgas.push({ a, b, w }); comFolga.add(a).add(b); pares.set(w, pares.get(w)! + 1); };
  for (const [g, f] of fixos) {
    const w = f.semana;
    if (f.sede && SEDES[f.sede].viagem && pares.has(w) && ![g.casa, g.fora].some(id => comFolga.has(id) || presos.get(id)!.has(w)) && rng.next() < 0.75) folgar(g.casa, g.fora, w);
  }
  const fila = rng.shuffle(teams.map(t => t.id).filter(id => !comFolga.has(id)));
  while (fila.length > 1) {
    const a = fila.shift()!, k = Math.max(0, fila.findIndex(b => divDe.get(b) !== divDe.get(a))), b = fila.splice(k, 1)[0];
    const w = rng.shuffle(abertas).filter(x => !presos.get(a)?.has(x) && !presos.get(b)?.has(x)).sort((x, y) => pares.get(x)! - pares.get(y)!)[0] ?? abertas[0];
    folgar(a, b, w);
  }

  /* Semanas 1 a 17: jogos e folgas ocupam exatamente todas as semanas de todos os times.
     Busca tabu: muda de semana um jogo em conflito, para onde ele atrapalha menos, sem voltar logo atrás. */
  const nT = teams.length, usos = new Int8Array(N * nT), A = rest.map(g => idx.get(g.casa)!), B = rest.map(g => idx.get(g.fora)!);
  const livre = rest.map(g => !fixos.has(g)), sem = new Int8Array(rest.length), tabu = new Int32Array(rest.length * N);
  const soma = (w: number, a: number, b: number, d: number) => { usos[w * nT + a] += d; usos[w * nT + b] += d; };
  for (const f of folgas) soma(f.w, idx.get(f.a)!, idx.get(f.b)!, 1);
  rest.forEach((g, i) => { if (!livre[i]) { sem[i] = fixos.get(g)!.semana - 1; soma(sem[i], A[i], B[i], 1); } });
  for (const i of rng.shuffle(rest.map((_, k) => k))) if (livre[i]) {
    let bw = 0, bc = 99;
    for (let w = 0; w < N; w++) { const c = usos[w * nT + A[i]] + usos[w * nT + B[i]] + rng.next() * 0.5; if (c < bc) { bc = c; bw = w; } }
    sem[i] = bw; soma(bw, A[i], B[i], 1);
  }
  const batidas = (i: number) => usos[sem[i] * nT + A[i]] + usos[sem[i] * nT + B[i]] - 2;
  let choques = 0;
  for (let it = 1; it <= 12000; it++) {
    let bi = -1, bw = 0, bd = 99, n = 0; choques = 0;
    for (let i = 0; i < rest.length; i++) {
      const c = batidas(i); if (!c) continue;
      choques += c; if (!livre[i]) continue;
      for (let w = 0; w < N; w++) {
        if (w === sem[i]) continue;
        const d = usos[w * nT + A[i]] + usos[w * nT + B[i]] - c;
        if (d > bd || (tabu[i * N + w] > it && choques + d > 0)) continue;
        if (d < bd) { bd = d; n = 0; }
        if (rng.next() * ++n < 1) { bi = i; bw = w; }
      }
    }
    if (!choques || bi < 0) break;
    tabu[bi * N + sem[bi]] = it + 8 + Math.floor(rng.next() * 10) + Math.floor(choques * 0.6);
    soma(sem[bi], A[bi], B[bi], -1); sem[bi] = bw; soma(bw, A[bi], B[bi], 1);
  }
  const weeks: Game[][] = Array.from({ length: N }, () => []);
  rest.forEach((g, i) => weeks[sem[i]].push(g));
  return { weeks, week18, choques };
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

export function generateNFLSchedule(teams: SchedTeam[], year: number, ranks: RankMap, rng: Rng, campeao?: string): Match[] {
  let games = buildMatchups(teams, year, ranks);
  games = repairMatchups(teams, games);
  const err = validateMatchups(teams, games);
  if (err) {
    console.warn('Calendário oficial falhou, usando fallback:', err);
    games = repairMatchups(teams, fallbackSchedule(teams));
  } else {
    console.info('✓ Calendário NFL ok: 32×17 jogos, 6 de divisão por time.');
  }
  const rank = (id: string) => ranks.get(id) ?? 2, semLivre = semanaAcaoDeGracas(year);
  // refaz o sorteio até ninguém jogar duas vezes na mesma semana (sobra o de menos choques)
  let fixos = new Map<Game, Fixo>(), melhor: ReturnType<typeof assignWeeks> | undefined;
  for (let i = 0; i < 60 && melhor?.choques !== 0; i++) {
    const f = i < 50 ? planejarEspeciais(teams, games, year, rank, () => rng.next(), campeao) : new Map<Game, Fixo>();
    const r = assignWeeks(teams, games, rng, f, semLivre);
    if (!melhor || r.choques < melhor.choques) { melhor = r; fixos = f; }
  }
  const { weeks, week18, choques } = melhor!;
  if (choques) console.warn(`Calendário: ${choques} jogo(s) em semana com conflito.`);
  const marca = (g: Game) => { const f = fixos.get(g); return { ...(f?.sede ? { sede: f.sede } : {}), ...(f?.feriado ? { feriado: f.feriado } : {}), ...(f?.abertura ? { nobre: 'abertura' as const } : {}) }; };
  const ms: Match[] = [];
  weeks.forEach((weekGames, w) => weekGames.forEach((g, i) => ms.push({
    id: `reg-${w + 1}-${g.casa}-${i}-${year}`, fase: 'REG', rodada: w + 1,
    casa: g.casa, fora: g.fora, placarCasa: null, placarFora: null, jogada: false, ...marca(g),
  })));
  week18.forEach((g, i) => ms.push({
    id: `reg-18-${g.casa}-${i}-${year}`, fase: 'REG', rodada: 18,
    casa: g.casa, fora: g.fora, placarCasa: null, placarFora: null, jogada: false,
  }));
  marcarNobre(ms, rank);
  return ms;
}

