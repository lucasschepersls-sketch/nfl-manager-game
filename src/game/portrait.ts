/**
 * Rostos em pixel art (32x32) para jogadores sem foto real: calouros do draft,
 * reposições e elencos gerados. Mesmo enquadramento das fotos reais pixeladas:
 * cabeça ao centro, pescoço e ombros com a camisa do time.
 * Sempre o mesmo rosto para o mesmo jogador (semente = id).
 */
export const PORTRAIT_N = 32;

type RGB = [number, number, number];
const hex = (h: string): RGB => {
  const v = h.replace('#', '');
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
};
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map(i => Math.round(a[i] * (1 - t) + b[i] * t)) as RGB;
const dark = (c: RGB, t: number) => mix(c, [0, 0, 0], t);
const light = (c: RGB, t: number) => mix(c, [255, 255, 255], t);

function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SKIN = ['#f3cfb3', '#e5b48f', '#cf9a72', '#b07a52', '#93603d', '#76492c', '#5c3820', '#452a18'];
const SKIN_W = [6, 8, 8, 10, 14, 18, 18, 12];
const HAIR = ['#1b1410', '#2a1c14', '#3d2a1c', '#5a3b23', '#8a6236', '#c49a55', '#8e3b1e'];
const STYLES = ['buzz', 'curto', 'afro', 'dreads', 'careca', 'flattop', 'trancas', 'topete'] as const;
const BEARDS = ['nada', 'nada', 'rala', 'cheia', 'cavanhaque', 'bigode'] as const;

export interface PortraitLook {
  pele: string; cabelo: string; estilo: typeof STYLES[number]; barba: typeof BEARDS[number]; sorriso: boolean;
}

export function lookFor(seed: string): PortraitLook {
  const r = seeded(seed);
  const pickW = (w: number[]) => { let x = r() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) { x -= w[i]; if (x < 0) return i; } return w.length - 1; };
  const pele = pickW(SKIN_W);
  // cabelo claro e ruivo só em pele clara
  const cabelo = pele <= 2 ? Math.floor(r() * HAIR.length) : Math.floor(r() * 4);
  const estiloIdx = pele >= 4 ? pickW([3, 2, 4, 4, 2, 2, 3, 1]) : pickW([4, 5, 0, 1, 2, 1, 0, 4]);
  return {
    pele: SKIN[pele], cabelo: HAIR[cabelo], estilo: STYLES[estiloIdx],
    barba: BEARDS[Math.floor(r() * BEARDS.length)], sorriso: r() < 0.55,
  };
}

