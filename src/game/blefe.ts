/** Blefe no draft: vazar interesse num prospecto para os rivais correrem atrás dele. */
import type { GameState } from './types';
import { clamp, type Rng } from './rng';
import { publishNews } from './messaging';

export const MAX_BLEFES = 3;
/** Quanto o vazamento, se acreditado, pesa na escolha dos rivais. */
export const PESO_VAZADO = 6;
export const blefesRestantes = (s: GameState) => Math.max(0, MAX_BLEFES - (s.blefes?.length ?? 0));
/** Chance de a liga acreditar. Ajuda ter recebido, entrevistado ou estudado o prospecto; atrapalha vazar demais. */
export function chanceBlefe(s: GameState, pid: string): number {
  const c = s.draftClass.find(p => p.id === pid)?.scout;
  return Math.round(clamp((s.credibilidade ?? 60) + (c?.visita ? 20 : 0) + (c?.entrevista ? 5 : 0) + Math.min(3, c?.reports ?? 0) * 3 - (s.blefes?.length ?? 0) * 12, 10, 95));
}
export const podeVazar = (s: GameState) => s.settings.fase === 'OFF' && (s.offPhase === 2 || s.offPhase === 3) && !s.draftState?.done;

export function vazarInteresse(s: GameState, pid: string, rng: Rng): { ok: boolean; msg: string } {
  const p = s.draftClass.find(x => x.id === pid), t = s.teams.find(x => x.id === s.userTeam)!;
  if (!p?.scout) return { ok: false, msg: 'Prospecto não está mais disponível.' };
  if (!podeVazar(s)) return { ok: false, msg: 'Dá para vazar interesse da free agency até o fim do draft.' };
  if (s.blefes?.includes(pid)) return { ok: false, msg: `Seu interesse em ${p.nome} já vazou.` };
  if (!blefesRestantes(s)) return { ok: false, msg: `Você já vazou ${MAX_BLEFES} nomes neste ciclo.` };
  const ok = rng.chance(chanceBlefe(s, pid) / 100);
  (s.blefes ??= []).push(pid);
  if (ok) {
    p.scout.vazado = true;
    publishNews(s, 'RUMOR', `Fontes da liga: o ${t.sigla} está encantado com ${p.nome} (${p.pos}). Rivais já pensam em se antecipar.`, { teamIds: [t.id] });
    return { ok: true, msg: `A liga acreditou: rivais vão atrás de ${p.nome} mais cedo.` };
  }
  s.credibilidade = clamp((s.credibilidade ?? 60) - 10, 10, 95);
  t.reputacao = clamp(t.reputacao - 1, 0, 100);
  publishNews(s, 'RUMOR', `Ninguém caiu: GMs tratam como cortina de fumaça o suposto interesse do ${t.sigla} em ${p.nome}.`, { teamIds: [t.id] });
  return { ok: true, msg: 'Perceberam o blefe: nada muda no draft, reputação −1 e menos crédito no próximo.' };
}

/** Novo ciclo: quem vazou e escolheu mesmo ganha crédito; quem só blefou perde. */
export function acertarBlefes(s: GameState) {
  let c = s.credibilidade ?? 60;
  for (const id of s.blefes ?? []) c += s.players.find(p => p.id === id)?.draft?.teamId === s.userTeam ? 10 : -8;
  s.credibilidade = Math.round(clamp(c + (60 - c) * 0.3, 10, 95));   // o tempo devolve parte da confiança
  s.blefes = undefined;
}
