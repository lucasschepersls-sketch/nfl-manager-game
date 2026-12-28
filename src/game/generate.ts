/* ============================================================
 * Geração de mundo: 32 franquias, elencos 53+10, comissão
 * técnica, free agents, classe do draft e calendário.
 * ============================================================ */

import { focarRegiao } from './scouting';
import type { Attrs, GameState, Match, Player, Pos, Rivalry, Staff, StaffRole, Team } from './types';
import { zeroStats } from './types';
import { Rng, clamp } from './rng';
import {
  CAP_BASE, HOSTILITY, PS_MAX, ROSTER_COUNTS, STARTER_SLOTS, TEAMS_DEF,
  genName, genNameUnico, rookieSalary, salaryFor, computeOvr,
} from './data';
import {
  generateNFLSchedule, initialRanks, type RankMap, type SchedTeam,
} from './season';
import { emptyProBowl } from './probowl';
import { createWelcomeMessage } from './messaging';
import { initialPickOwners } from './trades';
import { balanceElite } from './scouting';
import { initializeOwnerGoals } from './ownership';
import { autoStarters, bestFormations } from './formations';
import { buildRealFreeAgents, buildRealRoster, hasRealRosters, realHeadCoach } from './realRosters';

export function buildRivalries(teams: Team[]): Rivalry[] {
  const rivalries: Rivalry[] = [];
  for (const conf of ['AFC', 'NFC'] as const) {
    for (let div = 0; div < 4; div++) {
      const division = teams.filter(t => t.conf === conf && t.div === div);
      for (let i = 0; i < division.length; i++) for (let j = i + 1; j < division.length; j++) {
        rivalries.push({ team1Id: division[i].id, team2Id: division[j].id, intensity: 6, history: 'Divisional', gamesPlayed: 0, team1Wins: 0, team2Wins: 0, draws: 0 });
      }
    }
  }
  return rivalries;
}

const ATTR_LIST: (keyof Attrs)[] = ['passe', 'corrida', 'recepcao', 'bloqueio', 'tackle', 'chute', 'velocidade', 'resistencia'];

let uid = 0;
const nid = (p: string) => `${p}${++uid}`;

function genAttrs(q: number, rng: Rng): Attrs {
  const a = {} as Attrs;
  for (const k of ATTR_LIST) a[k] = Math.round(Math.min(95, Math.max(28, (46 + rng.f(0, 46)) * q)));
  return a;
}

function mkPlayer(pos: Pos, q: number, idade: number, teamId: string | null, rng: Rng, opts?: Partial<Player>): Player {
  const attrs = genAttrs(q, rng);
  if (pos === 'QB') attrs.passe = clamp(attrs.passe + rng.int(3, 9), 28, 96);
  const ovr = computeOvr(pos, attrs);
  return {
    id: nid('p'), teamId, nome: genName(rng), pos, idade,
    attrs, ovr,
    pot: Math.min(97, ovr + rng.int(idade < 25 ? 4 : 0, idade < 25 ? 20 : 6)),
    salario: salaryFor(ovr, rng),
    contrato: rng.weighted([1, 2, 3, 4, 5], [22, 28, 25, 15, 10]),
    status: 'RES', lesao: 0, lesaoTipo: null, lesaoTotal: 0,
    moral: rng.int(55, 78), clutchRating: clamp(70 + (ovr > 85 ? 10 : 0) + rng.int(-5, 5), 0, 100), tag: false, rookie: false,
    jogosCarreira: rng.int(0, 60),
    careerProBowls: 0, careerChampionships: 0,
    anosNoTime: teamId ? clamp(idade - 22 + rng.int(-1, 2), 0, 8) : 0,
    stats: zeroStats(),
    careerStats: zeroStats(),
    ...opts,
  };
}

function buildRoster(team: Team, forca: number, rng: Rng): Player[] {
  const base = (58 + forca * 3.1 + rng.f(0, 4)) / 75;
  const out: Player[] = [];
  for (const [pos, count] of ROSTER_COUNTS) {
    const slots = STARTER_SLOTS[pos] ?? 1;
    for (let i = 0; i < count; i++) {
      const tit = i < slots;
      const deep = i >= slots + 2;
      const q = tit ? base * rng.f(1.12, 1.26) : deep ? base * rng.f(0.78, 0.9) : base * rng.f(0.95, 1.1);
      let idade = tit ? rng.int(24, 33) : rng.int(22, 29);
      if (rng.chance(0.07)) idade = rng.int(34, 38);
      idade = clamp(idade, 22, 38);
      out.push(mkPlayer(pos, q, idade, team.id, rng, { status: tit ? 'TIT' : 'RES' }));
    }
  }
  const psPos: Pos[] = ['QB', 'RB', 'WR', 'WR', 'OL', 'OL', 'DL', 'LB', 'CB', 'S'];
  for (let i = 0; i < Math.min(PS_MAX, psPos.length); i++) {
    out.push(mkPlayer(psPos[i], base * rng.f(0.62, 0.76), rng.int(22, 23), team.id, rng, {
      status: 'PS', contrato: rng.weighted([1, 2], [60, 40]),
    }));
  }
  return out;
}

