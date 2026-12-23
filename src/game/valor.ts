/**
 * Valor de jogador e contrato: curva de envelhecimento por posição, salário esperado pela nota
 * e contratos que pesam mais do que entregam (usados pela tela de cap e pela IA no deadline).
 */
import type { GameState, Player, Pos } from './types';
import { capHitOf, fmtM, playersOf } from './season';
import { pontosAtaque, pontosDefesa } from './premios';
import { notify } from './messaging';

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

/** Idade em que a posição começa a cair (3+ pontos abaixo do pico na curva da liga). */
export function idadeQueda(s: GameState, pos: Pos): number {
  let c = 0, pico = 0, idadePico = 22;
  const curva: [number, number][] = [];
  for (let i = 22; i <= 38; i++) { c += deltaIdade(s, pos, i); curva.push([i, c]); if (c > pico) { pico = c; idadePico = i; } }
  return curva.find(([i, v]) => i > idadePico && v <= pico - 3)?.[0] ?? 31;
}

export interface Envelhecido { p: Player; queda: number; prox: number; conselho: string }
/** Titulares do time perto (1 ano antes) ou depois da idade de queda da posição, com um conselho. */
export function titularesEnvelhecendo(s: GameState, teamId: string): Envelhecido[] {
  const quedas = new Map<Pos, number>();
  const q = (pos: Pos) => { if (!quedas.has(pos)) quedas.set(pos, idadeQueda(s, pos)); return quedas.get(pos)!; };
  return playersOf(s, teamId).filter(p => p.status === 'TIT' && p.pos !== 'K' && p.pos !== 'P' && p.idade >= q(p.pos) - 1).map(p => {
    const queda = q(p.pos), prox = projecaoOvr(s, p, 1)[0];
    const substituto = playersOf(s, teamId).some(x => x.pos === p.pos && x.id !== p.id && x.idade <= 25 && x.pot >= p.ovr - 2);
    const conselho = p.contrato <= 1 ? (p.ovr >= 82 ? 'renovar por 1 ou 2 anos, no máximo' : 'deixar o contrato acabar')
      : p.ovr >= 85 && p.idade < queda + 1 ? 'aproveitar a janela: ainda rende em alto nível'
      : !substituto ? 'buscar substituto no draft ou na free agency'
      : capHitOf(p) >= 10 ? 'trocar enquanto ainda tem valor' : 'preparar o substituto que já está no elenco';
    return { p, queda, prox, conselho };
  }).sort((a, b) => (b.p.idade - b.queda) - (a.p.idade - a.queda) || b.p.ovr - a.p.ovr);
}

/** Idade média dos titulares de um time. */
export function idadeTitulares(s: GameState, teamId: string): number {
  const tit = playersOf(s, teamId).filter(p => p.status === 'TIT');
  return tit.length ? tit.reduce((a, p) => a + p.idade, 0) / tit.length : 0;
}

/** Gasto e rendimento por posição: cap da posição e OVR médio dos titulares, time × média da liga. */
export const TITULARES_POS: Record<Pos, number> = { QB: 1, RB: 1, WR: 3, TE: 1, OL: 5, DL: 4, LB: 3, CB: 3, S: 2, K: 1, P: 1 };
export function gastoPorPosicao(s: GameState, teamId: string) {
  const POS: Pos[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K', 'P'];
  const dados = (id: string, pos: Pos) => {
    const ps = playersOf(s, id).filter(p => p.pos === pos);
    const cap = ps.reduce((a, p) => a + capHitOf(p), 0);
    const tit = [...ps].sort((a, b) => b.ovr - a.ovr).slice(0, TITULARES_POS[pos]);
    return { cap, ovr: tit.length ? tit.reduce((a, p) => a + p.ovr, 0) / tit.length : 0, idade: tit.length ? tit.reduce((a, p) => a + p.idade, 0) / tit.length : 0 };
  };
  return POS.map(pos => {
    const liga = s.teams.map(t => dados(t.id, pos)); const eu = dados(teamId, pos);
    const capL = liga.reduce((a, x) => a + x.cap, 0) / liga.length, ovrL = liga.reduce((a, x) => a + x.ovr, 0) / liga.length;
    const cpp = (x: { cap: number; ovr: number }) => x.cap / Math.max(1, x.ovr - 60);
    return { pos, cap: eu.cap, capL, ovr: eu.ovr, ovrL, idade: eu.idade, cpp: cpp(eu), cppL: liga.reduce((a, x) => a + cpp(x), 0) / liga.length };
  });
}

/** No fim da temporada: aviso dos titulares que chegam (ou já passaram) da idade de queda. */
export function alertaEnvelhecimento(s: GameState) {
  const lista = titularesEnvelhecendo(s, s.userTeam);
  if (!lista.length) return;
  const linhas = lista.slice(0, 8).map(({ p, queda, prox, conselho }) =>
    `${p.nome} (${p.pos}, ${p.idade} anos${p.idade >= queda ? `, a posição cai a partir dos ${queda}` : `, queda da posição aos ${queda}`}): OVR ${p.ovr}, projeção ${prox} no ano que vem, ${p.contrato} ano(s) de contrato. Conselho: ${conselho}.`);
  notify(s, {
    category: 'front_office', sender: 'Departamento de análise', senderIcon: '📉',
    subject: `${lista.length} titular(es) na idade de queda`,
    body: `Antes da free agency e do draft, olhe para quem está envelhecendo:\n\n${linhas.join('\n\n')}`,
    priority: lista.some(x => x.p.idade >= x.queda && x.p.ovr >= 80) ? 'normal' : 'low',
    availableActions: [{ id: 'goto_plan', label: 'Ver planejamento', kind: 'goto', screen: 'planejamento' }],
  });
}

export interface Carencia { pos: Pos; nota: number; motivos: string[] }
/** Carências do elenco por posição: titulares abaixo da liga, idade de queda, contratos acabando, pouca profundidade. */
export function carenciasElenco(s: GameState, teamId: string): Carencia[] {
  const gp = gastoPorPosicao(s, teamId);
  const velhos = titularesEnvelhecendo(s, teamId);
  const elenco = playersOf(s, teamId);
  return gp.filter(x => x.pos !== 'K' && x.pos !== 'P').map(x => {
    const motivos: string[] = []; let nota = 0;
    const gap = x.ovrL - x.ovr;
    if (gap >= 1.5) { nota += gap; motivos.push(`titulares ${x.ovr.toFixed(0)} vs ${x.ovrL.toFixed(0)} da liga`); }
    const v = velhos.filter(e => e.p.pos === x.pos);
    if (v.length) { nota += v.length * 2.5; motivos.push(v.length === 1 ? `${v[0].p.nome.split(' ').slice(-1)[0]} com ${v[0].p.idade} anos` : `${v.length} titulares na idade de queda`); }
    const ps = elenco.filter(p => p.pos === x.pos);
    const tit = [...ps].sort((a, b) => b.ovr - a.ovr).slice(0, TITULARES_POS[x.pos]);
    const acabando = tit.filter(p => p.contrato <= 1).length;
    if (acabando) { nota += acabando * 1.5; motivos.push(`${acabando} titular(es) em último ano de contrato`); }
    const jovens = ps.filter(p => p.idade <= 25 && p.pot >= 72).length;
    if (!jovens && ps.length) { nota += 1.5; motivos.push('nenhum jovem com potencial'); }
    if (ps.length < TITULARES_POS[x.pos] + 1) { nota += 2; motivos.push('sem reserva'); }
    return { pos: x.pos, nota, motivos };
  }).filter(c => c.nota >= 2).sort((a, b) => b.nota - a.nota);
}
