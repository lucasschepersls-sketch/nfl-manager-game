/** Combine (testes físicos dos prospectos) e mock draft dos analistas. */
import { sortearFicha } from './ficha';
import type { GameState, Player } from './types';
import { clamp, Rng } from './rng';

/** Marcas medidas a partir do físico real, com o ruído de um dia de testes. */
export function combineOf(p: Player, rng: Rng): NonNullable<NonNullable<Player['scout']>['combine']> {
  const v = p.attrs.velocidade, f = p.attrs.bloqueio * 0.6 + p.attrs.tackle * 0.4, r = p.attrs.resistencia;
  const peso = p.pos === 'OL' || p.pos === 'DL' ? 0.32 : p.pos === 'TE' || p.pos === 'LB' ? 0.14 : 0; // linha é mais lenta
  return {
    quarenta: Math.round(clamp(5.34 - (v - 40) * 0.0145 + peso + rng.f(-0.05, 0.05), 4.22, 5.6) * 100) / 100,
    supino: Math.round(clamp(6 + (f - 40) * 0.42 + (p.pos === 'OL' || p.pos === 'DL' ? 6 : 0) + rng.f(-3, 3), 4, 45)),
    salto: Math.round(clamp(24 + (v - 50) * 0.22 + (r - 60) * 0.06 - peso * 12 + rng.f(-2, 2), 22, 44) * 2) / 2,
    cone: Math.round(clamp(7.85 - (v - 40) * 0.013 + peso * 0.8 + rng.f(-0.07, 0.07), 6.5, 8.4) * 100) / 100,
  };
}

/** Roda o combine da classe inteira; quem brilha ganha atenção dos GMs. Devolve os destaques. */
export function runCombine(s: GameState, rng: Rng): string | null {
  const classe = s.draftClass.filter(p => p.scout && !p.scout.combine);
  if (!classe.length) return null;
  for (const p of classe) { p.scout!.combine = combineOf(p, rng); p.ficha = sortearFicha(p, rng); }   // exames e entrevistas: a liga descobre as fichas
  const fast = classe.filter(p => p.pos !== 'K' && p.pos !== 'P').sort((a, b) => a.scout!.combine!.quarenta - b.scout!.combine!.quarenta)[0];
  const forte = [...classe].sort((a, b) => b.scout!.combine!.supino - a.scout!.combine!.supino)[0];
  for (const p of [fast, forte]) p.scout!.aiHeat = (p.scout!.aiHeat ?? 0) + 2;
  return `Combine encerrado: ${fast.nome} (${fast.pos}) corre as 40 jardas em ${fast.scout!.combine!.quarenta.toFixed(2).replace('.', ',')}s; ${forte.nome} (${forte.pos}) faz ${forte.scout!.combine!.supino} repetições no supino.`;
}

export interface MockPick { pick: number; teamId: string; player: Player }

/**
 * Projeção da 1ª rodada: cada time escolhe como a IA escolheria, numa cópia da classe.
 * `order` é a ordem do draft; sem ela, a ordem projetada pela campanha.
 */
export function mockDraft(s: GameState, order: string[], pick: (c: GameState, teamId: string) => Player | null): MockPick[] {
  const c: GameState = { ...s, draftClass: structuredClone(s.draftClass), players: [...s.players], news: [], draftState: { round: 1, pick: 0, order, done: false } };
  const out: MockPick[] = [];
  for (let i = 0; i < Math.min(32, order.length); i++) {
    c.draftState!.pick = i;
    const p = pick(c, order[i]);
    if (!p) break;
    c.draftClass = c.draftClass.filter(x => x.id !== p.id);
    c.players.push({ ...p, teamId: order[i] });
    out.push({ pick: i + 1, teamId: order[i], player: s.draftClass.find(x => x.id === p.id)! });
  }
  return out;
}