const STAFF_FUNCS: StaffRole[] = ['Técnico Principal', 'Coordenador Ofensivo', 'Coordenador Defensivo', 'Médico', 'Preparador Físico', 'Olheiro'];
const NOMES_STAFF = new Set<string>();
function buildStaff(team: Team, rng: Rng): Staff[] {
  return STAFF_FUNCS.map(f => ({
    id: nid('st'), teamId: team.id,
    nome: genNameUnico(rng, NOMES_STAFF), funcao: f,
    nivel: Math.min(5, Math.max(1, rng.int(2, 3) + (team.estadio >= 4 ? 1 : 0))),
    experiencia: rng.int(4, 25),
    salario: Math.round(rng.f(0.8, 2.6) * 10) / 10,
    bonus: 0, contrato: rng.int(1, 3), moral: rng.int(60, 80),
  }));
}

const COLLEGES = [
  'Alabama', 'Ohio State', 'Georgia', 'Michigan', 'Clemson', 'LSU', 'Oklahoma',
  'Notre Dame', 'Florida State', 'Oregon', 'Penn State', 'Washington', 'Texas',
  'USC', 'Tennessee', 'Ole Miss', 'Utah', 'Wisconsin', 'Iowa', 'Stanford',
];

/** Sem isto, em carreiras longas os RBs da liga melhoram e os LBs pioram um pouco a cada ano; QB, K e P repõem a geração que sai. */
const AJUSTE_CLASSE: Partial<Record<Pos, number>> = { RB: -4, LB: 4, QB: 2, K: 2, P: 7 };

/** O ano entra no código: a contagem recomeça quando a página recarrega, e sem ele a classe repetia códigos das anteriores. */
export function buildDraftClass(rng: Rng, ano?: number): Player[] {
  const prefixo = ano ? `d${ano}-` : 'd';
  // proporção média das classes reais (drafts de 2015 a 2024), com ~240 prospectos para 224 escolhas
  const dist: [Pos, number][] = [
    ['QB', 13], ['RB', 21], ['WR', 32], ['TE', 18], ['OL', 36],
    ['DL', 43], ['LB', 20], ['CB', 30], ['S', 21], ['K', 3], ['P', 3],
  ];
  const out: Player[] = [];
  for (const [pos, n] of dist) {
    for (let i = 0; i < n; i++) {
      const alvo = Math.round(48 + Math.pow(rng.next(), 1.5) * 34) + (AJUSTE_CLASSE[pos] ?? 0);
      const attrs = genAttrs(alvo / 75, rng);
      if (pos === 'QB') attrs.passe = clamp(attrs.passe + rng.int(2, 8), 28, 95);
      const ovr = computeOvr(pos, attrs);
      out.push({
        id: nid(prefixo), teamId: null, nome: genName(rng), pos,
        idade: pos === 'K' || pos === 'P' ? rng.int(22, 23) : rng.int(21, 22),
        attrs, ovr,
        pot: Math.min(97, ovr + Math.round(4 + Math.pow(rng.next(), 2.6) * 22)),   // poucos com potencial de elite
        salario: rookieSalary(ovr), contrato: 4,
        status: 'RES', lesao: 0, lesaoTipo: null, lesaoTotal: 0, anosNoTime: 0,
        moral: 70, clutchRating: clamp(70 + (ovr > 85 ? 10 : 0) + rng.int(-5, 5), 0, 100), tag: false, rookie: true, jogosCarreira: 0,
        careerProBowls: 0, careerChampionships: 0,
        stats: zeroStats(),
        careerStats: zeroStats(),
        scout: { college: rng.pick(COLLEGES), reports: 0, maxReports: 3, onBoard: false },
      });
    }
  }
  balanceElite(rng, out);   // garante 3-5 prospectos A+ (franchise players)
  return rng.shuffle(out);
}

