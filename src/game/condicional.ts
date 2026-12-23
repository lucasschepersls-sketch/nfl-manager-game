/**
 * Escolha condicional: quem paga manda uma escolha que vira outra, de rodada melhor, se a meta for batida.
 * A escolha melhor fica reservada até o fim da temporada regular; batida a meta, as duas trocam de dono.
 */
import { conferenceSeeds, pushNews, teamById } from './season';
import { notify } from './messaging';
import { computeStandings } from './tiebreakers';
import { clamp } from './rng';
import type { ConditionalPick, ConditionalPickCondition, GameState, PickOwner, TradeAsset } from './types';

export const idEscolha = (s: GameState, a: Pick<TradeAsset, 'round' | 'slot' | 'futuro'>) => `${s.settings.temporada + (a.futuro ? 2 : 1)}-${a.round}-${a.slot ?? 0}`;
/** Só na pré-temporada e até o prazo: a meta precisa de jogos pela frente e termina antes do draft. */
export const aceitaCondicional = (s: GameState) => s.settings.fase === 'PRE' || s.settings.fase === 'REG';
export const pickLivre = (c: PickOwner) => !c.consumed && !c.prometida;

const restantes = (s: GameState, teamId: string) => s.settings.fase === 'PRE' ? 17 : s.matches.filter(m => m.fase === 'REG' && !m.jogada && (m.casa === teamId || m.fora === teamId)).length;
/** Partidas que o jogador precisa fazer pelo novo time: 70% das que faltam. */
export const metaDeJogos = (s: GameState, pagador: string) => Math.max(1, Math.ceil(restantes(s, pagador) * 0.7));
export function textoMeta(s: GameState, c: Pick<ConditionalPick, 'condition' | 'conditionPlayerId' | 'meta'>, pagador: string): string {
  const nome = [...s.players, ...s.faPool].find(p => p.id === c.conditionPlayerId)?.nome ?? 'o jogador';
  return c.condition === 'team_makes_playoffs' ? `o ${teamById(s, pagador).sigla} for aos playoffs` : c.condition === 'player_makes_pro_bowl' ? `${nome} for ao Pro Bowl` : `${nome} jogar ${c.meta ?? metaDeJogos(s, pagador)} partidas`;
}
/** Estimativa que os dois lados usam na conta. */
export function chanceMeta(s: GameState, c: Pick<ConditionalPick, 'condition' | 'conditionPlayerId'>, pagador: string): number {
  if (c.condition === 'team_makes_playoffs') { const r = computeStandings(s).get(pagador), j = r ? r.wins + r.losses + r.ties : 0; return s.settings.fase === 'REG' && r && j >= 4 ? clamp(0.45 + (r.winPct - 0.5) * 1.6, 0.03, 0.96) : 0.44; }
  const p = s.players.find(x => x.id === c.conditionPlayerId); if (!p) return 0;
  if (c.condition === 'player_makes_pro_bowl') return p.ovr >= 90 ? 0.6 : p.ovr >= 86 ? 0.35 : p.ovr >= 82 ? 0.15 : 0.04;
  return p.lesao > 3 ? 0.25 : p.lesao ? 0.5 : p.ovr >= 76 ? 0.8 : 0.6;
}
/** Escolha melhor que o pagador ainda pode prometer nesta rodada. */
export const slotParaSubir = (s: GameState, pagador: string, rodada: number, fora: Set<string> = new Set()) => (s.pickOwners[rodada - 1] ?? []).findIndex((c, slot) => c.owner === pagador && pickLivre(c) && !c.conditional && !fora.has(`${rodada}.${slot}`));

/** O que impede a cláusula, ou null. */
export function erroCondicional(s: GameState, a: TradeAsset, pagador: string, deles: TradeAsset[]): string | null {
  const c = a.conditional; if (!c || a.kind !== 'pick' || (s.pickOwners[(a.round ?? 1) - 1]?.[a.slot ?? 0]?.conditional && !a.futuro)) return null;
  if (a.futuro) return 'A condição só vale para escolhas do próximo draft.';
  if (!aceitaCondicional(s)) return 'Escolha condicional só da pré-temporada até o prazo de trocas.';
  if (c.upgradedRound >= (a.round ?? 1)) return 'A escolha condicional precisa subir de rodada.';
  if (c.condition !== 'team_makes_playoffs' && !deles.some(x => x.playerId && x.playerId === c.conditionPlayerId)) return 'A meta precisa ser de um jogador que vai para quem paga a escolha.';
  if (slotParaSubir(s, pagador, c.upgradedRound, new Set(deles.concat(a).filter(x => x.kind === 'pick' && !x.futuro).map(x => `${x.round}.${x.slot}`))) < 0) return `${teamById(s, pagador).sigla} não tem uma ${c.upgradedRound}ª rodada livre para prometer.`;
  return null;
}
/** Registra a cláusula na escolha entregue e reserva a melhor. Roda antes de a posse mudar. */
export function firmarCondicional(s: GameState, a: TradeAsset, pagador: string, naTroca: TradeAsset[]) {
  const cell = s.pickOwners[(a.round ?? 1) - 1]?.[a.slot ?? 0], c = a.conditional; if (!c || !cell || cell.conditional || a.futuro) return;
  const upSlot = slotParaSubir(s, pagador, c.upgradedRound, new Set(naTroca.filter(x => x.kind === 'pick' && !x.futuro).map(x => `${x.round}.${x.slot}`))); if (upSlot < 0) return;
  s.pickOwners[c.upgradedRound - 1][upSlot].prometida = true;
  const p = s.players.find(x => x.id === c.conditionPlayerId);
  cell.conditional = { ...c, baseRound: a.round!, pagador, upSlot, meta: c.condition === 'player_plays_games' ? metaDeJogos(s, pagador) : undefined, jogosBase: s.settings.fase === 'REG' ? p?.stats.jogos ?? 0 : 0 };
}

