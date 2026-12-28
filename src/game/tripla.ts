/**
 * Troca com três times: você entrega um jogador a um terceiro time, que paga ao dono do seu alvo.
 * Serve quando o dono não quer o que você tem, mas outro time quer.
 */
import { cediveis, prioridades } from './alvos';
import { modoDoTime } from './aitrades';
import { reagirTroca } from './reacoes';
import { addEvento } from './eventos';
import { addChurn } from './franchise';
import { itensDaTroca } from './balanco';
import { aoSairDoTime } from './pedidoTroca';
import { publishNews, sendTradeMessage } from './messaging';
import { Rng, clamp } from './rng';
import { capHitOf, capUsed, playersOf, teamById } from './season';
import { computeStandings } from './tiebreakers';
import { assetValueFor, chanceFirme, combinacoes, escolhasDe, escolhasFechadas, freshPickOwners, nomeAsset, pickCell, ROSTER_MIN_ACTIVE, semanaDaTroca } from './trades';
import { TITULARES_POS } from './valor';
import type { GameState, Player, Pos, TradeAsset } from './types';

/** Você manda `meu` ao `terceiro`; ele manda `paga` ao `dono`; o dono manda `alvo` a você. */
export interface Tripla { meu: string; terceiro: string; paga: TradeAsset[]; dono: string; alvo: string }
const jog = (id: string): TradeAsset[] => [{ kind: 'player', playerId: id }];
const chave = (t: Tripla) => [t.meu, t.terceiro, t.dono, t.alvo, ...t.paga.map(a => a.playerId ?? `${a.futuro ? 'f' : ''}${a.round}.${a.slot}`)].join('|');

/** Os dois precisam dizer sim: a chance é o produto das duas. */
export function chanceTripla(s: GameState, t: Tripla): number {
  const a = chanceFirme(s, { from: s.userTeam, to: t.terceiro, give: jog(t.meu), get: t.paga }), b = chanceFirme(s, { from: s.userTeam, to: t.dono, give: t.paga, get: jog(t.alvo) });
  return Math.round(a * b / 100);
}

export function validarTripla(s: GameState, t: Tripla): string | null {
  if (s.settings.fase === 'PO') return 'Trocas fechadas durante os playoffs.';
  if (new Set([s.userTeam, t.terceiro, t.dono]).size < 3) return 'A troca precisa de três times diferentes.';
  const meu = s.players.find(p => p.id === t.meu), alvo = s.players.find(p => p.id === t.alvo), pagos = t.paga.filter(a => a.kind === 'player').map(a => s.players.find(p => p.id === a.playerId));
  if (meu?.teamId !== s.userTeam || alvo?.teamId !== t.dono || !t.paga.length || pagos.some(p => p?.teamId !== t.terceiro)) return 'Alguém desta troca já mudou de time.';
  for (const a of t.paga) if (a.kind === 'pick') { const c = pickCell(s, a); if (escolhasFechadas(s)) return 'O prazo passou: só dá para trocar jogador por jogador.'; if (c?.owner !== t.terceiro || c.consumed) return 'Uma das escolhas já foi negociada.'; }
  const sal = pagos.reduce((x, p) => x + capHitOf(p!), 0), hMeu = capHitOf(meu), hAlvo = capHitOf(alvo);
  for (const [id, entra, sai, nEntra, nSai] of [[s.userTeam, hAlvo, hMeu, 1, 1], [t.terceiro, hMeu, sal, 1, pagos.length], [t.dono, sal, hAlvo, pagos.length, 1]] as const) {
    if (entra > sai && capUsed(s, id) + entra - sai > s.settings.cap) return `${teamById(s, id).sigla} não tem espaço no cap.`;
    if (s.settings.fase !== 'OFF' && nSai > nEntra && playersOf(s, id).filter(p => p.status !== 'PS' && p.status !== 'IR').length + nEntra - nSai < ROSTER_MIN_ACTIVE) return `${teamById(s, id).sigla} ficaria com menos de ${ROSTER_MIN_ACTIVE} jogadores.`;
  }
  return null;
}

