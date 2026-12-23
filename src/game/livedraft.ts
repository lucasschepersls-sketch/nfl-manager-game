/** Draft ao vivo: dono real de cada escolha, ticker com reação da torcida e trocas para baixo. */
import { anotarDestino } from './balanco';
import { pesoFicha } from './ficha';
import type { GameState, Player } from './types';

export type Reacao = 'roubo' | 'justo' | 'reach';
export interface DraftLogEntry { round: number; pick: number; teamId: string; playerId: string; nome: string; pos: Player['pos']; college?: string; reacao: Reacao; via?: string }
export interface TradeDownOffer { teamId: string; round: number; idx: number; extraRound: number; futuro?: boolean; melhorada?: boolean }

/** Quem está com a escolha agora (picks trocadas valem: a ordem é das franquias originais). */
export function pickOwnerAt(s: GameState, round: number, idx: number): string {
  const d = s.draftState!;
  if (idx >= 32) return d.comp?.[round]?.[idx - 32] ?? d.order[31];
  const orig = d.order[idx];
  const slot = s.teams.findIndex(t => t.id === orig);
  return s.pickOwners?.[round - 1]?.[slot]?.owner ?? orig;
}

/** Tamanho da rodada: 32 + escolhas compensatórias. */
export const roundSize = (d: NonNullable<GameState['draftState']>, round: number) => 32 + (d.comp?.[round]?.length ?? 0);
/** Número geral da escolha atual, contando as compensatórias das rodadas anteriores. */
export function overallPick(d: NonNullable<GameState['draftState']>): number {
  let n = 0;
  for (let r = 1; r < d.round; r++) n += roundSize(d, r);
  return n + d.pick + 1;
}

/** Escolhas compensatórias: perdas líquidas de free agents (OVR 65+) viram picks extras nas rodadas 3–7. */
export function computeCompPicks(s: GameState): { teamId: string; round: number; nome: string }[] {
  const d = s.draftState;
  if (!d) return [];
  const mov = s.faMov ?? [];
  const out: { teamId: string; round: number; nome: string; ovr: number }[] = [];
  for (const t of s.teams) {
    const perdas = mov.filter(m => m.de === t.id).sort((a, b) => b.ovr - a.ovr);
    const ganhos = mov.filter(m => m.para === t.id).length;
    const liquido = Math.min(4, perdas.length - ganhos);
    for (let i = 0; i < liquido; i++) {
      const m = perdas[i];
      const round = m.ovr >= 80 ? 3 : m.ovr >= 75 ? 4 : m.ovr >= 71 ? 5 : m.ovr >= 68 ? 6 : 7;
      out.push({ teamId: t.id, round, nome: m.nome, ovr: m.ovr });
    }
  }
  out.sort((a, b) => a.round - b.round || b.ovr - a.ovr);
  const sel = out.slice(0, 32);   // a NFL distribui até 32 por ano
  // regra de 2020: perder um coordenador para virar HC rende pick de 3ª rodada (fora do limite de 32)
  const staff = (s.compStaff ?? []).slice(0, 8).map(c => ({ teamId: c.teamId, round: 3, nome: `${c.nome} (comissão)`, ovr: 99 }));
  s.compStaff = [];
  const todos = [...staff, ...sel].sort((a, b) => a.round - b.round || b.ovr - a.ovr);
  d.comp = {};
  for (const c of todos) (d.comp[c.round] ??= []).push(c.teamId);
  return todos;
}

export function onClock(s: GameState): string | null {
  const d = s.draftState;
  if (!d || d.done) return null;
  return pickOwnerAt(s, d.round, d.pick);
}

/**
 * Peso da posição no draft, calibrado pelas 1ªs rodadas reais de 2015 a 2024 (média por ano):
 * DL/EDGE ~7, OL ~5,5 (quase tudo OT), WR ~4,5, CB ~4,5, QB ~3,5, RB ~1,5, LB ~1,5, S ~1,5, TE ~1; K/P nenhum.
 * QB sobe mais que o talento indica; RB, LB, TE e S caem; K/P raramente antes da 4ª rodada.
 */
export const POS_DRAFT_BONUS: Record<Player['pos'], number> = { QB: 5.5, DL: 2.5, CB: 3.5, WR: 2.5, OL: 2.5, S: -3.5, LB: -4.5, TE: -3.5, RB: -2, K: -18, P: -20 };
/** Valor de consenso do prospecto: talento + peso da posição + interesse dos GMs. */
export const draftValue = (x: Player) => x.pot * 0.7 + x.ovr * 0.3 + POS_DRAFT_BONUS[x.pos] + Math.min(5, (x.scout?.aiHeat ?? 0) * 0.15) - pesoFicha(x);
const valor = draftValue;

