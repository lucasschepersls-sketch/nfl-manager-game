/* ============================================================
 * SISTEMA DE TRADES (Trade Machine)
 * Regras:
 *  - Trade Deadline: semana 9. Após isso, APENAS jogador↔jogador
 *    (sem picks envolvidos).
 *  - Picks já negociadas/usadas não podem ser re-trocadas.
 *  - Salary cap deve comportar o contrato recebido.
 *  - Roster mínimo de 44 ativos após a troca.
 * A IA dos outros GMs avalia valor + necessidade posicional.
 * ============================================================ */

import { fatorTeto } from './tetoRivais';
import { TITULARES_POS } from './valor';
import { aoSairDoTime, pedidoVivo, querIr } from './pedidoTroca';
import { itensDaTroca } from './balanco';
import { addEvento } from './eventos';
import { chanceMeta, erroCondicional, firmarCondicional, pickLivre, textoMeta } from './condicional';
import { atenderGM } from './gms';
import { fatorEntrevista, fatorGM, fatorMemoria } from './donos';
import { reagirTroca } from './reacoes';
import type { GameState, PickOwner, Player, Pos, TradeAsset, TradeProposal } from './types';
import { addChurn } from './franchise';
import { Rng, clamp } from './rng';
import { capHitOf, playersOf, capUsed, teamById } from './season';

import { publishNews, sendTradeMessage } from './messaging';

import { acalmarGM } from './rivalidade';
export const TRADE_DEADLINE_WEEK = 9;
export const ROSTER_MIN_ACTIVE = 44;
/** O que o jogador pesa no teto deste ano: salário mais a parte do bônus. */
const hit = (s: GameState, id?: string) => { const p = s.players.find(x => x.id === id); return p ? capHitOf(p) : 0; };
/** O prazo acabou: passou da semana 9 ou você encerrou o dia do prazo. */
export const prazoPassou = (s: GameState) => s.settings.fase === 'REG' && (s.settings.semana > TRADE_DEADLINE_WEEK || (s.settings.semana === TRADE_DEADLINE_WEEK && !!s.diaPrazo?.fim && s.diaPrazo.ano === s.settings.temporada));
export const ROUNDS = 7;
export const SLOTS_PER_ROUND = 32;

/* ---------- valor de picks (tabela decrescente, em pontos) ---------- */
const PICK_VALUE: number[] = [100, 56, 34, 20, 12, 7, 4];
export const pickValue = (round: number): number => PICK_VALUE[round - 1] ?? 4;

/** Posições premium para a IA (QB vale mais). */
const POS_MULT: Record<Pos, number> = {
  QB: 1.6, RB: 0.9, WR: 1.08, TE: 0.95, OL: 1.05,
  DL: 1.08, LB: 0.95, CB: 1.05, S: 0.95, K: 0.2, P: 0.2,
};

/* ---------- valor de um jogador ---------- */
/**
 * Mesma régua que os times usam entre si (rodadaPorJogador): 88 vale uma 1ª, 83 uma 2ª, 79 uma 3ª e 75 uma 4ª;
 * último ano de contrato e 31 anos ou mais custam uma rodada cada. Jovem vale mais pelo que ainda pode virar.
 */
export function playerValue(p: Player): number {
  const ovr = p.idade <= 25 ? p.ovr + Math.max(0, p.pot - p.ovr) * 0.6 : p.ovr;
  let v = 100 * Math.exp((ovr - 88) * 0.116) * POS_MULT[p.pos];
  v *= p.idade <= 23 ? 1.5 : p.idade <= 25 ? 1.35 : p.idade <= 27 ? 1.15 : p.idade < 31 ? 1 : p.idade < 34 ? 0.58 : 0.35;
  if (p.contrato <= 1) v *= 0.58; else if (p.contrato >= 3) v *= 1.08;
  if (p.lesao > 0) v *= p.lesao > 6 ? 0.6 : 0.8;
  return Math.round(v * 10) / 10;
}

