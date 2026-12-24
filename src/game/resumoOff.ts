/** Resumo da offseason: o elenco do fim da temporada contra o de agora. */
import { startersFor } from './data';
import { playersOf, teamById, teamStrength } from './season';
import type { GameState, Pos } from './types';

type Medida = { media: number; lugar: number };
interface Alguem { id: string; nome: string; pos: Pos; ovr: number }
export interface FotoElenco { ano: number; teamId: string; forca: number; lugar: number; pos: Partial<Record<Pos, Medida>>; elenco: Alguem[] }
export const POSICOES: Pos[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K', 'P'];

/** Média dos titulares de cada posição e o lugar na liga. */
export function medirPosicoes(s: GameState): Partial<Record<Pos, Medida>> {
  const por = new Map<string, number[]>();
  for (const p of s.players) if (p.teamId && p.status !== 'PS') { const k = p.teamId + p.pos, l = por.get(k); if (l) l.push(p.ovr); else por.set(k, [p.ovr]); }
  const media = (id: string, pos: Pos) => { const n = Math.max(1, startersFor(teamById(s, id).tactics)[pos] ?? 1), l = (por.get(id + pos) ?? []).sort((a, b) => b - a).slice(0, n); return (l.reduce((a, v) => a + v, 0) + 50 * (n - l.length)) / n; };
  return Object.fromEntries(POSICOES.map(pos => { const eu = media(s.userTeam, pos); return [pos, { media: Math.round(eu), lugar: s.teams.filter(t => media(t.id, pos) > eu).length + 1 }]; }));
}
const forcaDe = (s: GameState) => { const f = teamStrength(s, s.userTeam); return { forca: f, lugar: s.teams.filter(t => teamStrength(s, t.id) > f).length + 1 }; };

/** Fim de temporada, antes de contratos vencerem e do elenco envelhecer. */
export function fotografarElenco(s: GameState) {
  // lesões do fim do ano não contam: a comparação é de elenco
  const y: GameState = { ...s, players: s.players.map(p => p.lesao || p.status === 'IR' ? { ...p, lesao: 0, status: p.status === 'IR' ? 'RES' : p.status } : p) };
  s.fotoElenco = { ano: s.settings.temporada, teamId: s.userTeam, ...forcaDe(y), pos: medirPosicoes(y), elenco: playersOf(s, s.userTeam).filter(p => p.status !== 'PS').map(p => ({ id: p.id, nome: p.nome, pos: p.pos, ovr: p.ovr })) };
}

export interface Movimento extends Alguem { onde: string }
export interface ResumoOff { ano: number; antes: { forca: number; lugar: number }; agora: { forca: number; lugar: number }; chegaram: Movimento[]; sairam: Movimento[]; posicoes: { pos: Pos; de: Medida; para: Medida }[] }
/** Só na offseason e na pré-temporada seguinte, no mesmo clube. */
export function resumoDaOffseason(s: GameState): ResumoOff | null {
  const f = s.fotoElenco, ano = s.settings.temporada, fase = s.settings.fase;
  if (!f || f.teamId !== s.userTeam || !((fase === 'OFF' && f.ano === ano) || (fase === 'PRE' && f.ano === ano - 1))) return null;
  const eram = new Set(f.elenco.map(p => p.id)), hoje = playersOf(s, s.userTeam).filter(p => p.status !== 'PS'), tem = new Set(playersOf(s, s.userTeam).map(p => p.id));
  const dono = new Map(s.players.map(p => [p.id, p])), livres = new Set(s.faPool.map(p => p.id)), trocados = new Set(s.tradeLog.filter(t => t.aceita && t.a === s.userTeam && t.itens && ((t.temporada === f.ano && t.fase === 'OFF') || (t.temporada === f.ano + 1 && t.fase === 'PRE'))).flatMap(t => t.itens!.recebeu.map(i => i.playerId)));
  const ord = (a: Alguem, b: Alguem) => b.ovr - a.ovr;
  const chegaram = hoje.filter(p => !eram.has(p.id)).map(p => ({ id: p.id, nome: p.nome, pos: p.pos, ovr: p.ovr, onde: p.draft?.ano === f.ano && p.draft.teamId === s.userTeam ? `draft, ${p.draft.round}ª rodada` : trocados.has(p.id) ? 'troca' : p.udfa === f.ano ? 'novato sem draft' : 'mercado' })).sort(ord);
  const sairam = f.elenco.filter(p => !tem.has(p.id)).map(p => { const x = dono.get(p.id); return { ...p, onde: x?.teamId ? teamById(s, x.teamId).sigla : livres.has(p.id) ? 'sem time' : 'aposentado' }; }).sort(ord);
  const agora = medirPosicoes(s);
  return { ano: f.ano, antes: { forca: f.forca, lugar: f.lugar }, agora: forcaDe(s), chegaram, sairam, posicoes: POSICOES.map(pos => ({ pos, de: f.pos[pos]!, para: agora[pos]! })) };
}
