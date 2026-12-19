/**
 * Practice squad: rebaixar jovens, proteger até 4 por semana e reagir ao assédio de outros times.
 * Na NFL, qualquer time pode contratar um jogador do seu PS para o elenco ativo dele; você só
 * segura quem estiver protegido ou quem promover ao seu elenco ativo antes da semana terminar.
 */
import type { GameState, Player } from './types';
import type { Rng } from './rng';
import { PS_MAX } from './data';
import { playersOf, pushNews, teamById } from './season';
import { notify } from './messaging';

export const PS_PROTEGE_MAX = 4;
const ativo = (p: Player) => p.status !== 'PS' && p.status !== 'IR';
const chave = (s: GameState) => `${s.settings.temporada}-${s.settings.fase}-${s.settings.semana}`;

export function protegidos(s: GameState): string[] {
  return s.psProtecao?.chave === chave(s) ? s.psProtecao.ids : [];
}

export function alternarProtecao(s: GameState, playerId: string): { ok: boolean; msg: string } {
  const p = s.players.find(x => x.id === playerId);
  if (!p || p.teamId !== s.userTeam || p.status !== 'PS') return { ok: false, msg: 'Só jogadores do seu practice squad.' };
  const ids = protegidos(s);
  if (ids.includes(playerId)) { s.psProtecao = { chave: chave(s), ids: ids.filter(x => x !== playerId) }; return { ok: true, msg: `${p.nome} sem proteção.` }; }
  if (ids.length >= PS_PROTEGE_MAX) return { ok: false, msg: `Máximo de ${PS_PROTEGE_MAX} protegidos por semana.` };
  s.psProtecao = { chave: chave(s), ids: [...ids, playerId] };
  return { ok: true, msg: `${p.nome} protegido nesta semana.` };
}

export const podeIrAoPS = (p: Player) => p.status === 'RES' && !p.tag && p.idade <= 26 && p.lesao === 0;

export function rebaixarAoPS(s: GameState, playerId: string): { ok: boolean; msg: string } {
  const p = s.players.find(x => x.id === playerId);
  if (!p || p.teamId !== s.userTeam || !podeIrAoPS(p)) return { ok: false, msg: 'Só reservas saudáveis de até 26 anos vão ao practice squad.' };
  if (playersOf(s, s.userTeam).filter(x => x.status === 'PS').length >= PS_MAX) return { ok: false, msg: `Practice squad cheio (${PS_MAX}).` };
  p.status = 'PS';
  return { ok: true, msg: `${p.nome} vai para o practice squad.` };
}

/** Fim de semana (temporada regular): resolve as investidas da semana e abre novas. */
export function semanaDoPS(s: GameState, rng: Rng): void {
  if (s.settings.fase !== 'REG') return;
  const prot = protegidos(s);
  for (const a of s.psAssedio ?? []) {
    const p = s.players.find(x => x.id === a.playerId);
    if (!p || p.teamId !== s.userTeam || p.status !== 'PS') continue;     // você promoveu ou já saiu
    if (prot.includes(p.id)) { pushNews(s, 'PRACTICE SQUAD', `${p.nome} estava protegido: ${teamById(s, a.teamId).sigla} fica sem ele.`); continue; }
    if (playersOf(s, a.teamId).filter(ativo).length >= 53) continue;
    p.teamId = a.teamId; p.status = 'RES'; p.anosNoTime = 0;
    notify(s, { category: 'contract', sender: 'Liga', senderIcon: '📋', priority: 'normal', subject: `${teamById(s, a.teamId).sigla} levou ${p.nome} do seu practice squad`, body: `${p.nome} (${p.pos}, OVR ${p.ovr}, potencial ${p.pot}) assinou com o elenco ativo do ${teamById(s, a.teamId).sigla}.` });
  }
  s.psAssedio = [];
  for (const p of playersOf(s, s.userTeam).filter(x => x.status === 'PS')) {
    if (!(p.pot >= 72 || p.ovr >= 64) || !rng.chance(0.07)) continue;
    const time = s.teams.filter(t => t.id !== s.userTeam && playersOf(s, t.id).filter(ativo).length < 53)
      .map(t => ({ t, n: playersOf(s, t.id).filter(x => x.pos === p.pos && ativo(x)).length }))
      .sort((a, b) => a.n - b.n)[0]?.t;
    if (!time) continue;
    s.psAssedio.push({ playerId: p.id, teamId: time.id });
    notify(s, {
      category: 'contract', sender: 'Agente', senderIcon: '🤝', priority: 'urgent',
      subject: `${time.sigla} quer ${p.nome}, do seu practice squad`,
      body: `O ${time.cidade} ${time.nome} ofereceu vaga no elenco ativo a ${p.nome} (${p.pos}, OVR ${p.ovr}, potencial ${p.pot}). Para segurar, promova-o ao seu elenco ativo ou proteja-o antes de jogar a semana.`,
      availableActions: [{ id: 'goto_depth', label: 'Ver practice squad', kind: 'goto', screen: 'depth' }],
    });
  }
}
