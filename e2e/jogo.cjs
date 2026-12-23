/**
 * Dia de jogo na tela, nos três modos, no computador e no celular: a partida abre, o modo pergunta (ou não) o que prometeu,
 * o placar final é o mesmo no ao vivo e no pós-jogo, os melhores momentos tocam e o resultado entra na campanha.
 * Uso: npm run test:jogo
 */
const path = require('node:path');
const { ROOT, arg, serve, relatorio, abrir, conferir, chromium } = require('./base.cjs');
const seed = arg('seed', '1'), port = +arg('porta', '4183'), rel = relatorio('jogo', `npm run test:jogo -- --seed ${seed}`);
const PC = { width: 1366, height: 860 }, CEL = { width: 390, height: 844 };

async function joga(pg, nome, modo) {
  const btn = (n, o) => pg.getByRole('button', { name: n, ...o }).first();
  // a barra de espaço joga a semana, como na tela inicial
  await pg.keyboard.press('Space'); await pg.waitForTimeout(500);
  if (await btn('Jogar assim mesmo').isVisible().catch(() => false)) await btn('Jogar assim mesmo').click();
  await pg.locator('[data-campo]').waitFor(); pg.onde = `${nome} ao vivo`;
  const som = pg.locator('[data-som]'); rel.ok(await som.getAttribute('aria-pressed') === 'false', 'o som começa desligado', nome);
  await som.click(); await pg.waitForTimeout(200); rel.ok(await som.getAttribute('aria-pressed') === 'true', 'o botão de som liga', nome); await som.click();
  await conferir(pg, rel, pg.onde);
  // rodada ao vivo: os outros jogos no mesmo relógio
  const outros = pg.locator('[data-jogo]'); await outros.first().waitFor(); rel.ok(await outros.count() >= (/playoffs/.test(nome) ? 1 : 8), 'os outros jogos da rodada aparecem', nome);
  let perguntas = 0; const painel = pg.locator('main section[aria-live=polite]').filter({ has: pg.getByRole('button', { name: 'Simular o resto da partida' }) });
  for (let i = 0; i < 60; i++) {
    if (await painel.count()) {
      if (++perguntas > (modo === 'completo' ? 12 : 30)) break;
      pg.onde = `${nome} pergunta ${perguntas}: ${(await painel.locator('h2').first().innerText()).slice(0, 60)}`; await conferir(pg, rel, pg.onde);
      await painel.locator('.grid button:enabled').first().click(); await pg.waitForTimeout(80); continue;
    }
    if (await btn(/Encerrar e ver o pós-jogo/).isVisible().catch(() => false)) break;
    const ir = btn(/Ir à decisão/), prox = btn(/Próximo quarto/);
    if (await ir.isVisible().catch(() => false)) await ir.click(); else if (await prox.isVisible().catch(() => false)) await prox.click(); else await pg.waitForTimeout(150);
    await pg.waitForTimeout(100);
  }
  if (modo === 'assistir') rel.ok(perguntas === 0, 'Assistir nunca para o jogo', `${nome}: ${perguntas} perguntas`);
  if (modo === 'criticos') rel.ok(perguntas <= 12, 'Momentos críticos é enxuto', `${nome}: ${perguntas} perguntas`);
  if (modo === 'completo') rel.ok(perguntas > 12, 'Controle completo pergunta a cada jogada', `${nome}: ${perguntas} perguntas`);
  if (!(await btn(/Encerrar e ver o pós-jogo/).isVisible().catch(() => false))) await btn(/^Simular o resto »/).click();
  await btn(/Encerrar e ver o pós-jogo/).waitFor(); pg.onde = `${nome} fim`; await conferir(pg, rel, pg.onde);
  const placar = async () => (await pg.locator('.score-digit').allInnerTexts()).slice(0, 2).join('–'), aoVivo = await placar();
  await btn('Melhores momentos').click(); const m = pg.locator('[data-momentos]'); await m.waitFor(); pg.onde = `${nome} melhores momentos`; await conferir(pg, rel, pg.onde);
  await m.getByRole('button', { name: /^Ver o lance/ }).first().click(); await pg.waitForTimeout(400);
  rel.ok(await pg.locator('[data-rever]').count() === 1, 'rever um lance mostra o replay', nome); await btn('Voltar ao resultado').click();
  // mapa de lances: todo jogador e papel, sem número quebrado
  await btn('Mapa de lances').click(); const mapa = pg.locator('[data-mapa]'); await mapa.waitFor(); const quem = mapa.locator('select');
  const ids = await quem.locator('option').evaluateAll(o => o.map(x => x.value)); rel.ok(ids.length >= 10, 'o mapa tem os jogadores que tocaram na bola', `${nome}: ${ids.length}`);
  for (const id of ids.slice(0, 4)) { await quem.selectOption(id); pg.onde = `${nome} mapa`; await conferir(pg, rel, pg.onde); rel.ok(/\d+ jardas/.test(await mapa.locator('[data-mapa-resumo]').innerText()), 'o mapa resume o jogador', nome); }
  // box score: rever um touchdown ou turnover no campo
  await btn('Box Score').click(); const box = pg.locator('[data-destaques]'); await box.waitFor(); pg.onde = `${nome} box`; await conferir(pg, rel, pg.onde);
  await box.getByRole('button', { name: /^Rever/ }).first().click(); await pg.waitForTimeout(400); rel.ok(await pg.locator('[data-rever]').count() === 1 && await box.isVisible(), 'rever pelo box mostra o replay e mantém o box', nome); await btn('Voltar ao resultado').click();
  const finais = await outros.evaluateAll(l => l.map(e => [...e.querySelectorAll('b')].map(b => b.textContent).join('-')));
  await btn(/Encerrar e ver o pós-jogo/).click(); await pg.waitForTimeout(900); pg.onde = `${nome} pós-jogo`; await conferir(pg, rel, pg.onde);
  rel.ok(await placar() === aoVivo, 'o placar do pós-jogo é o do ao vivo', `${nome}: ${aoVivo} e ${await placar()}`);
  if (/pré/.test(nome)) return;
  // resumo da rodada: rever o lance de outro jogo no campo
  await btn('Ver a rodada').click(); await pg.locator('[data-rodada]').waitFor(); const jornal = (await pg.locator('main').innerText()).replace(/\s+/g, ' '); for (const f of finais) { const [a, b] = f.split('-'); rel.ok(new RegExp(`\\b${a} @ ${b}\\b`).test(jornal), 'o placar final dos outros jogos é o do jornal', `${nome}: ${f}`); } const rodada = pg.locator('[data-rodada]'); await rodada.waitFor(); await rodada.getByRole('button', { name: /^Ver o lance/ }).first().click();
  await rodada.locator('[data-campo]').waitFor(); await pg.waitForTimeout(900); pg.onde = `${nome} rodada`; await conferir(pg, rel, pg.onde);
}
(async () => {
  const server = await serve(port), browser = await chromium.launch();
  const fila = ['assistir', 'criticos', 'completo'].flatMap(modo => [[modo, 'computador', PC], [modo, 'celular', CEL]]).concat([['assistir', 'playoffs', PC, 'playoffs'], ['criticos', 'pré-temporada', PC, 'pre']]);
  try {
    await Promise.all([0, 1, 2].map(async () => { for (let c; (c = fila.shift());) { const [modo, onde, vp, fase = 'regular'] = c, nome = `${modo} ${onde}`;
      const pg = await abrir(browser, `http://localhost:${port}/`, rel, { nome, vp, modo, save: path.join(ROOT, '.test', `saves-${seed}`, `${fase}.json`) });
      try { await joga(pg, nome, modo); } catch (e) { rel.ok(false, `jogo interrompido: ${e.message.split('\n').slice(0, 2).join(' ')}`, pg.onde); } await pg.context().close(); } }));
  } finally { await browser.close(); server.kill(); }
  process.exit(rel.fim());
})().catch(e => { console.error(e); process.exit(1); });
