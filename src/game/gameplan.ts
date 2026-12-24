/* Plano de jogo semanal: até 2 focos contra o próximo adversário, cada um com um custo. */
import type { GameState } from './types';

export type FocoPlano = 'parar_corrida' | 'parar_passe' | 'pressao' | 'impor_corrida' | 'atacar_alto' | 'proteger_qb';
export const FOCOS: Record<FocoPlano, { label: string; desc: string; lado: 'def' | 'atq' }> = {
  parar_corrida: { label: 'Parar a corrida', desc: '+5% contra a corrida, −2% na cobertura', lado: 'def' },
  parar_passe: { label: 'Fechar o passe', desc: '+4% na cobertura, −3% contra a corrida', lado: 'def' },
  pressao: { label: 'Pressionar o QB', desc: '+6% no pass rush, −3% na cobertura', lado: 'def' },
  impor_corrida: { label: 'Impor a corrida', desc: '+5% no jogo corrido, −2% no passe', lado: 'atq' },
  atacar_alto: { label: 'Atacar pelo alto', desc: '+5% no passe, −2% na proteção', lado: 'atq' },
  proteger_qb: { label: 'Proteger o QB', desc: '+6% na proteção, −2% no passe', lado: 'atq' },
};
export const MAX_FOCOS = 2;

/** Focos valem só para a semana em que foram escolhidos. */
export function focosAtivos(s: GameState, teamId: string): FocoPlano[] {
  const p = s.teams.find(t => t.id === teamId)?.plano;
  return p && p.temporada === s.settings.temporada && p.semana === s.settings.semana && p.fase === s.settings.fase ? p.focos : [];
}

export function alternarFoco(s: GameState, f: FocoPlano): string {
  const t = s.teams.find(x => x.id === s.userTeam)!;
  const atuais = focosAtivos(s, t.id);
  const focos = atuais.includes(f) ? atuais.filter(x => x !== f) : [...atuais, f].slice(-MAX_FOCOS);
  t.plano = { temporada: s.settings.temporada, semana: s.settings.semana, fase: s.settings.fase, focos };
  return focos.length ? `Plano da semana: ${focos.map(x => FOCOS[x].label).join(' + ')}.` : 'Plano da semana limpo.';
}

/** Sugestão pelo relatório de scouting do adversário, quando existe. */
export function focoSugerido(s: GameState, oppId: string): FocoPlano | null {
  const r = s.opponentScouting.find(x => x.teamId === oppId && x.season === s.settings.temporada);
  if (!r) return null;
  return r.passRate >= 58 ? 'parar_passe' : r.passRate <= 50 ? 'parar_corrida' : 'pressao';
}

/** Foco do assistente: frear o que o adversário tem de melhor no ataque. */
export function focoDefensivo(s: GameState, oppId: string): FocoPlano {
  const med = (pos: string[]) => { const l = s.players.filter(p => p.teamId === oppId && p.status === 'TIT' && p.lesao === 0 && pos.includes(p.pos)); return l.length ? l.reduce((a, p) => a + p.ovr, 0) / l.length : 60; };
  const corre = med(['RB', 'OL']), passa = med(['QB', 'WR', 'TE']);
  return focoSugerido(s, oppId) ?? (passa > corre + 1 ? 'parar_passe' : corre > passa + 1 ? 'parar_corrida' : 'pressao');
}
