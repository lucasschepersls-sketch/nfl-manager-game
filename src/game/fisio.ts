/** Fisioterapia preventiva: quem já se machucou treina menos e corre menos risco em campo. */
import type { GameState, Player } from './types';

export const RISCO_FISIO = 0.6, TREINO_FISIO = 0.5;
export const emFisio = (p: Player) => !!p.fisio && p.fisio === p.teamId;
export const vagasFisio = (s: GameState) => 3 + ((s.staff.find(x => x.teamId === s.userTeam && x.funcao === 'Médico')?.nivel ?? 3) >= 4 ? 1 : 0);
/** Por que o departamento médico indica o plano. */
export function motivoFisio(p: Player): string | null {
  if (p.recaida) return 'voltando de lesão';
  if (p.ficha === 'lesao') return 'lesão na faculdade';
  return p.idade >= 30 ? `${p.idade} anos` : null;
}
export const noPlano = (s: GameState) => s.players.filter(p => p.teamId === s.userTeam && emFisio(p));
export const candidatosFisio = (s: GameState) => s.players.filter(p => p.teamId === s.userTeam && p.status !== 'PS' && !emFisio(p) && motivoFisio(p))
  .sort((a, b) => (b.recaida ? 1 : 0) - (a.recaida ? 1 : 0) || b.ovr - a.ovr);
export function definirFisio(s: GameState, pid: string, entrar: boolean): { ok: boolean; msg: string } {
  const p = s.players.find(x => x.id === pid && x.teamId === s.userTeam);
  if (!p) return { ok: false, msg: 'Jogador não encontrado.' };
  if (!entrar) { p.fisio = undefined; return { ok: true, msg: `${p.nome} volta ao treino completo.` }; }
  if (emFisio(p)) return { ok: false, msg: `${p.nome} já está no plano.` };
  if (!motivoFisio(p)) return { ok: false, msg: 'O plano é para quem tem lesão no histórico ou 30+ anos.' };
  if (noPlano(s).length >= vagasFisio(s)) return { ok: false, msg: `O departamento médico atende até ${vagasFisio(s)} jogadores.` };
  p.fisio = s.userTeam;
  return { ok: true, msg: `${p.nome} no plano: risco de lesão −${Math.round((1 - RISCO_FISIO) * 100)}%, evolução nos treinos −${Math.round((1 - TREINO_FISIO) * 100)}%.` };
}
