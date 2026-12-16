/** Estilo dos coordenadores: muda as chamadas automáticas e o perfil do time em campo. */
import type { GameState, Staff } from './types';

export type OcStyle = 'agressivo' | 'equilibrado' | 'conservador';
export type DcStyle = 'blitz' | 'equilibrado' | 'cobertura';
export type CoordStyle = OcStyle | DcStyle;

export const OC_STYLES: Record<OcStyle, { label: string; desc: string }> = {
  agressivo: { label: 'Agressivo', desc: 'Mais passes longos e mais 4ªs descidas tentadas. Mais pontos e mais turnovers.' },
  equilibrado: { label: 'Equilibrado', desc: 'Segue o plano de jogo sem exageros.' },
  conservador: { label: 'Conservador', desc: 'Corre mais, passe curto e chuta mais. Controla o relógio, rende menos pontos.' },
};
export const DC_STYLES: Record<DcStyle, { label: string; desc: string }> = {
  blitz: { label: 'Blitz', desc: 'Manda mais gente no QB: mais sacks, mas cede jogadas grandes.' },
  equilibrado: { label: 'Equilibrado', desc: 'Mistura pressão e cobertura.' },
  cobertura: { label: 'Cobertura', desc: 'Protege o fundo do campo: menos passes longos cedidos, menos sacks.' },
};

const hash = (t: string) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h ^ (h >>> 13)) >>> 0; };

export function styleOf(st: Staff[], role: 'Coordenador Ofensivo' | 'Coordenador Defensivo'): CoordStyle {
  const c = st.find(s => s.funcao === role);
  if (!c) return 'equilibrado';
  if (c.estilo) return c.estilo;
  const pool: CoordStyle[] = role === 'Coordenador Ofensivo' ? ['agressivo', 'equilibrado', 'conservador'] : ['blitz', 'equilibrado', 'cobertura'];
  return pool[hash(c.id + role) % 3];
}

export function setCoordStyle(s: GameState, role: 'Coordenador Ofensivo' | 'Coordenador Defensivo', estilo: CoordStyle) {
  const c = s.staff.find(x => x.teamId === s.userTeam && x.funcao === role);
  if (!c) return { ok: false, msg: 'Você não tem esse coordenador contratado.' };
  c.estilo = estilo;
  const label = role === 'Coordenador Ofensivo' ? OC_STYLES[estilo as OcStyle].label : DC_STYLES[estilo as DcStyle].label;
  return { ok: true, msg: `${c.nome} passa a chamar jogadas no estilo ${label.toLowerCase()}.` };
}
