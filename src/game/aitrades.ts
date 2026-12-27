/* Trocas entre times da IA: durante a temporada (até o deadline) e no início do draft. */
import { addEvento } from './eventos';
import { addChurn } from './franchise';
import { notify, publishNews } from './messaging';
import { computeStandings } from './tiebreakers';
import { ALVO_POS } from './offseason';
import type { Rng } from './rng';
import { capHitOf, capUsed, enforceCapCompliance, fmtM, folgaPossivel, reestruturarEstrela, marketValue, playersOf, teamById } from './season';
import { deadCapIfCut } from './contracts';
import { contratosRuins } from './valor';
import { aoDispensar } from './camp';
import { aiEncerraHoldout } from './holdout';
import { itensDaTroca } from './balanco';
import { aoSairDoTime } from './pedidoTroca';
import { playerValue, prazoPassou, TRADE_DEADLINE_WEEK } from './trades';
import { pickLivre } from './condicional';
import { assinaturaGM } from './donos';
import { reagirTroca } from './reacoes';
import type { GameState, Player, Pos } from './types';

const ativos = (s: GameState, teamId: string) => playersOf(s, teamId).filter(p => (p.status !== 'PS' && p.status !== 'IR'));
export const melhorNaPos = (s: GameState, teamId: string, pos: Pos) =>
  Math.max(0, ...ativos(s, teamId).filter(p => p.pos === pos).map(p => p.ovr));

/** Reserva bom numa posição com sobra: candidato a ser trocado. */
function excedente(s: GameState, teamId: string): Player[] {
  const out: Player[] = [];
  const lista = ativos(s, teamId);
  for (const pos of Object.keys(ALVO_POS) as Pos[]) {
    if (pos === 'K' || pos === 'P' || pos === 'QB') continue;
    const naPos = lista.filter(p => p.pos === pos).sort((a, b) => b.ovr - a.ovr);
    if (naPos.length <= ALVO_POS[pos]) continue;
    const reserva = naPos.find(p => p.status !== 'TIT' && p.ovr >= 66 && !p.holdout && p.lesao === 0);
    if (reserva) out.push(reserva);
  }
  return out;
}

function mover(s: GameState, p: Player, para: string) {
  const de = p.teamId!;
  addEvento(p, s.settings.temporada, `Trocado de ${teamById(s, de).sigla} para ${teamById(s, para).sigla}`);
  p.teamId = para; p.status = 'RES'; p.anosNoTime = 0;
}

/** Uma troca jogador↔jogador entre dois times da IA, quando cada um cobre a carência do outro. */
export function aiAiTrade(s: GameState, rng: Rng): string | null {
  if (s.settings.fase !== 'REG' || prazoPassou(s)) return null;
  const ias = s.teams.filter(t => t.id !== s.userTeam);
  for (let tent = 0; tent < 12; tent++) {
    const a = rng.pick(ias);
    const ofertaA = excedente(s, a.id);
    if (!ofertaA.length) continue;
    const pa = rng.pick(ofertaA);
    // B precisa da posição de pa e tem sobra onde A está fraco
    const cands = ias.filter(b => b.id !== a.id && melhorNaPos(s, b.id, pa.pos) < pa.ovr - 2);
    for (const b of rng.shuffle([...cands])) {
      const pb = excedente(s, b.id).find(x => x.pos !== pa.pos && melhorNaPos(s, a.id, x.pos) < x.ovr - 2
        && Math.abs(playerValue(x) - playerValue(pa)) <= Math.max(3, playerValue(pa) * 0.25));
      if (!pb) continue;
      const deltaA = capHitOf(pb) - capHitOf(pa);
      if (capUsed(s, a.id) + deltaA > s.settings.cap || capUsed(s, b.id) - deltaA > s.settings.cap) continue;
      mover(s, pa, b.id); mover(s, pb, a.id);
      addChurn(s, a.id, 6); addChurn(s, b.id, 6);
      const txt = `${a.sigla} envia ${pa.nome} (${pa.pos}, OVR ${pa.ovr}) para ${b.sigla} por ${pb.nome} (${pb.pos}, OVR ${pb.ovr}).`;
      s.tradeLog.unshift({ id: Date.now() + Math.floor(rng.next() * 999), temporada: s.settings.temporada, semana: s.settings.semana, fase: s.settings.fase, a: a.id, b: b.id, aGives: `${pa.nome} (${pa.pos})`, bGives: `${pb.nome} (${pb.pos})`, aceita: true });
      publishNews(s, 'TRADE', txt, { teamIds: [a.id, b.id] });
      return txt;
    }
  }
  return null;
}

