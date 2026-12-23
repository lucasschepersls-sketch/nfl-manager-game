import { memo } from 'react';
import { useGame } from '../state/store';
import type { Player } from '../game/types';
import { lookFor, mix, shade, tint, BEARDS, STYLES, type PortraitLook } from '../game/portrait';
import idx from '../game/portraits.json';

/** Traços medidos nas fotos reais: [pele, cabelo, estilo, barba, sorriso]. */
const REAL = idx as unknown as Record<string, [string, string, number, number, number]>;
/** ids dos jogadores criados a partir dos elencos reais */
const isReal = (id: string) => /^r(\d|fa2-)/.test(id);
const INK = '#1e1614';

function realLook(nome: string): Partial<PortraitLook> | undefined {
  const r = REAL[nome];
  if (!r) return undefined;
  return { pele: r[0], cabelo: r[1], estilo: STYLES[r[2]], barba: BEARDS[r[3]], sorriso: r[4], eyeBlack: false };
}

/** Retrato 2D. Jogadores reais: o mesmo desenho dos calouros, com pele, cabelo, barba e sorriso tirados da foto. */
export function Portrait({ p, size = 40, className = '' }: { p: Pick<Player, 'id' | 'nome' | 'teamId'>; size?: number; className?: string }) {
  const { st } = useGame();
  const team = p.teamId ? st.game?.teams.find(t => t.id === p.teamId) : undefined;
  const look = isReal(p.id) ? realLook(p.nome) : undefined;
  const box = {
    width: size, height: size,
    background: team ? `linear-gradient(180deg, ${team.cor}38, ${team.cor}0d)` : 'rgb(var(--ink-rgb) / 0.06)',
  };
  return (
    <span className={`portrait inline-block shrink-0 overflow-hidden rounded-md border border-line align-middle ${className}`} style={box} aria-hidden="true">
      <Face seed={look ? p.nome : p.id} look={look} camisa={team?.cor ?? '#66717a'} gola={team?.cor2 ?? '#d9dde1'} size={size} />
    </span>
  );
}

/** Rosto ilustrado em SVG (96x96), mesmo enquadramento das fotos reais. */
export const Face = memo(function Face({ seed, camisa, gola, size, look }: { seed: string; camisa: string; gola: string; size: number; look?: Partial<PortraitLook> }) {
  const L = { ...lookFor(seed), ...look };
  return <svg width={size} height={size} viewBox="0 0 96 96" className="block">{faceParts(L, camisa, gola)}</svg>;
});

