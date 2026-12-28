/**
 * Dia de jogo na tela, nos três modos, no computador e no celular: a partida abre, o modo pergunta (ou não) o que prometeu,
 * o placar final é o mesmo no ao vivo e no pós-jogo, os melhores momentos tocam e o resultado entra na campanha.
 * Uso: npm run test:jogo
 */
const fs = require('node:fs');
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
  rel.ok(await pg.locator('[data-divisao] li').count() === (/playoffs|pré/.test(nome) ? 0 : 4), 'a divisão ao vivo aparece na temporada regular', nome);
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
/** Elenco enxuto, ações no cartão e o teto em uma tela. */
async function gestao(pg, nome) {
  const vai = async k => { await pg.keyboard.press('g'); await pg.keyboard.press(k); await pg.waitForTimeout(600); };
  await vai('f'); await pg.locator('[data-resumo-cap]').waitFor(); pg.onde = `${nome} cap`; await conferir(pg, rel, pg.onde); rel.ok((await pg.locator('main').innerText()).split(/\s+/).length < 500, 'Cap & finanças cabe num resumo', nome);
  for (const d of ['Contratos jogador a jogador', 'Análise do elenco', 'Receitas e despesas', 'Estádio, CT']) { await pg.locator('main button', { hasText: d }).first().click(); await pg.waitForTimeout(250); } pg.onde = `${nome} cap aberto`; await conferir(pg, rel, pg.onde);
  await vai('e'); const linhas = pg.locator('[data-elenco] tbody tr'); await linhas.first().waitFor(); rel.ok(await pg.locator('main button').count() < 160, 'o elenco não enche a tela de botões', nome);
  await pg.getByRole('button', { name: 'Ver atributos' }).click(); await pg.getByRole('button', { name: 'Esconder atributos' }).click();
  const abre = pg.getByRole('button', { name: /^Ver o elenco todo/ }); if (await abre.count()) { rel.ok(await linhas.count() < 35, 'o elenco abre só com quem joga', nome); await abre.click(); }
  const alvo = linhas.filter({ hasText: /\bRES\b/ }).last().locator('button').first(), quem = (await alvo.innerText()).trim(), n = await linhas.count(); await alvo.click();
  const cartao = pg.locator('[data-situacao]'); await cartao.waitFor(); rel.ok(await cartao.getByRole('button', { name: 'Reserva', exact: true }).getAttribute('aria-pressed') === 'true', 'o cartão mostra a situação', nome);
  await cartao.getByRole('button', { name: /^Cortar/ }).click(); rel.ok(/dead cap/.test(await cartao.innerText()), 'o corte mostra o custo antes', nome); pg.onde = `${nome} corte`; await conferir(pg, rel, pg.onde);
  await cartao.getByRole('button', { name: 'Confirmar corte' }).click(); await pg.waitForTimeout(400); await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); rel.ok(await linhas.count() === n - 1 && !(await pg.locator('[data-elenco]').innerText()).includes(quem), 'cortar pelo cartão tira do elenco', `${nome}: ${quem}`);
}
/** Montar o elenco: quadro de posições, alvos sugeridos e comparação de mapas. */
async function elenco(pg, nome) {
  const cel = pg.viewportSize().width < 768, grande = { width: 1366, height: 860 }, vp = pg.viewportSize();
  if (cel) await pg.setViewportSize(grande);
  await pg.locator('button.nav-item', { hasText: 'Contratos' }).last().click(); await pg.waitForTimeout(400); await pg.locator('main button', { hasText: /^Free agents/i }).first().click();
  if (cel) await pg.setViewportSize(vp);
  const quadro = pg.locator('[data-quadro]'), alvos = pg.locator('.panel', { hasText: 'Alvos para as carências' }).locator('tbody tr').filter({ has: pg.getByRole('button', { name: 'Ofertar' }) }); await quadro.waitFor(); await alvos.first().waitFor();
  const pede = await alvos.locator('td:nth-child(1)').allInnerTexts(), falta = await quadro.locator('[data-pos][aria-label*="falta"]').evaluateAll(l => l.map(e => e.getAttribute('data-pos'))); rel.ok(pede.length > 0 && pede.every(p => falta.includes(p)), 'a lista começa pelos alvos das posições que faltam', `${nome}: ${pede} para ${falta}`);
  pg.onde = `${nome} alvos`; await conferir(pg, rel, pg.onde);
  const pos = quadro.locator('[data-pos]'), n = await pos.count(); rel.ok(n === 11, 'o quadro tem as 11 posições', nome);
  for (let i = 0; i < n; i++) { const b = pos.nth(i), p = await b.getAttribute('data-pos'), tem = +(await b.locator('b').nth(1).innerText()); await b.click(); const l = await quadro.locator('[data-quem] tbody tr').count(); pg.onde = `${nome} ${p}`; rel.ok(l >= tem, 'tocar na posição mostra quem você tem', `${nome} ${p}: ${l} de ${tem}`); if (i < 4) await conferir(pg, rel, pg.onde); await b.click(); }
  const abrirOferta = i => alvos.nth(i).getByRole('button', { name: 'Ofertar' }).click(), quem = (await alvos.first().locator('td:nth-child(2) button').first().innerText()).trim(); await abrirOferta(0); await pg.waitForTimeout(400);
  rel.ok((await pg.locator('main').innerText()).split(quem).length > 2, 'a proposta abre para o alvo escolhido', `${nome}: ${quem}`); pg.onde = `${nome} proposta`; await conferir(pg, rel, pg.onde);
  for (let i = 0; i < 2; i++) { await abrirOferta(i); await pg.waitForTimeout(300); await pg.getByRole('button', { name: 'Pôr na simulação do cap' }).click(); }
  const sim = pg.locator('[data-sim-cap]'); await sim.waitFor(); rel.ok(await sim.locator('li').count() === 2, 'a simulação do cap soma os escolhidos', nome); pg.onde = `${nome} simulação`; await conferir(pg, rel, pg.onde);
  await sim.getByRole('button', { name: /^Tirar/ }).first().click(); rel.ok(await sim.locator('li').count() === 1, 'dá para tirar da simulação', nome);
}
/** Com FOTO=pasta, guarda imagens para olhar depois. */
const foto = async (pg, l, nome) => { if (process.env.FOTO) await (l ?? pg).screenshot({ path: `${process.env.FOTO}/v-${nome.normalize('NFD').replace(/[^\w]+/g, '-')}.png` }); };
/** Navega pelo menu do computador e volta ao tamanho pedido. */
async function menu(pg, nome, ...passos) { const vp = pg.viewportSize(); await pg.setViewportSize({ width: 1366, height: 860 }); await pg.locator('button.nav-item', { hasText: nome }).last().click(); await pg.waitForTimeout(400); for (const p of passos) { await pg.locator('main button', { hasText: p }).first().click(); await pg.waitForTimeout(300); } await pg.setViewportSize(vp); }
/** Dia do prazo final: relógio de hora em hora, cláusula condicional na troca, GM com nome e mercado fechado às 16h. */
async function prazo(pg, nome) {
  await menu(pg, 'Contratos', /^Trocas/i); const d = pg.locator('[data-dia-prazo]'); await pg.getByRole('button', { name: 'Começar o dia' }).click(); const hora = pg.getByRole('button', { name: 'Avançar uma hora' });
  for (let i = 0; i < 3; i++) { await hora.click(); await pg.waitForTimeout(200); } rel.ok(/13h00/.test(await d.innerText()) && await d.locator('ol > li').count() === 4, 'o dia do prazo anda de hora em hora', nome); pg.onde = `${nome} dia`; await conferir(pg, rel, pg.onde); await foto(pg, d, nome);
  await pg.locator('[data-alvos=troca]').getByRole('button', { name: /^Montar troca/ }).first().click(); await pg.waitForTimeout(400); await pg.locator('.panel', { hasText: 'Você oferece' }).last().getByRole('button', { name: /^Ver os/ }).click(); const r7 = pg.locator('.panel', { hasText: 'Você oferece' }).last().locator('button').filter({ hasText: /R7 #/ }).first();
  if (!/0px 0px 0px 1px/.test(await r7.evaluate(e => getComputedStyle(e).boxShadow))) await r7.click(); // a sugestão pode já incluir a R7
  const c = pg.locator('[data-condicional]'); await c.getByRole('button').last().click(); rel.ok(await c.getAttribute('data-condicional') === 'ativa' && await c.locator('select').count() === 2 && await pg.locator('[data-gm]').count() === 1, 'a cláusula condicional abre com rodada e meta', nome); pg.onde = `${nome} cláusula`; await conferir(pg, rel, pg.onde);
  await c.getByRole('button', { name: 'Tirar a condição' }).click(); rel.ok(await c.getAttribute('data-condicional') === 'livre', 'dá para tirar a condição', nome);
  for (let i = 0; i < 3; i++) { await hora.click(); await pg.waitForTimeout(200); } rel.ok(await d.getAttribute('data-dia-prazo') === 'fim' && await hora.count() === 0 && await pg.locator('button').filter({ hasText: /R5 #/ }).count() === 0, 'às 16h o mercado de escolhas fecha', nome); await conferir(pg, rel, `${nome} fim`);
}
/** A troca aceita pode passar do limite: tira quem o aviso pede, um por vez. */
async function tirarSobra(pg, nome) {
  const d = pg.locator('[data-excesso]'); for (let i = 0; i < 6 && await d.count(); i++) { const n = +await d.getAttribute('data-excesso'); await d.locator('li button').first().click(); await pg.waitForTimeout(250); rel.ok((await d.count() ? +await d.getAttribute('data-excesso') : 0) === n - 1, 'cada saída conta no aviso de elenco cheio', nome); }
}
async function trocas(pg, nome) {
  await menu(pg, 'Contratos', /^Trocas/i); const a = pg.locator('[data-alvos=troca]'); await a.waitFor(); pg.onde = `${nome} alvos`; await conferir(pg, rel, pg.onde);
  await a.getByRole('button', { name: /^Montar troca/ }).first().click(); await pg.waitForTimeout(500); const b = pg.getByRole('button', { name: /propor|enviar/i }).last(); rel.ok(await b.isEnabled(), 'a troca sugerida abre pronta para propor', nome); pg.onde = `${nome} troca`; await conferir(pg, rel, pg.onde);
  const paga = a.getByLabel('Pagar com'); await paga.selectOption('jogadores'); await pg.waitForTimeout(200); pg.onde = `${nome} reservas`; await conferir(pg, rel, pg.onde);
  await paga.selectOption('tres'); await pg.waitForTimeout(400); pg.onde = `${nome} três times`; rel.ok(await a.locator('li').count() > 0 || await a.locator('p').count() > 0, 'a troca de três sempre responde', nome); await conferir(pg, rel, pg.onde); await foto(pg, a, `${nome} tres`);
  const du = pg.locator('#dobra-trocas-boatos > button'); if (await du.count() && await du.getAttribute('aria-expanded') === 'false') await du.click();
  const ru = pg.locator('[data-rumores-troca]'); if (await ru.count()) { rel.ok(await ru.locator('li').count() > 0, 'há rumores antes do prazo', nome); await ru.getByRole('button', { name: /^Montar/ }).first().click(); await pg.waitForTimeout(400); pg.onde = `${nome} rumor`; await conferir(pg, rel, pg.onde); }
  const pe = pg.locator('[data-pedidos-troca]'); if (await pe.getByRole('button', { name: 'Negar' }).count()) { await pe.getByRole('button', { name: 'Negar' }).first().click(); await pg.waitForTimeout(300); rel.ok(await pe.getByRole('button', { name: 'Negar' }).count() === 0, 'negar o pedido de troca responde', nome); await conferir(pg, rel, `${nome} pedido`); }
  const o = pg.locator('[data-oferecer]'), sel = o.locator('select'), ops = await sel.locator('option').count(); let n = 0;
  for (let i = 1; i < ops && !n; i++) { await sel.selectOption({ index: i }); n = await o.locator('li').count(); rel.ok(n > 0 || await o.locator('p').count() === 1, 'oferecer jogador sempre responde', nome); }
  rel.ok(n > 0, 'alguém do elenco tem interessados', nome); pg.onde = `${nome} oferecer`; await conferir(pg, rel, pg.onde); await o.getByRole('button', { name: 'Anunciar no bloco' }).click(); await pg.waitForTimeout(300); const bl = pg.locator('[data-bloco]'); rel.ok(await bl.locator('li').count() === 1, 'anunciar põe o jogador no bloco', nome); pg.onde = `${nome} bloco`; await conferir(pg, rel, pg.onde); await o.getByRole('button', { name: /^Montar/ }).first().click(); await pg.waitForTimeout(400); rel.ok(await b.isEnabled(), 'a oferta do interessado abre pronta', nome);
  // oferta baixa de propósito: tira uma escolha barata e pede um titular
  const col = t => pg.locator('.panel', { hasText: t }).last().locator('button'); let c = 0;
  for (let i = 0; i < 6 && !c; i++) { await paga.selectOption('escolhas'); const mais = a.getByRole('button', { name: 'Ver mais alvos' }); if (await mais.count()) await mais.click(); await a.getByRole('button', { name: /^Montar troca/ }).nth(i).click(); await pg.waitForTimeout(250);
    const marcadas = col('Você oferece').filter({ hasText: 'pts' }).filter({ hasText: 'R' }); for (const x of await marcadas.all()) if (/0px 0px 0px 1px/.test(await x.evaluate(e => getComputedStyle(e).boxShadow))) { await x.click(); break; }
    if (!await b.isVisible() || !await b.isEnabled() || !/Propor troca/.test(await b.innerText())) continue; await b.click(); await pg.waitForTimeout(300); await tirarSobra(pg, nome); c = await pg.locator('[data-contra]').count(); }
  if (c) { pg.onde = `${nome} contraproposta`; await conferir(pg, rel, pg.onde); await pg.locator('[data-contra]').getByRole('button', { name: 'Fechar assim' }).click(); await pg.waitForTimeout(300); await tirarSobra(pg, nome); rel.ok(await pg.locator('[data-contra]').count() === 0, 'fechar a contraproposta encerra a conversa', nome); }
}
/** Contrato recusado: a mesma oferta fica travada e só uma melhor reabre a conversa. */
async function contratos(pg, nome) {
  await menu(pg, 'Contratos'); const linhas = pg.locator('main button', { hasText: 'OVR' }), bt = pg.getByRole('button', { name: /^Apresentar oferta/ }), aviso = pg.locator('[data-repetida]'), sal = pg.getByLabel('Salário base por ano'); let n = 0;
  for (let i = 0; i < 6 && !n; i++) { await linhas.nth(i).click(); await pg.waitForTimeout(150); await sal.press('Home'); await pg.waitForTimeout(100); if (!await bt.isEnabled()) continue; await bt.click(); await pg.waitForTimeout(300); if (await bt.count()) n = await aviso.count(); }
  const prontas = pg.getByRole('group', { name: 'Propostas prontas' }).getByRole('button'), qtd = await prontas.count(); rel.ok(qtd >= 1 && qtd <= 3 && await pg.getByLabel('Bônus de assinatura').count() === 0 && !(await pg.locator('[data-ajustes]').getAttribute('open')), 'a oferta traz propostas prontas e guarda os ajustes finos', nome);
  rel.ok(n === 1 && await bt.isDisabled(), 'a oferta recusada não pode ser repetida', nome); if (!n) return;
  const hist = pg.locator('#dobra-neg-historico > button'); if (await hist.getAttribute('aria-expanded') === 'false') await hist.click(); await aviso.scrollIntoViewIfNeeded(); pg.onde = `${nome} recusa`; rel.ok(/Pesou na recusa: \w/.test(await aviso.innerText()) && await pg.locator('[data-negociacoes] li').count() >= 1, 'a recusa diz o que pesou e entra no histórico', nome); await conferir(pg, rel, pg.onde); await foto(pg, null, nome); await foto(pg, pg.locator('.panel', { has: pg.locator('[data-negociacoes]') }).last(), `${nome} hist`);
  await sal.press('End'); await pg.waitForTimeout(200); rel.ok(await aviso.count() === 0 && await bt.isEnabled(), 'uma oferta melhor reabre a conversa', nome);
  await prontas.first().click(); rel.ok(await prontas.first().getAttribute('aria-pressed') === 'true' && await bt.isEnabled(), 'a proposta segura fica escolhida', nome); await pg.locator('[data-ajustes] summary').click(); await pg.waitForTimeout(200); pg.onde = `${nome} ajustes finos`; await conferir(pg, rel, pg.onde);
}
async function draft(pg, nome) {
  await menu(pg, 'Draft', /^(Sala do )?Draft/i); const a = pg.locator('[data-alvos=draft]'); await a.waitFor();
  // o draft ao vivo anda a cada segundo: pausa para conferir com calma e retoma antes de esperar o telefone
  const pausa = pg.getByRole('button', { name: /Pausar draft ao vivo/ }), pausou = await pausa.count() > 0; if (pausou) await pausa.click();
  const sg = pg.locator('.panel', { has: pg.locator('[data-plano]') }).last(); await sg.getByRole('button', { name: /Sugerir plano|Refazer/ }).click(); await pg.waitForTimeout(300); rel.ok(await pg.locator('[data-plano] select').evaluateAll(l => l.filter(e => e.value).length) >= 6, 'a sala de guerra sugere um plano', nome); pg.onde = `${nome} sala de guerra`; await conferir(pg, rel, pg.onde); await foto(pg, sg, `${nome} plano`);
  await a.getByRole('button', { name: /no seu board$/ }).first().click(); rel.ok(await a.locator('[aria-pressed=true]').count() > 0, 'o alvo do draft entra no board', nome); pg.onde = `${nome} alvos`; await conferir(pg, rel, pg.onde);
  // ligações: subir por telefone, atender quem quer subir, e tudo aparece nas trocas da carreira
  let n = 0; const sobe = pg.locator('[data-ligar-subir]').getByRole('button').first(), fone = pg.locator('[data-telefone]').getByRole('button', { name: 'Aceitar' }).first();
  // a vez já pode ter chegado antes da pausa: aí atende o telefone primeiro (desce) e depois liga para subir de volta
  const naVez = !await sobe.count(); if (naVez && await fone.count()) { pg.onde = `${nome} telefone`; await conferir(pg, rel, pg.onde); await foto(pg, pg.locator('[data-telefone]'), `${nome} telefone`); await fone.click(); n++; await sobe.waitFor({ timeout: 5000 }).catch(() => {}); }
  if (await sobe.count()) { pg.onde = `${nome} subir`; await conferir(pg, rel, pg.onde); await foto(pg, pg.locator('[data-ligar-subir]'), `${nome} subir`); await sobe.click(); n++; await pg.waitForTimeout(300); }
  if (pausou) { await pg.getByRole('button', { name: /Draft ao vivo/ }).click(); await pg.waitForTimeout(100); }
  const pula = pg.getByRole('button', { name: /Pular até minha escolha/ }); if (await pula.count()) { await pula.click(); await pg.waitForTimeout(600); }
  if (!naVez) await fone.waitFor({ timeout: 12000 }).catch(() => {});   // ao vivo, a primeira ligação leva alguns segundos
  if (!naVez && await fone.count()) { pg.onde = `${nome} telefone`; await conferir(pg, rel, pg.onde); await foto(pg, pg.locator('[data-telefone]'), `${nome} telefone`); await fone.click(); n++; await pg.waitForTimeout(300); }
  rel.ok(n === 2, 'o telefone do draft toca para subir e para descer', `${nome}: ${n}`);
  await menu(pg, 'Carreira', /^Sua história/i, /Trocas da carreira/i); rel.ok(await pg.locator('[data-trocas-carreira] > li').count() >= n, 'as trocas do draft entram na página da carreira', nome); pg.onde = `${nome} trocas da carreira`; await conferir(pg, rel, pg.onde);
  await pg.locator('[data-linha-tempo] > li').first().waitFor(); pg.onde = `${nome} linha do tempo`; await conferir(pg, rel, pg.onde);
}
async function reta(pg, nome, modo) {
  const c = pg.locator('[data-corrida]'); await c.waitFor(); await menu(pg, 'Classificação'); await pg.locator('[data-chave]').waitFor(); pg.onde = `${nome} chave`; rel.ok(await pg.locator('[data-chave] [data-time]').count() === 7, 'a chave de hoje tem os 7 classificados', nome); await pg.locator('[data-porque] summary').click(); rel.ok(await pg.locator('[data-porque] li').count() === 7, 'a chave explica a ordem', nome); await foto(pg, pg.locator('.panel', { has: pg.locator('[data-chave]') }).last(), `${nome} porque`); if (await pg.locator('[data-desempates]').count()) await foto(pg, pg.locator('.reveal-panel', { has: pg.locator('[data-desempates]') }).first(), `${nome} divisao`); await conferir(pg, rel, pg.onde); await menu(pg, 'Visão Geral'); await c.waitFor(); pg.onde = `${nome} corrida`; await conferir(pg, rel, pg.onde);
  await pg.evaluate(() => { window.avisos = new Set(); setInterval(() => document.querySelectorAll('[data-avisos] > span').forEach(e => { const r = e.getBoundingClientRect(); if (r.top >= 0 && r.bottom <= innerHeight && r.width) window.avisos.add(e.textContent); }), 60); });
  await joga(pg, nome, 'assistir'); rel.ok(await pg.evaluate(() => window.avisos.size) > 0, 'rival direto gera aviso durante a partida', nome);
}
async function mapas(pg, nome) {
  // os QBs que mais lançaram neste save: o titular pode ter se machucado antes de jogar
  const { game: g } = JSON.parse(fs.readFileSync(path.join(ROOT, '.test', `saves-${seed}`, 'regular.json'), 'utf8')), qbs = g.players.filter(p => p.pos === 'QB' && (p.stats?.att ?? 0) > 20).sort((a, b) => b.stats.att - a.stats.att);
  const meu = qbs.find(p => p.teamId === g.userTeam), rival = qbs.find(p => p.teamId && p.teamId !== g.userTeam);
  await pg.keyboard.press('g'); await pg.keyboard.press('e'); await pg.waitForTimeout(500); await pg.getByRole('button', { name: /^Ver o ele/ }).click(); await pg.locator('main .player-link', { hasText: meu.nome.split(' ').slice(1).join(' ') }).first().click();
  await pg.locator('.player-card').getByRole('button', { name: 'Comparar' }).click(); await pg.waitForTimeout(300); await pg.keyboard.type(rival.nome); await pg.waitForTimeout(400); await pg.keyboard.press('Enter');
  const m = pg.locator('[data-mapas]'); await m.waitFor(); rel.ok(await m.locator('svg').count() === 2, 'comparar mostra os dois mapas', nome); pg.onde = `${nome} comparação`; await conferir(pg, rel, pg.onde);
}
/** Troca que passa do limite do elenco: fecha, mas segura o jogo até sair gente. */
async function excesso(pg, nome) {
  await menu(pg, 'Contratos', /^Trocas/i); const pn = pg.locator('.panel', { hasText: 'Ofertas para você' }), d = pg.locator('[data-excesso]'); await pn.getByRole('button', { name: 'Aceitar' }).first().click(); await d.waitFor(); pg.onde = `${nome} aviso`;
  rel.ok(await d.getAttribute('data-excesso') === '1' && await d.locator('li').count() > 0, 'a troca acima do limite pede para tirar 1', nome); await conferir(pg, rel, pg.onde); await foto(pg, d, `${nome} excesso`);
  const topo = await pg.locator('header').first().innerText(); await pg.keyboard.press('Escape'); await pg.evaluate(() => document.activeElement?.blur()); await pg.keyboard.press('Space'); await pg.waitForTimeout(400);
  rel.ok(await d.count() === 1 && await pg.locator('[data-campo]').count() === 0 && await pg.locator('header').first().innerText() === topo, 'nada anda com o elenco acima do limite', nome);
  await d.locator('li button').first().click(); await pg.waitForTimeout(400); rel.ok(await d.count() === 0, 'tirar quem sobra libera o jogo', nome); await conferir(pg, rel, `${nome} depois`);
  await menu(pg, 'Elenco'); rel.ok(/53\/53 ativos/.test(await pg.locator('main').innerText()), 'o elenco volta a 53', nome);
}
(async () => {
  const server = await serve(port), browser = await chromium.launch();
  const fila = ['assistir', 'criticos', 'completo'].flatMap(modo => [[modo, 'computador', PC], [modo, 'celular', CEL]]).concat([['assistir', 'playoffs', PC, 'playoffs'], ['criticos', 'pré-temporada', PC, 'pre'], ['gestão', 'computador', PC, 'regular', gestao], ['gestão', 'celular', CEL, 'regular', gestao], ['elenco', 'computador', PC, 'off2', elenco], ['elenco', 'celular', CEL, 'off2', elenco], ['excesso', 'computador', PC, 'excesso', excesso], ['excesso', 'celular', CEL, 'excesso', excesso], ['mapas', 'computador', PC, 'regular', mapas], ['mapas', 'celular', CEL, 'regular', mapas], ['contratos', 'computador', PC, 'regular', contratos], ['contratos', 'celular', CEL, 'regular', contratos], ...[['prazo', 'prazo', prazo], ['trocas', 'regular', trocas], ['draft', 'draft', draft], ['reta', 'reta', reta]].flatMap(([n, f, q]) => [[n, 'computador', PC, f, q], [n, 'celular', CEL, f, q]])]);
  // mundo da semana 9: o da semana 8 com o calendário um passo à frente
  { const dir = path.join(ROOT, '.test', `saves-${seed}`), J = JSON.parse(fs.readFileSync(path.join(dir, 'regular.json'), 'utf8')); J.game.settings.semana = 9; J.game.coachFired = false; fs.writeFileSync(path.join(dir, 'prazo.json'), JSON.stringify(J)); }
  // elenco cheio com uma oferta que traz mais um jogador
  { const dir = path.join(ROOT, '.test', `saves-${seed}`), J = JSON.parse(fs.readFileSync(path.join(dir, 'regular.json'), 'utf8')), g = J.game, p = g.players.find(x => x.teamId && x.teamId !== g.userTeam && x.status === 'RES' && !x.lesao && !x.tag);
    g.settings.cap = 400; g.ofertasTroca = [{ id: 'teste', teamId: p.teamId, playerId: p.id, tipo: 'comprar', round: 6, semana: g.settings.semana }]; fs.writeFileSync(path.join(dir, 'excesso.json'), JSON.stringify(J)); }
  try {
    await Promise.all([0, 1, 2].map(async () => { for (let c; (c = fila.shift());) { const [modo, onde, vp, fase = 'regular', faz = joga] = c, nome = `${modo} ${onde}`;
      const pg = await abrir(browser, `http://localhost:${port}/`, rel, { nome, vp, modo: faz === joga ? modo : 'assistir', save: path.join(ROOT, '.test', `saves-${seed}`, `${fase}.json`) });
      try { await faz(pg, nome, modo); } catch (e) { rel.ok(false, `jogo interrompido: ${e.message.split('\n').slice(0, 2).join(' ')}`, pg.onde); } await pg.context().close(); } }));
  } finally { await browser.close(); server.kill(); }
  process.exit(rel.fim());
})().catch(e => { console.error(e); process.exit(1); });
