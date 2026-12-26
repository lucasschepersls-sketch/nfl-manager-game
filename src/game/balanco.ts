/** Balanço das trocas: no fim do ano, uma nota para cada troca sua, pelo que cada lado vale depois da temporada. */
import { ehCapitao } from './capitaes';
import { idEscolha } from './condicional';
import { notify } from './messaging';
import { nomeAsset, pickValue, playerValue } from './trades';
import type { GameState, Player, TradeAsset, TradeLogItem } from './types';

/** O que mudou de mãos, guardado no dia da troca. */
export interface ItemTroca { nome: string; playerId?: string; ovr?: number; /** partidas que já tinha no ano */ jogos?: number; /** valor fixo das escolhas */ v?: number; /** ano-rodada-slot */ pick?: string; /** anos de casa e braçadeira no dia da troca */ anos?: number; capitao?: boolean }
export interface DestinoEscolha { playerId: string; nome: string; pos: string; geral: number; teamId: string }
export type NotaTroca = 'A' | 'B' | 'C' | 'D' | 'F';
export interface TrocaAvaliada { semana: number; fase: string; parceiros: string[]; deu: string[]; recebeu: string[]; nota: NotaTroca; /** valor recebido menos o entregue, em pontos */ saldo: number; motivo: string; /** escolhas da troca, para mostrar em quem viraram */ picks?: { id: string; nome: string; meu: boolean }[] }
export interface BalancoTrocas { nota: NotaTroca | null; lista: TrocaAvaliada[] }

export const itensDaTroca = (s: GameState, l: TradeAsset[]): ItemTroca[] => l.map(a => {
  if (a.kind === 'pick') return { nome: nomeAsset(s, a), v: pickValue(a.round ?? 7) * (a.futuro ? 0.82 : 1), pick: idEscolha(s, a) };
  const p = s.players.find(x => x.id === a.playerId)!;
  return { nome: `${p.nome} (${p.pos})`, playerId: p.id, ovr: p.ovr, jogos: s.settings.fase === 'REG' ? p.stats.jogos : 0, anos: p.anosNoTime, capitao: p.teamId === s.userTeam && ehCapitao(s, p) || undefined };
});
/** Anota o draftado se a escolha passou por uma troca sua. */
export function anotarDestino(s: GameState, a: { round: number; slot: number }, teamId: string, p: Player, geral: number) {
  const id = idEscolha(s, a);
  if (s.tradeLog.some(t => t.aceita && t.itens && [...t.itens.deu, ...t.itens.recebeu].some(i => i.pick === id))) (s.destinoEscolhas ??= {})[id] = { playerId: p.id, nome: p.nome, pos: p.pos, geral, teamId };
}
/** Em quem a escolha virou, com a nota de hoje. */
export function destinoDaEscolha(s: GameState, id: string): (DestinoEscolha & { ovr?: number }) | null {
  const d = s.destinoEscolhas?.[id]; return d ? { ...d, ovr: (s.players.find(x => x.id === d.playerId) ?? s.faPool.find(x => x.id === d.playerId))?.ovr } : null;
}
/** Troca da offseason conta para a temporada que vem. */
const anoQueConta = (t: TradeLogItem) => t.temporada + (t.fase === 'OFF' ? 1 : 0);
const CORTES: [number, NotaTroca][] = [[0.3, 'A'], [0.08, 'B'], [-0.15, 'C'], [-0.4, 'D']];
const notaDe = (saldo: number, base: number): NotaTroca => { const r = saldo / Math.max(1, base); return CORTES.find(c => r >= c[0])?.[1] ?? 'F'; };