/** No início do draft, 0 a 2 times da IA sobem na 1ª rodada entregando a escolha + a de 2ª rodada. */
export function aiDraftDayTrades(s: GameState, rng: Rng): string[] {
  const d = s.draftState;
  if (!d) return [];
  const out: string[] = [];
  const slotOf = (id: string) => s.teams.findIndex(t => t.id === id);
  const n = rng.chance(0.35) ? 2 : rng.chance(0.5) ? 1 : 0;
  for (let k = 0; k < n; k++) {
    const alvoIdx = rng.int(2, 9);
    const sobeIdx = rng.int(alvoIdx + 3, Math.min(24, alvoIdx + 12));
    const cAlvo = s.pickOwners[0][slotOf(d.order[alvoIdx])];
    const cSobe = s.pickOwners[0][slotOf(d.order[sobeIdx])];
    if (!cAlvo || !cSobe || cAlvo.owner === s.userTeam || cSobe.owner === s.userTeam || cAlvo.owner === cSobe.owner || cAlvo.consumed || cSobe.consumed) continue;
    const quem = cSobe.owner, desce = cAlvo.owner;
    const r2 = s.pickOwners[1].find(c => c.owner === quem && pickLivre(c));
    if (!r2) continue;
    cAlvo.from ??= cAlvo.owner; cAlvo.owner = quem;
    cSobe.from ??= cSobe.owner; cSobe.owner = desce;
    r2.from ??= r2.owner; r2.owner = desce;
    const txt = `${teamById(s, quem).sigla} sobe para a escolha #${alvoIdx + 1}; ${teamById(s, desce).sigla} fica com a #${sobeIdx + 1} e uma de 2ª rodada.`;
    publishNews(s, 'DRAFT · TROCA', txt, { teamIds: [quem, desce] });
    s.tradeLog.unshift({ id: Date.now() + k, temporada: s.settings.temporada, semana: s.settings.semana, fase: s.settings.fase, a: quem, b: desce, aGives: `R1.${sobeIdx + 1} + R2`, bGives: `R1.${alvoIdx + 1}`, aceita: true });
    out.push(txt);
  }
  return out;
}

/* ---------- deadline: vendedores (rebuild) × compradores (all-in) ---------- */

type Modo = 'rebuild' | 'all_in' | 'meio';
/** Postura de cada time no meio da temporada, pela campanha e pela idade do elenco. */
export function modoDoTime(s: GameState, teamId: string, tab = computeStandings(s)): Modo {
  const r = tab.get(teamId);
  const jogos = r ? r.wins + r.losses + r.ties : 0;
  if (!r || jogos < 4) return 'meio';
  if (r.winPct <= 0.35) return 'rebuild';
  if (r.winPct >= 0.6) return 'all_in';
  return 'meio';
}

/**
 * Peso de cada posição no mercado do deadline (trocas de 2019 a 2024): EDGE/DL, CB e WR são os mais negociados;
 * QB e especialistas quase nunca mudam de time no meio da temporada.
 */
export const PESO_DEADLINE: Record<Pos, number> = { DL: 1.25, CB: 1.2, WR: 1.15, OL: 1.0, S: 1.0, LB: 0.95, RB: 0.85, TE: 0.85, QB: 0.5, K: 0.1, P: 0.1 };

/** Veteranos que um time em rebuild coloca no mercado. */
export function vendaveis(s: GameState, teamId: string): Player[] {
  return ativos(s, teamId).filter(p => p.idade >= 27 && p.ovr >= 75 && p.lesao === 0 && !p.holdout && !p.tag && p.pos !== 'K' && p.pos !== 'P');
}
/** Posições em que o titular do time é fraco (OVR abaixo de 74). */
export function carenciasDeTroca(s: GameState, teamId: string): Pos[] {
  return (['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S'] as Pos[]).filter(pos => melhorNaPos(s, teamId, pos) < 74);
}

/** Valor em rodada de draft de um veterano: estrela vale 1ª; aluguel de 1 ano e 31+ anos valem menos. */
export function rodadaPorJogador(p: Player): number {
  let r = p.ovr >= 88 ? 1 : p.ovr >= 83 ? 2 : p.ovr >= 79 ? 3 : p.ovr >= 75 ? 4 : 5;
  if (p.contrato <= 1) r++;
  if (p.idade >= 31) r++;
  return Math.min(7, r);
}