/** Pixels RGBA (32*32*4) do retrato. */
export function portraitPixels(seed: string, camisa = '#5b6770', gola = '#e8e8e8'): Uint8ClampedArray {
  const N = PORTRAIT_N;
  const px = new Uint8ClampedArray(new ArrayBuffer(N * N * 4));
  const L = lookFor(seed);
  const set = (x: number, y: number, c: RGB) => {
    if (x < 0 || y < 0 || x >= N || y >= N) return;
    const i = (y * N + x) * 4; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
  };
  const skin = hex(L.pele), skinS = dark(skin, 0.18), skinL = light(skin, 0.12);
  const hair = hex(L.cabelo), hairS = dark(hair, 0.35), hairL = light(hair, 0.15);
  const jersey = hex(camisa), jerseyS = dark(jersey, 0.25), collar = hex(gola);

  // ombros e camisa
  for (let y = 24; y < N; y++) {
    const w = Math.min(15, 7 + (y - 24) * 1.7);
    for (let x = Math.round(16 - w); x < Math.round(16 + w); x++) set(x, y, x < 16 - w + 2 || x >= 16 + w - 2 ? jerseyS : jersey);
  }
  // pescoço e gola
  for (let y = 20; y <= 25; y++) for (let x = 13; x <= 18; x++) set(x, y, x === 18 || y === 21 ? skinS : skin);
  for (let x = 12; x <= 19; x++) set(x, 24, collar);
  set(12, 25, collar); set(19, 25, collar); set(13, 25, collar); set(18, 25, collar);
  for (let x = 14; x <= 17; x++) set(x, 25, skinS);
  for (let x = 14; x <= 17; x++) set(x, 26, collar);

  // cabeça (elipse) e orelhas
  const inHead = (x: number, y: number) => ((x + 0.5 - 16) / 6.6) ** 2 + ((y + 0.5 - 12) / 8.6) ** 2 <= 1;
  for (let y = 3; y <= 21; y++) for (let x = 8; x <= 23; x++) if (inHead(x, y)) set(x, y, x >= 21 || y >= 20 ? skinS : x <= 10 && y <= 8 ? skinL : skin);
  for (const [x, y] of [[8, 11], [8, 12], [8, 13], [23, 11], [23, 12], [23, 13]]) set(x, y, skinS);

  // cabelo
  const topo = (limite: number, c: RGB, c2: RGB) => {
    for (let y = 3; y <= limite; y++) for (let x = 8; x <= 23; x++) if (inHead(x, y)) set(x, y, (x + y) % 5 === 0 ? c2 : c);
  };
  switch (L.estilo) {
    case 'buzz': topo(6, hairS, hair); break;
    case 'curto':
      topo(7, hair, hairS);
      for (let x = 12; x <= 19; x++) set(x, 3, hair);
      set(9, 8, hair); set(22, 8, hair); set(9, 9, hairS); set(22, 9, hairS);
      break;
    case 'topete':
      topo(7, hair, hairS);
      for (let x = 10; x <= 21; x++) { set(x, 3, hair); set(x, 2, x > 11 && x < 20 ? hair : hairS); if (x > 12 && x < 19) set(x, 1, hairL); }
      break;
    case 'afro':
      for (let y = 0; y <= 13; y++) for (let x = 5; x <= 26; x++) {
        const d = ((x + 0.5 - 16) / 10) ** 2 + ((y + 0.5 - 7) / 7.4) ** 2;
        if (d <= 1 && (y <= 7 || !inHead(x, y))) set(x, y, (x * 3 + y * 7) % 6 === 0 ? hairL : (x + y) % 3 === 0 ? hairS : hair);
      }
      break;
    case 'dreads':
      topo(7, hair, hairS);
      for (let x = 10; x <= 21; x++) set(x, 2, hair);
      for (let y = 5; y <= 24; y++) {
        for (const x of [6, 8, 23, 25]) set(x, y, (y + x) % 3 === 0 ? hairS : hair);
        if (y >= 9) { set(7, y, hairS); set(24, y, hairS); }
      }
      break;
    case 'flattop':
      for (let y = 0; y <= 6; y++) for (let x = 9; x <= 22; x++) if (y <= 3 || inHead(x, y)) set(x, y, y === 0 ? hairL : (x + y) % 4 === 0 ? hairS : hair);
      break;
    case 'trancas':
      for (let y = 3; y <= 7; y++) for (let x = 8; x <= 23; x++) if (inHead(x, y)) set(x, y, x % 2 === 0 ? hair : hairS);
      break;
    case 'careca':
      set(12, 5, light(skin, 0.3)); set(13, 5, light(skin, 0.3)); set(12, 6, skinL);
      break;
  }

  // rosto
  const brow = L.estilo === 'careca' || L.estilo === 'buzz' ? dark(skin, 0.5) : hairS;
  for (const x of [11, 12, 13, 18, 19, 20]) set(x, 9, brow);
  const olho: RGB = [28, 20, 16];
  for (const x of [12, 13, 18, 19]) set(x, 11, olho);
  set(12, 11, mix(olho, [235, 235, 235], 0.25)); set(19, 11, mix(olho, [235, 235, 235], 0.25));
  set(16, 13, skinS); set(16, 14, skinS); set(15, 14, dark(skin, 0.28)); set(17, 14, dark(skin, 0.28));
  const labio = mix(skin, [120, 40, 40], 0.35);
  if (L.sorriso) {
    for (let x = 14; x <= 17; x++) set(x, 17, [240, 236, 228]);
    set(13, 16, labio); set(18, 16, labio); set(14, 18, labio); set(15, 18, labio); set(16, 18, labio); set(17, 18, labio);
  } else for (let x = 14; x <= 17; x++) set(x, 17, labio);

  // barba
  const pelo = mix(hair, skin, 0.15);
  if (L.barba === 'rala') for (let y = 15; y <= 20; y++) for (let x = 10; x <= 21; x++) {
    if (inHead(x, y) && !inHead(x, y + 1) || (inHead(x, y) && (x <= 11 || x >= 20) && y >= 15)) set(x, y, mix(skin, hair, 0.55));
  }
  if (L.barba === 'cheia') for (let y = 13; y <= 21; y++) for (let x = 9; x <= 22; x++) {
    if (!inHead(x, y)) continue;
    const boca = y === 17 && x >= 14 && x <= 17;
    if ((y >= 16 || x <= 11 || x >= 20) && !boca) set(x, y, (x + y) % 4 === 0 ? hairS : pelo);
  }
  if (L.barba === 'cavanhaque') { for (let x = 14; x <= 17; x++) { set(x, 19, pelo); set(x, 16, pelo); } set(15, 20, pelo); set(16, 20, pelo); }
  if (L.barba === 'bigode') for (let x = 13; x <= 18; x++) set(x, 16, pelo);
  return px;
}

const cache = new Map<string, string>();

/** dataURL do retrato (navegador). */
export function portraitDataUrl(seed: string, camisa?: string, gola?: string): string {
  const key = `${seed}|${camisa}|${gola}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') return '';
  const c = document.createElement('canvas');
  c.width = c.height = PORTRAIT_N;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  ctx.putImageData(new ImageData(portraitPixels(seed, camisa, gola) as Uint8ClampedArray<ArrayBuffer>, PORTRAIT_N, PORTRAIT_N), 0, 0);
  const url = c.toDataURL();
  cache.set(key, url);
  return url;
}
