/* ============================================================
 * Playbook do modo "controle completo": jogadas de ataque e
 * chamadas de defesa, e como cada uma se sai contra a outra.
 * O motor só usa isto na partida do usuário em controle completo.
 * ============================================================ */

import type { Rng } from './rng';

export type OffPlayId = 'hb_dive' | 'hb_toss' | 'hb_screen' | 'slants' | 'curl_flat' | 'pa_boot' | 'four_verts' | 'qb_sneak';
export type DefPlayId = 'cover3' | 'cover2' | 'cover1' | 'blitz' | 'run_stop' | 'prevent';

export interface OffPlay {
  id: OffPlayId; nome: string; formacao: string; tipo: 'run' | 'pass';
  /** como o motor trata o passe: curto (mais certo), longo (arrisca) ou médio (neutro) */
  passe?: 'short' | 'deep' | 'medio';
  desc: string;
  /** rotas para o desenho: pontos em uma grade 0–100 (x) × 0–60 (y, linha de scrimmage em y=40) */
  rotas: number[][][];
  /** posições do ataque no desenho */
  jogadores: [number, number][];
}
export interface DefPlay { id: DefPlayId; nome: string; formacao: string; desc: string; zonas: { x: number; y: number; w: number; h: number }[]; blitz?: [number, number][] }

const OL: [number, number][] = [[38, 42], [44, 42], [50, 42], [56, 42], [62, 42]];

export const OFF_PLAYS: OffPlay[] = [
  { id: 'hb_dive', nome: 'HB Dive', formacao: 'I-Form', tipo: 'run', desc: 'Corrida pelo meio. Ganho curto e seguro; sofre contra 8 no box.',
    jogadores: [...OL, [50, 47], [50, 52], [50, 57], [14, 42], [80, 42], [68, 43]], rotas: [[[50, 57], [50, 44], [50, 30]]] },
  { id: 'qb_sneak', nome: 'QB Sneak', formacao: 'Under Center', tipo: 'run', desc: 'O QB mergulha atrás do center. Quase sempre 1 a 2 jardas: feita para 3ª e 4ª curtas.',
    jogadores: [...OL, [50, 45], [50, 53], [14, 42], [86, 42], [68, 43], [32, 43]], rotas: [[[50, 45], [50, 36]]] },
  { id: 'hb_toss', nome: 'HB Toss', formacao: 'Singleback', tipo: 'run', desc: 'Corrida para fora. Mais explosiva e mais arriscada; boa contra Cover 2.',
    jogadores: [...OL, [50, 47], [50, 55], [12, 42], [86, 42], [70, 43], [24, 43]], rotas: [[[50, 55], [62, 52], [76, 44], [82, 28]]] },
  { id: 'hb_screen', nome: 'HB Screen', formacao: 'Shotgun', tipo: 'pass', passe: 'short', desc: 'Passe atrás da linha para o RB. Mata a blitz, rende pouco contra zona.',
    jogadores: [...OL, [50, 50], [56, 50], [12, 42], [88, 42], [24, 43], [76, 43]], rotas: [[[56, 50], [66, 50], [72, 46], [76, 34]], [[12, 42], [12, 22]], [[88, 42], [88, 22]]] },
  { id: 'slants', nome: 'Slants', formacao: 'Shotgun', tipo: 'pass', passe: 'short', desc: 'Rotas rápidas em diagonal. Boa contra zona e blitz; sofre na marcação homem.',
    jogadores: [...OL, [50, 50], [44, 50], [12, 42], [88, 42], [24, 43], [76, 43]], rotas: [[[12, 42], [12, 36], [26, 26]], [[88, 42], [88, 36], [74, 26]], [[24, 43], [24, 37], [36, 28]]] },
  { id: 'curl_flat', nome: 'Curl Flat', formacao: 'Singleback', tipo: 'pass', passe: 'medio', desc: 'Passe médio com opção na lateral. Equilibrado; ruim contra blitz.',
    jogadores: [...OL, [50, 47], [50, 55], [12, 42], [86, 42], [70, 43], [26, 43]], rotas: [[[12, 42], [12, 24], [15, 27]], [[86, 42], [86, 24], [83, 27]], [[70, 43], [82, 40]], [[26, 43], [14, 40]]] },
  { id: 'pa_boot', nome: 'PA Boot', formacao: 'I-Form', tipo: 'pass', passe: 'medio', desc: 'Finge a corrida e o QB sai rolando. Ótima contra 8 no box, perigosa contra blitz.',
    jogadores: [...OL, [50, 47], [50, 52], [50, 57], [14, 42], [80, 42], [68, 43]], rotas: [[[50, 47], [64, 50], [72, 46]], [[14, 42], [14, 30], [60, 18]], [[68, 43], [76, 30], [90, 24]], [[80, 42], [80, 14]]] },
  { id: 'four_verts', nome: 'Four Verticals', formacao: 'Shotgun', tipo: 'pass', passe: 'deep', desc: 'Quatro recebedores fundo. Jogada grande contra homem e blitz; Cover 2 e prevent fecham.',
    jogadores: [...OL, [50, 50], [44, 50], [12, 42], [88, 42], [24, 43], [76, 43]], rotas: [[[12, 42], [12, 4]], [[88, 42], [88, 4]], [[24, 43], [30, 4]], [[76, 43], [70, 4]]] },
];

