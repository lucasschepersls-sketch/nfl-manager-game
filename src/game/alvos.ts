/** Alvos para cobrir carências no draft e nas trocas, e a conta do cap de uma lista de contratações. */
import { capUsed, fmtM, playersOf, userPickNumbers } from './season';
import { offerCapHit, makeContract } from './contracts';
import { carencias } from './offseason';
import { carenciasElenco, TITULARES_POS } from './valor';
import { projectedPicks } from './livedraft';
import { estimateAspect } from './scouting';
import { modoDoTime } from './aitrades';
import { computeStandings } from './tiebreakers';
import { assetValueFor, chanceFirme, combinacoes, escolhasDe, escolhasFechadas, nomeAsset, playerValue, validateProposal } from './trades';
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
export type Moeda = 'escolhas' | 'jogadores';
const negociavel = (p: Player) => p.status !== 'PS' && p.status !== 'IR' && !p.lesao && !p.holdout && !p.tag;
/** Quem você pode ceder sem abrir buraco: reservas, ou titulares com substituto quase igual, fora das carências. */
export function cediveis(s: GameState): Player[] {
  const fora = new Set(prioridades(s).map(c => c.pos)), meus = playersOf(s, s.userTeam).filter(p => p.status !== 'PS' && p.status !== 'IR').sort((a, b) => b.ovr - a.ovr);
  return meus.filter(p => { if (!negociavel(p) || p.pos === 'K' || p.pos === 'P' || p.ovr < 66) return false; const l = meus.filter(x => x.pos === p.pos), i = l.indexOf(p), n = TITULARES_POS[p.pos];
    return i >= n ? !fora.has(p.pos) || i > n : !fora.has(p.pos) && !!l[n] && p.ovr - l[n].ovr <= 4; }).sort((a, b) => playerValue(b) - playerValue(a)).slice(0, 14);
}
/** Jogadores que melhorariam suas carências, com a oferta mais barata que o outro time tende a aceitar. */
export function alvosTroca(s: GameState, moeda: Moeda = escolhasFechadas(s) ? 'jogadores' : 'escolhas', n = 3): { motivo: string; grupos: { pos: Pos; motivo: string; alvos: AlvoTroca[] }[] } {
  if (s.settings.fase === 'PO') return { motivo: 'Trocas fechadas durante os playoffs.', grupos: [] };
  if (moeda === 'escolhas' && escolhasFechadas(s)) return { motivo: 'O prazo passou: até o fim da temporada só dá para trocar jogador por jogador.', grupos: [] };
  const tab = computeStandings(s), modo = new Map(s.teams.map(t => [t.id, modoDoTime(s, t.id, tab)]));
  const itens: TradeAsset[] = moeda === 'escolhas' ? escolhasDe(s, s.userTeam) : cediveis(s).map(p => ({ kind: 'player', playerId: p.id }));
  if (!itens.length) return { motivo: moeda === 'jogadores' ? 'Você não tem reservas com valor de troca sobrando agora.' : 'Você não tem escolhas para oferecer.', grupos: [] };
  const deTime = new Map<string, ReturnType<typeof combinacoes>>(), ofertasPara = (id: string) => { let o = deTime.get(id); if (!o) deTime.set(id, o = combinacoes(itens, a => assetValueFor(s, id, a))); return o; };
  const grupos = prioridades(s).map(c => {
    const meus = playersOf(s, s.userTeam).filter(p => p.pos === c.pos).sort((a, b) => b.ovr - a.ovr), piso = Math.max(68, (meus[TITULARES_POS[c.pos] - 1]?.ovr ?? 0) + 2);
    const cand = s.players.filter(p => p.pos === c.pos && p.teamId && p.teamId !== s.userTeam && p.ovr >= piso && negociavel(p)).sort((a, b) => b.ovr - a.ovr).slice(0, 45);
    const alvos: (AlvoTroca & { v: number })[] = [], vende = (p: Player) => modo.get(p.teamId!) === 'rebuild';
    // ganho no campo contra o preço; quem está vendendo passa na frente
    const conta = (p: Player, v: number) => (p.ovr - piso) * 6 - v * 0.7 + (vende(p) ? 8 : 0) - Math.max(0, p.idade - 29) * 3, nota = (x: typeof alvos[number]) => conta(x.p, x.v);
    // do mais promissor ao menos: quando nem o preço mínimo do próximo alcança os que já temos, a busca para
    const fila = cand.map(p => { const quer = assetValueFor(s, p.teamId!, { kind: 'player', playerId: p.id }); return { p, quer, teto: conta(p, quer * 0.9) }; }).sort((a, b) => b.teto - a.teto);
    for (const { p, quer, teto } of fila) {
      if (alvos.length >= n && teto <= alvos.map(nota).sort((a, b) => b - a)[n - 1]) break;
      const get: TradeAsset[] = [{ kind: 'player', playerId: p.id }]; let vistas = 0;
      // as primeiras ofertas perto do preço; o cap ou o elenco pode barrar uma e aceitar a seguinte
      for (const o of ofertasPara(p.teamId!)) {
        if (o.v < quer * 0.9) continue; if (o.v > quer * 1.6 + 6 || ++vistas > 8) break;
        const prop = { from: s.userTeam, to: p.teamId!, give: o.l, get }, chance = chanceFirme(s, prop); if (chance < 60 || !validateProposal(s, prop).ok) continue;
        alvos.push({ p, teamId: p.teamId!, dar: o.l, preco: o.l.map(a => nomeAsset(s, a)).join(' e '), chance, vende: vende(p), v: o.v }); break;
      }
    }
    return { ...c, alvos: alvos.sort((x, y) => nota(y) - nota(x)).slice(0, n) };
  }).filter(g => g.alvos.length);
  return { motivo: grupos.length ? '' : moeda === 'escolhas' ? 'Nenhuma troca por escolhas do draft cobre suas carências dentro do cap agora.' : 'Nenhuma troca dos seus reservas cobre suas carências agora.', grupos };
}

