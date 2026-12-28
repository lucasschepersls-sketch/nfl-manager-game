/** O campo da partida: gramado, formações e a bola animada conforme o tipo de lance. */
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { LanceCampo, Player, Pos, Team } from '../game/types';
import { numeroCamisa } from '../game/legado';
import { NFL_LOGO_SLUG, onColor, TeamCrest } from './ui';

/** cor do time sobre camisa branca; as claras demais viram tinta escura */
const escuro = (cor: string) => onColor(cor) === '#ffffff' ? cor : '#101820';
export interface Lance extends LanceCampo { lado: 'casa' | 'fora' }
export interface Faixa { t: string; lado: 'casa' | 'fora'; grande?: boolean }
/** O que a faixa do campo anuncia no lance. */
export function faixaDoLance(l: LanceCampo | undefined, tx: string, lado: 'casa' | 'fora', virou: boolean): Faixa | null {
  const outro = lado === 'casa' ? 'fora' : 'casa';
  if (/^TOUCHDOWN/.test(tx)) return { t: 'Touchdown', lado: l?.t === 'int' || l?.t === 'fumble' ? outro : lado, grande: true };
  if (/SAFETY/.test(tx)) return { t: 'Safety', lado: outro, grande: true };
  if (l?.t === 'xp') return l.ok ? null : { t: 'Extra point perdido', lado: outro };
  if (l?.t === 'dois') return l.ok ? { t: '2 pontos', lado, grande: true } : { t: 'Conversão falhou', lado: outro };
  if (l?.t === 'kick') return /RECUPERADO/.test(tx) ? { t: 'Onside recuperado', lado, grande: true } : null;
  if (l?.t === 'fg') return l.ok ? { t: 'Field goal', lado, grande: true } : { t: 'Chute perdido', lado: outro };
  if (l?.t === 'int') return { t: 'Interceptação', lado: outro, grande: true };
  if (l?.t === 'fumble') return { t: 'Fumble', lado: outro, grande: true };
  if (virou && l) return { t: 'Parou na 4ª descida', lado: outro };
  if (/revertida/.test(tx)) return { t: 'Marcação revertida', lado };
  if (l?.t === 'sack') return { t: 'Sack', lado: outro };
  if (l && (l.t === 'run' || l.t === 'pass') && l.ate - l.de >= 20) return { t: `${l.ate - l.de} jardas`, lado };
  return null;
}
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
const ATAQUE: [number, number][] = [[-1.2, 88], [-1.2, 104], [-1.2, 120], [-1.2, 136], [-1.2, 152], [-5.5, 120], [-8.5, 136], [-1.2, 22], [-1.2, 218], [-2, 56], [-1.4, 170]];
const DEFESA: [number, number][] = [[1.4, 94], [1.4, 111], [1.4, 129], [1.4, 146], [5.2, 82], [5.2, 120], [5.2, 160], [6, 26], [6, 214], [13, 80], [13, 162]];
const forma = (tab: [number, number][], los: number, lado: 'casa' | 'fora'): Pt[] => tab.map(([dx, y]) => ({ x: lim(px(los + dx, lado), 6, 994), y }));
const formacao = (los: number, lado: 'casa' | 'fora') => {
  const o = forma(ATAQUE, los, lado), d = forma(DEFESA, los, lado);
  return lado === 'casa' ? { casa: o, fora: d } : { casa: d, fora: o };
};

