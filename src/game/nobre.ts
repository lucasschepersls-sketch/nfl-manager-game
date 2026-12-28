/**
 * Horário nobre: o jogo de abertura do campeão e as noites de quinta, domingo e segunda.
 * A grade sai pela campanha do ano anterior; do meio da temporada em diante a liga troca o horário
 * de domingo e segunda (a "flex schedule"), avisando com uma semana de antecedência.
 */
import type { GameState, Match } from './types';
import { notify, interessa, publishNews } from './messaging';
import { teamById, teamStrength } from './season';
import { computeStandings } from './tiebreakers';
import { emJogo } from './corrida';

export type Nobre = 'abertura' | 'qui' | 'dom' | 'seg' | 'sab' | 'sab2';
export const NOBRE: Record<Nobre, { nome: string; quando: string }> = {
  abertura: { nome: 'Jogo de abertura', quando: 'quinta à noite' },
  qui: { nome: 'Quinta à noite', quando: 'quinta, 21:15' },
  dom: { nome: 'Domingo à noite', quando: 'domingo, 21:20' },
  seg: { nome: 'Segunda à noite', quando: 'segunda, 21:15' },
  // só na semana 18
  sab: { nome: 'Sábado decisivo', quando: 'sábado, 18:30' },
  sab2: { nome: 'Sábado decisivo', quando: 'sábado, 22:00' },
};
/** 2026 abriu na quarta, porque a quinta era do jogo na Austrália. */
export const quandoNobre = (m: Match) => m.nobre === 'abertura' && m.id.endsWith('-2026') ? 'quarta à noite' : NOBRE[m.nobre!].quando;

/** Máximo de aparições por time na grade; as trocas de horário permitem mais uma. */
const MAX = 6;
const sorteio = (t: string) => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return ((h >>> 0) % 100000) / 100000; };
const joga = (m: Match, id: string) => m.casa === id || m.fora === id;
const naQuinta = (m: Match) => m.nobre === 'qui' || m.nobre === 'abertura' || m.feriado === 'detroit' || m.feriado === 'dallas' || m.feriado === 'noite' || m.feriado === 'vespera';
const livre = (m: Match) => !m.sede && !m.feriado && !m.nobre && !m.jogada;

/** Marca a grade das semanas `de` a 17. A semana 18 só é definida na véspera. */
export function marcarNobre(ms: Match[], rank: (id: string) => number, de = 1) {
  const reg = ms.filter(m => m.fase === 'REG'), usos = new Map<string, number>(), quintas = new Map<string, number>();
  const n = (mapa: Map<string, number>, m: Match) => (mapa.get(m.casa) ?? 0) + (mapa.get(m.fora) ?? 0);
  const conta = (mapa: Map<string, number>, m: Match) => { for (const t of [m.casa, m.fora]) mapa.set(t, (mapa.get(t) ?? 0) + 1); };
  for (const m of reg) if (m.feriado || m.nobre) { conta(usos, m); if (naQuinta(m)) conta(quintas, m); }
  const vizinho = (m: Match, d: number, teste: (x: Match) => boolean) => reg.some(x => x.rodada === m.rodada + d && teste(x) && (joga(x, m.casa) || joga(x, m.fora)));
  for (let w = de; w <= 17; w++) {
    const semana = reg.filter(m => m.rodada === w), feriado = semana.some(m => m.feriado);
    for (const slot of (feriado || w === 1 ? ['dom', 'seg'] : ['qui', 'dom', 'seg']) as Nobre[]) {
      const nota = (m: Match) => {
        const q = 8 - rank(m.casa) - rank(m.fora) + sorteio(m.id + slot) * 2.5;
        // quinta roda a liga inteira; domingo e segunda ficam com quem está em alta
        return slot === 'qui' ? q * 0.4 - n(quintas, m) * 3 : q - n(usos, m) * 0.7;
      };
      const l = semana.filter(m => livre(m) && [m.casa, m.fora].every(t => (usos.get(t) ?? 0) < MAX)
        && (slot !== 'qui' || !vizinho(m, -1, x => x.nobre === 'seg' || !!x.sede)) && (slot !== 'seg' || !vizinho(m, 1, naQuinta)));
      const m = l.sort((a, b) => nota(b) - nota(a))[0];
      if (m) { m.nobre = slot; conta(usos, m); if (slot === 'qui') conta(quintas, m); }
    }
  }
}

/** Interesse de um jogo agora: campanha dos dois, força e equilíbrio. */
export function interesse(s: GameState, m: Match, tab = computeStandings(s)): number {
  const wp = (id: string) => tab.get(id)?.winPct ?? 0.5, a = wp(m.casa), b = wp(m.fora);
  return (a + b) * 10 - Math.abs(a - b) * 4 + (teamStrength(s, m.casa) + teamStrength(s, m.fora)) * 0.04;
}