function buildFaPool(rng: Rng): Player[] {
  const pos: Pos[] = ['QB', 'QB', 'RB', 'RB', 'RB', 'WR', 'WR', 'WR', 'WR', 'WR', 'TE', 'TE', 'OL', 'OL', 'OL', 'OL', 'OL', 'OL',
    'DL', 'DL', 'DL', 'DL', 'DL', 'LB', 'LB', 'LB', 'LB', 'CB', 'CB', 'CB', 'CB', 'S', 'S', 'S', 'K', 'P'];
  return pos.map(p => mkPlayer(p, rng.f(0.74, 1.04), rng.int(24, 33), null, rng, {
    status: 'RES', contrato: rng.weighted([1, 2, 3], [50, 35, 15]),
  }));
}

function buildPreseason(rng: Rng): Match[] {
  const ms: Match[] = [];
  for (const rodada of [1, 2]) {
    // ninguém enfrenta o mesmo adversário nas duas semanas
    let all: string[];
    do all = rng.shuffle(TEAMS_DEF.map(t => t.sigla.toLowerCase()));
    while (ms.some(m => Math.floor(all.indexOf(m.casa) / 2) === Math.floor(all.indexOf(m.fora) / 2)));
    for (let i = 0; i < 16; i++)
      ms.push({ id: `pre-${rodada}-${i}`, fase: 'PRE', rodada, casa: all[i * 2], fora: all[i * 2 + 1], placarCasa: null, placarFora: null, jogada: false });
  }
  return ms;
}

/** mundo para a próxima temporada (usado por newSeason) */
export function buildWorldFor(s: GameState, rng: Rng, ranks: RankMap): { matches: Match[]; draftClass: Player[] } {
  const schedTeams: SchedTeam[] = s.teams.map(t => ({ id: t.id, conf: t.conf, div: t.div }));
  return {
    matches: [...buildPreseason(rng), ...generateNFLSchedule(schedTeams, s.settings.temporada, ranks, rng, s.campeoes[s.campeoes.length - 1]?.teamId)],
    draftClass: buildDraftClass(rng, s.settings.temporada),
  };
}

