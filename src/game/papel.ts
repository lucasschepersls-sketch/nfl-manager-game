import type { Player } from './types';

/** LB de pressão caça o QB (muitos sacks, poucos tackles); o interno joga no meio (o contrário). O papel não muda na carreira. */
export function ehPressao(p: Pick<Player, 'pos' | 'id' | 'pressao'>): boolean {
  if (p.pos !== 'LB') return false;
  if (p.pressao !== undefined) return p.pressao;
  let h = 7;
  for (let i = 0; i < p.id.length; i++) h = (h * 31 + p.id.charCodeAt(i)) >>> 0;
  return h % 100 < 45;
}

/** Papel de quem já jogou na NFL, pelos números reais (temporada, time, nota, jogos, tackles, sacks, INT). */
export function papelReal(hist: Player['hist'], ate = 2026): boolean | undefined {
  const l = (hist ?? []).filter(h => h[0] < ate), tk = l.reduce((a, h) => a + h[4], 0), sk = l.reduce((a, h) => a + h[5], 0);
  return tk >= 20 ? sk * 12 > tk : undefined;
}

export const nomePapel = (p: Player): string | null => p.pos !== 'LB' ? null : ehPressao(p) ? 'Linebacker de pressão' : 'Linebacker interno';
