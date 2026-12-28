/* ============================================================
 * Elencos reais da NFL (gerados por scripts/build_real_rosters.py
 * a partir do nflverse: rosters, snaps, estatísticas e contratos
 * do OverTheCap). As notas são estimadas a partir desses dados.
 * ============================================================ */

import { papelReal } from './papel';
import type { Attrs, Player, PlayerContract, PlayerStats, Pos } from './types';
import type { PatchId } from './premios';
import { zeroStats } from './types';
import { Rng, clamp } from './rng';
import { CAP_BASE, OVR_WEIGHTS, STARTER_SLOTS, computeOvr, rookieSalary, salaryFor } from './data';
import raw from './realRosters.json';
import aposentadosReais from './aposentadosReais.json';

type Hist = [number, string, number, number, number, number, number];
type Row = [string, Pos, number, number, number | null, string, number | null, number, number | null, number | null, number | null, 'A' | 'PS' | 'FA',
  ([number, number, number, number, string] | null)?, Hist[]?, (number[] | null)?, [number, string][]?];
const DATA = raw as unknown as { season: number; teams: Record<string, Row[]>; freeAgents: Row[]; careerKeys?: (keyof PlayerStats)[];
  coaches?: Record<string, [string, number, number, number, number, number]> };

/** Estatísticas reais da carreira (todas as temporadas até a anterior ao jogo). */
function carreiraReal(v: number[] | null | undefined): PlayerStats {
  const c = zeroStats();
  if (!v || !DATA.careerKeys) return c;
  DATA.careerKeys.forEach((k, i) => { if (k in c) c[k] = v[i] ?? 0; });
  return c;
}

export const REAL_ROSTER_SEASON = DATA.season;
export const hasRealRosters = () => Object.keys(DATA.teams).length === 32;

const ATTRS: (keyof Attrs)[] = ['passe', 'corrida', 'recepcao', 'bloqueio', 'tackle', 'chute', 'velocidade', 'resistencia'];

/** Atributos aleatórios coerentes com o OVR estimado: os que pesam na posição são ajustados até bater a nota. */
export function attrsForOvr(pos: Pos, ovr: number, rng: Rng): Attrs {
  const a = {} as Attrs;
  const keys = OVR_WEIGHTS[pos].map(([k]) => k);
  // o que pesa na posição fica perto da nota; o resto, bem abaixo (um LB não lança como QB)
  for (const k of ATTRS) a[k] = Math.round(clamp(ovr * (keys.includes(k) ? rng.f(0.86, 1.1) : rng.f(0.42, 0.72)), 28, 95));
  for (let i = 0; i < 8; i++) {
    const d = ovr - computeOvr(pos, a);
    if (d === 0) break;
    for (const k of keys) a[k] = clamp(a[k] + d, 28, 99);
  }
  return a;
}

/**
 * Contrato a partir dos dados reais: cap hit igual em cada ano restante e a fração garantida
 * do OverTheCap virando dead cap (40% como bônus de assinatura, 60% como salário garantido
 * nos primeiros anos que faltam), como costuma ser na NFL.
 */
export function realContract(salario: number, anos: number, garantidoPorAno: number): PlayerContract {
  const years = Math.max(1, anos);
  const ratio = clamp(garantidoPorAno, 0, 1);
  const garantido = Math.round(salario * years * ratio * 10) / 10;
  const bonus = Math.round(garantido * 0.4 * 10) / 10;
  const bonusPerYear = Math.round((bonus / years) * 10) / 10;
  let restante = garantido - bonus;
  const guaranteedSalaryByYear = Array.from({ length: years }, () => {
    const v = Math.min(restante, Math.max(0, salario - bonusPerYear));
    restante -= v;
    return Math.round(v * 10) / 10;
  });
  return {
    years, total: Math.round(salario * years * 10) / 10, bonus, bonusPerYear, bonusRemaining: bonus,
    guaranteedSalaryByYear, structure: 'BALANCED', capHits: Array(years).fill(salario), guaranteed: garantido,
  };
}