/** Onde cada jogador e a bola estão num ponto q (0 a 1) do lance. */
const kickoff = (l: Lance, q: number, semente: number) => {
  // onside é o chute curto que quica logo à frente
  const curto = l.ate < 55, dir = l.lado === 'casa' ? 1 : -1, cai = curto ? l.ate - 2 : l.ok ? 103 : 97, voo = curto ? 0.6 : 0.5;
  const v = lim((q - 0.08) / voo, 0, 1), r = suave(lim((q - 0.08 - voo) / (0.92 - voo), 0, 1)), yq = MEIO + (semente % 2 ? 26 : -26);
  const chuta: Pt[] = Array.from({ length: 11 }, (_, i) => i === 5 ? { x: px(mix(28, 50, q), l.lado), y: MEIO } : { x: px(mix(34, curto ? l.ate : mix(34, l.ate - 3, 0.9), suave(q)), l.lado), y: mix(16 + i * 21, i % 3 ? yq + (i - 5) * 13 : 16 + i * 21, suave(q) * 0.75) });
  const volta = { x: px(l.ok || curto ? cai : mix(cai, l.ate, r), l.lado), y: mix(yq, MEIO, r) };
  const recebe: Pt[] = Array.from({ length: 11 }, (_, i) => i === 6 ? (curto ? { x: px(l.ate + 1, l.lado), y: yq } : volta) : { x: px(mix(47 + (i % 2) * 6, lim(l.ate - 4 + (i % 3) * 3, 45, 94), suave(q)), l.lado), y: mix(18 + i * 20, 40 + i * 15, suave(q)) });
  const bola = v < 1 ? { x: mix(px(35, l.lado), px(cai, l.lado), v), y: mix(MEIO, yq, v) } : { ...volta, x: volta.x + dir * 2 };
  return { ...(l.lado === 'casa' ? { casa: chuta, fora: recebe } : { casa: recebe, fora: chuta }), bola, alto: Math.sin(Math.PI * v) * (curto ? 14 : 84), foco: l.q && v >= 1 ? { d: true, i: 6, id: l.q } : null };
};
interface Foco { d?: boolean; i: number; id: string }
function jogada(l: Lance, q: number, semente: number, slot: number): { casa: Pt[]; fora: Pt[]; bola: Pt; alto: number; foco: Foco | null } {
  if (l.t === 'kick') return kickoff(l, q, semente);
  let foco: Foco | null = null;
  const o = forma(ATAQUE, l.de, l.lado), d = forma(DEFESA, l.de, l.lado), dir = l.lado === 'casa' ? 1 : -1;
  const corre = (p: Pt, jd: number, k: number): Pt => ({ x: lim(p.x + dir * jd * JD * k, 6, 994), y: p.y });
  const fimX = px(l.ate, l.lado);
  /** o retorno: do ponto da recuperação até onde o defensor foi derrubado (ou dentro da end zone) */
  const volta = (de: Pt, q: number): Pt => { const k = suave(lim(q, 0, 1)); return { x: mix(de.x, px(l.volta! || -4, l.lado), k), y: mix(de.y, MEIO, k * 0.4) }; };
  let bola: Pt = o[5], alto = 0, alvo: Pt = { x: fimX, y: MEIO };
  if (l.t === 'run' || l.t === 'fumble' || l.t === 'dois') {
    alvo = { x: l.t === 'fumble' ? px(l.pego ?? l.de + 2, l.lado) : fimX, y: [92, 112, 128, 150][semente % 4] };
    const k = suave(q); o[6] = { x: mix(o[6].x, alvo.x, k), y: mix(o[6].y, alvo.y, Math.min(1, k * 1.6)) };
    for (let i = 0; i < 5; i++) o[i] = corre(o[i], 2, k);
    for (const i of [7, 8, 9, 10]) o[i] = corre(o[i], 4, k);
    if (l.q && !(l.t === 'fumble' && q > 0.75)) foco = { i: 6, id: l.q };
    bola = q < 0.15 ? { x: mix(o[5].x, o[6].x, q / 0.15), y: mix(o[5].y, o[6].y, q / 0.15) } : l.t === 'fumble' && q > 0.6 ? { x: alvo.x + dir * -14 * (q - 0.6), y: alvo.y + 40 * (q - 0.6) } : o[6];
    if (l.volta !== undefined && q > 0.7) { alvo = volta(alvo, (q - 0.7) / 0.3); bola = alvo; }
  } else if (l.t === 'pass' || l.t === 'inc' || l.t === 'int') {
    const r = slot >= 6 ? slot : [7, 8, 9, 10, 6][semente % 5], prof = l.t === 'pass' ? l.ate : l.pego !== undefined ? l.pego : Math.min(98, l.de + 9 + semente % 8);
    alvo = { x: px(prof, l.lado), y: lim(o[r].y + (o[r].y < MEIO ? 14 : -14), 20, 220) };
    o[5] = corre(o[5], -2.5, Math.min(1, q * 2.5));
    for (const i of [7, 8, 9, 10]) o[i] = corre(o[i], 9, suave(q));
    const chega = l.t === 'inc' ? { x: alvo.x - dir * 10, y: alvo.y + 8 } : alvo;
    const sr = forma(ATAQUE, l.de, l.lado)[r]; o[r] = { x: mix(sr.x, chega.x, suave(Math.min(1, q * 1.15))), y: mix(sr.y, chega.y, suave(Math.min(1, q * 1.15))) };
    foco = q < 0.55 ? (l.qb ? { i: 5, id: l.qb } : null) : l.t !== 'int' && l.q ? { i: r, id: l.q } : null;
    const retorna = l.volta !== undefined && l.pego! < 100, v = lim((q - (retorna ? 0.25 : 0.35)) / (retorna ? 0.4 : 0.55), 0, 1); bola = { x: mix(o[5].x, alvo.x, v), y: mix(o[5].y, alvo.y, v) }; alto = Math.sin(Math.PI * v) * lim(Math.abs(alvo.x - o[5].x) * 0.22, 8, 60);
    // interceptação: o defensor volta com a bola até onde foi derrubado
    if (retorna && v >= 1) { alvo = volta(alvo, (q - 0.65) / 0.35); bola = alvo; }
  } else if (l.t === 'sack') {
    alvo = { x: fimX, y: MEIO }; o[5] = { x: mix(o[5].x, fimX, suave(q)), y: MEIO + 14 * Math.sin(q * 5) * (1 - q) }; bola = o[5];
  } else if (l.t === 'punt' || l.t === 'fg' || l.t === 'xp') {
    const gol = l.t !== 'punt', s = px(l.de - (gol ? 7 : 12), l.lado); o[5] = { x: s - dir * 8, y: MEIO + 5 };
    if (gol) o[6] = { x: s, y: MEIO - 9 };
    if (l.q) foco = { i: 5, id: l.q };
    const v = lim((q - 0.12) / 0.88, 0, 1); alvo = { x: gol ? (dir > 0 ? 992 : 8) : fimX, y: gol ? (l.ok ? MEIO : MEIO + (semente % 2 ? 42 : -42)) : MEIO + 30 };
    bola = { x: mix(s, alvo.x, v), y: mix(MEIO, alvo.y, v) }; alto = Math.sin(Math.PI * v) * 78;
  } else bola = { x: mix(px(l.de, l.lado), fimX, q), y: MEIO };
  // os defensores mais próximos fecham em quem tem a bola
  if (l.t !== 'pen' && l.t !== 'fg' && l.t !== 'punt' && l.t !== 'xp') {
    const perto = d.map((p, i) => ({ i, k: Math.hypot(p.x - alvo.x, p.y - alvo.y) })).sort((a, b) => a.k - b.k);
    if (l.df && q > 0.7) foco = { d: true, i: perto[0].i, id: l.df };
    perto.forEach(({ i }, n) => { const f = n === 0 ? 1 : n < 4 ? 0.72 : 0.25, k = suave(q) * f; d[i] = { x: mix(d[i].x, alvo.x + dir * (n ? 12 : 5), k), y: mix(d[i].y, alvo.y + (n ? (n % 2 ? 11 : -11) * n * 0.6 : 0), k) }; });
  }
  return { ...(l.lado === 'casa' ? { casa: o, fora: d } : { casa: d, fora: o }), bola, alto, foco };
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

const GRAMA: Record<string, [string, string]> = {
  'Calor forte': ['#59803a', '#658c44'], Nublado: ['#2c6b3e', '#337447'], Chuva: ['#22563a', '#286040'], 'Vento forte': ['#2f7042', '#36794a'],
  'Frio intenso': ['#527a5e', '#5d8669'], Neve: ['#d3dfe3', '#dfe9ec'],
};
const Gramado = memo(({ casa, fora, clima, noite }: { casa: Team; fora: Team; clima: string; noite: boolean }) => { const [a, b] = GRAMA[clima] ?? ['#2f7a41', '#37874a'], risco = clima === 'Neve' ? '#3b7a4e' : '#fff'; return (
  <g>
    <rect width="1000" height="240" fill={a} />
    {[0, 2, 4, 6, 8].map(i => <rect key={i} x={80 + i * 84} width="84" height="240" fill={b} />)}
    {noite && <><rect width="1000" height="240" fill="#04102a" opacity={clima === 'Neve' ? 0.3 : 0.42} />{[120, 373, 627, 880].map(x => <ellipse key={x} cx={x} cy="120" rx="150" ry="130" fill="url(#luz)" />)}</>}
    {[...Array(99)].map((_, i) => (i + 1) % 5 !== 0 && <path key={i} d={`M${80 + (i + 1) * JD} 3v6M${80 + (i + 1) * JD} 90v5M${80 + (i + 1) * JD} 145v5M${80 + (i + 1) * JD} 231v6`} stroke={risco} strokeOpacity=".55" strokeWidth="1" />)}
    {[...Array(19)].map((_, i) => <line key={i} x1={80 + (i + 1) * 42} x2={80 + (i + 1) * 42} y1="0" y2="240" stroke={risco} strokeOpacity={i % 2 ? 0.8 : 0.45} strokeWidth={i === 9 ? 2.4 : 1.4} />)}
    {[...Array(9)].map((_, i) => [40, 214].map(y => <text key={`${i}${y}`} x={80 + (i + 1) * 84} y={y} textAnchor="middle" fontFamily="Rubik, sans-serif" fontWeight="700" fontSize="22" letterSpacing="5" fill={risco} fillOpacity=".6">{i < 5 ? (i + 1) * 10 : (9 - i) * 10}</text>))}
    <image href={`${import.meta.env.BASE_URL}logos/${NFL_LOGO_SLUG[casa.sigla] ?? casa.sigla.toLowerCase()}.png`} x="472" y="92" width="56" height="56" opacity=".9" />
    <EndZone team={casa} side="left" /><EndZone team={fora} side="right" />
  </g>
); });

/** Arquibancada em quatro ondas da casa e um setor visitante; pula quem tem motivo. */
const Torcida = memo(({ casa, fora, neutro }: { casa: Team; fora: Team; neutro: boolean }) => {
  const gente = Array.from({ length: 336 }, (_, i) => { const fila = i % 3, col = Math.floor(i / 3), h = (i * 2654435761) >>> 0, x = col * 9 + (fila % 2 ? 4.5 : 0);
    const deFora = neutro ? x > 500 : x > 800 && x < 905, t = deFora ? fora : casa, k = h % 10;
    return { x, y: -24 + fila * 8.5, cor: k < 5 ? t.cor : k < 8 ? t.cor2 : '#e9e4da', g: deFora ? 4 + col % 2 : (h >> 5) % 4 }; });
  return <>
    <rect y="-32" width="1000" height="30" fill="#1b2430" />
    {[0, 1, 2, 3, 4, 5].map(g => <g key={g} className={g > 3 ? 'onda visitante' : 'onda mandante'} style={{ animationDelay: `${g % 4 * -0.11}s` }}>{gente.filter(p => p.g === g).map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="3.5" fill={p.cor} />)}</g>)}
    <rect y="-3" width="1000" height="3" fill="#cfd6dc" />
  </>;
});
const Banco = memo(({ team, x0 }: { team: Team; x0: number }) => <>{Array.from({ length: 12 }, (_, i) => <circle key={i} className="reserva" style={{ animationDelay: `${(i * 7 % 5) * -0.08}s` }} cx={x0 + i * 15} cy={253} r="5.4" fill={team.cor} stroke={team.cor2} strokeWidth="1.4" />)}</>);

