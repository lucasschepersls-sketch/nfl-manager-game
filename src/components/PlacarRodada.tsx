/** Os outros jogos da rodada andando no mesmo relógio da sua partida. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { avisosDaRodada, type Aviso } from '../game/corrida';
import type { GameState } from '../game/types';
import { divisaoAoVivo, rodadaAoVivo, type LivePlan, type PlacarVivo } from '../game/season';
import { SEMANA_CORRIDA } from '../game/corrida';
import { ConfrontoHoje } from './ChaveHoje';
import { TeamCrest } from './ui';

export function PlacarRodada({ g, plan, clock, meu, fim, avisar }: { g: GameState; plan: LivePlan; clock: number; /** placar da sua partida agora */ meu: { pc: number; pf: number }; /** a sua partida acabou: vale o placar final */ fim: boolean; /** mostra os avisos dos rivais diretos (desligado no replay) */ avisar: boolean }) {
  const [jogos, setJogos] = useState<PlacarVivo[]>([]);
  const [naTela, setNaTela] = useState<Aviso[]>([]), vistos = useRef(new Set<string>()), some = useRef(0);
  // a rodada depende só da semente; as suas decisões não mudam os outros jogos
  useEffect(() => {
    setJogos([]); vistos.current.clear(); setNaTela([]);
    const it = rodadaAoVivo(g, plan), out: PlacarVivo[] = []; let t = 0;
    const passo = () => { const n = it.next(); if (n.done) { setJogos(out); return; } out.push(n.value); t = window.setTimeout(passo, 0); };
    t = window.setTimeout(passo, 250);
    return () => clearTimeout(t);
  }, [g, plan.matchId, plan.seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const time = useMemo(() => new Map(g.teams.map(t => [t.id, t])), [g.teams]);
  const lista = useMemo(() => {
    const eu = time.get(g.userTeam)!, peso = (id: string) => { const t = time.get(id)!; return t.conf === eu.conf ? (t.div === eu.div ? 3 : 1) : 0; };
    return [...jogos].sort((a, b) => peso(b.casa) + peso(b.fora) - peso(a.casa) - peso(a.fora));
  }, [jogos, time, g.userTeam]);
  const agora = (j: PlacarVivo) => { const u = j.pontos.filter(p => fim || p.clock <= clock).pop(); return { matchId: j.matchId, pc: fim ? j.pc : u?.pc ?? 0, pf: fim ? j.pf : u?.pf ?? 0, u }; };
  const placares = [{ matchId: plan.matchId, ...meu }, ...lista.map(agora)], chave = placares.map(x => `${x.pc}-${x.pf}`).join();
  const divisao = useMemo(() => { if (g.settings.fase !== 'REG' || !lista.length) return null; const eu = time.get(g.userTeam)!; return divisaoAoVivo(g, placares, eu.conf, eu.div); }, [g, lista, chave]); // eslint-disable-line react-hooks/exhaustive-deps
  // rival direto virou ou terminou: o aviso passa e some, sem parar a partida
  const avisos = useMemo(() => avisosDaRodada(g, jogos), [g, jogos]);
  useEffect(() => {
    if (!avisar) return;
    const novos = avisos.filter(a => (fim || a.clock <= clock) && !vistos.current.has(a.id)); if (!novos.length) return;
    novos.forEach(a => vistos.current.add(a.id));
    const porJogo = new Map(novos.map(a => [a.id.slice(0, a.id.lastIndexOf('-')), a]));   // num salto de tempo vale o último de cada jogo
    setNaTela([...porJogo.values()].slice(-3)); clearTimeout(some.current); some.current = window.setTimeout(() => setNaTela([]), 6000);
  }, [avisos, clock, fim, avisar]);
  useEffect(() => () => clearTimeout(some.current), []);
  if (!lista.length) return null;
  return (<>
    {createPortal(<div className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex flex-col items-center gap-1.5 px-3" role="status" data-avisos>
      {naTela.map(a => <span key={a.id} className={`max-w-full rounded-md border bg-panel px-3 py-2 text-[13px] font-semibold text-ink shadow-lg ${a.bom == null ? 'border-line' : a.bom ? 'border-grass' : 'border-blood'}`}>{a.texto}{a.bom != null && <span className={`ml-2 font-normal ${a.bom ? 'text-grass' : 'text-blood'}`}>{a.bom ? 'bom para você' : 'ruim para você'}</span>}</span>)}
    </div>, document.body)}
    <div className="panel px-3 py-2" data-placar-rodada>
      <div className="mb-1.5 text-[12px] text-faint">Outros jogos da rodada</div>
      <div className="flex gap-1.5 overflow-x-auto pb-1" role="region" aria-label="Placar dos outros jogos" tabIndex={0}>
        {lista.map(j => {
          const { u, pc, pf } = agora(j), acabou = fim || clock > 0 && clock >= j.fim;
          const nova = !acabou && !!u && clock - u.clock < 90, c = time.get(j.casa)!, f = time.get(j.fora)!;
          const linha = (t: typeof c, v: number, o: number) => <span className="flex items-center gap-1.5"><TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={15} /><span className={`flex-1 text-[12px] ${v >= o ? 'text-ink' : 'text-faint'}`}>{t.sigla}</span><b className={`text-[13px] tabular-nums ${v >= o ? 'text-ink' : 'text-faint'}`}>{v}</b></span>;
          return <div key={j.matchId} data-jogo={j.matchId} className={`w-[92px] shrink-0 rounded-md border px-2 py-1 transition-colors ${nova ? 'border-gold bg-gold/10' : 'border-line2 bg-panel2'}`}>
            {linha(f, pf, pc)}{linha(c, pc, pf)}<span className={`block text-[10.5px] ${nova ? 'font-semibold text-goldhi' : 'text-faint'}`}>{nova ? 'pontuou agora' : acabou ? 'final' : 'em jogo'}</span></div>;
        })}
      </div>
      {divisao && <div className="mt-1.5 border-t border-line2 pt-1.5" data-divisao>
        <div className="mb-1 text-[12px] text-faint">{fim ? 'Sua divisão depois da rodada' : 'Sua divisão, se tudo acabasse agora'}</div>
        <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">{divisao.map((r, i) => { const t = time.get(r.teamId)!; return (
          <li key={r.teamId} data-time={r.teamId} className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-[12.5px] ${r.teamId === g.userTeam ? 'border-gold bg-gold/10' : 'border-line2 bg-panel2'}`}>
            <span className="text-faint">{i + 1}º</span><TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={16} /><b className="text-ink">{t.sigla}</b>
            <span className="tabular-nums text-dim" data-campanha>{r.v}-{r.d}{r.e ? `-${r.e}` : ''}</span>
            {r.subiu !== 0 && <span className={r.subiu > 0 ? 'text-grass' : 'text-blood'} title={r.subiu > 0 ? 'Subiu nesta rodada' : 'Caiu nesta rodada'}>{r.subiu > 0 ? '▲' : '▼'}</span>}
            <span className="ml-auto whitespace-nowrap text-[11.5px] text-faint" title="Vaga nos playoffs da conferência">{r.vaga ? `${r.vaga}ª vaga` : 'fora'}</span>
          </li>); })}</ol>
        {g.settings.semana >= SEMANA_CORRIDA && <div className="mt-1.5"><ConfrontoHoje g={g} placares={placares} chave={chave} /></div>}
      </div>}
    </div>
  </>);
}
