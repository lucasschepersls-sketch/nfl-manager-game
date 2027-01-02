/**
 * Poupar titulares: com a vaga garantida, os principais descansam nas duas últimas semanas.
 * Quem fica fora não se machuca, mas o time joga pior. Na semana 18, os rivais com tudo decidido também poupam.
 */
import type { GameState, Player } from './types';
import { emJogo, situacaoPlayoffs } from './corrida';
import { playersOf } from './season';
import { suspenso } from './suspensao';

export interface Poupados { ano: number; semana: number; ids: string[] }
const MAX = 8;
const vale = (s: GameState, x: { ano: number; semana: number } | undefined) => !!x && s.settings.fase === 'REG' && x.ano === s.settings.temporada && x.semana === s.settings.semana;

/** Os oito melhores titulares que têm reserva saudável; o quarterback vem primeiro. */
export function candidatos(s: GameState, teamId: string): Player[] {
  const l = playersOf(s, teamId).filter(p => p.status !== 'PS' && p.status !== 'IR' && !p.lesao && !p.holdout && !suspenso(p) && p.pos !== 'K' && p.pos !== 'P');
  const vagas = new Map<string, number>(); for (const p of l) if (p.status !== 'TIT') vagas.set(p.pos, (vagas.get(p.pos) ?? 0) + 1);
  const out: Player[] = [];
  for (const p of l.filter(x => x.status === 'TIT').sort((a, b) => (b.pos === 'QB' ? 1 : 0) - (a.pos === 'QB' ? 1 : 0) || b.ovr - a.ovr)) {
    const n = vagas.get(p.pos) ?? 0; if (!n || out.length >= MAX) continue;
    vagas.set(p.pos, n - 1); out.push(p);
  }
  return out;
}

export function podePoupar(s: GameState): boolean {
  const { fase, semana } = s.settings, me = s.userTeam;
  return fase === 'REG' && semana >= 17 && s.matches.some(m => m.fase === 'REG' && m.rodada === semana && !m.jogada && (m.casa === me || m.fora === me)) && situacaoPlayoffs(s) === 'garantido';
}
/** Ainda dá para ganhar ou perder a divisão ou a folga. */
export const aindaDisputa = (s: GameState, id = s.userTeam) => (emJogo(s).get(id) ?? 0) > 0;
export const estaPoupando = (s: GameState) => vale(s, s.poupar) && !!s.poupar!.ids.length;

export function alternarPoupar(s: GameState): { ok: boolean; msg: string } {
  if (estaPoupando(s)) { s.poupar = undefined; return { ok: true, msg: 'Titulares de volta: força máxima nesta semana.' }; }
  if (!podePoupar(s)) return { ok: false, msg: 'Só dá para poupar com a vaga garantida, nas duas últimas semanas.' };
  const l = candidatos(s, s.userTeam); if (!l.length) return { ok: false, msg: 'Nenhum titular tem reserva saudável.' };
  s.poupar = { ano: s.settings.temporada, semana: s.settings.semana, ids: l.map(p => p.id) };
  return { ok: true, msg: `${l.length} titulares descansam nesta semana.` };
}

/** Começo da semana 18: os rivais que não têm mais nada a decidir descansam os titulares. */
export function rivaisPoupam(s: GameState) {
  const { fase, semana, temporada: ano } = s.settings; if (fase !== 'REG' || semana !== 18) return;
  const peso = emJogo(s), times = s.teams.filter(t => t.id !== s.userTeam && !peso.get(t.id) && situacaoPlayoffs(s, t.id) === 'garantido');
  s.poupadosIA = { ano, semana, ids: times.flatMap(t => candidatos(s, t.id).map(p => p.id)) };
}
export const rivalPoupa = (s: GameState, teamId: string) => vale(s, s.poupadosIA) && playersOf(s, teamId).some(p => s.poupadosIA!.ids.includes(p.id));

/** Quem entra na súmula: suspensos e poupados aparecem como inativos, em cópia, para o elenco não mudar. */
export function escalaveis(s: GameState, teamId: string): Player[] {
  const x = teamId === s.userTeam ? s.poupar : s.poupadosIA, l = playersOf(s, teamId);
  const fora = new Set(vale(s, x) ? x!.ids : []), oficial = s.settings.fase !== 'PRE';
  return l.map(p => fora.has(p.id) || p.holdout || (oficial && suspenso(p)) ? { ...p, status: 'PS' as const } : p);
}