/** Quem fez a jogada junta o time em volta da bola. */
const junto = (l: Pt[], b: Pt): Pt[] => l.map((_, i) => { const a = i * 2.4, r = i ? 13 + (i % 3) * 8 : 6; return { x: lim(b.x + Math.cos(a) * r, 9, 991), y: lim(b.y + Math.sin(a) * r, 12, 228) }; });

/** Titulares na ordem dos pontos do campo: ataque e defesa. */
function escalacao(players: Player[], teamId: string) {
  const de = (pos: Pos, n: number) => players.filter(p => p.teamId === teamId && p.pos === pos && p.status !== 'PS' && p.status !== 'IR' && p.lesao === 0)
    .sort((a, b) => a.status === b.status ? b.ovr - a.ovr : a.status === 'TIT' ? -1 : 1).slice(0, n).concat(Array(n).fill(null)).slice(0, n) as (Player | null)[];
  const e = { o: [...de('OL', 5), ...de('QB', 1), ...de('RB', 1), ...de('WR', 3), ...de('TE', 1)], d: [...de('DL', 4), ...de('LB', 3), ...de('CB', 2), ...de('S', 2)] };
  // jogadores gerados não têm número próprio: em campo, dois do mesmo time nunca repetem
  const nums = new Map<string, number>(), usados = new Set<number>(), todos = [...e.o, ...e.d].filter((p): p is Player => !!p).sort((a, b) => (b.numero ? 1 : 0) - (a.numero ? 1 : 0));
  for (const p of todos) { let n = numeroCamisa(p); while (usados.has(n)) n = n >= 99 ? 50 : n + 1; usados.add(n); nums.set(p.id, n); }
  return { ...e, nums };
}
const sobrenome = (nome: string) => { const p = nome.split(' '); return p.length > 2 && /^(jr\.?|sr\.?|i{2,3}|iv|v)$/i.test(p[p.length - 1]) ? p[p.length - 2] : p[p.length - 1]; };

