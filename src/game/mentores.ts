/** Mentores: um veterano da mesma posição acelera a evolução de um jovem. */
import type { GameState, Player } from './types';
import { clamp } from './rng';
import { anotarMoral } from './termometro';
import { ehCapitao } from './capitaes';
import { personalidade } from './personalidade';

export const MAX_MENTORIAS = 2;
export const MORAL_MENTOR = 50;
export interface Mentoria { mentor: string; pupilo: string }

const doTime = (s: GameState, id: string) => s.players.find(p => p.id === id && p.teamId === s.userTeam && p.status !== 'PS');
/** Líder ou capitão ensina mais. */
const forca = (s: GameState, m: Player) => (personalidade(m) === 'lider' || ehCapitao(s, m) ? 0.4 : 0.2);

export const podeSerPupilo = (p: Player) => p.idade <= 24 && p.pot > p.ovr && p.status !== 'PS';
/** 28+ anos, nota 72+ e acima do pupilo; explosivos e mercenários não topam. */
export function podeSerMentor(m: Player, pupilo: Player): boolean {
  const t = personalidade(m);
  return m.id !== pupilo.id && m.teamId === pupilo.teamId && m.pos === pupilo.pos && m.idade >= 28 && m.ovr >= 72 && m.ovr >= pupilo.ovr
    && m.status !== 'PS' && !m.holdout && !m.holdin && t !== 'explosivo' && t !== 'mercenario';
}

export function mentorias(s: GameState): { mentor: Player; pupilo: Player; bonus: number; ativa: boolean }[] {
  return (s.mentorias ?? []).flatMap(x => {
    const mentor = doTime(s, x.mentor), pupilo = doTime(s, x.pupilo);
    if (!mentor || !pupilo) return [];
    return [{ mentor, pupilo, bonus: forca(s, mentor), ativa: mentor.moral >= MORAL_MENTOR && !mentor.holdout && !mentor.holdin && pupilo.pot > pupilo.ovr }];
  });
}
/** Multiplicador da evolução semanal dos pupilos (só os que têm mentor ativo aparecem). */
export const bonusMentoria = (s: GameState): Map<string, number> => new Map(mentorias(s).filter(x => x.ativa).map(x => [x.pupilo.id, 1 + x.bonus]));

/** Pares possíveis, do que mais rende para o que menos rende. */
export function paresPossiveis(s: GameState): { mentor: Player; pupilo: Player; bonus: number }[] {
  const usados = new Set(mentorias(s).flatMap(x => [x.mentor.id, x.pupilo.id]));
  const meus = s.players.filter(p => p.teamId === s.userTeam && !usados.has(p.id));
  return meus.filter(podeSerPupilo).flatMap(pupilo => meus.filter(m => podeSerMentor(m, pupilo)).map(mentor => ({ mentor, pupilo, bonus: forca(s, mentor) })))
    .sort((a, b) => b.bonus * (b.pupilo.pot - b.pupilo.ovr) - a.bonus * (a.pupilo.pot - a.pupilo.ovr) || b.mentor.ovr - a.mentor.ovr);
}

export function definirMentoria(s: GameState, mentorId: string, pupiloId: string, criar: boolean): { ok: boolean; msg: string } {
  s.mentorias = mentorias(s).map(x => ({ mentor: x.mentor.id, pupilo: x.pupilo.id }));
  if (!criar) {
    const n = s.mentorias.length;
    s.mentorias = s.mentorias.filter(x => !(x.mentor === mentorId && x.pupilo === pupiloId));
    return n === s.mentorias.length ? { ok: false, msg: 'Essa mentoria já acabou.' } : { ok: true, msg: 'Mentoria encerrada.' };
  }
  const m = doTime(s, mentorId), p = doTime(s, pupiloId);
  if (!m || !p || !podeSerPupilo(p) || !podeSerMentor(m, p)) return { ok: false, msg: 'Essa dupla não funciona como mentoria.' };
  if (s.mentorias.length >= MAX_MENTORIAS) return { ok: false, msg: `O limite é de ${MAX_MENTORIAS} mentorias.` };
  if (s.mentorias.some(x => [x.mentor, x.pupilo].some(id => id === m.id || id === p.id))) return { ok: false, msg: 'Um dos dois já está em outra mentoria.' };
  s.mentorias.push({ mentor: m.id, pupilo: p.id });
  if (!s.jaMentor?.includes(m.id)) (s.jaMentor ??= []).push(m.id);
  // o ganho de moral vale uma vez por temporada para cada um: refazer a dupla não rende de novo
  const txt = 'começou uma mentoria';
  const ja = (id: string) => (s.moralEventos ?? []).some(e => e.pid === id && e.ano === s.settings.temporada && e.txt === txt);
  for (const x of [m, p]) if (!ja(x.id)) { x.moral = clamp(x.moral + 2, 25, 95); anotarMoral(s, x, 2, txt); }
  return { ok: true, msg: `${m.nome} adota ${p.nome}: evolução nos treinos +${Math.round(forca(s, m) * 100)}%.` };
}

/** Pré-temporada: some quem saiu, quem já chegou ao potencial e quem passou da idade. */
export function revisarMentorias(s: GameState) {
  s.mentorias = mentorias(s).filter(x => podeSerPupilo(x.pupilo)).map(x => ({ mentor: x.mentor.id, pupilo: x.pupilo.id }));
}