/** Necessidade posicional de um time (0 = suprido, >0 = carente). */
export function positionalNeed(s: GameState, teamId: string, pos: Pos): number {
  const count = playersOf(s, teamId).filter(p => p.pos === pos && (p.status !== 'PS' && p.status !== 'IR')).length;
  if (pos === 'QB') return count >= 2 ? 0 : count === 1 ? 1 : 2;
  if (pos === 'K' || pos === 'P') return count >= 1 ? 0 : 1;
  if (pos === 'OL') return count >= 8 ? 0 : count >= 6 ? 1 : 2;
  if (pos === 'DL' || pos === 'LB') return count >= 7 ? 0 : count >= 5 ? 1 : 2;
  if (pos === 'CB' || pos === 'S') return count >= 5 ? 0 : count >= 4 ? 1 : 2;
  return count >= 5 ? 0 : count >= 3 ? 1 : 2; // RB/WR/TE
}

/** Rival de divisão cobra mais caro para reforçar você: enfrenta o seu time duas vezes por ano. */
export const COBRA_RIVAL = 1.15;
export const rivalDeDivisao = (s: GameState, id: string) => { const a = s.teams.find(t => t.id === id)!, b = s.teams.find(t => t.id === s.userTeam)!; return a.id !== b.id && a.conf === b.conf && a.div === b.div; };
/** Valor de um asset na perspectiva de um time: carência vale mais; quem chega para ser reserva vale menos. */
export function assetValueFor(s: GameState, teamId: string, a: TradeAsset): number {
  const rival = rivalDeDivisao(s, teamId) ? COBRA_RIVAL : 1;
  if (a.kind === 'pick') {
    const cell = pickCell(s, a), dele = cell?.owner === teamId, base = pickValue(a.round ?? 7) * (a.futuro ? 0.82 : 1), c = cell?.conditional ?? a.conditional;
    // cláusula: soma o que a escolha melhor vale, pela chance de a meta sair
    const extra = c && !c.resolvedRound ? Math.max(0, pickValue(c.upgradedRound) - base) * chanceMeta(s, c, c.pagador ?? cell?.owner ?? teamId) : 0;
    return (base + extra) * (dele ? rival * fatorMemoria(s, teamId) : 1) * fatorGM(s, teamId, dele);
  }
  const p = s.players.find(x => x.id === a.playerId);
  if (!p) return 0;
  const naFrente = playersOf(s, teamId).filter(x => x.pos === p.pos && x.id !== p.id && x.ovr >= p.ovr && x.status !== 'PS').length, titular = naFrente < TITULARES_POS[p.pos];
  // quem não está vendendo cobra mais para abrir mão de um titular
  // rumor verdadeiro: o clube quer mesmo negociar e aceita um pouco menos
  const disponivel = p.teamId === teamId && !!s.rumoresTroca?.some(r => r.playerId === p.id && r.verdade);
  // quem pediu para sair vale menos fora da lista dele: não chega querendo ficar
  const contrariado = p.teamId === s.userTeam && pedidoVivo(p) && !querIr(p, teamId) ? 0.9 : 1;
  const ajuste = p.teamId === teamId ? (disponivel ? 0.92 : titular && !vendendo(s, teamId) ? 1.3 : 1) * rival : (titular ? 1 : 0.65) * contrariado;
  return playerValue(p) * (p.despedida ? 0.3 : 1) * (1 + positionalNeed(s, teamId, p.pos) * 0.1) * ajuste * (p.teamId === teamId ? fatorMemoria(s, teamId) * fatorTeto(s, teamId, p) : 1) * fatorGM(s, teamId, p.teamId === teamId, p) * fatorEntrevista(s, teamId, p.teamId === teamId, p);
}
/** Campanha ruim (até 35% com 4 jogos ou mais): o mesmo corte de "rebuild" do mercado de trocas. */
function vendendo(s: GameState, teamId: string): boolean {
  let j = 0, v = 0;
  for (const m of s.matches) if (m.fase === 'REG' && m.jogada && (m.casa === teamId || m.fora === teamId)) { j++; const d = ((m.placarCasa ?? 0) - (m.placarFora ?? 0)) * (m.casa === teamId ? 1 : -1); v += d > 0 ? 1 : d === 0 ? 0.5 : 0; }
  return j >= 4 && v / j <= 0.35;
}

