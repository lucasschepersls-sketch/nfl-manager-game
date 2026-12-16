/* ============================================================
 * Elencos reais da NFL (gerados por scripts/build_real_rosters.py
 * a partir do nflverse: rosters, snaps, estatísticas e contratos
 * do OverTheCap). As notas são estimadas a partir desses dados.
 * ============================================================ */

import type { Attrs, Player, Pos } from './types';
import { zeroStats } from './types';
import { Rng, clamp } from './rng';
import { CAP_BASE, OVR_WEIGHTS, STARTER_SLOTS, computeOvr, rookieSalary, salaryFor } from './data';
import raw from './realRosters.json';

type Row = [string, Pos, number, number, number | null, string, number | null, number, number | null, number | null, number | null, 'A' | 'PS' | 'FA'];
const DATA = raw as unknown as { season: number; teams: Record<string, Row[]>; freeAgents: Row[] };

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

let rid = 0;
function toPlayer(r: Row, teamId: string | null, rng: Rng): Player {
  const [nome, pos, idade, exp, pick, , , ovr, capPct, anos] = r;
  const attrs = attrsForOvr(pos, ovr, rng);
  const real = computeOvr(pos, attrs);
  const rookieDeal = exp <= 3 && pick != null;
  const salario = capPct != null && capPct > 0
    ? Math.max(0.6, Math.round(capPct * CAP_BASE * 10) / 10)
    : rookieDeal ? rookieSalary(real) : Math.max(0.6, salaryFor(real, rng));
  return {
    id: `r${++rid}`, teamId, nome, pos, idade,
    attrs, ovr: real,
    pot: Math.min(97, real + rng.int(idade < 25 ? 4 : 0, idade < 25 ? 18 : 5)),
    salario,
    contrato: anos ?? (rookieDeal ? Math.max(1, 4 - exp) : rng.weighted([1, 2], [65, 35])),
    status: r[11] === 'PS' ? 'PS' : 'RES',
    lesao: 0, lesaoTipo: null, lesaoTotal: 0,
    moral: rng.int(58, 80),
    clutchRating: clamp(70 + (real > 85 ? 10 : 0) + rng.int(-5, 5), 0, 100),
    tag: false, rookie: exp === 0,
    jogosCarreira: exp * 15,
    careerProBowls: 0, careerChampionships: 0,
    anosNoTime: teamId ? rng.int(0, Math.min(exp, 6)) : 0,
    stats: zeroStats(), careerStats: zeroStats(),
  };
}

/** Elenco real do time: 53 ativos (titulares pela nota) + practice squad. */
export function buildRealRoster(sigla: string, teamId: string, rng: Rng): Player[] | null {
  const rows = DATA.teams[sigla];
  if (!rows) return null;
  const out = rows.map(r => toPlayer(r, teamId, rng));
  const ativos = out.filter(p => p.status !== 'PS');
  for (const [pos, n] of Object.entries(STARTER_SLOTS) as [Pos, number][]) {
    ativos.filter(p => p.pos === pos).sort((a, b) => b.ovr - a.ovr).slice(0, n).forEach(p => { p.status = 'TIT'; });
  }
  return out;
}

export function buildRealFreeAgents(rng: Rng): Player[] {
  return DATA.freeAgents.map(r => toPlayer(r, null, rng));
}
