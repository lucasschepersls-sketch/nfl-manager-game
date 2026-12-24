/** Rival de mercado: na hora de fechar por um jogador importante, outro time cobre a sua oferta. */
import { melhorNaPos, rivalLeva, rodadaPorJogador } from './aitrades';
import { pickLivre } from './condicional';
import { gmDe } from './donos';
import type { Rng } from './rng';
import { capHitOf, capUsed, teamById } from './season';
import { assetValueFor, chanceFirme, combinacoes, escolhasDe, escolhasFechadas, executeProposal, nomePedido, semanaDaTroca, validateProposal, type TradeResult } from './trades';
import type { GameState, TradeAsset, TradeProposal } from './types';

export interface Disputa { quando: string; to: string; give: TradeAsset[]; get: TradeAsset[]; alvo: string; rival: string; /** rodada da escolha do rival */ rodada: number; /** o que cobre a oferta */ pede: TradeAsset[] }
const CHANCE = 0.35, OVR_MIN = 80;
const chave = (a: TradeAsset) => `${a.futuro ? 'f' : ''}${a.round}.${a.slot}`;

/** Procura quem entraria na disputa e quanto custa cobrir; null se ninguém entra. */
export function montarDisputa(s: GameState, p: TradeProposal, rng: Rng): Disputa | null {
  if (p.from !== s.userTeam || escolhasFechadas(s) || p.give.some(a => a.conditional)) return null;
  const alvo = p.get.map(a => s.players.find(x => x.id === a.playerId)).filter(x => x && x.ovr >= OVR_MIN).sort((a, b) => b!.ovr - a!.ovr)[0];
  if (!alvo || s.disputasFeitas?.includes(`${s.settings.temporada}:${alvo.id}`)) return null;
  const rodada = (id: string) => { for (let r = rodadaPorJogador(alvo); r <= 7; r++) if (s.pickOwners[r - 1]?.some(c => c.owner === id && pickLivre(c))) return r; return 0; };
  const l = s.teams.filter(t => t.id !== s.userTeam && t.id !== p.to && melhorNaPos(s, t.id, alvo.pos) <= alvo.ovr - 3 && capUsed(s, t.id) + capHitOf(alvo) + 1 <= s.settings.cap && rodada(t.id));
  if (!l.length) return null;
  const rival = rng.pick(l).id, ja = new Set(p.give.filter(a => a.kind === 'pick').map(chave));
  const total = p.get.reduce((v, a) => v + assetValueFor(s, p.to, a), 0);
  // cobrir custa de 6% a 30% do que você está levando
  const pede = combinacoes(escolhasDe(s, s.userTeam).filter(a => !ja.has(chave(a))), a => assetValueFor(s, p.to, a)).find(c => c.v >= total * 0.06 && c.v <= total * 0.3 && validateProposal(s, { ...p, give: [...p.give, ...c.l] }).ok)?.l;
  return pede ? { quando: semanaDaTroca(s), to: p.to, give: p.give, get: p.get, alvo: alvo.id, rival, rodada: rodada(rival), pede } : null;
}
export const disputaAtual = (s: GameState) => { const d = s.disputa; return d && d.quando === semanaDaTroca(s) && s.players.find(p => p.id === d.alvo)?.teamId === d.to ? d : null; };

/** A sua proposta: fecha, é recusada, ou outro time entra na conversa. Não altera o estado recebido. */
export function proporComDisputa(s: GameState, p: TradeProposal, rng: Rng, chance = CHANCE): { g: GameState; r: TradeResult } {
  const g = structuredClone(s), viva = disputaAtual(s);
  if (viva && p.get.some(a => a.playerId === viva.alvo)) return { g, r: { ok: false, aceita: false, msg: 'Responda primeiro à disputa por esse jogador.' } };
  const r = executeProposal(g, p, rng);
  if (!r.aceita || viva || !rng.chance(chance) || chanceFirme(s, p) >= 97) return { g, r };
  const d = montarDisputa(s, p, rng); if (!d) return { g, r };
  const z = structuredClone(s); z.disputa = d; (z.disputasFeitas ??= []).push(`${s.settings.temporada}:${d.alvo}`); z.disputasFeitas = z.disputasFeitas.slice(-40);
  return { g: z, r: { ok: true, aceita: false, msg: `${teamById(s, d.rival).sigla} entrou na disputa por ${s.players.find(x => x.id === d.alvo)!.nome}.` } };
}

const perder = (s: GameState, d: Disputa): string => {
  const p = s.players.find(x => x.id === d.alvo), sg = teamById(s, d.rival).sigla;
  if (!p || p.teamId !== d.to) return 'A negociação já tinha acabado.';
  return rivalLeva(s, p, d.rival, d.rodada) ? `${p.nome} vai para o ${sg}.` : `O ${sg} desistiu, e ${p.nome} fica no ${teamById(s, d.to).sigla}.`;
};
export function responderDisputa(s: GameState, cobrir: boolean, rng: Rng): TradeResult {
  const d = disputaAtual(s); s.disputa = undefined;
  if (!d) return { ok: false, aceita: false, msg: 'Essa disputa já terminou.' };
  if (!cobrir) return { ok: true, aceita: false, msg: perder(s, d) };
  const r = executeProposal(s, { from: s.userTeam, to: d.to, give: [...d.give, ...d.pede], get: d.get }, rng, true);
  if (!r.aceita) { s.disputa = d; return r; }
  return { ...r, msg: `Você cobriu a oferta com ${nomePedido(s, d.pede)}. ${gmDe(s, d.to).nome} fechou com você.` };
}
/** Virou a semana sem resposta: o rival fecha. */
export function vencerDisputa(s: GameState) {
  const d = s.disputa; if (!d) return;
  s.disputa = undefined; perder(s, d);
}
