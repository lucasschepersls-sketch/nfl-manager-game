/** Histórico do prospecto antes da NFL. Os times descobrem no combine; você, na entrevista ou com o relatório completo. */
import type { GameState, Player } from './types';
import { clamp, type Rng } from './rng';
import { personalidade } from './personalidade';
import { anotarMoral } from './termometro';
import { publishNews } from './messaging';

export type Ficha = 'lesao' | 'fora';
export const FICHA_INFO: Record<Ficha, { label: string; desc: string }> = {
  lesao: { label: 'Lesão na faculdade', desc: 'Passou por cirurgia na faculdade: 35% mais risco de se machucar em campo.' },
  fora: { label: 'Fora de campo', desc: 'Teve problemas fora de campo: pode se envolver em incidentes nas 3 primeiras temporadas, o que pesa no vestiário.' },
};
/** Ainda está na classe do draft. Quem foi escolhido ou sobrou do draft já é profissional, mesmo sem time e com a ficha de scouting guardada. */
export const ehProspecto = (p: Player) => !p.teamId && !!p.scout && !p.draft && !p.udfa;
/** Quanto a ficha derruba o prospecto no consenso da liga. */
export const pesoFicha = (p: Pick<Player, 'ficha'>) => (p.ficha === 'fora' ? 5 : p.ficha === 'lesao' ? 4 : 0);
/** Você já sabe? Vale para quem entrevistou, completou os relatórios ou já tem o jogador na liga. */
export const fichaConhecida = (p: Player) => !ehProspecto(p) || !!p.scout!.entrevista || p.scout!.reports >= p.scout!.maxReports;
export const sortearFicha = (p: Player, rng: Rng): Ficha | undefined => {
  const fora = personalidade(p) === 'explosivo' ? 0.16 : personalidade(p) === 'lider' ? 0.01 : 0.05;
  return rng.chance(fora) ? 'fora' : rng.chance(0.09) ? 'lesao' : undefined;
};

/** Temporada regular: 1,5% por semana de incidente, para quem ainda está nos 3 primeiros anos. */
export function incidentesForaDeCampo(s: GameState, rng: Rng) {
  for (const p of s.players) {
    if (p.ficha !== 'fora' || !p.teamId || p.status === 'PS' || !p.draft || s.settings.temporada - p.draft.ano > 3 || !rng.chance(0.015)) continue;
    const t = s.teams.find(x => x.id === p.teamId)!;
    const antes = p.moral;
    p.moral = clamp(p.moral - 8, 25, 95);
    t.quimica = clamp(t.quimica - 2, 0, 100);
    anotarMoral(s, p, p.moral - antes, 'incidente fora de campo');
    if (p.teamId === s.userTeam || p.ovr >= 78) publishNews(s, 'IMPRENSA', `${p.nome} (${p.pos}, ${t.sigla}) se envolve em um incidente fora de campo. O clube diz que trata do caso internamente, mas o vestiário sente.`, { teamIds: [t.id] });
  }
}
