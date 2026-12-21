import type { ReactNode } from 'react';
import type { Player } from '../game/types';
import { ordemPatch, patchInfo, type LiderId, type PatchId } from '../game/premios';

const LIDER_PATCH: Record<LiderId, [string, string]> = {
  py: ['JDS', 'PASSE'], ptd: ['TD', 'PASSE'], ry: ['JDS', 'CORRIDA'], rtd: ['TD', 'CORRIDA'],
  rec: ['REC', 'RECEPÇÕES'], recYds: ['JDS', 'RECEPÇÃO'], recTD: ['TD', 'RECEPÇÃO'],
  sacks: ['SACKS', ''], intDef: ['INT', ''], tackles: ['TKL', ''],
};

/* Ícones desenhados em torno de (0,0), cerca de 22×22, em branco. */
const W = '#fff';
const bola = (rot = -30) => (
  <g transform={`rotate(${rot})`}>
    <ellipse rx="10" ry="6" fill={W} />
    <path d="M-4 0 H4 M-2 -2 V2 M0 -2 V2 M2 -2 V2" stroke="rgba(0,0,0,.45)" strokeWidth="1" />
  </g>
);
const trave = <path d="M-9 -10 V-2 H9 V-10 M0 -2 V11" fill="none" stroke={W} strokeWidth="2.6" strokeLinecap="round" />;
const rastro = <path d="M-12 -3 H-6 M-13 1 H-7 M-12 5 H-6" stroke={W} strokeWidth="1.6" strokeLinecap="round" opacity=".85" />;
const estrela = (r = 11) => {
  const pts = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.45 : r; return `${(Math.cos(a) * rr).toFixed(1)},${(Math.sin(a) * rr).toFixed(1)}`; }).join(' ');
  return <polygon points={pts} fill={W} />;
};
const ICONE: Record<string, ReactNode> = {
  // MVP: troféu
  mvp: <g><path d="M-8 -11 H8 V-4 C8 3 4 6 0 6 C-4 6 -8 3 -8 -4 Z" fill={W} /><path d="M-8 -8 H-12 C-12 -2 -9 0 -7 0 M8 -8 H12 C12 -2 9 0 7 0" fill="none" stroke={W} strokeWidth="1.8" /><rect x="-1.6" y="6" width="3.2" height="4" fill={W} /><rect x="-6" y="10" width="12" height="2.6" rx="1" fill={W} /></g>,
  // OPOY: bola
  opoy: bola(),
  // DPOY: capacete
  dpoy: <g><path d="M-11 4 C-11 -7 -4 -11 2 -11 C8 -11 11 -6 11 0 L11 3 L3 3 L3 7 L-7 7 C-10 7 -11 6 -11 4 Z" fill={W} /><path d="M3 3 V8 M3 5.5 H12 M7 3 V8 M11 3 V8" stroke={W} strokeWidth="1.6" /><circle cx="-2" cy="-1" r="1.6" fill="rgba(0,0,0,.35)" /></g>,
  // calouros: estrela
  oroy: estrela(), droy: estrela(),
  // retorno do ano: seta para cima
  cpoy: <path d="M0 -12 L10 0 H4 V11 H-4 V0 H-10 Z" fill={W} />,
  // All-Pro: estrela grande (1º) ou dupla (2º)
  allpro1: estrela(12),
  allpro2: <g><g transform="translate(-5 0)">{estrela(8)}</g><g transform="translate(6 0)" opacity=".75">{estrela(8)}</g></g>,
  // líderes: um desenho por estatística
  lider_py: <g>{rastro}<g transform="translate(4 1)">{bola(-20)}</g></g>,
  lider_ptd: trave,
  lider_ry: <path d="M-11 -8 L-2 0 L-11 8 M0 -8 L9 0 L0 8" fill="none" stroke={W} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />,
  lider_rtd: <g>{trave}<path d="M-12 11 H12" stroke={W} strokeWidth="1.6" /></g>,
  lider_rec: <g><circle r="10.5" fill="none" stroke={W} strokeWidth="2" /><circle r="6" fill="none" stroke={W} strokeWidth="2" /><circle r="2" fill={W} /></g>,
  lider_recYds: <g><circle cx="3" r="8" fill="none" stroke={W} strokeWidth="2" /><circle cx="3" r="2.5" fill={W} />{rastro}</g>,
  lider_recTD: <g><path d="M-10 -9 V6 M10 -9 V6 M-10 -3 H10" stroke={W} strokeWidth="2.2" strokeLinecap="round" /><g transform="translate(0 2) scale(.55)">{bola(0)}</g></g>,
  lider_sacks: <path d="M2 -12 L-8 2 H0 L-3 12 L9 -3 H1 Z" fill={W} />,
  lider_intDef: <g><path d="M-11 4 C-11 -6 -4 -10 0 -10 C4 -10 11 -6 11 4" fill="none" stroke={W} strokeWidth="2.4" strokeLinecap="round" /><g transform="translate(0 3) scale(.65)">{bola(0)}</g></g>,
  lider_tackles: <path d="M-11 -6 L-2 0 L-11 6 M11 -6 L2 0 L11 6" fill="none" stroke={W} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />,
};

