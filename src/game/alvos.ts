/** Alvos para cobrir carências no draft e nas trocas, e a conta do cap de uma lista de contratações. */
import { capUsed, fmtM, playersOf, userPickNumbers } from './season';
import { offerCapHit, makeContract } from './contracts';
import { carencias } from './offseason';
import { carenciasElenco, TITULARES_POS } from './valor';
import { projectedPicks } from './livedraft';
import { estimateAspect } from './scouting';
import { modoDoTime } from './aitrades';
import { computeStandings } from './tiebreakers';
import { evaluateProposal, pickCell, pickValue, validateProposal, TRADE_DEADLINE_WEEK } from './trades';
import type { Rng } from './rng';
import type { ContractOffer, GameState, Player, Pos, TradeAsset } from './types';

/** Posições a reforçar: primeiro onde falta gente, depois onde os titulares são fracos. */
export function prioridades(s: GameState, n = 5): { pos: Pos; motivo: string }[] {
  const out = carencias(s).filter(c => c.pos !== 'K' && c.pos !== 'P').map(c => ({ pos: c.pos, motivo: c.alvo - c.tem === 1 ? 'falta 1' : `faltam ${c.alvo - c.tem}` }));
  for (const c of carenciasElenco(s, s.userTeam)) if (!out.some(x => x.pos === c.pos)) out.push({ pos: c.pos, motivo: c.motivos[0] });
  return out.slice(0, n);
}

/* ---------- draft ---------- */
export interface AlvosDraft { /** sua próxima escolha geral */ escolha: number; grupos: { pos: Pos; motivo: string; alvos: { p: Player; proj: number }[] }[] }
/** Os melhores prospectos por carência que a projeção deixa disponíveis na sua próxima escolha. Usa só o que o seu scout sabe. */
export function alvosDraft(s: GameState, n = 3): AlvosDraft | null {
  const escolha = userPickNumbers(s)[0]; if (!escolha || !s.draftClass.length) return null;
  const proj = projectedPicks(s), d = s.draftState, feitos = d ? (d.round - 1) * 32 + d.pick : 0;
  // quem caiu sobe na fila: a espera de cada um conta só quem ainda está disponível
  const fila = new Map([...s.draftClass].sort((a, b) => (proj.get(a.id) ?? 999) - (proj.get(b.id) ?? 999)).map((p, i) => [p.id, feitos + i + 1])), espera = (p: Player) => fila.get(p.id)!;
  const vez = d && !d.done && (d.round - 1) * 32 + d.pick + 1 === escolha;
  const nota = (p: Player) => (estimateAspect(p, 'pot').center ?? 60) * 0.7 + (estimateAspect(p, 'ovr').center ?? 50) * 0.3;
  const cedo = (p: Player) => Math.max(0, Math.log2(espera(p) / escolha)) * 3;   // pegar no 5 quem sai no 20 custa mais do que no 100 quem sai no 115
  return { escolha, grupos: prioridades(s).map(c => ({ ...c, alvos: s.draftClass.filter(p => p.pos === c.pos && (vez || espera(p) >= escolha)).map(p => ({ p, proj: proj.get(p.id) ?? 999 }))
    // um nome projetado muito depois da sua escolha pode esperar outra rodada
    .sort((a, b) => nota(b.p) - cedo(b.p) - (nota(a.p) - cedo(a.p))).slice(0, n) })).filter(x => x.alvos.length) };
}