/** No começo da semana: troca o horário da próxima, se houver jogo bem melhor, e fecha a semana 18. */
export function revisarNobre(s: GameState) {
  const { fase, semana } = s.settings;
  if (fase !== 'REG') return;
  const reg = s.matches.filter(m => m.fase === 'REG');
  if (semana < 18 && !reg.some(m => m.nobre)) {   // save de antes desta grade
    const ord = [...computeStandings(s).entries()].sort((a, b) => b[1].winPct - a[1].winPct).map(x => x[0]);
    marcarNobre(s.matches, id => 1 + Math.floor(Math.max(0, ord.indexOf(id)) / 8), semana); return;
  }
  if (semana === 18) { fecharSemana18(s, reg.filter(m => m.rodada === 18)); return; }
  const tab = computeStandings(s), alvo = semana + 1, slots: Nobre[] = [];
  if ((alvo >= 11 && alvo <= 17) || (alvo >= 5 && alvo <= 10 && reg.filter(m => m.flex && m.nobre === 'dom' && m.rodada <= 10).length < 2)) slots.push('dom');
  if (alvo >= 12 && alvo <= 17) slots.push('seg');
  for (const slot of slots) {
    const jogos = reg.filter(m => m.rodada === alvo), atual = jogos.find(m => m.nobre === slot);
    if (!atual || atual.flex) continue;
    const usos = (t: string) => reg.filter(m => (m.nobre || m.feriado) && joga(m, t)).length;
    const cands = jogos.filter(m => livre(m) && !m.flex && [m.casa, m.fora].every(t => usos(t) <= MAX) && (slot !== 'seg' || !reg.some(x => x.rodada === alvo + 1 && naQuinta(x) && (joga(x, m.casa) || joga(x, m.fora)))));
    const novo = cands.map(m => ({ m, i: interesse(s, m, tab) })).sort((a, b) => b.i - a.i)[0];
    if (!novo || novo.i - interesse(s, atual, tab) < 6) continue;
    novo.m.nobre = slot; novo.m.flex = true;
    atual.nobre = undefined; atual.flex = true;
    const nome = (m: Match) => `${teamById(s, m.fora).sigla} @ ${teamById(s, m.casa).sigla}`, quando = NOBRE[slot].nome.toLowerCase();
    if (interessa(s, [novo.m.casa, novo.m.fora, atual.casa, atual.fora])) publishNews(s, 'NOVO HORÁRIO', `${nome(novo.m)} vai para ${quando} na semana ${alvo}, no lugar de ${nome(atual)}.`, { teamIds: [novo.m.casa, novo.m.fora] });
    const meu = [novo.m, atual].find(m => m && joga(m, s.userTeam)); if (!meu) continue;
    const op = teamById(s, meu.casa === s.userTeam ? meu.fora : meu.casa), entrou = meu === novo.m;
    notify(s, { category: 'front_office', priority: 'normal', sender: 'NFL', senderIcon: '📺', subject: entrou ? `Seu jogo da semana ${alvo} foi para ${quando}` : `Seu jogo da semana ${alvo} saiu do horário nobre`,
      body: entrou ? `A liga quer ${op.cidade} ${op.nome} e o seu time em horário nobre. Vencer rende +1 de moral.` : `A liga trocou o seu jogo contra ${op.cidade} ${op.nome} por ${nome(novo.m)}. Ele passa para domingo à tarde.` });
  }
}

/** Véspera da semana 18: o jogo que mais decide fecha o domingo à noite, e os dois seguintes vão para o sábado. */
function fecharSemana18(s: GameState, jogos: Match[]) {
  if (jogos.some(m => m.jogada || m.nobre === 'sab')) return;
  const tab = computeStandings(s), peso = emJogo(s), ord = jogos.filter(m => livre(m)).map(m => ({ m, i: (peso.get(m.casa) ?? 0) + (peso.get(m.fora) ?? 0) + interesse(s, m, tab) * 0.3 })).sort((a, b) => b.i - a.i).map(x => x.m);
  const slots = (['dom', 'sab2', 'sab'] as Nobre[]).filter(x => !jogos.some(m => m.nobre === x)), nome = (m: Match) => `${teamById(s, m.fora).sigla} @ ${teamById(s, m.casa).sigla}`;
  const mudou = slots.flatMap(slot => { const m = ord.shift(); if (!m) return []; m.nobre = slot; m.flex = true; return [m]; });
  const sab = jogos.filter(m => m.nobre === 'sab' || m.nobre === 'sab2'), dom = jogos.find(m => m.nobre === 'dom');
  publishNews(s, 'SEMANA 18', `A liga define a última semana: ${sab.map(nome).join(' e ')} no sábado${dom ? `, e ${nome(dom)} fecha a temporada regular no domingo à noite` : ''}.`, { teamIds: mudou.flatMap(m => [m.casa, m.fora]) });
  const meu = mudou.find(m => joga(m, s.userTeam)); if (!meu) return;
  const op = teamById(s, meu.casa === s.userTeam ? meu.fora : meu.casa);
  notify(s, { category: 'front_office', priority: 'normal', sender: 'NFL', senderIcon: '📺', subject: meu.nobre === 'dom' ? 'Seu jogo fecha a temporada regular' : 'Seu último jogo é no sábado', body: `A liga marcou o seu jogo contra ${op.cidade} ${op.nome} para ${NOBRE[meu.nobre!].quando}. Vencer rende +1 de moral. A tela Classificação mostra o que cada time precisa.`,
    availableActions: [{ id: 'goto_class', label: 'Ver o que cada time precisa', kind: 'goto', screen: 'classificacao' }] });
}
