/**
 * Primeira vez de alguém no jogo, no computador e no celular: escolhe o time, lê as dicas, simula o ano e fecha a offseason
 * só com o botão do topo e "Resolver por mim". Uso: node e2e/estreia.cjs
 */
const { arg, serve, relatorio, abrir, conferir, chromium } = require('./base.cjs');
const port = +arg('porta', '4185'), rel = relatorio('estreia', 'npm run test:estreia');
/** Entra na disputa por um free agent e cobre a melhor oferta com um clique. */
async function leilao(pg, nome, passo) {
  const b = (n, o) => pg.getByRole('button', { name: n, ...o }).first();
  await pg.keyboard.press('g'); await pg.keyboard.press('m'); await pg.locator('main table').first().waitFor();
  const l = pg.locator('[data-leilao]').first();
  // o primeiro pode recusar a oferta padrão: tenta os seguintes
  for (let i = 0; i < 6 && !(await l.count()); i++) { await pg.locator('main table').getByRole('button', { name: 'Ofertar' }).nth(i).click(); await pg.waitForTimeout(300); const enviar = b('Apresentar oferta');
    // quem não cabe no teto vem com o envio travado e o motivo escrito: passa para o próximo
    if (await enviar.isDisabled()) { rel.ok(/Passa do teto em/.test(await pg.locator('main').innerText()), 'a oferta travada diz por quê', nome); await b('Cancelar').click(); continue; }
    await enviar.click(); await pg.waitForTimeout(400); }
  await l.waitFor(); await l.scrollIntoViewIfNeeded(); if (process.env.FOTO) await pg.locator('.panel', { has: l }).last().screenshot({ path: `${process.env.FOTO}/es-${nome}-painel.png` }); rel.ok(await l.locator('ol[aria-label] li').count() >= 2, 'o leilão mostra todos na disputa', nome); await passo('leilão');
  const cobrir = l.getByRole('button', { name: /^Cobrir por/ }); if (await cobrir.isEnabled().catch(() => false)) { await cobrir.click(); await pg.waitForTimeout(400); rel.ok(/Você lidera/.test(await l.innerText()), 'cobrir a oferta leva à liderança', nome); await passo('leilão coberto'); }
  await l.getByRole('button', { name: 'Definir limite' }).click(); await pg.waitForTimeout(400); rel.ok(/cobre sozinha até/.test(await l.locator('[data-limite]').innerText()), 'dá para definir o limite do leilão', nome); await l.scrollIntoViewIfNeeded(); await passo('leilão com limite');
  await l.getByRole('button', { name: 'Retirar' }).click(); await pg.locator('header [data-avancar]').click(); await pg.locator('[data-guia-off]').waitFor();
}
async function estreia(pg, nome, cel) {
  const b = (n, o) => pg.getByRole('button', { name: n, ...o }).first(), passo = async p => { pg.onde = `${nome} ${p}`; if (process.env.FOTO) await pg.screenshot({ path: `${process.env.FOTO}/es-${nome}-${p.replace(/\W+/g, '-')}.png` }); await conferir(pg, rel, pg.onde); };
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
  await b(/Comissão e dificuldade/).click(); const caixas = pg.locator('#dobra-assistente input[type=checkbox]'); rel.ok(await caixas.count() === 4 && await caixas.first().isChecked(), 'a comissão começa cuidando de tudo', nome);
  await caixas.first().click(); rel.ok(!(await caixas.first().isChecked()), 'dá para assumir uma tarefa', nome); await caixas.first().click();
  await pg.getByRole('radio', { name: 'Difícil' }).click(); rel.ok(await pg.getByRole('radio', { name: 'Difícil' }).getAttribute('aria-checked') === 'true', 'a dificuldade muda no meio da carreira', nome); await pg.getByRole('radio', { name: 'Fácil' }).click(); await passo('comissão');
  await b('Aceitar').click(); await pg.waitForTimeout(300); rel.ok(await pg.getByRole('button', { name: 'Negociar' }).count() === 0, 'aceitar a meta do dono resolve em um clique', nome);
  // lista do que falta fazer, aberta pelo topo em qualquer tela, e a aba do teto
  const af = pg.locator('[data-pendencias]'), lista = pg.locator('[data-lista-pendencias]'); await af.click(); await lista.waitFor(); rel.ok(/Nada pendente|Antes de avançar|Quando quiser/.test(await lista.innerText()), 'o topo lista o que falta fazer', nome); await passo('a fazer');
  const cx = await lista.boundingBox(); rel.ok(cx.x >= 0 && cx.x + cx.width <= (cel ? 390 : 1366), 'a lista cabe na tela', `${nome} ${cx.x} ${cx.width}`); await pg.keyboard.press('Escape'); await lista.waitFor({ state: 'detached' });
  await pg.keyboard.press('g'); await pg.keyboard.press('t'); await pg.waitForTimeout(500); await pg.getByRole('tab', { name: 'Teto dos times' }).click(); await pg.locator('[data-teto-times]').waitFor(); await passo('teto dos times');
  const so = b(/^Só os apertados/); if (await so.count() && await so.getAttribute('aria-pressed') === 'true') await so.click(); rel.ok(await pg.locator('[data-teto-times] tbody tr').count() === 32, 'a situação do teto traz os 32 times', nome); await pg.keyboard.press('g'); await pg.keyboard.press('h'); await pg.locator('#dobra-preparar').waitFor();
  // promessa ao dono
  await b(/^Promessa a/).click(); await pg.getByRole('radio', { name: 'Ganhar a divisão' }).click(); await passo('promessa'); await b('Prometer').click(); await pg.waitForTimeout(300); rel.ok(/ganhar a divisão até 2027/.test(await pg.locator('[data-promessa-ativa]').innerText()) && !(await pg.locator('[data-promessa]').count()), 'a promessa fica junto da meta', nome); await passo('promessa feita');
  // ajuda
  await pg.evaluate(() => window.dispatchEvent(new CustomEvent('tagm-ajuda', { detail: 'RFA' }))); await pg.getByRole('dialog').waitFor(); rel.ok(/restrito/.test(await pg.getByRole('dialog').innerText()), 'a ajuda explica a sigla', nome); await passo('ajuda'); await pg.keyboard.press('Escape');
  // simular a semana volta direto à visão geral
  if (cel) { await b('Simular várias semanas').click(); await pg.getByRole('menuitem', { name: /Simular a semana/ }).click(); } else await pg.locator('[data-simular]').click();
  await pg.getByText('Sua semana').waitFor(); rel.ok(await pg.locator('#dobra-preparar').count() === 1, 'simular leva direto à próxima semana', nome); await passo('semana 2');
  const fez = b(/^O que a comissão fez/); await fez.click(); rel.ok(await pg.locator('[data-comissao-fez] li').count() >= 1 && /porque/.test(await pg.locator('[data-comissao-fez]').innerText()), 'a comissão conta o que fez e por quê', nome); await passo('relatório da comissão');
  // parar no meio e seguir até o fim
  await b('Simular várias semanas').click(); await pg.getByRole('menuitem', { name: /playoffs/i }).click(); await pg.locator('[data-simulando]').waitFor(); await b('Parar aqui').click(); await pg.locator('[data-simulando]').waitFor({ state: 'detached' });
  rel.ok(await pg.locator('#dobra-preparar').count() === 1, 'dá para parar a simulação', nome); await passo('simulação parada');
  await b('Simular várias semanas').click(); await pg.getByRole('menuitem', { name: /temporada/i }).last().click(); await pg.locator('[data-simulando]').waitFor(); await passo('simulando');
  await pg.locator('[data-simulando]').waitFor({ state: 'detached', timeout: 60000 }); await passo('fim da temporada');
  rel.ok(await pg.locator('[data-prioridades] > li').count() === 3, 'o fim do ano traz 3 prioridades', nome); rel.ok(await pg.locator('[data-fim-de-ano] ul li').count() >= 4, 'o fim do ano traz a nota por área', nome);
  // offseason só com o botão do topo
  const topo = pg.locator('header [data-avancar]'); await topo.click(); await pg.locator('[data-guia-off]').waitFor();
  for (let ph = 1; ph <= 4; ph++) {
    if (ph === 2) await leilao(pg, nome, passo);
    const fase = await pg.locator('main h2').first().innerText(); await b('Resolver por mim').click(); await pg.waitForTimeout(700); if (ph === 4) { rel.ok(await pg.locator('[data-resumo-off] tbody tr').count() === 11, 'a fase final resume a offseason', nome); if (process.env.FOTO) await pg.locator('[data-resumo-off]').screenshot({ path: `${process.env.FOTO}/es-${nome}-resumo.png` }); } await passo(`offseason ${ph}`);
    await topo.click(); await pg.waitForTimeout(700);
    if (ph < 4) rel.ok(await pg.locator('main h2').first().innerText() !== fase, 'o botão do topo avança a offseason', `${nome} fase ${ph}`);
  }
  await pg.locator('#dobra-preparar').waitFor(); rel.ok(/2027/.test(await pg.locator('header').first().innerText()) || cel, 'a segunda temporada começa', nome); await passo('ano 2');
  // no segundo ano há folhas apertadas: assume um contrato quando couber
  await pg.keyboard.press('g'); await pg.keyboard.press('t'); await pg.waitForTimeout(500); await pg.getByRole('tab', { name: 'Teto dos times' }).click(); await pg.locator('[data-teto-times]').waitFor(); await passo('teto no ano 2');
  const assume = pg.locator('[data-alivio]').getByRole('button', { name: 'Assumir' }).first(); if (await assume.count()) { await assume.click(); await pg.waitForTimeout(400); rel.ok(/1\/3 neste ano/.test(await pg.locator('[data-teto-times]').innerText()), 'assumir um contrato conta no limite do ano', nome);
    // com 53 no elenco, quem chega obriga a tirar alguém antes de seguir
    const cheio = pg.locator('[data-excesso]'); if (await cheio.count()) { await passo('elenco acima do limite'); await cheio.locator('li button').first().click(); await pg.waitForTimeout(400); rel.ok(await cheio.count() === 0, 'tirar um jogador libera o jogo', nome); } }
  await pg.keyboard.press('g'); await pg.keyboard.press('h'); await pg.locator('#dobra-preparar').waitFor(); await af.click(); await lista.waitFor(); await passo('a fazer no ano 2'); await pg.keyboard.press('Escape');

  await pg.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))); if (cel) await b('Abrir menu de navegação').click(); await pg.locator(cel ? '.mobile-nav-overlay' : 'aside').first().getByRole('button', { name: /^Carreira/ }).click(); await pg.locator('main button', { hasText: /^Sua história/ }).first().click(); await pg.locator('[data-nesta-pagina] button', { hasText: 'Seus drafts' }).click();
  await pg.locator('[data-classe="2026"]').waitFor(); rel.ok(await pg.locator('[data-classe="2026"] tbody tr').count() >= 4, 'o draft fica guardado com nota', nome); await passo('seus drafts');
  await pg.locator('[data-por-clube]').waitFor(); rel.ok(await pg.locator('[data-por-clube] tbody tr').count() === 1, 'os números por clube aparecem', nome); await passo('por clube');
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