/* ---------- trocas ---------- */
export interface AlvoTroca { p: Player; teamId: string; dar: TradeAsset[]; preco: string; chance: number; vende: boolean }
const SEM_RUIDO = { f: () => 0 } as unknown as Rng;
/** Jogadores que melhorariam suas carências, com a oferta mais barata em escolhas que o outro time tende a aceitar. */
export function alvosTroca(s: GameState, n = 3): { motivo: string; grupos: { pos: Pos; motivo: string; alvos: AlvoTroca[] }[] } {
  if (s.settings.fase === 'PO') return { motivo: 'Trocas fechadas durante os playoffs.', grupos: [] };
  if (s.settings.fase === 'REG' && s.settings.semana > TRADE_DEADLINE_WEEK) return { motivo: 'O prazo passou: até o fim da temporada só dá para trocar jogador por jogador.', grupos: [] };
  const tab = computeStandings(s), modo = new Map(s.teams.map(t => [t.id, modoDoTime(s, t.id, tab)])), ano = s.settings.temporada + 1;
  const minhas: TradeAsset[] = [];
  for (let r = 1; r <= 7; r++) s.teams.forEach((_, slot) => { const c = s.pickOwners[r - 1]?.[slot]; if (c?.owner === s.userTeam && !c.consumed) minhas.push({ kind: 'pick', round: r, slot }); });
  for (let r = 1; r <= 4; r++) s.teams.forEach((_, slot) => { const a: TradeAsset = { kind: 'pick', round: r, slot, futuro: true }; if (pickCell(s, a)?.owner === s.userTeam) minhas.push(a); });
  const custo = (a: TradeAsset) => pickValue(a.round!) * (a.futuro ? 0.82 : 1);
  // uma escolha ou duas, da mais barata para a mais cara
  const ofertas = [...minhas.map(a => [a]), ...minhas.flatMap((a, i) => minhas.slice(i + 1).map(b => [a, b]))].map(l => ({ l, v: l.reduce((x, a) => x + custo(a), 0) })).sort((a, b) => a.v - b.v || a.l.length - b.l.length);
  const nome = (a: TradeAsset) => `${a.round}ª de ${a.futuro ? ano + 1 : ano}`;
  const grupos = prioridades(s).map(c => {
    const meus = playersOf(s, s.userTeam).filter(p => p.pos === c.pos).sort((a, b) => b.ovr - a.ovr), piso = Math.max(68, (meus[TITULARES_POS[c.pos] - 1]?.ovr ?? 0) + 2);
    const cand = s.players.filter(p => p.pos === c.pos && p.teamId && p.teamId !== s.userTeam && p.ovr >= piso && p.status !== 'PS' && p.status !== 'IR' && !p.lesao && !p.holdout).sort((a, b) => b.ovr - a.ovr).slice(0, 45);
    const alvos: (AlvoTroca & { v: number })[] = [];
    for (const p of cand) {
      const get: TradeAsset[] = [{ kind: 'player', playerId: p.id }], prop = (give: TradeAsset[]) => ({ from: s.userTeam, to: p.teamId!, give, get });
      // a chance só cresce com o valor oferecido: busca binária e confere
      let a = 0, b = ofertas.length; while (a < b) { const m = (a + b) >> 1; if (evaluateProposal(s, prop(ofertas[m].l), SEM_RUIDO).chance >= 60) b = m; else a = m + 1; }
      const o = ofertas[a]; if (!o || !validateProposal(s, prop(o.l)).ok) continue;
      alvos.push({ p, teamId: p.teamId!, dar: o.l, preco: o.l.map(nome).join(' e '), chance: evaluateProposal(s, prop(o.l), SEM_RUIDO).chance, vende: modo.get(p.teamId!) === 'rebuild', v: o.v });
    }
    // ganho no campo contra o preço; quem está vendendo passa na frente
    const nota = (x: typeof alvos[number]) => (x.p.ovr - piso) * 6 - x.v * 0.5 + (x.vende ? 8 : 0) - Math.max(0, x.p.idade - 29) * 3;
    return { ...c, alvos: alvos.sort((x, y) => nota(y) - nota(x)).slice(0, n) };
  }).filter(g => g.alvos.length);
  return { motivo: grupos.length ? '' : 'Nenhuma troca por escolhas do draft cobre suas carências dentro do cap agora.', grupos };
}

/* ---------- simulação do cap ---------- */
export interface ItemSim { id: string; offer: ContractOffer }
export interface ContaCap { itens: { p: Player; offer: ContractOffer; hits: number[] }[]; livre: number; propostas: number; lista: number; sobra: number; anoQueVem: number; anoQueVemDepois: number; ativos: number; faltam: { pos: Pos; n: number }[] }
/** Quanto sobra no cap se toda a lista assinar, além das propostas que você já tem na mesa. */
export function simularCap(s: GameState, lista: ItemSim[]): ContaCap {
  const r1 = (v: number) => Math.round(v * 10) / 10, mesa = (s.faLeilao?.propostas ?? []).filter(x => !lista.some(i => i.id === x.playerId));
  const itens = lista.flatMap(i => { const p = s.faPool.find(x => x.id === i.id); return p ? [{ p, offer: i.offer, hits: makeContract(i.offer).capHits }] : []; });
  const livre = r1(s.settings.cap - capUsed(s, s.userTeam)), propostas = r1(mesa.reduce((a, x) => a + offerCapHit(x.offer), 0)), total = r1(itens.reduce((a, i) => a + i.hits[0], 0));
  const meus = playersOf(s, s.userTeam), time = s.teams.find(t => t.id === s.userTeam)!, prox = r1(meus.reduce((a, p) => a + (p.contract?.capHits?.[1] ?? 0), 0) + (time.deadCapProx ?? 0));
  const chega = new Map<Pos, number>(); for (const i of itens) chega.set(i.p.pos, (chega.get(i.p.pos) ?? 0) + 1); for (const x of mesa) { const p = s.faPool.find(y => y.id === x.playerId); if (p) chega.set(p.pos, (chega.get(p.pos) ?? 0) + 1); }
  return { itens, livre, propostas, lista: total, sobra: r1(livre - propostas - total), anoQueVem: prox, anoQueVemDepois: r1(prox + itens.reduce((a, i) => a + (i.hits[1] ?? 0), 0) + mesa.reduce((a, x) => a + (makeContract(x.offer).capHits[1] ?? 0), 0)),
    ativos: meus.filter(p => p.status !== 'PS' && p.status !== 'IR').length + itens.length + mesa.length, faltam: carencias(s).map(c => ({ pos: c.pos, n: c.alvo - c.tem - (chega.get(c.pos) ?? 0) })).filter(x => x.n > 0) };
}
export const resumoOferta = (o: ContractOffer) => `${fmtM(o.base)} × ${o.years}`;
