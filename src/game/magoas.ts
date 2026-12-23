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
/** Manchete da noite do reencontro, com o que o ex fez em campo. */
export function depoisDoReencontro(s: GameState, opp: string, meu: number, deles: number, linhas?: Record<string, Partial<Player['stats']>>) {
  const r = reencontros(s, opp), x = r.jogadores[0] ?? r.staff[0];
  if (!x) return;
  const eu = s.teams.find(t => t.id === s.userTeam)!.sigla, sig = s.teams.find(t => t.id === opp)!.sigla;
  const d = 'pos' in x ? linhas?.[x.id] : undefined, tds = d ? (d.ptd ?? 0) + (d.rtd ?? 0) + (d.recTD ?? 0) : 0;
  const feito = tds ? `${tds} TD${tds > 1 ? 's' : ''}` : d?.sacks ? `${d.sacks} sack${d.sacks > 1 ? 's' : ''}` : d?.intDef ? 'uma interceptação' : '';
  const antes = `${x.magoa!.motivo} em ${x.magoa!.ano}`;
  publishNews(s, 'REENCONTRO', meu < deles
    ? `Noite de ${x.nome}: ${antes}, volta${feito ? ` com ${feito}` : ''} e vence o ex-time por ${deles} a ${meu}. "Eu esperava por este jogo."`
    : meu > deles ? `${eu} leva a melhor no reencontro com ${x.nome}${feito ? `, que fez ${feito},` : ''} e bate o ${sig} por ${meu} a ${deles}. "Queria muito este jogo. Fica para a próxima."`
    : `Reencontro sem vencedor: ${x.nome}, ${antes}, e o ex-time empatam em ${meu} a ${deles}.`, { teamIds: [opp, s.userTeam] });
}
/** Pré-temporada: o tempo cura. */
export function esquecerMagoas(s: GameState) {
  for (const x of [...s.players, ...s.faPool, ...s.staff, ...(s.staffMercado ?? [])]) if (x.magoa && s.settings.temporada - x.magoa.ano > ANOS) x.magoa = undefined;
}
