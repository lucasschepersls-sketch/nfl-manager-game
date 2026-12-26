import { useEffect, useRef } from 'react';
import { useGame } from '../state/store';
import { POS_STATS } from '../game/data';
import type { Aposentado } from '../game/lideresFranquia';
import type { GameState } from '../game/types';
import { LineChart, SERIES } from './charts';
import { Insignias } from './Patches';
import { PosBadge, TimeSigla } from './ui';

/** Cartão resumido de quem já se aposentou: carreira, times, pico, prêmios e temporada a temporada. */
export function RetiredCard({ g, id, a }: { g: GameState; id: string; a: Aposentado }) {
  const { dispatch } = useGame();
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') dispatch({ type: 'CLOSE_CARD' }); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch]);
  const sigla = (t: string) => g.teams.find(x => x.id === t)?.sigla ?? t.toUpperCase();
  const times = [...new Set(a.hist.map(h => h[1]))];
  const ultimo = g.teams.find(t => t.id === a.hist[a.hist.length - 1]?.[1]);
  const hof = g.hallOfFame.find(h => h.playerId === id);
  const lendas = (g.lendas ?? []).filter(l => l.playerId === id);
  const cols = POS_STATS[a.pos].map((k, i) => ({ ...k, i })).filter((k, i, arr) => k.k !== 'jogos' && arr.findIndex(x => x.k === k.k) === i);
  const de = a.hist[0]?.[0], ate = a.hist[a.hist.length - 1]?.[0];
  return (
    <div className="card-backdrop fixed inset-0 z-[60] flex items-center justify-center p-3" onClick={() => dispatch({ type: 'CLOSE_CARD' })}>
      <div role="dialog" aria-modal="true" aria-labelledby="rc-name" className="player-card relative flex max-h-[min(700px,calc(100dvh-24px))] w-full max-w-[720px] flex-col overflow-hidden rounded-xl border border-line bg-panel" onClick={e => e.stopPropagation()}>
        <div className="flex shrink-0 items-center gap-4 border-b border-line2 py-4 pl-5 pr-14" style={{ borderTop: `5px solid ${ultimo?.cor ?? 'var(--color-line)'}` }}>
          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-lg border border-line2 font-disp text-[24px] font-extrabold text-dim">{a.numero ? `#${a.numero}` : a.pos}</div>
          <div className="min-w-0">
            <div id="rc-name" className="font-disp text-[24px] font-extrabold leading-tight">{a.nome}</div>
            <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-dim">
              <PosBadge pos={a.pos} /> <span>Aposentado em {a.ano}, aos {a.idade} anos</span>
              <span>· {de === ate ? de : `${de}–${ate}`} · {a.hist.length} temporadas</span>
            </div>
          </div>
          <button ref={close} type="button" aria-label="Fechar cartão" className="absolute right-3 top-3 btn btn-sm btn-ghost" onClick={() => dispatch({ type: 'CLOSE_CARD' })}>✕</button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[['OVR de pico', String(a.pico)], ['Times', times.map(sigla).join(', ')], ['Pro Bowls', String(a.proBowls ?? 0)], ['Títulos', String(a.titulos ?? 0)]].map(([l, v]) => (
              <div key={l} className="rounded-md border border-line2 px-2.5 py-1.5"><div className="text-[11px] text-faint">{l}</div><div className="truncate font-semibold">{v}</div></div>
            ))}
          </div>
          {(hof || lendas.length > 0) && (
            <div className="flex flex-wrap gap-2 text-[12.5px]">
              {hof && <span className="rounded-full border border-line2 px-2.5 py-0.5">{hof.inducted ? 'Hall of Fame' : 'Na cédula do Hall of Fame'}</span>}
              {lendas.map(l => <span key={l.teamId} className="rounded-full border border-line2 px-2.5 py-0.5">Lenda do {sigla(l.teamId)}{l.ring ? ' · Ring of Honor' : ''}{l.camisa ? ` · camisa #${l.numero} aposentada` : ''}</span>)}
            </div>
          )}
          <Insignias fonte={{ patches: a.patches, eventos: undefined }} />
          <div>
            <div className="mb-1.5 text-[12px] text-faint">Carreira</div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {a.carreira.map(([l, v]) => <div key={l} className="rounded-md border border-line2 px-2.5 py-1.5"><div className="text-[11px] text-faint">{l}</div><div className="font-semibold tabular-nums">{v.toLocaleString('pt-BR')}</div></div>)}
            </div>
          </div>
          {a.hist.length >= 2 && (
            <div>
              <div className="mb-1 text-[12px] text-faint">Evolução da nota por temporada</div>
              <LineChart height={140} x={a.hist.map(h => h[0])} series={[{ name: 'OVR', color: SERIES[0], values: a.hist.map(h => h[2]) }]}
                xTitle={i => `${a.hist[i][0]} · ${sigla(a.hist[i][1])} · ${a.hist[i][3]} jogos`} />
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="tbl"><thead><tr><th>Ano</th><th>Time</th><th className="num">Nota</th><th className="num">Jogos</th>{cols.map(c => <th key={c.label} className="num">{c.label}</th>)}</tr></thead>
              <tbody>{a.hist.map(h => (
                <tr key={`${h[0]}${h[1]}`}><td>{h[0]}</td><td><TimeSigla t={g.teams.find(x => x.id === h[1])} size={16} /></td><td className="num">{h[2]}</td><td className="num">{h[3]}</td>
                  {cols.map(c => <td key={c.label} className="num">{Number(h[4 + c.i]).toLocaleString('pt-BR')}</td>)}</tr>
              ))}</tbody></table>
          </div>
        </div>
      </div>
    </div>
  );
}
