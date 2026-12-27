/** Retrospectiva: o que ficou de cada temporada (gráfico, momentos, promessas e conflitos). */
import { tempoFora } from './injuries';
import { guardarTemporada } from './linhaTempo';
import type { GameState } from './types';
import type { ResumoSemana } from './resumoSemana';
import { avaliarTrocas, type BalancoTrocas } from './balanco';

export type SemanaRetro = Pick<ResumoSemana, 'fase' | 'semana' | 'jogo'> & { moral: number; nota?: number };
export interface Momento { quando: string; txt: string; tom: 'bom' | 'ruim' | 'neutro' }
export interface Retrospectiva {
  ano: number; teamId: string; v: number; d: number; e: number; fim?: string;
  semanas: SemanaRetro[]; momentos: Momento[];
  promessas: { nome: string; tipo: 'snaps' | 'contrato'; ok: boolean }[];
  conflitos: { a: string; b: string; fim: string }[];
  trocas?: BalancoTrocas;
}
const MAX_ANOS = 10;

export const rotuloSemana = (r: { fase: string; semana: number }) => `${r.fase === 'PRE' ? 'P' : r.fase === 'PO' ? 'PO' : 'S'}${r.semana}`;
/** Depois da eliminação não há mais jogo: corta as semanas finais de playoffs em que só os outros jogaram. */
const semCauda = (l: ResumoSemana[]) => { let n = l.length; while (n && l[n - 1].fase === 'PO' && !l[n - 1].jogo) n--; return l.slice(0, n); };
export const paraRetro = (l: ResumoSemana[]): SemanaRetro[] => semCauda(l).map(r => ({ fase: r.fase, semana: r.semana, jogo: r.jogo, moral: r.moral.para, nota: r.diretoria?.nota }));

function momentosDe(s: GameState, l: ResumoSemana[]): Momento[] {
  const sig = (id: string) => s.teams.find(t => t.id === id)?.sigla ?? id;
  const jogos = l.filter(r => r.jogo && r.fase !== 'PRE').map(r => ({ r, j: r.jogo!, saldo: r.jogo!.meu - r.jogo!.deles }));
  const out: (Momento & { i: number })[] = [];
  const add = (r: ResumoSemana, txt: string, tom: Momento['tom']) => out.push({ i: l.indexOf(r), quando: rotuloSemana(r), txt, tom });
  if (jogos.length) {
    const melhor = jogos.reduce((a, b) => b.saldo > a.saldo ? b : a), pior = jogos.reduce((a, b) => b.saldo < a.saldo ? b : a);
    if (melhor.saldo > 0) add(melhor.r, `Maior vitória: ${melhor.j.meu} a ${melhor.j.deles} contra o ${sig(melhor.j.opp)}`, 'bom');
    if (pior.saldo < 0) add(pior.r, `Pior derrota: ${pior.j.meu} a ${pior.j.deles} contra o ${sig(pior.j.opp)}`, 'ruim');
    for (const v of [true, false]) {
      let n = 0, best = 0, fim: ResumoSemana | null = null;
      for (const x of jogos) { n = (v ? x.saldo > 0 : x.saldo < 0) ? n + 1 : 0; if (n > best) { best = n; fim = x.r; } }
      if (best >= 3 && fim) add(fim, `${best} ${v ? 'vitórias' : 'derrotas'} seguidas`, v ? 'bom' : 'ruim');
    }
  }
  const mud = l.filter(r => r.fase !== 'PRE').map(r => ({ r, d: r.moral.para - r.moral.de }));
  if (mud.length) {
    const alta = mud.reduce((a, b) => b.d > a.d ? b : a), queda = mud.reduce((a, b) => b.d < a.d ? b : a);
    if (alta.d >= 4) add(alta.r, `A moral do elenco subiu ${alta.d} pontos na semana`, 'bom');
    if (queda.d <= -4) add(queda.r, `A moral do elenco caiu ${-queda.d} pontos na semana`, 'ruim');
  }
  const les = l.flatMap(r => r.lesoes.map(x => ({ r, x }))).filter(y => y.x.semanas >= 6).sort((a, b) => b.x.semanas - a.x.semanas)[0];
  if (les) add(les.r, `${les.x.nome} (${les.x.pos}) se machucou: fora por ${tempoFora(les.x.semanas)}`, 'ruim');
  const re = s.reuniaoElenco?.ano === s.settings.temporada ? s.reuniaoElenco : undefined;
  const rr = re && l.find(r => r.fase === 'REG' && r.semana === re.semana);
  if (re && rr) add(rr, re.deu ? 'A reunião de elenco virou o clima' : 'A reunião de elenco saiu do controle', re.deu ? 'bom' : 'ruim');
  return out.sort((a, b) => a.i - b.i).map(({ quando, txt, tom }) => ({ quando, txt, tom }));
}