const bateu = (s: GameState, c: ConditionalPick, noPlayoff: Set<string>): boolean => {
  if (c.condition === 'team_makes_playoffs') return noPlayoff.has(c.pagador!);
  if (c.condition === 'player_makes_pro_bowl') return !!c.conditionPlayerId && s.probowl.votes.some(v => v.playerId === c.conditionPlayerId && (v.isStarter || v.isReserve));
  const p = s.players.find(x => x.id === c.conditionPlayerId);
  return !!p && p.teamId === c.pagador && p.stats.jogos - (c.jogosBase ?? 0) >= (c.meta ?? 99);
};
/** Fim da temporada: confere as metas e, se batidas, troca a escolha pela melhor. */
export function resolverCondicionais(s: GameState): void {
  const noPlayoff = new Set((['AFC', 'NFC'] as const).flatMap(k => conferenceSeeds(s, k).map(x => x.teamId)));
  for (let r = 0; r < s.pickOwners.length; r++) for (let slot = 0; slot < s.pickOwners[r].length; slot++) {
    const cell = s.pickOwners[r][slot], c: ConditionalPick | undefined = cell.conditional;
    if (!c || c.resolvedRound) continue;
    const alvo = c.upSlot != null ? s.pickOwners[c.upgradedRound - 1]?.[c.upSlot] : undefined;
    // cláusula de save antigo, sem quem paga: não há o que trocar
    if (!c.pagador || !alvo) { cell.conditional = undefined; continue; }
    alvo.prometida = undefined;
    const ok = bateu(s, c, noPlayoff) && alvo.owner === c.pagador && cell.owner !== c.pagador, ganha = cell.owner, paga = c.pagador, ano = s.settings.temporada + 1, meta = textoMeta(s, c, paga);
    c.resolvedRound = ok ? c.upgradedRound : c.baseRound;
    if (ok) {
      alvo.from ??= alvo.owner; alvo.owner = ganha; cell.from ??= ganha; cell.owner = paga;
      const de = `${ano}-${r + 1}-${slot}`, para = `${ano}-${c.upgradedRound}-${c.upSlot}`;
      for (const t of s.tradeLog) for (const i of [...(t.itens?.deu ?? []), ...(t.itens?.recebeu ?? [])]) if (i.pick === de) { i.pick = para; i.nome = `${c.upgradedRound}ª de ${ano} (era ${c.baseRound}ª)`; i.v = undefined; }
    }
    cell.conditional = undefined;
    const txt = ok ? `Meta batida (${meta}): o ${teamById(s, ganha).sigla} recebe a ${c.upgradedRound}ª rodada do ${teamById(s, paga).sigla} e devolve a ${c.baseRound}ª.` : `Meta não batida (${meta}): a escolha do ${teamById(s, paga).sigla} continua na ${c.baseRound}ª rodada.`;
    pushNews(s, 'ESCOLHA CONDICIONAL', txt);
    if (ganha === s.userTeam || paga === s.userTeam) notify(s, { category: 'trade', priority: 'normal', sender: 'Escritório da Liga', senderIcon: '📜', subject: ok ? `Escolha condicional: a ${c.baseRound}ª virou ${c.upgradedRound}ª` : `Escolha condicional: fica na ${c.baseRound}ª rodada`, body: txt });
  }
}
/** Fecha a lista de condições possíveis para quem paga, já com o texto. */
export function metasPossiveis(s: GameState, pagador: string, jogadoresQueChegam: string[]): { condition: ConditionalPickCondition; conditionPlayerId?: string; txt: string; chance: number }[] {
  const l: { condition: ConditionalPickCondition; conditionPlayerId?: string }[] = [...jogadoresQueChegam.flatMap(id => [{ condition: 'player_plays_games' as const, conditionPlayerId: id }, { condition: 'player_makes_pro_bowl' as const, conditionPlayerId: id }]), { condition: 'team_makes_playoffs' }];
  return l.map(x => ({ ...x, txt: textoMeta(s, x, pagador), chance: Math.round(chanceMeta(s, x, pagador) * 100) }));
}
