/** Histórico de promessas: sua palavra vale (ou custa) nas renovações dos próximos anos. */
import type { GameState, Player } from './types';
import { clamp } from './rng';

export interface PromessaFechada { pid: string; nome: string; tipo: 'snaps' | 'contrato'; ano: number; ok: boolean }

export function registrarPalavra(s: GameState, p: Player, tipo: PromessaFechada['tipo'], ok: boolean) {
  const l = (s.palavra ??= []);
  l.push({ pid: p.id, nome: p.nome, tipo, ano: s.settings.temporada, ok });
  if (l.length > 40) l.splice(0, l.length - 40);
}

const PESO = [1, 0.6, 0.3];
/** Pontos na chance de renovar: +2 por promessa cumprida, −5 por quebrada, perdendo força em 3 anos. Quem foi enganado cobra em dobro. */
export function bonusPalavra(s: GameState, pid?: string): number {
  let t = 0;
  for (const x of s.palavra ?? []) {
    const peso = PESO[Math.max(0, s.settings.temporada - x.ano)] ?? 0;
    t += (x.ok ? 2 : -5) * peso * (x.pid === pid ? 2 : 1);
  }
  return Math.round(clamp(t, -15, 8));
}
export const reputacaoPalavra = (v: number) => v >= 4 ? 'Homem de palavra' : v <= -5 ? 'Promete e não cumpre' : 'Sem fama formada';
