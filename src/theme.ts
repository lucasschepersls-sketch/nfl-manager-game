export type Theme = 'light' | 'dark';
const KEY = 'tagm-theme';

export const currentTheme = (): Theme =>
  document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

export function applyTheme(t: Theme, persist = true) {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0E1522' : '#F2F5F8');
  if (persist) { try { localStorage.setItem(KEY, t); } catch { /* sem storage: vale só nesta aba */ } }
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
