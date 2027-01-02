/** Avisos antes de jogar a semana e alvos de "simular até". */
import type { GameState, Pos } from './types';
import { startersFor } from './data';
import { prazoLesao } from './injuries';
import { prontos } from './urgencia';
import { capUsed, playersOf, teamById } from './season';

const SEMPRE = new Set<Pos>(['QB', 'K', 'P']);
export interface WeekIssue { /** dá para contratar um reserva pelo mínimo na hora */ urgencia?: Pos; texto: string; tela: 'depth' | 'dm' | 'financas' | 'mercado' }

export function preWeekIssues(s: GameState): WeekIssue[] {
  if (s.settings.fase === 'OFF') return [];
  const t = teamById(s, s.userTeam);
  const ps = playersOf(s, s.userTeam);
  const out: WeekIssue[] = [];
  // depth chart automático: lesões e vagas são cobertas na hora do jogo, não precisa avisar
  const auto = s.depthAuto !== false;
  for (const p of ps) {
    if (!auto && p.status === 'TIT' && p.lesao > 0 && !p.sacrificio) {
      out.push({ texto: `${p.nome} (${p.pos}) é titular e está lesionado (${prazoLesao(s, p)}).`, tela: 'depth' });
    }
  }
  const slots = startersFor(t.tactics);
  for (const [pos, n] of Object.entries(slots) as [Pos, number][]) {
    const saudaveis = prontos(s, s.userTeam, pos).length;
    const tit = ps.filter(p => p.pos === pos && p.status === 'TIT' && p.lesao === 0).length;
    if (saudaveis < n) out.push({ texto: `${saudaveis ? `Só ${saudaveis}` : 'Nenhum'} ${pos} ${saudaveis > 1 ? 'saudáveis' : 'saudável'} para ${n === 1 ? 'a vaga' : `as ${n} vagas`} de titular. ${!saudaveis && SEMPRE.has(pos) ? 'Se ninguém chegar, a comissão contrata um reserva pelo salário mínimo antes do jogo.' : 'Contrate no mercado ou traga um reserva pelo salário mínimo.'}`, tela: 'mercado', urgencia: pos });
    else if (!auto && tit < n) out.push({ texto: `${pos}: ${tit} de ${n} titulares saudáveis no depth chart.`, tela: 'depth' });
  }
  const used = capUsed(s, s.userTeam);
  if (used > s.settings.cap) out.push({ texto: `Folha de $${used}M acima do teto de $${s.settings.cap}M.`, tela: 'financas' });
  return out;
}

export type SimTarget = 'deadline' | 'playoffs' | 'fim';
export const SIM_TARGETS: { k: SimTarget; label: string }[] = [
  { k: 'deadline', label: 'Até a trade deadline (semana 9)' },
  { k: 'playoffs', label: 'Até os playoffs' },
  { k: 'fim', label: 'Até o fim da temporada' },
];

export function simTargetReached(s: GameState, k: SimTarget): boolean {
  const { fase, semana } = s.settings;
  if (fase === 'OFF') return true;
  if (k === 'deadline') return fase === 'PO' || (fase === 'REG' && semana >= 9);
  if (k === 'playoffs') return fase === 'PO';
  return false;
}

export function simTargetAvailable(s: GameState, k: SimTarget): boolean {
  const { fase, semana } = s.settings;
  if (fase === 'OFF') return false;
  if (k === 'deadline') return fase === 'PRE' || (fase === 'REG' && semana < 9);
  if (k === 'playoffs') return fase !== 'PO';
  return true;
}