/** Semanas 6 a 9: times em rebuild vendem veteranos; times all-in pagam com escolhas pela carência. */
export function aiDeadlineDeals(s: GameState, rng: Rng, limite?: number): string[] {
  const sem = s.settings.semana;
  if (s.settings.fase !== 'REG' || sem < 6 || prazoPassou(s)) return [];
  const tab = computeStandings(s);
  const ias = s.teams.filter(t => t.id !== s.userTeam);
  const vendedores = ias.filter(t => modoDoTime(s, t.id, tab) === 'rebuild');
  const compradores = ias.filter(t => modoDoTime(s, t.id, tab) === 'all_in');
  // quanto mais perto do deadline, mais negócios
  const max = limite ?? (sem === TRADE_DEADLINE_WEEK ? 6 : sem >= 8 ? 3 : sem === 7 ? 2 : 1);
  const out: string[] = [];
  // na semana do prazo um vendedor pode fechar dois negócios
  const fila = rng.shuffle([...vendedores]);
  for (const v of sem === TRADE_DEADLINE_WEEK ? [...fila, ...fila] : fila) {
    if (out.length >= max) break;
    // quem já era dado como disponível sai primeiro
    const falado = (p: Player) => s.rumoresTroca?.some(r => r.playerId === p.id && r.verdade) ? 1.4 : 1;
    const vets = vendaveis(s, v.id).sort((a, b) => b.ovr * PESO_DEADLINE[b.pos] * falado(b) - a.ovr * PESO_DEADLINE[a.pos] * falado(a));
    for (const p of vets.slice(0, 3)) {
      const querem = rng.shuffle([...compradores]).filter(c => melhorNaPos(s, c.id, p.pos) <= p.ovr - 3), falta = (c: { id: string }) => capUsed(s, c.id) + capHitOf(p) + 1 - s.settings.cap;
      // sem espaço, o comprador adia o salário de uma estrela para fechar, como os times reais fazem no prazo
      const comprador = querem.find(c => falta(c) <= 0) ?? querem.find(c => falta(c) <= folgaPossivel(s, c.id));
      if (!comprador) continue;
      const round = rodadaPorJogador(p);
      // o comprador paga com a escolha daquela rodada (ou a mais próxima abaixo)
      let cell = null as null | { owner: string; from: string | null; consumed?: boolean; prometida?: boolean };
      let rr = round;
      for (; rr <= 7 && !cell; rr++) cell = s.pickOwners[rr - 1]?.find(c => c.owner === comprador.id && pickLivre(c)) ?? null;
      if (!cell) continue;
      rr--;
      if (falta(comprador) > 0) reestruturarEstrela(s, comprador.id, 0.04);
      cell.from ??= cell.owner; cell.owner = v.id;
      mover(s, p, comprador.id); abrirVaga(s, comprador.id, p);
      addChurn(s, comprador.id, 4);
      const txt = `${comprador.sigla} (all-in) leva ${p.nome} (${p.pos}, OVR ${p.ovr}, ${p.idade} anos) de ${v.sigla}, que acumula uma escolha de ${rr}ª rodada para o rebuild.`;
      s.tradeLog.unshift({ id: Date.now() + out.length, temporada: s.settings.temporada, semana: sem, fase: s.settings.fase, a: v.id, b: comprador.id, aGives: `${p.nome} (${p.pos})`, bGives: `R${rr}`, aceita: true });
      publishNews(s, sem === TRADE_DEADLINE_WEEK ? 'TRADE DEADLINE' : 'TRADE', txt, { teamIds: [v.id, comprador.id] });
      out.push(txt);
      break;
    }
  }
  return out;
}


/**
 * Semanas 6 a 9: time em rebuild paga para se livrar de contrato ruim. Ele manda o jogador e uma escolha
 * (quanto pior o contrato, melhor a escolha) para um time com espaço no cap que aceite absorver o salário.
 */
export function aiDespejoContratos(s: GameState, rng: Rng, tab = computeStandings(s)): string[] {
  const sem = s.settings.semana;
  if (s.settings.fase !== 'REG' || sem < 6 || prazoPassou(s) || !rng.chance(0.5)) return [];
  const ias = s.teams.filter(t => t.id !== s.userTeam);
  const out: string[] = [];
  for (const v of rng.shuffle(ias.filter(t => modoDoTime(s, t.id, tab) === 'rebuild'))) {
    const lista = contratosRuins(s, v.id).filter(r => r.p.contrato >= 2 && r.excesso >= 4 && r.p.ovr < 82 && r.p.pos !== 'K' && r.p.pos !== 'P' && r.p.lesao === 0 && !r.p.holdout && !r.p.tag);
    for (const ruim of lista.slice(0, 4)) {
      const p = ruim.p, rodada = ruim.excesso >= 10 ? 2 : ruim.excesso >= 6 ? 3 : 4;
      const comprador = rng.shuffle(ias.filter(t => t.id !== v.id)).find(c =>
        capUsed(s, c.id) + ruim.cap + 1 <= s.settings.cap && modoDoTime(s, c.id, tab) !== 'all_in');
      if (!comprador) continue;
      let cell = null as null | { owner: string; from: string | null; consumed?: boolean; prometida?: boolean }, rr = rodada;
      for (; rr <= 7 && !cell; rr++) cell = s.pickOwners[rr - 1]?.find(c => c.owner === v.id && pickLivre(c)) ?? null;
      if (!cell) continue;
      rr--;
      const txt = executarDespejo(s, p, v.id, comprador.id, cell, rr, ruim.cap, out.length);
      out.push(txt);
      break;
    }
    if (out.length) break;
  }
  return out;
}


