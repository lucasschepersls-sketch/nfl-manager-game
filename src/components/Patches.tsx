import { useId, type ReactNode } from 'react';
import type { Player } from '../game/types';
import { useGame } from '../state/store';
import { MARCOS, marcosProximos, patchesAgrupados, patchInfo, type LiderId, type PatchId } from '../game/premios';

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
  // Homem do Ano: coração
  moy: <path d="M0 11 C-14 1 -12 -9 -6 -9.5 C-3 -9.7 -1 -8 0 -5.5 C1 -8 3 -9.7 6 -9.5 C12 -9 14 1 0 11 Z" fill={W} />,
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

// Pro Bowl: três estrelas em arco · Super Bowl: anel com pedra
ICONE.probowl = <g><g transform="translate(-8 2)">{estrela(5.5)}</g><g transform="translate(0 -4)">{estrela(7)}</g><g transform="translate(8 2)">{estrela(5.5)}</g></g>;
ICONE.campeao = <g><circle cy="3" r="8" fill="none" stroke={W} strokeWidth="3.2" /><path d="M-5 -6 L-2 -11 H2 L5 -6 L0 -2 Z" fill={W} /><path d="M-2 -11 L0 -6 L2 -11" stroke="rgba(0,0,0,.3)" strokeWidth=".8" fill="none" /></g>;
// Ação de Graças: coxa de peru, como a que John Madden entregava
ICONE.gracas = <g transform="rotate(-40)"><path d="M-3 -9 C5 -13 12 -6 9 1 C7 6 1 6 -2 4 C-7 2 -9 -6 -3 -9 Z" fill={W} /><path d="M-1 3 L-8 9" stroke={W} strokeWidth="3" strokeLinecap="round" /><circle cx="-10" cy="8.4" r="2.2" fill={W} /><circle cx="-7.4" cy="11" r="2.2" fill={W} /></g>;

// Marcos de carreira: coroa de louros em volta do desenho da estatística
const folhas = (lado: 1 | -1) => (
  <g transform={`scale(${lado} 1)`}>
    <path d="M-7 10 C-13 5 -14 -3 -10 -10" fill="none" stroke={W} strokeWidth="1.4" />
    {[[-12.6, 4], [-13.4, -1.5], [-12, -6.5]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="2.6" ry="1.3" transform={`rotate(${-60 + i * 25} ${x} ${y})`} fill={W} />)}
  </g>
);
const louros = (miolo: ReactNode) => <g>{folhas(1)}{folhas(-1)}<g transform="scale(.55)">{miolo}</g></g>;
ICONE.marco_passe = louros(ICONE.lider_py);
ICONE.marco_tdpasse = louros(ICONE.lider_ptd);
ICONE.marco_corrida = louros(ICONE.lider_ry);
ICONE.marco_recepcao = louros(ICONE.lider_recYds);
ICONE.marco_sacks = louros(ICONE.lider_sacks);
ICONE.marco_int = louros(ICONE.lider_intDef);

const SIGLA_CURTA: Partial<Record<PatchId, string>> = { allpro1: 'ALL-PRO', allpro2: 'ALL-PRO 2', probowl: 'PRO BOWL', campeao: 'CAMPEÃO', gracas: 'GRAÇAS' };

export function tituloPatch(id: PatchId, anos: number[]): string {
  const info = patchInfo(id);
  return `${info.titulo}${anos.length > 1 ? ` · ${anos.length} vezes` : ''}${anos.length ? ` · ${anos.join(', ')}` : ' · a caminho'}`;
}

/**
 * Insígnia de carreira, no estilo das galerias de conquistas dos simuladores de gestão:
 * bloco compacto com o ícone sobre a cor do prêmio, faixa com a sigla e contador quando há
 * mais de uma conquista. Os anos aparecem no tooltip.
 */