let rid = 0;
/** Nota mínima de um calouro real pela escolha: quem sai cedo chega pronto para jogar (QBs fora do top 10 levam mais tempo). */
const pisoCalouro = (pick: number, pos: Pos) => (pick <= 5 ? 78 : pick <= 10 ? 76 : pick <= 32 ? 76 - (pick - 10) * 0.25 : pick <= 64 ? 67 : pick <= 105 ? 62 : 0) - (pos === 'QB' && pick > 10 ? 6 : 0);
function toPlayer(r: Row, teamId: string | null, rng: Rng): Player {
  const [nome, pos, idade, exp, pick, , , nota, capPct, anos, garantidoPorAno] = r;
  const ovr = exp === 0 && pick != null ? Math.max(nota, Math.round(pisoCalouro(pick, pos))) : nota;
  const attrs = attrsForOvr(pos, ovr, rng);
  const real = computeOvr(pos, attrs);
  const rookieDeal = exp <= 3 && pick != null;
  const salario = capPct != null && capPct > 0
    ? Math.max(0.6, Math.round(capPct * CAP_BASE * 10) / 10)
    : rookieDeal ? rookieSalary(real) : Math.max(0.6, salaryFor(real, rng));
  const contrato = anos ?? (rookieDeal ? Math.max(1, 4 - exp) : rng.weighted([1, 2], [65, 35]));
  const careerStats = carreiraReal(r[14]);
  // histórico de todas as temporadas reais; saves antigos do JSON só tinham a anterior
  const hist: Player['hist'] = r[13]?.length ? r[13].map(h => [...h] as Hist)
    : r[12] ? [[DATA.season - 1, r[12][4].toLowerCase(), real, r[12][0], r[12][1], r[12][2], r[12][3]]] : undefined;
  const patches = (r[15] ?? []).map(([ano, id]) => ({ ano, id: `marco_${id}` as PatchId }));
  return {
    id: `r${++rid}`, teamId, nome, pos, idade,
    contract: capPct != null && garantidoPorAno != null ? realContract(salario, contrato, garantidoPorAno) : undefined,
    attrs, ovr: real,
    pot: Math.min(97, real + rng.int(idade < 25 ? 4 : 0, idade < 25 ? 18 : 5)),
    salario,
    contrato,
    status: r[11] === 'PS' ? 'PS' : 'RES',
    lesao: 0, lesaoTipo: null, lesaoTotal: 0,
    moral: rng.int(58, 80),
    clutchRating: clamp(70 + (real > 85 ? 10 : 0) + rng.int(-5, 5), 0, 100),
    tag: false, rookie: exp === 0,
    jogosCarreira: Math.max(careerStats.jogos, exp * 15),
    careerProBowls: 0, careerChampionships: 0,
    anosNoTime: teamId ? rng.int(0, Math.min(exp, 6)) : 0,
    stats: zeroStats(), careerStats,
    ...(hist ? { hist } : {}),
    ...(r[1] === 'LB' && papelReal(hist) !== undefined ? { pressao: papelReal(hist) } : {}),
    ...(patches.length ? { patches } : {}),
    ...(r[6] ? { numero: r[6] } : {}),
  };
}

/** Elenco real do time: 53 ativos (titulares pela nota) + practice squad. */
export function buildRealRoster(sigla: string, teamId: string, rng: Rng): Player[] | null {
  const rows = DATA.teams[sigla];
  if (!rows) return null;
  const out = rows.map(r => toPlayer(r, teamId, rng));
  const ativos = out.filter(p => (p.status !== 'PS' && p.status !== 'IR'));
  for (const [pos, n] of Object.entries(STARTER_SLOTS) as [Pos, number][]) {
    ativos.filter(p => p.pos === pos).sort((a, b) => b.ovr - a.ovr).slice(0, n).forEach(p => { p.status = 'TIT'; });
  }
  return out;
}

export function buildRealFreeAgents(rng: Rng): Player[] {
  return DATA.freeAgents.map(r => toPlayer(r, null, rng));
}

const PRO_BOWLS: Record<string, [number, number]> = { 'Russell Wilson': [10, 1], 'Philip Rivers': [8, 0], 'Teddy Bridgewater': [1, 0] };
/** Quarterbacks reais que pararam antes de 2026 e podem ser chamados de volta. */
export function buildRetiredQBs(): Player[] {
  const rng = new Rng(2026);
  return (aposentadosReais as unknown as Row[]).map((r, i) => ({ ...toPlayer(r, null, rng), id: `apos26-${i}`, careerProBowls: PRO_BOWLS[r[0]][0], careerChampionships: PRO_BOWLS[r[0]][1] }));
}

/** Ajusta a nota de um jogador mexendo só nos atributos que pesam na posição. */
export function setPlayerOvr(p: Player, target: number): void {
  const alvo = clamp(Math.round(target), 30, 99);
  const keys = OVR_WEIGHTS[p.pos].map(([k]) => k);
  for (let i = 0; i < 12; i++) {
    const d = alvo - computeOvr(p.pos, p.attrs);
    if (d === 0) break;
    for (const k of keys) p.attrs[k] = clamp(p.attrs[k] + Math.sign(d) * Math.max(1, Math.abs(d)), 25, 99);
  }
  p.ovr = computeOvr(p.pos, p.attrs);
  if (p.pot < p.ovr) p.pot = p.ovr;
}

/**
 * Técnico principal real do time: nome e retrospecto desde 1999 (temporadas, V-D-E, vitórias em playoffs).
 * O nível sai do aproveitamento, com peso para playoffs; quem tem menos de um ano de dados fica no meio.
 */
export function realHeadCoach(sigla: string): { nome: string; nivel: number; experiencia: number; recorde: string } | null {
  const c = DATA.coaches?.[sigla];
  if (!c) return null;
  const [nome, temps, v, d, e, pv] = c;
  const jogos = v + d + e;
  const wp = jogos ? (v + e * 0.5) / jogos : 0.5;
  const nivel = jogos < 17 ? 3 : clamp(Math.round(0.5 + wp * 5 + Math.min(1, pv / 10)), 1, 5);
  return { nome, nivel, experiencia: Math.max(1, temps), recorde: `${v}-${d}${e ? `-${e}` : ''}${pv ? `, ${pv} vitória(s) em playoffs` : ''}` };
}

/** Retrospecto real (desde 1999) de cada head coach da base, pelo nome: [temporadas, V, D, E, vitórias em playoffs]. */
export function realCoachRecords(): Map<string, [number, number, number, number, number]> {
  const out = new Map<string, [number, number, number, number, number]>();
  for (const c of Object.values(DATA.coaches ?? {})) out.set(c[0], [c[1], c[2], c[3], c[4], c[5]]);
  return out;
}