export interface AlvoTriplo extends Tripla { p: Player; m: Player; chance: number; vende: boolean }
/** Trocas com um terceiro time que cobrem suas carências, só quando a troca direta não sairia. */
export function alvosTriplos(s: GameState, n = 3): { motivo: string; grupos: { pos: Pos; motivo: string; alvos: AlvoTriplo[] }[] } {
  if (s.settings.fase === 'PO') return { motivo: 'Trocas fechadas durante os playoffs.', grupos: [] };
  const fechadas = escolhasFechadas(s), tab = computeStandings(s), quando = semanaDaTroca(s), recusadas = new Set((s.recusasTroca ?? []).filter(r => r.quando === quando && r.to === 'tripla').map(r => r.quer));
  const modo = new Map(s.teams.map(t => [t.id, modoDoTime(s, t.id, tab)])), ativos = new Map(s.teams.map(t => [t.id, playersOf(s, t.id).filter(p => p.status !== 'PS' && p.status !== 'IR').sort((a, b) => b.ovr - a.ovr)]));
  const livre = (p: Player) => !p.lesao && !p.holdout && !p.tag, memo = new Map<string, number>(), val = (id: string, a: TradeAsset) => { if (a.kind === 'pick') return assetValueFor(s, id, a); const k = `${id}|${a.playerId}`; let v = memo.get(k); if (v === undefined) memo.set(k, v = assetValueFor(s, id, a)); return v; };
  const diretas = new Map<string, number>(), direta = (m: Player, p: Player) => { const k = `${m.id}|${p.id}`; let v = diretas.get(k); if (v === undefined) diretas.set(k, v = chanceFirme(s, { from: s.userTeam, to: p.teamId!, give: jog(m.id), get: jog(p.id) })); return v; };
  // quem quer cada reserva seu, e o que esse time pode pôr na mesa
  const meus = cediveis(s).slice(0, 8), mesa = s.teams.filter(t => t.id !== s.userTeam).flatMap(t => {
    const quer = meus.filter(m => (ativos.get(t.id)!.filter(x => x.pos === m.pos)[TITULARES_POS[m.pos] - 1]?.ovr ?? 0) < m.ovr && !(m.idade >= 29 && modo.get(t.id) === 'rebuild')).map(m => ({ m, vale: val(t.id, jog(m.id)[0]) }));
    return quer.length ? [{ id: t.id, quer, itens: fechadas ? ativos.get(t.id)!.filter(x => livre(x) && x.pos !== 'K' && x.pos !== 'P').slice(4, 24).map(x => ({ l: jog(x.id), v: val(t.id, jog(x.id)[0]) })) : combinacoes(escolhasDe(s, t.id), a => val(t.id, a)) }] : [];
  });
  if (!mesa.length) return { motivo: 'Nenhum time precisa dos seus reservas agora.', grupos: [] };
  const grupos = prioridades(s).map(c => {
    const naPos = ativos.get(s.userTeam)!.filter(p => p.pos === c.pos), piso = Math.max(68, (naPos[TITULARES_POS[c.pos] - 1]?.ovr ?? 0) + 2), alvos: AlvoTriplo[] = [];
    const cand = s.players.filter(p => p.pos === c.pos && p.teamId && p.teamId !== s.userTeam && p.status !== 'PS' && p.status !== 'IR' && livre(p) && p.ovr >= piso)
      .map(p => ({ p, preco: val(p.teamId!, jog(p.id)[0]) })).sort((a, b) => (b.p.ovr - piso) * 6 - b.preco * 0.7 - ((a.p.ovr - piso) * 6 - a.preco * 0.7)).slice(0, 14);
    for (const { p, preco } of cand) {
      let melhor: AlvoTriplo | null = null;
      for (const t of mesa) {
        if (t.id === p.teamId) continue;
        for (const { m, vale } of t.quer) {
          if (vale < preco * 0.9 || val(p.teamId!, jog(m.id)[0]) >= preco * 0.98) continue;   // o dono aceitaria direto: não precisa de três
          const op = fechadas ? t.itens.filter(o => o.v <= vale * 1.05 && val(p.teamId!, o.l[0]) >= preco * 0.98).slice(0, 3) : t.itens.filter(o => o.v >= preco && o.v <= vale * 1.05).slice(0, 2);
          for (const o of op) {
            const x: Tripla = { meu: m.id, terceiro: t.id, paga: o.l, dono: p.teamId!, alvo: p.id }, chance = chanceTripla(s, x);
            if (chance < 40 || (melhor && chance <= melhor.chance) || recusadas.has(chave(x)) || validarTripla(s, x) || direta(m, p) >= 62) continue;   // a direta já sairia: três times só complicam
            melhor = { ...x, p, m, chance, vende: modo.get(p.teamId!) === 'rebuild' };
          }
        }
      }
      if (melhor) alvos.push(melhor);
      if (alvos.length >= n) break;
    }
    return { ...c, alvos };
  }).filter(g => g.alvos.length);
  return { motivo: grupos.length ? '' : 'Nenhum trio de times fecha uma troca para suas carências agora.', grupos };
}