/** Valor de hoje mais o que rendeu em campo desde a troca. */
function valorHoje(s: GameState, i: ItemTroca): { v: number; p?: Player; jogou: number } {
  // escolha já usada vale o jogador que saiu dela
  const d = i.pick ? s.destinoEscolhas?.[i.pick] : undefined, id = d?.playerId ?? i.playerId;
  if (!d && i.pick) return { v: i.v ?? pickValue(+i.pick.split('-')[1]), jogou: 0 };
  if (!d && i.v != null) return { v: i.v, jogou: 0 };
  const p = s.players.find(x => x.id === id) ?? s.faPool.find(x => x.id === id);
  if (d) return { v: p ? playerValue(p) : 0, jogou: 0 };
  if (!p) return { v: 0, jogou: 0 };
  const jogou = Math.max(0, p.stats.jogos - (i.jogos ?? 0));
  // quem virou titular entrega mais do que o preço de tabela
  return { v: (p.teamId ? playerValue(p) * (p.status === 'TIT' ? 1.2 : 1) : playerValue(p) * 0.3) + Math.max(0, p.ovr - 62) * jogou * 0.045, p, jogou };
}

export function avaliarTrocas(s: GameState, ano = s.settings.temporada): BalancoTrocas {
  let tot = 0, base = 0;
  const lista = s.tradeLog.filter(t => t.aceita && t.itens && t.a === s.userTeam && anoQueConta(t) === ano).map((t): TrocaAvaliada => {
    const deu = t.itens!.deu.map(i => ({ i, ...valorHoje(s, i) })), rec = t.itens!.recebeu.map(i => ({ i, ...valorHoje(s, i) })), soma = (l: { v: number }[]) => l.reduce((a, x) => a + x.v, 0);
    const vd = soma(deu), vr = soma(rec), saldo = vr - vd; tot += saldo; base += Math.max(vd, vr);
    // o que mais explica a nota: quem mudou mais de nível, quem jogou e quem sumiu
    const fatos: { peso: number; txt: string }[] = [];
    for (const [l, meu] of [[rec, true], [deu, false]] as const) for (const x of l) {
      if (!x.i.playerId) continue; const nome = x.i.nome.replace(/ \(.*/, ''), d = x.p ? x.p.ovr - x.i.ovr! : 0;
      if (!x.p) fatos.push({ peso: 9, txt: `${nome} deixou a liga` });
      else if (!x.p.teamId) fatos.push({ peso: 8, txt: `${nome} está sem time` });
      else { if (Math.abs(d) >= 2) fatos.push({ peso: Math.abs(d) * 1.5, txt: `${nome} ${d > 0 ? 'subiu' : 'caiu'} de ${x.i.ovr} para ${x.p.ovr}` });
        if (x.jogou) fatos.push({ peso: 2 + x.jogou * (meu ? 0.2 : 0.1), txt: `${nome} jogou ${x.jogou} partida${x.jogou > 1 ? 's' : ''} ${meu ? 'por você' : 'pelo novo time'}` }); }
    }
    const motivo = fatos.sort((a, b) => b.peso - a.peso).slice(0, 2).map(f => f.txt).join('; ') || (Math.abs(saldo) < 3 ? 'os dois lados seguem valendo o mesmo' : saldo > 0 ? 'o que chegou vale mais do que o que saiu' : 'o que saiu vale mais do que o que chegou');
    return { semana: t.semana, fase: t.fase, parceiros: [t.b, ...(t.c ? [t.c] : [])], deu: t.itens!.deu.map(i => i.nome), recebeu: t.itens!.recebeu.map(i => i.nome), nota: notaDe(saldo, Math.max(vd, vr)), saldo: Math.round(saldo), motivo, picks: [...t.itens!.recebeu.map(i => ({ i, meu: true })), ...t.itens!.deu.map(i => ({ i, meu: false }))].filter(x => x.i.pick).map(x => ({ id: x.i.pick!, nome: x.i.nome, meu: x.meu })) };
  });
  return { nota: lista.length ? notaDe(tot, base) : null, lista: lista.reverse() };
}

/** Temporadas até o placar de uma troca ficar definitivo. */
export const ANOS_PLACAR = 4;
const rendeu = (p: Player, jogos: number) => Math.max(0, p.ovr - 62) * Math.max(0, jogos) * 0.045;
const quemE = (s: GameState, i: ItemTroca) => { const id = (i.pick ? s.destinoEscolhas?.[i.pick]?.playerId : undefined) ?? i.playerId; return id ? s.players.find(x => x.id === id) ?? s.faPool.find(x => x.id === id) : undefined; };
/** Jogos desta temporada que contam para a troca. */
const jogosNoAno = (s: GameState, t: TradeLogItem, i: ItemTroca, p: Player) => anoQueConta(t) > s.settings.temporada ? 0 : p.stats.jogos - (t.temporada === s.settings.temporada && !i.pick ? i.jogos ?? 0 : 0);
/** Placar da troca na carreira: o que cada lado já rendeu em campo mais o que ainda vale. */
export function placarDaTroca(s: GameState, t: TradeLogItem): { vd: number; vr: number } {
  if (t.fim) return t.fim;
  const contado = s.balancoTrocas?.ano === s.settings.temporada;   // a temporada já entrou na produção
  const lado = (l: ItemTroca[], prod: number) => l.reduce((a, i) => {
    if (i.pick && !s.destinoEscolhas?.[i.pick]) return a + (i.v ?? pickValue(+i.pick.split('-')[1]));
    const p = quemE(s, i); if (!p) return a + (i.playerId || i.pick ? 0 : i.v ?? 0);
    return a + playerValue(p) * (p.teamId ? 1 : 0.3) + (contado ? 0 : rendeu(p, jogosNoAno(s, t, i, p)));
  }, prod);
  return { vd: lado(t.itens!.deu, t.prod?.deu ?? 0), vr: lado(t.itens!.recebeu, t.prod?.recebeu ?? 0) };
}
/** Fim de temporada: soma a produção do ano e, na quarta, fecha o placar. */
function somarProducao(s: GameState) {
  for (const t of s.tradeLog) {
    if (!t.aceita || !t.itens || t.fim || anoQueConta(t) > s.settings.temporada) continue;
    const pr = (t.prod ??= { deu: 0, recebeu: 0, anos: 0 });
    for (const k of ['deu', 'recebeu'] as const) for (const i of t.itens[k]) { const p = quemE(s, i); if (p) pr[k] += rendeu(p, jogosNoAno(s, t, i, p)); }
    pr.anos++;
  }
}
const fecharPlacares = (s: GameState) => { for (const t of s.tradeLog) if (t.itens && !t.fim && (t.prod?.anos ?? 0) >= ANOS_PLACAR) t.fim = placarDaTroca(s, t); };

export type Vencedor = 'voce' | 'eles' | 'empate';
export interface TrocaCarreira { t: TradeLogItem; vd: number; vr: number; saldo: number; venceu: Vencedor; final: boolean }
/** Todas as suas trocas fechadas, da maior para a menor. */
export function trocasDaCarreira(s: GameState): TrocaCarreira[] {
  return s.tradeLog.filter(t => t.aceita && t.itens).map(t => {
    const { vd, vr } = placarDaTroca(s, t), r = (vr - vd) / Math.max(1, vd, vr);
    return { t, vd: Math.round(vd), vr: Math.round(vr), saldo: Math.round(vr - vd), venceu: (r >= 0.12 ? 'voce' : r <= -0.12 ? 'eles' : 'empate') as Vencedor, final: !!t.fim };
  }).sort((a, b) => Math.max(b.vd, b.vr) - Math.max(a.vd, a.vr));
}

/** Roda antes de o elenco envelhecer, para a nota sair pela temporada que acabou. */
export function fecharBalanco(s: GameState) {
  const b = avaliarTrocas(s); somarProducao(s); s.balancoTrocas = { ano: s.settings.temporada, ...b }; fecharPlacares(s);
  if (!b.lista.length) return;
  const linha = (t: TrocaAvaliada) => `${t.nota}: recebeu ${t.recebeu.join(', ')} por ${t.deu.join(', ')}. ${t.motivo[0].toUpperCase()}${t.motivo.slice(1)}.`;
  notify(s, { category: 'trade', priority: 'normal', sender: 'Diretor de futebol', senderIcon: '📋', subject: `Suas trocas de ${s.settings.temporada}: nota ${b.nota}`,
    body: b.lista.map(linha).join('\n'), availableActions: [{ id: 'goto-retro', label: 'Ver a retrospectiva', kind: 'goto', screen: 'retrospectiva' }] });
}