/** Escolhas que um time ainda tem para negociar: o próximo draft e, até a 4ª rodada, o seguinte. */
export function escolhasDe(s: GameState, teamId: string): TradeAsset[] {
  const out: TradeAsset[] = [];
  for (let r = 1; r <= ROUNDS; r++) s.teams.forEach((_, slot) => { const c = s.pickOwners[r - 1]?.[slot]; if (c?.owner === teamId && pickLivre(c)) out.push({ kind: 'pick', round: r, slot, ...(c.conditional ? { conditional: c.conditional } : {}) }); });
  for (let r = 1; r <= 4; r++) s.teams.forEach((_, slot) => { const a: TradeAsset = { kind: 'pick', round: r, slot, futuro: true }; if (pickCell(s, a)?.owner === teamId) out.push(a); });
  return out;
}
export const escolhasFechadas = (s: GameState) => s.settings.fase === 'PO' || prazoPassou(s);
/** Cada item sozinho e cada par, do menor valor para o maior. */
export function combinacoes(itens: TradeAsset[], valor: (a: TradeAsset) => number): { l: TradeAsset[]; v: number }[] {
  const vs = itens.map(valor), out = itens.map((a, i) => ({ l: [a], v: vs[i] }));
  itens.forEach((a, i) => { for (let k = i + 1; k < itens.length; k++) out.push({ l: [a, itens[k]], v: vs[i] + vs[k] }); });
  return out.sort((a, b) => a.v - b.v || a.l.length - b.l.length);
}
/** "2ª de 2027", "WR Fulano" */
export function nomeAsset(s: GameState, a: TradeAsset): string {
  if (a.kind === 'pick') return `${a.round}ª de ${s.settings.temporada + (a.futuro ? 2 : 1)}${a.conditional ? ` (vira ${a.conditional.upgradedRound}ª se ${textoMeta(s, a.conditional, a.conditional.pagador ?? pickCell(s, a)?.owner ?? s.userTeam)})` : ''}`;
  const p = s.players.find(x => x.id === a.playerId); return p ? `${p.nome} (${p.pos}, ${p.ovr})` : '?';
}

/** Célula de posse da pick (draft atual ou do ano seguinte). */
export function freshPickOwners(s: GameState): PickOwner[][] {
  return Array.from({ length: 7 }, () => Array.from({ length: 32 }, (_, slot) => ({ owner: s.teams[slot % s.teams.length].id, from: null })));
}
export function pickCell(s: GameState, a: TradeAsset): PickOwner | undefined {
  if (a.futuro) {
    const slot = a.slot ?? 0;
    return s.pickOwnersFuturo?.[(a.round ?? 1) - 1]?.[slot] ?? { owner: s.teams[slot % s.teams.length].id, from: null };
  }
  return s.pickOwners[(a.round ?? 1) - 1]?.[a.slot ?? 0];
}

/* ---------- validação ---------- */
export interface TradeValidation {
  ok: boolean;
  erros: string[];
  capDepois: number;   // cap do usuário após a troca
  rosterDepois: number;
}