/** Passou de 53 com quem chegou: dispensa o reserva mais fraco. */
export function abrirVaga(s: GameState, teamId: string, chegou: Player) {
  if (s.settings.fase === 'OFF' || ativos(s, teamId).length <= 53) return;
  const t = teamById(s, teamId), l = ativos(s, teamId).filter(x => x.id !== chegou.id && x.status === 'RES' && !x.tag && x.pos !== 'K' && x.pos !== 'P').sort((a, b) => a.ovr - b.ovr);
  // ninguém dispensa quem contratou neste mesmo ano, a não ser que só restem esses
  const novo = (x: Player) => x.eventos?.some(e => e.ano === s.settings.temporada && e.txt.startsWith(`Assina com ${t.sigla}`)), custo = (x: Player) => deadCapIfCut(x) - capHitOf(x),
    livre = s.settings.cap - capUsed(s, teamId), cabe = (x: Player) => custo(x) <= Math.max(0, livre);
  // a multa também conta: sai o mais fraco cuja dispensa cabe no teto
  const corte = l.find(x => !novo(x) && cabe(x)) ?? l.find(cabe) ?? [...l].sort((a, b) => custo(a) - custo(b))[0];
  if (!corte) return;
  t.deadCap = Math.round(((t.deadCap ?? 0) + deadCapIfCut(corte)) * 10) / 10;
  s.players = s.players.filter(x => x.id !== corte.id);
  addEvento(corte, s.settings.temporada, `Dispensado por ${t.sigla}`);
  corte.teamId = null; corte.status = 'RES'; corte.origem = t.id;
  s.faPool.push(corte); aoDispensar(s, corte, t.id);
}
/** A escolha exata que muda de mãos, para saber depois em quem ela virou. */
const itemEscolha = (s: GameState, r: number, cell: unknown) => itensDaTroca(s, [{ kind: 'pick', round: r, slot: s.pickOwners[r - 1].indexOf(cell as (typeof s.pickOwners)[0][0]) }])[0];
/** Move o contrato e a escolha; o comprador dispensa o reserva mais fraco se passar de 53. Devolve o texto da notícia. */
function executarDespejo(s: GameState, p: Player, vendedorId: string, compradorId: string,
  cell: { owner: string; from: string | null; consumed?: boolean; prometida?: boolean }, rr: number, cap: number, seq = 0): string {
  const sem = s.settings.semana;
  const v = teamById(s, vendedorId), comprador = teamById(s, compradorId);
  const meu = vendedorId === s.userTeam, itens = meu ? { deu: [...itensDaTroca(s, [{ kind: 'player', playerId: p.id }]), itemEscolha(s, rr, cell)], recebeu: [{ nome: `${fmtM(cap)} de espaço no cap`, v: Math.min(60, cap * Math.max(1, p.contrato) * 0.9) }] } : undefined;
  if (meu) aoSairDoTime(s, p, compradorId);
  cell.from ??= cell.owner; cell.owner = comprador.id;
  mover(s, p, comprador.id);
  addChurn(s, comprador.id, 3);
  abrirVaga(s, comprador.id, p);
  const txt = `${v.sigla} se livra do contrato de ${p.nome} (${p.pos}, OVR ${p.ovr}, ${fmtM(cap)} por ano) e manda uma escolha de ${rr}ª rodada para ${comprador.sigla}, que tinha espaço no cap.`;
  s.tradeLog.unshift({ id: Date.now() + 500 + seq, temporada: s.settings.temporada, semana: sem, fase: s.settings.fase, a: v.id, b: comprador.id, aGives: `${p.nome} (${p.pos}) + R${rr}`, bGives: 'espaço no cap', aceita: true, ...(itens ? { itens } : {}) });
  publishNews(s, sem === TRADE_DEADLINE_WEEK && s.settings.fase === 'REG' ? 'TRADE DEADLINE' : 'TRADE', txt, { teamIds: [v.id, comprador.id] });
  if (itens) reagirTroca(s, itens);
  return txt;
}

