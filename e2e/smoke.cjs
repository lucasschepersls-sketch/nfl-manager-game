/**
 * Teste de fumaça de ponta a ponta: abre o jogo compilado, começa uma carreira, joga uma semana
 * e passa pelas telas principais no desktop e no celular, nos temas claro e escuro.
 * Falha se houver erro de JavaScript na página ou rolagem horizontal no celular.
 * Uso: npm run e2e   (compila em .e2e-dist e serve com vite preview)
 */
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

let chromium;
try { ({ chromium } = require('playwright')); } catch { console.error('Playwright não encontrado: npm i --no-save playwright && npx playwright install chromium'); process.exit(1); }

const ROOT = path.join(__dirname, '..');
const PORT = 4179;
const URL = `http://localhost:${PORT}/`;
const SHOTS = path.join(ROOT, '.e2e-dist', 'shots');

function serve() {
  const p = spawn(process.execPath, [path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--outDir', '.e2e-dist', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'pipe' });
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('vite preview não subiu')), 20000);
    p.stdout.on('data', d => { if (String(d).includes(String(PORT))) { clearTimeout(t); resolve(p); } });
    p.on('exit', c => reject(new Error(`vite preview saiu (${c})`)));
  });
}

async function run() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = await serve();
  const browser = await chromium.launch();
  const falhas = [];
  const casos = [
    { nome: 'desktop-claro', vp: { width: 1300, height: 900 }, tema: 'light' },
    { nome: 'celular-escuro', vp: { width: 390, height: 844 }, tema: 'dark' },
  ];
  try {
    for (const c of casos) {
      const pg = await browser.newPage({ viewport: c.vp });
      pg.on('pageerror', e => falhas.push(`${c.nome}: erro JS: ${e.message}`));
      pg.on('dialog', d => d.accept());
      await pg.route(/espncdn|googleapis|gstatic/, r => r.abort());
      await pg.addInitScript(t => { try { localStorage.setItem('tagm-theme', t); } catch { /* */ } }, c.tema);
      await pg.goto(URL);
      await pg.evaluate(() => indexedDB.deleteDatabase('tagm-saves'));
      await pg.getByText(/Assumir o comando/i).first().click();
      await pg.waitForSelector('main', { timeout: 15000 });
      await pg.waitForTimeout(800);

      const overflow = async onde => {
        if (c.vp.width > 500) return;
        const [sw, w] = await pg.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
        if (sw > w + 2) falhas.push(`${c.nome}: rolagem horizontal em ${onde} (${sw}px > ${w}px)`);
      };
      const tela = async (atalho, onde, espera) => {
        await pg.keyboard.press('g'); await pg.keyboard.press(atalho);
        await pg.waitForTimeout(700);
        if (espera && !(await pg.getByText(espera).first().isVisible().catch(() => false))) falhas.push(`${c.nome}: ${onde} sem "${espera}"`);
        await overflow(onde);
        await pg.screenshot({ path: path.join(SHOTS, `${c.nome}-${onde}.png`) });
      };

      await overflow('home');
      if (!(await pg.getByText('Precisa de você').first().isVisible().catch(() => false))) falhas.push(`${c.nome}: home sem "Precisa de você"`);
      // joga a primeira semana (pré-temporada ou rodada 1) pela barra de espaço
      await pg.keyboard.press('Space');
      await pg.waitForTimeout(2500);
      await pg.screenshot({ path: path.join(SHOTS, `${c.nome}-partida.png`) });
      // a partida abre ao vivo: simula o resto e registra o resultado
      const resto = pg.getByRole('button', { name: /Simular o resto/ }).first();
      if (await resto.isVisible().catch(() => false)) {
        await resto.click(); await pg.waitForTimeout(800);
        const fim = pg.getByRole('button', { name: /Encerrar e ver o pós-jogo/ }).first();
        if (await fim.isVisible().catch(() => false)) { await fim.click(); await pg.waitForTimeout(1200); }
        else falhas.push(`${c.nome}: partida ao vivo sem "Encerrar e ver o pós-jogo"`);
      } else falhas.push(`${c.nome}: partida sem "Simular o resto"`);
      await tela('h', 'home', 'Sua semana');
      await tela('e', 'elenco');
      await tela('d', 'depth', 'Cobrir lesões e vagas sozinho');
      await tela('m', 'mercado');
      await tela('t', 'trocas', 'Propor troca');
      await tela('c', 'classificacao');
      await tela('l', 'liga');
      await tela('x', 'graficos', 'Comparar temporadas');
      await tela('v', 'vagas', 'Mercado de técnicos');
      await tela('s', 'scouting', 'Seus olheiros cuidam do resto');
      await pg.close();
    }
  } finally {
    await browser.close();
    server.kill();
  }
  if (falhas.length) { console.error(`✗ ${falhas.length} falha(s):\n- ${falhas.join('\n- ')}`); process.exit(1); }
  console.log(`✓ e2e ok (${casos.length} cenários). Capturas em ${path.relative(ROOT, SHOTS)}/`);
}

run().catch(e => { console.error(e); process.exit(1); });
