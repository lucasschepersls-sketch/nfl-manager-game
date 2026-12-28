/**
 * Usuário imprevisível: clica, escolhe e digita ao acaso (com semente) em cada fase da temporada, e confere a tela a cada passo.
 * No fim, abre o save automático e confere as regras do mundo. Uso: npm run test:macaco -- --fases off2 --passos 150
 */
const path = require('node:path'); const fs = require('node:fs');
const { ROOT, arg, serve, relatorio, abrir, conferir, chromium } = require('./base.cjs');
const seed = +arg('seed', '1'), passos = +arg('passos', '140'), dir = path.join(ROOT, '.test', `saves-${arg('saves', '1')}`), port = +arg('porta', '4182');
const fases = arg('fases', fs.readdirSync(dir).map(f => f.replace('.json', '')).join(',')).split(',').filter(f => fs.existsSync(path.join(dir, `${f}.json`)));
const rel = relatorio('macaco', `npm run test:macaco -- --fases ${fases.join(',')} --seed ${seed}`);
// sair da carreira ou baixar arquivo só encerraria o passeio
const NAO = /Menu inicial|Exportar|Baixar|Importar|Apagar|Excluir save|Almanaque/i;

async function passeia(pg, nome, semente) {
  let a = semente >>> 0; const sorte = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }, trilha = [];
  for (let i = 0; i < passos; i++) {
    const alvos = pg.locator('button:visible:enabled, select:visible:enabled, input[type=range]:visible, input[type=checkbox]:visible, .player-link:visible');
    const l = await alvos.evaluateAll(es => es.map((e, i) => { const b = e.getBoundingClientRect(), dlg = document.querySelector('[role=dialog]'); return { i, tag: e.tagName, tipo: e.type, t: (e.innerText?.trim() || e.getAttribute('aria-label') || e.title || '').replace(/\s+/g, ' ').slice(0, 50), ok: b.width > 0 && (!dlg || dlg.contains(e)), menu: !!e.closest('aside, header') }; }));
    const uteis = l.filter(x => x.ok && !NAO.test(x.t)); if (!uteis.length) { await pg.keyboard.press('Escape'); await pg.waitForTimeout(150); continue; }
    // o conteúdo da tela vale mais que o menu
    const dentro = uteis.filter(x => !x.menu), escolha = (dentro.length && sorte() < 0.82 ? dentro : uteis), x = escolha[Math.floor(sorte() * escolha.length)], el = alvos.nth(x.i);
    trilha.push(x.t || x.tag); pg.onde = `${nome} passo ${i}: ${trilha.slice(-4).join(' > ')}`;
    try {
      if (x.tag === 'SELECT') { const v = await el.locator('option:not([disabled])').evaluateAll(o => o.map(y => y.value)); if (v.length) await el.selectOption(v[Math.floor(sorte() * v.length)], { timeout: 1500 }); }
      else if (x.tipo === 'range') { await el.focus({ timeout: 1500 }); await pg.keyboard.press(sorte() < 0.5 ? 'ArrowRight' : 'ArrowLeft'); }
      else await el.click({ timeout: 1500 });
    } catch { /* coberto por outro elemento ou saiu da tela: segue */ }
    await pg.waitForTimeout(110);
    if (!(await conferir(pg, rel, pg.onde))) break;
    if (sorte() < 0.12) await pg.keyboard.press('Escape');
  }
  // o save automático precisa abrir de novo
  await pg.waitForTimeout(900);
  const r = await pg.evaluate(() => new Promise(ok => {
    const q = indexedDB.open('tagm-saves'); q.onerror = () => ok(null);
    q.onsuccess = () => { const d = q.result, n = [...d.objectStoreNames], jogos = []; let f = 0; if (!n.length) return ok(null); const t = d.transaction(n);
      for (const s of n) { const a = t.objectStore(s).getAll(); a.onsuccess = () => { for (const v of a.result) { const g = typeof v === 'string' ? JSON.parse(v) : v?.data; if (g?.players) jogos.push(g); } if (++f === n.length) fim(); }; }
      const fim = () => { const g = jogos.sort((a, b) => b.players.length - a.players.length)[0]; if (!g) return ok(null);
        const todos = [...g.players, ...g.faPool, ...g.draftClass], ids = new Set(), times = new Set(g.teams.map(t => t.id)), rep = todos.find(p => ids.has(p.id) || !ids.add(p.id));
        ok({ rep: rep?.nome, orfao: g.players.find(p => !times.has(p.teamId))?.nome, livre: g.faPool.find(p => p.teamId)?.nome, nan: todos.find(p => [p.ovr, p.pot, p.salario, p.contrato, p.idade].some(v => typeof v !== 'number' || !isFinite(v)))?.nome,
          caixa: g.teams.find(t => !isFinite(t.dinheiro) || (t.deadCap != null && !isFinite(t.deadCap)))?.sigla, moral: g.players.find(p => p.moral < 0 || p.moral > 100)?.nome }); }; };
  }));
  if (rel.ok(r, 'a carreira fica salva sozinha', nome)) for (const [k, regra] of [['rep', 'nenhum jogador duplicado'], ['orfao', 'todo jogador do elenco tem time'], ['livre', 'free agent não tem time'], ['nan', 'números do jogador válidos'], ['caixa', 'caixa e dead cap válidos'], ['moral', 'moral de 0 a 100']]) rel.ok(!r[k], `depois do passeio: ${regra}`, `${nome}: ${r[k]}`);
  await pg.reload(); await pg.waitForTimeout(700); pg.onde = `${nome} depois de recarregar`; await conferir(pg, rel, pg.onde);
}
(async () => {
  const server = await serve(port), browser = await chromium.launch();
  try {
    const fila = fases.map((f, i) => ({ f, nome: f, vp: i % 3 === 2 ? { width: 390, height: 844 } : { width: 1366, height: 860 }, tema: i % 2 ? 'dark' : 'light', modo: ['criticos', 'completo', 'assistir'][i % 3], semente: seed * 1009 + i }));
    await Promise.all([0, 1, 2].map(async () => { for (let c; (c = fila.shift());) { const pg = await abrir(browser, `http://localhost:${port}/`, rel, { ...c, save: path.join(dir, `${c.f}.json`) }); try { await passeia(pg, c.nome, c.semente); } catch (e) { rel.ok(false, `passeio interrompido: ${e.message.split('\n')[0]}`, pg.onde); } await pg.context().close(); } }));
  } finally { await browser.close(); server.kill(); }
  process.exit(rel.fim());
})().catch(e => { console.error(e); process.exit(1); });
