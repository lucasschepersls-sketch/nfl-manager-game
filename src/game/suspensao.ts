/**
 * Suspensões da liga: lance violento tira de 1 jogo; doping e conduta, de 2 a 6.
 * Jogadores reais só são punidos por lance de jogo: doping e conduta ficam para quem nasceu no jogo.
 */
import type { GameState, Player, Pos } from './types';
import { notify, publishNews } from './messaging';
import { playersOf, teamById } from './season';
import { personalidade } from './personalidade';
import { addEvento } from './eventos';
import type { Rng } from './rng';

export interface Suspensao { jogos: number; motivo: MotivoSusp; /** recorreu: joga até a decisão */ recurso?: boolean }
export type MotivoSusp = 'violento' | 'doping' | 'conduta';
export const MOTIVO: Record<MotivoSusp, string> = { violento: 'lance violento', doping: 'violar a política antidoping', conduta: 'violar a política de conduta' };
const CHANCE = { violento: 0.55, fora: 0.12 }, CHANCE_RECURSO = 0.35;
const PESO: Partial<Record<Pos, number>> = { S: 5, LB: 5, CB: 4, DL: 4, OL: 1.5, WR: 1, TE: 1, RB: 1 };
const n = (k: number) => `${k} ${k === 1 ? 'jogo' : 'jogos'}`;
/** Fora do próximo jogo oficial. Quem recorreu joga até a decisão. */
export const suspenso = (p: Pick<Player, 'suspenso'>) => !!p.suspenso && !p.suspenso.recurso;

/** Só pune quem tem reserva saudável: ninguém fica sem jogador na posição. */
const temReserva = (s: GameState, p: Player) => playersOf(s, p.teamId!).filter(x => x.pos === p.pos && x.id !== p.id && !x.lesao && !x.holdout && !x.suspenso && x.status !== 'PS' && x.status !== 'IR').length > 0;

export function suspender(s: GameState, p: Player, motivo: MotivoSusp, jogos: number) {
  p.suspenso = { jogos, motivo }; const t = teamById(s, p.teamId!), txt = `${p.nome} (${p.pos}, ${t.sigla}) pega ${n(jogos)} de suspensão por ${MOTIVO[motivo]}.`;
  addEvento(p, s.settings.temporada, `Suspenso por ${n(jogos)}: ${MOTIVO[motivo]}`);
  const meu = p.teamId === s.userTeam; if (meu || p.ovr >= 78) publishNews(s, 'SUSPENSÃO', txt, { teamIds: [t.id], playerIds: [p.id] });
  if (meu) notify(s, { category: 'front_office', priority: 'urgent', sender: 'Escritório da Liga', senderIcon: '⚖️', subject: `${p.nome} está suspenso por ${n(jogos)}`,
    body: `${txt}\n\n• Aceitar: cumpre já, a partir do próximo jogo.\n• Recorrer: joga esta semana, e a decisão sai na próxima. Há ${Math.round(CHANCE_RECURSO * 100)}% de chance de ${jogos === 1 ? 'a punição cair' : `baixar para ${n(Math.ceil(jogos / 2))}`}. Se o recurso for negado, cumpre tudo depois, e o time perde 2 de moral.\n\nSem resposta, ele cumpre já.`,
    dataPayload: { suspensao: p.id }, availableActions: [{ id: `su_sim_${p.id}`, label: 'Recorrer', kind: 'camp' }, { id: `su_nao_${p.id}`, label: 'Aceitar', kind: 'camp' }] });
}
const fecharAviso = (s: GameState, id: string, txt: string) => { const m = s.messages.find(x => x.dataPayload?.suspensao === id && x.availableActions?.length); if (m) { m.availableActions = undefined; m.isRead = true; m.body += `\n\n${txt}`; } };

