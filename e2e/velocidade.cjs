/**
 * Velocidade: do clique até a tela pintada, em todas as seções e abas, e nas ações pesadas do dia de jogo.
 * Vale a mediana de três visitas; clicar na aba que já está aberta não conta. Uso: npm run test:velocidade
 */
const path = require('node:path');
const { ROOT, arg, serve, relatorio, abrir, chromium } = require('./base.cjs');
const port = +arg('porta', '4184'), LIMITE = +arg('limite', '300'), PESADO = +arg('pesado', '2000');
const rel = relatorio('velocidade', 'npm run test:velocidade');

const mede = (pg, alvo) => alvo.evaluate(e => new Promise(ok => { const t = performance.now(); e.click(); requestAnimationFrame(() => requestAnimationFrame(() => ok(performance.now() - t))); }));
async function telas(browser, url, fase) {
  const pg = await abrir(browser, url, rel, { nome: fase, vp: { width: 1366, height: 860 }, save: path.join(ROOT, '.test', 'saves-1', `${fase}.json`) }), t = new Map();
  const nota = (n, ms) => t.set(n, [...(t.get(n) ?? []), ms]);
  const itens = [...new Set(await pg.locator('button.nav-item').evaluateAll(l => l.map(e => e.innerText.trim().split('\n')[0]).filter(Boolean)))];
  for (let volta = 0; volta < 3; volta++) for (const i of itens) {
    nota(i, await mede(pg, pg.locator('button.nav-item', { hasText: i }).first())); await pg.waitForTimeout(60);
    const abas = pg.locator('main [role=tab], main nav button');
    for (let k = 0; k < Math.min(12, await abas.count()); k++) { const a = abas.nth(k); if (!(await a.isVisible().catch(() => false)) || await a.isDisabled() || await a.evaluate(e => ['aria-selected', 'aria-pressed'].some(k => e.getAttribute(k) === 'true') || !!e.getAttribute('aria-current'))) continue; const nome = (await a.innerText()).split('\n')[0]; nota(`${i} > ${nome}`, await mede(pg, a)); await pg.waitForTimeout(60); }
  }
  await pg.context().close(); return [...t].map(([n, l]) => [`${fase}: ${n}`, l.sort((a, b) => a - b)[l.length >> 1]]);
}
async function jogo(browser, url) {
  const pg = await abrir(browser, url, rel, { nome: 'jogo', modo: 'completo', vp: { width: 1366, height: 860 }, save: path.join(ROOT, '.test', 'saves-1', 'regular.json') }), out = [];
  const b = n => pg.getByRole('button', { name: n }).first();
  await pg.evaluate(() => { window.__l = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__l = Math.max(window.__l, e.duration); }).observe({ entryTypes: ['longtask'] }); });
  const trava = async n => { await pg.waitForTimeout(500); out.push([n, await pg.evaluate(() => { const v = window.__l; window.__l = 0; return v; })]); };
  await pg.keyboard.press('Space'); await pg.waitForTimeout(400); if (await b('Jogar assim mesmo').isVisible().catch(() => false)) await b('Jogar assim mesmo').click(); await pg.locator('[data-campo]').waitFor(); await trava('abrir a partida');
  for (let i = 0; i < 12; i++) { if (await b(/Ir à decisão/).isVisible().catch(() => false)) await b(/Ir à decisão/).click(); const q = pg.locator('main section[aria-live=polite] .grid button').first(); if (await q.count()) await q.click(); await pg.waitForTimeout(60); }
  await trava('chamar uma jogada'); await b(/^Simular o resto »/).click(); await trava('simular o resto'); await b(/Encerrar e ver/).click(); await trava('fechar a semana da liga');
  await pg.context().close(); return out;
}
(async () => {
  const server = await serve(port), browser = await chromium.launch(), url = `http://localhost:${port}/`;
  try {
    const t = [...await telas(browser, url, 'ano2'), ...await telas(browser, url, 'draft')].sort((a, b) => b[1] - a[1]), j = await jogo(browser, url);
    rel.ok(t.length > 60, 'mediu todas as telas', `${t.length}`);
    console.log('mais lentas:', t.slice(0, 6).map(([n, ms]) => `${n} ${Math.round(ms)} ms`).join(' | ')); console.log('dia de jogo:', j.map(([n, ms]) => `${n} ${Math.round(ms)} ms`).join(' | '));
    for (const [n, ms] of t) rel.ok(ms <= LIMITE, `nenhuma tela passa de ${LIMITE} ms para abrir`, `${n}: ${Math.round(ms)} ms`);
    for (const [n, ms] of j) rel.ok(ms <= PESADO, `nenhuma ação do jogo trava mais de ${PESADO} ms`, `${n}: ${Math.round(ms)} ms`);
  } finally { await browser.close(); server.kill(); }
  process.exit(rel.fim());
})().catch(e => { console.error(e); process.exit(1); });
