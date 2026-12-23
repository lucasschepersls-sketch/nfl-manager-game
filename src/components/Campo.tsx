/** O campo da partida: gramado, formações e a bola animada conforme o tipo de lance. */
import { useEffect, useRef, useState } from 'react';
import type { LanceCampo, Team } from '../game/types';
import { NFL_LOGO_SLUG, TeamCrest } from './ui';

export interface Lance extends LanceCampo { lado: 'casa' | 'fora' }
export interface Faixa { t: string; lado: 'casa' | 'fora'; grande?: boolean }
interface Estado { ball: number; down: number; toGo: number; posse: 'casa' | 'fora' }
interface Pt { x: number; y: number }

const ORD = ['1ª', '2ª', '3ª', '4ª'];
const JD = 8.4, MEIO = 120;
/** jarda do ponto de vista de quem ataca → posição no desenho (a casa avança para a direita) */
const px = (jd: number, lado: 'casa' | 'fora') => 80 + (lado === 'casa' ? jd : 100 - jd) * JD;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const suave = (k: number) => k * k * (3 - 2 * k);
const lim = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// deslocamento em jardas da linha de scrimmage e altura no campo
const ATAQUE: [number, number][] = [[-1, 100], [-1, 110], [-1, 120], [-1, 130], [-1, 140], [-5.5, 120], [-8, 133], [-1, 24], [-1, 216], [-1.8, 58], [-1.2, 152]];
const DEFESA: [number, number][] = [[1.3, 104], [1.3, 115], [1.3, 126], [1.3, 137], [5, 88], [5, 120], [5, 152], [6, 28], [6, 212], [13, 84], [13, 158]];
const forma = (tab: [number, number][], los: number, lado: 'casa' | 'fora'): Pt[] => tab.map(([dx, y]) => ({ x: lim(px(los + dx, lado), 6, 994), y }));
const formacao = (los: number, lado: 'casa' | 'fora') => {
  const o = forma(ATAQUE, los, lado), d = forma(DEFESA, los, lado);
  return lado === 'casa' ? { casa: o, fora: d } : { casa: d, fora: o };
};

/** Onde cada jogador e a bola estão num ponto q (0 a 1) do lance. */
function jogada(l: Lance, q: number, semente: number) {
  const o = forma(ATAQUE, l.de, l.lado), d = forma(DEFESA, l.de, l.lado), dir = l.lado === 'casa' ? 1 : -1;
  const corre = (p: Pt, jd: number, k: number): Pt => ({ x: lim(p.x + dir * jd * JD * k, 6, 994), y: p.y });
  const fimX = px(l.ate, l.lado);
  let bola: Pt = o[5], alto = 0, alvo: Pt = { x: fimX, y: MEIO };
  if (l.t === 'run' || l.t === 'fumble') {
    alvo = { x: l.t === 'fumble' ? px(l.de + 2, l.lado) : fimX, y: [92, 112, 128, 150][semente % 4] };
    const k = suave(q); o[6] = { x: mix(o[6].x, alvo.x, k), y: mix(o[6].y, alvo.y, Math.min(1, k * 1.6)) };
    for (let i = 0; i < 5; i++) o[i] = corre(o[i], 2, k);
    for (const i of [7, 8, 9, 10]) o[i] = corre(o[i], 4, k);
    bola = q < 0.15 ? { x: mix(o[5].x, o[6].x, q / 0.15), y: mix(o[5].y, o[6].y, q / 0.15) } : l.t === 'fumble' && q > 0.6 ? { x: alvo.x + dir * -14 * (q - 0.6), y: alvo.y + 40 * (q - 0.6) } : o[6];
  } else if (l.t === 'pass' || l.t === 'inc' || l.t === 'int') {
    const r = [7, 8, 9, 10, 6][semente % 5], prof = l.t === 'pass' ? l.ate : Math.min(98, l.de + 9 + semente % 8);
    alvo = { x: px(prof, l.lado), y: lim(o[r].y + (o[r].y < MEIO ? 14 : -14), 20, 220) };
    o[5] = corre(o[5], -2.5, Math.min(1, q * 2.5));
    for (const i of [7, 8, 9, 10]) o[i] = corre(o[i], 9, suave(q));
    const chega = l.t === 'inc' ? { x: alvo.x - dir * 10, y: alvo.y + 8 } : alvo;
    const sr = forma(ATAQUE, l.de, l.lado)[r]; o[r] = { x: mix(sr.x, chega.x, suave(Math.min(1, q * 1.15))), y: mix(sr.y, chega.y, suave(Math.min(1, q * 1.15))) };
    const v = lim((q - 0.35) / 0.55, 0, 1); bola = { x: mix(o[5].x, alvo.x, v), y: mix(o[5].y, alvo.y, v) }; alto = Math.sin(Math.PI * v) * lim(Math.abs(alvo.x - o[5].x) * 0.22, 8, 60);
  } else if (l.t === 'sack') {
    alvo = { x: fimX, y: MEIO }; o[5] = { x: mix(o[5].x, fimX, suave(q)), y: MEIO + 14 * Math.sin(q * 5) * (1 - q) }; bola = o[5];
  } else if (l.t === 'punt' || l.t === 'fg') {
    const s = px(l.de - (l.t === 'fg' ? 7 : 12), l.lado); o[5] = { x: s, y: MEIO + 4 };
    const v = lim((q - 0.12) / 0.88, 0, 1); alvo = { x: l.t === 'fg' ? (dir > 0 ? 992 : 8) : fimX, y: l.t === 'fg' ? (l.ok ? MEIO : MEIO + (semente % 2 ? 42 : -42)) : MEIO + 30 };
    bola = { x: mix(s, alvo.x, v), y: mix(MEIO, alvo.y, v) }; alto = Math.sin(Math.PI * v) * 78;
  } else bola = { x: mix(px(l.de, l.lado), fimX, q), y: MEIO };
  // os defensores mais próximos fecham em quem tem a bola
  if (l.t !== 'pen' && l.t !== 'fg' && l.t !== 'punt') {
    const perto = d.map((p, i) => ({ i, k: Math.hypot(p.x - alvo.x, p.y - alvo.y) })).sort((a, b) => a.k - b.k);
    perto.forEach(({ i }, n) => { const f = n === 0 ? 1 : n < 4 ? 0.72 : 0.25, k = suave(q) * f; d[i] = { x: mix(d[i].x, alvo.x + dir * (n ? 12 : 5), k), y: mix(d[i].y, alvo.y + (n ? (n % 2 ? 11 : -11) * n * 0.6 : 0), k) }; });
  }
  return { ...(l.lado === 'casa' ? { casa: o, fora: d } : { casa: d, fora: o }), bola, alto };
}

