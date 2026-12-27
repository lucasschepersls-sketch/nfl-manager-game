/** Ponto de equilíbrio da moral: para onde cada jogador tende, dada a situação dele e do time. */
import type { GameState, Player } from './types';
import { clamp } from './rng';
import { baseMarketValue, mercadoDe } from './contracts';
import { personalidade, reacao, temperamento } from './personalidade';

export interface ContextoMoral { campanha: number; quimica: number; lideres: number }

export function contextoMoral(s: GameState, teamId: string): ContextoMoral {
  let v = 0, j = 0;
  for (const m of s.matches) {
    if (!m.jogada || m.fase === 'PRE' || (m.casa !== teamId && m.fora !== teamId)) continue;
    const pro = m.casa === teamId ? m.placarCasa! : m.placarFora!, con = m.casa === teamId ? m.placarFora! : m.placarCasa!;
    j++; v += pro > con ? 1 : pro === con ? 0.5 : 0;
  }
  return {
    campanha: (v + 2) / (j + 4),   // no começo da temporada, poucos jogos pesam pouco
    quimica: s.teams.find(t => t.id === teamId)?.quimica ?? 60,
    lideres: Math.min(3, s.players.filter(p => p.teamId === teamId && p.status === 'TIT' && personalidade(p) === 'lider').length),
  };
}

export function equilibrioMoral(s: GameState, p: Player, c: ContextoMoral = contextoMoral(s, p.teamId ?? '')): number {
  let e = 62 + (c.campanha - 0.5) * 34 + clamp((c.quimica - 62) * 0.25, -6, 6) + c.lideres + temperamento(p);
  if (p.status === 'TIT') e += 3;
  else if (p.status === 'RES' && p.ovr >= 75) e -= 8;
  if (p.contrato <= 1 && p.ovr >= 78) e -= 4;
  if (p.holdout) e -= 25; else if (p.holdin) e -= 12;
  const t = personalidade(p);
  if (t === 'lider') e += 5;
  if (t === 'mercenario' && p.ovr >= 70) {
    const mv = baseMarketValue(p.ovr, mercadoDe(p), p.idade, s.settings.inflacao);
    const r = mv > 0 ? p.salario / mv : 1;
    e += r < 0.8 ? -8 : r >= 1 ? 4 : 0;
  }
  return Math.round(clamp(e, 30, 92));
}

/** Depois do jogo: o resultado mexe na hora, e a moral anda 25% do caminho até o equilíbrio. */
export function moralDepoisDoJogo(s: GameState, p: Player, resultado: number, c: ContextoMoral): number {
  return clamp(p.moral + reacao(p, resultado) + Math.round((equilibrioMoral(s, p, c) - p.moral) * 0.25), 25, 95);
}

/** Virada de temporada: quase tudo recomeça, com um resto do que ficou do ano anterior. */
export const moralDeInicio = (p: Player) =>
  Math.round(clamp(68 + temperamento(p) + (personalidade(p) === 'lider' ? 4 : 0) + (p.moral - 68) * 0.2, 50, 85));
