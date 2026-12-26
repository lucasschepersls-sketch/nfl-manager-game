/** Jogos que mexem com a cidade: playoffs, clássico, reencontro, líder da liga. */
import type { GameState } from './types';
import { derrotasSeguidas } from './capitaes';
import { reencontros } from './magoas';
import { computeStandings } from './tiebreakers';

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
