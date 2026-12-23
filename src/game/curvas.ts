/** Curva semanal de uma temporada (pontos feitos/sofridos por jogo da temporada regular e playoffs). */
import type { GameState } from './types';

export interface CurvaTemporada { temporada: number; teamId: string; pf: number[]; pa: number[]; rotulo?: string }

export function curvaTemporada(g: GameState, teamId = g.userTeam): CurvaTemporada {
  const jogos = g.matches.filter(m => m.jogada && m.fase !== 'PRE' && (m.casa === teamId || m.fora === teamId))
    .sort((a, b) => (a.fase === b.fase ? a.rodada - b.rodada : a.fase === 'REG' ? -1 : 1));
  const pf: number[] = [], pa: number[] = [];
  for (const m of jogos) {
    const casa = m.casa === teamId;
    pf.push((casa ? m.placarCasa : m.placarFora) ?? 0);
    pa.push((casa ? m.placarFora : m.placarCasa) ?? 0);
  }
  return { temporada: g.settings.temporada, teamId, pf, pa };
}

/** Guarda a curva do seu time ao fim da temporada (máx. 15 anos). */
export function arquivarCurva(g: GameState): void {
  const c = curvaTemporada(g);
  if (!c.pf.length) return;
  const lista = (g.curvas ?? []).filter(x => x.temporada !== c.temporada);
  lista.push(c);
  g.curvas = lista.slice(-15);
}

/** Vitórias acumuladas jogo a jogo (empate vale meia). */
export function vitoriasAcumuladas(c: CurvaTemporada): number[] {
  let w = 0;
  return c.pf.map((p, i) => (w += p > c.pa[i] ? 1 : p === c.pa[i] ? 0.5 : 0));
}
