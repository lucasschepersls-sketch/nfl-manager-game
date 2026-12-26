/** Clima de cada partida pelo estádio do mandante e pela época do ano (como na NFL). */
import type { Match, Phase } from './types';

export interface ClimaDef { nome: string; icon: string; pass: number; run: number; fg: number }

export const CLIMA: Record<string, ClimaDef> = {
  coberto: { nome: 'Estádio coberto', icon: '🏟', pass: -1.5, run: 0, fg: 0.5 },
  sol: { nome: 'Ensolarado', icon: '☀', pass: -1.5, run: 0, fg: 0 },
  calor: { nome: 'Calor forte', icon: '🥵', pass: -1, run: -2, fg: 0 },
  nublado: { nome: 'Nublado', icon: '☁', pass: -2.5, run: 0, fg: -1 },
  chuva: { nome: 'Chuva', icon: '🌧', pass: -6, run: -2, fg: -3 },
  vento: { nome: 'Vento forte', icon: '🌬', pass: -6, run: 0, fg: -8 },
  altitude: { nome: 'Sol e altitude', icon: '⛰', pass: -1.5, run: -1.5, fg: 2 },
  frio: { nome: 'Frio intenso', icon: '🥶', pass: -3, run: -1, fg: -4 },
  neve: { nome: 'Neve', icon: '❄', pass: -9, run: -4, fg: -6 },
};

/** Estádios com teto (fixo ou retrátil, que fica fechado no mau tempo). */
const COBERTOS = new Set(['ATL', 'DAL', 'DET', 'HOU', 'IND', 'LV', 'LAR', 'LAC', 'MIN', 'NO', 'ARI']);
/** Frio de verdade no fim do ano; os ventosos ganham rajadas. */
const FRIO = new Set(['BUF', 'GB', 'CHI', 'CLE', 'PIT', 'NE', 'NYG', 'NYJ', 'DEN', 'KC', 'CIN', 'BAL', 'PHI', 'WAS']);
const VENTO = new Set(['BUF', 'CHI', 'CLE', 'NE', 'NYG', 'NYJ', 'BAL']);
const CHUVA = new Set(['SEA', 'MIA', 'TB', 'JAX', 'CAR', 'NE']);
const QUENTE = new Set(['MIA', 'TB', 'JAX', 'CAR', 'TEN', 'SF', 'WAS']);

/** Mês aproximado: 0 = agosto … 6 = fevereiro. */
export function mesDaRodada(fase: Phase, semana: number): number {
  if (fase === 'PRE') return 0;
  if (fase === 'PO') return semana >= 4 ? 6 : 5;
  if (fase === 'REG') return semana <= 4 ? 1 : semana <= 8 ? 2 : semana <= 13 ? 3 : semana <= 17 ? 4 : 5;
  return 0;
}

const hash = (t: string) => {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 100000) / 100000;
};

/** Um em cada quatro jogos a céu aberto é à noite, e o Super Bowl fica sob o teto. Só muda o visual. */
export const jogoNoturno = (matchId: string, clima: string, m?: Pick<Match, 'fase' | 'nobre' | 'feriado'>) => clima !== CLIMA.coberto.nome
  && (m?.fase === 'REG' ? !!m.nobre || m.feriado === 'noite' || m.feriado === 'vespera' : hash(`noite:${matchId}`) < 0.25);

/** Determinístico por partida: a mesma previsão aparece antes do jogo e vale na partida. */
export function climaDaPartida(siglaCasa: string, mes: number, matchId: string, neutro = false): ClimaDef {
  if (neutro || COBERTOS.has(siglaCasa)) return CLIMA.coberto;
  const w: [keyof typeof CLIMA, number][] = [['sol', 46], ['nublado', 24], ['chuva', 12]];
  const tardio = mes >= 3;
  if (CHUVA.has(siglaCasa)) w.push(['chuva', 12]);
  if (QUENTE.has(siglaCasa) && mes <= 2) w.push(['calor', 22]);
  if (VENTO.has(siglaCasa)) w.push(['vento', tardio ? 16 : 7]);
  if (FRIO.has(siglaCasa) && tardio) {
    w.push(['frio', mes === 3 ? 12 : 26]);
    w.push(['neve', mes === 3 ? 4 : 16]);
  }
  const total = w.reduce((a, [, n]) => a + n, 0);
  let r = hash(`${matchId}:${siglaCasa}`) * total;
  for (const [k, n] of w) { r -= n; if (r <= 0) return CLIMA[k]; }
  return CLIMA.sol;
}
