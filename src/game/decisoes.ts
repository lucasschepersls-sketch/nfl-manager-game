/** Quanto vale cada situação de jogo, para medir o efeito das suas decisões, e a leitura do 1º tempo no intervalo. */
import { clamp } from './rng';
import { FOCOS, type FocoPlano } from './gameplan';
import type { DecisionPoint, PlayCall } from './engine';
import type { OffPlayId } from './playbook';

/** Pontos esperados de uma 1ª descida na linha `ball` (0 = própria end zone). */
const epPrimeira = (ball: number) => ball >= 100 ? 6.95 : clamp(-1.6 + ball * 0.066 + Math.max(0, ball - 90) * 0.08, -1.6, 5.8);
const chanceFg = (dist: number) => dist > 60 ? 0 : clamp(0.96 - (dist - 20) * 0.009, 0.2, 0.97);
/** Pontos esperados da posse. Na 4ª descida, os da melhor escolha entre converter, chutar e devolver. */
export function pontosEsperados(ball: number, down: number, toGo: number): number {
  if (ball >= 100) return 6.95;
  if (down <= 1) return epPrimeira(ball);
  if (down < 4) return epPrimeira(ball) - (down === 2 ? 0.25 : 0.8) - Math.max(0, toGo - (down === 2 ? 7 : 4)) * 0.08;
  const p = clamp(0.68 - toGo * 0.05, 0.12, 0.65), fg = chanceFg(117 - ball);
  return Math.max(
    p * epPrimeira(Math.min(100, ball + toGo)) - (1 - p) * epPrimeira(100 - ball),
    fg ? fg * (3 - epPrimeira(27)) - (1 - fg) * epPrimeira(100 - ball) : -9,
    ball < 65 ? -epPrimeira(clamp(100 - ball - 42, 12, 80)) : -9);
}
/** Chance de vitória (0 a 100) com `saldo` pontos de vantagem esperada e `resta` segundos de jogo. */
export const chanceVitoria = (saldo: number, resta: number) => 100 / (1 + Math.exp(-1.7 * saldo / (13 * Math.sqrt(Math.max(0, resta) / 3600) + 0.9)));

export interface DecisaoFeita {
  tipo: DecisionPoint['tipo']; call: PlayCall; clock: number; meu: number; deles: number;
  down: number; toGo: number; ball: number; fgDist: number;
  /** quanto a chance de vitória mudou até o lance seguinte, em pontos percentuais */
  delta: number; lance?: string;
}
/** n chamadas, saldo na chance de vitória, quantas ajudaram e quantas custaram */
export interface PlacarDecisao { n: number; soma: number; boas: number; ruins: number }
export interface ResumoDecisoes { n: number; soma: number; boas: DecisaoFeita[]; ruins: DecisaoFeita[]; grupos?: Record<string, PlacarDecisao> }
const nomeGrupo = (d: DecisaoFeita) => d.tipo === '4th' ? (d.call === 'fg' ? 'Field goal' : d.call === 'punt' ? 'Punt' : d.call === 'fake_punt' ? 'Fake punt' : 'Conversão na 4ª descida')
  : d.tipo === 'ultimo' && d.call === 'fg' ? 'Field goal' : d.tipo === 'dois' ? '1 ou 2 pontos' : d.tipo === 'onside' ? 'Kickoff no fim' : d.tipo === 'desafio' ? 'Desafio'
  : d.tipo === 'play' ? 'Ataque pelo playbook' : d.tipo === 'def' ? 'Defesa pelo playbook' : 'Jogada nos minutos finais';
/** Soma os números de uma partida aos da temporada. */
export function somarGrupos(base: Record<string, PlacarDecisao>, novo: Record<string, PlacarDecisao>) {
  for (const [k, v] of Object.entries(novo)) { const b = (base[k] ??= { n: 0, soma: 0, boas: 0, ruins: 0 }); b.n += v.n; b.soma += v.soma; b.boas += v.boas; b.ruins += v.ruins; }
}
export interface DecisoesAno { ano: number; jogos: number; grupos: Record<string, PlacarDecisao> }

