/** Promessa ao dono: quem chega ao clube (ou ganha um dono novo) escolhe uma meta e um prazo. Cumprir rende; falhar custa. */
import { donoDe } from './donos';
import { mexerHumor } from './dono';
import { anotarMarco } from './linhaTempo';
import { notify } from './messaging';
import { metaCumprida } from './ownership';
import { clamp } from './rng';
import { fmtM, teamById, teamStrength } from './season';
import type { GameState } from './types';

export type AlvoPromessa = 'make_playoffs' | 'win_division' | 'reach_super_bowl' | 'win_super_bowl';
export interface PromessaDono { teamId: string; dono: string; alvo: AlvoPromessa; desde: number; /** última temporada em que ainda vale */ ate: number; premio: number; status: 'ativa' | 'cumprida' | 'quebrada' | 'recusada' | 'encerrada'; fim?: number }
export const ALVO_TXT: Record<AlvoPromessa, string> = { make_playoffs: 'Chegar aos playoffs', win_division: 'Ganhar a divisão', reach_super_bowl: 'Chegar ao Super Bowl', win_super_bowl: 'Ganhar o Super Bowl' };
export const ALVOS = Object.keys(ALVO_TXT) as AlvoPromessa[];
/** Tolerância na nota de demissão: enquanto o prazo corre e no ano seguinte a uma promessa quebrada. */
export const FOLGA_ATIVA = 2, FOLGA_QUEBRADA = -4;
const FATOR: Record<AlvoPromessa, number> = { make_playoffs: 1, win_division: 0.55, reach_super_bowl: 0.2, win_super_bowl: 0.1 };

/** Quanto o dono acredita nisso: quanto menos provável, maior o prêmio. */
export function premioDaPromessa(s: GameState, alvo: AlvoPromessa, anos: number): number {
  const lugar = s.teams.filter(t => teamStrength(s, t.id) > teamStrength(s, s.userTeam)).length + 1;
  const ano = clamp(0.86 - (lugar - 1) * 0.027, 0.1, 0.86) * FATOR[alvo];
  return Math.max(3, Math.round((1 - ano) ** anos * 40));
}
const donoAtual = (s: GameState) => donoDe(s, teamById(s, s.userTeam)).nome;
const daqui = (s: GameState) => (s.promessaDono?.teamId === s.userTeam && s.promessaDono.dono === donoAtual(s) ? s.promessaDono : undefined);
/** Só na pré-temporada da chegada: primeiro ano no clube ou primeiro ano do dono. */
export function podePrometer(s: GameState): boolean {
  if (s.settings.fase !== 'PRE' || s.coachFired || daqui(s)) return false;
  const chegou = !(s.retros ?? []).some(r => r.teamId === s.userTeam) && !(s.notasAno ?? []).some(r => r.teamId === s.userTeam);
  return chegou || s.donos?.[s.userTeam]?.desde === s.settings.temporada;
}
export const promessaAtiva = (s: GameState) => { const p = daqui(s); return p?.status === 'ativa' ? p : undefined; };
export function folgaDaPromessa(s: GameState): number {
  const p = daqui(s); return p?.status === 'ativa' ? FOLGA_ATIVA : p?.status === 'quebrada' && p.fim! + 1 >= s.settings.temporada ? FOLGA_QUEBRADA : 0;
}

export function prometer(s: GameState, alvo: AlvoPromessa | null, anos = 1): { ok: boolean; msg: string } {
  if (!podePrometer(s)) return { ok: false, msg: 'A hora de prometer já passou.' };
  const ano = s.settings.temporada, dono = donoAtual(s);
  if (!alvo) { s.promessaDono = { teamId: s.userTeam, dono, alvo: 'make_playoffs', desde: ano, ate: ano, premio: 0, status: 'recusada' }; return { ok: true, msg: 'Sem promessa: vale só a meta de cada ano.' }; }
  const ate = ano + clamp(anos, 1, 3) - 1, premio = premioDaPromessa(s, alvo, ate - ano + 1);
  s.promessaDono = { teamId: s.userTeam, dono, alvo, desde: ano, ate, premio, status: 'ativa' };
  return { ok: true, msg: `Promessa feita a ${dono}: ${ALVO_TXT[alvo].toLowerCase()} até ${ate}.` };
}

/** Fim de temporada, antes da decisão sobre o cargo. */
export function julgarPromessa(s: GameState) {
  const p = s.promessaDono; if (p?.status !== 'ativa') return;
  const ano = s.settings.temporada;
  if (p.teamId !== s.userTeam || p.dono !== donoAtual(s) || s.coachFired) { p.status = 'encerrada'; p.fim = ano; return; }
  const ok = metaCumprida(s, s.userTeam, p.alvo, ano);
  if (!ok && ano < p.ate) return;
  const t = teamById(s, s.userTeam); p.status = ok ? 'cumprida' : 'quebrada'; p.fim = ano;
  if (ok) t.dinheiro = Math.round((t.dinheiro + p.premio) * 10) / 10;
  t.reputacao = clamp(t.reputacao + (ok ? 3 : -3), 0, 100);
  mexerHumor(s, ok ? 4 : -5, ok ? 'promessa da chegada cumprida' : 'promessa da chegada quebrada');
  anotarMarco(s, 'dono', t.id, `Promessa a ${p.dono} ${ok ? 'cumprida' : 'quebrada'}: ${ALVO_TXT[p.alvo].toLowerCase()} até ${p.ate}`);
  notify(s, { category: 'front_office', priority: ok ? 'normal' : 'urgent', sender: p.dono, senderIcon: '👔', subject: ok ? 'Você cumpriu o que prometeu' : 'Você não cumpriu o que prometeu',
    body: `A promessa era ${ALVO_TXT[p.alvo].toLowerCase()} até ${p.ate}.\n\n${ok ? `O clube recebe ${fmtM(p.premio)} e a sua reputação sobe 3 pontos.` : 'O humor do dono cai, a sua reputação perde 3 pontos e a paciência fica menor na próxima temporada.'}` });
}
/** O time foi vendido: o novo dono não herda a conversa. */
export function encerrarPromessa(s: GameState) { if (s.promessaDono?.status === 'ativa') { s.promessaDono.status = 'encerrada'; s.promessaDono.fim = s.settings.temporada; } }