/** Outro time fecha com o vendedor antes de você, pagando com uma escolha. */
export function rivalLeva(s: GameState, p: Player, comprador: string, rodada: number): boolean {
  const cell = s.pickOwners[rodada - 1]?.find(c => c.owner === comprador && pickLivre(c)), de = p.teamId;
  if (!cell || !de || de === comprador || capUsed(s, comprador) + capHitOf(p) > s.settings.cap) return false;
  const v = teamById(s, de), c = teamById(s, comprador);
  cell.from ??= cell.owner; cell.owner = de;
  mover(s, p, comprador); abrirVaga(s, comprador, p); addChurn(s, comprador, 4);
  s.tradeLog.unshift({ id: Math.max(Date.now(), (s.tradeLog[0]?.id ?? 0) + 1), temporada: s.settings.temporada, semana: s.settings.semana, fase: s.settings.fase, a: de, b: comprador, aGives: `${p.nome} (${p.pos})`, bGives: `R${rodada}`, aceita: true });
  publishNews(s, 'TRADE', `${c.sigla} vence a disputa por ${p.nome} (${p.pos}, OVR ${p.ovr}) e manda uma escolha de ${rodada}ª rodada para ${v.sigla}.`, { teamIds: [de, comprador] });
  return true;
}
/** Folha estourada e cortar não resolve: o time da IA troca um contrato caro por uma escolha com quem tem espaço. */
export function trocarPorEspaco(s: GameState, vendedorId: string, falta: number, minimos: Record<Pos, number>): boolean {
  const l = ativos(s, vendedorId), sobraNaPos = (p: Player) => l.filter(q => q.pos === p.pos).length > minimos[p.pos];
  const lista = l.filter(p => p.pos !== 'QB' && p.pos !== 'K' && p.pos !== 'P' && !p.tag && !p.holdout && !p.lesao && capHitOf(p) >= 4 && sobraNaPos(p));
  // o mais barato em campo que resolve sozinho; se ninguém resolve, o maior contrato
  const ordem = [...lista.filter(p => capHitOf(p) >= falta).sort((a, b) => a.ovr - b.ovr), ...lista.filter(p => capHitOf(p) < falta).sort((a, b) => capHitOf(b) - capHitOf(a))];
  const compradores = s.teams.filter(t => t.id !== s.userTeam && t.id !== vendedorId).map(t => ({ t, livre: s.settings.cap - capUsed(s, t.id) })).sort((a, b) => b.livre - a.livre);
  for (const p of ordem) {
    // quem mais precisa da posição entre os que têm espaço
    const c = compradores.filter(x => x.livre >= capHitOf(p) + 1).sort((a, b) => melhorNaPos(s, a.t.id, p.pos) - melhorNaPos(s, b.t.id, p.pos))[0];
    if (!c) continue;
    for (let r = rodadaPorJogador(p); r <= 7; r++) if (rivalLeva(s, p, c.t.id, r)) return true;
  }
  return false;
}
export interface CotacaoDespejo { ok: boolean; motivo?: string; rodada?: number; compradorId?: string; cap?: number }
/** Quanto custa (em escolha de draft) para outro time absorver um contrato ruim do usuário. */
export function cotacaoDespejo(s: GameState, playerId: string): CotacaoDespejo {
  const fase = s.settings.fase;
  if (fase === 'PO' || prazoPassou(s)) return { ok: false, motivo: 'Janela de trocas fechada até o fim da temporada.' };
  const p = s.players.find(x => x.id === playerId && x.teamId === s.userTeam);
  if (!p) return { ok: false, motivo: 'Jogador não está no seu elenco.' };
  if (p.pos === 'K' || p.pos === 'P') return { ok: false, motivo: 'Ninguém absorve contrato de especialista.' };
  if (p.lesao > 0) return { ok: false, motivo: 'Lesionado: ninguém aceita agora.' };
  if (p.tag) return { ok: false, motivo: 'Jogador com tag não pode ser repassado assim.' };
  if (p.contrato < 2) return { ok: false, motivo: 'Último ano de contrato: é mais barato esperar acabar.' };
  const ruim = contratosRuins(s, s.userTeam).find(r => r.p.id === playerId);
  const excesso = ruim?.excesso ?? 0;
  if (excesso < 2) return { ok: false, motivo: 'O contrato não é ruim o suficiente para alguém cobrar por ele.' };
  const rodada = excesso >= 10 ? 2 : excesso >= 6 ? 3 : 4;
  const tab = computeStandings(s);
  const cap = capHitOf(p);
  const comprador = s.teams.filter(t => t.id !== s.userTeam && capUsed(s, t.id) + cap + 1 <= s.settings.cap && modoDoTime(s, t.id, tab) !== 'all_in')
    .sort((a, b) => capUsed(s, a.id) - capUsed(s, b.id))[0];
  if (!comprador) return { ok: false, motivo: 'Nenhum time tem espaço no cap para absorver esse salário.' };
  let rr = rodada;
  for (; rr <= 7; rr++) if (s.pickOwners[rr - 1]?.some(c => c.owner === s.userTeam && pickLivre(c))) break;
  if (rr > 7) return { ok: false, motivo: 'Você não tem escolhas de draft para oferecer.' };
  return { ok: true, rodada: rr, compradorId: comprador.id, cap };
}