/* -------- jogo novo -------- */
export function newGame(userTeamId: string, seed: number): GameState {
  uid = 0;
  const rng = new Rng(seed);
  const teams: Team[] = TEAMS_DEF.map(d => ({
    id: d.sigla.toLowerCase(),
    cidade: d.cidade, nome: d.nome, sigla: d.sigla,
    cor: d.cor, cor2: d.cor2, conf: d.conf, div: d.div,
    dinheiro: Math.round(28 + d.forca * 5 + rng.f(0, 18)),
    moral: rng.int(58, 70),
    estadio: Math.min(4, Math.max(1, d.forca + rng.int(-1, 0))),
    estadioNome: d.estadio,
    centroTreino: Math.min(4, Math.max(1, d.forca + rng.int(-1, 1))),
    hostilidade: HOSTILITY[d.sigla] ?? 65,
    histCampanha: [d.camp, d.camp, d.camp],
    tactics: { corrida: d.sigla.toLowerCase() === userTeamId ? 44 : rng.int(38, 50), agressividade: rng.int(35, 70), playbook: 'balanced' },
    quimica: clamp(58 + d.forca * 3 + rng.int(-4, 8), 40, 92),  // elencos estáveis largam entrosados
    teamChurn: 0,
    reputacao: clamp(48 + d.forca * 4 + rng.int(-5, 6), 30, 88),
    ownerStyle: rng.pick(['win_now', 'patient', 'development', 'balanced'] as const),
  }));
  // cada time tem a sua tendência, mas a média da liga é fixa: senão uma carreira inteira nasce corredora ou passadora
  const ia = teams.filter(t => t.id !== userTeamId), desvio = ia.reduce((a, t) => a + t.tactics.corrida, 0) / ia.length - 43;
  for (const t of ia) t.tactics.corrida = Math.round((t.tactics.corrida - desvio) * 10) / 10;

  const players: Player[] = [];
  const staff: Staff[] = [];
  const real = hasRealRosters();
  NOMES_STAFF.clear();
  TEAMS_DEF.forEach((d, i) => {
    players.push(...((real && buildRealRoster(d.sigla, teams[i].id, rng)) || buildRoster(teams[i], d.forca, rng)));
    const st = buildStaff(teams[i], rng);
    // técnico principal real (a comissão auxiliar segue gerada: não há fonte pública de coordenadores)
    const hc = real ? realHeadCoach(d.sigla) : null;
    const chefe = st.find(m => m.funcao === 'Técnico Principal');
    if (hc && chefe) { chefe.nome = hc.nome; chefe.nivel = hc.nivel; chefe.experiencia = Math.max(chefe.experiencia, hc.experiencia); }
    staff.push(...st);
  });
  const humanCoach = staff.find(member => member.teamId === userTeamId && member.funcao === 'Técnico Principal');
  if (humanCoach) {
    humanCoach.nome = 'Você';
    humanCoach.nivel = 4;
    humanCoach.isHuman = true;
  }

  // salários compatíveis com o teto (~90% do cap) — sem cortes no início
  const TARGET = 0.9;
  for (const t of teams) {
    const roster = players.filter(p => p.teamId === t.id);
    const total = roster.reduce((s, p) => s + p.salario, 0);
    if (total > CAP_BASE * TARGET) {
      const f = (CAP_BASE * TARGET) / total;
      const r1 = (v: number) => Math.round(v * f * 10) / 10;
      for (const p of roster) {
        p.salario = Math.max(0.6, r1(p.salario));
        const c = p.contract;
        if (c) {  // contrato real acompanha a escala: cap hits, bônus e garantias
          c.capHits = c.capHits.map(() => p.salario);
          c.total = Math.round(p.salario * c.capHits.length * 10) / 10;
          c.bonus = r1(c.bonus); c.bonusPerYear = r1(c.bonusPerYear ?? 0); c.bonusRemaining = r1(c.bonusRemaining ?? 0);
          c.guaranteedSalaryByYear = (c.guaranteedSalaryByYear ?? []).map(r1);
          c.guaranteed = r1(c.guaranteed);
        }
      }
    }
  }

  const ranks = initialRanks(TEAMS_DEF.map(d => ({ id: d.sigla.toLowerCase(), conf: d.conf, div: d.div, s: d.camp })), rng);
  const schedTeams: SchedTeam[] = teams.map(t => ({ id: t.id, conf: t.conf, div: t.div }));
  const matches = [...buildPreseason(rng), ...generateNFLSchedule(schedTeams, 2026, ranks, rng, 'sea')];

  const user = teams.find(t => t.id === userTeamId)!;
  const game: GameState = {
    settings: {
      temporada: 2026, cap: CAP_BASE, fase: 'PRE', semana: 1,
      tvGrowth: Math.round(rng.f(3, 8) * 10) / 10,
      inflacao: 1, tvDeal: 12,
    },
    teams, staff, players,
    rivalries: buildRivalries(teams),
    faPool: real ? buildRealFreeAgents(rng) : buildFaPool(rng),
    faReal2: real,
    draftClass: buildDraftClass(rng),
    draftState: null,
    matches,
    bracket: null,
    news: [
      { id: 2, rotulo: 'LIGA', texto: `Temporada 2026 aberta! Salary cap em $${CAP_BASE}M. A cada ano o cap cresce com a receita de TV (3–8%).` },
      { id: 1, rotulo: 'SUA FRANQUIA', texto: `Você assume o comando do ${user.cidade} ${user.nome}, no ${user.estadioNome}. Caixa: $${user.dinheiro}M.` },
      { id: 0, rotulo: 'PRÉ-TEMPORADA', texto: 'Semana 1 de pré-temporada: 2 amistosos antes das 18 semanas oficiais.' },
    ],
    hallOfFame: [], lesoesEmDia: true,
    seasonStorylines: [],
    opponentScouting: [],
    narrativas: [],
    userTeam: userTeamId,
    campeoes: [],
    focus: 'FISICO',
    trainingState: { focus: 'FISICO', intensity: 'NORMAL', playersTraining: [] },
    messages: [createWelcomeMessage(teams.find(t => t.id === userTeamId)!)],
    coachHistory: [],
    jobOpenings: [],
    ownerGoals: [],
    coachFired: false,
    lastResult: null,
    weekResults: [],
    scoutBudget: 10,
    scoutBudgetMax: 10,
    pickOwners: initialPickOwners(teams.map(t => t.id)),
    tradeLog: [],
    teamSeasonStats: [],
    powerRankings: [],
    probowl: emptyProBowl(2026),
  };
  initializeOwnerGoals(game);
  for (const t of game.teams) { t.tactics = { ...t.tactics, ...bestFormations(game, t.id) }; autoStarters(game, t.id); }
  focarRegiao(game);
  return game;
}
