export type Theme = 'light' | 'dark';
const KEY = 'tagm-theme';

export const currentTheme = (): Theme =>
  document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

export function applyTheme(t: Theme, persist = true) {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#151B18' : '#F2F5F8');
  if (persist) { try { localStorage.setItem(KEY, t); } catch { /* sem storage: vale só nesta aba */ } }
  window.dispatchEvent(new CustomEvent('tagm-theme', { detail: t }));
}

/** Sem escolha salva, acompanha o sistema quando ele muda. */
export function followSystemTheme(onChange: (t: Theme) => void) {
  const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
  if (!mq) return () => {};
  const h = (e: MediaQueryListEvent) => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(KEY); } catch { /* ignora */ }
    if (saved) return;
    const t: Theme = e.matches ? 'dark' : 'light';
    applyTheme(t, false); onChange(t);
  };
  mq.addEventListener('change', h);
  return () => mq.removeEventListener('change', h);
}

/* ---------- tema escuro na paleta do clube ---------- */
const hsl = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s * 100, l * 100];
};
const c = (h: number, s: number, l: number) => `hsl(${h.toFixed(0)} ${s.toFixed(0)}% ${l.toFixed(0)}%)`;

/** Fundo grafite tingido pela cor do clube; destaque na cor do time, clareada para ler no escuro. */
export function teamDarkPalette(cor: string, cor2: string): Record<string, string> {
  const [h1, s1, l1] = hsl(cor);
  const [h2, s2, l2] = hsl(cor2);
  // cor "de verdade" do time: a primeira com saturação suficiente (Raiders e Steelers têm preto como primária)
  const vivid = (s: number, l: number) => s >= 30 && l >= 12 && l <= 92;
  // destaque: a primeira cor viva (Steelers têm preto como primária); sem nenhuma, prata neutra
  const accent = vivid(s1, l1) ? [h1, s1] : vivid(s2, l2) ? [h2, s2] : null;
  const [ah, as] = accent ?? [210, 0];
  // fundo: tom da primária, mesmo escura (verde dos Packers, marinho dos Patriots)
  const [bh, bs] = s1 >= 12 && l1 >= 6 ? [h1, s1] : accent ? [ah, as] : [210, 0];
  const ts = Math.max(Math.min(bs, 60) * 0.3, 4);
  const accS = accent ? Math.min(Math.max(as, 55), 90) : 6;
  const btnS = accent ? Math.min(accS, 75) : 8;
  return {
    '--color-pitch': c(bh, ts, 7.5),
    '--color-pitcho': c(bh, ts, 9.5),
    '--color-panel': c(bh, ts * 0.9, 11.5),
    '--color-panel2': c(bh, ts * 0.9, 13.5),
    '--color-raise': c(bh, ts * 1.1, 17),
    '--color-line': c(bh, ts * 0.8, 25),
    '--color-line2': c(bh, ts * 0.8, 18),
    '--color-ink': c(bh, 12, 94),
    '--color-dim': c(bh, 9, 76),
    '--color-faint': c(bh, 7, 61),
    '--color-gold': c(ah, accS, accent ? 70 : 78),
    '--color-goldhi': c(ah, accS, accent ? 80 : 88),
    '--btn-primary': c(ah, btnS, accent ? 44 : 38),
    '--btn-primary-hi': c(ah, btnS, accent ? 38 : 32),
    '--btn-primary-edge': c(ah, btnS, 22),
    '--scroll': c(bh, ts * 0.8, 25),
  };
}

let applied: string[] = [];
/** Aplica (ou remove, com null) a paleta do clube sobre o tema escuro. */
export function setTeamPalette(vars: Record<string, string> | null) {
  const root = document.documentElement.style;
  for (const k of applied) root.removeProperty(k);
  applied = [];
  if (!vars) return;
  for (const [k, v] of Object.entries(vars)) { root.setProperty(k, v); applied.push(k); }
}