/** Escolha geral projetada (#1…#224) de cada prospecto pelo board de consenso. */
export function projectedPicks(s: GameState): Map<string, number> {
  const d = s.draftState;
  if (d?.projecao) return new Map(Object.entries(d.projecao));
  const feitos = d ? overallPick(d) - 1 : 0;
  const ranked = [...s.draftClass].sort((a, b) => draftValue(b) - draftValue(a));
  return new Map(ranked.map((p, i) => [p.id, feitos + i + 1]));
}
/** Congela a projeção no início do draft, para medir quem caiu ou subiu. */
export function freezeProjection(s: GameState) {
  if (s.draftState) s.draftState.projecao = Object.fromEntries(projectedPicks(s));
}

/** Chamar antes de remover o prospecto da classe. */
export function logPick(s: GameState, teamId: string, p: Player) {
  const d = s.draftState!;
  const n = overallPick(d);   // escolha geral
  // valores da classe inteira no início do draft: o "big board" de consenso
  if (!d.consenso) {
    const feitos = (d.log ?? []).length;
    d.consenso = [...Array(feitos).fill(999), ...s.draftClass.map(valor)].sort((a, b) => b - a);
  }
  const me = valor(p);
  const rank = d.consenso.filter(v => v > me).length + 1;
  const tol = Math.max(2, Math.round(n * 0.16));
  const reacao: Reacao = rank + tol < n ? 'roubo' : rank > n + tol * 1.5 ? 'reach' : 'justo';
  const orig = d.order[d.pick] ?? teamId;
  (d.log ??= []).push({ round: d.round, pick: d.pick + 1, teamId, playerId: p.id, nome: p.nome, pos: p.pos, college: p.scout?.college, reacao, via: orig !== teamId ? orig : undefined });
  if (d.log.length > 260) d.log.shift();
  if (d.pick < 32) anotarDestino(s, { round: d.round, slot: s.teams.findIndex(t => t.id === orig) }, teamId, p, n);
}

export const REACAO_TXT: Record<Reacao, string[]> = {
  roubo: ['Torcida vibra: que roubo!', 'Achado da noite!', 'Os analistas aplaudem.'],
  justo: ['Escolha dentro do esperado.', 'Torcida aprova.', 'Faz sentido para o elenco.'],
  reach: ['Torcida vaia: cedo demais!', 'Analistas torcem o nariz.', 'Aposta arriscada.'],
};
export const reacaoTexto = (e: DraftLogEntry) => REACAO_TXT[e.reacao][(e.pick + e.round) % 3];

/** Ofertas para descer na ordem: o time sobe, você ganha a pick dele e uma escolha extra mais adiante. */
const negKey = (d: NonNullable<GameState['draftState']>) => `${d.round}.${d.pick}`;
function negocDe(s: GameState): Record<string, 'mais' | 'desligou'> {
  const d = s.draftState!;
  return d.negoc && d.negoc.key === negKey(d) ? d.negoc.m : {};
}

/** Ofertas para descer na ordem: o time sobe, você ganha a pick dele e uma escolha extra mais adiante
 *  (às vezes do draft do ano seguinte). "Pedir mais" melhora a extra em uma rodada ou faz o time desligar. */
export function tradeDownOffers(s: GameState): TradeDownOffer[] {
  const d = s.draftState;
  if (!d || d.done || d.round >= 7 || d.pick >= 32 || onClock(s) !== s.userTeam) return [];
  const neg = negocDe(s);
  const out: TradeDownOffer[] = [];
  const cand: { round: number; idx: number }[] = [];
  for (let idx = d.pick + 3; idx < Math.min(32, d.pick + 14); idx++) cand.push({ round: d.round, idx });
  // no fim da rodada, quem tem as primeiras escolhas da próxima também liga
  if (d.pick >= 24 && d.round <= 5) for (let idx = 0; idx < 8; idx++) cand.push({ round: d.round + 1, idx });
  for (const c of cand) {
    if (out.length >= 3) break;
    const teamId = pickOwnerAt(s, c.round, c.idx);
    if (teamId === s.userTeam || out.some(o => o.teamId === teamId) || neg[teamId] === 'desligou') continue;
    const futuro = out.length === 2;   // a terceira ligação oferece pick do ano que vem
    const melhorada = neg[teamId] === 'mais';
    const extraRound = Math.max(d.round, c.round + (futuro ? 0 : 1) - (melhorada ? 1 : 0));
    if (extraRound > 7) continue;
    const slot = s.teams.findIndex(t => t.id === teamId);
    const extra = futuro
      ? (s.pickOwnersFuturo?.[extraRound - 1]?.[slot] ?? { owner: teamId, from: null })
      : s.pickOwners?.[extraRound - 1]?.[slot];
    if (!extra || extra.owner !== teamId || extra.consumed) continue;
    out.push({ teamId, round: c.round, idx: c.idx, extraRound, futuro, melhorada });
  }
  return out;
}

