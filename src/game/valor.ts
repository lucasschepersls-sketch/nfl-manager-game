/**
 * Valor de jogador e contrato: curva de envelhecimento por posição, salário esperado pela nota
 * e contratos que pesam mais do que entregam (usados pela tela de cap e pela IA no deadline).
 */
import type { GameState, Player, Pos } from './types';
import { capHitOf, fmtM, playersOf } from './season';
import { pontosAtaque, pontosDefesa } from './premios';

/** Regressão linear simples y = a + b·x. */
export function ajuste(xs: number[], ys: number[]) {
  const n = xs.length; if (n < 4) return null;
  const sx = xs.reduce((a, v) => a + v, 0), sy = ys.reduce((a, v) => a + v, 0);
  const sxx = xs.reduce((a, v) => a + v * v, 0), sxy = xs.reduce((a, v, i) => a + v * ys[i], 0);
  const b = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1); return { a: (sy - b * sx) / n, b };
}

const DEF_POS: Pos[] = ['DL', 'LB', 'CB', 'S'];
export const prodDe = (p: Player) => DEF_POS.includes(p.pos) ? pontosDefesa(p.stats) : pontosAtaque(p.stats);

/** Idade do jogador na temporada `ano` (o histórico é gravado antes do aniversário da offseason). */
export const idadeEm = (s: GameState, p: Player, ano: number) => p.idade - (s.settings.fase === 'OFF' ? 1 : 0) - (s.settings.temporada - ano);

/**
 * Curva de envelhecimento pelo método do delta: variação média do OVR do mesmo jogador de um ano
 * para o outro, por idade. Sem amostra suficiente na posição, usa a liga toda.
 */
const cacheCurva = new WeakMap<GameState, { k: string; acc: Map<string, { s: number; n: number }> }>();
export function deltasPorIdade(s: GameState) {
  const chave = `${s.settings.temporada}|${s.settings.fase}|${s.players.length}`;
  const hit = cacheCurva.get(s); if (hit && hit.k === chave) return hit.acc;
  const acc = new Map<string, { s: number; n: number }>();
  const add = (k: string, v: number) => { const e = acc.get(k) ?? { s: 0, n: 0 }; e.s += v; e.n++; acc.set(k, e); };
  for (const p of [...s.players, ...s.faPool]) {
    const hs = [...(p.hist ?? [])].sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < hs.length; i++) {
      if (hs[i][0] !== hs[i - 1][0] + 1) continue;
      const idade = idadeEm(s, p, hs[i][0]);
      if (idade < 21 || idade > 40) continue;
      const d = hs[i][2] - hs[i - 1][2];
      add(`${p.pos}|${idade}`, d); add(`*|${idade}`, d);
    }
  }
  cacheCurva.set(s, { k: chave, acc });
  return acc;
}
export function deltaIdade(s: GameState, pos: Pos | '*', idade: number): number {
  const acc = deltasPorIdade(s);
  const e = acc.get(`${pos}|${idade}`); if (e && e.n >= 4) return e.s / e.n;
  const l = acc.get(`*|${idade}`); if (l && l.n >= 4) return l.s / l.n;
  return idade <= 26 ? 2 : idade <= 30 ? 0 : -2.5;
}

/** Projeção do OVR para as próximas temporadas pela curva da posição (limitada pelo potencial). */
export function projecaoOvr(s: GameState, p: Player, anos = 3): number[] {
  const out: number[] = []; let v = p.ovr;
  const teto = Math.max(p.pot, p.ovr);
  for (let k = 1; k <= anos; k++) {
    let d = deltaIdade(s, p.pos, p.idade + k);
    // jovem longe do potencial sobe mais; perto do teto, a curva média já basta
    if (d > 0 && p.pot - v > 8) d *= 1.25;
    v = Math.max(40, Math.min(teto, v + d));
    out.push(Math.round(v));
  }
  return out;
}

/** Cap hit esperado pela nota, ajustado na liga para a posição. */
export function capEsperado(s: GameState, p: Player): number {
  const liga = s.players.filter(x => x.teamId && x.pos === p.pos && x.ovr >= 55);
  const fo = ajuste(liga.map(x => x.ovr), liga.map(capHitOf));
  return fo ? Math.max(0.8, fo.a + fo.b * p.ovr) : capHitOf(p);
}

export interface ContratoRuim { p: Player; cap: number; esperado: number; excesso: number; motivo: string }
/** Contratos do time muito acima do valor pela nota (e, com 4+ jogos, pela produção). */
export function contratosRuins(s: GameState, teamId: string): ContratoRuim[] {
  const out: ContratoRuim[] = [];
  for (const p of playersOf(s, teamId)) {
    const cap = capHitOf(p); if (cap < 4) continue;
    const esperado = capEsperado(s, p);
    let motivo = '';
    if (cap - esperado >= Math.max(3, cap * 0.35)) motivo = `OVR ${p.ovr} costuma valer ${fmtM(esperado)}`;
    if (!['OL', 'K', 'P'].includes(p.pos) && p.stats.jogos >= 4) {
      const ativos = s.players.filter(x => x.teamId && x.pos === p.pos && x.stats.jogos >= 4);
      const fp = ajuste(ativos.map(capHitOf), ativos.map(prodDe));
      const prev = fp ? fp.a + fp.b * cap : 0;
      if (prev > 0 && prodDe(p) < prev * 0.55) motivo = `${motivo ? motivo + '; ' : ''}produz ${Math.round((prodDe(p) / prev) * 100)}% do esperado pelo salário`;
    }
    if (motivo) out.push({ p, cap, esperado, excesso: cap - esperado, motivo });
  }
  return out.sort((a, b) => b.excesso - a.excesso);
}
