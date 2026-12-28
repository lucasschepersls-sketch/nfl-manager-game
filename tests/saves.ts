/** Gera os saves que os testes de tela abrem: um por fase da temporada. Uso: npm run test:saves -- --seed 1 */
import { mkdirSync, writeFileSync } from 'fs';
import { arg, mundos } from './base';

const seed = +arg('seed', '1'), dir = `.test/saves-${seed}`;
mkdirSync(dir, { recursive: true });
for (const [fase, game] of mundos(seed)) {
  // nos playoffs o seu time precisa ter jogo
  const po = game.matches.filter(m => m.fase === 'PO' && !m.jogada);
  if (fase === 'playoffs' && !po.some(m => m.casa === game.userTeam || m.fora === game.userTeam)) game.userTeam = po[0].casa;
  writeFileSync(`${dir}/${fase}.json`, JSON.stringify({ format: 'tagm-save', version: 1, game }));
}
console.log(`✓ saves da semente ${seed} em ${dir}`);
