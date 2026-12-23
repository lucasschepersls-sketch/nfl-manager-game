/* Linha do tempo da carreira de cada jogador. */
import type { Player } from './types';

export function addEvento(p: Player, ano: number, txt: string) {
  p.eventos = [...(p.eventos ?? []), { ano, txt }].slice(-40);
}