export const DEF_PLAYS: DefPlay[] = [
  { id: 'cover3', nome: 'Cover 3', formacao: '4-3', desc: 'Defesa equilibrada: três fundos em zona, quatro embaixo.',
    zonas: [{ x: 2, y: 2, w: 32, h: 18 }, { x: 34, y: 2, w: 32, h: 18 }, { x: 66, y: 2, w: 32, h: 18 }] },
  { id: 'cover2', nome: 'Cover 2', formacao: 'Nickel', desc: 'Dois safeties fundo: fecha a bomba, abre espaço para a corrida pela lateral.',
    zonas: [{ x: 2, y: 2, w: 48, h: 16 }, { x: 50, y: 2, w: 48, h: 16 }, { x: 4, y: 20, w: 20, h: 14 }, { x: 76, y: 20, w: 20, h: 14 }] },
  { id: 'cover1', nome: 'Cover 1 Man', formacao: '4-3', desc: 'Marcação homem a homem com um safety fundo. Abafa passes curtos.',
    zonas: [{ x: 30, y: 2, w: 40, h: 16 }] },
  { id: 'blitz', nome: 'Cover 0 Blitz', formacao: '3-4', desc: 'Todo mundo no QB. Gera sacks; se a bola sair, é jogada grande.',
    zonas: [], blitz: [[30, 30], [40, 30], [60, 30], [70, 30], [50, 28]] },
  { id: 'run_stop', nome: 'Run Stop', formacao: '46 Bear', desc: '8 homens no box contra a corrida. Vulnerável ao play-action e à bomba.',
    zonas: [{ x: 28, y: 26, w: 44, h: 12 }] },
  { id: 'prevent', nome: 'Prevent', formacao: 'Dime', desc: 'Todos recuados: não cede a bomba, mas entrega o passe curto e a corrida.',
    zonas: [{ x: 2, y: 2, w: 96, h: 14 }] },
];

const DEF_ORDEM: DefPlayId[] = ['cover3', 'cover2', 'cover1', 'blitz', 'run_stop', 'prevent'];
/** Vantagem do ataque (−1 a +1) de cada jogada contra cada chamada de defesa, na ordem de DEF_ORDEM. */
const MATRIZ: Record<OffPlayId, number[]> = {
  hb_dive:    [0.1, 0.3, 0.1, 0.2, -0.7, 0.5],
  hb_toss:    [0.0, 0.4, 0.2, -0.3, -0.5, 0.5],
  hb_screen:  [0.0, -0.2, 0.1, 0.8, 0.2, 0.3],
  slants:     [0.3, 0.0, -0.4, 0.4, 0.3, 0.5],
  curl_flat:  [0.2, -0.2, 0.2, -0.4, 0.4, 0.4],
  pa_boot:    [-0.1, 0.1, 0.0, -0.6, 0.8, -0.2],
  four_verts: [-0.3, -0.6, 0.4, 0.5, 0.6, -0.8],
  qb_sneak:   [0.3, 0.3, 0.3, 0.0, -0.3, 0.6],
};

