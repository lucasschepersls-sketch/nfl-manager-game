/**
 * Carreiras guardadas na conta: dois aparelhos com o mesmo banco. O banco é uma imitação com os limites do verdadeiro
 * (256 KB por documento, caminhos pares e ímpares, área privada por pessoa). Uso: node e2e/conta.cjs
 */
const { ROOT, arg, serve, relatorio, abrir, conferir, chromium } = require('./base.cjs');
const path = require('node:path'), fs = require('node:fs');
const port = +arg('porta', '4186'), rel = relatorio('conta', 'npm run test:conta'), url = `http://localhost:${port}/`;
const banco = new Map(); let fora = false, escritas = 0;
function op(tipo, p, d) {
  if (fora) return { erro: 'unavailable' };
  const n = p.split('/').length;
  rel.ok(p.startsWith('data/users/u_1/') || p === 'data/users/u_1', 'nada sai da área privada da pessoa', p);
  rel.ok((tipo === 'lista') === (n % 2 === 1), 'caminho válido no banco', p);
  if (tipo === 'grava') { const t = JSON.stringify(d); escritas++; if (!rel.ok(Buffer.byteLength(t) <= 256 * 1024, 'cada documento cabe em 256 KB', `${p} ${t.length}`)) return { erro: 'invalid_argument' }; banco.set(p, t); return {}; }
  if (tipo === 'apaga') { banco.delete(p); return {}; }
  if (tipo === 'le') return { d: banco.has(p) ? JSON.parse(banco.get(p)) : undefined };
  return { l: [...banco].filter(([k]) => k.startsWith(`${p}/`) && k.split('/').length === n + 1).map(([k, v]) => ({ id: k.split('/').pop(), d: JSON.parse(v) })) };
}
const imitacao = () => {
  const vai = async (...a) => { const r = await window.__op(...a); if (r.erro) throw Object.assign(new Error(r.erro), { code: r.erro }); return r; };
  const snap = (id, d) => ({ id, exists: d !== undefined, data: () => d });
  const doc = p => ({ id: p.split('/').pop(), get: async () => snap(p.split('/').pop(), (await vai('le', p)).d), set: async d => { await vai('grava', p, d); }, delete: async () => { await vai('apaga', p); }, collection: s => col(`${p}/${s}`) });
  const col = p => ({ doc: id => doc(`${p}/${id}`), get: async () => ({ docs: (await vai('lista', p)).l.map(x => snap(x.id, x.d)) }) });
  window.claude = { use: async n => n === 'db' ? { collection: col } : n === 'user' ? { id: async () => 'u_1' } : n === 'downloads' ? { save: async r => { window.__baixou = r.filename; } } : null };
};
const espera = async (f, regra, onde) => { for (let i = 0; i < 80; i++) { if (await f()) return rel.ok(true, regra); await new Promise(r => setTimeout(r, 150)); } return rel.ok(false, regra, onde); };
(async () => {
  const server = await serve(port), browser = await chromium.launch(), save = path.join(ROOT, '.test', 'saves-1', fs.existsSync(path.join(ROOT, '.test', 'saves-1', 'regular.json')) ? 'regular.json' : '');
  const aparelho = async (nome, semente, conta = true) => { const pg = await abrir(browser, 'about:blank', rel, { nome, vp: { width: 1366, height: 900 }, semente });
    if (conta) { await pg.exposeFunction('__op', op); await pg.addInitScript(imitacao); } await pg.goto(url); return pg; };
  const lista = pg => pg.locator('.panel', { hasText: 'Carreiras salvas' }).last(), itens = pg => lista(pg).locator('li');
  const menu = async pg => { await pg.getByRole('button', { name: 'Menu inicial' }).first().click(); await itens(pg).first().waitFor(); };
  const resumo = () => [...banco].filter(([k]) => k.split('/').length === 4).map(([, v]) => JSON.parse(v));
  try {
    const a = await aparelho('aparelho A', 1); await a.locator('input[type=file]').setInputFiles(save); await a.waitForSelector('main'); await a.waitForTimeout(900);
    await menu(a); await espera(async () => /aqui e na conta/.test(await itens(a).first().innerText()), 'a carreira vai para a conta', 'A');
    rel.ok(/na sua conta do Claude/.test(await a.locator('[data-onde-salva]').innerText()), 'a tela diz onde a carreira fica'); await conferir(a, rel, 'lista na conta');
    rel.ok(resumo().length === 1 && resumo()[0].n >= 1, 'uma carreira na conta', JSON.stringify(resumo()).slice(0, 200));
    await itens(a).first().getByRole('button', { name: 'Exportar' }).click(); await espera(() => a.evaluate(() => !!window.__baixou), 'exportar usa o download do Claude');

    const b = await aparelho('aparelho B', 2); await espera(async () => await itens(b).count() === 1 && /na conta/.test(await itens(b).first().innerText()), 'o outro aparelho enxerga a carreira');
    await itens(b).first().getByRole('button', { name: 'Continuar' }).click(); await b.getByRole('button', { name: 'Menu inicial' }).first().waitFor(); await b.waitForTimeout(900); const v0 = resumo()[0].v;
    await menu(b); await espera(() => resumo()[0].v > v0, 'o segundo aparelho atualiza a conta');

    // A joga sem ter visto a versão de B: as duas ficam
    fora = true; await a.reload(); await itens(a).first().waitFor(); await espera(async () => /Não deu para falar/.test(await a.locator('[data-onde-salva]').innerText()), 'sem conexão a tela avisa e mostra o que está aqui');
    await itens(a).first().getByRole('button', { name: 'Continuar' }).click(); await a.getByRole('button', { name: 'Menu inicial' }).first().waitFor(); await a.waitForTimeout(900); fora = false;
    await menu(a); await espera(() => resumo().filter(r => !r.apagada).length === 2, 'versões diferentes de dois aparelhos ficam as duas', `${resumo().length}`);
    await a.reload(); await espera(async () => await itens(a).count() === 2 && /Versão de outro aparelho/.test(await lista(a).innerText()), 'a versão do outro aparelho aparece com nome');

    // envio cortado no meio não estraga a cópia
    const antes = new Map(banco); for (const [k, v] of antes) if (/\/partes\//.test(k)) { const d = JSON.parse(v), r = JSON.parse(antes.get(k.split('/partes/')[0])); if (d.v !== r.v) banco.set(k, JSON.stringify({ v: 1, t: 'lixo' })); }
    const c = await aparelho('aparelho C', 3); await espera(async () => await itens(c).count() === 2, 'aparelho novo vê as duas'); await itens(c).last().getByRole('button', { name: 'Continuar' }).click(); await c.getByRole('button', { name: 'Menu inicial' }).first().waitFor(); rel.ok(true, 'aparelho novo abre a carreira'); await c.waitForTimeout(900); await menu(c); await c.waitForTimeout(1500);

    // o navegador derruba o banco local, ou não tem onde guardar: a carreira abre do mesmo jeito
    const erroAbrir = pg => lista(pg).getByRole('alert'), abre = async (pg, regra) => { await itens(pg).first().getByRole('button', { name: 'Continuar' }).click(); await espera(async () => await pg.getByRole('button', { name: 'Menu inicial' }).count() > 0, regra, await erroAbrir(pg).innerText({ timeout: 300 }).catch(() => '')); };
    const espia = () => { const o = indexedDB.open.bind(indexedDB); window.__bancos = []; indexedDB.open = (...a) => { const r = o(...a); r.addEventListener('success', () => window.__bancos.push(r.result)); return r; }; };
    await c.addInitScript(espia); await c.reload(); await espera(async () => await itens(c).count() === 2, 'C vê as duas'); await c.evaluate(() => window.__bancos.forEach(d => d.close())); await abre(c, 'reconecta quando o banco local cai'); await c.waitForTimeout(900); await menu(c); await espera(async () => !/copiando|só neste/.test(await lista(c).innerText()), 'C em dia');
    const e = await abrir(browser, 'about:blank', rel, { nome: 'sem espaço local', vp: { width: 1366, height: 900 }, semente: 5 }); await e.exposeFunction('__op', op); await e.addInitScript(imitacao);
    await e.addInitScript(() => { Object.defineProperty(window, 'indexedDB', { value: { open() { throw new Error('bloqueado'); } } }); const s = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k.startsWith('tagm-slot:')) throw new DOMException('cheio', 'QuotaExceededError'); return s.call(this, k, v); }; });
    await e.goto(url); await espera(async () => await itens(e).count() === 2, 'sem espaço local, vê a conta'); const v1 = Math.max(...resumo().map(r => r.v)); await abre(e, 'sem espaço local, abre direto da conta');
    await e.waitForTimeout(900); await menu(e); await espera(() => Math.max(...resumo().map(r => r.v)) > v1, 'sem espaço local, continua copiando para a conta'); rel.ok(resumo().filter(r => !r.apagada).length === 2, 'um aparelho de cada vez não cria versão extra', `${resumo().length}`); await e.close();

    // excluir vale para todos
    await b.reload(); await espera(async () => await itens(b).count() === 2, 'B vê as duas'); await espera(async () => !/copiando|só neste/.test(await lista(b).innerText()), 'B em dia');
    for (let i = 2; i > 0; i--) { await itens(b).first().getByRole('button', { name: 'Excluir' }).click(); await itens(b).first().getByRole('button', { name: 'Confirmar' }).click(); await espera(async () => await itens(b).count() === i - 1, 'excluir tira da lista'); }
    rel.ok(![...banco.keys()].some(k => /\/partes\//.test(k)), 'excluir libera o espaço da conta');
    await c.reload(); await espera(async () => await itens(c).count() === 0, 'a carreira excluída some do aparelho que estava em dia');

    // fora do Claude: tudo segue no navegador
    const d = await aparelho('sem conta', 4, false); await d.locator('input[type=file]').setInputFiles(save); await d.waitForTimeout(1200); await menu(d);
    await espera(async () => /só neste navegador/.test(await d.locator('[data-onde-salva]').innerText()), 'sem conta, a tela diz que fica no navegador'); await d.reload(); await espera(async () => await itens(d).count() === 1, 'sem conta, a carreira continua no navegador');
    console.log(`escritas: ${escritas}`);
  } catch (e) { rel.ok(false, `conta interrompida: ${e.message.split('\n').slice(0, 3).join(' ')}`); } finally { await browser.close(); server.kill(); }
  process.exit(rel.fim());
})().catch(e => { console.error(e); process.exit(1); });
