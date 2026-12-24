/** Homem do Ano (Walter Payton): cada time indica um jogador pelo trabalho social, e um deles vence no NFL Honors. */
import type { GameState, Player } from './types';
import type { Finalista } from './premios';
import { notify, publishNews } from './messaging';
import { playersOf, teamById } from './season';
import { personalidade } from './personalidade';
import { addEvento } from './eventos';
import { Rng, clamp } from './rng';

export interface HomemDoAno { ano: number; /** time: jogador indicado */ indicados: Record<string, string> }
export const SEMANA_INDICACAO = 13;
/** Só se ganha uma vez: vencedores reais que ainda podem estar na liga. */
const JA_VENCERAM = new Set(['Dak Prescott', 'Cameron Heyward', 'Arik Armstead', 'Bobby Wagner']);

const jaVenceu = (p: Player) => JA_VENCERAM.has(p.nome) || !!p.patches?.some(x => x.id === 'moy');
const anosDeLiga = (p: Player) => Math.max(1, p.idade - 21);
const capitao = (s: GameState, p: Player) => (p.teamId === s.userTeam ? s.capitaes?.teamId === s.userTeam && s.capitaes.ids.includes(p.id) : !!s.capitaesLiga?.[p.teamId!]?.includes(p.id));
/** Trabalho na comunidade: líderes, veteranos, capitães e quem está há mais tempo no clube. */
export function notaSocial(s: GameState, p: Player): number {
  const t = personalidade(p);
  return (t === 'lider' ? 30 : t === 'reservado' ? 12 : t === 'explosivo' ? -8 : t === 'mercenario' ? -4 : 8) + Math.min(14, anosDeLiga(p)) * 2 + Math.min(8, p.anosNoTime) * 2 + (capitao(s, p) ? 14 : 0) + (p.moral - 60) * 0.2 + (p.ovr - 70) * 0.4 - (p.ficha === 'fora' ? 25 : 0);
}
export const candidatosSociais = (s: GameState, teamId: string) => playersOf(s, teamId).filter(p => p.status !== 'PS' && !p.holdout && !jaVenceu(p) && p.idade >= 24).sort((a, b) => notaSocial(s, b) - notaSocial(s, a)).slice(0, 3);
const perfil = (s: GameState, p: Player) => [personalidade(p) === 'lider' ? 'líder' : '', capitao(s, p) ? 'capitão' : '', `${p.idade} anos de idade`, p.anosNoTime > 1 ? `${p.anosNoTime} anos no clube` : ''].filter(Boolean).join(', ');

function indicar(s: GameState, p: Player) {
  s.homemDoAno!.indicados[p.teamId!] = p.id;
  p.moral = clamp(p.moral + 3, 15, 99); addEvento(p, s.settings.temporada, 'Indicado do time ao Homem do Ano');
}

/** Semana 13: os 31 rivais indicam, e a escolha do seu time chega para você. */
export function abrirIndicacao(s: GameState) {
  const { fase, semana, temporada: ano } = s.settings; if (fase !== 'REG' || semana < SEMANA_INDICACAO || semana > 17 || s.homemDoAno?.ano === ano) return;
  s.homemDoAno = { ano, indicados: {} };
  for (const t of s.teams) if (t.id !== s.userTeam) { const p = candidatosSociais(s, t.id)[0]; if (p) indicar(s, p); }
  const l = candidatosSociais(s, s.userTeam); if (!l.length) return;
  notify(s, { category: 'front_office', priority: 'normal', sender: 'Relações com a comunidade', senderIcon: '🤝', subject: 'Homem do Ano: quem o time indica?',
    body: `Cada time indica um jogador ao prêmio Walter Payton, que reconhece o trabalho social. O indicado ganha +3 de moral. Se ele vencer no NFL Honors, a franquia ganha +2 de reputação.\n\n${l.map(p => `• ${p.nome} (${p.pos}): ${perfil(s, p)}`).join('\n')}\n\nSem resposta até o fim da temporada regular, vai o primeiro da lista.`,
    dataPayload: { homem: 1 }, availableActions: l.map(p => ({ id: `hd_${p.id}`, label: `Indicar ${p.nome}`, kind: 'camp' as const })) });
}

export function responderIndicacao(s: GameState, id: string): { ok: boolean; msg: string } {
  const h = s.homemDoAno, p = playersOf(s, s.userTeam).find(x => x.id === id);
  if (!h || h.ano !== s.settings.temporada || h.indicados[s.userTeam] || s.settings.fase !== 'REG') return { ok: false, msg: 'A indicação já foi feita.' };
  if (!p) return { ok: false, msg: 'Esse jogador não está mais no time.' };
  indicar(s, p); const t = teamById(s, s.userTeam), txt = `${p.nome} é o indicado do ${t.sigla} ao Homem do Ano.`;
  publishNews(s, 'HOMEM DO ANO', txt, { teamIds: [t.id], playerIds: [p.id] });
  const m = s.messages.find(x => x.dataPayload?.homem && x.availableActions?.length); if (m) { m.availableActions = undefined; m.isRead = true; m.body += `\n\n${txt}`; }
  return { ok: true, msg: txt };
}

/** Fim da temporada regular: completa quem falta e vota. Quem tem mais história na comunidade larga na frente. */
export function votarHomemDoAno(s: GameState): Finalista[] {
  const ano = s.settings.temporada; if (s.homemDoAno?.ano !== ano) s.homemDoAno = { ano, indicados: {} };
  const h = s.homemDoAno!;
  for (const t of s.teams) if (!h.indicados[t.id]) { const p = candidatosSociais(s, t.id)[0]; if (!p) continue; if (t.id === s.userTeam) responderIndicacao(s, p.id); if (!h.indicados[t.id]) indicar(s, p); }
  const rng = new Rng(ano * 389 + s.matches.reduce((a, m) => a + (m.placarCasa ?? 0) * 3 + (m.placarFora ?? 0), 0));
  return Object.values(h.indicados).flatMap(id => { const p = s.players.find(x => x.id === id && x.teamId); return p ? [{ p, v: notaSocial(s, p) + rng.f(0, 45) }] : []; }).sort((a, b) => b.v - a.v).slice(0, 5)
    .map(({ p, v }) => ({ playerId: p.id, nome: p.nome, pos: p.pos, teamId: p.teamId!, linha: perfil(s, p), pontos: Math.round(v * 10) / 10 }));
}