export function proporTripla(s: GameState, t: Tripla, rng: Rng): { ok: boolean; aceita: boolean; msg: string } {
  const erro = validarTripla(s, t); if (erro) return { ok: false, aceita: false, msg: erro };
  const quando = semanaDaTroca(s), quer = chave(t), C = teamById(s, t.terceiro), B = teamById(s, t.dono), eu = teamById(s, s.userTeam);
  s.recusasTroca = (s.recusasTroca ?? []).filter(r => r.quando === quando);
  if (s.recusasTroca.some(r => r.to === 'tripla' && r.quer === quer)) return { ok: false, aceita: false, msg: 'Essa troca já foi recusada nesta semana.' };
  const chance = chanceTripla(s, t), meu = s.players.find(p => p.id === t.meu)!, alvo = s.players.find(p => p.id === t.alvo)!, paga = t.paga.map(a => nomeAsset(s, a)).join(' e ');
  const log = (aceita: boolean) => s.tradeLog.unshift({ id: Date.now() + Math.floor(rng.next() * 999), temporada: s.settings.temporada, semana: s.settings.semana, fase: s.settings.fase, a: eu.id, b: B.id, c: C.id,
    aGives: `${meu.nome} (${meu.pos}) a ${C.sigla}`, bGives: `${alvo.nome} (${alvo.pos}) a ${eu.sigla}`, cGives: `${paga} a ${B.sigla}`, aceita, ...(aceita ? { itens: { deu: itensDaTroca(s, jog(t.meu)), recebeu: itensDaTroca(s, jog(t.alvo)) } } : {}) });
  if (!rng.chance(chance / 100)) {
    log(false); s.recusasTroca.push({ quando, to: 'tripla', quer, chance });
    const a = chanceFirme(s, { from: eu.id, to: C.id, give: jog(t.meu), get: t.paga }), b = chanceFirme(s, { from: eu.id, to: B.id, give: t.paga, get: jog(t.alvo) });
    return { ok: true, aceita: false, msg: `${a < b ? C.sigla : B.sigla} saiu da mesa e a troca de três times caiu.` };
  }
  log(true); s.contraTroca = undefined;
  aoSairDoTime(s, meu, C.id);
  const vai = (p: Player, para: string, moral: number) => { addEvento(p, s.settings.temporada, `Trocado de ${teamById(s, p.teamId!).sigla} para ${teamById(s, para).sigla}, em troca de três times`); p.teamId = para; p.status = 'RES'; p.anosNoTime = 0; p.moral = clamp(p.moral + moral, 30, 95); };
  vai(meu, C.id, -4); vai(alvo, eu.id, 4);
  if (t.paga.some(a => a.futuro)) s.pickOwnersFuturo ??= freshPickOwners(s);
  for (const a of t.paga) if (a.kind === 'player') vai(s.players.find(p => p.id === a.playerId)!, B.id, 0); else { const c = pickCell(s, a)!; if (!c.from) c.from = c.owner; c.owner = B.id; }
  for (const x of [eu, B, C]) addChurn(s, x.id, 10);
  const txt = `Troca de três times: ${eu.sigla} recebe ${alvo.nome} (${alvo.pos}) de ${B.sigla}, ${C.sigla} recebe ${meu.nome} (${meu.pos}) e ${B.sigla} recebe ${paga}.`;
  publishNews(s, 'TRADE', txt, { teamIds: [eu.id, B.id, C.id] });
  sendTradeMessage(s, `${B.sigla} e ${C.sigla}`, `${meu.nome} (${meu.pos})`, `${alvo.nome} (${alvo.pos})`);
  reagirTroca(s, s.tradeLog[0].itens!);
  return { ok: true, aceita: true, msg: `TROCA FECHADA! ${alvo.nome} chega de ${B.sigla} e ${meu.nome} vai para ${C.sigla}.` };
}
