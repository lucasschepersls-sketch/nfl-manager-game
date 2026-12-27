/** Título: desfile na cidade logo depois do Super Bowl e visita à Casa Branca antes da temporada seguinte. Sem decisões: é só festa. */
import type { GameState } from './types';
import { publishNews } from './messaging';
import { playersOf, teamById } from './season';
import { clamp } from './rng';

/** Campeão daquele ano, ou nada enquanto o Super Bowl do ano não foi jogado. */
export const campeao = (s: GameState, ano: number) => s.campeoes.find(c => c.temporada === ano)?.teamId;
/** Público do desfile: cidades mais apaixonadas enchem mais, e o primeiro título em anos atrai mais gente. */
export function publicoDesfile(s: GameState, ano: number): number {
  const id = campeao(s, ano); if (!id) return 0;
  const outros = s.campeoes.filter(c => c.teamId === id && c.temporada < ano && ano - c.temporada <= 3).length;
  return Math.round((350 + teamById(s, id).hostilidade * 6) * Math.pow(0.8, outros) / 10) * 10 * 1000;
}
export function desfile(s: GameState) {
  const ano = s.settings.temporada, id = campeao(s, ano); if (!id) return;
  const t = teamById(s, id), pub = publicoDesfile(s, ano); t.hostilidade = clamp(t.hostilidade + 2, 5, 99); t.reputacao = Math.min(100, t.reputacao + 2);
  publishNews(s, 'DESFILE', `Cerca de ${pub.toLocaleString('pt-BR')} pessoas tomam as ruas de ${t.cidade} no desfile do título do ${t.nome}.`, { teamIds: [id] });
}
/** Pré-temporada seguinte. */
export function visitaCasaBranca(s: GameState) {
  const id = campeao(s, s.settings.temporada - 1); if (!id) return; const t = teamById(s, id);
  for (const p of playersOf(s, id)) p.moral = clamp(p.moral + 2, 15, 99);
  publishNews(s, 'CASA BRANCA', `O ${t.cidade} ${t.nome} visita a Casa Branca como campeão e entrega uma camisa do time.`, { teamIds: [id] });
}
