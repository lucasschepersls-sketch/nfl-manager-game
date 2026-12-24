/**
 * Training camp e waivers.
 * Camp: na pré-temporada, posições com titular e reserva parelhos viram disputas; cada semana de
 * pré-temporada mexe no placar e, no fim, quem estiver na frente fica com a vaga.
 * Waivers: jovens dispensados (até 27 anos) passam uma semana em waivers. Os times pedem, e o pior
 * campeão da liga tem a prioridade; quem leva fica com o contrato. Sem pedidos, vira free agent.
 */
import type { GameState, Player, Pos } from './types';
import { Rng, clamp } from './rng';
import { startersFor } from './data';
import { capHitOf, capUsed, playersOf, pushNews, teamById } from './season';
import { computeStandings } from './tiebreakers';
import { notify } from './messaging';
import { convidarConjunto } from './conjunto';
import { escolherHardKnocks } from './hardknocks';

export interface Disputa { pos: Pos; titularId: string; desafianteId: string; placar: number; favorito?: 'titular' | 'desafiante' }
export interface Camp { temporada: number; disputas: Disputa[]; encerrado?: boolean }

const ativo = (p: Player) => p.status !== 'PS' && p.status !== 'IR';

/** Abre o camp do seu time: até 4 disputas onde o reserva está a 3 pontos ou menos do último titular. */
export function abrirCamp(s: GameState): void {
  const t = teamById(s, s.userTeam);
  const slots = startersFor(t.tactics);
  const elenco = playersOf(s, s.userTeam).filter(ativo);
  const disputas: Disputa[] = [];
  for (const [pos, n] of Object.entries(slots) as [Pos, number][]) {
    const daPos = elenco.filter(p => p.pos === pos).sort((a, b) => b.ovr - a.ovr);
    const tit = daPos[n - 1], des = daPos[n];
    if (!tit || !des || tit.ovr - des.ovr > 3) continue;
    disputas.push({ pos, titularId: tit.id, desafianteId: des.id, placar: 0 });
  }
  disputas.sort((a, b) => ['QB', 'WR', 'CB', 'DL', 'OL', 'RB', 'LB', 'S', 'TE', 'K', 'P'].indexOf(a.pos) - ['QB', 'WR', 'CB', 'DL', 'OL', 'RB', 'LB', 'S', 'TE', 'K', 'P'].indexOf(b.pos));
  s.camp = { temporada: s.settings.temporada, disputas: disputas.slice(0, 4) };
  escolherHardKnocks(s); convidarConjunto(s);
}

export function favorecer(s: GameState, pos: Pos, quem: 'titular' | 'desafiante' | undefined): { ok: boolean; msg: string } {
  const d = s.camp?.disputas.find(x => x.pos === pos);
  if (!d || s.camp?.encerrado) return { ok: false, msg: 'Disputa encerrada.' };
  d.favorito = d.favorito === quem ? undefined : quem;
  return { ok: true, msg: d.favorito ? 'Mais snaps com o primeiro time para ele nesta semana.' : 'Snaps divididos.' };
}

/** Uma semana de pré-temporada: atualiza o placar. Na última semana, define os vencedores. */
export function semanaDeCamp(s: GameState, rng: Rng, final: boolean): void {
  const c = s.camp;
  if (!c || c.temporada !== s.settings.temporada || c.encerrado) return;
  const linhas: string[] = [];
  for (const d of c.disputas) {
    const tit = s.players.find(p => p.id === d.titularId);
    const des = s.players.find(p => p.id === d.desafianteId);
    if (!tit || !des || tit.teamId !== s.userTeam || des.teamId !== s.userTeam) continue;
    const juventude = (p: Player) => p.idade <= 24 ? (p.pot - p.ovr) / 6 : 0;
    const delta = (des.ovr - tit.ovr) * 4 + (juventude(des) - juventude(tit)) * 3 + rng.f(-18, 18)
      + (d.favorito === 'desafiante' ? 10 : d.favorito === 'titular' ? -10 : 0);
    d.placar = clamp(Math.round(d.placar + delta), -100, 100);
    // quem treina com o primeiro time e vai bem ganha confiança
    const bom = d.placar > 0 ? des : tit;
    if (rng.chance(0.25) && bom.ovr < bom.pot) bom.ovr += 1;
    if (final) {
      const vence = d.placar > 0 ? des : tit, perde = d.placar > 0 ? tit : des;
      if (d.placar > 0 && s.depthAuto !== false) { vence.status = 'TIT'; if (perde.status === 'TIT') perde.status = 'RES'; }
      vence.moral = Math.min(95, vence.moral + 6); perde.moral = Math.max(30, perde.moral - 4);
      linhas.push(`${d.pos}: ${vence.nome}${d.placar > 0 ? ' toma a vaga de ' + perde.nome : ' segura a vaga'}`);
    }
  }
  if (final) {
    c.encerrado = true;
    if (linhas.length) notify(s, {
      category: 'training', sender: 'Comissão técnica', senderIcon: '🏈', priority: 'normal',
      subject: 'Training camp encerrado: disputas definidas',
      body: linhas.join('.\n') + '.' + (s.depthAuto === false ? '\n\nSeu depth chart está no manual: aplique as mudanças no Depth chart.' : ''),
      availableActions: [{ id: 'goto_depth', label: 'Ver depth chart', kind: 'goto', screen: 'depth' }],
    });
  }
}

