/**
 * Vestiário: um número só (0 a 99) por time. Junta a moral dos principais jogadores, o clima do grupo e o entrosamento.
 * É o que aparece na tela e o que o motor usa em campo.
 */
import type { Player, Team } from './types';

const LIDERES_MAX = 3;
/** Líderes: veteranos (29+), 3+ anos no clube, bons e de moral alta. */
export const lideresDe = (ps: Player[]) => ps.filter(x => x.idade >= 29 && (x.anosNoTime ?? 0) >= 3 && x.moral >= 70 && x.ovr >= 76).sort((a, b) => b.ovr - a.ovr).slice(0, LIDERES_MAX);

export function notaVestiario(t: Pick<Team, 'moral' | 'quimica'>, elenco: Player[]): number {
  const ps = elenco.filter(p => p.status !== 'PS').sort((a, b) => b.ovr - a.ovr).slice(0, 22);
  const media = ps.length ? ps.reduce((a, p) => a + p.moral, 0) / ps.length : 60;
  return Math.max(0, Math.min(99, Math.round(media * 0.6 + t.moral * 0.25 + (t.quimica ?? 65) * 0.15 + lideresDe(ps).length * 2)));
}

/** Quanto o vestiário põe (ou tira) da nota do time em campo: no máximo 1 ponto. */
export const efeitoVestiario = (nota: number) => Math.max(-1, Math.min(1, (nota - 62) / 25));