export function validateProposal(s: GameState, p: TradeProposal): TradeValidation {
  const erros: string[] = [];
  const me = s.userTeam;
  const myRoster = playersOf(s, me).filter(x => (x.status !== 'PS' && x.status !== 'IR'));
  const theirRoster = playersOf(s, p.to).filter(x => (x.status !== 'PS' && x.status !== 'IR'));

  // deadline: após semana 9, só jogador↔jogador
  const afterDeadline = prazoPassou(s);
  const hasPick = [...p.give, ...p.get].some(a => a.kind === 'pick');
  if (afterDeadline && hasPick)
    erros.push(`Trade Deadline (semana ${TRADE_DEADLINE_WEEK}) ultrapassado: após isso apenas trocas jogador↔jogador (sem picks).`);
  if (s.settings.fase === 'PO') erros.push('Não é possível trocar durante os playoffs.');

  // picks: propriedade + não re-trocar picks já usadas
  for (const a of p.give) {
    if (a.kind !== 'pick') continue;
    const own = pickCell(s, a);
    if (!own || own.owner !== me) erros.push(`Você não detém a escolha R${a.round}.${(a.slot ?? 0) + 1}.`);
    else if (own.consumed) erros.push(`A escolha R${a.round}.${(a.slot ?? 0) + 1} já foi usada no draft e não pode ser trocada.`);
    else if (own.prometida) erros.push(`A escolha R${a.round}.${(a.slot ?? 0) + 1} está reservada por uma cláusula condicional.`);
    const c = erroCondicional(s, a, me, p.get); if (c) erros.push(c);
  }
  for (const a of p.get) {
    if (a.kind !== 'pick') continue;
    const own = pickCell(s, a);
    if (!own || own.owner !== p.to) erros.push(`${teamById(s, p.to).sigla} não detém a escolha R${a.round}.${(a.slot ?? 0) + 1}.`);
    else if (own.consumed) erros.push(`A escolha R${a.round}.${(a.slot ?? 0) + 1} já foi usada no draft.`);
    else if (own.prometida) erros.push(`A escolha R${a.round}.${(a.slot ?? 0) + 1} está reservada por uma cláusula condicional.`);
    const c = erroCondicional(s, a, p.to, p.give); if (c) erros.push(c);
  }

  // jogadores: devem pertencer aos times corretos
  for (const a of p.give) {
    if (a.kind !== 'player') continue;
    const pl = s.players.find(x => x.id === a.playerId);
    if (!pl || pl.teamId !== me) erros.push('Um dos jogadores oferecidos não está no seu elenco.');
  }
  for (const a of p.get) {
    if (a.kind !== 'player') continue;
    const pl = s.players.find(x => x.id === a.playerId);
    if (!pl || pl.teamId !== p.to) erros.push('Um dos jogadores pedidos não está no elenco adversário.');
  }

  if (p.give.length === 0 || p.get.length === 0) erros.push('A troca precisa ter ao menos 1 item de cada lado.');

  // salary cap do usuário após receber contratos
  const capSaindo = p.give.filter(a => a.kind === 'player')
    .reduce((sum, a) => sum + hit(s, a.playerId), 0);
  const capEntrando = p.get.filter(a => a.kind === 'player')
    .reduce((sum, a) => sum + hit(s, a.playerId), 0);
  const capDepois = Math.round((capUsed(s, me) - capSaindo + capEntrando) * 10) / 10;
  if (capDepois > s.settings.cap)
    erros.push(`Seu cap ficaria em $${capDepois}M, acima do teto de $${s.settings.cap}M.`);

  const eles = teamById(s, p.to), capDeles = Math.round((capUsed(s, p.to) + capSaindo - capEntrando) * 10) / 10;
  if (capDeles > s.settings.cap && capSaindo > capEntrando)
    erros.push(`${eles.sigla} não tem espaço no cap: faltariam $${Math.round((capDeles - s.settings.cap) * 10) / 10}M.`);

  // elenco mínimo de 44: só com a temporada montada (na offseason todo elenco está incompleto) e só para quem perde gente
  const minimo = s.settings.fase !== 'OFF';
  const outPlayers = p.give.filter(a => a.kind === 'player').length;
  const inPlayers = p.get.filter(a => a.kind === 'player').length;
  const rosterDepois = myRoster.length - outPlayers + inPlayers;
  if (minimo && rosterDepois < ROSTER_MIN_ACTIVE && rosterDepois < myRoster.length)
    erros.push(`Seu elenco ativo ficaria com ${rosterDepois} jogadores (mínimo ${ROSTER_MIN_ACTIVE}).`);
  const theirRosterDepois = theirRoster.length - inPlayers + outPlayers;
  if (minimo && theirRosterDepois < ROSTER_MIN_ACTIVE && theirRosterDepois < theirRoster.length)
    erros.push(`O elenco do adversário ficaria com ${theirRosterDepois} jogadores (mínimo ${ROSTER_MIN_ACTIVE}).`);

  return { ok: erros.length === 0, erros, capDepois, rosterDepois };
}