function EndZone({ team, side }: { team: Team; side: 'left' | 'right' }) {
  const x0 = side === 'left' ? 0 : 920, cx = x0 + 40, nome = team.nome.toUpperCase();
  const goalX = side === 'left' ? 80 : 920, endX = side === 'left' ? 1.5 : 998.5;
  return (
    <g>
      <rect x={x0} y="0" width="80" height="240" fill={team.cor} />
      <text x={cx} y="120" textAnchor="middle" dominantBaseline="central" fontFamily="Rubik, sans-serif" fontWeight="800" fontSize="40" letterSpacing="2"
        textLength={Math.min(206, 34 + nome.length * 19)} lengthAdjust="spacingAndGlyphs" fill="#fff" stroke={team.cor2} strokeWidth="4" strokeLinejoin="round" paintOrder="stroke"
        transform={`rotate(${side === 'left' ? -90 : 90} ${cx} 120)`}>{nome}</text>
      <line x1={goalX} y1="0" x2={goalX} y2="240" stroke="#fff" strokeWidth="4" />
      <rect x={endX - 3} y="96" width="6" height="48" rx="2" fill="#f5c518" stroke="#b08d0f" strokeWidth="1" />
      {[goalX, endX].flatMap(x => [0, 230].map(y => <rect key={`${x}${y}`} x={x - 5} y={y} width="10" height="10" fill="#ff6a13" />))}
    </g>
  );
}

const Gramado = ({ casa, fora }: { casa: Team; fora: Team }) => (
  <g>
    <rect width="1000" height="240" fill="#2f7a41" />
    {[0, 2, 4, 6, 8].map(i => <rect key={i} x={80 + i * 84} width="84" height="240" fill="#37874a" />)}
    {[...Array(99)].map((_, i) => (i + 1) % 5 !== 0 && <path key={i} d={`M${80 + (i + 1) * JD} 3v6M${80 + (i + 1) * JD} 90v5M${80 + (i + 1) * JD} 145v5M${80 + (i + 1) * JD} 231v6`} stroke="#fff" strokeOpacity=".55" strokeWidth="1" />)}
    {[...Array(19)].map((_, i) => <line key={i} x1={80 + (i + 1) * 42} x2={80 + (i + 1) * 42} y1="0" y2="240" stroke="#fff" strokeOpacity={i % 2 ? 0.8 : 0.45} strokeWidth={i === 9 ? 2.4 : 1.4} />)}
    {[...Array(9)].map((_, i) => [40, 214].map(y => <text key={`${i}${y}`} x={80 + (i + 1) * 84} y={y} textAnchor="middle" fontFamily="Rubik, sans-serif" fontWeight="700" fontSize="22" letterSpacing="5" fill="#fff" fillOpacity=".6">{i < 5 ? (i + 1) * 10 : (9 - i) * 10}</text>))}
    <image href={`${import.meta.env.BASE_URL}logos/${NFL_LOGO_SLUG[casa.sigla] ?? casa.sigla.toLowerCase()}.png`} x="472" y="92" width="56" height="56" opacity=".9" />
    <EndZone team={casa} side="left" /><EndZone team={fora} side="right" />
  </g>
);

