/** Senior Bowl: cerca de 100 formandos treinam uma semana diante dos 32 times, e você escolhe que grupo acompanhar. */
import type { GameState, Player, Pos } from './types';
import { notify, publishNews } from './messaging';
import { needScore } from './scouting';
import { playersOf } from './season';
import type { Rng } from './rng';

export type GrupoSenior = 'ataque' | 'linhas' | 'defesa';
export const GRUPOS: Record<GrupoSenior, { nome: string; curto: string; pos: Pos[] }> = {
  ataque: { nome: 'Ataque (QB, RB, WR, TE)', curto: 'o ataque', pos: ['QB', 'RB', 'WR', 'TE'] },
  linhas: { nome: 'Linhas (OL, DL)', curto: 'as linhas', pos: ['OL', 'DL'] },
  defesa: { nome: 'Defesa (LB, CB, S)', curto: 'a defesa', pos: ['LB', 'CB', 'S'] },
};
const VAGAS = 100;
const sorte = (id: string) => { let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); h ^= h >>> 15; return (Math.imul(h, 2246822507) >>> 0) % 1000; };
const aberto = (s: GameState) => s.settings.fase === 'OFF' && (s.offPhase ?? 1) === 1 && s.seniorBowl?.ano === s.settings.temporada && !s.seniorBowl.grupo;

/** Fim da temporada: convida os formandos e coroa quem mais apareceu. */
export function abrirSeniorBowl(s: GameState, rng: Rng) {
  const ano = s.settings.temporada; if (s.seniorBowl?.ano === ano || !s.draftClass.some(p => p.scout)) return;
  // os talentos mais óbvios quase nunca precisam ir
  const nota = (p: Player) => p.pot * 0.7 + p.ovr * 0.3, topo = new Set([...s.draftClass].sort((a, b) => nota(b) - nota(a)).slice(0, 12).map(p => p.id));
  const l = s.draftClass.filter(p => p.scout && !topo.has(p.id)).sort((a, b) => sorte(a.id) - sorte(b.id)).slice(0, VAGAS);
  for (const p of l) p.scout!.senior = true;
  const mvp = [...l].map(p => ({ p, v: nota(p) + rng.f(0, 10) })).sort((a, b) => b.v - a.v)[0]?.p; if (!mvp) return;
  mvp.scout!.aiHeat = (mvp.scout!.aiHeat ?? 0) + 2;
  s.seniorBowl = { ano, mvp: mvp.id };
  publishNews(s, 'SENIOR BOWL', `${mvp.nome} (${mvp.pos}, ${mvp.scout!.college}) é o destaque da semana do Senior Bowl, em Mobile, e sobe na lista dos GMs.`, { teamIds: [s.userTeam] });
  const n = (g: GrupoSenior) => l.filter(p => GRUPOS[g].pos.includes(p.pos)).length;
  notify(s, { category: 'scouting', priority: 'normal', sender: 'Departamento de scouting', senderIcon: '🔎', subject: 'Senior Bowl: que grupo acompanhar?',
    body: `${l.length} prospectos treinam a semana inteira diante dos 32 times. Seus olheiros conseguem acompanhar um grupo, e cada um dele ganha um relatório grátis (até o segundo).\n\n${(Object.keys(GRUPOS) as GrupoSenior[]).map(g => `• ${GRUPOS[g].nome}: ${n(g)} prospectos`).join('\n')}\n\nSem resposta até a Free Agency abrir, eles escolhem pela sua maior carência.`,
    dataPayload: { senior: 1 }, availableActions: (Object.keys(GRUPOS) as GrupoSenior[]).map(g => ({ id: `sb_${g}`, label: GRUPOS[g].nome.split(' (')[0], kind: 'camp' as const })) });
}

export function acompanharSenior(s: GameState, grupo: GrupoSenior): { ok: boolean; msg: string } {
  if (!aberto(s) || !GRUPOS[grupo]) return { ok: false, msg: 'O Senior Bowl já terminou.' };
  s.seniorBowl!.grupo = grupo; let n = 0;
  for (const p of s.draftClass) if (p.scout?.senior && GRUPOS[grupo].pos.includes(p.pos) && p.scout.reports < 2) { p.scout.reports++; n++; }
  const txt = `Seus olheiros acompanharam ${GRUPOS[grupo].curto}: ${n} prospectos ganharam um relatório.`;
  const m = s.messages.find(x => x.dataPayload?.senior && x.availableActions?.length); if (m) { m.isRead = true; m.body += `\n\n${txt}`; m.availableActions = [{ id: 'goto_scout', label: 'Ver no scouting', kind: 'goto', screen: 'scouting' }]; }
  return { ok: true, msg: txt };
}

/** Sem resposta: o grupo com a maior carência média do elenco. */
export function fecharSenior(s: GameState) {
  if (!aberto(s)) return;
  const elenco = playersOf(s, s.userTeam), falta = (g: GrupoSenior) => GRUPOS[g].pos.reduce((a, p) => a + needScore(p, elenco), 0) / GRUPOS[g].pos.length;
  acompanharSenior(s, (Object.keys(GRUPOS) as GrupoSenior[]).sort((a, b) => falta(b) - falta(a))[0]);
}
