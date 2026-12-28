/** Mapa da temporada: todas as jogadas de cada jogador em texto compacto e o resumo de cada time, para o relatório do rival. */
import { jogadaDoLance, mapaDeLances, type JogadaMapa } from './momentos';
import type { FocoPlano } from './gameplan';
import type { GameResult, GameState } from './types';

/** Somas de um lado da bola: ver CAMPOS. */
export type Somas = number[];
export interface MapaAno { ano: number; /** semana do primeiro jogo registrado (saves antigos começam no meio) */ desde: number; jog: Record<string, string>; times: Record<string, { j: number; atq: Somas; def: Somas }> }

const PAPEIS = ['passe', 'corrida', 'recepcao'] as const, RES = ['ok', 'td', 'inc', 'int', 'fumble'] as const;
/** 3 letras por jogada: de onde saiu, onde terminou e papel + resultado + descida */
const cifra = (j: JogadaMapa) => String.fromCharCode(35 + j.de, 35 + j.ate, 35 + PAPEIS.indexOf(j.papel) * 20 + RES.indexOf(j.res) * 4 + j.d - 1);
export function jogadasDoAno(g: GameState, id: string): JogadaMapa[] {
  const s = g.mapaAno?.jog[id] ?? '', out: JogadaMapa[] = [];
  for (let i = 0; i + 2 < s.length; i += 3) {
    const de = s.charCodeAt(i) - 35, ate = s.charCodeAt(i + 1) - 35, n = s.charCodeAt(i + 2) - 35;
    out.push({ de, ate, jd: ate - de, papel: PAPEIS[Math.floor(n / 20)], res: RES[Math.floor(n % 20 / 4)], d: n % 4 + 1, tg: 0, quarto: 0, clock: 0 });
  }
  return out;
}

const C = { corN: 0, corJd: 1, pasN: 2, pasJd: 3, wr: 4, te: 5, rb: 6, d1N: 7, d1Jd: 8, d3N: 9, d3Ok: 10, rzN: 11, rzTd: 12, longas: 13 } as const, CAMPOS = 14;
const zero = (): Somas => Array.from({ length: CAMPOS }, () => 0);

export function registrarMapa(s: GameState, rs: GameResult[]) {
  const ano = s.settings.temporada;
  const m = s.mapaAno?.ano === ano ? s.mapaAno : (s.mapaAno = { ano, desde: s.settings.fase === 'REG' ? s.settings.semana : 19, jog: {}, times: {} });
  for (const r of rs) {
    // o mapa de cada jogador acompanha as estatísticas da temporada: sem playoffs. O relatório do rival usa todos os jogos
    if (s.settings.fase === 'REG') for (const [id, js] of mapaDeLances(r.live)) m.jog[id] = (m.jog[id] ?? '') + js.map(cifra).join('');
    const pos = new Map(r.rich.lines.map(l => [l.id, l.pos])), time = (id: string) => (m.times[id] ??= { j: 0, atq: zero(), def: zero() });
    const casa = time(r.casaId), fora = time(r.foraId); casa.j++; fora.j++;
    for (const e of r.live) for (const l of e.lances ?? []) {
      const { tipo, ate } = jogadaDoLance(l), jd = ate - l.de, emCasa = (e.offenseSide ?? e.posse ?? 'casa') === 'casa';
      if (!['run', 'fumble', 'pass', 'inc', 'int', 'sack'].includes(tipo)) continue;
      for (const x of [emCasa ? casa.atq : fora.atq, emCasa ? fora.def : casa.def]) {
        const ganho = tipo === 'inc' || tipo === 'int' ? 0 : jd, td = ate >= 100 && !l.jogada && ganho > 0;
        if (tipo === 'run' || tipo === 'fumble') { x[C.corN]++; x[C.corJd] += jd; }
        if (tipo === 'pass' || tipo === 'inc' || tipo === 'int') { x[C.pasN]++; x[C.pasJd] += ganho; }
        if (tipo === 'pass') { const p = pos.get(l.q ?? ''); x[p === 'TE' ? C.te : p === 'RB' ? C.rb : C.wr] += jd; }
        if (l.d === 1) { x[C.d1N]++; x[C.d1Jd] += ganho; }
        if (l.d >= 3) { x[C.d3N]++; if (ganho >= l.tg || td) x[C.d3Ok]++; }
        if (l.de >= 80) { x[C.rzN]++; if (td) x[C.rzTd]++; }
        if (ganho >= 20) x[C.longas]++;
      }
    }
  }
}

export interface LinhaRival { k: string; label: string; atq: number; def: number; /** 1 = ataque que mais ganha */ posAtq: number; /** 1 = defesa que menos cede */ posDef: number; fmt: (v: number) => string }
export interface RelatorioRival { jogos: number; linhas: LinhaRival[]; ganha: LinhaRival[]; cede: LinhaRival[]; focos: [FocoPlano, FocoPlano] }
const v1 = (v: number) => v.toFixed(1).replace('.', ','), pc = (v: number) => `${Math.round(v * 100)}%`;
const METRICAS: [string, string, (x: Somas, j: number) => number, (v: number) => string][] = [
  ['corrida', 'Jardas por corrida', x => x[C.corJd] / Math.max(1, x[C.corN]), v1],
  ['passe', 'Jardas por passe', x => x[C.pasJd] / Math.max(1, x[C.pasN]), v1],
  ['wr', 'Passe para WR (jd/jogo)', (x, j) => x[C.wr] / j, v => String(Math.round(v))],
  ['te', 'Passe para TE (jd/jogo)', (x, j) => x[C.te] / j, v => String(Math.round(v))],
  ['rb', 'Passe para RB (jd/jogo)', (x, j) => x[C.rb] / j, v => String(Math.round(v))],
  ['d1', 'Jardas na 1ª descida', x => x[C.d1Jd] / Math.max(1, x[C.d1N]), v1],
  ['d3', 'Conversão na 3ª e 4ª', x => x[C.d3Ok] / Math.max(1, x[C.d3N]), pc],
  ['rz', 'TD por jogada na red zone', x => x[C.rzTd] / Math.max(1, x[C.rzN]), pc],
  ['longas', 'Jogadas de 20+ jd por jogo', (x, j) => x[C.longas] / j, v1],
];
/** Onde o time mais ganha e mais cede jardas, comparado com o resto da liga. Precisa de dois jogos. */
export function relatorioRival(g: GameState, teamId: string): RelatorioRival | null {
  const m = g.mapaAno, eu = m?.ano === g.settings.temporada ? m.times[teamId] : undefined;
  if (!m || !eu || eu.j < 2) return null;
  const todos = Object.values(m.times);
  const linhas = METRICAS.map(([k, label, f, fmt]): LinhaRival => { const a = f(eu.atq, eu.j), d = f(eu.def, eu.j);
    return { k, label, fmt, atq: a, def: d, posAtq: 1 + todos.filter(t => f(t.atq, t.j) > a).length, posDef: 1 + todos.filter(t => f(t.def, t.j) < d).length }; });
  const cor = linhas[0], pas = linhas[1];
  return { jogos: eu.j, linhas, ganha: [...linhas].sort((a, b) => a.posAtq - b.posAtq).slice(0, 2), cede: [...linhas].sort((a, b) => b.posDef - a.posDef).slice(0, 2),
    focos: [cor.posAtq < pas.posAtq ? 'parar_corrida' : 'parar_passe', cor.posDef > pas.posDef ? 'impor_corrida' : 'atacar_alto'] };
}
