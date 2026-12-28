/** Dia do prazo final ao vivo: relógio, trocas da liga e ligações para você, hora a hora. */
import { useEffect, useRef, useState } from 'react';
import type { GameState } from '../game/types';
import { diaAtual, HORA_ABRE, HORA_FECHA, podeAbrirDia } from '../game/diaPrazo';
import { useGame } from '../state/store';
import { TeamCrest } from './ui';

const ROTULO = { troca: 'Troca', rumor: 'Rumor', oferta: 'Para você', aviso: '' } as const;
export function DiaDoPrazo({ g }: { g: GameState }) {
  const { dispatch } = useGame(), d = diaAtual(g), [auto, setAuto] = useState(false), viu = useRef(0);
  const passar = () => dispatch({ type: 'DIA_PRAZO', acao: 'hora' }), ofertas = d?.eventos.filter(e => e.tipo === 'oferta').length ?? 0;
  // ligação para você segura o relógio
  useEffect(() => { if (ofertas > viu.current) setAuto(false); viu.current = ofertas; }, [ofertas]);
  useEffect(() => { if (!auto || !d || d.fim) return; const t = setTimeout(passar, 3500); return () => clearTimeout(t); }, [auto, d?.hora, d?.fim]); // eslint-disable-line react-hooks/exhaustive-deps
  if (podeAbrirDia(g)) return (
    <div className="panel flex flex-wrap items-center gap-3 border-l-2 border-l-blood px-4 py-3" data-dia-prazo="abrir">
      <div className="min-w-[220px] flex-1"><b className="text-[15px] text-ink">Hoje é o dia do prazo final</b><p className="text-[13px] text-dim">Acompanhe das {HORA_ABRE}h às {HORA_FECHA}h, negocie entre uma hora e outra. Se preferir, jogue a semana e o dia passa sozinho.</p></div>
      <button className="btn btn-gold" onClick={() => dispatch({ type: 'DIA_PRAZO', acao: 'abrir' })}>Começar o dia</button>
    </div>);
  if (!d) return null;
  const horas = [...new Set(d.eventos.map(e => e.hora))], falta = HORA_FECHA - d.hora;
  return (
    <section className="panel" aria-label="Dia do prazo final" data-dia-prazo={d.fim ? 'fim' : 'vivo'}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line2 px-4 py-3">
        <b className="font-disp text-[34px] leading-none tabular-nums text-ink" aria-live="polite">{d.hora}h00</b>
        <div className="min-w-[150px] flex-1"><div className="text-[13px] text-dim">{d.fim ? 'Mercado fechado' : falta === 1 ? 'Última hora' : `Faltam ${falta} horas para fechar`}</div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded bg-raise"><div className={`h-full transition-[width] duration-500 ${falta <= 1 ? 'bg-blood' : 'bg-gold'}`} style={{ width: `${(d.hora - HORA_ABRE) / (HORA_FECHA - HORA_ABRE) * 100}%` }} /></div></div>
        {!d.fim && <div className="flex flex-wrap gap-1.5"><button className="btn btn-sm btn-gold" onClick={() => { setAuto(false); passar(); }}>Avançar uma hora</button>
          <button className="btn btn-sm btn-ghost" aria-pressed={auto} onClick={() => setAuto(!auto)}>{auto ? 'Pausar' : 'Ao vivo'}</button>
          <button className="btn btn-sm btn-ghost" title="Fecha o mercado agora, sem as trocas das próximas horas" onClick={() => dispatch({ type: 'DIA_PRAZO', acao: 'fechar' })}>Encerrar o dia</button></div>}
      </div>
      <ol className="max-h-[320px] overflow-y-auto">{horas.map(h => (
        <li key={h} className="flex gap-3 border-b border-line2 px-4 py-2 last:border-0"><span className={`w-8 shrink-0 pt-0.5 text-[12.5px] tabular-nums ${h === d.hora ? 'font-bold text-ink' : 'text-faint'}`}>{h}h</span>
          <ul className="min-w-0 flex-1 space-y-1.5">{d.eventos.filter(e => e.hora === h).map((e, i) => (
            <li key={i} className="flex items-start gap-2 text-[13px]"><span className="flex shrink-0 gap-1 pt-px">{e.times.map(id => { const t = g.teams.find(x => x.id === id)!; return <TeamCrest key={id} {...t} size={18} />; })}</span>
              <span className={e.tipo === 'aviso' ? 'text-faint' : 'text-ink'}>{ROTULO[e.tipo] && <b className={e.tipo === 'oferta' ? 'text-gold' : e.tipo === 'troca' ? 'text-grass' : 'text-dim'}>{ROTULO[e.tipo]}: </b>}{e.txt}</span></li>))}</ul></li>))}</ol>
    </section>
  );
}
