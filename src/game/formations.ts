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
    // quem perdeu a vaga por lesão volta a ela quando sara, no lugar de quem o cobria
    for (const c of daPos) {
      if (!c.cobre) continue;
      const dono = roster(s, teamId).find(p => p.id === c.cobre && p.pos === pos);
      if (c.status !== 'TIT' || !dono || dono.status === 'TIT' || dono.status === 'PS') { delete c.cobre; continue; }
      if (dono.status === 'RES' && dono.lesao === 0 && !dono.holdout) { c.status = 'RES'; dono.status = 'TIT'; delete c.cobre; n++; }
    }
    const reservas = daPos.filter(p => p.status !== 'TIT' && p.lesao === 0 && !p.holdout).sort((a, b) => b.ovr - a.ovr);
    // vagas de quem saiu machucado: quem entrar fica marcado como cobertura
    const donos = roster(s, teamId).filter(p => p.pos === pos && p.status === 'IR' && !daPos.some(c => c.cobre === p.id)).map(p => p.id);
    for (const p of daPos) if (p.status === 'TIT' && (p.lesao > 0 || p.holdout) && reservas.length) { p.status = 'RES'; donos.unshift(p.cobre ?? p.id); delete p.cobre; n++; }
    let tit = daPos.filter(p => p.status === 'TIT').length;
    while (tit < vagas && reservas.length) { const p = reservas.shift()!, k = donos.findIndex(id => { const d = roster(s, teamId).find(x => x.id === id); return !!d && (d.status !== 'IR' || d.ovr > p.ovr); }), dono = k >= 0 ? donos.splice(k, 1)[0] : undefined; p.status = 'TIT'; if (dono) p.cobre = dono; tit++; n++; }
  }
  return n;
}

/** Troca o titular quando há um reserva claramente melhor (2 pontos ou mais). Devolve quantas trocas fez. */
export function melhorarTitulares(s: GameState, teamId: string, margem = 2): number {
  const lista = roster(s, teamId).filter(p => p.status !== 'PS' && p.status !== 'IR' && p.lesao === 0 && !p.holdout);
  let n = 0;
  for (const pos of new Set(lista.map(p => p.pos))) {
    const daPos = lista.filter(p => p.pos === pos).sort((a, b) => b.ovr - a.ovr);
    for (;;) {
      const pior = [...daPos].reverse().find(p => p.status === 'TIT'), melhor = daPos.find(p => p.status === 'RES');
      if (!pior || !melhor || melhor.ovr < pior.ovr + margem) break;
      pior.status = 'RES'; melhor.status = 'TIT'; if (pior.cobre) melhor.cobre = pior.cobre; delete pior.cobre; n++;
    }
  }
  return n;
}