const parado = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function useEstreito() {
  const [v, setV] = useState(() => matchMedia('(max-width: 639px)').matches);
  useEffect(() => { const m = matchMedia('(max-width: 639px)'), f = () => setV(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return v;
}

export function Campo({ st, lance, chave, dur, trilha, faixa, casa, fora, narracao }: {
  st: Estado; lance: Lance | null; chave: string; dur: number; trilha: Lance[]; faixa: Faixa | null; casa: Team; fora: Team; narracao: string | null;
}) {
  const rel = lim(st.ball, 0, 100), los = Math.min(rel, 99), destino = formacao(los, st.posse), bolaFim: Pt = { x: px(rel, st.posse), y: MEIO };
  const L = useEstreito() ? 500 : 1000;
  const camera = (x: number) => lim(x - L / 2, 0, 1000 - L);
  const antes = useRef<{ casa: Pt[]; fora: Pt[]; bola: Pt; cam: number } | null>(null);
  const inicio = useRef(antes.current), vista = useRef(chave);
  const [anim, setAnim] = useState({ chave, p: 1 });
  useEffect(() => {
    if (vista.current === chave) return;
    vista.current = chave; inicio.current = antes.current;
    if (dur < 160 || parado()) { setAnim({ chave, p: 1 }); return; }
    let id = 0; const t0 = performance.now();
    const passo = (t: number) => { const p = lim((t - t0) / dur, 0, 1); setAnim({ chave, p }); if (p < 1) id = requestAnimationFrame(passo); };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [chave]); // eslint-disable-line react-hooks/exhaustive-deps

  // no primeiro quadro de um lance novo a cena ainda é a anterior
  const p = anim.chave === chave ? anim.p : 0, de = anim.chave === chave ? inicio.current : antes.current;
  const semente = [...chave].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);
  let cena: { casa: Pt[]; fora: Pt[]; bola: Pt; alto: number; cam: number };
  const junta = (a: Pt[], b: Pt[], k: number) => a.map((x, i) => ({ x: mix(x.x, b[i].x, k), y: mix(x.y, b[i].y, k) }));
  if (p >= 1 || !de) cena = { ...destino, bola: bolaFim, alto: 0, cam: camera(bolaFim.x) };
  else if (!lance) { const k = suave(p); cena = { casa: junta(de.casa, destino.casa, k), fora: junta(de.fora, destino.fora, k), bola: junta([de.bola], [bolaFim], k)[0], alto: 0, cam: mix(de.cam, camera(bolaFim.x), k) }; }
  else {
    const q = Math.min(1, p / 0.72), s = suave(lim((p - 0.8) / 0.2, 0, 1)), j = jogada(lance, q, semente);
    cena = { casa: junta(j.casa, destino.casa, s), fora: junta(j.fora, destino.fora, s), bola: junta([j.bola], [bolaFim], s)[0], alto: j.alto, cam: mix(de.cam, camera(bolaFim.x), suave(p)) };
  }
  useEffect(() => { antes.current = cena; });

  const off = st.posse === 'casa' ? casa : fora, def = st.posse === 'casa' ? fora : casa;
  // enquanto o lance corre, as linhas ainda são as do snap
  const correndo = !!lance && p < 0.8 && p >= 0 && !!de, linhaX = correndo ? px(lance!.de, lance!.lado) : px(los, st.posse);
  const chainX = correndo ? px(Math.min(100, lance!.de + lance!.tg), lance!.lado) : px(Math.min(100, los + st.toGo), st.posse);
  const sit = correndo ? { ball: lance!.de, down: lance!.d, toGo: lance!.tg } : { ...st, ball: rel }, goal = sit.ball + sit.toGo >= 100;
  const ondeJd = sit.ball >= 100 ? 'na end zone' : sit.ball === 50 ? 'no meio-campo' : sit.ball > 50 ? `na linha de ${100 - sit.ball} do ${def.sigla}` : `na linha de ${sit.ball} do ${off.sigla}`;
  const meta = correndo ? lance!.de + lance!.tg < 100 : !goal;
  const n = trilha.length + (lance ? 1 : 0), saida = trilha[0]?.de ?? lance?.de, ganho = saida == null ? 0 : (lance ? lance.ate : trilha[trilha.length - 1].ate) - saida;
  const dono = faixa && (faixa.lado === 'casa' ? casa : fora);
  const mostraFaixa = faixa && (p >= 0.68 || !lance) && (dur >= 160 || faixa.grande);

  return (
    <div className="panel relative overflow-hidden" data-campo>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 border-b border-line px-3 py-2">
        <TeamCrest cor={off.cor} cor2={off.cor2} sigla={off.sigla} conf={off.conf} size={22} />
        {sit.ball < 100 && <b className="text-[17px] text-ink">{ORD[sit.down - 1]} {goal ? 'e goal' : `e ${sit.toGo}`}</b>}
        <span className="text-[13px] text-dim">{off.sigla} {ondeJd}</span>
        <span className={`ml-auto text-[12px] text-faint ${n ? '' : 'invisible'}`}>Campanha: {n} {n === 1 ? 'jogada' : 'jogadas'}, {ganho} jd</span>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${L} 240`} className="block w-full" aria-hidden>
          <g transform={`translate(${-cena.cam} 0)`}>
            <Gramado casa={casa} fora={fora} />
            {trilha.filter(l => l.t === 'run' || l.t === 'pass' || l.t === 'sack').slice(-7).map((l, i, a) => {
              const x1 = px(l.de, l.lado), x2 = px(l.ate, l.lado), y = 224;
              return <path key={i} d={l.t === 'pass' ? `M${x1} ${y}Q${(x1 + x2) / 2} ${y - lim(Math.abs(x2 - x1) * 0.4, 8, 46)} ${x2} ${y}` : `M${x1} ${y}H${x2}`} fill="none" stroke={l.t === 'sack' ? '#ff8d7a' : '#fff'} strokeOpacity={0.35 + 0.5 * (i + 1) / a.length} strokeWidth="2.5" strokeLinecap="round" />;
            })}
            <line x1={linhaX} x2={linhaX} y1="0" y2="240" stroke="#7fb2ff" strokeWidth="2.5" />
            {meta && <line x1={chainX} x2={chainX} y1="0" y2="240" stroke="#ffd400" strokeWidth="3" />}
            {(['casa', 'fora'] as const).map(k => { const tm = k === 'casa' ? casa : fora; return <g key={k} fill={k === 'casa' ? tm.cor : '#fff'} stroke={k === 'casa' ? '#fff' : tm.cor} strokeWidth={k === 'casa' ? 1.4 : 2.6}>{cena[k].map((j, i) => <circle key={i} cx={j.x} cy={j.y} r="4.6" />)}</g>; })}
            <ellipse cx={cena.bola.x} cy={cena.bola.y + 2} rx={5} ry={2.4} fill="#000" opacity={cena.alto > 2 ? 0.35 : 0} />
            <ellipse cx={cena.bola.x} cy={cena.bola.y - cena.alto} rx={6.6 + cena.alto * 0.05} ry={4 + cena.alto * 0.03} fill="#8a4b1f" stroke="#f3ead8" strokeWidth="1.4" />
          </g>
        </svg>
        {mostraFaixa && dono && (
          <div key={chave} className="faixa-lance pointer-events-none absolute inset-x-0 top-1/2 flex items-center justify-center gap-3 py-2 text-white" style={{ background: dono.cor, borderBlock: `3px solid ${dono.cor2}` }} data-faixa>
            <TeamCrest cor={dono.cor} cor2={dono.cor2} sigla={dono.sigla} conf={dono.conf} size={faixa!.grande ? 40 : 26} />
            <span className={`font-hand font-bold leading-none ${faixa!.grande ? 'text-[30px] sm:text-[44px]' : 'text-[22px] sm:text-[28px]'}`} style={{ textShadow: '0 1px 3px rgb(0 0 0 / .55)' }}>{faixa!.t}</span>
          </div>
        )}
      </div>
      {narracao && <div className="border-t border-line px-3 py-2 text-[14px] leading-snug text-ink" data-narracao><div className="line-clamp-3 min-h-[2.75em] sm:min-h-0">{narracao}</div></div>}
    </div>
  );
}
