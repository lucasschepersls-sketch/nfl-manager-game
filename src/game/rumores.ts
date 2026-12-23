/** Rumores do draft: rivais também vazam interesse em prospectos. Alguns são verdade, outros são cortina de fumaça. */
import type { GameState, Player } from './types';
import { clamp, type Rng } from './rng';
import { publishNews } from './messaging';
import { projectedPicks } from './livedraft';
import { computeStandings } from './tiebreakers';

export interface Rumor { teamId: string; pid: string; nome: string; pos: Player['pos']; verdade: boolean; parecer?: { real: boolean; confianca: number } }
export const MAX_RUMORES = 5;
/** Quanto o interesse real pesa na escolha do time. */
export const PESO_RUMOR = 14;

export function espalharRumores(s: GameState, rng: Rng) {
  if (s.rumores || !s.draftClass.length) return;
  const proj = projectedPicks(s), tab = computeStandings(s);
  const vez = s.draftState?.order ?? [...s.teams].sort((a, b) => (tab.get(a.id)?.winPct ?? 0) - (tab.get(b.id)?.winPct ?? 0)).map(t => t.id);
  const alvo = [...s.draftClass].filter(p => p.scout && p.pos !== 'K' && p.pos !== 'P' && (proj.get(p.id) ?? 999) <= 45);
  const times = rng.shuffle(s.teams.filter(t => t.id !== s.userTeam)), out: Rumor[] = [];
  for (const t of times) {
    if (out.length >= MAX_RUMORES) break;
    const lugar = vez.indexOf(t.id) + 1, livre = alvo.filter(p => !out.some(r => r.pid === p.id) && Math.abs((proj.get(p.id) ?? 99) - lugar) <= 12);
    if (!livre.length) continue;
    const verdade = rng.chance(0.5), visitou = livre.filter(p => p.scout!.visitasIA?.includes(t.id));
    // quem fala a verdade costuma ter recebido o prospecto; quem blefa, nem sempre se deu ao trabalho
    const p = rng.pick(visitou.length && rng.chance(verdade ? 0.8 : 0.35) ? visitou : livre);
    out.push({ teamId: t.id, pid: p.id, nome: p.nome, pos: p.pos, verdade });
  }
  s.rumores = out;
  for (const r of out.slice(0, 3)) publishNews(s, 'RUMOR', `Bastidores do draft: o ${s.teams.find(t => t.id === r.teamId)!.sigla} estaria decidido a escolher ${r.nome} (${r.pos}).`, { teamIds: [r.teamId] });
}

/** Acerto dos olheiros ao checar um rumor: nível do olheiro-chefe, equipe extra e o que você já sabe do prospecto. */
export function acertoRumor(s: GameState, pid: string): number {
  const st = s.staff.filter(x => x.teamId === s.userTeam);
  return Math.round(clamp(52 + (st.find(x => x.funcao === 'Olheiro')?.nivel ?? 2) * 5 + st.filter(x => x.funcao === 'Olheiro Extra').length * 3
    + (st.some(x => x.funcao === 'Diretor de Personnel') ? 5 : 0) + (s.draftClass.find(p => p.id === pid)?.scout?.reports ?? 0) * 2, 55, 92));
}
export function apurarRumor(s: GameState, pid: string, rng: Rng): { ok: boolean; msg: string } {
  const r = s.rumores?.find(x => x.pid === pid);
  if (!r || !s.draftClass.some(p => p.id === pid)) return { ok: false, msg: 'Esse rumor já não vale mais.' };
  if (r.parecer) return { ok: false, msg: 'Seus olheiros já apuraram esse rumor.' };
  if (s.scoutBudget < 1) return { ok: false, msg: 'Sem pontos de scouting.' };
  const confianca = acertoRumor(s, pid), real = rng.chance(confianca / 100) ? r.verdade : !r.verdade;
  s.scoutBudget--; r.parecer = { real, confianca };
  const t = s.teams.find(x => x.id === r.teamId)!.sigla;
  return { ok: true, msg: real ? `Os olheiros acham que o ${t} quer mesmo ${r.nome} (${confianca}% de confiança).` : `Os olheiros acham que o ${t} está blefando sobre ${r.nome} (${confianca}% de confiança).` };
}