function faceParts(L: PortraitLook, camisa: string, gola: string) {
  const skin = L.pele, skinS = shade(skin, 0.16), skinD = shade(skin, 0.32), skinL = tint(skin, 0.14);
  const hair = L.cabelo, hairS = shade(hair, 0.35), hairL = tint(hair, 0.22);
  // brilho visível mesmo em cabelo quase preto
  const hairHi = mix(hair, '#9c8c82', 0.32);
  const nw = 0.9 + (L.nariz ?? 0.5) * 0.35;   // largura do nariz
  const jS = shade(camisa, 0.28);
  const j = L.mandibula;
  // contorno do rosto: mandíbula mais larga ou mais fina
  const head = `M48 15 C61 15 66.5 25 66.5 39 C66.5 ${52 + j * 3} ${60 + j * 2} ${64 + j * 2} 48 67.5 C${36 - j * 2} ${64 + j * 2} 29.5 ${52 + j * 3} 29.5 39 C29.5 25 35 15 48 15 Z`;
  const sw = { stroke: INK, strokeWidth: 1.4, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  const out: JSX.Element[] = [];
  let k = 0;
  const add = (el: JSX.Element) => out.push(<g key={k++}>{el}</g>);

  // cabelo atrás da cabeça
  if (L.estilo === 'afro') {
    // contorno em "nuvem": vários lóbulos dão o volume do black power
    const lob = Array.from({ length: 14 }, (_, i) => {
      const a = Math.PI * (0.92 + i * 1.16 / 13);
      return [48 + Math.cos(a) * 25, 30 + Math.sin(a) * 23.5];
    });
    // contorno só por fora: primeiro os lóbulos maiores em tinta, depois o recheio
    add(<g fill={INK}>{lob.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={8.6} />)}<ellipse cx={48} cy={30} rx={26.4} ry={23.4} /></g>);
    add(<g fill={hair}>{lob.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={7.2} />)}<ellipse cx={48} cy={30} rx={25} ry={22} /></g>);
    add(<g fill={hairHi} opacity={0.45}>{lob.slice(2, 12).map(([x, y], i) => <circle key={i} cx={x + (48 - x) * 0.18} cy={y + (30 - y) * 0.18} r={1.4 + (i % 3) * 0.4} />)}</g>);
  }
  if (L.estilo === 'dreads') add(<g>
    {[19.5, 23.5, 27.5, 31.5, 64.5, 68.5, 72.5, 76.5].map((x, i) => {
      const len = 40 + ((i * 7) % 4) * 4.5, y0 = 20 + (i % 2) * 2.5, sway = (i < 4 ? -1 : 1) * (1 + (i % 2));
      return <g key={i}>
        <path d={`M${x} ${y0} C${x + sway} ${y0 + len * 0.35} ${x - sway} ${y0 + len * 0.7} ${x + sway * 0.6} ${y0 + len}`} stroke={INK} strokeWidth={5.6} strokeLinecap="round" fill="none" />
        <path d={`M${x} ${y0} C${x + sway} ${y0 + len * 0.35} ${x - sway} ${y0 + len * 0.7} ${x + sway * 0.6} ${y0 + len}`} stroke={hair} strokeWidth={3.8} strokeLinecap="round" fill="none" />
        {[0.25, 0.45, 0.65, 0.85].map(f => <path key={f} d={`M${x - 1.6} ${y0 + len * f} l3.2 -1`} stroke={hairS} strokeWidth={0.8} />)}
        <path d={`M${x - 0.6} ${y0 + 3} L${x - 0.6} ${y0 + len * 0.4}`} stroke={hairHi} strokeWidth={0.8} opacity={0.6} />
      </g>;
    })}
  </g>);
  if (L.estilo === 'longo') {
    add(<path d="M28 34 C25 18 36 9.5 48 9.5 C60 9.5 71 18 68 34 C69 46 71 58 70 67 C66 70.5 61 68 60 61 L36 61 C35 68 30 70.5 26 67 C25 58 27 46 28 34 Z" fill={hair} {...sw} />);
    add(<g fill="none" stroke={hairS} strokeWidth={0.9} opacity={0.8}>
      {[[29, 40, 27.5, 64], [32, 42, 31, 62], [64, 40, 68.5, 64], [67, 42, 66, 62]].map(([x1, y1, x2, y2], i) => <path key={i} d={`M${x1} ${y1} Q${(x1 + x2) / 2 + (i < 2 ? -2 : 2)} ${(y1 + y2) / 2} ${x2} ${y2}`} />)}
    </g>);
  }

  // camisa e ombros
  add(<path d="M3 98 C5 82 18 75 35 72 L61 72 C78 75 91 82 93 98 Z" fill={camisa} {...sw} />);
  add(<path d="M70 75 C82 79 90 86 92 98 L78 98 C77 88 74 80 70 75 Z" fill={jS} />);
  add(<path d="M26 75 C14 79 6 86 4 98 L14 98 C15 88 19 80 26 75 Z" fill={tint(camisa, 0.12)} opacity={0.6} />);
  // pescoço e gola
  add(<path d="M38.5 55 L38.5 73 C42 79 54 79 57.5 73 L57.5 55 Z" fill={skin} {...sw} />);
  add(<path d="M38.5 60 C43 66 53 66 57.5 60 L57.5 66 C53 70 43 70 38.5 66 Z" fill={skinS} opacity={0.8} />);
  add(<path d="M34 72 C40 82 56 82 62 72 L58 70.5 C54 77 42 77 38 70.5 Z" fill={gola} {...sw} />);

  // orelhas
  const ew = 3.4 + L.orelhas * 0.8;
  add(<g {...sw} fill={skin}><ellipse cx={30.2} cy={42} rx={ew} ry={6.2} /><ellipse cx={65.8} cy={42} rx={ew} ry={6.2} /></g>);
  add(<g fill={skinS}><ellipse cx={30.6} cy={42.2} rx={1.5} ry={3.4} /><ellipse cx={65.4} cy={42.2} rx={1.5} ry={3.4} /></g>);

  // cabeça
  add(<path d={head} fill={skin} {...sw} />);
  add(<path d={`M56 17 C63 20 66.5 28 66.5 39 C66.5 ${52 + j * 3} ${60 + j * 2} ${64 + j * 2} 48 67.5 C${56 + j} 62 60 52 60 41 C60 30 59 22 56 17 Z`} fill={skinS} opacity={0.55} />);
  add(<ellipse cx={40} cy={27} rx={6} ry={4} fill={skinL} opacity={0.55} />);

  // barba (antes da boca)
  const beardBase = `M30 41 C30 ${54 + j * 3} ${36 - j * 2} ${64 + j * 2} 48 67.5 C${60 + j * 2} ${64 + j * 2} 66 ${54 + j * 3} 66 41 C64 47 62 52 58 54 C55 50 41 50 38 54 C34 52 32 47 30 41 Z`;
  if (L.barba === 'cheia') add(<path d={beardBase} fill={hair} stroke={INK} strokeWidth={1.1} />);
  if (L.barba === 'rala') add(<path d={beardBase} fill={mix(skin, hair, 0.45)} opacity={0.75} />);
  if (L.barba === 'queixo') add(<path d={`M38 60 C40 66 44 ${67 + j} 48 ${67.5 + j} C52 ${67 + j} 56 66 58 60 C54 63 42 63 38 60 Z`} fill={hair} stroke={INK} strokeWidth={1} />);
  if (L.barba === 'cavanhaque') add(<path d="M43 61 C44 66 46 67.5 48 67.5 C50 67.5 52 66 53 61 C51 63 45 63 43 61 Z" fill={hair} stroke={INK} strokeWidth={1} />);
  if (L.barba === 'cavanhaque' || L.barba === 'bigode' || L.barba === 'cheia') add(<path d="M41 56.5 C44 54.5 52 54.5 55 56.5 C53 58 43 58 41 56.5 Z" fill={hair} stroke={INK} strokeWidth={0.9} />);

  // olhos
  const eye = (cx: number) => (
    <g>
      <path d={`M${cx - 4.3} 43 C${cx - 2} 40.3 ${cx + 2} 40.3 ${cx + 4.3} 43 C${cx + 2} 45.3 ${cx - 2} 45.3 ${cx - 4.3} 43 Z`} fill="#f7f4ef" />
      <circle cx={cx} cy={43} r={2.1} fill={L.olhos} />
      <circle cx={cx} cy={43} r={1} fill="#0e0a08" />
      <circle cx={cx + 0.7} cy={42.3} r={0.55} fill="#fff" />
      <path d={`M${cx - 4.6} 43 C${cx - 2} 39.8 ${cx + 2} 39.8 ${cx + 4.6} 43`} fill="none" stroke={INK} strokeWidth={1.3} strokeLinecap="round" />
    </g>
  );
  add(eye(40)); add(eye(56));
  if (L.eyeBlack) add(<g fill="#141010" opacity={0.92}><path d="M35 47.5 L45 47.5 L44 50.5 L36 50.5 Z" /><path d="M51 47.5 L61 47.5 L60 50.5 L52 50.5 Z" /></g>);
  // sobrancelhas
  const b = L.sobrancelha * 1.4;
  const browC = L.estilo === 'careca' || L.estilo === 'buzz' ? shade(skin, 0.55) : hairS;
  add(<g fill="none" stroke={browC} strokeWidth={2.6} strokeLinecap="round">
    <path d={`M35 ${37.5 + b} Q40 ${35 - b * 0.3} 44.5 37`} />
    <path d={`M51.5 37 Q56 ${35 - b * 0.3} 61 ${37.5 + b}`} />
  </g>);
  // nariz: sombra lateral, ponta com brilho, asas e narinas
  add(<path d={`M49.2 41.5 C50 45.5 ${50.8 + nw} 48.5 ${51.6 + nw * 1.2} 51 C${50.6 + nw} 52 49.4 51.8 48.6 51 C49.2 48 49.4 45 49.2 41.5 Z`} fill={skinS} opacity={0.75} />);
  add(<path d={`M${48 - 3.6 * nw} 52.6 C${48 - 4.4 * nw} 51 ${48 - 3.4 * nw} 49.2 ${48 - 2 * nw} 49.6 M${48 + 3.6 * nw} 52.6 C${48 + 4.4 * nw} 51 ${48 + 3.4 * nw} 49.2 ${48 + 2 * nw} 49.6`} fill="none" stroke={skinD} strokeWidth={1.25} strokeLinecap="round" />);
  add(<path d={`M${48 - 3.3 * nw} 53 C${48 - 1.8 * nw} 54.8 ${48 + 1.8 * nw} 54.8 ${48 + 3.3 * nw} 53`} fill="none" stroke={skinD} strokeWidth={1.25} strokeLinecap="round" />);
  add(<g fill={shade(skin, 0.5)}><ellipse cx={48 - 1.7 * nw} cy={53.3} rx={1.05 * nw} ry={0.6} /><ellipse cx={48 + 1.7 * nw} cy={53.3} rx={1.05 * nw} ry={0.6} /></g>);
  add(<ellipse cx={47.6} cy={50.9} rx={1.5 * nw} ry={1.15} fill={skinL} opacity={0.75} />);
  add(<path d="M47.4 42.5 C47.2 45 47 47.5 46.9 49" stroke={skinL} strokeWidth={1.1} strokeLinecap="round" opacity={0.5} fill="none" />);
  add(<path d={`M${48 - 3 * nw} 55.4 C46.5 56.2 49.5 56.2 ${48 + 3 * nw} 55.4`} stroke={skinS} strokeWidth={1} fill="none" opacity={0.6} />);
  // boca
  const lip = mix(skin, '#8a3a34', 0.4);
  if (L.sorriso === 2) add(<g>
    <path d="M40.5 58.5 C44 64.5 52 64.5 55.5 58.5 C51 60 45 60 40.5 58.5 Z" fill="#fbf8f2" stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />
    <path d="M42.5 60.8 C46 62.6 50 62.6 53.5 60.8" fill="none" stroke={shade(lip, 0.2)} strokeWidth={0.8} />
  </g>);
  else if (L.sorriso === 1) add(<path d="M42 59 Q48 62.5 54 59" fill="none" stroke={shade(lip, 0.25)} strokeWidth={1.7} strokeLinecap="round" />);
  else add(<g><path d="M42.5 60 Q48 60.8 53.5 60" fill="none" stroke={shade(lip, 0.3)} strokeWidth={1.6} strokeLinecap="round" />
    <path d="M45 62.5 Q48 63.6 51 62.5" fill="none" stroke={lip} strokeWidth={1.2} strokeLinecap="round" opacity={0.7} /></g>);

  // cabelo por cima
  // linha do cabelo e costeletas comuns aos cortes curtos
  const costeletas = <g fill={hair} stroke={INK} strokeWidth={0.9}>
    <path d="M30.1 31 L33.6 31.5 L32.9 40.2 C32.2 40.9 31 40.6 30.6 39.6 Z" />
    <path d="M65.9 31 L62.4 31.5 L63.1 40.2 C63.8 40.9 65 40.6 65.4 39.6 Z" />
  </g>;
  const fios = (pts: number[][], cor: string, w = 1, op = 0.85) => <g fill="none" stroke={cor} strokeWidth={w} strokeLinecap="round" opacity={op}>
    {pts.map(([x1, y1, cx, cy, x2, y2], i) => <path key={i} d={`M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}`} />)}
  </g>;
  switch (L.estilo) {
    case 'buzz': {
      add(costeletas);
      add(<path d="M29.8 37 C29 22.5 36 14 48 14 C60 14 67 22.5 66.2 37 C64.5 31 61 27.5 57 26.2 C52 25 44 25 39 26.2 C35 27.5 31.5 31 29.8 37 Z" fill={mix(hair, skin, 0.22)} stroke={INK} strokeWidth={1.2} />);
      // textura de cabelo raspado: pontinhos
      const dots: number[][] = [];
      for (let y = 17; y <= 33; y += 2.6) for (let x = 32; x <= 64; x += 2.6) {
        const dx = (x - 48) / 16.5, dy = (y - 31) / 15.5;
        if (dx * dx + dy * dy < 1 && y < 25 + Math.abs(x - 48) * 0.45) dots.push([x + ((y * 7) % 3) * 0.4, y]);
      }
      add(<g fill={hairS} opacity={0.7}>{dots.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={0.55} />)}</g>);
      add(<path d="M38 17.5 C43 15.5 53 15.5 58 17.5" stroke={hairHi} strokeWidth={1.4} fill="none" strokeLinecap="round" opacity={0.45} />);
      break;
    }
    case 'curto':
      add(costeletas);
      add(<path d="M29.2 39 C26.5 20 35.5 9.5 48 9.5 C61 9.5 69.5 20 66.8 39 C65.5 32 63 27.5 60 25.5 C57.5 28.5 52 29.5 47 28 C44 29.8 39 29.8 35.6 27 C32.8 29.5 30.6 33.5 29.2 39 Z" fill={hair} {...sw} />);
      add(<path d="M31 35 C31 28 34 23.5 38 21.5 C44 19.5 54 19.5 60 21.5 C63.5 23 65.5 27 65.6 33 C63 28 60.5 25.6 57.5 25 C53 27 44 27 37.5 25 C34.5 27 32.5 30 31 35 Z" fill={hairS} opacity={0.55} />);
      add(fios([[36, 14, 41, 12, 46, 14], [44, 12, 50, 10.5, 56, 13], [54, 13.5, 59, 13, 63, 17], [33, 20, 36, 16, 40, 15]], hairHi, 1.3, 0.75));
      add(fios([[40, 27.5, 41, 24, 43, 21], [50, 28.3, 51, 24.5, 53, 21.5], [58, 26.5, 59.5 , 23, 61, 21]], INK, 0.8, 0.55));
      break;
    case 'topete':
      add(costeletas);
      add(<path d="M29.2 39 C26.5 22 33 13 42 10.5 C47 3.5 60 3 65.5 10 C70.5 17 69 29 66.8 39 C65.5 32 63 27.5 59.5 25 C53 27.5 43 27 36 24.5 C33 28 30.8 33 29.2 39 Z" fill={hair} {...sw} />);
      add(<path d="M42.5 10.8 C47.5 5.5 58.5 5 63.5 10.5 C61 9.5 56 9.3 51 11.5 C47.5 12.5 44.5 12.2 42.5 10.8 Z" fill={hairS} opacity={0.6} />);
      add(fios([[44, 9, 51, 3.8, 61, 6.5], [47, 12, 53, 7.5, 62, 9.5], [36, 17, 41, 11, 48, 10.5], [61, 12, 66, 17, 66, 25]], hairHi, 1.4, 0.8));
      add(fios([[38, 24, 41, 19, 46, 16], [52, 26, 56, 20, 62, 18]], INK, 0.8, 0.5));
      break;
    case 'longo':
      add(<path d="M28.5 40 C26 20 35.5 10.5 48 10.5 C60.5 10.5 70 20 67.5 40 C65 31 61 25.5 55 22.5 C49 26.5 39 27.5 33.5 25.5 C31 29.5 29.5 34.5 28.5 40 Z" fill={hair} {...sw} />);
      add(fios([[48, 11, 44, 16, 36, 22], [52, 11.5, 50, 17, 44, 24], [55, 12.5, 60, 17, 64, 27], [40, 13, 36, 17, 32, 25]], hairHi, 1.3, 0.75));
      break;
    case 'afro':
      add(<path d="M28 37 C25.5 22 34 11 48 11 C62 11 70.5 22 68 37 C65 29.5 58 25.2 48 25.2 C38 25.2 31 29.5 28 37 Z" fill={hair} stroke={INK} strokeWidth={1.1} />);
      add(<path d="M30.5 33 C32 28 34 26.6 36 26 M65.5 33 C64 28 62 26.6 60 26" stroke={INK} strokeWidth={0.9} fill="none" opacity={0.6} />);
      add(<g fill={hairHi} opacity={0.4}>{[[36, 16], [42, 13], [50, 12.5], [57, 14], [62, 19], [33, 21], [45, 18], [53, 18]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={1.2} />)}</g>);
      break;
    case 'dreads': {
      add(<path d="M29 38 C27.5 22 36 12.5 48 12.5 C60 12.5 68.5 22 67 38 C63 29.5 57 25.5 48 25.5 C39 25.5 33 29.5 29 38 Z" fill={hair} {...sw} />);
      // raízes divididas em blocos e locs caindo sobre a testa
      add(<g fill="none" stroke={INK} strokeWidth={0.8} opacity={0.6}>{[[38, 14.5, 36, 25], [44, 13, 43.5, 25.2], [50, 13, 51, 25.2], [56, 14, 58.5, 25.5], [61.5, 17, 64, 28], [33.5, 18, 32, 29]].map(([x1, y1, x2, y2], i) => <path key={i} d={`M${x1} ${y1} L${x2} ${y2}`} />)}</g>);
      add(<g>{[[35, 24, 33.5, 34], [41, 25, 40, 31], [55, 25, 56.5, 31.5], [61, 24, 63, 34]].map(([x1, y1, x2, y2], i) => <g key={i}>
        <path d={`M${x1} ${y1} L${x2} ${y2}`} stroke={INK} strokeWidth={4.8} strokeLinecap="round" />
        <path d={`M${x1} ${y1} L${x2} ${y2}`} stroke={hair} strokeWidth={3.2} strokeLinecap="round" />
      </g>)}</g>);
      add(<g fill={hairHi} opacity={0.5}>{[[39, 18], [46, 16.5], [53, 16.5], [59, 19.5]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx={1.8} ry={0.9} />)}</g>);
      break;
    }
    case 'flattop':
      add(costeletas);
      add(<path d="M30 37 C29.5 26 30 16 31.5 11.5 C32 10 33 9.5 35 9.5 L61 9.5 C63 9.5 64 10 64.5 11.5 C66 16 66.5 26 66 37 C63 29 57 25.5 48 25.5 C39 25.5 33 29 30 37 Z" fill={hair} {...sw} />);
      add(<path d="M32 13 L64 13 L64.6 17 L31.4 17 Z" fill={hairS} opacity={0.4} />);
      add(<path d="M35 11.5 L61 11.5" stroke={hairHi} strokeWidth={1.4} strokeLinecap="round" opacity={0.7} />);
      add(fios([[36, 19, 36.5, 22, 37, 25], [43, 19, 43, 22, 43, 25], [50, 19, 50, 22, 50, 25], [57, 19, 57.5, 22, 58, 25]], INK, 0.7, 0.35));
      break;
    case 'trancas':
      add(<path d="M30 37 C29.5 23 36 14.5 48 14.5 C60 14.5 66.5 23 66 37 C63 29 57 24.5 48 24.5 C39 24.5 33 29 30 37 Z" fill={hair} stroke={INK} strokeWidth={1.1} />);
      add(<g>{[35.5, 41.5, 48, 54.5, 60.5].map(x => {
        const o = x - 48, top = 17 + Math.abs(o) * 0.32;
        const d = `M${48 + o * 1.25} ${25 + Math.abs(o) * 0.25} C${48 + o * 1.05} ${22 + Math.abs(o) * 0.2} ${48 + o * 0.85} ${top + 2} ${48 + o * 0.75} ${top}`;
        return <g key={x}><path d={d} stroke={hairS} strokeWidth={3.4} fill="none" strokeLinecap="round" />
          <path d={d} stroke={hairHi} strokeWidth={1.1} fill="none" strokeDasharray="1.6 1.4" opacity={0.7} /></g>;
      })}</g>);
      break;
    case 'careca':
      add(<path d="M32 30 C33 21 39 16.5 48 16.5 C57 16.5 63 21 64 30" stroke={skinS} strokeWidth={1.2} fill="none" opacity={0.35} />);
      add(<ellipse cx={42} cy={21} rx={5.5} ry={2.8} fill={tint(skin, 0.4)} opacity={0.75} />);
      add(<ellipse cx={49} cy={19.2} rx={1.6} ry={0.9} fill={tint(skin, 0.55)} opacity={0.8} />);
      break;
  }
  return out;
}
