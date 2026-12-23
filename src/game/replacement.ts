/* Jogador de reposição: quando o mercado não tem ninguém na posição,
 * o time contrata um veterano de salário mínimo (como os "street free agents" reais). */
import type { Player, Pos } from './types';
import { zeroStats } from './types';
import { Rng, clamp } from './rng';
import { computeOvr, genName } from './data';
import { attrsForOvr } from './realRosters';

let rep = 0;
export function replacementPlayer(pos: Pos, rng: Rng): Player {
  const alvo = rng.int(54, 63);
  const attrs = attrsForOvr(pos, alvo, rng);
  const ovr = computeOvr(pos, attrs);
  const idade = rng.int(25, 31);
  return {
    id: `rep${Date.now().toString(36)}${++rep}`, teamId: null, nome: genName(rng), pos, idade,
    attrs, ovr, pot: ovr + rng.int(0, 3), salario: 0.9, contrato: 1,
    status: 'RES', lesao: 0, lesaoTipo: null, lesaoTotal: 0,
    moral: 65, clutchRating: clamp(65 + rng.int(-5, 5), 0, 100), tag: false, rookie: false,
    jogosCarreira: (idade - 22) * 10, careerProBowls: 0, careerChampionships: 0, anosNoTime: 0,
    stats: zeroStats(), careerStats: zeroStats(),
  };
}
