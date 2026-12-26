/** Linha do tempo da carreira: temporadas, títulos, trocas, mudanças de clube e recordes em ordem. */
import { trocasDaCarreira } from './balanco';
import { GAME_STATS, SEASON_STATS } from './records';
import { retrospectivas } from './retrospectiva';
import type { GameState } from './types';

export type TipoMarco = 'temporada' | 'titulo' | 'contratado' | 'demitido' | 'dono' | 'troca' | 'recorde';
export interface Marco { ano: number; tipo: TipoMarco; teamId: string; txt: string; /** momento dentro do ano, para ordenar */ ordem: number }
const FASE = { PRE: 0, REG: 100, PO: 200, OFF: 300 } as const;
const momento = (s: Pick<GameState, 'settings'>) => FASE[s.settings.fase] + s.settings.semana;

/** Para o que não dá para reconstruir depois. */
export function anotarMarco(s: GameState, tipo: TipoMarco, teamId: string, txt: string) {
  (s.marcos ??= []).push({ ano: s.settings.temporada, tipo, teamId, txt, ordem: momento(s) });
}
const VAZIO = /^Não classificou$/;
export function linhaDoTempo(s: GameState): { ano: number; teamId: string; campanha: string | null; marcos: Marco[] }[] {
  const l: Marco[] = [...(s.marcos ?? [])], retros = retrospectivas(s), timeEm = new Map(retros.map(r => [r.ano, r.teamId]));
  const guardado = new Set(l.filter(m => m.ordem === 250).map(m => m.ano));
  for (const r of retros) {
    if (r.fim && !guardado.has(r.ano)) l.push(marcoDaTemporada(r));
  }
  const maior = new Map<string, number>();
  for (const x of trocasDaCarreira(s)) {
    const k = `${x.t.temporada}`, n = maior.get(k) ?? 0; if (n >= 2 || Math.max(x.vd, x.vr) < 45) continue;
    maior.set(k, n + 1);
    const nomes = (i: { nome: string }[]) => i.map(y => y.nome.replace(/ \([^)]*\)$/, '')).join(', ');
    l.push({ ano: x.t.temporada, tipo: 'troca', teamId: x.t.a, ordem: FASE[x.t.fase] + x.t.semana, txt: `Troca: ${nomes(x.t.itens!.recebeu)} por ${nomes(x.t.itens!.deu)}. ${x.venceu === 'voce' ? 'Você saiu ganhando' : x.venceu === 'eles' ? 'O outro lado saiu ganhando' : 'Equilibrada'}` });
  }
  // marcas da liga ainda de pé, feitas por jogador seu e à altura das da NFL
  for (const [defs, marcas, onde] of [[SEASON_STATS, s.recordes?.temporada, 'na temporada'], [GAME_STATS, s.recordes?.jogo, 'em um jogo']] as const)
    for (const def of defs) { const m = (marcas as Record<string, import('./records').RecordMark> | undefined)?.[def.k]; if (m && timeEm.get(m.ano) === m.teamId && m.v >= def.nfl.v * 0.85) l.push({ ano: m.ano, tipo: 'recorde', teamId: m.teamId, ordem: m.semana ? 100 + m.semana : 199, txt: `Recorde da liga: ${m.nome}, ${m.v.toLocaleString('pt-BR')} ${def.label.toLowerCase()} ${onde}` }); }
  const anos = [...new Set([...retros.map(r => r.ano), ...l.map(m => m.ano), s.settings.temporada])].sort((a, b) => b - a);
  return anos.map(ano => { const r = retros.find(x => x.ano === ano), marcos = l.filter(m => m.ano === ano).sort((a, b) => a.ordem - b.ordem);
    return { ano, teamId: r?.teamId ?? marcos.find(m => m.tipo === 'temporada')?.teamId ?? marcos[0]?.teamId ?? s.userTeam, campanha: r ? `${r.v}-${r.d}${r.e ? `-${r.e}` : ''}` : /^(\d+-\d+(-\d+)?)/.exec(marcos.find(m => m.tipo === 'temporada' || m.tipo === 'titulo')?.txt ?? '')?.[1] ?? null, marcos }; });
}
type Fim = { ano: number; teamId: string; v: number; d: number; e: number; fim?: string };
const marcoDaTemporada = (r: Fim): Marco => {
  const c = `${r.v}-${r.d}${r.e ? `-${r.e}` : ''}`;
  return { ano: r.ano, tipo: r.fim === 'Campeão' ? 'titulo' : 'temporada', teamId: r.teamId, ordem: 250, txt: `${c}. ${r.fim === 'Campeão' ? 'Campeão do Super Bowl' : r.fim === 'Vice-campeão' ? 'Vice-campeão do Super Bowl' : VAZIO.test(r.fim ?? '') ? 'Fora dos playoffs' : `Playoffs até: ${r.fim}`}` };
};
/** A retrospectiva guarda só dez anos; o resultado de cada temporada fica aqui para sempre. */
export function guardarTemporada(s: GameState, r: Fim) {
  if (r.fim) s.marcos = [...(s.marcos ?? []).filter(m => !(m.ano === r.ano && m.ordem === 250)), marcoDaTemporada(r)];
}
