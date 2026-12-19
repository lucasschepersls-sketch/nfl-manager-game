import type { DefForm, GameState, OffForm, Pos } from './types';
import { DEF_FORMS, OFF_FORMS, startersFor } from './data';

const roster = (s: GameState, teamId: string) => s.players.filter(p => p.teamId === teamId);
const team = (s: GameState, teamId: string) => s.teams.find(t => t.id === teamId)!;

/** Formação que põe em campo os 11 melhores possíveis, pelo elenco ativo e saudável. */
export function bestFormations(s: GameState, teamId: string): { ataque: OffForm; defesa: DefForm } {
  const ativos = roster(s, teamId).filter(p => (p.status !== 'PS' && p.status !== 'IR') && p.lesao === 0 && !p.holdout);
  const score = (slots: Partial<Record<Pos, number>>) => Object.entries(slots).reduce((sum, [pos, n]) =>
    sum + ativos.filter(p => p.pos === pos).sort((a, b) => b.ovr - a.ovr).slice(0, n as number)
      .reduce((x, p) => x + p.ovr, 0) - Math.max(0, (n as number) - ativos.filter(p => p.pos === pos).length) * 60, 0);
  // o padrão (11 / 4-3) só perde se a alternativa for claramente melhor
  const pick = <K extends string>(forms: Record<K, { slots: Partial<Record<Pos, number>> }>, padrao: K): K => {
    let best = padrao; let bestV = score(forms[padrao].slots) + 4;
    for (const k of Object.keys(forms) as K[]) { const v = score(forms[k].slots); if (v > bestV) { best = k; bestV = v; } }
    return best;
  };
  return { ataque: pick(OFF_FORMS, '11'), defesa: pick(DEF_FORMS, '43') };
}

export function setFormation(s: GameState, ataque?: OffForm, defesa?: DefForm) {
  const t = team(s, s.userTeam);
  t.tactics = { ...t.tactics, ...(ataque ? { ataque } : {}), ...(defesa ? { defesa } : {}) };
}

/** Titulares pelo depth chart da formação atual: os melhores de cada posição. */
export function autoStarters(s: GameState, teamId: string) {
  const lista = roster(s, teamId).filter(p => (p.status !== 'PS' && p.status !== 'IR'));
  for (const p of lista) if (p.status === 'TIT') p.status = 'RES';
  for (const [pos, n] of Object.entries(startersFor(team(s, teamId).tactics)) as [Pos, number][])
    lista.filter(p => p.pos === pos && !p.holdout && p.lesao === 0).sort((a, b) => b.ovr - a.ovr).slice(0, n).forEach(p => { p.status = 'TIT'; });
}


/**
 * Cobre buracos sem desfazer as suas escolhas: titular lesionado ou em holdout sai,
 * e cada vaga aberta recebe o melhor reserva saudável da posição.
 * Devolve quantas trocas fez.
 */
export function fillStarterHoles(s: GameState, teamId: string): number {
  const lista = roster(s, teamId).filter(p => (p.status !== 'PS' && p.status !== 'IR'));
  let n = 0;
  for (const [pos, vagas] of Object.entries(startersFor(team(s, teamId).tactics)) as [Pos, number][]) {
    const daPos = lista.filter(p => p.pos === pos);
    const reservas = daPos.filter(p => p.status !== 'TIT' && p.lesao === 0 && !p.holdout).sort((a, b) => b.ovr - a.ovr);
    for (const p of daPos) if (p.status === 'TIT' && (p.lesao > 0 || p.holdout) && reservas.length) { p.status = 'RES'; n++; }
    let tit = daPos.filter(p => p.status === 'TIT').length;
    while (tit < vagas && reservas.length) { reservas.shift()!.status = 'TIT'; tit++; n++; }
  }
  return n;
}