const parado = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function useEstreito() {
  const [v, setV] = useState(() => matchMedia('(max-width: 639px)').matches);
  useEffect(() => { const m = matchMedia('(max-width: 639px)'), f = () => setV(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return v;
}

export function Campo({ st, lance, chave, dur, trilha, faixa, casa, fora, narracao, players, clima, noite, fim, neutro = false }: {
  st: Estado; lance: Lance | null; chave: string; dur: number; trilha: Lance[]; faixa: Faixa | null; casa: Team; fora: Team; narracao: string | null; players: Player[]; clima: string; noite: boolean; /** quem ganhou, com o jogo encerrado */ fim?: 'casa' | 'fora' | null; neutro?: boolean;
}) {
  const times = useMemo(() => ({ casa: escalacao(players, casa.id), fora: escalacao(players, fora.id) }), [players, casa.id, fora.id]);
  const porId = useMemo(() => new Map(players.filter(p => p.teamId === casa.id || p.teamId === fora.id).map(p => [p.id, p])), [players, casa.id, fora.id]);
  const rel = lim(st.ball, 0, 100), los = Math.min(rel, 99), parados = formacao(los, st.posse), bolaFim: Pt = { x: px(rel, st.posse), y: MEIO };
  const roda = faixa?.grande && /Touchdown|Interceptação|Fumble|recuperado|Safety/.test(faixa.t) ? faixa.lado : null, destino = roda ? { ...parados, [roda]: junto(parados[roda], bolaFim) } : parados;
  const L = useEstreito() ? 380 : 720;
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
  const slot = lance?.q ? times[lance.lado].o.findIndex(x => x?.id === lance.q) : -1;
  let foco: Foco | null = null;
  let cena: { casa: Pt[]; fora: Pt[]; bola: Pt; alto: number; cam: number };
  const junta = (a: Pt[], b: Pt[], k: number) => a.map((x, i) => ({ x: mix(x.x, b[i].x, k), y: mix(x.y, b[i].y, k) }));
  if (p >= 1 || !de) cena = { ...destino, bola: bolaFim, alto: 0, cam: camera(bolaFim.x) };
  else if (!lance) { const k = suave(p); cena = { casa: junta(de.casa, destino.casa, k), fora: junta(de.fora, destino.fora, k), bola: junta([de.bola], [bolaFim], k)[0], alto: 0, cam: mix(de.cam, camera(bolaFim.x), k) }; }
  else {
    const q = Math.min(1, p / 0.72), s = suave(lim((p - 0.8) / 0.2, 0, 1)), j = jogada(lance, q, semente, slot), e = suave(Math.min(1, p / 0.1));
    const segue = mix(de.cam, camera(j.bola.x), suave(Math.min(1, p / 0.45)));
    foco = p < 0.94 ? j.foco : null;
    cena = { casa: junta(junta(de.casa, j.casa, e), destino.casa, s), fora: junta(junta(de.fora, j.fora, e), destino.fora, s), bola: junta([junta([de.bola], [j.bola], e)[0]], [bolaFim], s)[0], alto: j.alto * (1 - s), cam: mix(segue, camera(bolaFim.x), s) };
  }
  useEffect(() => { antes.current = cena; });

  // enquanto o lance corre, as linhas e o placar da descida ainda são os do snap
  const correndo = !!lance && p < 0.8 && p >= 0 && !!de, posse = correndo ? lance!.lado : st.posse;
  const off = posse === 'casa' ? casa : fora, def = posse === 'casa' ? fora : casa;
  const especial = lance && (p < 1 || rel >= 100) ? ({ kick: 'Kickoff', xp: 'Extra point', dois: 'Conversão de 2 pontos' } as Record<string, string>)[lance.t] : undefined;
  const chutando = correndo && ['kick', 'xp', 'fg', 'punt'].includes(lance!.t);
  const linhaX = correndo ? px(lance!.de, lance!.lado) : px(los, st.posse);
  const chainX = correndo ? px(Math.min(100, lance!.de + lance!.tg), lance!.lado) : px(Math.min(100, los + st.toGo), st.posse);
  const sit = correndo ? { ball: lance!.de, down: lance!.d, toGo: lance!.tg } : { ...st, ball: rel }, goal = sit.ball + sit.toGo >= 100;
  const ondeJd = sit.ball >= 100 ? 'na end zone' : sit.ball === 50 ? 'no meio-campo' : sit.ball > 50 ? `na linha de ${100 - sit.ball} do ${def.sigla}` : `na linha de ${sit.ball} do ${off.sigla}`;
  const meta = chutando || especial && correndo ? false : correndo ? lance!.de + lance!.tg < 100 : !goal;
  const daCampanha = [...trilha, ...(lance ? [lance] : [])].filter(l => l.t !== 'kick' && l.t !== 'xp' && l.t !== 'dois'), n = daCampanha.length;
  const jds = daCampanha.filter(l => l.t !== 'punt' && l.t !== 'fg'), ganho = jds.length ? jds[jds.length - 1].ate - jds[0].de : 0;
  const dono = faixa && (faixa.lado === 'casa' ? casa : fora);
  const mostraFaixa = faixa && (p >= 0.68 || !lance) && (dur >= 160 || faixa.grande);

  const festa = fim ?? (faixa?.grande && (p >= 0.68 || !lance) ? faixa.lado : null);

  return (
    <div className="panel relative overflow-hidden" data-campo data-festa={festa ?? undefined}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 border-b border-line px-3 py-2">
        <TeamCrest cor={off.cor} cor2={off.cor2} sigla={off.sigla} conf={off.conf} size={22} />
        {especial ? <b className="text-[17px] text-ink">{especial}</b> : sit.ball < 100 && <b className="text-[17px] text-ink">{ORD[sit.down - 1]} {goal ? 'e goal' : `e ${sit.toGo}`}</b>}
        <span className="text-[13px] text-dim">{off.sigla} {especial ? (lance!.t === 'kick' ? 'chuta' : '') : ondeJd}</span>
        <span className={`ml-auto text-[12px] text-faint ${n ? '' : 'invisible'}`}>Campanha: {n} {n === 1 ? 'jogada' : 'jogadas'}, {ganho} jd</span>
      </div>
      <div className="relative">
        <svg viewBox={`0 -32 ${L} 296`} className="block w-full" aria-hidden>
          <defs><radialGradient id="luz"><stop offset="0" stopColor="#dff0ff" stopOpacity=".3" /><stop offset="1" stopColor="#dff0ff" stopOpacity="0" /></radialGradient></defs>
          <g transform={`translate(${-cena.cam} 0)`}>
            <g className={festa ? `festa-${festa}` : undefined}><Torcida casa={casa} fora={fora} neutro={neutro} />
              <rect y="240" width="1000" height="24" fill="#9a5b43" /><rect y="240" width="1000" height="3" fill="#fff" />
              <g className="banco-casa"><Banco team={casa} x0={305} /></g><g className="banco-fora"><Banco team={fora} x0={530} /></g></g>
            <Gramado casa={casa} fora={fora} clima={clima} noite={noite} />
            {trilha.filter(l => l.t === 'run' || l.t === 'pass' || l.t === 'sack').slice(-7).map((l, i, a) => {
              const x1 = px(l.de, l.lado), x2 = px(l.ate, l.lado), y = 224;
              return <path key={i} d={l.t === 'pass' ? `M${x1} ${y}Q${(x1 + x2) / 2} ${y - lim(Math.abs(x2 - x1) * 0.4, 8, 46)} ${x2} ${y}` : `M${x1} ${y}H${x2}`} fill="none" stroke={l.t === 'sack' ? '#ff8d7a' : '#fff'} strokeOpacity={0.35 + 0.5 * (i + 1) / a.length} strokeWidth="2.5" strokeLinecap="round" />;
            })}
            <line x1={linhaX} x2={linhaX} y1="0" y2="240" stroke="#7fb2ff" strokeWidth="2.5" />
            {meta && <line x1={chainX} x2={chainX} y1="0" y2="240" stroke="#ffd400" strokeWidth="3" />}
            {(['casa', 'fora'] as const).map(k => { const tm = k === 'casa' ? casa : fora; return <g key={k} fill={k === 'casa' ? tm.cor : '#fff'} stroke={k === 'casa' ? '#fff' : tm.cor} strokeWidth={k === 'casa' ? 1.4 : 2.4}>{cena[k].map((j, i) => {
              const ataca = k === posse, meuFoco = foco && (k === lance!.lado) === !foco.d && foco.i === i ? porId.get(foco.id) : undefined, dono = meuFoco ?? (chutando ? null : times[k][ataca ? 'o' : 'd'][i]);
              return <g key={i}><circle cx={j.x} cy={j.y} r="7.4" stroke={meuFoco ? '#ffd400' : undefined} />
                {dono && <text x={j.x} y={j.y + 0.4} textAnchor="middle" dominantBaseline="central" fontFamily="Rubik, sans-serif" fontWeight="700" fontSize="8" stroke="none" fill={k === 'casa' ? onColor(tm.cor) : escuro(tm.cor)}>{times[k].nums.get(dono.id) ?? numeroCamisa(dono)}</text>}</g>; })}</g>; })}
            <ellipse cx={cena.bola.x} cy={cena.bola.y + 2} rx={5} ry={2.4} fill="#000" opacity={cena.alto > 2 ? 0.35 : 0} />
            <ellipse cx={cena.bola.x} cy={cena.bola.y - cena.alto} rx={6.4 + cena.alto * 0.05} ry={3.9 + cena.alto * 0.03} fill="#8a4b1f" stroke="#f3ead8" strokeWidth="1.4" />
            {foco && porId.get(foco.id) && (() => { const j = cena[(foco.d ? lance!.lado === 'fora' : lance!.lado === 'casa') ? 'casa' : 'fora'][foco.i];
              return <text x={lim(j.x, cena.cam + 34, cena.cam + L - 34)} y={j.y < 26 ? j.y + 20 : j.y - 13} textAnchor="middle" fontFamily="Rubik, sans-serif" fontWeight="700" fontSize="12.5" fill="#fff" stroke="#0b1a12" strokeWidth="3" strokeLinejoin="round" paintOrder="stroke" data-nome-lance>{sobrenome(porId.get(foco.id)!.nome)}</text>; })()}
          </g>
        </svg>
        {(clima === 'Chuva' || clima === 'Neve' || clima === 'Vento forte') && <div className={`pointer-events-none absolute inset-0 ${clima === 'Chuva' ? 'ceu-chuva' : clima === 'Neve' ? 'ceu-neve' : 'ceu-vento'}`} aria-hidden data-clima={clima} />}
        {mostraFaixa && dono && (
          <div key={chave} className="faixa-lance pointer-events-none absolute inset-x-0 top-[23%] flex items-center justify-center gap-3 py-2 text-white" style={{ background: dono.cor, borderBlock: `3px solid ${dono.cor2}` }} data-faixa>
            <TeamCrest cor={dono.cor} cor2={dono.cor2} sigla={dono.sigla} conf={dono.conf} size={faixa!.grande ? 40 : 26} />
            <span className={`font-hand font-bold leading-none ${faixa!.grande ? 'text-[30px] sm:text-[44px]' : 'text-[22px] sm:text-[28px]'}`} style={{ textShadow: '0 1px 3px rgb(0 0 0 / .55)' }}>{faixa!.t}</span>
          </div>
        )}
      </div>
      {narracao && <div className="border-t border-line px-3 py-2 text-[14px] leading-snug text-ink" data-narracao><div className="line-clamp-3 min-h-[2.75em] sm:min-h-0">{narracao}</div></div>}
    </div>
  );
}
