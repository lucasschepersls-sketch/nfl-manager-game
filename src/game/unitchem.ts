/** Química por unidade: titulares que jogam juntos há mais tempo se entendem melhor. */
import type { Player, Pos } from './types';

export interface UnitChem { k: 'ol' | 'passe' | 'secundaria' | 'frente'; label: string; score: number; anos: number; bonus: number }

/** Tempo juntos em anos, contando os jogos desta temporada. */
const tempo = (p: Player) => p.anosNoTime + Math.min(p.stats.jogos, 17) / 17;

const titulares = (ps: Player[], pos: Pos[], n: number) =>
  ps.filter(p => pos.includes(p.pos) && p.lesao === 0 && (p.status !== 'PS' && p.status !== 'IR'))
    .sort((a, b) => (a.status === 'TIT' ? 0 : 1) - (b.status === 'TIT' ? 0 : 1) || b.ovr - a.ovr).slice(0, n);

/** Média, entre pares do grupo, dos anos em que os dois estão juntos. */
function parJunto(g: Player[]): number {
  if (g.length < 2) return 0;
  let soma = 0, n = 0;
  for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) { soma += Math.min(tempo(g[i]), tempo(g[j])); n++; }
  return soma / n;
}

const mk = (k: UnitChem['k'], label: string, anos: number): UnitChem => {
  const score = Math.round(Math.max(10, Math.min(99, 25 + anos * 17)));
  // de −1,2 (grupo novo) a +2 de rating (grupo junto há 4+ anos)
  const bonus = Math.max(-1.2, Math.min(2, (anos - 1) * 0.8));
  return { k, label, score, anos: Math.round(anos * 10) / 10, bonus };
};

export function unitChemistry(ps: Player[]): UnitChem[] {
  const ol = titulares(ps, ['OL'], 5);
  const qb = titulares(ps, ['QB'], 1)[0];
  const alvos = titulares(ps, ['WR', 'TE'], 3);
  const sec = titulares(ps, ['CB', 'S'], 4);
  const frente = titulares(ps, ['DL', 'LB'], 7);
  const passe = qb && alvos.length ? alvos.reduce((a, p) => a + Math.min(tempo(qb), tempo(p)), 0) / alvos.length : 0;
  return [
    mk('ol', 'Linha ofensiva', parJunto(ol)),
    mk('passe', 'QB e recebedores', passe),
    mk('secundaria', 'Secundária', parJunto(sec)),
    mk('frente', 'Frente defensiva', parJunto(frente)),
  ];
}