/* ---------- quais perguntas o jogo faz ---------- */
export type Pergunta = 'quarta' | 'final' | 'fim' | 'tempo' | 'intervalo' | 'desafio' | 'lesao' | 'chutes';
export const PERGUNTAS: Record<Pergunta, { label: string; tipos: DecisionPoint['tipo'][] }> = {
  quarta: { label: '4ª descida', tipos: ['4th'] },
  final: { label: 'Field goal nos últimos segundos', tipos: ['ultimo'] },
  fim: { label: 'Jogadas nos minutos finais', tipos: ['two_min'] },
  tempo: { label: 'Timeouts', tipos: ['timeout'] },
  intervalo: { label: 'Ajuste do intervalo', tipos: ['intervalo'] },
  desafio: { label: 'Desafios', tipos: ['desafio'] },
  lesao: { label: 'Lesões durante o jogo', tipos: ['lesao'] },
  chutes: { label: 'Sorteio, 2 pontos e onside', tipos: ['sorteio', 'dois', 'onside'] },
};
/** Críticos nasce enxuto: só o que mais pesa. No Completo, tudo vem ligado. */
export const MUDOS_PADRAO: Record<'criticos' | 'completo', Pergunta[]> = { criticos: ['fim', 'tempo', 'desafio', 'lesao'], completo: [] };
/** 4ª descida que merece parar o jogo no modo Críticos: dúvida de verdade no campo deles, ou fim de jogo apertado. */
export const quartaDecisiva = (toGo: number, ball: number, clock: number, saldo: number) =>
  (toGo <= 3 && ball >= 55 && clock >= 1800) || (toGo <= 2 && ball >= 60) || (clock >= 3000 && saldo <= 0 && saldo >= -8 && toGo <= 12) || clock >= 3600;
export const perguntaDe = (t: DecisionPoint['tipo']) => (Object.keys(PERGUNTAS) as Pergunta[]).find(k => PERGUNTAS[k].tipos.includes(t));

/* ---------- tendências do rival ---------- */
export interface LanceRival { down: number; tipo: 'run' | 'pass'; yds: number; quem?: string; jogada?: OffPlayId }
export interface Tendencias { downs: { nome: string; corridas: number; passes: number; yds: number }[]; alvo?: { nome: string; n: number; yds: number }; corredor?: { nome: string; n: number; yds: number }; jogadas: { id: OffPlayId; n: number }[] }
export function tendencias(l: LanceRival[]): Tendencias {
  const top = (tipo: 'run' | 'pass') => {
    const m = new Map<string, { nome: string; n: number; yds: number }>();
    for (const x of l) if (x.tipo === tipo && x.quem) { const e = m.get(x.quem) ?? { nome: x.quem, n: 0, yds: 0 }; e.n++; e.yds += x.yds; m.set(x.quem, e); }
    return [...m.values()].sort((a, b) => b.n - a.n || b.yds - a.yds)[0];
  };
  const j = new Map<OffPlayId, number>(); for (const x of l) if (x.jogada) j.set(x.jogada, (j.get(x.jogada) ?? 0) + 1);
  return {
    downs: ([['1ª descida', 1, 1], ['2ª descida', 2, 2], ['3ª e 4ª', 3, 4]] as const).map(([nome, a, b]) => {
      const d = l.filter(x => x.down >= a && x.down <= b);
      return { nome, corridas: d.filter(x => x.tipo === 'run').length, passes: d.filter(x => x.tipo === 'pass').length, yds: d.length ? Math.round(d.reduce((t, x) => t + x.yds, 0) / d.length * 10) / 10 : 0 };
    }),
    alvo: top('pass'), corredor: top('run'), jogadas: [...j].map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n).slice(0, 3),
  };
}
export function resumirDecisoes(l: DecisaoFeita[]): ResumoDecisoes | undefined {
  if (!l.length) return undefined;
  const o = [...l].sort((a, b) => b.delta - a.delta), grupos: Record<string, PlacarDecisao> = {};
  for (const d of l) somarGrupos(grupos, { [nomeGrupo(d)]: { n: 1, soma: d.delta, boas: d.delta > 0 ? 1 : 0, ruins: d.delta < 0 ? 1 : 0 } });
  return { n: l.length, soma: Math.round(l.reduce((t, x) => t + x.delta, 0)), boas: o.filter(x => x.delta >= 2).slice(0, 4), ruins: o.reverse().filter(x => x.delta <= -2).slice(0, 4), grupos };
}

/* ---------- intervalo ---------- */
export interface MeioTempo { passe: number; corrida: number; sacksSofridos: number; tos: number }
export interface AjusteIntervalo { foco: FocoPlano | null; certo: boolean }
/** O quanto o 1º tempo pede cada ajuste. A partir de 1, ele acerta o problema (ou a força) do jogo. */
export function leituraIntervalo(meu: MeioTempo, deles: MeioTempo): Record<FocoPlano, number> {
  return {
    parar_corrida: deles.corrida / 65, parar_passe: deles.passe / 130, pressao: deles.passe / 190 + (deles.sacksSofridos ? 0 : 0.35),
    impor_corrida: meu.corrida / 75, atacar_alto: meu.passe / 150, proteger_qb: meu.sacksSofridos / 2,
  };
}
export function melhorAjuste(l: Record<FocoPlano, number>): FocoPlano { return (Object.keys(FOCOS) as FocoPlano[]).sort((a, b) => l[b] - l[a])[0]; }
