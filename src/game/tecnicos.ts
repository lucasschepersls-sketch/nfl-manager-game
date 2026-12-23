/**
 * Ranking histórico de técnicos: o retrospecto real antes do jogo (desde 1999) somado às temporadas simuladas,
 * que saem do histórico das franquias (cada temporada guarda o head coach).
 */
import type { GameState } from './types';
import { realCoachRecords } from './realRosters';

export interface LinhaTecnico {
  nome: string; times: string[]; atual?: string; humano?: boolean;
  real?: { t: number; v: number; d: number; e: number; pv: number };
  jogo: { t: number; v: number; d: number; e: number; pv: number; titulos: number; playoffs: number };
  total: { t: number; v: number; d: number; e: number; pv: number; pct: number };
}

/** Vitórias em playoffs pela fase em que o time caiu (quem tem bye pula a primeira rodada). */
function vitoriasPlayoff(finish: string | undefined, seed: number | null): number {
  const rodada: Record<string, number> = { 'Wild Card': 1, Divisional: 2, 'Final de Conferência': 3, 'Vice-campeão': 4, 'Campeão': 5 };
  const r = rodada[finish ?? ''] ?? 0;
  if (!r) return 0;
  return Math.max(0, r - 1 - (seed === 1 ? 1 : 0));
}

export function rankingTecnicos(s: GameState): LinhaTecnico[] {
  const reais = realCoachRecords();
  const linhas = new Map<string, LinhaTecnico>();
  const pegar = (nome: string) => {
    let l = linhas.get(nome);
    if (!l) {
      const r = reais.get(nome);
      l = { nome, times: [], jogo: { t: 0, v: 0, d: 0, e: 0, pv: 0, titulos: 0, playoffs: 0 }, total: { t: 0, v: 0, d: 0, e: 0, pv: 0, pct: 0 },
        real: r ? { t: r[0], v: r[1], d: r[2], e: r[3], pv: r[4] } : undefined };
      linhas.set(nome, l);
    }
    return l;
  };
  for (const [teamId, h] of Object.entries(s.historico ?? {})) {
    const sigla = s.teams.find(t => t.id === teamId)?.sigla ?? teamId.toUpperCase();
    for (const r of h.seasons) {
      if (!r.coach || r.coach === '—') continue;
      const l = pegar(r.coach);
      l.jogo.t++; l.jogo.v += r.vitorias; l.jogo.d += r.derrotas; l.jogo.e += r.empates ?? 0;
      l.jogo.pv += vitoriasPlayoff(r.playoffFinish, r.seed ?? null);
      if (r.superBowl) l.jogo.titulos++;
      if (r.playoffs) l.jogo.playoffs++;
      if (!l.times.includes(sigla)) l.times.push(sigla);
    }
  }
  for (const m of s.staff.filter(x => x.funcao === 'Técnico Principal')) {
    const l = pegar(m.nome);
    const sigla = s.teams.find(t => t.id === m.teamId)?.sigla;
    if (sigla) { l.atual = sigla; if (!l.times.includes(sigla)) l.times.push(sigla); }
    if (m.isHuman) l.humano = true;
  }
  for (const l of linhas.values()) {
    const r = l.real ?? { t: 0, v: 0, d: 0, e: 0, pv: 0 };
    const t = { t: r.t + l.jogo.t, v: r.v + l.jogo.v, d: r.d + l.jogo.d, e: r.e + l.jogo.e, pv: r.pv + l.jogo.pv, pct: 0 };
    const j = t.v + t.d + t.e; t.pct = j ? (t.v + t.e * 0.5) / j : 0;
    l.total = t;
  }
  return [...linhas.values()].filter(l => l.total.t > 0 || l.atual);
}

export interface TemporadaTecnico { ano: number; teamId: string; v: number; d: number; e: number; pf: number; pc: number; fase: string; titulo: boolean }
/** Temporadas jogadas aqui por um técnico, em ordem. */
export function temporadasDoTecnico(s: GameState, nome: string): TemporadaTecnico[] {
  const out: TemporadaTecnico[] = [];
  for (const [teamId, h] of Object.entries(s.historico ?? {}))
    for (const r of h.seasons) if (r.coach === nome)
      out.push({ ano: r.temporada, teamId, v: r.vitorias, d: r.derrotas, e: r.empates ?? 0, pf: r.pf, pc: r.pc,
        fase: r.superBowl ? 'Campeão' : r.playoffFinish ?? (r.playoffs ? 'Playoffs' : r.divisionTitle ? 'Título da divisão' : '–'), titulo: r.superBowl });
  return out.sort((a, b) => a.ano - b.ano);
}
