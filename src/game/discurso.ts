/** Discurso do capitão: antes de um jogo grande, um deles fala ao grupo. Pode incendiar a unidade ou cair no vazio. */
import type { GameState, Player } from './types';
import { clamp, type Rng } from './rng';
import { capitaesPorUnidade } from './capitaes';
import { personalidade } from './personalidade';
import { derrotasSeguidas } from './capitaes';
import { reencontros } from './magoas';
import { publishNews } from './messaging';
import { computeStandings } from './tiebreakers';
import { UNIDADE_INFO, type Unidade } from './unidades';

export interface Discurso { ano: number; chave: string; n: number; pid: string; unidade: Unidade; ok: boolean }
export const MAX_DISCURSOS = 4;
const BOM = 1.6, RUIM = -1;
const chave = (s: GameState) => `${s.settings.temporada}-${s.settings.fase}-${s.settings.semana}`;

/** Por que o próximo jogo é grande (null: jogo comum). */
export function jogoGrande(s: GameState): string | null {
  const { fase, semana } = s.settings;
  if (fase !== 'REG' && fase !== 'PO') return null;
  const m = s.matches.find(x => !x.jogada && x.fase === fase && x.rodada === semana && (x.casa === s.userTeam || x.fora === s.userTeam));
  if (!m) return null;
  if (fase === 'PO') return semana === 4 ? 'Super Bowl' : 'jogo de playoff';
  const opp = m.casa === s.userTeam ? m.fora : m.casa;
  if (s.rivalries.some(r => (r.team1Id === s.userTeam && r.team2Id === opp) || (r.team2Id === s.userTeam && r.team1Id === opp))) return 'clássico';
  const r = reencontros(s, opp);
  if (r.jogadores.length || r.staff.length) return 'reencontro com um ex';
  const x = computeStandings(s).get(opp);
  if (x && x.wins + x.losses + x.ties >= 5 && x.winPct >= 0.7) return 'adversário entre os melhores da liga';
  return derrotasSeguidas(s) >= 3 ? 'fim da sequência de derrotas' : null;
}
export const discursosRestantes = (s: GameState) => MAX_DISCURSOS - (s.discurso?.ano === s.settings.temporada ? s.discurso.n : 0);
export const discursoDaSemana = (s: GameState) => s.discurso?.chave === chave(s) ? s.discurso : undefined;

/** Chance de o grupo comprar a fala: moral, perfil de líder, tempo de casa. Repetir quem falou por último cansa. */
export function chanceDiscurso(s: GameState, p: Player): number {
  const t = personalidade(p);
  return Math.round(clamp(38 + (p.moral - 50) * 0.5 + { lider: 18, equilibrado: 4, explosivo: 0, mercenario: -10, reservado: -12 }[t] + Math.min(6, p.anosNoTime ?? 0) * 1.5
    - (s.discurso?.ano === s.settings.temporada && s.discurso.pid === p.id ? 15 : 0), 15, 88));
}
export const opcoesDiscurso = (s: GameState) => Object.entries(capitaesPorUnidade(s)).filter(([, p]) => p && p.lesao === 0).map(([u, p]) => ({ unidade: u as Unidade, p: p!, chance: chanceDiscurso(s, p!) }));

export function discursar(s: GameState, unidade: Unidade, rng: Rng): { ok: boolean; msg: string } {
  const motivo = jogoGrande(s), op = opcoesDiscurso(s).find(x => x.unidade === unidade);
  if (!motivo) return { ok: false, msg: 'O discurso do capitão fica para os jogos grandes.' };
  if (discursoDaSemana(s)) return { ok: false, msg: 'Um capitão já falou nesta semana.' };
  if (discursosRestantes(s) <= 0) return { ok: false, msg: `Já foram ${MAX_DISCURSOS} discursos nesta temporada.` };
  if (!op) return { ok: false, msg: 'Essa unidade está sem capitão em condições de falar.' };
  const ok = rng.chance(op.chance / 100), d = ok ? 2 : -2;
  s.discurso = { ano: s.settings.temporada, chave: chave(s), n: MAX_DISCURSOS - discursosRestantes(s) + 1, pid: op.p.id, unidade, ok };
  for (const p of s.players) if (p.teamId === s.userTeam && p.status !== 'PS') p.moral = clamp(p.moral + d, 25, 95);
  const alvo = UNIDADE_INFO[unidade].artigo;
  publishNews(s, 'IMPRENSA', ok ? `${op.p.nome} reuniu o grupo antes do jogo (${motivo}). Quem estava lá diz que ninguém piscou.` : `${op.p.nome} tentou inflamar o vestiário (${motivo}), mas a fala não pegou.`, { teamIds: [s.userTeam] });
  return { ok: true, msg: ok ? `${op.p.nome} incendiou o grupo: ${alvo} joga com +${String(BOM).replace('.', ',')} e a moral sobe 2.` : `A fala de ${op.p.nome} soou forçada: ${alvo} joga com −${-RUIM} e a moral cai 2.` };
}
/** Efeito no jogo desta semana, para o motor. */
export const efeitoDiscurso = (s: GameState, teamId: string) => { const d = teamId === s.userTeam ? discursoDaSemana(s) : undefined; return d ? { unidade: d.unidade, efeito: d.ok ? BOM : RUIM } : undefined; };