/** Monta a retrospectiva da temporada atual (parcial, se ela ainda não acabou). */
export function montarRetrospectiva(s: GameState): Retrospectiva | null {
  const ano = s.settings.temporada, l = (s.resumos ?? []).filter(r => r.ano === ano);
  if (!l.length) return null;
  let v = 0, d = 0, e = 0;
  for (const m of s.matches) if (m.fase === 'REG' && m.jogada && (m.casa === s.userTeam || m.fora === s.userTeam)) {
    const x = (m.placarCasa! - m.placarFora!) * (m.casa === s.userTeam ? 1 : -1);
    if (x > 0) v++; else if (x < 0) d++; else e++;
  }
  return {
    ano, teamId: s.userTeam, v, d, e, fim: s.historico?.[s.userTeam]?.seasons.find(x => x.temporada === ano)?.playoffFinish,
    semanas: paraRetro(l), momentos: momentosDe(s, l),
    promessas: (s.palavra ?? []).filter(x => x.ano === ano).map(({ nome, tipo, ok }) => ({ nome, tipo, ok })),
    conflitos: [...(s.conflitosFim ?? [])],
    trocas: s.balancoTrocas?.ano === ano ? { nota: s.balancoTrocas.nota, lista: s.balancoTrocas.lista } : avaliarTrocas(s, ano),
  };
}
export function arquivarRetrospectiva(s: GameState) {
  const r = montarRetrospectiva(s);
  if (!r) return;
  s.retros = [...(s.retros ?? []).filter(x => x.ano !== r.ano), r].slice(-MAX_ANOS);
  guardarTemporada(s, r);
}
/** Arquivadas + a temporada em andamento, da mais nova para a mais antiga. */
export function retrospectivas(s: GameState): Retrospectiva[] {
  const l = [...(s.retros ?? [])], atual = l.some(r => r.ano === s.settings.temporada) ? null : montarRetrospectiva(s);
  return [...l, ...(atual ? [atual] : [])].reverse();
}

/** Números comparáveis entre temporadas. `sentido`: 1 = mais é melhor, −1 = menos é melhor. */
export function numerosDe(r: Retrospectiva): { nome: string; v: number | null; sentido: 1 | -1 }[] {
  const reg = r.semanas.filter(x => x.fase === 'REG'), js = reg.filter(x => x.jogo);
  const med = (l: number[]) => l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length * 10) / 10 : null;
  return [
    { nome: 'Vitórias', v: r.v, sentido: 1 },
    { nome: 'Pontos por jogo', v: med(js.map(x => x.jogo!.meu)), sentido: 1 },
    { nome: 'Pontos sofridos por jogo', v: med(js.map(x => x.jogo!.deles)), sentido: -1 },
    { nome: 'Jogos de playoffs', v: r.semanas.filter(x => x.fase === 'PO' && x.jogo).length, sentido: 1 },
    { nome: 'Moral média', v: med(reg.map(x => x.moral)), sentido: 1 },
    { nome: 'Avaliação final da diretoria', v: [...r.semanas].reverse().find(x => x.nota != null)?.nota ?? null, sentido: 1 },
    { nome: 'Promessas cumpridas', v: r.promessas.filter(x => x.ok).length, sentido: 1 },
    { nome: 'Promessas quebradas', v: r.promessas.filter(x => !x.ok).length, sentido: -1 },
    { nome: 'Conflitos', v: r.conflitos.length, sentido: -1 },
  ];
}
