/** Quanto vale cada situação de jogo, para medir o efeito das suas decisões, e a leitura do 1º tempo no intervalo. */
import { clamp } from './rng';
import { FOCOS, type FocoPlano } from './gameplan';
import type { DecisionPoint, PlayCall } from './engine';

/** Pontos esperados de uma 1ª descida na linha `ball` (0 = própria end zone). */
const epPrimeira = (ball: number) => ball >= 100 ? 6.95 : clamp(-1.6 + ball * 0.066 + Math.max(0, ball - 90) * 0.08, -1.6, 5.8);
const chanceFg = (dist: number) => dist > 60 ? 0 : clamp(0.96 - (dist - 20) * 0.009, 0.2, 0.97);
/** Pontos esperados da posse. Na 4ª descida, os da melhor escolha entre converter, chutar e devolver. */
export function pontosEsperados(ball: number, down: number, toGo: number): number {
  if (ball >= 100) return 6.95;
  if (down <= 1) return epPrimeira(ball);
  if (down < 4) return epPrimeira(ball) - (down === 2 ? 0.25 : 0.8) - Math.max(0, toGo - (down === 2 ? 7 : 4)) * 0.08;
  const p = clamp(0.68 - toGo * 0.05, 0.12, 0.65), fg = chanceFg(117 - ball);
  return Math.max(
    p * epPrimeira(Math.min(100, ball + toGo)) - (1 - p) * epPrimeira(100 - ball),
    fg ? fg * (3 - epPrimeira(27)) - (1 - fg) * epPrimeira(100 - ball) : -9,
    ball < 65 ? -epPrimeira(clamp(100 - ball - 42, 12, 80)) : -9);
}
/** Chance de vitória (0 a 100) com `saldo` pontos de vantagem esperada e `resta` segundos de jogo. */
export const chanceVitoria = (saldo: number, resta: number) => 100 / (1 + Math.exp(-1.7 * saldo / (13 * Math.sqrt(Math.max(0, resta) / 3600) + 0.9)));

export interface DecisaoFeita {
  tipo: DecisionPoint['tipo']; call: PlayCall; clock: number; meu: number; deles: number;
  down: number; toGo: number; ball: number; fgDist: number;
  /** quanto a chance de vitória mudou até o lance seguinte, em pontos percentuais */
  delta: number; lance?: string;
}
export interface ResumoDecisoes { n: number; soma: number; boas: DecisaoFeita[]; ruins: DecisaoFeita[] }
export function resumirDecisoes(l: DecisaoFeita[]): ResumoDecisoes | undefined {
  if (!l.length) return undefined;
  const o = [...l].sort((a, b) => b.delta - a.delta);
  return { n: l.length, soma: Math.round(l.reduce((t, x) => t + x.delta, 0)), boas: o.filter(x => x.delta >= 2).slice(0, 4), ruins: o.reverse().filter(x => x.delta <= -2).slice(0, 4) };
}

/* ---------- intervalo ---------- */
export interface MeioTempo { passe: number; corrida: number; sacksSofridos: number; tos: number }
export interface AjusteIntervalo { foco: FocoPlano | null; certo: boolean }
/** O quanto o 1º tempo pede cada ajuste. A partir de 1, ele acerta o problema (ou a força) do jogo. */
export function leituraIntervalo(meu: MeioTempo, deles: MeioTempo): Record<FocoPlano, number> {
  return {
    parar_corrida: deles.corrida / 65, parar_passe: deles.passe / 130, pressao: deles.passe / 190 + (deles.sacksSofridos ? 0 : 0.35),
    impor_corrida: meu.corrida / 75, atacar_alto: meu.passe / 150, proteger_qb: meu.sacksSofridos / 2,
  };
}
export function melhorAjuste(l: Record<FocoPlano, number>): FocoPlano { return (Object.keys(FOCOS) as FocoPlano[]).sort((a, b) => l[b] - l[a])[0]; }