export function responderSuspensao(s: GameState, acao: string): { ok: boolean; msg: string } {
  const [, op, id] = /^su_(sim|nao)_(.+)$/.exec(acao) ?? [], p = playersOf(s, s.userTeam).find(x => x.id === id);
  if (!p?.suspenso || p.suspenso.recurso || !s.messages.some(m => m.dataPayload?.suspensao === id && m.availableActions?.length)) return { ok: false, msg: 'Esse caso já se encerrou.' };
  if (op === 'sim') p.suspenso.recurso = true;
  const txt = op === 'sim' ? `Recurso enviado: ${p.nome} joga nesta semana e espera a decisão.` : `${p.nome} começa a cumprir ${n(p.suspenso.jogos)}.`;
  fecharAviso(s, p.id, txt); return { ok: true, msg: txt };
}

/** Depois dos jogos: cada partida do time desconta uma. Folga não conta. */
export function cumprirSuspensoes(s: GameState, times: Set<string>) {
  for (const p of s.players) {
    if (!suspenso(p) || !p.teamId || !times.has(p.teamId)) continue;
    if (p.teamId === s.userTeam) fecharAviso(s, p.id, 'Sem recurso: já cumpriu o primeiro jogo.');
    if (--p.suspenso!.jogos <= 0) p.suspenso = undefined;
  }
}

/** Começo da semana: julga os recursos e, na temporada regular, sorteia novas punições. */
export function semanaDeSuspensoes(s: GameState, rng: Rng) {
  for (const p of s.players) {
    if (!p.suspenso?.recurso) continue;
    p.suspenso.recurso = undefined; const ganhou = rng.chance(CHANCE_RECURSO), de = p.suspenso.jogos, fica = ganhou ? (de === 1 ? 0 : Math.ceil(de / 2)) : de;
    if (fica) p.suspenso.jogos = fica; else p.suspenso = undefined;
    if (p.teamId !== s.userTeam) continue;
    const t = teamById(s, p.teamId); if (!ganhou) t.moral = Math.max(0, t.moral - 2);
    const txt = !ganhou ? `Recurso negado: ${p.nome} cumpre ${n(de)} a partir desta semana.` : fica ? `Recurso aceito: a suspensão de ${p.nome} cai para ${n(fica)}.` : `Recurso aceito: a suspensão de ${p.nome} foi anulada.`;
    publishNews(s, 'SUSPENSÃO', txt, { teamIds: [t.id], playerIds: [p.id] });
    notify(s, { category: 'front_office', priority: 'normal', sender: 'Escritório da Liga', senderIcon: '⚖️', subject: `Recurso ${ganhou ? 'aceito' : 'negado'}: ${p.nome}`, body: txt });
  }
  if (s.settings.fase !== 'REG') return;
  const sorteia = (l: { p: Player; v: number }[]) => { let r = rng.f(0, l.reduce((a, x) => a + x.v, 0)); for (const x of l) if ((r -= x.v) <= 0) return x.p; return l[l.length - 1]?.p; };
  const aptos = s.players.filter(p => p.teamId && !p.suspenso && !p.lesao && !p.holdout && p.status !== 'PS' && p.status !== 'IR');
  if (rng.chance(CHANCE.violento)) {
    const p = sorteia(aptos.filter(x => x.status === 'TIT' && PESO[x.pos]).map(x => ({ p: x, v: PESO[x.pos]! * (personalidade(x) === 'explosivo' ? 2 : 1) }))); if (p && temReserva(s, p)) suspender(s, p, 'violento', 1);
  }
  if (rng.chance(CHANCE.fora)) {
    const p = sorteia(aptos.filter(x => x.id.startsWith('d') && !x.suspenso && PESO[x.pos]).map(x => ({ p: x, v: x.ficha === 'fora' ? 5 : personalidade(x) === 'explosivo' ? 2 : 1 })));
    if (p && temReserva(s, p)) { const doping = rng.chance(0.6); suspender(s, p, doping ? 'doping' : 'conduta', doping ? (rng.chance(0.5) ? 2 : 6) : rng.int(2, 4)); }
  }
}