/* ================= waivers ================= */

/** Coloca um jogador recém-dispensado em waivers (pré-temporada e temporada regular, até 27 anos). */
export function aoDispensar(s: GameState, p: Player, de: string): void {
  if ((s.settings.fase !== 'PRE' && s.settings.fase !== 'REG') || p.idade > 27 || p.ovr < 55) return;
  p.waiver = { de, semanas: 1 };
}

export function emWaivers(p: Player): boolean { return !!p.waiver; }

export function pedirWaiver(s: GameState, playerId: string): { ok: boolean; msg: string } {
  const p = s.faPool.find(x => x.id === playerId);
  if (!p?.waiver) return { ok: false, msg: 'Jogador fora dos waivers.' };
  if (p.waiver.de === s.userTeam) return { ok: false, msg: 'Você mesmo dispensou este jogador.' };
  const lista = s.waiverPedidos ?? [];
  const tem = lista.includes(playerId);
  s.waiverPedidos = tem ? lista.filter(x => x !== playerId) : [...lista, playerId];
  return { ok: true, msg: tem ? `Pedido por ${p.nome} cancelado.` : `Pedido por ${p.nome} feito. Sai no fim da semana; quem tem pior campanha tem prioridade.` };
}

/** Prioridade: pior aproveitamento primeiro (na pré-temporada, pela campanha do ano anterior ≈ ordem do draft). */
export function ordemWaiver(s: GameState): string[] {
  if (s.settings.fase === 'PRE' && s.draftState?.order?.length) return [...s.draftState.order];
  const st = computeStandings(s);
  return [...s.teams].sort((a, b) => (st.get(a.id)?.winPct ?? 0.5) - (st.get(b.id)?.winPct ?? 0.5)).map(t => t.id);
}

export function resolverWaivers(s: GameState): void {
  const ordem = ordemWaiver(s);
  for (const p of s.faPool.filter(x => x.waiver)) {
    p.waiver!.semanas--;
    if (p.waiver!.semanas > 0) continue;
    const de = p.waiver!.de;
    const hit = capHitOf(p);
    const querem = ordem.filter(id => {
      if (id === de) return false;
      const elenco = playersOf(s, id).filter(ativo);
      if (elenco.length >= 53 || capUsed(s, id) + hit > s.settings.cap) return false;
      if (id === s.userTeam) return (s.waiverPedidos ?? []).includes(p.id);
      const naPos = elenco.filter(q => q.pos === p.pos).sort((a, b) => a.ovr - b.ovr);
      return !!naPos[0] && p.ovr >= naPos[0].ovr + 4;
    });
    p.waiver = undefined;
    s.waiverPedidos = (s.waiverPedidos ?? []).filter(x => x !== p.id);
    const novo = querem[0];
    if (!novo) continue;   // ninguém pediu: vira free agent comum
    // o contrato vai junto e o dead cap de quem dispensou é devolvido
    const antigo = teamById(s, de);
    antigo.deadCap = Math.max(0, Math.round(((antigo.deadCap ?? 0) - hit) * 10) / 10);
    s.faPool = s.faPool.filter(x => x.id !== p.id);
    p.teamId = novo; p.status = 'RES'; p.origem = undefined; p.anosNoTime = 0;
    s.players.push(p);
    const t = teamById(s, novo);
    if (novo === s.userTeam) notify(s, { category: 'contract', sender: 'Liga', senderIcon: '📋', priority: 'normal', subject: `Waivers: ${p.nome} é seu`, body: `Seu pedido por ${p.nome} (${p.pos}, OVR ${p.ovr}) foi aceito. O contrato dele (${hit.toFixed(1)}M no ano) vem junto.` });
    else if ((s.waiverPedidos ?? []).length >= 0 && p.ovr >= 65) pushNews(s, 'WAIVERS', `${t.sigla} pega ${p.nome} (${p.pos}, OVR ${p.ovr}) nos waivers, dispensado pelo ${antigo.sigla}.`);
  }
}