export const offPlay = (id: string) => OFF_PLAYS.find(p => p.id === id);
export const defPlay = (id: string) => DEF_PLAYS.find(p => p.id === id);
export const isOffPlay = (id: string): id is OffPlayId => !!offPlay(id);
export const isDefPlay = (id: string): id is DefPlayId => !!defPlay(id);

/** Vantagem do ataque; o −0,16 compensa a tabela, que é otimista para o ataque. */
export function confronto(o: OffPlayId, d: DefPlayId): number {
  return (MATRIZ[o][DEF_ORDEM.indexOf(d)] ?? 0) - 0.16;
}

export interface Situacao { down: number; toGo: number; ball: number; clock: number; diff: number }

/** Defesa da IA: lê a situação e a tendência recente do ataque do usuário. */
export function iaDefesa(rng: Rng, s: Situacao, estiloDC: string | null, recentes: OffPlayId[]): DefPlayId {
  const w: Record<DefPlayId, number> = { cover3: 30, cover2: 20, cover1: 15, blitz: 12, run_stop: 13, prevent: 0 };
  if (s.toGo <= 2) { w.run_stop += 30; w.cover2 -= 10; }
  if (s.toGo >= 8) { w.cover2 += 15; w.blitz += 8; w.run_stop -= 8; }
  if (s.ball >= 90) { w.run_stop += 12; w.cover1 += 10; w.cover2 -= 10; }
  // segurando vantagem no fim do jogo: recua
  if (s.clock >= 3300 && s.diff <= -9) w.prevent += 35;
  if (estiloDC === 'blitz') w.blitz += 12;
  if (estiloDC === 'cobertura') w.cover2 += 12;
  // a defesa se adapta ao que o usuário mais chama
  if (recentes.length >= 4) {
    const corridas = recentes.filter(id => offPlay(id)?.tipo === 'run').length / recentes.length;
    const fundos = recentes.filter(id => id === 'four_verts' || id === 'pa_boot').length / recentes.length;
    const curtos = recentes.filter(id => id === 'slants' || id === 'hb_screen').length / recentes.length;
    if (corridas >= 0.6) w.run_stop += 20;
    if (fundos >= 0.4) w.cover2 += 18;
    if (curtos >= 0.5) w.cover1 += 18;
  }
  // jogada repetida: o coordenador defensivo prepara o antídoto
  const cont = new Map<OffPlayId, number>();
  for (const id of recentes.slice(-6)) cont.set(id, (cont.get(id) ?? 0) + 1);
  for (const [id, n] of cont) {
    if (n < 2) continue;
    const antidotos = [...DEF_ORDEM].filter(d => w[d] > 0 || d !== 'prevent').sort((a, b) => confronto(id, a) - confronto(id, b));
    w[antidotos[0]] += n * 14; w[antidotos[1]] += n * 5;
  }
  const ids = DEF_ORDEM;
  return rng.weighted(ids, ids.map(id => Math.max(0.5, w[id])));
}

/** Ataque da IA: o motor já sorteou corrida ou passe; aqui escolhe a jogada do tipo. */
export function iaAtaque(rng: Rng, corrida: boolean, s: Situacao): OffPlayId {
  if (corrida) return rng.weighted<OffPlayId>(['hb_dive', 'hb_toss'], s.toGo <= 2 ? [80, 20] : [55, 45]);
  const ids: OffPlayId[] = ['hb_screen', 'slants', 'curl_flat', 'pa_boot', 'four_verts'];
  const w = [12, 28, 25, 15, 20];
  if (s.toGo >= 10) { w[4] += 15; w[1] -= 10; }
  if (s.toGo <= 4) { w[1] += 12; w[4] -= 10; }
  return rng.weighted(ids, w.map(x => Math.max(1, x)));
}
