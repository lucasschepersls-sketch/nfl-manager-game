/**
 * Bloco de trocas: você anuncia até cinco jogadores e, a cada semana, os times interessados mandam ofertas.
 * A oferta vale na semana em que chegou e na seguinte. Ser anunciado incomoda o jogador.
 */
import { interessados } from './alvos';
import { notify } from './messaging';
import { anotarMoral } from './termometro';
import { Rng, clamp } from './rng';
import { teamById } from './season';
import { querIr } from './pedidoTroca';
import { executeProposal, nomeAsset, validateProposal } from './trades';
import type { GameState, TradeAsset, TradeProposal } from './types';

export const BLOCO_MAX = 5;
export interface OfertaBloco { id: string; teamId: string; playerId: string; receber: TradeAsset[]; /** vence quando chega a zero */ passos: number }

const proposta = (s: GameState, o: OfertaBloco): TradeProposal => ({ from: s.userTeam, to: o.teamId, give: [{ kind: 'player', playerId: o.playerId }], get: o.receber });
/** Ofertas que ainda podem ser fechadas agora. */
export const ofertasBlocoAtivas = (s: GameState) => (s.ofertasBloco ?? []).filter(o => validateProposal(s, proposta(s, o)).ok);

export function alternarBloco(s: GameState, playerId: string): { ok: boolean; msg: string } {
  const p = s.players.find(x => x.id === playerId && x.teamId === s.userTeam), l = s.blocoTrocas ?? [];
  if (!p) return { ok: false, msg: 'Jogador fora do seu elenco.' };
  if (l.includes(playerId)) { s.blocoTrocas = l.filter(x => x !== playerId); s.ofertasBloco = (s.ofertasBloco ?? []).filter(o => o.playerId !== playerId); return { ok: true, msg: `${p.nome} saiu do bloco de trocas.` }; }
  if (s.settings.fase === 'PO') return { ok: false, msg: 'Trocas fechadas durante os playoffs.' };
  if (p.status === 'PS' || p.status === 'IR' || p.tag) return { ok: false, msg: 'Só jogadores do elenco ativo e sem franchise tag podem ser anunciados.' };
  if (l.length >= BLOCO_MAX) return { ok: false, msg: `O bloco comporta ${BLOCO_MAX} jogadores: tire alguém antes.` };
  s.blocoTrocas = [...l, playerId];
  // a notícia pesa uma vez por ano: tirar e pôr de novo não machuca outra vez
  if (p.anunciado !== s.settings.temporada) { p.anunciado = s.settings.temporada; p.moral = clamp(p.moral - 3, 25, 95); anotarMoral(s, p, -3, 'foi anunciado no bloco de trocas'); }
  return { ok: true, msg: `${p.nome} está no bloco de trocas. As ofertas chegam ao avançar a semana.` };
}

/** Roda ao avançar a semana ou a fase da offseason. */
export function semanaDoBloco(s: GameState, rng: Rng, semPassar = false): number {
  const meus = new Set(s.players.filter(p => p.teamId === s.userTeam && p.status !== 'PS' && p.status !== 'IR' && !p.tag).map(p => p.id));
  s.blocoTrocas = (s.blocoTrocas ?? []).filter(id => meus.has(id));
  s.ofertasBloco = (s.ofertasBloco ?? []).map(o => ({ ...o, passos: o.passos - (semPassar ? 0 : 1) })).filter(o => o.passos > 0 && s.blocoTrocas!.includes(o.playerId) && validateProposal(s, proposta(s, o)).ok);
  if (s.settings.fase === 'PO') { s.ofertasBloco = []; return 0; }
  const novas: OfertaBloco[] = [];
  for (const id of s.blocoTrocas) {
    const p = s.players.find(x => x.id === id)!, pediu = !!p.pedidoTroca && p.pedidoTroca.estado !== 'retirado';
    if (!pediu && !rng.chance(0.75)) continue;
    // quem pediu para sair ouve primeiro os times que escolheu
    const quem = rng.shuffle(interessados(s, id, pediu ? 31 : 6).lista.filter(x => !s.ofertasBloco!.some(o => o.playerId === id && o.teamId === x.teamId))).sort((a, b) => +querIr(p, b.teamId) - +querIr(p, a.teamId)).slice(0, pediu || rng.chance(0.35) ? 2 : 1);
    for (const x of quem) novas.push({ id: `bl${Date.now()}${rng.int(0, 99999)}`, teamId: x.teamId, playerId: id, receber: x.receber, passos: 2 });
  }
  if (!novas.length) return 0;
  s.ofertasBloco = [...novas, ...s.ofertasBloco];
  const linha = (o: OfertaBloco) => `${teamById(s, o.teamId).sigla} paga ${o.receber.map(a => nomeAsset(s, a)).join(' e ')} por ${s.players.find(p => p.id === o.playerId)!.nome}.`;
  notify(s, { category: 'trade', priority: 'urgent', sender: 'Diretor de futebol', senderIcon: '📞', subject: novas.length === 1 ? 'Chegou uma oferta pelo bloco de trocas' : `Chegaram ${novas.length} ofertas pelo bloco de trocas`,
    body: `${novas.map(linha).join('\n')}\nValem até o fim da semana que vem.`, availableActions: [{ id: 'goto-mt', label: 'Ver as ofertas', kind: 'goto', screen: 'mercado-trocas' }] });
  return novas.length;
}

export function responderBloco(s: GameState, id: string, aceitar: boolean, rng: Rng): { ok: boolean; msg: string } {
  const o = s.ofertasBloco?.find(x => x.id === id);
  if (!o) return { ok: false, msg: 'Essa oferta expirou.' };
  s.ofertasBloco = s.ofertasBloco!.filter(x => x.id !== id);
  if (!aceitar) return { ok: true, msg: 'Oferta recusada.' };
  const r = executeProposal(s, proposta(s, o), rng, true);
  if (r.aceita) { s.blocoTrocas = (s.blocoTrocas ?? []).filter(x => x !== o.playerId); s.ofertasBloco = s.ofertasBloco.filter(x => x.playerId !== o.playerId); }
  return { ok: r.ok, msg: r.msg };
}
