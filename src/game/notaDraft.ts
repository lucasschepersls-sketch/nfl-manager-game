/** Nota do draft: a do dia, pela projeção, e a revista três temporadas depois, pelo que cada jogador virou. */
import { notify } from './messaging';
import type { GameState, Player } from './types';

export type NotaClasse = 'A' | 'B' | 'C' | 'D' | 'F';
export interface EscolhaClasse { id: string; nome: string; pos: string; round: number; pick: number; ovr: number; pot: number; /** revisão: nota final do jogador e o saldo contra o esperado da escolha */ fim?: { ovr: number | null; onde: string | null; saldo: number } }
export interface ClasseDraft { ano: number; teamId: string; escolhas: EscolhaClasse[]; notaDia: NotaClasse; notaFinal?: NotaClasse; perdeu?: { nome: string; pos: string; pick: number; ovr: number; no: string } }

/** A classe do draft de 2027 joga 2028, 2029 e 2030; a revisão sai no fim da terceira. */
export const ANOS_REVISAO = 3;
const BASE = 56, JANELA = 14;
const CORTES: [number, NotaClasse][] = [[1.2, 'A'], [1.05, 'B'], [0.88, 'C'], [0.7, 'D']];
const nota = (r: number): NotaClasse => CORTES.find(c => r >= c[0])?.[1] ?? 'F';
const pontos = (v: number) => Math.max(0, v - BASE);
/** No dia, metade é o que já joga e metade o teto. */
const projecao = (p: { ovr: number; pot: number }) => (p.ovr + p.pot) / 2;

const todos = (s: GameState) => [...s.players, ...s.faPool];
/** Quanto rendeu, em média, quem saiu perto dessa escolha no mesmo ano. Quem já deixou a liga conta zero. */
function regua(s: GameState, ano: number, valor: (p: Player) => number) {
  const l = todos(s).filter(p => p.draft?.ano === ano).map(p => ({ pick: p.draft!.pick, v: pontos(valor(p)) })), ultima = Math.max(224, ...l.map(x => x.pick));
  return (pick: number) => { const a = Math.max(1, pick - JANELA), b = Math.min(ultima, pick + JANELA); return Math.max(1.5, l.filter(x => x.pick >= a && x.pick <= b).reduce((t, x) => t + x.v, 0) / (b - a + 1)); };
}

/** Fim do Draft: guarda a sua classe com a nota do dia. */
export function guardarClasse(s: GameState): ClasseDraft | null {
  const ano = s.settings.temporada, meus = todos(s).filter(p => p.draft?.ano === ano && p.draft.teamId === s.userTeam).sort((a, b) => a.draft!.pick - b.draft!.pick);
  s.classesDraft = (s.classesDraft ?? []).filter(c => !(c.ano === ano && c.teamId === s.userTeam));
  if (!meus.length) return null;
  const esp = regua(s, ano, projecao);
  const c: ClasseDraft = { ano, teamId: s.userTeam, notaDia: nota(meus.reduce((t, p) => t + pontos(projecao(p)), 0) / meus.reduce((t, p) => t + esp(p.draft!.pick), 0)),
    escolhas: meus.map(p => ({ id: p.id, nome: p.nome, pos: p.pos, round: p.draft!.round, pick: p.draft!.pick, ovr: p.ovr, pot: p.pot })) };
  s.classesDraft.push(c); return c;
}

/** Como a classe está hoje. Serve para a parcial na tela e para a nota final. */
export function reverClasse(s: GameState, c: ClasseDraft): ClasseDraft {
  if (c.notaFinal) return c;
  const lista = todos(s), esp = regua(s, c.ano, p => p.ovr);
  const escolhas = c.escolhas.map(e => { const p = lista.find(x => x.id === e.id); return { ...e, fim: { ovr: p?.ovr ?? null, onde: p?.teamId ?? null, saldo: Math.round(pontos(p?.ovr ?? 0) - esp(e.pick)) } }; });
  const r = escolhas.reduce((t, e) => t + pontos(e.fim.ovr ?? 0), 0) / escolhas.reduce((t, e) => t + esp(e.pick), 0);
  // quem saiu nas dez escolhas seguintes à sua primeira e virou bem melhor
  const e0 = escolhas[0], meus = new Set(c.escolhas.map(e => e.id));
  const m = lista.filter(p => p.draft?.ano === c.ano && p.draft.pick > e0.pick && p.draft.pick <= e0.pick + 10 && !meus.has(p.id)).sort((a, b) => b.ovr - a.ovr)[0];
  return { ...c, escolhas, notaFinal: nota(r), perdeu: m && m.ovr >= (e0.fim.ovr ?? 50) + 5 ? { nome: m.nome, pos: m.pos, pick: m.draft!.pick, ovr: m.ovr, no: m.draft!.teamId } : undefined };
}
export const anosDaClasse = (s: GameState, c: ClasseDraft) => s.settings.temporada - c.ano;

/** Fim de temporada, antes de o elenco envelhecer: fecha as classes que completaram três anos. */
export function revisarClasses(s: GameState) {
  s.classesDraft = s.classesDraft?.map(c => {
    if (c.notaFinal || anosDaClasse(s, c) < ANOS_REVISAO) return c;
    const f = reverClasse(s, c), melhor = [...f.escolhas].sort((a, b) => b.fim!.saldo - a.fim!.saldo)[0], pior = [...f.escolhas].sort((a, b) => a.fim!.saldo - b.fim!.saldo)[0];
    if (c.teamId === s.userTeam) notify(s, { category: 'front_office', priority: 'normal', sender: 'Diretor de scouting', senderIcon: '📋', subject: `Draft de ${c.ano}, três anos depois: nota ${f.notaFinal}`,
      body: [`No dia, a nota foi ${c.notaDia}. Hoje é ${f.notaFinal}.`, melhor.fim!.saldo > 2 ? `Maior acerto: ${melhor.nome} (${melhor.pos}, escolha ${melhor.pick}), OVR ${melhor.fim!.ovr}.` : '', pior.fim!.saldo < -2 ? `Maior erro: ${pior.nome} (${pior.pos}, escolha ${pior.pick})${pior.fim!.ovr ? `, OVR ${pior.fim!.ovr}` : ', fora da liga'}.` : '',
        f.perdeu ? `Você passou por ${f.perdeu.nome} (${f.perdeu.pos}, escolha ${f.perdeu.pick}), hoje OVR ${f.perdeu.ovr}.` : ''].filter(Boolean).join('\n'), availableActions: [{ id: 'goto-drafts', label: 'Ver os drafts', kind: 'goto', screen: 'drafts-carreira' }] });
    return f;
  });
}