/* ---------- avaliação da IA (probabilidade de aceitação) ---------- */
export interface TradeEvaluation {
  valueGive: number;   // valor do que o parceiro RECEBE (na visão dele)
  valueGet: number;    // valor do que o parceiro ENTREGA (na visão dele)
  net: number;
  chance: number;      // 0..100
  parecer: string;
}

export function evaluateProposal(s: GameState, p: TradeProposal, rng: Rng): TradeEvaluation {
  const partner = p.to;
  // O parceiro recebe o que você entrega (give) e entrega o que você pede (get)
  const valueGive = p.give.reduce((sum, a) => sum + assetValueFor(s, partner, a), 0);
  const valueGet = p.get.reduce((sum, a) => sum + assetValueFor(s, partner, a), 0);
  const net = Math.round((valueGive - valueGet) * 10) / 10;

  // preço justo tende a sair; cada 10% abaixo do valor derruba uns 15 pontos
  let chance = clamp(62 + net / Math.max(12, valueGet) * 150, 2, 96);
  // times em rebuild valorizam picks; contenders valorizam veteranos prontos
  const rebuild = teamById(s, partner).moral < 55;
  const pickInGive = p.give.some(a => a.kind === 'pick');
  const vetInGive = p.give.some(a => a.kind === 'player' && (s.players.find(x => x.id === a.playerId)?.idade ?? 99) >= 29);
  if (rebuild && pickInGive) chance = clamp(chance + 8, 2, 96);
  if (!rebuild && vetInGive) chance = clamp(chance + 6, 2, 96);
  // leve ruído para não ser determinístico
  chance = clamp(Math.round(chance + rng.f(-4, 4)), 2, 96);

  const parecer =
    chance >= 75 ? 'O GM adversário está animado — oferta muito vantajosa para ele.'
      : chance >= 55 ? 'O GM considera a oferta justa e tende a aceitar.'
        : chance >= 35 ? 'O GM hesita — quer mais valor em troca.'
          : 'O GM ri da oferta. Você precisa oferecer bem mais.';

  return { valueGive: Math.round(valueGive), valueGet: Math.round(valueGet), net, chance, parecer };
}

/* ---------- execução ---------- */
export interface TradeResult { ok: boolean; msg: string; aceita: boolean; }

const SEM_RUIDO = { f: () => 0 } as unknown as Rng;
/** Chance sem o ruído do humor do GM: a mesma proposta dá sempre o mesmo número. */
export const chanceFirme = (s: GameState, p: TradeProposal) => evaluateProposal(s, p, SEM_RUIDO).chance;
export const semanaDaTroca = (s: GameState) => `${s.settings.temporada}-${s.settings.fase}-${s.offPhase ?? 0}-${s.settings.semana}`;
const idsDe = (l: TradeAsset[]) => l.map(a => a.kind === 'player' ? a.playerId! : `${a.futuro ? 'f' : ''}${a.round}.${a.slot}`).sort().join('|');

/** O que falta para o outro time fechar: a menor escolha (ou jogador, depois do prazo) que, somada à sua oferta, resolve. */
export function pedidoParaFechar(s: GameState, p: TradeProposal): TradeAsset[] | null {
  const ja = new Set(p.give.map(a => idsDe([a])));
  const itens: TradeAsset[] = escolhasFechadas(s)
    ? playersOf(s, s.userTeam).filter(x => x.status !== 'PS' && x.status !== 'IR' && !x.lesao && !x.holdout && !x.tag && x.pos !== 'K' && x.pos !== 'P').sort((a, b) => playerValue(a) - playerValue(b)).slice(0, 34).map(x => ({ kind: 'player', playerId: x.id }))
    : escolhasDe(s, s.userTeam);
  const lista = combinacoes(itens.filter(a => !ja.has(idsDe([a]))), a => assetValueFor(s, p.to, a));
  const falta = p.get.reduce((x, a) => x + assetValueFor(s, p.to, a), 0) - p.give.reduce((x, a) => x + assetValueFor(s, p.to, a), 0);
  for (const { l, v } of lista) { if (v < falta) continue; const nova = { ...p, give: [...p.give, ...l] }; if (chanceFirme(s, nova) >= 62 && validateProposal(s, nova).ok) return l; }
  return null;
}
/** "a 2ª de 2027 e WR Fulano" */
export const nomePedido = (s: GameState, l: TradeAsset[]) => l.map(a => `${a.kind === 'pick' ? 'a ' : ''}${nomeAsset(s, a)}`).join(' e ');
/** A resposta do outro time que ainda vale nesta semana. */
export const contraAtual = (s: GameState) => { const c = s.contraTroca; return c && c.quando === semanaDaTroca(s) && validateProposal(s, { from: s.userTeam, to: c.to, give: [...c.give, ...c.pede], get: c.get }).ok ? c : null; };
export function responderContra(s: GameState, aceitar: boolean, rng: Rng): TradeResult {
  const c = contraAtual(s); s.contraTroca = undefined;
  if (!c) return { ok: false, aceita: false, msg: 'Essa resposta não vale mais.' };
  if (!aceitar) return { ok: true, aceita: false, msg: 'Conversa encerrada.' };
  return executeProposal(s, { from: s.userTeam, to: c.to, give: [...c.give, ...c.pede], get: c.get }, rng, true);
}