/** O usuário paga a escolha cotada e o outro time absorve o contrato. */
export function despejarContrato(s: GameState, playerId: string): string | null {
  const c = cotacaoDespejo(s, playerId);
  if (!c.ok || !c.rodada || !c.compradorId) return null;
  const p = s.players.find(x => x.id === playerId)!;
  const cell = s.pickOwners[c.rodada - 1].find(x => x.owner === s.userTeam && pickLivre(x))!;
  return executarDespejo(s, p, s.userTeam, c.compradorId, cell, c.rodada, c.cap!);
}

/* ---------- ofertas da IA para o usuário no deadline ---------- */
export interface OfertaTroca {
  id: string; teamId: string; playerId: string; round: number;
  /** vender: você entrega o jogador e recebe a escolha; comprar: você recebe o jogador e entrega a escolha. */
  tipo: 'vender' | 'comprar';
  semana: number;
  /** oferta por um jogador seu em holdout: vale uma rodada a menos e o novo time estende o contrato dele */
  holdout?: boolean;
  /** oferta por um jogador seu em último ano de contrato, sem renovação: aluguel até o fim da temporada */
  ultimoAno?: boolean;
}

/** Camp e temporada até o deadline: times com carência ligam pelo seu jogador em holdout, com desconto pelo impasse. */
export function ofertasPorHoldout(s: GameState, rng: Rng): number {
  const fase = s.settings.fase;
  if (fase !== 'PRE' && !(fase === 'REG' && !prazoPassou(s))) return 0;
  s.ofertasTroca = (s.ofertasTroca ?? []).filter(o => !o.holdout || s.players.find(x => x.id === o.playerId)?.holdout);
  let n = 0;
  for (const p of playersOf(s, s.userTeam).filter(x => x.holdout)) {
    if ((s.ofertasTroca ?? []).some(o => o.playerId === p.id) || !rng.chance(0.5)) continue;
    const round = Math.min(7, rodadaPorJogador(p) + 1);
    const pedido = marketValue(p, s.settings.inflacao);
    const comp = rng.shuffle(s.teams.filter(t => t.id !== s.userTeam)).find(c =>
      melhorNaPos(s, c.id, p.pos) <= p.ovr - 2
      && capUsed(s, c.id) + Math.max(capHitOf(p), pedido * 0.6) + 1 <= s.settings.cap
      && s.pickOwners[round - 1]?.some(x => x.owner === c.id && pickLivre(x)));
    if (!comp) continue;
    const oferta: OfertaTroca = { id: `oh${Date.now()}${rng.int(0, 999)}`, teamId: comp.id, playerId: p.id, round, tipo: 'vender', semana: s.settings.semana, holdout: true };
    (s.ofertasTroca ??= []).push(oferta);
    notify(s, {
      category: 'trade', priority: 'urgent', sender: assinaturaGM(s, comp), senderIcon: '📞',
      subject: `${comp.sigla} quer ${p.nome}, em holdout`,
      body: `O ${comp.cidade} ${comp.nome} oferece a escolha de ${round}ª rodada por ${p.nome} (${p.pos}, OVR ${p.ovr}) e assume a extensão que ele pede. É uma rodada a menos do que ele valeria sem o impasse.`,
      availableActions: [{ id: 'goto-mt', label: 'Ver oferta', kind: 'goto', screen: 'mercado-trocas' }],
    });
    n++;
  }
  return n;
}

/** Semana 6 ao deadline: times all-in ligam pelos seus titulares em último ano de contrato que você não renovou. */
export function ofertasPorUltimoAno(s: GameState, rng: Rng): number {
  const sem = s.settings.semana;
  if (s.settings.fase !== 'REG' || sem < 6 || prazoPassou(s)) return 0;
  const tab = computeStandings(s);
  const compradores = s.teams.filter(t => t.id !== s.userTeam && modoDoTime(s, t.id, tab) === 'all_in');
  let n = 0;
  for (const p of playersOf(s, s.userTeam).filter(x => x.contrato <= 1 && x.ovr >= 78 && !x.tag && !x.holdout && !(x.pacto && x.pacto >= s.settings.temporada) && !x.lesao)) {
    if ((s.ofertasTroca ?? []).some(o => o.playerId === p.id) || !rng.chance(0.25)) continue;
    const round = Math.min(7, rodadaPorJogador(p) + 1);
    const comp = rng.shuffle(compradores).find(c =>
      melhorNaPos(s, c.id, p.pos) <= p.ovr - 2
      && capUsed(s, c.id) + capHitOf(p) <= s.settings.cap
      && s.pickOwners[round - 1]?.some(x => x.owner === c.id && pickLivre(x)));
    if (!comp) continue;
    (s.ofertasTroca ??= []).push({ id: `ou${Date.now()}${rng.int(0, 999)}`, teamId: comp.id, playerId: p.id, round, tipo: 'vender', semana: sem, ultimoAno: true });
    notify(s, {
      category: 'trade', priority: 'normal', sender: assinaturaGM(s, comp), senderIcon: '📞',
      subject: `${comp.sigla} quer alugar ${p.nome}`,
      body: `${p.nome} (${p.pos}, OVR ${p.ovr}) está no último ano e não foi renovado. O ${comp.cidade} ${comp.nome}, de olho nos playoffs, oferece a escolha de ${round}ª rodada. Se ele sair na free agency, você fica sem nada além de uma possível escolha compensatória.`,
      availableActions: [{ id: 'goto-mt', label: 'Ver oferta', kind: 'goto', screen: 'mercado-trocas' }],
    });
    if (++n >= 2) break;
  }
  return n;
}

