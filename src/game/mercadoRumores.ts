/** Rumores de troca: da semana 5 ao prazo, o jornal diz quem estaria disponível. Uns são verdade, outros são invenção. */
import { modoDoTime, vendaveis } from './aitrades';
import { publishNews } from './messaging';
import type { Rng } from './rng';
import { playersOf, teamById } from './season';
import { computeStandings } from './tiebreakers';
import { TRADE_DEADLINE_WEEK } from './trades';
import type { GameState, Player } from './types';

export interface RumorTroca { playerId: string; teamId: string; semana: number; /** fonte forte acerta quase sempre; a fraca erra mais do que acerta */ forte: boolean; verdade: boolean }
export const SEMANA_RUMORES = 5;
const DURA = 3;

export const rumoresAtivos = (s: GameState) => s.settings.fase !== 'REG' || s.settings.semana > TRADE_DEADLINE_WEEK ? [] : (s.rumoresTroca ?? []).filter(r => s.players.some(p => p.id === r.playerId && p.teamId === r.teamId));

export function semanaDeRumores(s: GameState, rng: Rng): number {
  const { fase, semana } = s.settings;
  if (fase !== 'REG' || semana < SEMANA_RUMORES || semana > TRADE_DEADLINE_WEEK) { s.rumoresTroca = undefined; return 0; }
  s.rumoresTroca = rumoresAtivos(s).filter(r => semana - r.semana < DURA);
  const ja = new Set(s.rumoresTroca.map(r => r.playerId)), times = new Set(s.rumoresTroca.map(r => r.teamId)), tab = computeStandings(s), outros = rng.shuffle(s.teams.filter(t => t.id !== s.userTeam));
  const livre = (p: Player) => !ja.has(p.id) && !p.lesao && !p.holdout && !p.tag && p.status !== 'PS' && p.status !== 'IR';
  const vende = outros.filter(t => modoDoTime(s, t.id, tab) === 'rebuild'), segura = outros.filter(t => modoDoTime(s, t.id, tab) !== 'rebuild'), novos: RumorTroca[] = [];
  for (let k = semana >= 8 ? 3 : 2; k > 0; k--) {
    const verdade = vende.length > 0 && rng.chance(0.7), t = (verdade ? vende : segura).find(x => !times.has(x.id)); if (!t) continue;
    const l = (verdade ? vendaveis(s, t.id) : playersOf(s, t.id).filter(p => p.ovr >= 80 && p.status === 'TIT' && p.pos !== 'K' && p.pos !== 'P')).filter(p => p.pos !== 'QB' && livre(p)).sort((a, b) => b.ovr - a.ovr).slice(0, 4);
    if (!l.length) continue;
    const p = rng.pick(l); times.add(t.id); ja.add(p.id);
    novos.push({ playerId: p.id, teamId: t.id, semana, forte: rng.chance(verdade ? 0.75 : 0.2), verdade });
  }
  for (const r of novos) { const p = s.players.find(x => x.id === r.playerId)!, t = teamById(s, r.teamId).sigla;
    publishNews(s, 'RUMOR', r.forte ? `Fontes próximas ao ${t} dizem que ${p.nome} (${p.pos}, OVR ${p.ovr}) está disponível para troca.` : `Corre na liga que o ${t} ouviria ofertas por ${p.nome} (${p.pos}, OVR ${p.ovr}). O clube não comenta.`, { teamIds: [r.teamId] }); }
  s.rumoresTroca = [...novos, ...s.rumoresTroca];
  return novos.length;
}
