/** Pente fino completo, igual ao do GitHub. Uso: npm test   (ou npm test -- --so partida,telas) */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';

const i = process.argv.indexOf('--so'), so = i > 0 ? process.argv[i + 1].split(',') : null;
const telas = ['telas-a', 'telas-b', 'macaco-a', 'macaco-b', 'jogo', 'velocidade', 'carreira', 'estreia', 'conta'];
/** nome, comando, de quem depende, peso (navegador ocupa mais a máquina) */
const ETAPAS = [
  ['tipos', 'npm run typecheck'],
  ['build', 'npm run test:build'],
  ['saves', 'npm run test:saves'],
  ['partida', 'npm run test:partida'],
  ['rodada', 'npm run test:rodada'],
  ['assistente', 'npm run test:assistente'],
  ['avisos', 'npm run test:avisos'],
  ['temporadas-1', 'npm run sim -- --seeds 1 --seasons 3'],
  ['temporadas-2', 'npm run sim -- --seeds 2 --team buf --seasons 3'],
  ['telas-a', 'npm run test:telas -- --fases pre,regular,reta,playoffs,ano2 --porta 4201', ['build', 'saves'], 2],
  ['telas-b', 'npm run test:telas -- --fases off1,off2,draft,off4 --porta 4202', ['build', 'saves'], 2],
  ['macaco-a', 'npm run test:macaco -- --fases pre,regular,reta,playoffs,ano2 --porta 4203', ['build', 'saves'], 2],
  ['macaco-b', 'npm run test:macaco -- --fases off1,off2,draft,off4 --porta 4204', ['build', 'saves'], 2],
  ['jogo', 'npm run test:jogo', ['build', 'saves'], 2],
  ['velocidade', 'npm run test:velocidade', ['build', 'saves', 'telas-a', 'telas-b', 'macaco-a', 'macaco-b', 'jogo', 'carreira', 'estreia', 'conta'], 4],   // por último e sozinha, para medir direito
  ['carreira', 'node e2e/smoke.cjs', ['build'], 2],
  ['estreia', 'npm run test:estreia', ['build'], 2],
  ['conta', 'npm run test:conta', ['build', 'saves'], 1],
];
const quer = n => !so || so.some(s => n.startsWith(s)) || (['build', 'saves'].includes(n) && so.some(s => telas.some(t => t.startsWith(s))));
const fila = ETAPAS.filter(e => quer(e[0])), feito = new Map(), VAGAS = Math.max(2, availableParallelism());
let uso = 0;
await new Promise(ok => {
  const passo = () => {
    if (!fila.length && !uso) return ok();
    for (let k = 0; k < fila.length; k++) {
      const [nome, cmd, dep = [], peso = 1] = fila[k];
      if (dep.some(d => ['build', 'saves'].includes(d) && feito.get(d) === false)) { feito.set(nome, false); console.log(`– ${nome}: não rodou, falta ${dep.join(' e ')}`); fila.splice(k--, 1); continue; }
      if (dep.some(d => !feito.has(d) && ETAPAS.some(e => e[0] === d && quer(d))) || (uso && uso + peso > VAGAS)) continue;
      fila.splice(k--, 1); uso += peso;
      const t0 = Date.now(), p = spawn(cmd, { shell: true }); let txt = '';
      p.stdout.on('data', d => { txt += d; }); p.stderr.on('data', d => { txt += d; });
      p.on('close', c => {
        uso -= peso; feito.set(nome, c === 0); console.log(`${c ? '✗' : '✓'} ${nome} (${Math.round((Date.now() - t0) / 1000)} s)`);
        if (c) console.log(txt.split('\n').filter(l => /✗|^- |error|Error/.test(l)).slice(0, 20).join('\n') || txt.slice(-1500));
        passo();
      });
    }
    if (!fila.length && !uso) ok();
  };
  passo();
});
const ruins = [...feito].filter(([, v]) => !v).map(([n]) => n);
console.log(ruins.length ? `\n✗ falhou: ${ruins.join(', ')}` : `\n✓ pente fino completo: ${feito.size} etapas`);
process.exit(ruins.length ? 1 : 0);
