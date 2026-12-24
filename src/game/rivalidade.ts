/** Rivalidade com outros GMs: nasce quando você leva um jogador que ele queria e esfria com o tempo. */
import { gmDe } from './donos';
import { notify } from './messaging';
import { teamById } from './season';
import type { GameState } from './types';

/** v: 1 atrito, 2 rival, 3 inimigo. */
export interface RivalidadeGM { v: number; motivo: string; ano: number }
export const NIVEL_RIVAL = ['', 'atrito', 'rival', 'inimigo'];
export const nivelRival = (s: Pick<GameState, 'rivaisGM'>, id: string) => s.rivaisGM?.[id]?.v ?? 0;
/** Chance de ele subir a oferta em um dia de leilão contra você. */
export const chanceDeSubir = (s: GameState, id: string) => 0.45 + nivelRival(s, id) * 0.08;

export function irritarGM(s: GameState, id: string, motivo: string) {
  if (id === s.userTeam) return;
  const v = Math.min(3, nivelRival(s, id) + 1), antes = nivelRival(s, id);
  (s.rivaisGM ??= {})[id] = { v, motivo, ano: s.settings.temporada };
  if (v === 2 && antes < 2) { const t = teamById(s, id), g = gmDe(s, id);
    notify(s, { category: 'trade', priority: 'normal', sender: g.nome, senderIcon: '😠', subject: `${g.nome} (${t.sigla}) virou seu rival`,
      body: `O último motivo: ${motivo}.\n\nEnquanto durar, ele cobra mais nas trocas e entra mais nos seus leilões. Uma troca boa para ele, ou uma temporada sem novos atritos, esfria a rivalidade.`, dataPayload: { rivalGM: id },
      availableActions: [{ id: 'goto-mt', label: 'Ver os GMs', kind: 'goto', screen: 'mercado-trocas' }] }); }
}
/** Uma troca em que ele sai ganhando, ou um ano sem novos atritos. */
export function acalmarGM(s: GameState, id: string) {
  const r = s.rivaisGM?.[id]; if (!r) return;
  if (r.v <= 1) delete s.rivaisGM![id]; else r.v--;
}
export function virarAnoRivais(s: GameState) { for (const [id, r] of Object.entries(s.rivaisGM ?? {})) if (r.ano < s.settings.temporada - 1) acalmarGM(s, id); }
