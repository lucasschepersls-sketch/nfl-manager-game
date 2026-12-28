import { useEffect, useMemo, useRef, useState } from 'react';
import { mudosDe, useGame } from '../state/store';
import { teamById, crowdPressure, previewUserMatch, userMatchThisWeek } from '../game/season';
import type { DecisionPoint, ModoPartida, PlayCall, PlaybookLance } from '../game/engine';
import type { GameResult } from '../game/types';
import { perguntaDe, type DecisaoFeita, type MeioTempo, type Tendencias } from '../game/decisoes';
import { climaDoJogo, seloDoJogo } from '../game/especiais';
import { jogoNoturno, mesDaRodada } from '../game/weather';
import { ligarSom, pausarSom, tocar } from '../components/som';
import { Campo, faixaDoLance, type Faixa, type Lance } from '../components/Campo';
import { MapaDeLances } from '../components/MapaLances';
import { PlacarRodada } from '../components/PlacarRodada';
import { destaquesDoBox, trechosDaPartida, type Destaque, type Trecho } from '../game/momentos';
import { DecisoesTemporada } from '../components/DecisoesTemporada';
import { FOCOS, type FocoPlano } from '../game/gameplan';
import { DEF_PLAYS, OFF_PLAYS, defPlay, offPlay, type DefPlay, type OffPlay } from '../game/playbook';
import { Panel, TeamCrest, PosBadge, TimeSigla } from '../components/ui';
import { PlayerLink } from '../components/PlayerCard';
import { HeatStrip } from '../components/charts';
import type { GameState, LineTipo, LiveEvent, PlayerLine, Team } from '../game/types';

const LINE_STYLE: Record<LineTipo, string> = {
  info: 'text-faint italic',
  ok: 'text-ink',
  big: 'text-goldhi font-semibold',
  score: 'text-grass font-bold',
  turn: 'text-blood font-semibold',
  pen: 'text-ice',
  inj: 'text-blood bg-[rgba(210,31,60,0.09)] border-l-2 border-blood pl-2',
};
const NERVES_STYLE = 'text-goldhi bg-[rgba(36,87,214,0.1)] border-l-2 border-gold pl-2 font-semibold';
const ORD = ['1ª', '2ª', '3ª', '4ª'];
/** Velocidade = tempo por lance narrado (cada linha da narração). */
const SPEEDS = [
  { label: 'Lento', ms: 2200 },
  { label: 'Normal', ms: 1100 },
  { label: 'Rápido', ms: 450 },
  { label: 'Turbo', ms: 110 },
];
interface Tick { ev: number; ln: number; n: number }

interface FieldState {
  ball: number; down: number; toGo: number;
  posse: 'casa' | 'fora'; pc: number; pf: number;
  quarter: number; clock: number;
}
const INIT: FieldState = { ball: 25, down: 1, toGo: 10, posse: 'casa', pc: 0, pf: 0, quarter: 1, clock: 0 };

function derive(events: LiveEvent[], idx: number): FieldState {
  let s = { ...INIT };
  for (const e of events.slice(0, idx)) {
    switch (e.kind) {
      case 'play':
        s = { ...s, ball: e.ball ?? s.ball, down: e.down ?? s.down, toGo: e.toGo ?? s.toGo, posse: e.posse ?? s.posse, clock: e.clock };
        break;
      case 'turnover':
        s = { ...s, ball: e.ball ?? s.ball, down: 1, toGo: 10, posse: e.posse ?? s.posse, clock: e.clock };
        break;
      case 'score':
        s = { ...s, pc: e.placarCasa ?? s.pc, pf: e.placarFora ?? s.pf, clock: e.clock };
        break;
      case 'drive_end':
        // fim da campanha: a bola passa para o outro time, no ponto de partida da próxima
        s = { ...s, posse: e.posse === 'casa' ? 'fora' : 'casa', ball: e.ball ?? 25, down: 1, toGo: 10, clock: e.clock };
        break;
      case 'quarter':
        s = { ...s, quarter: e.quarter ?? s.quarter, clock: e.clock };
        break;
      default:
        s = { ...s, clock: e.clock, ...(e.lances ? { posse: e.posse ?? s.posse, ball: e.ball ?? s.ball, down: 1, toGo: 10 } : {}) };
    }
  }
  return s;
}

const fmtClock = (clock: number, quarter: number) => {
  if (quarter >= 5) return 'OT';
  const inQ = Math.max(0, Math.min(900, quarter * 900 - clock));   // lance que zera o quarto mostra 0:00
  const m = Math.floor(inQ / 60); const ss = Math.floor(inQ % 60);
  return `${m}:${String(ss).padStart(2, '0')}`;
};

type Side2 = { casa: number; fora: number };

/**
 * Ritmo de cada modo, sobre a velocidade escolhida. Assistir respira nos lances grandes, como numa transmissão;
 * Críticos corre até o que importa e desacelera em jogo apertado; Completo mostra logo o resultado da sua chamada.
 */
export function ritmoDoLance(modo: ModoPartida, prox: LiveEvent | undefined, atual: LiveEvent | undefined, saldo: number): number {
  const grande = atual?.kind === 'turnover' || atual?.tipo === 'score' || atual?.tipo === 'big' || atual?.tipo === 'inj';
  const clock = (prox ?? atual)?.clock ?? 0, apertado = clock >= 3300 && Math.abs(saldo) <= 8;
  if (prox && clock === 0 && prox.kind !== 'play' && !prox.lances) return 0.35;   // apresentação dos times
  if (modo === 'completo') return grande ? 1.1 : 0.8;
  if (modo === 'criticos') return grande ? 1.1 : apertado ? 0.85 : 0.5;
  return grande ? 1.8 : apertado ? 1.3 : 1;
}

interface Momento { ini: number; fim: number; texto: string; clock: number; delta: number; quarto: number }
/** Onde o trecho começa e termina na narração, para o replay. */
function momentoDe(m: Trecho, live: LiveEvent[], ticks: Tick[]): Momento[] {
  const l = ticks.flatMap((t, k) => t.ev >= m.abre && t.ev <= m.fim && t.n > 0 && live[t.ev].kind !== 'drive_end' ? [k + 1] : []);
  return l.length ? [{ ini: Math.max(l[0], l[l.length - 1] - (m.gol ? 2 : 0)), fim: l[l.length - 1], texto: m.texto, clock: m.clock, delta: m.delta, quarto: m.quarto }] : [];
}
/** Os lances que mais mexeram na chance de vitória, na ordem do jogo. */
export function melhoresMomentos(live: LiveEvent[], ticks: Tick[]): Momento[] {
  return trechosDaPartida(live).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).filter(m => Math.abs(m.delta) >= 2).flatMap(m => momentoDe(m, live, ticks)).slice(0, 8).sort((a, b) => a.ini - b.ini);
}

function MelhoresMomentos({ l, casa, fora, atual, onVer }: { l: Momento[]; casa: Team; fora: Team; atual?: number; onVer: (f: Momento[]) => void }) {
  return (
    <div className="p-4" data-momentos>
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <button className="btn btn-sm btn-gold" onClick={() => onVer(l)}>Ver os {l.length} em sequência</button>
        <span className="text-[12.5px] text-faint">Os lances que mais mudaram a chance de vitória.</span>
      </div>
      <ul>{l.map(m => { const t = m.delta > 0 ? casa : fora; return (
        <li key={m.ini} className={`flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line2 py-2 ${atual === m.ini ? 'bg-panel2' : ''}`}>
          <span className="w-[74px] shrink-0 text-[12px] tabular-nums text-faint">{m.quarto >= 5 ? 'OT' : `${m.quarto}ºQ ${fmtClock(m.clock, m.quarto)}`}</span>
          <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={20} />
          <b className="w-[74px] shrink-0 text-[12.5px] tabular-nums text-ink" title="Quanto subiu a chance de vitória">{t.sigla} +{Math.round(Math.abs(m.delta))}%</b>
          <span className="min-w-[200px] flex-1 text-[13px] text-dim">{m.texto}</span>
          <button className="btn btn-sm btn-ghost" onClick={() => onVer([m])} aria-label={`Ver o lance: ${m.texto}`}>Ver</button>
        </li>); })}</ul>
    </div>
  );
}

