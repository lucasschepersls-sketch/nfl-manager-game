/**
 * Todas as telas, em cada fase da temporada: passa pelo menu, por todas as abas e seções, no computador e no celular,
 * nos dois temas, e abre um cartão de jogador. Uso: npm run test:telas -- --fases pre,regular
 */
const path = require('node:path'); const fs = require('node:fs');
const { ROOT, arg, serve, relatorio, abrir, conferir, chromium } = require('./base.cjs');
const seed = arg('seed', '1'), dir = path.join(ROOT, '.test', `saves-${seed}`), port = +arg('porta', '4181');
const fases = arg('fases', fs.readdirSync(dir).map(f => f.replace('.json', '')).join(',')).split(',').filter(f => fs.existsSync(path.join(dir, `${f}.json`)));
const rel = relatorio('telas', `npm run test:telas -- --fases ${fases.join(',')} --seed ${seed}`);

const FAMILIAS = ['h', 'e', 'd', 'm', 't', 'c', 'l', 'x', 'v', 's'];
async function percorre(pg, nome) {
  const menu = await pg.locator('button.nav-item').evaluateAll(l => l.map(e => e.innerText.trim().split('\n')[0]).filter(Boolean));
  const cel = pg.viewportSize().width < 768, itens = [...new Set(menu)];
  rel.ok(cel || itens.length >= 10, 'o menu tem todas as seções', `${nome}: ${itens.length}`);
  for (const item of cel ? FAMILIAS : itens) {
    if (cel) { await pg.keyboard.press('g'); await pg.keyboard.press(item); } else await pg.locator('button.nav-item', { hasText: item }).first().click();
    await pg.waitForTimeout(350); pg.onde = `${nome} > ${item}`; await conferir(pg, rel, pg.onde);
    // abas de cima e abas internas: tudo que só troca a visão
    const abas = pg.locator('main [role=tab], main nav button, main .tabs button, main [aria-pressed]:not([data-acao])');
    const vistos = new Set();
    for (let volta = 0; volta < 40; volta++) {
      const l = await abas.evaluateAll(es => es.map((e, i) => ({ i, t: (e.innerText.trim() || e.getAttribute('aria-label') || '').split('\n')[0], ok: !e.disabled && e.getBoundingClientRect().width > 0 && !!(e.matches('[role=tab]') || e.closest('nav, .tabs')) })));
      const prox = l.find(x => x.ok && x.t && !vistos.has(x.t)); if (!prox) break;
      vistos.add(prox.t); await abas.nth(prox.i).click({ timeout: 2500 }).catch(() => {}); await pg.waitForTimeout(250);
      pg.onde = `${nome} > ${item} > ${prox.t}`; await conferir(pg, rel, pg.onde);
    }
    const j = pg.locator('main .player-link:visible').first();
    if (await j.count()) {
      await j.click({ timeout: 2500 }).catch(() => {}); await pg.waitForTimeout(250); pg.onde = `${nome} > ${item} > cartão`;
      const c = pg.locator('.player-card'); if (await c.count()) { await conferir(pg, rel, pg.onde); await pg.keyboard.press('Escape'); await pg.waitForTimeout(150); rel.ok(!(await c.count()), 'Esc fecha o cartão do jogador', pg.onde); if (await c.count()) await pg.reload(); }
    }
  }
}
(async () => {
  const server = await serve(port), browser = await chromium.launch();
  const casos = fases.flatMap((f, i) => [{ f, nome: `${f} computador`, vp: { width: 1366, height: 860 }, tema: i % 2 ? 'dark' : 'light' }, { f, nome: `${f} celular`, vp: { width: 390, height: 844 }, tema: i % 2 ? 'light' : 'dark' }]);
  try {
    const fila = [...casos]; // três abas de navegador por vez
    await Promise.all([0, 1, 2].map(async () => { for (let c; (c = fila.shift());) { const pg = await abrir(browser, `http://localhost:${port}/`, rel, { ...c, save: path.join(dir, `${c.f}.json`) }); try { await percorre(pg, c.nome); } catch (e) { rel.ok(false, `percurso interrompido: ${e.message.split('\n')[0]}`, pg.onde); } await pg.context().close(); } }));
  } finally { await browser.close(); server.kill(); }
  process.exit(rel.fim());
})().catch(e => { console.error(e); process.exit(1); });