/** Semanas 6 a 9: se você está em rebuild, times all-in ligam pelos seus veteranos; se está all-in, vendedores te oferecem reforços. */
export function ofertasParaUsuario(s: GameState, rng: Rng): number {
  const sem = s.settings.semana;
  s.ofertasTroca = (s.ofertasTroca ?? []).filter(o => o.semana >= sem - 1 && !prazoPassou(s));
  if (s.settings.fase !== 'REG' || sem < 6 || prazoPassou(s) || !rng.chance(0.55)) return 0;
  const tab = computeStandings(s);
  const meu = modoDoTime(s, s.userTeam, tab);
  const ias = s.teams.filter(t => t.id !== s.userTeam);
  let oferta: OfertaTroca | null = null;
  if (meu === 'rebuild') {
    const p = rng.shuffle(vendaveis(s, s.userTeam)).sort((a, b) => b.ovr * PESO_DEADLINE[b.pos] - a.ovr * PESO_DEADLINE[a.pos])[0];
    const comp = p && ias.find(c => modoDoTime(s, c.id, tab) === 'all_in' && melhorNaPos(s, c.id, p.pos) <= p.ovr - 3
      && capUsed(s, c.id) + capHitOf(p) + 1 <= s.settings.cap && s.pickOwners[rodadaPorJogador(p) - 1]?.some(x => x.owner === c.id && pickLivre(x)));
    if (p && comp) oferta = { id: `of${Date.now()}${rng.int(0, 999)}`, teamId: comp.id, playerId: p.id, round: rodadaPorJogador(p), tipo: 'vender', semana: sem };
  } else if (meu === 'all_in') {
    const precisa = carenciasDeTroca(s, s.userTeam);
    for (const v of rng.shuffle(ias.filter(t => modoDoTime(s, t.id, tab) === 'rebuild'))) {
      const p = vendaveis(s, v.id).filter(x => precisa.includes(x.pos) && x.ovr > melhorNaPos(s, s.userTeam, x.pos) + 2).sort((a, b) => b.ovr - a.ovr)[0];
      if (p && s.pickOwners[rodadaPorJogador(p) - 1]?.some(x => x.owner === s.userTeam && pickLivre(x))) {
        oferta = { id: `of${Date.now()}${rng.int(0, 999)}`, teamId: v.id, playerId: p.id, round: rodadaPorJogador(p), tipo: 'comprar', semana: sem };
        break;
      }
    }
  }
  if (!oferta || s.ofertasTroca.some(o => o.playerId === oferta!.playerId)) return 0;
  s.ofertasTroca.push(oferta);
  const t = teamById(s, oferta.teamId);
  const p = s.players.find(x => x.id === oferta!.playerId)!;
  notify(s, {
    category: 'trade', priority: 'urgent', sender: assinaturaGM(s, t), senderIcon: '📞',
    subject: oferta.tipo === 'vender' ? `${t.sigla} quer ${p.nome}` : `${t.sigla} oferece ${p.nome}`,
    body: oferta.tipo === 'vender'
      ? `O ${t.cidade} ${t.nome} está all-in e oferece a escolha de ${oferta.round}ª rodada por ${p.nome} (${p.pos}, OVR ${p.ovr}). A oferta vale até o fim da semana que vem.`
      : `O ${t.cidade} ${t.nome} está em rebuild e entrega ${p.nome} (${p.pos}, OVR ${p.ovr}, ${fmtM(p.salario)}) pela sua escolha de ${oferta.round}ª rodada. A oferta vale até o fim da semana que vem.`,
    availableActions: [{ id: 'goto-mt', label: 'Ver mercado de trocas', kind: 'goto', screen: 'mercado-trocas' }],
  });
  return 1;
}

