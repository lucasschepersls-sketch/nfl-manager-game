/**
 * Primeira vez de alguém no jogo, no computador e no celular: escolhe o time, lê as dicas, simula o ano e fecha a offseason
 * só com o botão do topo e "Resolver por mim". Uso: node e2e/estreia.cjs
 */
const { arg, serve, relatorio, abrir, conferir, chromium } = require('./base.cjs');
const port = +arg('porta', '4185'), rel = relatorio('estreia', 'npm run test:estreia');
async function estreia(pg, nome, cel) {
  const b = (n, o) => pg.getByRole('button', { name: n, ...o }).first(), passo = async p => { pg.onde = `${nome} ${p}`; await conferir(pg, rel, pg.onde); };
  await pg.locator('button', { hasText: /^\s*DET\s*$/ }).first().click(); await pg.waitForTimeout(700);
  rel.ok(await pg.getByRole('radio', { name: 'Fácil' }).getAttribute('aria-checked') === 'true', 'o Fácil vem marcado', nome);
  rel.ok(await pg.locator('[data-nivel-time]').isVisible(), 'a tela diz se o time é bom para começar', nome);
  const y = await b(/Assumir o comando/).evaluate(e => e.getBoundingClientRect().top); if (cel) rel.ok(y >= 0 && y < 844, 'no celular a escolha leva até o botão de começar', `${nome} ${y}`);
  await passo('início'); await b(/Assumir o comando/).click(); await pg.locator('[data-dica]').waitFor();
  rel.ok(await pg.evaluate(() => scrollY) === 0, 'a carreira começa no topo da página', nome);
  rel.ok(await pg.locator('#dobra-preparar [aria-expanded]').getAttribute('aria-expanded') === 'false', 'a preparação começa recolhida', nome);
  rel.ok(await pg.evaluate(() => document.body.scrollHeight) < (cel ? 1700 : 1200), 'a tela inicial é curta', nome); await passo('visão geral');
  // dispensar a dica vale para sempre; a comissão devolve a tarefa quando o usuário mexe
  await b('Entendi').click(); rel.ok(!(await pg.locator('[data-dica=home-pre]').count()), 'a dica some', nome);
  await b(/Comissão e dificuldade/).click(); const caixas = pg.locator('#dobra-assistente input[type=checkbox]'); rel.ok(await caixas.count() === 5 && await caixas.first().isChecked(), 'a comissão começa cuidando de tudo', nome);
  await caixas.first().click(); rel.ok(!(await caixas.first().isChecked()), 'dá para assumir uma tarefa', nome); await caixas.first().click();
  await pg.getByRole('radio', { name: 'Difícil' }).click(); rel.ok(await pg.getByRole('radio', { name: 'Difícil' }).getAttribute('aria-checked') === 'true', 'a dificuldade muda no meio da carreira', nome); await pg.getByRole('radio', { name: 'Fácil' }).click(); await passo('comissão');
  await b('Aceitar').click(); await pg.waitForTimeout(300); rel.ok(await pg.getByRole('button', { name: 'Negociar' }).count() === 0, 'aceitar a meta do dono resolve em um clique', nome);
  // ajuda
  await pg.evaluate(() => window.dispatchEvent(new CustomEvent('tagm-ajuda', { detail: 'RFA' }))); await pg.getByRole('dialog').waitFor(); rel.ok(/restrito/.test(await pg.getByRole('dialog').innerText()), 'a ajuda explica a sigla', nome); await passo('ajuda'); await pg.keyboard.press('Escape');
  // simular a semana volta direto à visão geral
  if (cel) { await b('Simular várias semanas').click(); await pg.getByRole('menuitem', { name: /Simular a semana/ }).click(); } else await pg.locator('[data-simular]').click();
  await pg.getByText('Sua semana').waitFor(); rel.ok(await pg.locator('#dobra-preparar').count() === 1, 'simular leva direto à próxima semana', nome); await passo('semana 2');
  // parar no meio e seguir até o fim
  await b('Simular várias semanas').click(); await pg.getByRole('menuitem', { name: /playoffs/i }).click(); await pg.locator('[data-simulando]').waitFor(); await b('Parar aqui').click(); await pg.locator('[data-simulando]').waitFor({ state: 'detached' });
  rel.ok(await pg.locator('#dobra-preparar').count() === 1, 'dá para parar a simulação', nome); await passo('simulação parada');
  await b('Simular várias semanas').click(); await pg.getByRole('menuitem', { name: /temporada/i }).last().click(); await pg.locator('[data-simulando]').waitFor(); await passo('simulando');
  await pg.locator('[data-simulando]').waitFor({ state: 'detached', timeout: 60000 }); await passo('fim da temporada');
  // offseason só com o botão do topo
  const topo = pg.locator('header [data-avancar]'); await topo.click(); await pg.locator('[data-guia-off]').waitFor();
  for (let ph = 1; ph <= 4; ph++) {
    const fase = await pg.locator('main h2').first().innerText(); await b('Resolver por mim').click(); await pg.waitForTimeout(700); await passo(`offseason ${ph}`);
    await topo.click(); await pg.waitForTimeout(700);
    if (ph < 4) rel.ok(await pg.locator('main h2').first().innerText() !== fase, 'o botão do topo avança a offseason', `${nome} fase ${ph}`);
  }
  await pg.locator('#dobra-preparar').waitFor(); rel.ok(/2027/.test(await pg.locator('header').first().innerText()) || cel, 'a segunda temporada começa', nome); await passo('ano 2');
}
(async () => {
  const server = await serve(port), browser = await chromium.launch();
  try {
    await Promise.all([['computador', { width: 1366, height: 860 }], ['celular', { width: 390, height: 844 }]].map(async ([nome, vp], i) => {
      const pg = await abrir(browser, `http://localhost:${port}/`, rel, { nome, vp, semente: 1 + i });
      try { await estreia(pg, nome, vp.width < 500); } catch (e) { rel.ok(false, `estreia interrompida: ${e.message.split('\n').slice(0, 3).join(' ')}`, pg.onde); }
    }));
  } finally { await browser.close(); server.kill(); }
  process.exit(rel.fim());
})().catch(e => { console.error(e); process.exit(1); });
