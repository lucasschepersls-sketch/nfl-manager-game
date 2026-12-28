/** Base dos testes de tela: servidor do jogo compilado, navegador, relatório e checagens que valem em qualquer tela. */
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch { console.error('Playwright não encontrado: npm i --no-save playwright && npx playwright install chromium'); process.exit(1); }

const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(ROOT, '.test', 'capturas');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };

function serve(port) {
  const p = spawn(process.execPath, [path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--outDir', '.e2e-dist', '--port', String(port), '--strictPort'], { cwd: ROOT, stdio: 'pipe' });
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('vite preview não subiu')), 20000);
    p.stdout.on('data', d => { if (String(d).includes(String(port))) { clearTimeout(t); resolve(p); } });
    p.on('exit', c => reject(new Error(`vite preview saiu (${c})`)));
  });
}

function relatorio(suite, repetir) {
  const falhas = new Map(); let feitos = 0;
  return {
    ok(cond, regra, onde = '') { feitos++; if (cond) return true; const f = falhas.get(regra); if (f) { f.n++; if (f.ex.length < 4 && !f.ex.includes(onde)) f.ex.push(onde); } else falhas.set(regra, { n: 1, ex: [onde] }); return false; },
    fim() {
      for (const [r, f] of falhas) {
        const txt = `[${suite}] ${r}: ${f.n}x. ${f.ex.join(' ; ')}`; console.error(`✗ ${txt}`);
        if (process.env.GITHUB_ACTIONS) console.log(`::error title=${suite}::${txt.replace(/\n/g, ' ').slice(0, 900)} | repetir: ${repetir}`);
      }
      console.log(falhas.size ? `✗ ${suite}: ${falhas.size} regra(s) quebrada(s) em ${feitos} verificações. Repetir: ${repetir}` : `✓ ${suite}: ${feitos} verificações`);
      return falhas.size ? 1 : 0;
    },
  };
}

/** Abre um save (ou a tela inicial) com sorteio de semente fixa. */
async function abrir(browser, url, rel, { nome, vp, tema = 'light', save, modo = 'assistir', semente = 1 }) {
  const ctx = await browser.newContext({ viewport: vp, reducedMotion: 'reduce' }), pg = await ctx.newPage();
  pg.setDefaultTimeout(8000);
  pg.onde = nome;
  pg.on('pageerror', e => rel.ok(false, `erro de JavaScript: ${e.message.slice(0, 160)}`, pg.onde));
  pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) rel.ok(false, `erro no console: ${m.text().replace(/\s+/g, ' ').slice(0, 220)}`, pg.onde); });
  pg.on('dialog', d => d.accept());
  await pg.route(/espncdn|googleapis|gstatic/, r => r.abort());
  await pg.addInitScript(([t, m, s]) => {
    try { localStorage.setItem('tagm-theme', t); if (!localStorage.getItem('tagm-modo')) localStorage.setItem('tagm-modo', m); } catch { /* */ }
    let a = s >>> 0; Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  }, [tema, modo, semente]);
  await pg.goto(url);
  if (save) { await pg.locator('input[type=file]').setInputFiles(save); await pg.waitForSelector('main'); await pg.waitForTimeout(700); }
  return pg;
}

/** Regras de qualquer tela: nada quebrado, nada vazando, nada sem nome. */
async function conferir(pg, rel, onde) {
  // máquina ocupada: a tela pode ainda estar carregando; se nunca abrir, a regra da tela vazia acusa
  await pg.waitForFunction(() => !/^\s*Abrindo…\s*$/.test(document.querySelector('main')?.innerText ?? ''), null, { timeout: 8000 }).catch(() => {});
  const r = await pg.evaluate(() => {
    const main = document.querySelector('main') ?? document.body, txt = document.body.innerText;
    const ruim = /(?:^|[^\w])(undefined|NaN|\[object \w+\]|Infinity|null)(?:[^\w]|$)/.exec(txt);
    const vis = e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
    const semNome = [...document.querySelectorAll('button, a[href], select, input:not([type=hidden]):not([type=file])')].filter(e => vis(e) && !(e.textContent?.trim() || e.getAttribute('aria-label') || e.title || e.getAttribute('aria-labelledby') || e.labels?.length || e.placeholder || e.querySelector('img[alt]:not([alt=""]), svg[aria-label], title')));
    const ids = [...document.querySelectorAll('[id]')].map(e => e.id), rep = ids.find((x, i) => x && ids.indexOf(x) !== i);
    return { sobra: document.documentElement.scrollWidth - innerWidth, ruim: ruim && txt.slice(Math.max(0, ruim.index - 40), ruim.index + 40).replace(/\s+/g, ' '), vazio: main.innerText.trim().length < 20,
      erro: /Algo deu errado/.test(txt), semNome: semNome.slice(0, 2).map(e => e.outerHTML.slice(0, 110)), rep };
  });
  rel.ok(r.sobra <= 2, 'a página não rola para o lado', `${onde} (${r.sobra}px)`);
  rel.ok(!r.ruim, 'sem undefined, NaN ou null no texto', `${onde}: "${r.ruim}"`);
  rel.ok(!r.vazio, 'nenhuma tela vazia', onde);
  const semErro = rel.ok(!r.erro, 'nenhuma ação falha ("Algo deu errado")', onde);
  rel.ok(!r.semNome.length, 'todo botão e campo tem nome', `${onde}: ${r.semNome[0]}`);
  rel.ok(!r.rep, 'nenhum id repetido na página', `${onde}: ${r.rep}`);
  if (r.sobra > 2 || r.ruim || r.vazio || r.erro) { fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, `${onde.replace(/[^\w-]+/g, '_').slice(0, 90)}.png`) }).catch(() => {}); }
  return semErro;
}
module.exports = { ROOT, SHOTS, arg, serve, relatorio, abrir, conferir, chromium };
