/**
 * Rostos ilustrados (2D) para jogadores sem foto real: calouros do draft,
 * reposições e elencos gerados. Mesmo enquadramento das fotos reais:
 * cabeça ao centro, pescoço e ombros com a camisa do time.
 * Sempre o mesmo rosto para o mesmo jogador (semente = id).
 */
import { raizId } from './ids';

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

type RGB = [number, number, number];
const hex = (h: string): RGB => {
  const v = h.replace('#', '');
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
};
const toHex = (c: RGB) => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const mix = (a: string, b: string, t: number) => { const x = hex(a), y = hex(b); return toHex([0, 1, 2].map(i => x[i] * (1 - t) + y[i] * t) as RGB); };
export const shade = (c: string, t: number) => mix(c, '#000000', t);
export const tint = (c: string, t: number) => mix(c, '#ffffff', t);

const SKIN = ['#f5d2b8', '#e8b998', '#d29d76', '#b57f58', '#966343', '#7a4c31', '#5f3a24', '#4a2c1b'];
const SKIN_W = [6, 8, 8, 10, 14, 18, 18, 12];
const HAIR = ['#1a1310', '#2b1d15', '#3e2a1d', '#5c3d25', '#8a6236', '#c9a061', '#9a4422'];
const EYES = ['#3b2516', '#4e3320', '#2a1a10', '#4f6b3a', '#3d5f86'];
export const STYLES = ['buzz', 'curto', 'afro', 'dreads', 'careca', 'flattop', 'trancas', 'topete', 'longo'] as const;
export const BEARDS = ['nada', 'nada', 'rala', 'cheia', 'cavanhaque', 'bigode', 'queixo'] as const;

export interface PortraitLook {
  pele: string; cabelo: string; olhos: string;
  estilo: typeof STYLES[number]; barba: typeof BEARDS[number];
  sorriso: number;       // 0 sério · 1 sorriso leve · 2 sorriso aberto
  mandibula: number;     // 0 estreita .. 1 larga
  sobrancelha: number;   // inclinação
  eyeBlack: boolean;     // pintura sob os olhos
  orelhas: number;
  nariz?: number;        // 0 fino .. 1 largo
}

export function lookFor(seed: string): PortraitLook {
  const r = seeded(raizId(seed));
  const pickW = (w: number[]) => { let x = r() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) { x -= w[i]; if (x < 0) return i; } return w.length - 1; };
  const pele = pickW(SKIN_W);
  const clara = pele <= 2;
  const cabelo = clara ? pickW([3, 3, 3, 3, 2, 2, 1]) : pickW([6, 4, 2, 1, 0, 0, 0]);
  const estilo = clara ? pickW([4, 5, 0, 0, 2, 1, 0, 4, 3]) : pickW([3, 3, 4, 4, 2, 2, 3, 1, 0]);
  return {
    pele: SKIN[pele], cabelo: HAIR[cabelo], olhos: clara ? EYES[pickW([3, 3, 1, 2, 2])] : EYES[pickW([4, 3, 4, 0, 0])],
    estilo: STYLES[estilo], barba: BEARDS[Math.floor(r() * BEARDS.length)],
    sorriso: pickW([3, 4, 4]), mandibula: r(), sobrancelha: r() * 2 - 1, eyeBlack: r() < 0.18, orelhas: r(), nariz: r(),
  };
}
