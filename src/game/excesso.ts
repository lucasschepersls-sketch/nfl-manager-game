/** Elenco acima do limite depois de uma troca: nada mais anda até sair quem sobra. */
import { PS_MAX, ROSTER_MAX } from './data';
import { deadCapIfCut } from './contracts';
import { capHitOf } from './season';
import { podeIr } from './injuries';
import { podeIrAoPS } from './practicesquad';
import { TITULARES_POS } from './valor';
import type { GameState, Player } from './types';

const ativosDe = (s: GameState) => s.players.filter(p => p.teamId === s.userTeam && p.status !== 'PS' && p.status !== 'IR');
/** Com o draft rolando ninguém precisa sair: os 53 são cobrados na fase 4. */
export const emDraft = (s: GameState) => s.settings.fase === 'OFF' && !!s.draftState && !s.draftState.done;
/** Quantos precisam sair agora por causa de uma troca (0 = pode seguir). */
export const sobraDaTroca = (s: GameState): number => s.excessoTroca && !emDraft(s) ? Math.max(0, ativosDe(s).length - ROSTER_MAX) : 0;
/** Quantos sobrariam no elenco ativo se a troca fosse fechada. */
export const sobraria = (ativosDepois: number): number => Math.max(0, ativosDepois - ROSTER_MAX);

const TROCAS = new Set(['TRADE_PROPOSE', 'TRADE_CONTRA', 'TRADE_TRIPLA', 'RESPOND_TRADE', 'BLOCO_RESP', 'DISPUTA', 'ASSUMIR_CONTRATO']);
/** Tirar gente do elenco ativo, desfazer, e o que não mexe no jogo. */
const LIVRES = new Set(['RELEASE', 'RELEASE_JUNE', 'PS_REBAIXAR', 'IR', 'UNDO', 'NEW_GAME', 'LOAD_SAVE', 'QUIT', 'TOAST_CLEAR', 'SAVE_STATUS', 'CLOSE_CARD', 'MODO_JOGO']);
export const travada = (s: GameState | null, a: { type: string; voltar?: boolean }): boolean => !!s && sobraDaTroca(s) > 0 && (!LIVRES.has(a.type) || (a.type === 'IR' && !!a.voltar));

/** Depois de cada ação: liga a trava quando a troca trouxe gente demais e desliga quando o elenco volta ao limite. */
export function marcarExcesso(antes: GameState | null, depois: GameState | null, tipo: string): GameState | null {
  if (!depois || depois === antes) return depois;
  const n = ativosDe(depois).length;
  if (depois.excessoTroca) return n > ROSTER_MAX ? depois : { ...depois, excessoTroca: undefined };
  return antes && !emDraft(depois) && TROCAS.has(tipo) && n > ROSTER_MAX && n > ativosDe(antes).length ? { ...depois, excessoTroca: true } : depois;
}

export interface Dispensavel { p: Player; /** muda o cap livre em (negativo = custa) */ livra: number; saida: 'ir' | 'ps' | 'corte' }
/** Quem pode sair, começando por quem faz menos falta. */
export function dispensaveis(s: GameState): Dispensavel[] {
  const l = ativosDe(s).sort((a, b) => b.ovr - a.ovr), vagaPS = s.players.filter(p => p.teamId === s.userTeam && p.status === 'PS').length < PS_MAX;
  const falta = (p: Player) => { const mesma = l.filter(x => x.pos === p.pos), i = mesma.indexOf(p); return (i < TITULARES_POS[p.pos] ? 60 : i === TITULARES_POS[p.pos] ? 12 : 0) + p.ovr + Math.max(0, p.pot - p.ovr) * 0.4; };
  return l.filter(p => !p.tag || podeIr(p)).map(p => ({ p, f: falta(p) - (podeIr(p) ? 100 : 0), livra: Math.round((capHitOf(p) - deadCapIfCut(p)) * 10) / 10, saida: podeIr(p) ? 'ir' as const : vagaPS && podeIrAoPS(p) ? 'ps' as const : 'corte' as const }))
    .sort((a, b) => a.f - b.f);
}
