/** Conquistas da carreira do técnico. */
import type { GameState } from './types';
import { GAME_STATS, SEASON_STATS } from './records';

export interface Achievement { id: string; nome: string; desc: string; icon: string }
export interface AchievementCtx { liveWin?: boolean }

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'primeira', icon: '🏈', nome: 'Estreia com vitória', desc: 'Vença o primeiro jogo oficial da carreira.' },
  { id: 'lance', icon: '🎯', nome: 'Na prancheta', desc: 'Vença uma partida jogada lance a lance.' },
  { id: 'quarenta', icon: '💥', nome: 'Ataque em chamas', desc: 'Marque 40 pontos ou mais em um jogo.' },
  { id: 'shutout', icon: '🧱', nome: 'Muralha', desc: 'Termine um jogo sem sofrer pontos.' },
  { id: 'sequencia', icon: '🔥', nome: 'Embalado', desc: 'Vença 5 jogos seguidos na temporada regular.' },
  { id: 'treze', icon: '📈', nome: 'Temporada dominante', desc: 'Chegue a 13 vitórias na temporada regular.' },
  { id: 'playoffs', icon: '🎟', nome: 'Pós-temporada', desc: 'Classifique o time para os playoffs.' },
  { id: 'divisao', icon: '🏅', nome: 'Dono da divisão', desc: 'Conquiste o título da divisão.' },
  { id: 'sb', icon: '🏆', nome: 'Campeão', desc: 'Vença o Super Bowl.' },
  { id: 'azarao', icon: '🐎', nome: 'Do fundo ao topo', desc: 'Vença o Super Bowl com um time que teve 5 vitórias ou menos no ano anterior.' },
  { id: 'dinastia', icon: '👑', nome: 'Dinastia', desc: 'Vença 3 Super Bowls.' },
  { id: 'recorde', icon: '📜', nome: 'Para os livros', desc: 'Um jogador seu supera um recorde real da NFL.' },
  { id: 'roubo', icon: '💎', nome: 'Faro de olheiro', desc: 'Faça uma escolha de draft que a torcida chame de roubo.' },
  { id: 'trocabaixo', icon: '📞', nome: 'Negociador', desc: 'Desça no draft em troca de mais escolhas.' },
  { id: 'coy', icon: '📋', nome: 'Técnico do Ano', desc: 'Seja eleito o Técnico do Ano no NFL Honors.' },
  { id: 'probowl_draft', icon: '⭐', nome: 'Formador de estrelas', desc: 'Um jogador que você draftou é eleito para o Pro Bowl.' },
];

const has = (s: GameState, id: string) => (s.conquistas ?? []).some(c => c.id === id);

/** Checa e registra novas conquistas; devolve as recém-desbloqueadas. */
export function checkAchievements(s: GameState, ctx: AchievementCtx = {}): Achievement[] {
  const me = s.userTeam;
  const ganhou: string[] = [];
  const lr = s.lastResult;
  if (lr && ctx.liveWin && (lr.casaId === me || lr.foraId === me)) {
    const meus = lr.casaId === me ? lr.placarCasa : lr.placarFora;
    const deles = lr.casaId === me ? lr.placarFora : lr.placarCasa;
    if (meus > deles) ganhou.push('lance');
  }
  for (const m of s.matches) {
    if (!m.jogada || m.fase === 'PRE' || (m.casa !== me && m.fora !== me)) continue;
    const meus = m.casa === me ? m.placarCasa! : m.placarFora!;
    const deles = m.casa === me ? m.placarFora! : m.placarCasa!;
    if (meus > deles) ganhou.push('primeira');
    if (meus >= 40) ganhou.push('quarenta');
    if (deles === 0) ganhou.push('shutout');
  }
  // campanha da temporada regular em andamento
  const jogos = s.matches.filter(m => m.fase === 'REG' && m.jogada && (m.casa === me || m.fora === me))
    .sort((a, b) => a.rodada - b.rodada);
  let seq = 0, maxSeq = 0, v = 0;
  for (const m of jogos) {
    const meu = m.casa === me ? m.placarCasa! : m.placarFora!;
    const deles = m.casa === me ? m.placarFora! : m.placarCasa!;
    if (meu > deles) { v++; seq++; maxSeq = Math.max(maxSeq, seq); } else seq = 0;
  }
  if (maxSeq >= 5) ganhou.push('sequencia');
  if (v >= 13) ganhou.push('treze');
  if (s.settings.fase === 'PO' && s.bracket?.some(r => r.jogos.some(j => j.casa === me || j.fora === me))) ganhou.push('playoffs');

  const h = s.historico?.[me];
  if (h) {
    if (h.divisionTitles > 0) ganhou.push('divisao');
    if (h.playoffAppearances > 0) ganhou.push('playoffs');
    if (h.superBowls > 0) ganhou.push('sb');
    if (h.superBowls >= 3) ganhou.push('dinastia');
    const ss = [...h.seasons].sort((a, b) => a.temporada - b.temporada);
    for (let i = 1; i < ss.length; i++) if (ss[i].superBowl && ss[i - 1].vitorias <= 5) ganhou.push('azarao');
  }

  const R = s.recordes;
  if (R) {
    for (const x of SEASON_STATS) { const m = R.temporada[x.k]; if (m && m.teamId === me && m.v > x.nfl.v) ganhou.push('recorde'); }
    for (const x of GAME_STATS) { const m = R.jogo[x.k]; if (m && m.teamId === me && m.v > x.nfl.v) ganhou.push('recorde'); }
  }
  const log = s.draftState?.log ?? [];
  if (log.some(e => e.teamId === me && e.reacao === 'roubo')) ganhou.push('roubo');
  if (log.some(e => e.teamId === me && e.via)) ganhou.push('trocabaixo');
  if (s.probowl?.announced && s.probowl.votes.some(v2 => (v2.isStarter || v2.isReserve)
    && s.players.find(p => p.id === v2.playerId)?.draftedBy === me)) ganhou.push('probowl_draft');

  if (s.tecnicoDoAno?.length) ganhou.push('coy');

  const novas: typeof ACHIEVEMENTS = [];
  for (const id of new Set(ganhou)) {
    if (has(s, id)) continue;
    const a = ACHIEVEMENTS.find(x => x.id === id);
    if (!a) continue;
    s.conquistas = [...(s.conquistas ?? []), { id, ano: s.settings.temporada }];
    novas.push(a);
  }
  return novas;
}