/** Pede mais na oferta: 45% de chance de melhorar a pick extra em uma rodada; senão o time desliga. */
export function pedirMaisDraft(s: GameState, teamId: string, sorte: number): { ok: boolean; msg: string } {
  const d = s.draftState;
  if (!d || !tradeDownOffers(s).some(o => o.teamId === teamId)) return { ok: false, msg: 'Essa oferta não está mais na mesa.' };
  if (!d.negoc || d.negoc.key !== negKey(d)) d.negoc = { key: negKey(d), m: {} };
  const t = s.teams.find(x => x.id === teamId)!;
  if (d.negoc.m[teamId] === 'mais') return { ok: false, msg: `${t.sigla} já fez a oferta final.` };
  if (sorte < 0.45) { d.negoc.m[teamId] = 'mais'; return { ok: true, msg: `${t.sigla} topou melhorar: a pick extra sobe uma rodada.` }; }
  d.negoc.m[teamId] = 'desligou';
  return { ok: true, msg: `${t.sigla} achou demais e desligou.` };
}

export function acceptTradeDown(s: GameState, teamId: string): { ok: boolean; msg: string } {
  const d = s.draftState;
  const offer = tradeDownOffers(s).find(o => o.teamId === teamId);
  if (!d || !offer) return { ok: false, msg: 'Essa oferta não está mais na mesa.' };
  const slotOf = (id: string) => s.teams.findIndex(t => t.id === id);
  const mine = s.pickOwners[d.round - 1][slotOf(d.order[d.pick])];
  const theirs = s.pickOwners[offer.round - 1][slotOf(d.order[offer.idx])];
  if (offer.futuro && !s.pickOwnersFuturo) s.pickOwnersFuturo = Array.from({ length: 7 }, () => Array.from({ length: 32 }, (_, slot) => ({ owner: s.teams[slot % s.teams.length].id, from: null })));
  const extra = (offer.futuro ? s.pickOwnersFuturo! : s.pickOwners)[offer.extraRound - 1][slotOf(teamId)];
  mine.from ??= mine.owner; mine.owner = teamId;
  theirs.from ??= theirs.owner; theirs.owner = s.userTeam;
  extra.from ??= extra.owner; extra.owner = s.userTeam;
  const t = s.teams.find(x => x.id === teamId)!;
  return { ok: true, msg: `Troca fechada: ${t.sigla} sobe para a escolha ${d.round}.${d.pick + 1}. Você fica com a ${offer.round}.${offer.idx + 1} e uma pick de ${offer.extraRound}ª rodada deles${offer.futuro ? ` do draft de ${s.settings.temporada + 2}` : ''}.` };
}

/** Oferta para subir: o time no relógio cede a escolha atual pela sua próxima nesta rodada + uma pick sua da rodada seguinte. */
export interface TradeUpOffer { teamId: string; myIdx: number; extraRound: number; extraSlot: number }
export function tradeUpOffer(s: GameState): TradeUpOffer | null {
  const d = s.draftState;
  if (!d || d.done || d.round >= 7 || d.pick >= 32) return null;
  const teamId = onClock(s);
  if (!teamId || teamId === s.userTeam) return null;
  let myIdx = -1;
  // valor justo: no topo da 1ª rodada só sobe poucas posições; nas rodadas finais, até 8
  const maxGap = d.round === 1 ? (d.pick < 5 ? 2 : 4) : d.round === 2 ? 6 : 8;
  for (let idx = d.pick + 1; idx <= Math.min(31, d.pick + maxGap); idx++) if (pickOwnerAt(s, d.round, idx) === s.userTeam) { myIdx = idx; break; }
  if (myIdx < 0) return null;
  const extraSlot = s.pickOwners[d.round]?.findIndex(c => c.owner === s.userTeam && !c.consumed) ?? -1;
  if (extraSlot < 0) return null;
  return { teamId, myIdx, extraRound: d.round + 1, extraSlot };
}

export function acceptTradeUp(s: GameState): { ok: boolean; msg: string } {
  const d = s.draftState;
  const o = tradeUpOffer(s);
  if (!d || !o) return { ok: false, msg: 'Essa oferta não está mais na mesa.' };
  const slotOf = (id: string) => s.teams.findIndex(t => t.id === id);
  const atual = s.pickOwners[d.round - 1][slotOf(d.order[d.pick])];
  const minha = s.pickOwners[d.round - 1][slotOf(d.order[o.myIdx])];
  const extra = s.pickOwners[o.extraRound - 1][o.extraSlot];
  atual.from ??= atual.owner; atual.owner = s.userTeam;
  minha.from ??= minha.owner; minha.owner = o.teamId;
  extra.from ??= extra.owner; extra.owner = o.teamId;
  const t = s.teams.find(x => x.id === o.teamId)!;
  return { ok: true, msg: `Você subiu para a escolha ${d.round}.${d.pick + 1}. ${t.sigla} fica com a sua ${d.round}.${o.myIdx + 1} e uma pick de ${o.extraRound}ª rodada.` };
}
