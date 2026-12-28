import { useEffect } from 'react';
import { useGame } from '../state/store';
import { SIM_TARGETS } from '../game/checks';
import { standings, fmtRecord } from '../game/season';
import { Bar } from './ui';

const FASE = { PRE: 'Pré-temporada', REG: 'Temporada regular', PO: 'Playoffs', OFF: 'Offseason' };
/** Quantas rodadas já passaram no ano, para a barra. */
const passo = (fase: keyof typeof FASE, semana: number) => (fase === 'PRE' ? semana - 1 : fase === 'REG' ? 1 + semana : fase === 'PO' ? 19 + semana : 24);
const FIM = { deadline: 10, playoffs: 20, fim: 24 };

/** Simulação de várias semanas: uma por vez, com o placar da campanha na tela e um botão para parar. */
export function SimPainel() {
  const { st, dispatch } = useGame();
  const g = st.game!, sim = st.sim!;
  useEffect(() => {
    const t = setTimeout(() => dispatch({ type: 'SIM_PASSO' }), 20);
    return () => clearTimeout(t);
  }, [g, sim, dispatch]);
  const { fase, semana } = g.settings, r = standings(g).find(x => x.teamId === g.userTeam), de = passo(sim.inicio.settings.fase, sim.inicio.settings.semana), ate = FIM[sim.alvo];
  const m = g.lastResult, casa = m?.casaId === g.userTeam, meu = m && (casa ? m.placarCasa : m.placarFora), deles = m && (casa ? m.placarFora : m.placarCasa);
  return (
    <div className="panel mx-auto mt-8 max-w-[520px] p-6 text-center" role="status" data-simulando>
      <div className="text-[13px] text-dim">Simulando {SIM_TARGETS.find(t => t.k === sim.alvo)!.label.replace(/^A/, 'a')}</div>
      <div className="mt-2 font-hand text-[34px] leading-none">{FASE[fase]}{fase !== 'OFF' ? `, ${fase === 'PO' ? 'rodada' : 'semana'} ${semana}` : ''}</div>
      <div className="mx-auto my-4 max-w-[360px]"><Bar pct={Math.min(100, Math.round((passo(fase, semana) - de) / Math.max(1, ate - de) * 100))} color="var(--color-gold)" /></div>
      <div className="text-[15px]">Campanha <b>{r ? fmtRecord(r.v, r.d, r.e) : '0-0'}</b>{m && sim.semanas > 0 && <span className="text-dim"> · último jogo {meu}–{deles}</span>}</div>
      <button className="btn btn-ghost mt-4" onClick={() => dispatch({ type: 'SIM_PASSO', parar: true })}>Parar aqui</button>
    </div>
  );
}
