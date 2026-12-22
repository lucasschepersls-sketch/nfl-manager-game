/** Visitas pré-draft: o prospecto passa um dia no CT e você mede o encaixe no esquema e no vestiário. */
import type { AttrKey, GameState, Player } from './types';
import { clamp } from './rng';
import { OVR_WEIGHTS } from './data';
import { styleOf } from './coordinators';
import { personalidade, PERSONALIDADE_INFO } from './personalidade';
import { capitaes } from './capitaes';
import { FICHA_INFO } from './ficha';

export const MAX_VISITAS = 6;
export interface Encaixe { esquema: number; vestiario: number; nota: number }
export const visitasRestantes = (s: GameState) => Math.max(0, MAX_VISITAS - (s.visitasDraft ?? 0));

/** O que cada estilo de coordenador pede do jogador. */
const PEDE: Record<string, AttrKey[]> = {
  agressivo: ['passe', 'recepcao', 'velocidade'], conservador: ['corrida', 'bloqueio'],
  blitz: ['tackle', 'resistencia'], cobertura: ['recepcao', 'velocidade'],
};
export function encaixeNoTime(s: GameState, p: Player): Encaixe {
  const of = ['QB', 'RB', 'WR', 'TE', 'OL'].includes(p.pos), staff = s.staff.filter(x => x.teamId === s.userTeam);
  const estilo = p.pos === 'K' || p.pos === 'P' ? 'equilibrado' : styleOf(staff, of ? 'Coordenador Ofensivo' : 'Coordenador Defensivo');
  const ks = (PEDE[estilo] ?? []).filter(k => OVR_WEIGHTS[p.pos].some(([x]) => x === k));
  const dif = ks.length ? ks.reduce((a, k) => a + p.attrs[k], 0) / ks.length - p.ovr : 0;
  const esquema = Math.round(clamp(58 + dif * 4, 10, 95));
  const t = personalidade(p), lideres = capitaes(s).filter(c => personalidade(c) === 'lider').length;
  const vestiario = clamp({ lider: 85, equilibrado: 65, reservado: 60, mercenario: 45, explosivo: 28 }[t] - (p.ficha === 'fora' ? 18 : 0) + (t === 'explosivo' || p.ficha === 'fora' ? lideres * 10 : 0), 5, 95);
  return { esquema, vestiario, nota: Math.round((esquema + vestiario) / 2) };
}
export const rotuloNota = (n: number) => n >= 65 ? { txt: 'bom', cor: 'text-grass' } : n < 45 ? { txt: 'ruim', cor: 'text-blood' } : { txt: 'médio', cor: 'text-dim' };

export function visitarProspecto(s: GameState, pid: string): { ok: boolean; msg: string } {
  const p = s.draftClass.find(x => x.id === pid);
  if (!p?.scout) return { ok: false, msg: 'Prospecto não está mais disponível.' };
  if (!p.scout.combine) return { ok: false, msg: 'As visitas abrem depois do combine, quando a free agency começa.' };
  if (p.scout.visita) return { ok: false, msg: `${p.nome} já visitou o CT.` };
  if (!visitasRestantes(s)) return { ok: false, msg: `Você já usou as ${MAX_VISITAS} visitas deste ciclo.` };
  s.visitasDraft = (s.visitasDraft ?? 0) + 1;
  const e = encaixeNoTime(s, p);
  p.scout.visita = e; p.scout.entrevista = true;
  return { ok: true, msg: `${p.nome} no CT: esquema ${e.esquema}, vestiário ${e.vestiario} (encaixe ${rotuloNota(e.nota).txt}). ${PERSONALIDADE_INFO[personalidade(p)].label}${p.ficha ? `, ${FICHA_INFO[p.ficha].label.toLowerCase()}` : ''}. Restam ${visitasRestantes(s)} visita(s).` };
}

/** Escolhido por você: o encaixe vira moral de chegada e ritmo de evolução. */
export function aplicarEncaixe(s: GameState, p: Player) {
  p.encaixe = encaixeNoTime(s, p).nota;
  p.moral = clamp(p.moral + Math.round((p.encaixe - 55) / 5), 25, 95);
}
/** Evolução nos treinos nas 2 primeiras temporadas: de −15% a +15%. */
export const bonusEncaixe = (s: GameState, p: Player) => p.encaixe != null && p.draft?.teamId === p.teamId && s.settings.temporada - p.draft!.ano <= 2 ? 1 + clamp((p.encaixe - 55) / 40, -1, 1) * 0.15 : 1;