export interface Interessado { teamId: string; receber: TradeAsset[]; paga: string; chance: number; v: number; motivo: string }
/** Oferecer um jogador: quais times o querem e o máximo que cada um tende a pagar. */
export function interessados(s: GameState, playerId: string, n = 6): { motivo: string; lista: Interessado[] } {
  const p = s.players.find(x => x.id === playerId && x.teamId === s.userTeam);
  if (!p) return { motivo: 'Escolha alguém do seu elenco.', lista: [] };
  if (s.settings.fase === 'PO') return { motivo: 'Trocas fechadas durante os playoffs.', lista: [] };
  if (p.status === 'PS' || p.status === 'IR') return { motivo: 'Só jogadores do elenco ativo podem ser trocados.', lista: [] };
  const tab = computeStandings(s), fechadas = escolhasFechadas(s), give: TradeAsset[] = [{ kind: 'player', playerId }], quero = new Set(prioridades(s).map(c => c.pos)), lista: Interessado[] = []; let semCap = 0;
  for (const t of s.teams) {
    if (t.id === s.userTeam) continue;
    const deles = playersOf(s, t.id).filter(x => x.status !== 'PS' && x.status !== 'IR').sort((a, b) => b.ovr - a.ovr), naPos = deles.filter(x => x.pos === p.pos), tit = naPos[TITULARES_POS[p.pos] - 1]?.ovr ?? 0;
    if (tit >= p.ovr - 1 || (p.idade >= 29 && modoDoTime(s, t.id, tab) === 'rebuild')) continue;
    const itens: TradeAsset[] = fechadas ? deles.filter(x => x.pos !== p.pos && negociavel(x) && quero.has(x.pos)).slice(0, 14).map(x => ({ kind: 'player', playerId: x.id })) : escolhasDe(s, t.id);
    const vale = assetValueFor(s, t.id, give[0]); let vistas = 0, barrado = false;
    for (const o of combinacoes(itens, a => assetValueFor(s, t.id, a)).reverse()) {
      if (o.v > vale * 1.1) continue; if (o.v < vale * 0.45 || ++vistas > 8) break;
      const prop = { from: s.userTeam, to: t.id, give, get: o.l }, chance = chanceFirme(s, prop); if (chance < 60) continue;
      const val = validateProposal(s, prop); if (!val.ok) { barrado ||= val.erros.some(e => e.includes('espaço no cap')); continue; }
      lista.push({ teamId: t.id, receber: o.l, paga: o.l.map(a => nomeAsset(s, a)).join(' e '), chance, v: o.v, motivo: tit ? `titular de ${tit} na posição` : 'sem titular na posição' }); barrado = false; break;
    }
    if (barrado) semCap++;
  }
  return { lista: lista.sort((a, b) => b.v - a.v || b.chance - a.chance).slice(0, n), motivo: lista.length ? '' : semCap ? `Há ${semCap === 1 ? 'um time interessado' : `${semCap} times interessados`}, mas sem espaço no cap para o salário.` : `Nenhum time vê em ${p.nome} um titular melhor do que os seus.` };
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