export function executeProposal(s: GameState, p: TradeProposal, rng: Rng, combinada = false): TradeResult {
  const val = validateProposal(s, p);
  if (!val.ok) return { ok: false, aceita: false, msg: val.erros[0] };

  const ev = evaluateProposal(s, p, rng);
  // na mesma semana, repetir uma oferta já recusada não muda a resposta
  const quando = semanaDaTroca(s), quer = idsDe(p.get), firme = chanceFirme(s, p);
  s.recusasTroca = (s.recusasTroca ?? []).filter(r => r.quando === quando);
  if (!combinada && s.recusasTroca.some(r => r.to === p.to && r.quer === quer && firme < r.chance + 4))
    return { ok: false, aceita: false, msg: `${teamById(s, p.to).sigla} já recusou essa oferta nesta semana. Melhore a proposta ou espere a próxima.` };
  const aceita = combinada || rng.chance(ev.chance / 100);

  const describe = (assets: TradeAsset[], ownerSide: string): string => assets.map(a => {
    if (a.kind === 'pick') {
      const own = pickCell(s, a);
      const from = own?.from && own.from !== ownerSide ? ` (de ${teamById(s, own.from).sigla})` : '';
      const conditional = a.conditional;
      const clause = conditional ? `, que vira ${conditional.upgradedRound}ª se ${textoMeta(s, conditional, conditional.pagador ?? own?.owner ?? ownerSide)}` : '';
      if (a.futuro) return `R${a.round} ${s.settings.temporada + 2} (${teamById(s, s.teams[a.slot ?? 0].id).sigla})`;
      return `R${a.round}.${(a.slot ?? 0) + 1}${from}${clause}`;
    }
    const pl = s.players.find(x => x.id === a.playerId);
    return pl ? `${pl.nome} (${pl.pos})` : '?';
  }).join(', ');

  if (!aceita) {
    s.tradeLog.unshift({
      id: Date.now() + Math.floor(rng.next() * 999),
      temporada: s.settings.temporada, semana: s.settings.semana, fase: s.settings.fase,
      a: p.from, b: p.to,
      aGives: describe(p.give, p.from), bGives: describe(p.get, p.to),
      aceita: false,
    });
    s.recusasTroca.push({ quando, to: p.to, quer, chance: firme });
    // oferta muito longe nem abre conversa
    const pede = ev.valueGive >= ev.valueGet * 0.25 ? pedidoParaFechar(s, p) : null, sigla = teamById(s, p.to).sigla;
    s.contraTroca = pede ? { quando, to: p.to, give: p.give, get: p.get, pede } : undefined;
    return { ok: true, aceita: false, msg: pede ? `${sigla} recusou, mas fecha se você incluir ${nomePedido(s, pede)}.` : `Recusada! ${sigla} quer bem mais valor (chance era ${ev.chance}%).` };
  }

  s.contraTroca = undefined;
  const itens = { deu: itensDaTroca(s, p.give), recebeu: itensDaTroca(s, p.get) };
  // --- executa a troca ---
  const aDesc = describe(p.give, p.from), bDesc = describe(p.get, p.to), todos = [...p.give, ...p.get];
  for (const a of p.give) if (a.kind === 'pick') firmarCondicional(s, a, p.from, todos);
  for (const a of p.get) if (a.kind === 'pick') firmarCondicional(s, a, p.to, todos);
  // jogadores (chegam sem entrosamento; a rotatividade derruba a química dos dois lados)
  let movidos = 0;
  for (const a of p.give) {
    if (a.kind !== 'player') continue;
    const pl = s.players.find(x => x.id === a.playerId)!;
    if (p.from === s.userTeam) aoSairDoTime(s, pl, p.to);
    pl.teamId = p.to; pl.status = 'RES'; pl.anosNoTime = 0;
    addEvento(pl, s.settings.temporada, `Trocado de ${teamById(s, p.from).sigla} para ${teamById(s, p.to).sigla}`);
    pl.moral = clamp(pl.moral - 4, 30, 95);
    movidos++;
  }
  for (const a of p.get) {
    if (a.kind !== 'player') continue;
    const pl = s.players.find(x => x.id === a.playerId)!;
    pl.teamId = p.from; pl.status = 'RES'; pl.anosNoTime = 0;
    addEvento(pl, s.settings.temporada, `Trocado de ${teamById(s, p.to).sigla} para ${teamById(s, p.from).sigla}`);
    pl.moral = clamp(pl.moral + 4, 30, 95);
    movidos++;
  }
  // troca boa para o outro lado esfria a rivalidade
  if (p.from === s.userTeam && ev.net >= Math.max(3, ev.valueGet * 0.05)) acalmarGM(s, p.to);
  atenderGM(s, p.to, p.give.filter(a => a.kind === 'player').map(a => s.players.find(x => x.id === a.playerId)!.pos));
  if (movidos > 0) {
    addChurn(s, p.from, 10);
    addChurn(s, p.to, 10);
  }
  // picks: transfere a posse (mantém o `from` original para rastreio)
  if ([...p.give, ...p.get].some(a => a.futuro)) s.pickOwnersFuturo ??= freshPickOwners(s);
  for (const a of p.give) {
    if (a.kind !== 'pick') continue;
    const cell = pickCell(s, a)!;
    cell.owner = p.to;
  }
  for (const a of p.get) {
    if (a.kind !== 'pick') continue;
    const cell = pickCell(s, a)!;
    if (!cell.from || cell.from === cell.owner) cell.from = p.to; // registra origem
    cell.owner = p.from;
  }

  s.tradeLog.unshift({
    id: Date.now() + Math.floor(rng.next() * 999),
    temporada: s.settings.temporada, semana: s.settings.semana, fase: s.settings.fase,
    a: p.from, b: p.to, aGives: aDesc, bGives: bDesc, aceita: true, itens,
  });
  publishNews(s, 'TRADE', `${teamById(s, p.from).sigla} envia ${aDesc} para ${teamById(s, p.to).sigla} e recebe ${bDesc}.`, { teamIds: [p.from, p.to] });
  // 📧 mensagem persistente no inbox (apenas para trocas do usuário)
  if (p.from === s.userTeam || p.to === s.userTeam) {
    const partnerSigla = p.from === s.userTeam ? teamById(s, p.to).sigla : teamById(s, p.from).sigla;
    sendTradeMessage(s, partnerSigla, aDesc, bDesc);
    if (p.from === s.userTeam) reagirTroca(s, itens);
  }
  return { ok: true, aceita: true, msg: `TROCA FECHADA! ${teamById(s, p.to).sigla} aceitou (chance ${ev.chance}%).` };
}

/** Inicializa a posse de picks: cada franquia detém as próprias escolhas. */
export function initialPickOwners(teamIds: string[]): PickOwner[][] {
  return Array.from({ length: ROUNDS }, () =>
    Array.from({ length: SLOTS_PER_ROUND }, (_, slot) => ({
      owner: teamIds[slot % teamIds.length],
      from: null,
    })));
}
