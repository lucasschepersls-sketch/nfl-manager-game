/** Reta final: sua chance de playoffs, o que decide nesta semana e para quem torcer. */
import { useEffect, useMemo, useState } from 'react';
import type { GameState } from '../game/types';
import { cenariosFinais, corridaPlayoffs, type Cenario } from '../game/corrida';
import { useGame } from '../state/store';
import { ConfrontoHoje } from './ChaveHoje';
import { Panel, TeamCrest } from './ui';

export function CorridaPlayoffs({ g }: { g: GameState }) {
  const { dispatch } = useGame();
  const c = useMemo(() => corridaPlayoffs(g), [g.matches, g.settings.semana, g.userTeam]); // eslint-disable-line react-hooks/exhaustive-deps
  const time = (id: string) => g.teams.find(t => t.id === id)!;
  const barra = (l: string, v: number, forte?: boolean) => <div className="grid grid-cols-[92px_1fr_38px] items-center gap-2 py-0.5 text-[12.5px]"><span className={forte ? 'font-semibold text-ink' : 'text-dim'}>{l}</span>
    <span className="h-2 overflow-hidden rounded-full bg-line2"><span className={`block h-full rounded-full ${forte ? 'bg-gold' : 'bg-ink/45'}`} style={{ width: `${v}%` }} /></span><b className="text-right tabular-nums text-ink">{v < 1 ? '<1' : v > 99 ? '>99' : v}%</b></div>;
  return (
    <Panel title="Corrida pelos playoffs" right={<span className="text-[12px] text-faint">{c.restam === 1 ? 'falta 1 jogo' : `faltam ${c.restam} jogos`}</span>}>
      <div data-corrida={c.situacao}>
        {c.situacao === 'garantido' ? <p className="text-[13px] text-grass">Vaga garantida. O que resta define mando de campo e folga na primeira rodada.</p>
          : c.situacao === 'eliminado' ? <p className="text-[13px] text-dim">Sem chance matemática nesta temporada. Hora de dar minutos aos jovens.</p> : <>
            {barra('Hoje', c.chance, true)}{c.seVencer != null && barra('Se vencer', c.seVencer)}{c.sePerder != null && barra('Se perder', c.sePerder)}
            {c.caminhos.length > 0 && c.restam > 1 && <ul className="mt-2 border-t border-line2 pt-2 text-[12.5px] text-ink">{c.caminhos.map(x => <li key={x} className="py-0.5">{x}</li>)}</ul>}
            {c.torcida.length > 0 && <div className="mt-2 border-t border-line2 pt-2"><div className="mb-1 text-[12px] text-faint">Torça nesta semana</div>
              <ul>{c.torcida.map(t => { const a = time(t.torcer), b = time(t.contra); return <li key={t.matchId} className="flex items-center gap-1.5 py-0.5 text-[12.5px]"><TeamCrest {...a} size={18} /><b className="text-ink">{a.sigla}</b><span className="text-dim">contra {b.sigla}</span><span className="ml-auto text-grass" title="Diferença na sua chance entre os dois resultados">+{t.peso} pts</span></li>; })}</ul></div>}
          </>}
        {c.restam === 1 && c.situacao !== 'eliminado' && <Cenarios g={g} />}
        {c.restam === 1 && <button className="btn btn-sm btn-ghost mt-2" onClick={() => dispatch({ type: 'SCREEN', screen: 'classificacao' })}>Ver o que cada time precisa</button>}
        {c.situacao !== 'eliminado' && <div className="mt-2 border-t border-line2 pt-2"><div className="mb-1 text-[12px] text-faint">Se acabasse hoje</div><ConfrontoHoje g={g} /></div>}
      </div>
    </Panel>
  );
}

const NOME = { vaga: 'Vaga nos playoffs', divisao: 'Título da divisão', folga: 'Folga na primeira rodada' } as const;
/** Última semana: o que garante cada objetivo. A conta roda depois de a tela aparecer. */
function Cenarios({ g }: { g: GameState }) {
  const [l, setL] = useState<Cenario[] | null>(null), sig = (id: string) => g.teams.find(t => t.id === id)!.sigla;
  useEffect(() => { setL(null); const t = setTimeout(() => setL(cenariosFinais(g) ?? []), 60); return () => clearTimeout(t); }, [g.matches, g.settings.semana, g.userTeam]); // eslint-disable-line react-hooks/exhaustive-deps
  const lista = (js: [string, string][]) => js.map(([v, p]) => `${sig(v)} vencer ${sig(p)}`).join(' e ');
  return (
    <div className="mt-2 border-t border-line2 pt-2 text-[12.5px]" data-cenarios={l ? 'pronto' : 'calculando'}>
      <div className="mb-1 text-[12px] text-faint">Cenários da última semana{l && ', com os critérios de desempate'}</div>
      {!l ? <p className="text-dim">Calculando os resultados que decidem.</p> : l.map(c => (
        <div key={c.meta} className="py-1"><b className="text-ink">{NOME[c.meta]}</b>{' '}
          {c.estado === 'garantido' ? <span className="text-grass">{c.meta === 'divisao' ? 'garantido' : 'garantida'}, seja qual for o resultado</span> : c.estado === 'fora' ? <span className="text-faint">fora de alcance</span>
            : !c.caminhos.length ? <span className="text-dim">depende de três ou mais resultados</span>
            : <ul className="mt-0.5">{c.caminhos.map((x, i) => <li key={i} className="py-0.5 text-dim"><b className={x.venco ? 'text-grass' : 'text-blood'}>{x.venco ? 'Se você vencer' : 'Mesmo perdendo'}</b>{x.jogos.length ? ` e ${lista(x.jogos)}` : ''}</li>)}</ul>}</div>))}
    </div>
  );
}