export function Patch({ id, anos, size = 56, legenda = true }: { id: PatchId; anos: number[]; size?: number; legenda?: boolean }) {
  const info = patchInfo(id), grad = `pt-${useId().replace(/[^a-zA-Z0-9]/g, '')}`; // único por insígnia: a mesma pode aparecer duas vezes na página
  const lider = id.startsWith('lider_') ? LIDER_PATCH[id.slice(6) as LiderId] : null;
  const faixa = lider ? `${lider[0]} ${lider[1]}`.trim() : SIGLA_CURTA[id] ?? info.label;
  const fs = faixa.length > 11 ? 5.6 : faixa.length > 7 ? 6.6 : 8;
  const dica = tituloPatch(id, anos);
  const n = anos.length;
  return (
    <figure className={`relative flex shrink-0 flex-col items-center gap-1 ${legenda ? 'w-[70px]' : ''}`} title={dica}>
      <svg width={size} height={size} viewBox="0 0 56 56" role="img" aria-label={dica}>
        <defs>
          <linearGradient id={grad} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={info.cor} />
            <stop offset="1" stopColor={info.cor} stopOpacity="0.72" />
          </linearGradient>
        </defs>
        <rect x="1" y="1" width="54" height="54" rx="7" fill={`url(#${grad})`} />
        <rect x="1" y="1" width="54" height="54" rx="7" fill="none" stroke="rgba(0,0,0,.35)" strokeWidth="1.2" />
        <rect x="3.5" y="3.5" width="49" height="49" rx="5" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="1" />
        {info.tipo === 'lider' && <text x="7" y="12" fontSize="7" fontWeight="800" fill="#fff" opacity=".85">#1</text>}
        <g transform="translate(28 22) scale(.92)">{ICONE[id]}</g>
        <path d="M1 41 H55 V48 A7 7 0 0 1 48 55 H8 A7 7 0 0 1 1 48 Z" fill="rgba(0,0,0,.42)" />
        <text x="28" y={48 + fs * 0.36} textAnchor="middle" fontSize={fs} fontWeight="800" fill="#fff" letterSpacing="0.4">{faixa}</text>
      </svg>
      {n > 1 && (
        <span className="absolute -right-1 -top-1 rounded-full border border-panel bg-ink px-1.5 text-[10px] font-bold leading-[16px] text-panel" aria-hidden>{n}×</span>
      )}
      {legenda && <figcaption className="text-center text-[10.5px] leading-tight text-dim">{info.titulo.replace('Líder da NFL em ', 'Líder: ').replace(' (anel)', '').replace('Marco: ', '').replace(' na carreira', '')}</figcaption>}
    </figure>
  );
}

/** Fileira de insígnias: para jogadores, Hall of Fame e comparações. */
export function Insignias({ fonte, size = 44, legenda = false, vazio }: { fonte: Pick<Player, 'patches' | 'eventos'>; size?: number; legenda?: boolean; vazio?: string }) {
  const lista = patchesAgrupados(fonte);
  if (!lista.length) return vazio ? <span className="text-[12px] text-faint">{vazio}</span> : null;
  return (
    <div className="flex flex-wrap gap-2 pt-1">
      {lista.map(([id, anos]) => <Patch key={id} id={id} anos={anos} size={size} legenda={legenda} />)}
    </div>
  );
}

/** Seção do cartão do jogador. */
export function PatchesDoJogador({ p }: { p: Player }) {
  const tem = patchesAgrupados(p).length > 0;
  const { st } = useGame();
  const prox = st.game ? marcosProximos(st.game, p) : [];
  if (!tem && !prox.length) return null;
  return (
    <section aria-label="Prêmios e honrarias" className="border-b border-line2 px-5 py-3">
      {tem && <>
        <h3 className="mb-1 text-[13px] font-semibold text-dim">Prêmios e honrarias <span className="font-normal text-faint">· passe o mouse para ver os anos</span></h3>
        <Insignias fonte={p} size={52} legenda />
      </>}
      {prox.length > 0 && <MarcosAVista lista={prox} />}
    </section>
  );
}

/** Barra de progresso até o próximo marco de carreira. */
export function MarcosAVista({ lista, nome }: { lista: ReturnType<typeof marcosProximos>; nome?: string }) {
  return (
    <div className="mt-2 space-y-1.5">
      {lista.map(m => (
        <div key={m.id} className="flex items-center gap-2 text-[12.5px]">
          <Patch id={`marco_${m.id}`} anos={[]} size={26} legenda={false} />
          <div className="min-w-0 flex-1">
            <div className="truncate">{nome && <b>{nome}: </b>}faltam <b className="tabular-nums">{m.falta.toLocaleString('pt-BR')}</b> para {MARCOS[m.id].nome.replace(' na carreira', '')}</div>
            <div className="mt-0.5 h-1.5 overflow-hidden rounded bg-line2"><div className="h-full bg-gold" style={{ width: `${Math.min(100, (m.total / m.meta) * 100)}%` }} /></div>
          </div>
        </div>
      ))}
    </div>
  );
}
