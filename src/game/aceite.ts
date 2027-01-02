/**
 * Resposta firme nas negociações: cada pessoa tem, por ano e fase, um ponto a partir do qual aceita.
 * O % mostrado continua sendo a chance da primeira oferta, mas repetir o mesmo contrato (ou um pior)
 * recebe a mesma resposta. Só uma proposta melhor, ou uma situação melhor, muda a decisão.
 */
import type { ContractOffer, GameState, Player } from './types';
import { newSeed } from './rng';

/** Ninguém recusa daqui para cima: é o que o agente pede para fechar. */
export const FECHA_COM = 88;

const momentoContrato = (s: GameState) => `${s.settings.temporada}-${s.settings.fase === 'OFF' ? 'OFF' : 'REG'}`;

/** De 1 a 100, sempre igual para a mesma pessoa no mesmo momento desta carreira. */
export function sorteFirme(s: GameState, id: string): number {
  s.sorteContrato ??= newSeed();
  let h = (2166136261 ^ s.sorteContrato) >>> 0;
  for (const c of `${id}|${momentoContrato(s)}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
  return 1 + ((h ^ (h >>> 16)) >>> 0) % 100;
}
export const aceitaFirme = (s: GameState, id: string, valor: number) => valor >= Math.min(FECHA_COM, sorteFirme(s, id));

/** A última recusa ainda vale para esta proposta? `nota` mede a felicidade de uma oferta hoje. */
export function jaRecusou(s: GameState, p: Player, o: ContractOffer, nota: (o: ContractOffer) => number): boolean {
  const r = p.recusou;
  if (!r || r.quando !== momentoContrato(s) || s.sorteContrato === undefined) return false;
  const v = nota(o);
  return v <= nota(r.oferta) && !aceitaFirme(s, p.id, v);
}
export const anotarRecusa = (s: GameState, p: Player, oferta: ContractOffer) => {
  const quando = momentoContrato(s), antes = p.recusou?.quando === quando ? p.recusou.desde : undefined;
  p.recusou = { quando, oferta: { ...oferta }, desde: antes ?? semanaDoAno(s) };
};
const semanaDoAno = (s: GameState) => s.settings.semana + { PRE: 0, REG: 4, PO: 22, OFF: 0 }[s.settings.fase];
/** Quem recusou e segue sem clube amolece a cada semana da temporada: +5 por semana, até 30. */
export const pressaDeAssinar = (s: GameState, p: Player): number =>
  p.teamId || s.settings.fase === 'OFF' || p.recusou?.quando !== momentoContrato(s) ? 0 : Math.min(30, Math.max(0, semanaDoAno(s) - (p.recusou.desde ?? semanaDoAno(s))) * 5);
export const msgRepetida = (nome: string) => `${nome} já recusou uma proposta assim. Só uma oferta melhor reabre a conversa. Na temporada, quem segue sem clube também cede com as semanas.`;
