/** Rivais com memória: quem saiu brigado do seu time joga com algo a provar quando te reencontra. */
import type { GameState, Player, Staff } from './types';
import { publishNews } from './messaging';

export interface Magoa { teamId: string; ano: number; motivo: string }
const ANOS = 2;
export const guardarMagoa = (s: GameState, x: Player | Staff, motivo: string) => { x.magoa = { teamId: s.userTeam, ano: s.settings.temporada, motivo }; };

/** Titulares e coordenadores de um lado com contas a acertar com o outro. */
export function magoados(players: Player[], staff: Staff[], rival: string): { jogadores: Player[]; staff: Staff[] } {
  return {
    jogadores: players.filter(p => p.magoa?.teamId === rival && p.teamId !== rival && p.status === 'TIT' && p.lesao === 0).slice(0, 3),
    staff: staff.filter(x => x.magoa?.teamId === rival && x.teamId !== rival && x.funcao.startsWith('Coordenador') || x.magoa?.teamId === rival && x.teamId !== rival && x.funcao === 'Técnico Principal').slice(0, 2),
  };
}
export function reencontros(s: GameState, rival: string) {
  return magoados(s.players.filter(p => p.teamId === rival), s.staff.filter(x => x.teamId === rival), s.userTeam);
}
/** Depois do jogo contra um ex seu que venceu: ele fala. */
export function depoisDoReencontro(s: GameState, opp: string, perdi: boolean) {
  const r = reencontros(s, opp), x = r.jogadores[0] ?? r.staff[0];
  if (!x || !perdi) return;
  publishNews(s, 'IMPRENSA', `${x.nome}, ${x.magoa!.motivo} em ${x.magoa!.ano}, vence o ex-time e comemora: "Eu esperava por este jogo."`, { teamIds: [opp, s.userTeam] });
}
/** Pré-temporada: o tempo cura. */
export function esquecerMagoas(s: GameState) {
  for (const x of [...s.players, ...s.faPool, ...s.staff, ...(s.staffMercado ?? [])]) if (x.magoa && s.settings.temporada - x.magoa.ano > ANOS) x.magoa = undefined;
}