/** Quem ofereceu e gastou o espaço depois abre o teto de novo: a oferta que está na mesa vale. */
function honrarOferta(s: GameState, teamId: string, p: Player): boolean {
  const cap = s.settings.cap, cabe = () => capUsed(s, teamId) + capHitOf(p) <= cap;
  if (cabe()) return true;
  s.settings.cap = cap - capHitOf(p);
  try { enforceCapCompliance(s, teamId); } finally { s.settings.cap = cap; }
  return cabe();
}
/** Ofertas que ainda dá para aceitar: o jogador e a escolha continuam com os donos de quando ela foi feita. */
export function ofertasAtivas(s: GameState): OfertaTroca[] {
  return prazoPassou(s) ? [] : (s.ofertasTroca ?? []).filter(o => {
    const [quemDa, quemPaga] = o.tipo === 'vender' ? [s.userTeam, o.teamId] : [o.teamId, s.userTeam];
    return s.players.some(p => p.id === o.playerId && p.teamId === quemDa) && !!s.pickOwners[o.round - 1]?.some(c => c.owner === quemPaga && pickLivre(c));
  });
}

export function responderOferta(s: GameState, id: string, aceitar: boolean): { ok: boolean; msg: string } {
  const o = s.ofertasTroca?.find(x => x.id === id);
  if (!o) return { ok: false, msg: 'Essa oferta expirou.' };
  s.ofertasTroca = s.ofertasTroca!.filter(x => x.id !== id);
  if (!aceitar) return { ok: true, msg: 'Oferta recusada.' };
  if (prazoPassou(s)) return { ok: false, msg: 'O trade deadline já passou.' };
  const p = s.players.find(x => x.id === o.playerId);
  const t = teamById(s, o.teamId);
  const dono = o.tipo === 'vender' ? o.teamId : s.userTeam;
  const escolha = () => s.pickOwners[o.round - 1]?.find(c => c.owner === dono && pickLivre(c));
  if (!p || !escolha()) return { ok: false, msg: 'A troca não é mais possível.' };
  if (o.tipo === 'comprar') {
    if (p.teamId !== o.teamId) return { ok: false, msg: 'A troca não é mais possível.' };
    if (capUsed(s, s.userTeam) + capHitOf(p) > s.settings.cap) return { ok: false, msg: `Sem espaço no teto para ${fmtM(p.salario)}. Libere espaço e aceite de novo: a oferta continua valendo.` };
  } else {
    if (p.teamId !== s.userTeam) return { ok: false, msg: 'A troca não é mais possível.' };
    if (prazoPassou(s)) return { ok: false, msg: 'O trade deadline já passou.' };
    if (!honrarOferta(s, o.teamId, p)) return { ok: false, msg: `${t.sigla} não conseguiu abrir espaço para ${p.nome}.` };
  }
  const cell = escolha();   // de novo: abrir espaço pode ter mexido nas escolhas do comprador
  if (!cell) return { ok: false, msg: 'A troca não é mais possível.' };
  const jogador = itensDaTroca(s, [{ kind: 'player', playerId: p.id }]), pick = [itemEscolha(s, o.round, cell)], itens = o.tipo === 'vender' ? { deu: jogador, recebeu: pick } : { deu: pick, recebeu: jogador };
  if (o.tipo === 'vender') aoSairDoTime(s, p, o.teamId);
  cell.from ??= cell.owner; cell.owner = o.tipo === 'vender' ? s.userTeam : o.teamId;
  mover(s, p, o.tipo === 'vender' ? o.teamId : s.userTeam);
  if (o.tipo === 'vender') abrirVaga(s, o.teamId, p);
  if (o.holdout && p.holdout && aiEncerraHoldout(s, p)) addEvento(p, s.settings.temporada, `Holdout encerrado com a troca para ${t.sigla}`);
  addChurn(s, s.userTeam, 6);
  const meu = teamById(s, s.userTeam).sigla;
  const txt = o.tipo === 'vender'
    ? `${meu} envia ${p.nome} (${p.pos}) para ${t.sigla} por uma escolha de ${o.round}ª rodada.`
    : `${meu} recebe ${p.nome} (${p.pos}) de ${t.sigla} por uma escolha de ${o.round}ª rodada.`;
  s.tradeLog.unshift({ id: Date.now(), temporada: s.settings.temporada, semana: s.settings.semana, fase: s.settings.fase, a: s.userTeam, b: o.teamId,
    aGives: o.tipo === 'vender' ? `${p.nome} (${p.pos})` : `R${o.round}`, bGives: o.tipo === 'vender' ? `R${o.round}` : `${p.nome} (${p.pos})`, aceita: true, itens });
  publishNews(s, 'TRADE', txt, { teamIds: [s.userTeam, o.teamId] });
  reagirTroca(s, itens);
  return { ok: true, msg: txt };
}