export default function MatchScreen() {
  const { st, dispatch } = useGame();
  const g = st.game!;
  const plan = st.live ?? null;
  // lance a lance: a partida é simulada até a próxima escolha pendente
  const preview = useMemo(() => plan ? previewUserMatch(g, plan) : null, [g, plan]);
  const liveMatch = useMemo(() => plan ? (g.matches.find(m => m.id === plan.matchId) ?? userMatchThisWeek(g)) : null, [g, plan]);
  const r = plan ? (preview?.status === 'done' ? preview.result : null) : g.lastResult;
  const live: LiveEvent[] = preview ? (preview.status === 'need' ? preview.events : preview.result.live) : r?.live?.length ? r.live : [];
  const pending = preview?.status === 'need' ? preview.point : null;

  // a narração avança linha a linha: cada linha é um lance (ou um aviso) na velocidade escolhida
  const ticks = useMemo(() => {
    const out: Tick[] = [];
    live.forEach((e, i) => {
      const n = e.texto ? e.texto.split('\n').length : 0;
      if (!n) out.push({ ev: i, ln: 0, n: 0 });
      else for (let l = 0; l < n; l++) out.push({ ev: i, ln: l, n });
    });
    return out;
  }, [live]);
  // melhores momentos: trechos da partida para rever em sequência
  const [rever, setRever] = useState<{ fila: Momento[]; i: number } | null>(null);
  const [som, setSom] = useState(() => { try { return localStorage.getItem('tagm-som') === '1'; } catch { return false; } });
  const [posRaw, setPos] = useState(() => (!plan && st.watched ? 1e9 : 0));
  const pos = Math.min(posRaw, ticks.length);
  const last = pos > 0 ? ticks[pos - 1] : null;
  // eventos já concluídos (o lance atual só conta quando a última linha aparece)
  const idx = pos >= ticks.length ? live.length : !last ? 0 : last.ln >= last.n - 1 ? last.ev + 1 : last.ev;
  const linhasParciais = last && last.ln < last.n - 1 ? last.ln + 1 : 0;
  // cada modo lembra a própria velocidade
  const modo = plan?.modo ?? st.modoJogo ?? 'assistir', chaveVel = `tagm-vel-${modo}`;
  const [speedIdx, setSpeedIdxRaw] = useState(() => {
    const raw = localStorage.getItem(chaveVel);
    const v = raw == null ? NaN : Number(raw);
    return Number.isInteger(v) && v >= 0 && v < SPEEDS.length ? v : 1;
  });
  const setSpeedIdx = (i: number) => { setSpeedIdxRaw(i); try { localStorage.setItem(chaveVel, String(i)); } catch { /* sem storage */ } };
  const [tab, setTab] = useState<'narracao' | 'momentos' | 'mapa' | 'stats' | 'box' | 'playbook' | 'decisoes'>('narracao');
  const feedRef = useRef<HTMLDivElement>(null);
  const atEnd = pos >= ticks.length;
  const done = atEnd && !pending;
  const speed = SPEEDS[speedIdx];
  const cur = useMemo(() => derive(live, idx), [live, idx]);

  // o snap que está na tela: cada linha narrada desenha o seu lance no campo
  const cena = useMemo(() => {
    if (!last) return null;
    const e = live[last.ev], l = e?.lances?.filter(x => x.ln <= last.ln) ?? [];
    return l.length && l[l.length - 1].ln === last.ln ? { lance: { ...l[l.length - 1], lado: e.offenseSide ?? e.posse ?? 'casa' }, chave: `${last.ev}.${last.ln}` } : null;
  }, [last, live]);
  const noCampo: FieldState = useMemo(() => {
    if (!cena || !last || last.ln >= last.n - 1) return cur;
    const prox = live[last.ev].lances!.find(x => x.ln > last.ln);
    return { ...cur, posse: cena.lance.lado, ball: cena.lance.ate, down: prox?.d ?? cur.down, toGo: prox?.tg ?? cur.toGo };
  }, [cena, last, live, cur]);
  const trilha = useMemo(() => {
    const out: Lance[] = [];
    for (let i = (last?.ev ?? -1); i >= 0; i--) {
      const e = live[i];
      if (e.kind === 'drive_end' || e.kind === 'quarter' && e.quarter === 3) break;
      const lado = e.offenseSide ?? e.posse ?? 'casa';
      for (const l of [...(e.lances ?? [])].reverse()) if (i < last!.ev || l.ln < last!.ln) out.unshift({ ...l, lado });
    }
    return out;
  }, [last, live]);
  const faixa = useMemo((): Faixa | null => {
    if (!last || !live[last.ev]) return null;
    const e = live[last.ev], l = cena?.lance, tx = e.texto.split('\n')[last.ln] ?? '', lado = l?.lado ?? e.offenseSide ?? e.posse ?? 'casa';
    return faixaDoLance(l, tx, lado, e.kind === 'turnover');
  }, [cena, last, live]);

  const espera = (rever ? Math.max(1100, Math.min(speed.ms, 2200)) : speed.ms) * ritmoDoLance(rever ? 'assistir' : modo, ticks[pos] && live[ticks[pos].ev], last ? live[last.ev] : undefined, cur.pc - cur.pf);
  useEffect(() => {
    if (!ticks.length || atEnd) return;
    const trecho = rever?.fila[rever.i];
    if (rever && trecho && pos >= trecho.fim) {
      const t = setTimeout(() => { const n = rever.fila[rever.i + 1]; if (n) { setRever({ ...rever, i: rever.i + 1 }); setPos(n.ini); } else { setRever(null); setPos(1e9); } }, espera + 500);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setPos(p => {
      let n = Math.min(p, ticks.length) + 1;
      while (n < ticks.length && ticks[n].n === 0) n++; // placar e marcações entram junto com o lance
      return n;
    }), espera);
    return () => clearTimeout(t);
  }, [pos, ticks, atEnd, espera, rever]);
  const pararRever = () => { setRever(null); setPos(1e9); };
  const campoRef = useRef<HTMLDivElement>(null);
  const verMomentos = (fila: Momento[]) => { if (!fila.length) return; setRever({ fila, i: 0 }); setPos(fila[0].ini); campoRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
  const momentos = useMemo(() => done || rever ? melhoresMomentos(live, ticks) : [], [done, rever, live, ticks]);

  const verDestaques = (l: Destaque[]) => verMomentos(l.flatMap(m => momentoDe(m, live, ticks)));
  const verLance = (ev: number, ln: number) => { const k = ticks.findIndex(t => t.ev === ev && t.ln === ln) + 1; if (k > 0) verMomentos([{ ini: k, fim: k, texto: '', clock: 0, delta: 0, quarto: 0 }]); };

  // som: só com o jogo correndo na tela
  const correndoJogo = !atEnd && ticks.length > 0;
  useEffect(() => {
    if (!som || !correndoJogo) { pausarSom(); return; }
    ligarSom();
    const vis = () => document.hidden ? pausarSom() : ligarSom(), gesto = () => ligarSom();
    document.addEventListener('visibilitychange', vis); document.addEventListener('pointerdown', gesto, { once: true });
    return () => { document.removeEventListener('visibilitychange', vis); document.removeEventListener('pointerdown', gesto); pausarSom(); };
  }, [som, correndoJogo]);
  const chaveCena = `${idx}-${cena?.chave ?? ''}`;
  useEffect(() => {
    if (!som || atEnd) return;
    const l = cena?.lance, d = Math.min(1500, espera * 0.88) / 1000;
    if (l && ['kick', 'punt', 'fg', 'xp'].includes(l.t)) tocar('chute', d * 0.1);
    else if (l && espera >= 300) tocar('apito', d * 0.72);
    if (faixa && (faixa.grande || espera >= 300)) tocar(faixa.lado === 'casa' ? 'festa' : 'vaia', l ? d * 0.65 : 0);
  }, [chaveCena]); // eslint-disable-line react-hooks/exhaustive-deps
  const alternarSom = () => { const v = !som; setSom(v); if (v) ligarSom(); try { localStorage.setItem('tagm-som', v ? '1' : '0'); } catch { /* sem storage */ } };
  const proximoQuarto = () => {
    const i = ticks.findIndex((t, k) => k >= pos && (live[t.ev].kind === 'quarter' || live[t.ev].kind === 'end'));
    setPos(i < 0 ? ticks.length : i + 1);
  };
  const simularResto = () => {
    if (plan && !plan.auto && plan.modo !== 'assistir') dispatch({ type: 'LIVE_AUTO' });
    setPos(1e9);
  };

  const gameFlow = useMemo(() => live.slice(0, idx).filter(event => event.winProbCasa != null && event.momentumCasa != null), [live, idx]);
  useEffect(() => { const el = feedRef.current; if (el) el.scrollTop = el.scrollHeight; }, [pos, tab]);

  const liveStats = useMemo(() => {
    if (done && r?.rich) {
      const intsDe = (id: string) => r.rich.lines.reduce((a, l) => a + (l.teamId === id ? l.int ?? 0 : 0), 0);
      return {
        rush: { casa: r.rich.casa.rushYds, fora: r.rich.fora.rushYds },
        pass: { casa: r.rich.casa.passYds, fora: r.rich.fora.passYds },
        tos: { casa: r.rich.casa.tos, fora: r.rich.fora.tos },
        ints: { casa: intsDe(r.casaId), fora: intsDe(r.foraId) },
        quarta: { casa: r.rich.casa.fourthAtt - r.rich.casa.fourthConv, fora: r.rich.fora.fourthAtt - r.rich.fora.fourthConv },
        faltas: { casa: r.rich.casa.pens, fora: r.rich.fora.pens },
      };
    }
    const s = {
      rush: { casa: 0, fora: 0 } as Side2, pass: { casa: 0, fora: 0 } as Side2,
      tos: { casa: 0, fora: 0 } as Side2, ints: { casa: 0, fora: 0 } as Side2, quarta: { casa: 0, fora: 0 } as Side2, faltas: { casa: 0, fora: 0 } as Side2,
    };
    for (const e of live.slice(0, idx)) {
      if (e.kind === 'play') {
        const side = e.posse ?? 'casa';
        s.rush[side] += e.runYds ?? 0;
        s.pass[side] += e.passYds ?? 0;
        s.faltas[side] += e.penalties ?? 0;
      } else if (e.kind === 'turnover') {
        const loser = (e.posse ?? 'casa') === 'casa' ? 'fora' : 'casa';
        s.rush[loser] += e.runYds ?? 0;
        s.pass[loser] += e.passYds ?? 0;
        s.faltas[loser] += e.penalties ?? 0;
        if (e.naDescida) s.quarta[loser]++;
        else { s.tos[loser]++; if (e.lances?.some(l => l.t === 'int' && !l.jogada)) s.ints[loser]++; }
      }
    }
    return s;
  }, [live, idx, done, r]);

  const feed = useMemo(() => {
    const items: { t: string; tipo: LineTipo; nerves?: boolean; context?: string }[] = [];
    const parcial = linhasParciais ? live[idx] : null;
    for (const e of parcial ? [...live.slice(0, idx), parcial] : live.slice(0, idx)) {
      if (!e.texto) continue;
      if (e.kind === 'nerves') { items.push({ t: `⚡ ${e.texto}`, tipo: 'pen', nerves: true }); continue; }
      const yard = e.ballBefore ?? e.ball;
      const distance = e.toGoBefore != null ? (e.toGoBefore <= 0 ? 'goal' : String(e.toGoBefore)) : null;
      const field = yard == null ? null : yard === 50 ? 'meio de campo'
        : yard < 50 ? `linha ${yard} da própria equipe` : `linha ${100 - yard} do adversário`;
      const context = (e.kind === 'play' || e.kind === 'turnover') && e.downBefore != null
        ? `${e.downBefore}ª descida & ${distance ?? '?'}${field ? ` · ${field}` : ''}` : undefined;
      const linhas = e.texto.split('\n');
      for (const [lineIndex, line] of (e === parcial ? linhas.slice(0, linhasParciais) : linhas).entries()) {
        const tipo: LineTipo =
          e.kind === 'turnover' ? 'turn'
            : e.kind === 'qb' || e.kind === 'qbinj' ? 'inj'
              : e.kind === 'end' ? 'score'
                : e.kind === 'quarter' ? 'info'
                  : e.kind === 'play' ? (e.tipo ?? 'ok') : 'info';
        items.push({ t: line, tipo, context: lineIndex === 0 ? context : undefined });
      }
    }
    return items;
  }, [live, idx, linhasParciais]);

  if (!r && !liveMatch) {
    return (
      <Panel title="Sem partida">
        <p className="font-mono text-[13px] text-dim">Nenhuma partida recente para exibir.</p>
        <button className="btn mt-3" onClick={() => dispatch({ type: 'DISMISS_RESULT' })}>Voltar ao escritório</button>
      </Panel>
    );
  }

  const casa = teamById(g, r?.casaId ?? liveMatch!.casa);
  const fora = teamById(g, r?.foraId ?? liveMatch!.fora);
  const userCasa = casa.id === g.userTeam;
  const finalUser = userCasa ? cur.pc : cur.pf;
  const finalOpp = userCasa ? cur.pf : cur.pc;
  const partidaId = r?.matchId ?? liveMatch!.id;
  const jogo = g.matches.find(m => m.id === partidaId), selo = jogo && seloDoJogo(jogo);
  const fz = g.settings, tempo = r ? { nome: r.clima, icon: r.climaIcon } : climaDoJogo(jogo ?? { id: partidaId }, casa.sigla, mesDaRodada(fz.fase, fz.semana), fz.fase === 'PO' && fz.semana === 4);
  const noite = jogoNoturno(partidaId, tempo.nome, jogo);
  const quartos = (() => {
    const q: Side2[] = []; let n = 0, pc = 0, pf = 0;
    for (const e of live.slice(0, idx)) {
      if (e.kind === 'quarter') n = Math.max(0, (e.quarter ?? 1) - 1);
      if (e.kind === 'score') { (q[n] ??= { casa: 0, fora: 0 }); q[n].casa += (e.placarCasa ?? pc) - pc; q[n].fora += (e.placarFora ?? pf) - pf; pc = e.placarCasa ?? pc; pf = e.placarFora ?? pf; }
    }
    return Array.from({ length: Math.max(cur.quarter, q.length) }, (_, i) => q[i] ?? { casa: 0, fora: 0 });
  })();
  const graficos = <>
    <GameFlowChart casa={casa} fora={fora} events={gameFlow} />
    <FieldHeat events={live.slice(0, idx)} casa={casa} fora={fora} />
  </>;
  const bola = (lado: 'casa' | 'fora') => !done && noCampo.posse === lado && <span className="ml-2 inline-block h-[9px] w-[15px] rounded-[50%] border border-[#f3ead8]/70 align-middle" style={{ background: '#8a4b1f' }} role="img" aria-label="com a bola" />;
  const resultado = done ? (finalUser > finalOpp ? 'VITÓRIA' : finalUser < finalOpp ? 'DERROTA' : 'EMPATE') : null;
  const resColor = finalUser > finalOpp ? 'var(--color-grass)' : finalUser < finalOpp ? 'var(--color-blood)' : 'var(--color-gold)';

  return (
    <div className="space-y-4">
      <div className="panel overflow-hidden">
        <div className="flex h-1.5" aria-hidden><div className="flex-1" style={{ background: casa.cor }} /><div className="flex-1" style={{ background: fora.cor }} /></div>
        <div className="grid grid-cols-2 items-center gap-3 px-3 py-4 sm:grid-cols-[1fr_auto_1fr] sm:px-5">
          <div className="relative flex items-center gap-3">
            {cur.pc > 0 && !done && <span key={`bc${cur.pc}`} className="placar-brilho" style={{ background: `linear-gradient(90deg, ${casa.cor}, transparent)` }} />}
            <TeamCrest cor={casa.cor} cor2={casa.cor2} sigla={casa.sigla} conf={casa.conf} size={36} />
            <div className="leading-none">
              <div className="font-disp text-[20px] font-bold "><span className="hidden sm:inline">{casa.cidade}</span><span className="sm:hidden">{casa.sigla}</span>{bola('casa')}</div>
              <div className="hidden font-mono text-[11px] text-faint sm:block">{casa.nome}{userCasa ? ' · SEU TIME' : ''}</div>
            </div>
            <span key={`c${cur.pc}`} className="score-pop score-digit ml-2">{cur.pc}</span>
          </div>
          <div className="order-last col-span-2 text-center sm:order-none sm:col-span-1">
            <div className="flex items-center justify-center gap-2">
              {done
                ? <span className="tag border-line text-dim">ENCERRADO</span>
                : <><span className="live-dot inline-block h-2.5 w-2.5 rounded-full bg-blood" /><span className="font-disp text-[15px] font-bold text-blood">Ao vivo</span></>}
            </div>
            <div className="mt-1 font-disp text-[22px] font-bold text-goldhi">
              {done ? 'FINAL' : cur.quarter >= 5 ? 'PRORROGAÇÃO' : `${cur.quarter}º QUARTO`}
              <span className="ml-2 font-mono text-[16px] text-ink">{done ? '' : fmtClock(cur.clock, cur.quarter)}</span>
            </div>
            <div className="font-mono text-[11px] text-faint">
              {selo && <span className="text-ice">{selo.dica} · </span>}{tempo.nome} {tempo.icon}{noite ? ' à noite' : ''} · {r ? <>público {r.publico.toLocaleString('pt-BR')} ·{' '}</> : <>{plan?.modo === 'completo' ? 'Controle completo' : plan?.modo === 'criticos' ? 'Momentos críticos' : 'Ao vivo'} ·{' '}</>}
              <span className={crowdPressure(casa) >= 80 ? 'text-blood' : ''}>pressão {crowdPressure(casa)}/100</span>
            </div>
          </div>
          <div className="relative flex items-center justify-end gap-3">
            {cur.pf > 0 && !done && <span key={`bf${cur.pf}`} className="placar-brilho" style={{ background: `linear-gradient(270deg, ${fora.cor}, transparent)` }} />}
            <span key={`f${cur.pf}`} className="score-pop score-digit mr-2">{cur.pf}</span>
            <div className="text-right leading-none">
              <div className="font-disp text-[20px] font-bold "><span className="hidden sm:inline">{fora.cidade}</span><span className="sm:hidden">{fora.sigla}</span>{bola('fora')}</div>
              <div className="hidden font-mono text-[11px] text-faint sm:block">{fora.nome}{!userCasa ? ' · SEU TIME' : ''}</div>
            </div>
            <TeamCrest cor={fora.cor} cor2={fora.cor2} sigla={fora.sigla} conf={fora.conf} size={36} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line px-5 py-2 font-mono text-[11.5px] text-dim">
          {resultado && <span className="font-disp text-[16px] font-bold " style={{ color: resColor }}>{resultado}</span>}
          {done && r && [...Array(Math.max(r.box.quartos.casa.length, r.box.quartos.fora.length))].map((_, i) => (
            <span key={i} className="tabular-nums">{i < 4 ? `${i + 1}ºQ` : `OT${i - 3}`}: <b className="text-ink">{r.box.quartos.casa[i] ?? 0}</b>–<b className="text-ink">{r.box.quartos.fora[i] ?? 0}</b></span>
          ))}
          {!done && quartos.map((q, i) => (
            <span key={i} className="tabular-nums">{i < 4 ? `${i + 1}ºQ` : `OT${i - 3}`}: <b className="text-ink">{q.casa}</b>–<b className="text-ink">{q.fora}</b></span>
          ))}
          <div className="ml-auto flex gap-2">
            {!done && (
              <div className="flex flex-wrap gap-1">
                <button className="btn btn-sm btn-ghost" aria-pressed={som} onClick={alternarSom} data-som>{som ? 'Som ligado' : 'Som desligado'}</button>
                {SPEEDS.map((sp, i) => (
                  <button key={sp.label} className={`btn btn-sm ${speedIdx === i ? 'btn-gold' : 'btn-ghost'}`} aria-pressed={speedIdx === i} onClick={() => setSpeedIdx(i)}>{sp.label}</button>
                ))}
                {rever && <><span className="self-center px-1 text-[12.5px] text-dim" data-rever>Momento {rever.i + 1} de {rever.fila.length}</span><button className="btn btn-sm btn-gold" onClick={pararRever}>Voltar ao resultado</button></>}
                {!atEnd && !rever && <button className="btn btn-sm btn-ghost" onClick={proximoQuarto} title="Avança a narração até o fim do quarto (ou até a sua próxima decisão)">Próximo quarto ⏭</button>}
                {pending && !atEnd && <button className="btn btn-sm btn-ghost" onClick={() => setPos(1e9)}>Ir à decisão »</button>}
                {!rever && <button className="btn btn-sm btn-gold" onClick={simularResto} title={pending ? 'O coordenador chama o resto das jogadas' : 'Mostra o placar final'}>Simular o resto »</button>}
              </div>
            )}
            {done && plan && <button className="btn btn-sm btn-gold" onClick={() => dispatch({ type: 'LIVE_COMMIT' })}>Encerrar e ver o pós-jogo »</button>}
            {done && !plan && live.length > 0 && <button className="btn btn-sm btn-ghost" onClick={() => setPos(0)}>Rever jogo</button>}
            {done && !plan && r && g.digest?.momentos?.length && g.digest.placares.some(p => p.casa === r.casaId && p.fora === r.foraId && p.pc === r.placarCasa && p.pf === r.placarFora) && <button className="btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'SCREEN', screen: 'jornal' })}>Ver a rodada</button>}
            {done && !plan && <button className="btn btn-sm btn-gold" onClick={() => dispatch({ type: 'DISMISS_RESULT' })}>Voltar ao escritório »</button>}
          </div>
        </div>
      </div>

      {plan && <PlacarRodada g={g} plan={plan} clock={cur.clock} meu={rever && r ? { pc: r.placarCasa, pf: r.placarFora } : { pc: cur.pc, pf: cur.pf }} fim={done || !!rever} avisar={!rever} />}
      {pending && atEnd && (pending.tipo === 'play' || pending.tipo === 'def'
        ? <PlaybookPanel point={pending} team={userCasa ? casa : fora} onPick={call => dispatch({ type: 'LIVE_CALL', call })} onAuto={simularResto}
          ultimo={[...live.slice(0, idx)].reverse().find(e => (e.kind === 'play' || e.kind === 'turnover') && e.texto)?.texto} />
        : <DecisionPanel point={pending} team={userCasa ? casa : fora}
          onPick={call => dispatch({ type: 'LIVE_CALL', call })} onAuto={() => dispatch({ type: 'LIVE_AUTO' })} />)}
      <div ref={campoRef}><Campo fim={done ? (cur.pc > cur.pf ? 'casa' : cur.pf > cur.pc ? 'fora' : null) : undefined} neutro={!!jogo?.sede || (fz.fase === 'PO' && fz.semana === 4)} players={g.players} clima={tempo.nome} noite={noite} st={noCampo} lance={cena?.lance ?? null} chave={chaveCena} dur={Math.min(1500, espera * 0.88)} trilha={trilha} faixa={done ? null : faixa} casa={casa} fora={fora} narracao={done ? null : feed[feed.length - 1]?.t ?? null} /></div>
      {done && graficos}

      <div className="panel">
        <div className="flex overflow-x-auto border-b border-line">
          {([['narracao', 'Narração'], ...(momentos.length ? [['momentos', 'Melhores momentos']] : []), ['mapa', 'Mapa de lances'], ['stats', 'Estatísticas'], ['box', 'Box Score'], ...(r && !plan?.auto && (r.decisoes || r.lesoes.some(l => l.voltou)) ? [['decisoes', 'Suas decisões']] : []), ...(r?.playbook?.length ? [['playbook', 'Playbook']] : [])] as [typeof tab, string][]).map(([k, l]) => (
            <button key={k}
              className={`shrink-0 whitespace-nowrap border-b-2 px-3 py-2.5 sm:px-5 font-disp text-[15px] font-bold transition-colors ${tab === k ? 'border-gold text-goldhi' : 'border-transparent text-dim hover:text-ink'}`}
              onClick={() => setTab(k)}>{l}</button>
          ))}
        </div>

        {tab === 'narracao' && (
          <div ref={feedRef} className="max-h-[460px] overflow-y-auto px-4 py-3 font-mono text-[12.5px] leading-[1.75]">
            {feed.map((l, i) => <div key={i} className={`feed-line ${l.nerves ? NERVES_STYLE : LINE_STYLE[l.tipo]}`}>
              {l.context && <span className="mr-2 rounded border border-line2 px-1 py-0.5 text-[11.5px] text-faint">{l.context}</span>}{l.t}
            </div>)}
            {!done && !(pending && atEnd) && <div className="blink text-gold">▮ narrando…</div>}
            {pending && atEnd && <div className="font-semibold text-gold">⏸ Sua decisão: escolha a jogada acima.</div>}
          </div>
        )}
        {tab === 'momentos' && <MelhoresMomentos l={momentos} casa={casa} fora={fora} atual={rever?.fila[rever.i].ini} onVer={verMomentos} />}
        {tab === 'mapa' && r && <MapaDeLances live={r.live} linhas={r.rich.lines} casa={casa} fora={fora} meu={g.userTeam} onVer={done || rever ? verLance : undefined} />}
        {tab !== 'narracao' && tab !== 'momentos' && !r && (
          <p className="px-4 py-6 text-[13px] text-faint">As estatísticas completas aparecem ao fim da partida.</p>
        )}
        {tab === 'stats' && r && (
          <StatsView r={r} casa={casa} fora={fora} ls={liveStats} done={done} drives={live.slice(0, idx).filter(e => e.kind === 'drive_end' && e.driveData).map(e => ({ ...e.driveData!, teamId: e.posse ?? 'casa', clock: e.clock }))} />
        )}
        {tab === 'box' && r && (
          <BoxScoreView r={r} casa={casa} fora={fora} done={done || !!rever} onVer={verDestaques} />
        )}
        {tab === 'decisoes' && r && <RelatorioDecisoes r={r} userCasa={userCasa} />}
        {tab === 'playbook' && r?.playbook && <RelatorioPlaybook lances={r.playbook} />}
      </div>
      {!done && graficos}
    </div>
  );
}

/** Mapa de calor do campo: jardas por série ofensiva, pela zona onde a série começou. */
function FieldHeat({ events, casa, fora }: { events: LiveEvent[]; casa: Team; fora: Team }) {
  const plays = events.filter(e => e.kind === 'play' && e.ballBefore != null && e.offenseSide && (e.runYds != null || e.passYds != null));
  if (plays.length < 6) return null;
  const zonas = [[0, 20, 'Própria 0–20'], [20, 40, '20–40'], [40, 60, 'Meio-campo'], [60, 80, '40–20 rival'], [80, 101, 'Red zone']] as const;
  const lados = [['casa', casa.sigla], ['fora', fora.sigla]] as const;
  const cell = (r: number, c: number) => {
    const l = plays.filter(e => e.offenseSide === lados[r][0] && e.ballBefore! >= zonas[c][0] && e.ballBefore! < zonas[c][1]);
    const yds = l.map(e => (e.runYds ?? 0) + (e.passYds ?? 0));
    return { v: yds.length ? yds.reduce((a, b) => a + b, 0) / yds.length : 0, n: yds.length };
  };
  return (
    <section className="panel px-4 py-3" aria-label="Mapa de calor do campo">
      <div className="mb-2"><h2 className="font-disp text-[14px] font-bold text-dim">Onde cada ataque rendeu</h2>
        <p className="font-mono text-[11.5px] text-faint">Jardas médias por série, pela zona do campo onde ela começou (do ponto de vista de quem ataca)</p></div>
      <HeatStrip rows={lados.map(l => `Ataque ${l[1]}`)} cols={zonas.map(z => z[2])} cell={cell} fmt={v => `${v.toFixed(1)} jd`} legend={['Menos jardas', 'Mais jardas']} />
    </section>
  );
}

function GameFlowChart({ casa, fora, events }: { casa: Team; fora: Team; events: LiveEvent[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [hov, setHov] = useState<number | null>(null);
  const last = events[events.length - 1];
  const momentumCasa = last?.momentumCasa ?? 50;
  const winProbCasa = last?.winProbCasa ?? 50;
  const W = 820; const H = 190; const left = 108; const right = 12; const top = 12; const bottom = 24;
  const plotW = W - left - right; const plotH = H - top - bottom;
  const x = (i: number) => left + (events.length <= 1 ? plotW / 2 : (i / (events.length - 1)) * plotW);
  const y = (advantage: number) => top + ((100 - Math.max(-100, Math.min(100, advantage))) / 200) * plotH;
  const path = (key: 'momentumCasa' | 'winProbCasa') => events.map((event, i) => `${i ? 'L' : 'M'} ${x(i)} ${y((event[key] ?? 50) * 2 - 100)}`).join(' ');
  const ticks = [{ value: 100, label: `CASA · ${casa.sigla}` }, { value: 50, label: '50/50' }, { value: 0, label: `VISITANTE · ${fora.sigla}` }];
  const quarterMarkers = events.flatMap((event, i) => event.kind === 'quarter' ? [i] : []);
  const eventMarkers = events.flatMap((event, i) => ['score', 'turnover', 'drive_end'].includes(event.kind) ? [{ event, i }] : []);
  return <section className="panel px-4 py-3" aria-label="Evolução de momentum e probabilidade de vitória">
    <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
      <div><h2 className="font-disp text-[14px] font-bold text-dim">Ritmo da partida</h2>
        <p className="font-mono text-[11.5px] text-faint">Percentual do mandante ao longo das jogadas · acima de 50% favorece {casa.sigla}</p></div>
      <div className="flex gap-3 font-mono text-[11px] tabular-nums">
        <span className="text-goldhi">Momentum {casa.sigla} {momentumCasa}% · {fora.sigla} {100 - momentumCasa}%</span>
        <span className="text-ice">Vitória {casa.sigla} {winProbCasa}% · {fora.sigla} {100 - winProbCasa}%</span>
      </div>
    </div>
    <div className="relative overflow-x-auto" ref={boxRef} onPointerLeave={() => setHov(null)} onPointerMove={e => {
      const r = boxRef.current!.querySelector('svg')!.getBoundingClientRect();
      const sx = ((e.clientX - r.left) / r.width) * W;
      if (events.length < 2 || sx < left) { setHov(null); return; }
      setHov(Math.max(0, Math.min(events.length - 1, Math.round(((sx - left) / plotW) * (events.length - 1)))));
    }}>
      {hov != null && events[hov] && (() => {
        const ev = events[hov]; const r = boxRef.current?.querySelector('svg')?.getBoundingClientRect(); const xx = r ? (x(hov) / W) * r.width : 0; const dir = r && xx > r.width - 200;
        return <div className="chart-tip" style={{ top: 4, left: dir ? undefined : xx + 10, right: dir && r ? r.width - xx + 10 : undefined }}>
          <div className="mb-0.5 text-[11px] text-faint">{(() => { const q = ev.quarter ?? Math.min(5, Math.floor(ev.clock / 900) + 1); return q >= 5 ? 'Prorrogação' : `${q}º quarto · ${fmtClock(ev.clock, q)}`; })()}</div>
          <div><span className="k" style={{ background: 'var(--color-ice)' }} /><b>{ev.winProbCasa}%</b> <span className="text-dim">vitória {casa.sigla}</span></div>
          <div><span className="k" style={{ background: 'var(--color-goldhi)' }} /><b>{ev.momentumCasa}%</b> <span className="text-dim">momentum {casa.sigla}</span></div>
          <div className="mt-1 line-clamp-2 text-[11px] text-dim">{ev.texto.split('\n').pop()}</div>
        </div>;
      })()}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Momentum e probabilidade de vitória de ${casa.sigla} durante a partida`} className="block min-w-[520px] w-full">
        {hov != null && <line x1={x(hov)} x2={x(hov)} y1={top} y2={H - bottom} stroke="rgb(var(--ink-rgb) / .35)" />}
        {ticks.map(tick => { const yy = y(tick.value * 2 - 100); return <g key={tick.label}>
          <line x1={left} y1={yy} x2={W - right} y2={yy} stroke={tick.value === 50 ? 'rgb(var(--ink-rgb) / .32)' : 'rgb(var(--ink-rgb) / .10)'} strokeDasharray={tick.value === 50 ? '4 4' : undefined} />
          <text x={left - 8} y={yy + 4} textAnchor="end" fill={tick.value === 50 ? 'rgb(var(--ink-rgb) / .75)' : 'rgb(var(--ink-rgb) / .5)'} fontSize="10">{tick.label}</text>
        </g>; })}
        {quarterMarkers.map(i => <line key={`q${i}`} x1={x(i)} y1={top} x2={x(i)} y2={H - bottom} stroke="rgb(var(--ink-rgb) / .22)" strokeDasharray="3 5" />)}
        {events.length > 0 && <>
          <path d={path('momentumCasa')} fill="none" stroke="var(--color-goldhi)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          <path d={path('winProbCasa')} fill="none" stroke="var(--color-ice)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        </>}
        {eventMarkers.map(({ event, i }) => <circle key={`m${i}`} cx={x(i)} cy={y((event.winProbCasa ?? 50) * 2 - 100)} r="3.5" fill={event.kind === 'turnover' ? 'var(--color-blood)' : event.kind === 'score' ? 'var(--color-grass)' : 'var(--color-gold)'}>
          <title>{event.kind === 'score' ? 'Pontuação' : event.kind === 'turnover' ? (event.naDescida ? 'Parou na 4ª descida' : 'Turnover') : 'Fim de campanha'} · {event.texto}</title>
        </circle>)}
        <text x={left} y={H - 5} fill="rgb(var(--ink-rgb) / .55)" fontSize="10">Início</text>
        <text x={W - right} y={H - 5} textAnchor="end" fill="rgb(var(--ink-rgb) / .55)" fontSize="10">Fim</text>
      </svg>
    </div>
    <div className="mt-1 flex flex-wrap items-center gap-4 font-mono text-[11.5px] text-faint">
      <span><i className="mr-1 inline-block h-[2px] w-4 align-middle bg-goldhi" />Momentum · {casa.sigla} (%)</span>
      <span><i className="mr-1 inline-block h-[2px] w-4 align-middle bg-ice" />Probabilidade de vitória · {casa.sigla} (%)</span>
      <span className="ml-auto">Abaixo de 50% indica vantagem de {fora.sigla}</span>
    </div>
  </section>;
}

function StatsView({ r, casa, fora, ls, done, drives }: {
  r: NonNullable<GameState['lastResult']>; casa: Team; fora: Team;
  ls: { rush: Side2; pass: Side2; tos: Side2; ints: Side2; quarta: Side2; faltas: Side2 };
  done: boolean; drives: (NonNullable<LiveEvent['driveData']> & { teamId: 'casa' | 'fora'; clock: number })[];
}) {
  const total: Side2 = { casa: ls.rush.casa + ls.pass.casa, fora: ls.rush.fora + ls.pass.fora };
  return (
    <div className="max-h-[460px] overflow-y-auto">
      {done && <TeamComparison casa={casa} fora={fora} c={r.rich.casa} f={r.rich.fora} />}
      <div className="border-b border-line px-3.5 py-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-disp text-[13px] font-semibold text-faint">Campanhas concluídas</span>
          <span className="font-mono text-[11.5px] text-faint">{drives.length} drives</span>
        </div>
        {drives.length ? <div className="max-h-52 overflow-auto">
          <table className="tbl min-w-[980px]"><thead><tr><th>Equipe</th><th>Resultado</th><th className="num">Jogadas</th><th className="num">Duração</th><th className="num">1º downs</th><th className="num">3ª descida</th><th className="num">4ª descida</th><th className="num">Zona vermelha</th><th className="num">Corrida</th><th className="num">Passe</th><th className="num">Pontos</th></tr></thead>
            <tbody>{drives.map((d, i) => { const team = d.teamId === 'casa' ? casa : fora; return <tr key={`${i}-${d.clock}`}>
              <td><span className="inline-flex items-center gap-1.5"><TeamCrest cor={team.cor} cor2={team.cor2} sigla={team.sigla} conf={team.conf} size={14} />{team.sigla}</span></td>
              <td><b className={d.result === 'TD' ? 'text-grass' : d.result === 'Turnover' ? 'text-blood' : 'text-ink'}>{d.result}</b> · {d.startYard}→{d.endYard}</td>
              <td className="num">{d.plays}</td><td className="num">{Math.floor(d.seconds / 60)}:{String(d.seconds % 60).padStart(2, '0')}</td><td className="num">{d.firstDowns}</td>
              <td className="num">{d.thirdDownConv}/{d.thirdDownAtt}</td><td className="num">{d.fourthDownConv}/{d.fourthDownAtt}</td>
              <td className="num">{d.redZoneTd}/{d.redZoneAtt}</td><td className="num">{d.runYards} jd</td><td className="num">{d.passYards} jd</td><td className="num">{d.points}</td>
            </tr>; })}</tbody>
          </table>
        </div> : <p className="font-mono text-[11px] text-faint">O resumo aparece conforme cada campanha termina.</p>}
      </div>
      <div className="flex items-center gap-2 px-3.5 pt-2.5">
        <span className={`inline-block h-2 w-2 rounded-full ${done ? 'bg-faint' : 'bg-blood live-dot'}`} />
        <span className="font-mono text-[11.5px] text-faint">
          {done ? 'Números finais' : 'Acumulando ao vivo…'}
        </span>
      </div>
      <table className="tbl">
        <thead><tr><th>Equipe</th><th className="num"><TimeSigla t={casa} /></th><th className="num"><TimeSigla t={fora} /></th></tr></thead>
        <tbody>
          <tr><td>Jardas totais</td><td className="num">{total.casa}</td><td className="num">{total.fora}</td></tr>
          <tr><td>Corrida</td><td className="num">{ls.rush.casa}</td><td className="num">{ls.rush.fora}</td></tr>
          <tr><td>Passe</td><td className="num">{ls.pass.casa}</td><td className="num">{ls.pass.fora}</td></tr>
          <tr><td>Turnovers</td>{(['casa', 'fora'] as const).map(l => <td key={l} className="num">{ls.tos[l]}{ls.tos[l] > 0 && <span className="block text-[11px] text-faint">{perdas(ls.ints[l], ls.tos[l] - ls.ints[l])}</span>}</td>)}</tr>
          <tr><td>Paradas na 4ª descida</td><td className="num">{ls.quarta.casa}</td><td className="num">{ls.quarta.fora}</td></tr>
          <tr><td>Faltas</td><td className="num">{ls.faltas.casa}</td><td className="num">{ls.faltas.fora}</td></tr>
        </tbody>
      </table>
      <div className="border-t border-line px-3.5 py-2.5">
        <div className="mb-1.5 font-disp text-[13px] font-semibold text-faint">Destaques</div>
        {done ? r.box.leaders.map(l => (
          <div key={l.label} className="flex items-baseline gap-2 py-[3px] font-mono text-[11.5px]">
            <span className="w-[92px] shrink-0 text-faint">{l.label}</span>
            <span className="truncate text-ink">{l.casa}</span>
            <span className="ml-auto truncate pl-2 text-dim">{l.fora}</span>
          </div>
        )) : (
          <p className="py-2 font-mono text-[11.5px] text-faint">Os destaques individuais aparecem ao fim da partida.</p>
        )}
      </div>
      {done && (r.rich.story.mvp || r.rich.story.jogada) && <div className="grid gap-2 border-t border-line px-3.5 py-3 sm:grid-cols-2">
        {r.rich.story.mvp && <div className="border border-gold/30 bg-gold/5 p-2.5">
          <div className="font-disp text-[11px] font-bold text-goldhi">★ MVP · {r.rich.story.mvp.teamId.toUpperCase()}</div>
          <div className="mt-1 font-mono text-[11.5px] text-ink"><b>{r.rich.story.mvp.nome}</b> · {r.rich.story.mvp.linha}</div>
        </div>}
        {r.rich.story.jogada && <div className="border border-ice/30 bg-ice/5 p-2.5">
          <div className="font-disp text-[11px] font-bold text-ice">⚡ Jogada decisiva</div>
          <div className="mt-1 font-mono text-[11.5px] text-ink">{r.rich.story.jogada.texto}</div>
        </div>}
      </div>}
    </div>
  );
}

function TeamComparison({ casa, fora, c, f }: {
  casa: Team; fora: Team; c: NonNullable<GameState['lastResult']>['rich']['casa']; f: NonNullable<GameState['lastResult']>['rich']['fora'];
}) {
  const thirdC = c.thirdAtt ? `${c.thirdConv}/${c.thirdAtt}` : '0/0';
  const thirdF = f.thirdAtt ? `${f.thirdConv}/${f.thirdAtt}` : '0/0';
  const rzC = c.rzAtt ? `${c.rzTd}/${c.rzAtt}` : '0/0';
  const rzF = f.rzAtt ? `${f.rzTd}/${f.rzAtt}` : '0/0';
  const thirdPctC = c.thirdAtt ? c.thirdConv / c.thirdAtt : 0;
  const thirdPctF = f.thirdAtt ? f.thirdConv / f.thirdAtt : 0;
  const rzPctC = c.rzAtt ? c.rzTd / c.rzAtt : 0;
  const rzPctF = f.rzAtt ? f.rzTd / f.rzAtt : 0;
  return <div className="mx-3 mt-3 border border-line2 bg-panel2">
    <div className="flex items-center justify-between border-b border-line2 px-3 py-2">
      <span className="font-disp text-[12px] font-bold text-goldhi">Comparativo final</span>
      <span className="font-mono text-[11.5px] text-faint">Os mesmos números do fechamento Ao Vivo</span>
    </div>
    <div className="grid grid-cols-[1fr_auto_1fr] border-b border-line2 px-4 py-2 font-disp text-[12px] font-bold text-dim"><span className="text-right">{casa.sigla}</span><span className="px-4 text-faint">Equipe</span><span>{fora.sigla}</span></div>
    <StatRow label="Placar" casa={String(c.pts)} fora={String(f.pts)} winCasa={c.pts > f.pts} winFora={f.pts > c.pts} />
    <StatRow label="Jardas totais" casa={String(c.yds)} fora={String(f.yds)} winCasa={c.yds > f.yds} winFora={f.yds > c.yds} />
    <StatRow label="Corrida" casa={String(c.rushYds)} fora={String(f.rushYds)} winCasa={c.rushYds > f.rushYds} winFora={f.rushYds > c.rushYds} sub="jd" />
    <StatRow label="Passe" casa={String(c.passYds)} fora={String(f.passYds)} winCasa={c.passYds > f.passYds} winFora={f.passYds > c.passYds} sub="jd" />
    <StatRow label="1ºs Downs" casa={String(c.firstDowns)} fora={String(f.firstDowns)} winCasa={c.firstDowns > f.firstDowns} winFora={f.firstDowns > c.firstDowns} />
    <StatRow label="3ª Descida" casa={thirdC} fora={thirdF} winCasa={thirdPctC > thirdPctF} winFora={thirdPctF > thirdPctC} sub="conv" />
    <StatRow label="4ª Descida" casa={`${c.fourthConv ?? 0}/${c.fourthAtt ?? 0}`} fora={`${f.fourthConv ?? 0}/${f.fourthAtt ?? 0}`}
      winCasa={(c.fourthAtt ?? 0) ? (c.fourthConv ?? 0) / (c.fourthAtt ?? 1) > ((f.fourthAtt ?? 0) ? (f.fourthConv ?? 0) / f.fourthAtt! : 0) : false}
      winFora={(f.fourthAtt ?? 0) ? (f.fourthConv ?? 0) / f.fourthAtt! > ((c.fourthAtt ?? 0) ? (c.fourthConv ?? 0) / c.fourthAtt! : 0) : false} sub="conv" />
    <StatRow label="Zona Vermelha" casa={rzC} fora={rzF} winCasa={rzPctC > rzPctF} winFora={rzPctF > rzPctC} sub="TD" />
    <StatRow label="Turnovers" casa={String(c.tos)} fora={String(f.tos)} winCasa={c.tos < f.tos} winFora={f.tos < c.tos} />
    <StatRow label="Posse" casa={fmtPoss(c.possSecs)} fora={fmtPoss(f.possSecs)} winCasa={c.possSecs > f.possSecs} winFora={f.possSecs > c.possSecs} />
  </div>;
}

/** "2 INT, 1 fumble" */
const perdas = (ints: number, fum: number) => [ints ? `${ints} INT` : '', fum ? `${fum} fumble${fum > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ');

function fmtPoss(secs: number): string {
  const m = Math.floor(secs / 60); const s = Math.floor(secs % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function StatRow({ label, casa, fora, winCasa, winFora, sub }: {
  label: string; casa: string; fora: string;
  winCasa?: boolean; winFora?: boolean; sub?: string;
}) {
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-baseline gap-3 border-b border-line2/60 px-4 py-[7px] last:border-0">
      <span className={`text-right font-mono text-[14px] tabular-nums ${winCasa ? 'font-bold text-goldhi' : 'text-ink'}`}>{casa}</span>
      <span className="text-center">
        <span className="font-disp text-[12px] font-semibold text-dim">{label}</span>
        {sub && <span className="ml-1.5 font-mono text-[11px] text-faint">{sub}</span>}
      </span>
      <span className={`font-mono text-[14px] tabular-nums ${winFora ? 'font-bold text-goldhi' : 'text-ink'}`}>{fora}</span>
    </div>
  );
}

function BoxScoreView({ r, casa, fora, done, onVer }: {
  r: NonNullable<GameState['lastResult']>; casa: Team; fora: Team; done: boolean; onVer: (l: Destaque[]) => void;
}) {
  const { rich } = r, destaques = useMemo(() => destaquesDoBox(r.live), [r.live]);
  const rever = (l: Destaque[], nome: string) => l.length > 0 && <button className="btn btn-sm btn-ghost ml-2 !py-0" onClick={() => onVer(l)} aria-label={`Rever ${nome}`}>Rever {l.length} TD</button>;
  if (!done) {
    return (
      <div className="px-4 py-8 text-center font-mono text-[12.5px] text-faint">
        O box score completo é fechado ao término da partida.
      </div>
    );
  }

  const leader = (key: (l: PlayerLine) => number, tid: string): PlayerLine | null => {
    let best: PlayerLine | null = null; let bv = 0;
    for (const l of rich.lines) if (l.teamId === tid) {
      const v = key(l);
      if (v > bv) { bv = v; best = l; }
    }
    return best;
  };
  const qbL = (tid: string) => leader(l => l.att ?? 0, tid);
  const rushL = (tid: string) => leader(l => l.ry ?? 0, tid);
  const recL = (tid: string) => leader(l => l.recYds ?? 0, tid);
  const qbCasa = qbL(casa.id); const qbFora = qbL(fora.id);
  const rushCasa = rushL(casa.id); const rushFora = rushL(fora.id);
  const recCasa = recL(casa.id); const recFora = recL(fora.id);

  return (
    <div className="max-h-[520px] space-y-5 overflow-y-auto px-1 py-3">
      {destaques.length > 0 && <div className="px-3" data-destaques>
        <div className="mb-1 font-disp text-[13px] font-bold text-goldhi">Pontos e turnovers</div>
        <ul>{destaques.map(d => { const t = d.lado === 'casa' ? casa : fora; return (
          <li key={d.abre} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 border-t border-line2 py-1.5 text-[13px]">
            <span className="w-[72px] shrink-0 text-[12px] tabular-nums text-faint">{d.quarto >= 5 ? 'OT' : `${d.quarto}ºQ ${fmtClock(d.clock, d.quarto)}`}</span>
            <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={18} />
            <b className={`w-[92px] shrink-0 text-[12.5px] ${d.tipo === 'Interceptação' || d.tipo === 'Fumble' ? 'text-blood' : 'text-ink'}`}>{d.tipo}</b>
            <span className="min-w-[180px] flex-1 text-dim">{d.texto}</span>
            <b className="tabular-nums text-ink">{d.placar[0]} a {d.placar[1]}</b>
            <button className="btn btn-sm btn-ghost" onClick={() => onVer([d])} aria-label={`Rever: ${d.texto}`}>Rever</button>
          </li>); })}</ul>
      </div>}

      <div className="px-3 font-disp text-[13px] font-bold text-goldhi">Estatísticas individuais</div>

      <div className="grid gap-3 px-3 md:grid-cols-2">
        <div className="panel2 border border-line2 p-3">
          <div className="mb-2 font-disp text-[13px] font-bold text-goldhi">Passe</div>
          {[{ t: casa, l: qbCasa }, { t: fora, l: qbFora }].map(({ t, l }) => (
            <div key={t.id} className="flex items-baseline gap-2 py-[3px] font-mono text-[11.5px]">
              <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={13} />
              {l && (l.att ?? 0) > 0 ? (
                <span className="truncate text-ink">
                  <b>{l.nome}</b> {l.cmp}/{l.att}, {l.py} jd, {l.ptd} TD{(l.int ?? 0) ? `, ${l.int} INT` : ''}
                  <span className="ml-1.5 text-dim">· RTG <b className="text-goldhi">{l.rating}</b></span>
                  {rever(destaques.filter(d => d.tipo === 'Touchdown' && d.qb === l.id), `os touchdowns de ${l.nome}`)}
                </span>
              ) : <span className="text-faint">—</span>}
            </div>
          ))}
        </div>

        <div className="panel2 border border-line2 p-3">
          <div className="mb-2 font-disp text-[13px] font-bold text-goldhi">Corrida</div>
          {[{ t: casa, l: rushCasa }, { t: fora, l: rushFora }].map(({ t, l }) => (
            <div key={t.id} className="flex items-baseline gap-2 py-[3px] font-mono text-[11.5px]">
              <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={13} />
              {l && (l.ry ?? 0) > 0 ? (
                <span className="truncate text-ink">
                  <b>{l.nome}</b> {l.rAtt} att, {l.ry} jd{(l.rtd ?? 0) ? `, ${l.rtd} TD` : ''}
                  <span className="ml-1.5 text-dim">· longa <b className="text-goldhi">{l.longRush} jd</b></span>
                  {rever(destaques.filter(d => d.tipo === 'Touchdown' && d.q === l.id && !d.qb), `os touchdowns de ${l.nome}`)}
                </span>
              ) : <span className="text-faint">—</span>}
            </div>
          ))}
        </div>

        <div className="panel2 border border-line2 p-3">
          <div className="mb-2 font-disp text-[13px] font-bold text-goldhi">Recepção</div>
          {[{ t: casa, l: recCasa }, { t: fora, l: recFora }].map(({ t, l }) => (
            <div key={t.id} className="flex items-baseline gap-2 py-[3px] font-mono text-[11.5px]">
              <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={13} />
              {l && (l.recYds ?? 0) > 0 ? (
                <span className="truncate text-ink">
                  <b>{l.nome}</b> {l.rec} rec, {l.recYds} jd{(l.recTD ?? 0) ? `, ${l.recTD} TD` : ''}
                  <span className="ml-1.5 text-dim">· longa <b className="text-goldhi">{l.longRec} jd</b></span>
                  {rever(destaques.filter(d => d.tipo === 'Touchdown' && d.q === l.id && !!d.qb), `os touchdowns de ${l.nome}`)}
                </span>
              ) : <span className="text-faint">—</span>}
            </div>
          ))}
        </div>


      </div>

      <div className="panel2 mx-3 border border-line2 p-3">
        <div className="mb-2 font-disp text-[13px] font-bold text-goldhi">Defesa · todos os jogadores com produção</div>
        <div className="overflow-x-auto"><table className="tbl min-w-[760px]"><thead><tr><th>Equipe</th><th>Jogador</th><th>Pos.</th><th className="num">Tackles</th><th className="num">Sacks</th><th className="num">INT</th><th className="num">PD</th><th className="num">FF</th><th className="num">FR</th><th className="num">TD</th><th className="num">Safety</th></tr></thead>
          <tbody>{rich.lines.filter(l => (l.tackles ?? 0) + (l.sacks ?? 0) + (l.intDef ?? 0) + (l.passesDefended ?? 0) + (l.ff ?? 0) + (l.fumbleRec ?? 0) + (l.safeties ?? 0) > 0)
            .sort((a, b) => ((b.tackles ?? 0) + (b.sacks ?? 0) * 3 + (b.intDef ?? 0) * 3) - ((a.tackles ?? 0) + (a.sacks ?? 0) * 3 + (a.intDef ?? 0) * 3))
            .map(l => { const t = l.teamId === casa.id ? casa : fora; return <tr key={l.id}>
              <td><TimeSigla t={t} /></td><td className="font-semibold text-ink"><PlayerLink p={l} /></td><td><PosBadge pos={l.pos} /></td>
              <td className="num">{l.tackles ?? 0}</td><td className="num">{l.sacks ?? 0}</td><td className="num">{l.intDef ?? 0}</td><td className="num">{l.passesDefended ?? 0}</td><td className="num">{l.ff ?? 0}</td><td className="num">{l.fumbleRec ?? 0}</td><td className="num">{l.defTD ?? 0}</td><td className="num">{l.safeties ?? 0}</td>
            </tr>; })}</tbody>
        </table></div>
      </div>

      <div className="panel2 mx-3 border border-line2 p-3">
        <div className="mb-2 font-disp text-[13px] font-bold text-ice">Special Teams · desempenho individual</div>
        <div className="overflow-x-auto"><table className="tbl min-w-[640px]"><thead><tr><th>Equipe</th><th>Jogador</th><th>Pos.</th><th className="num">FG</th><th className="num">Punts</th><th className="num">Jd/Punt</th><th className="num">Ret. Kick</th><th className="num">Jd</th><th className="num">Ret. Punt</th><th className="num">Jd</th></tr></thead>
          <tbody>{rich.lines.filter(l => (l.fgT ?? 0) + (l.punts ?? 0) + (l.kickReturns ?? 0) + (l.puntReturns ?? 0) + (l.extraPointsAttempted ?? 0) > 0)
            .map(l => { const t = l.teamId === casa.id ? casa : fora; return <tr key={l.id}>
              <td><TimeSigla t={t} /></td><td className="font-semibold text-ink"><PlayerLink p={l} /></td><td><PosBadge pos={l.pos} /></td>
              <td className="num">{l.fgM ?? 0}/{l.fgT ?? 0}{(l.extraPointsAttempted ?? 0) > 0 ? ` · XP ${l.extraPointsMade ?? 0}/${l.extraPointsAttempted}` : ''}</td>
              <td className="num">{l.punts ?? 0}</td><td className="num">{l.punts ? Math.round((l.puntYds ?? 0) / l.punts) : '—'}</td>
              <td className="num">{l.kickReturns ?? 0}</td><td className="num">{l.kickReturnYds ?? 0}</td><td className="num">{l.puntReturns ?? 0}</td><td className="num">{l.puntReturnYds ?? 0}</td>
            </tr>; })}</tbody>
        </table></div>
      </div>

      <div className="grid gap-3 px-3 md:grid-cols-2">
        {rich.story.mvp && (
          <div className="panel2 border border-gold/50 bg-[rgba(36,87,214,0.05)] p-3">
            <div className="mb-1 flex items-center gap-2 font-disp text-[13px] font-bold text-goldhi">
              <span>★</span> MVP da Partida
            </div>
            <div className="flex items-center gap-2 font-mono text-[12px]">
              <PosBadge pos={rich.story.mvp.pos} />
              <span>
                <b className="text-[13px] text-goldhi">{rich.story.mvp.nome}</b>
                <span className="ml-1.5 text-faint">({rich.story.mvp.teamId.toUpperCase()})</span>
              </span>
            </div>
            <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-dim">{rich.story.mvp.linha}</p>
          </div>
        )}
        {rich.story.jogada && (
          <div className="panel2 border border-ice/40 bg-[rgba(11,122,153,0.04)] p-3">
            <div className="mb-1 flex items-center gap-2 font-disp text-[13px] font-bold text-ice">
              <span>⚡</span> Jogada do Jogo
            </div>
            <p className="font-mono text-[11.5px] leading-relaxed text-ink">{rich.story.jogada.texto}</p>
            <p className="mt-1 font-mono text-[11.5px] text-faint">{rich.story.jogada.teamId.toUpperCase()}</p>
          </div>
        )}
      </div>
    </div>
  );
}

const CALL_LABEL: Partial<Record<PlayCall, { t: string; d: string }>> = {
  go_run: { t: 'Correr para converter', d: 'Mais segura em distância curta.' },
  go_pass: { t: 'Passe para converter', d: 'Melhor quando faltam várias jardas.' },
  fg: { t: 'Field goal', d: '' },
  punt: { t: 'Punt', d: 'Devolve a bola longe da sua end zone.' },
  fake_punt: { t: 'Fake punt', d: 'Finge o chute e corre. Surpresa rara: se falhar, a bola fica com eles ali.' },
  onside: { t: 'Onside kick', d: 'Chute curto para tentar recuperar a bola. Dá certo cerca de 1 vez em 7.' },
  kick: { t: 'Kickoff normal', d: 'Chuta longe e confia na defesa para recuperar a bola.' },
  receber: { t: 'Receber', d: 'A bola é sua primeiro. Se os dois empatarem nas posses, a terceira também é sua.' },
  chutar: { t: 'Chutar', d: 'Defende primeiro e ataca sabendo exatamente do que precisa.' },
  dois: { t: 'Tentar 2 pontos', d: 'Dá certo quase metade das vezes (48%).' },
  um: { t: 'Extra point', d: 'Um ponto quase garantido.' },
  timeout: { t: 'Pedir tempo', d: 'O relógio para agora.' },
  guardar: { t: 'Deixar correr', d: 'Guarda o timeout para depois.' },
  mais_uma: { t: 'Mais uma jogada', d: 'Tenta chegar mais perto; o relógio pode acabar.' },
  desafiar: { t: 'Desafiar', d: 'Se a marcação cair, o lance muda. Se ficar, você perde um timeout.' },
  aceitar: { t: 'Aceitar a marcação', d: 'O jogo segue e o timeout fica com você.' },
  volta: { t: 'Voltar a campo', d: 'Joga no sacrifício, com pouca perda de rendimento.' },
  poupa: { t: 'Tirar do jogo', d: 'Entra o reserva e a lesão não piora.' },
  manter: { t: 'Manter o plano', d: 'Volta igual ao 1º tempo.' },
  ...Object.fromEntries(Object.entries(FOCOS).map(([k, f]) => [k, { t: f.label, d: f.desc }])),
  run: { t: 'Corrida', d: 'Gasta relógio, ganho curto e seguro.' },
  short: { t: 'Passe curto', d: 'Alto aproveitamento, poucas jardas.' },
  deep: { t: 'Passe longo', d: 'Busca a jogada grande; mais risco de interceptação.' },
  auto: { t: 'Deixar com o coordenador', d: 'Ele decide pelo plano de jogo.' },
};

/** Números do 1º tempo, lado a lado. */
function TabelaMeio({ meu, deles, sigla, rival }: { meu: MeioTempo; deles: MeioTempo; sigla: string; rival: Tendencias }) {
  const L: [string, keyof MeioTempo][] = [['Jardas no passe', 'passe'], ['Jardas na corrida', 'corrida'], ['Sacks sofridos', 'sacksSofridos'], ['Perdas de posse', 'tos']];
  return (
    <div className="mt-3 grid gap-4 md:grid-cols-2">
    <table className="tbl" data-meio>
      <thead><tr><th>1º tempo</th><th className="num">{sigla}</th><th className="num">Adversário</th></tr></thead>
      <tbody>{L.map(([l, k]) => <tr key={k}><td>{l}</td><td className="num">{meu[k]}</td><td className="num">{deles[k]}</td></tr>)}</tbody>
    </table>
    <div data-tendencias>
      <table className="tbl">
        <thead><tr><th>Ataque deles</th><th className="num">Corrida</th><th className="num">Passe</th><th className="num">Jardas/lance</th></tr></thead>
        <tbody>{rival.downs.map(d => { const n = d.corridas + d.passes, c = n ? Math.round(d.corridas / n * 100) : 0; return (
          <tr key={d.nome}><td>{d.nome}</td><td className={`num ${n >= 4 && c >= 60 ? 'font-bold text-blood' : ''}`}>{n ? `${c}%` : '–'}</td><td className={`num ${n >= 4 && c <= 25 ? 'font-bold text-blood' : ''}`}>{n ? `${100 - c}%` : '–'}</td><td className="num">{n ? String(d.yds).replace('.', ',') : '–'}</td></tr>); })}</tbody>
      </table>
      <p className="mt-2 text-[12.5px] text-dim">
        {rival.alvo && <>Alvo preferido: <b className="text-ink">{rival.alvo.nome}</b>, {rival.alvo.n} {rival.alvo.n === 1 ? 'recepção' : 'recepções'} para {rival.alvo.yds} jd. </>}
        {rival.corredor && <>Mais corre: <b className="text-ink">{rival.corredor.nome}</b>, {rival.corredor.n} {rival.corredor.n === 1 ? 'vez' : 'vezes'} para {rival.corredor.yds} jd. </>}
        {rival.jogadas.length > 0 && <>Repetem: {rival.jogadas.map(j => `${offPlay(j.id)?.nome ?? j.id} (${j.n})`).join(', ')}.</>}
      </p>
    </div>
    </div>
  );
}

/** Pós-jogo: o que cada chamada sua fez com a chance de vitória e no que deu o ajuste do intervalo. */
function RelatorioDecisoes({ r, userCasa }: { r: GameResult; userCasa: boolean }) {
  const d = r.decisoes, i = r.intervalo, lado = userCasa ? 'casa' : 'fora', rival = userCasa ? 'fora' : 'casa';
  const quando = (c: number) => { if (c >= 3600) return 'Prorrogação'; const x = 900 - (c % 900); return `${Math.floor(c / 900) + 1}º quarto, ${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`; };
  const situ = (x: DecisaoFeita) => x.tipo === 'dois' ? 'Depois do touchdown' : x.tipo === 'onside' ? 'Kickoff' : x.tipo === 'desafio' ? 'Marcação duvidosa'
    : `${x.down}ª e ${x.ball + x.toGo >= 100 ? 'goal' : x.toGo} ${x.ball >= 50 ? `na linha de ${100 - x.ball} do adversário` : `na sua linha de ${x.ball}`}`;
  const chamada = (x: DecisaoFeita) => x.call === 'fg' ? `Field goal de ${x.fgDist} jardas` : CALL_LABEL[x.call]?.t ?? offPlay(x.call)?.nome ?? defPlay(x.call)?.nome ?? x.call;
  const lista = (t: string, l: DecisaoFeita[], cor: string, vazio: string) => (
    <div className="min-w-0">
      <h4 className="mb-1 text-[13px] font-semibold text-dim">{t}</h4>
      {!l.length ? <p className="text-[13px] text-faint">{vazio}</p> : <ul className="divide-y divide-line2">{l.map((x, k) => (
        <li key={k} className="flex gap-3 py-2 text-[13px]">
          <b className="w-10 shrink-0 text-right font-mono" style={{ color: cor }}>{x.delta > 0 ? '+' : '−'}{Math.abs(x.delta)}</b>
          <span className="min-w-0"><b className="text-ink">{chamada(x)}</b> <span className="text-dim">{situ(x)}. {quando(x.clock)}, {x.meu}–{x.deles}</span>
            {x.lance && <span className="mt-0.5 block text-[12px] text-faint">{x.lance}</span>}</span>
        </li>))}</ul>}
    </div>
  );
  const aj = i?.ajuste[lado], m = i?.[lado], o = i?.[rival], fim = r.rich[lado], fimR = r.rich[rival];
  const NUM: Record<FocoPlano, () => [string, number, number]> = {
    parar_corrida: () => ['Corrida deles', o!.corrida, fimR.rushYds - o!.corrida], parar_passe: () => ['Passe deles', o!.passe, fimR.passYds - o!.passe],
    pressao: () => ['Passe deles', o!.passe, fimR.passYds - o!.passe], impor_corrida: () => ['Sua corrida', m!.corrida, fim.rushYds - m!.corrida],
    atacar_alto: () => ['Seu passe', m!.passe, fim.passYds - m!.passe], proteger_qb: () => ['Seu passe', m!.passe, fim.passYds - m!.passe],
  };
  const n = aj?.foco ? NUM[aj.foco]() : null;
  return (
    <div className="space-y-4 px-4 py-3" data-decisoes>
      {d && <p className="text-[13px] text-dim">Você tomou {d.n} {d.n === 1 ? 'decisão medida' : 'decisões medidas'}. Os números são pontos percentuais na chance de vitória, do momento da chamada até o lance seguinte. Saldo: <b className={d.soma >= 0 ? 'text-grass' : 'text-blood'}>{d.soma > 0 ? '+' : d.soma < 0 ? '−' : ''}{Math.abs(d.soma)}</b>.</p>}
      {d && <div className="grid gap-4 md:grid-cols-2">
        {lista('Ajudaram', d.boas, 'var(--color-grass)', 'Nenhuma chamada mudou o jogo a seu favor.')}
        {lista('Custaram', d.ruins, 'var(--color-blood)', 'Nenhuma chamada pesou contra você.')}
      </div>}
      {aj && <div><h4 className="mb-1 text-[13px] font-semibold text-dim">Ajuste do intervalo</h4>
        <p className="text-[13px] text-ink">{n ? `${FOCOS[aj.foco!].label}. ${n[0]}: ${n[1]} jardas no 1º tempo, ${n[2]} depois do intervalo. ${aj.certo ? 'A leitura foi boa: o ajuste rendeu mais.' : 'O problema do jogo era outro, e o ajuste rendeu pouco.'}` : 'Você manteve o plano.'}</p></div>}
      {r.lesoes.some(l => l.voltou) && <div><h4 className="mb-1 text-[13px] font-semibold text-dim">Voltaram machucados</h4>
        {r.lesoes.filter(l => l.voltou).map(l => <p key={l.playerId} className="text-[13px] text-ink">{l.nome} ({l.pos}): {l.voltou === 'agravou' ? <span className="text-blood">agravou a lesão, fora por {l.semanas} semanas.</span> : <span className="text-grass">aguentou sem piorar, fora por {l.semanas} {l.semanas === 1 ? 'semana' : 'semanas'}.</span>}</p>)}</div>}
      <DecisoesTemporada titulo />
    </div>
  );
}

function DecisionPanel({ point, team, onPick, onAuto }: { point: DecisionPoint; team: Team; onPick: (c: PlayCall) => void; onAuto: () => void }) {
  const { st, dispatch } = useGame(), pergunta = perguntaDe(point.tipo);
  const q = point.clock >= 3600 ? 'Prorrogação' : `${Math.floor(point.clock / 900) + 1}º quarto`;
  const rest = point.clock >= 3600 ? null : 900 - (point.clock % 900);
  const relogio = rest == null ? '' : `${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')}`;
  const spot = point.ball >= 50 ? `na linha de ${100 - point.ball} do adversário` : `na sua linha de ${point.ball}`;
  const meu = point.meu + (point.tipo === 'dois' ? 6 : 0);   // o touchdown acabou de sair
  const placar = meu > point.deles ? `vencendo por ${meu - point.deles}` : meu < point.deles ? `perdendo por ${point.deles - meu}` : 'empatado';
  const TITULO: Partial<Record<DecisionPoint['tipo'], string>> = { '4th': '4ª descida: sua chamada', onside: 'Kickoff: tentar o onside?', sorteio: 'Você venceu o sorteio da prorrogação', dois: 'Touchdown! 1 ou 2 pontos?', timeout: 'Relógio correndo: pedir tempo?', ultimo: 'Últimos segundos: chutar agora?', intervalo: 'Intervalo: qual é o ajuste?', desafio: 'Marcação duvidosa: desafiar?', lesao: 'Titular machucado: volta a campo?' };
  const lance = `${point.down}ª descida e ${point.ball + point.toGo >= 100 ? 'goal' : point.toGo}`;
  const dif = meu - point.deles;
  const texto: Partial<Record<DecisionPoint['tipo'], string>> = {
    sorteio: 'Cada time tem uma posse garantida, mesmo que o primeiro marque. Depois disso, quem pontuar vence.',
    dois: dif === -1 ? 'O extra point empata. Os 2 pontos passam você à frente; se falhar, continua 1 atrás.' : dif === -2 ? 'Só os 2 pontos empatam.' : `Com o extra point, a diferença fica em ${Math.abs(dif + 1)}; com 2 pontos, em ${Math.abs(dif + 2)}.`,
    timeout: `${point.comBola ? `Sua bola, ${lance} ${point.ball >= 50 ? `na linha de ${100 - point.ball} do adversário` : `na sua linha de ${point.ball}`}` : `Bola deles, ${lance}`}. Faltam ${point.resta} segundos e você tem ${point.tempos} tempo${point.tempos === 1 ? '' : 's'}.`,
    ultimo: `${lance}, a ${point.fgDist} jardas do field goal que ${point.clock < 1800 ? 'fecha o 1º tempo' : dif === -3 ? 'empata' : 'vence'}. Faltam ${point.resta} segundos e você tem ${point.tempos} tempo${point.tempos === 1 ? '' : 's'}.`,
    desafio: `${(point.lance ?? '').replace(/^./, c => c.toUpperCase())}. ${point.replay ?? ''} Você tem ${point.tempos} tempo${point.tempos === 1 ? '' : 's'}.`,
    lesao: point.machucado && `${point.machucado.nome} (${point.machucado.pos}, OVR ${point.machucado.ovr}): ${point.machucado.tipo.toLowerCase()}, fora por ${point.machucado.semanas} semana${point.machucado.semanas === 1 ? '' : 's'} depois do jogo. Se voltar agora, há ${point.machucado.risco}% de risco de a lesão piorar em 2 a 5 semanas. ${point.machucado.reserva ? `O reserva é ${point.machucado.reserva.nome} (OVR ${point.machucado.reserva.ovr}).` : 'Não há reserva na posição.'}`,
    intervalo: `O ajuste vale para o 2º tempo e rende mais quando ataca o que aconteceu no 1º. O coordenador sugere ${point.meio ? FOCOS[point.meio.sugere].label.replace(/^./, c => c.toLowerCase()) : 'manter'}.`,
  };
  const goal = point.ball + point.toGo >= 100;
  return (
    <section className="panel border-gold p-4" aria-live="polite" aria-label="Decisão de jogada">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-hand text-[26px] leading-none">{TITULO[point.tipo] ?? 'Dois minutos finais: sua chamada'}</h2>
        <span className="text-[13px] text-dim">{q} {relogio} · {team.sigla} {meu}–{point.deles}, {placar}</span>
      </div>
      <p className="mt-1 text-[14px] text-ink">{texto[point.tipo] ?? (point.tipo === 'onside' ? `Você marcou e segue ${placar}. Recuperar o chute curto dá mais uma posse; falhar entrega a bola no seu campo.` : `${point.down}ª descida e ${goal ? 'goal' : point.toGo} ${spot}.`)}</p>
      {point.meio && <TabelaMeio meu={point.meio.meu} deles={point.meio.deles} sigla={team.sigla} rival={point.meio.rival} />}
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {point.options.map(c => (
          <button key={c} className={`btn flex-col items-start text-left ${c === 'auto' ? 'btn-ghost' : ''}`} onClick={() => onPick(c)}>
            <b className="text-[14px]">{c === 'fg' ? `Field goal de ${point.fgDist} jardas` : CALL_LABEL[c]?.t ?? c}</b>
            <span className="text-[11.5px] font-normal text-dim">{c === 'fg' ? (point.fgDist >= 50 ? 'Chute longo: chance bem menor.' : 'Três pontos prováveis.') : CALL_LABEL[c]?.d}</span>
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn btn-ghost btn-sm" onClick={onAuto}>Simular o resto da partida</button>
        {pergunta && (st.live?.modo === 'criticos' || st.live?.modo === 'completo') && !mudosDe(st.mudos, st.live.modo).includes(pergunta) && <button className="btn btn-ghost btn-sm" title="Vale a partir da próxima partida. Dá para religar em Perguntas, ao lado do modo de jogo." onClick={() => dispatch({ type: 'PERGUNTA', pergunta, ligar: false })}>Não perguntar isso nos próximos jogos</button>}
      </div>
    </section>
  );
}

/* ---------- controle completo: playbook de ataque e defesa ---------- */

/** Pós-jogo: como se saiu cada jogada chamada e cada cobertura escolhida. */
function RelatorioPlaybook({ lances }: { lances: PlaybookLance[] }) {
  const tabela = (lado: 'atq' | 'def') => {
    const m = new Map<string, { n: number; yds: number; sucesso: number; td: number; to: number; ens: boolean }>();
    for (const l of lances.filter(x => x.lado === lado)) {
      const k = lado === 'atq' ? l.off : l.def;
      const e = m.get(k) ?? { n: 0, yds: 0, sucesso: 0, td: 0, to: 0, ens: false };
      e.n++; e.yds += l.yds; e.td += l.td ? 1 : 0; e.to += l.to ? 1 : 0; e.ens ||= !!l.ensaiada;
      // sucesso: 4+ jardas ou TD sem turnover (para a defesa, o contrário)
      const bom = !l.to && (l.td || l.yds >= 4);
      e.sucesso += (lado === 'atq' ? bom : !bom) ? 1 : 0;
      m.set(k, e);
    }
    return [...m.entries()].sort((a, b) => b[1].n - a[1].n);
  };
  const nome = (id: string) => offPlay(id)?.nome ?? defPlay(id)?.nome ?? id;
  const bloco = (lado: 'atq' | 'def') => {
    const rows = tabela(lado);
    if (!rows.length) return null;
    return (
      <div>
        <h4 className="mb-1 text-[13px] font-semibold text-dim">{lado === 'atq' ? 'Suas jogadas de ataque' : 'Suas coberturas na defesa'}</h4>
        <table className="tbl">
          <thead><tr><th>{lado === 'atq' ? 'Jogada' : 'Cobertura'}</th><th className="num">Vezes</th><th className="num">Jardas/lance</th><th className="num">{lado === 'atq' ? 'Sucesso' : 'Paradas'}</th><th className="num">TD</th><th className="num">{lado === 'atq' ? 'Perdas' : 'Roubos'}</th></tr></thead>
          <tbody>{rows.map(([k, e]) => {
            const pct = Math.round((e.sucesso / e.n) * 100);
            return (
              <tr key={k}>
                <td>{e.ens ? '⭐ ' : ''}{nome(k)}</td>
                <td className="num">{e.n}</td>
                <td className="num">{(e.yds / e.n).toFixed(1)}</td>
                <td className="num" style={{ color: pct >= 55 ? 'var(--color-grass)' : pct < 40 ? 'var(--color-blood)' : undefined }}>{pct}%</td>
                <td className="num">{e.td}</td><td className="num">{e.to}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
    );
  };
  // o que a IA mais usou contra o seu ataque
  const contra = new Map<string, number>();
  for (const l of lances.filter(x => x.lado === 'atq')) contra.set(l.def, (contra.get(l.def) ?? 0) + 1);
  const topContra = [...contra.entries()].sort((a, b) => b[1] - a[1])[0];
  return (
    <div className="space-y-4 px-4 py-3">
      {topContra && <p className="text-[13px] text-dim">A defesa deles respondeu ao seu ataque principalmente com <b className="text-ink">{nome(topContra[0])}</b> ({topContra[1]} vezes). Sucesso = 4+ jardas ou TD sem perder a bola.</p>}
      {bloco('atq')}
      {bloco('def')}
    </div>
  );
}

const DEF_X: [number, number][] = [[38, 36], [46, 36], [54, 36], [62, 36], [34, 30], [50, 28], [66, 30], [12, 32], [88, 32], [36, 14], [64, 14]];

function DiagramaAtaque({ p }: { p: OffPlay }) {
  const mid = `seta-${p.id}`;
  return (
    <svg viewBox="0 0 100 60" className="block h-[74px] w-full rounded bg-panel2" aria-hidden>
      <defs><marker id={mid} viewBox="0 0 6 6" refX="5" refY="3" markerWidth="4" markerHeight="4" orient="auto"><path d="M0,0 L6,3 L0,6 z" fill="var(--color-gold)" /></marker></defs>
      <line x1="0" y1="40" x2="100" y2="40" stroke="rgb(var(--ink-rgb) / .25)" strokeDasharray="2 2" strokeWidth="0.6" />
      {p.rotas.map((r, i) => <polyline key={i} points={r.map(([x, y]) => `${x},${y}`).join(' ')} fill="none" stroke="var(--color-gold)" strokeWidth="1.4" markerEnd={`url(#${mid})`} />)}
      {p.jogadores.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.1" fill="none" stroke="var(--color-ink)" strokeWidth="0.9" />)}
    </svg>
  );
}

function DiagramaDefesa({ d }: { d: DefPlay }) {
  const mid = `seta-${d.id}`;
  return (
    <svg viewBox="0 0 100 60" className="block h-[74px] w-full rounded bg-panel2" aria-hidden>
      <defs><marker id={mid} viewBox="0 0 6 6" refX="5" refY="3" markerWidth="4" markerHeight="4" orient="auto"><path d="M0,0 L6,3 L0,6 z" fill="var(--color-blood)" /></marker></defs>
      {d.zonas.map((z, i) => <rect key={i} x={z.x} y={z.y} width={z.w} height={z.h} rx="3" fill="rgba(36,87,214,0.14)" stroke="rgba(36,87,214,0.5)" strokeWidth="0.6" />)}
      <line x1="0" y1="40" x2="100" y2="40" stroke="rgb(var(--ink-rgb) / .25)" strokeDasharray="2 2" strokeWidth="0.6" />
      {(d.blitz ?? []).map(([x, y], i) => <line key={i} x1={x} y1={y} x2={x + (50 - x) * 0.35} y2={46} stroke="var(--color-blood)" strokeWidth="1.3" markerEnd={`url(#${mid})`} />)}
      {DEF_X.map(([x, y], i) => <text key={i} x={x} y={y + 1.6} textAnchor="middle" fontSize="5" fontWeight="700" fill="var(--color-blood)">×</text>)}
      {[[38, 42], [44, 42], [50, 42], [56, 42], [62, 42], [50, 47]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2" fill="none" stroke="rgb(var(--ink-rgb) / .35)" strokeWidth="0.8" />)}
    </svg>
  );
}

/** Sugestão do coordenador para a situação (só uma dica: o jogador decide). */
function sugestao(point: DecisionPoint): string {
  const { toGo, ball, clock, meu, deles } = point;
  if (point.tipo === 'def') {
    if (toGo <= 2) return 'run_stop';
    if (clock >= 3300 && meu - deles >= 9) return 'prevent';
    if (toGo >= 8) return 'cover2';
    return 'cover3';
  }
  if (toGo <= 1) return 'qb_sneak';
  if (toGo <= 2 || ball <= 5) return 'hb_dive';
  if (ball >= 90) return 'slants';
  if (point.down === 1) return ball <= 20 ? 'hb_toss' : 'pa_boot';
  if (toGo >= 10) return 'four_verts';
  return toGo >= 6 ? 'curl_flat' : 'slants';
}

function PlaybookPanel({ point, team, onPick, onAuto, ultimo }: { point: DecisionPoint; team: Team; onPick: (c: PlayCall) => void; onAuto: () => void; ultimo?: string }) {
  const ensaiadas = team.ensaiadas ?? [];
  const ataque = point.tipo === 'play';
  const q = point.clock >= 3600 ? 'Prorrogação' : `${Math.floor(point.clock / 900) + 1}º quarto`;
  const rest = point.clock >= 3600 ? null : 900 - (point.clock % 900);
  const relogio = rest == null ? '' : `${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')}`;
  const goal = point.ball + point.toGo >= 100;
  const spot = ataque
    ? (point.ball >= 50 ? `na linha de ${100 - point.ball} do adversário` : `na sua linha de ${point.ball}`)
    : (point.ball >= 50 ? `na sua linha de ${100 - point.ball}` : `na linha de ${point.ball} deles`);
  const sug = sugestao(point);
  const jogadas = ataque ? OFF_PLAYS : DEF_PLAYS;
  // atalhos 1–7 para chamar rápido
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const n = Number(e.key);
      if (n >= 1 && n <= jogadas.length) { e.preventDefault(); onPick(jogadas[n - 1].id); }
      if (e.key === '0') { e.preventDefault(); onPick('auto'); }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [jogadas, onPick]);
  return (
    <section className={`panel p-4 ${ataque ? 'border-gold' : 'border-blood/60'}`} aria-live="polite" aria-label={ataque ? 'Escolha a jogada de ataque' : 'Escolha a defesa'}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-hand text-[24px] leading-none">{ataque ? `Ataque do ${team.sigla}: escolha a jogada` : `Defesa do ${team.sigla}: escolha a cobertura`}</h2>
        <span className="text-[13px] text-dim">{q} {relogio} · {team.sigla} {point.meu}–{point.deles}</span>
      </div>
      <p className="mt-1 text-[14px] text-ink">{point.down}ª descida e {goal ? 'goal' : point.toGo} {spot}.</p>
      {ultimo && <div className="mt-2 rounded border-l-2 border-line bg-panel2 px-3 py-1.5 font-mono text-[11.5px] leading-relaxed text-dim">
        <span className="text-faint">Último lance · </span>{ultimo.split('\n').slice(-2).join(' · ')}
      </div>}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-8">
        {ataque
          ? OFF_PLAYS.map((p, i) => (
            <button key={p.id} className={`group flex flex-col gap-1 rounded-md border p-1.5 text-left transition-colors hover:border-gold ${p.id === sug ? 'border-gold/70' : 'border-line2'}`} onClick={() => onPick(p.id)} title={p.desc}>
              <DiagramaAtaque p={p} />
              <span className="flex items-baseline justify-between gap-1"><b className="text-[13px] leading-tight">{p.nome}</b><span className="text-[10.5px] text-faint">{i + 1}</span></span>
              <span className="text-[11px] leading-tight text-dim">{p.formacao} · {p.tipo === 'run' ? 'corrida' : p.passe === 'deep' ? 'passe longo' : p.passe === 'short' ? 'passe curto' : 'passe médio'}</span>
              {ensaiadas.includes(p.id) && <span className="text-[10.5px] font-semibold text-ink">⭐ ensaiada na semana</span>}
              {p.id === sug && <span className="text-[10.5px] font-semibold text-goldhi">sugestão do coordenador</span>}
            </button>
          ))
          : DEF_PLAYS.map((d, i) => (
            <button key={d.id} className={`group flex flex-col gap-1 rounded-md border p-1.5 text-left transition-colors hover:border-blood ${d.id === sug ? 'border-blood/70' : 'border-line2'}`} onClick={() => onPick(d.id)} title={d.desc}>
              <DiagramaDefesa d={d} />
              <span className="flex items-baseline justify-between gap-1"><b className="text-[13px] leading-tight">{d.nome}</b><span className="text-[10.5px] text-faint">{i + 1}</span></span>
              <span className="text-[11px] leading-tight text-dim">{d.formacao}</span>
              {d.id === sug && <span className="text-[10.5px] font-semibold text-blood">sugestão do coordenador</span>}
            </button>
          ))}
      </div>
      <p className="mt-2 text-[12px] text-dim">{(ataque ? OFF_PLAYS : DEF_PLAYS).find(p => p.id === sug)?.desc} Passe o mouse sobre uma jogada para ver como ela funciona. A defesa da IA se adapta às jogadas que você repete.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button className="btn btn-ghost btn-sm" onClick={() => onPick('auto')}>Coordenador chama este lance (0)</button>
        <button className="btn btn-ghost btn-sm" onClick={onAuto}>Simular o resto da partida</button>
      </div>
    </section>
  );
}