const vezes = (n: number) => (n > 1 ? `${n}×: ` : '');

/** Patch bordado: escudo (prêmio), medalhão (All-Pro) ou hexágono (líder). O ano fica no tooltip. */
export function Patch({ id, anos, size = 64, legenda = true }: { id: PatchId; anos: number[]; size?: number; legenda?: boolean }) {
  const info = patchInfo(id);
  const w = size, h = Math.round(size * 1.12);
  const stitch = { fill: 'none', stroke: 'rgba(255,255,255,0.75)', strokeWidth: 1.4, strokeDasharray: '3 2.2' } as const;
  const lider = id.startsWith('lider_') ? LIDER_PATCH[id.slice(6) as LiderId] : null;
  const label = lider ? lider[0] : info.tipo === 'allpro' ? 'ALL-PRO' : info.label;
  const fs = label.length > 5 ? 8.5 : label.length > 3 ? 10.5 : 12;
  const dica = `${info.titulo} · ${vezes(anos.length)}${anos.join(', ')}`;
  return (
    <figure className={`flex ${legenda ? 'w-[74px]' : ''} shrink-0 flex-col items-center gap-1`} title={dica}>
      <svg width={w} height={h} viewBox="0 0 64 72" role="img" aria-label={dica}>
        <defs>
          <linearGradient id={`pg-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={info.cor} stopOpacity="1" />
            <stop offset="1" stopColor={info.cor} stopOpacity="0.78" />
          </linearGradient>
        </defs>
        {info.tipo === 'premio' && <>
          <path d="M32 2 L60 10 L60 36 C60 54 46 64 32 70 C18 64 4 54 4 36 L4 10 Z" fill={`url(#pg-${id})`} stroke="#1a1a1a" strokeOpacity="0.35" strokeWidth="1.5" />
          <path d="M32 6.5 L56 13.3 L56 36 C56 51.5 44 60.5 32 65.6 C20 60.5 8 51.5 8 36 L8 13.3 Z" {...stitch} />
        </>}
        {info.tipo === 'allpro' && <>
          <circle cx="32" cy="36" r="30" fill={`url(#pg-${id})`} stroke="#1a1a1a" strokeOpacity="0.35" strokeWidth="1.5" />
          <circle cx="32" cy="36" r="25.5" {...stitch} />
        </>}
        {info.tipo === 'lider' && <>
          <path d="M32 4 L58 19 L58 53 L32 68 L6 53 L6 19 Z" fill={`url(#pg-${id})`} stroke="#1a1a1a" strokeOpacity="0.35" strokeWidth="1.5" />
          <path d="M32 9 L53.5 21.5 L53.5 50.5 L32 63 L10.5 50.5 L10.5 21.5 Z" {...stitch} />
        </>}
        <g transform={`translate(32 ${info.tipo === 'premio' ? 28 : lider?.[1] ? 27 : 29})`}>{ICONE[id]}</g>
        <text x="32" y={lider?.[1] ? 49 : 52} textAnchor="middle" fontSize={fs} fontWeight="800" fill="#fff" letterSpacing="0.3"
          style={{ paintOrder: 'stroke', stroke: 'rgba(0,0,0,0.25)', strokeWidth: 1.2 }}>{label}</text>
        {lider?.[1] && <text x="32" y="57" textAnchor="middle" fontSize="5.6" fill="#fff" opacity="0.92" fontWeight="700" letterSpacing="0.3">{lider[1]}</text>}
      </svg>
      {legenda && <figcaption className="text-center text-[10.5px] leading-tight text-dim">{info.titulo.replace('Líder da NFL em ', 'Líder: ')}</figcaption>}
    </figure>
  );
}

/** Patches agrupados por tipo (um patch por conquista, com os anos no tooltip). */
export function PatchesDoJogador({ p }: { p: Player }) {
  if (!p.patches?.length) return null;
  const grupos = new Map<PatchId, number[]>();
  for (const x of p.patches) grupos.set(x.id, [...(grupos.get(x.id) ?? []), x.ano]);
  const lista = [...grupos.entries()].sort((a, b) => ordemPatch(a[0]) - ordemPatch(b[0]) || b[1].length - a[1].length);
  return (
    <section aria-label="Prêmios e honrarias" className="border-b border-line2 px-5 py-3">
      <h3 className="mb-2 text-[13px] font-semibold text-dim">Prêmios e honrarias <span className="font-normal text-faint">· passe o mouse para ver os anos</span></h3>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {lista.map(([id, anos]) => <Patch key={id} id={id} anos={anos.sort()} />)}
      </div>
    </section>
  );
}
