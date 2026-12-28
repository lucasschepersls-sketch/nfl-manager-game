/** Semana 18: o que cada time da conferência precisa para se classificar, ganhar a divisão ou a folga. */
import { useEffect, useState } from 'react';
import type { Conf, GameState } from '../game/types';
import { cenariosFinais, type Cenario } from '../game/corrida';
import { NOBRE } from '../game/nobre';
import { tabelaComSeeds } from '../game/tiebreakers';
import { Panel, TeamCrest } from './ui';

const PRECISA = { vaga: 'a vaga', divisao: 'a divisão', folga: 'a folga' } as const;

export function SemanaDecisiva({ g, conf }: { g: GameState; conf: Conf }) {
  const [r, setR] = useState<{ conf: Conf; l: Record<string, Cenario[]> } | null>(null);
  const times = g.teams.filter(t => t.conf === conf);
  // um time por vez, para a tela não travar
  useEffect(() => {
    const l: Record<string, Cenario[]> = {}; let i = 0, h: ReturnType<typeof setTimeout>;
    const passo = () => { const t = times[i++]; if (!t) { setR({ conf, l }); return; } l[t.id] = cenariosFinais(g, undefined, t.id, true) ?? []; h = setTimeout(passo, 0); };
    setR(null); h = setTimeout(passo, 60); return () => clearTimeout(h);
  }, [g.matches, g.settings.semana, conf]); // eslint-disable-line react-hooks/exhaustive-deps
  const sig = (id: string) => g.teams.find(t => t.id === id)!.sigla, tab = tabelaComSeeds(g);
  const jogo = (id: string) => g.matches.find(m => m.fase === 'REG' && m.rodada === 18 && (m.casa === id || m.fora === id));
  const lista = (js: [string, string][]) => js.map(([v, p]) => `${sig(v)} vencer ${sig(p)}`).join(' e ');
  const pronto = r?.conf === conf ? r.l : null, ord = [...times].sort((a, b) => (tab.get(a.id)?.confRank ?? 99) - (tab.get(b.id)?.confRank ?? 99));
  const fim = (id: string) => pronto![id][pronto![id].length - 1], decide = (id: string) => { const c = fim(id); return !!c && c.estado === 'aberto' && !(c.raro && c.meta !== 'vaga'); };
  const dentro = pronto ? ord.filter(t => !decide(t.id) && pronto[t.id][0]?.estado === 'garantido') : [], fora = pronto ? ord.filter(t => pronto[t.id][0]?.estado === 'fora') : [];
  return (
    <Panel title={`Semana 18: o que cada time da ${conf} precisa`} pad={false}>
      <div data-decisiva={pronto ? 'pronto' : 'calculando'}>
        {!pronto ? <p className="px-4 py-3 text-[13px] text-dim">Calculando os resultados que decidem.</p> : <>
          <ul className="grid md:grid-cols-2">{ord.filter(t => decide(t.id)).map(t => { const c = fim(t.id), m = jogo(t.id), x = tab.get(t.id)!, op = m && (m.casa === t.id ? m.fora : m.casa); return (
            <li key={t.id} className={`flex gap-2.5 border-b border-line2 px-4 py-2.5 text-[13px] ${t.id === g.userTeam ? 'bg-gold/10' : ''}`} data-precisa={t.id}>
              <TeamCrest {...t} size={26} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2"><b className="text-ink">{t.sigla}</b><span className="text-dim">{x.wins}-{x.losses}{x.ties ? `-${x.ties}` : ''}</span><span className="text-[12px] text-faint">{m!.casa === t.id ? 'recebe' : 'visita'} {sig(op!)}{m!.nobre ? `, ${NOBRE[m!.nobre].quando}` : ''}</span></div>
                <div className="text-[12.5px] text-dim">Disputa <b className="text-ink">{PRECISA[c.meta]}</b>{c.meta !== 'vaga' && ', já classificado'}</div>
                {c.caminhos.length ? <ul className="text-[12.5px] text-dim">{c.caminhos.slice(0, 3).map((k, i) => <li key={i}><b className={k.venco ? 'text-grass' : 'text-blood'}>{k.venco ? (k.jogos.length ? 'Vencendo' : 'Basta vencer') : 'Mesmo perdendo'}</b>{k.jogos.length ? `, se ${lista(k.jogos)}` : ''}</li>)}</ul>
                  : <div className="text-[12.5px] text-faint">{c.raro ? 'Só com empates ou uma combinação muito rara' : 'Depende de três ou mais resultados'}</div>}
              </div>
            </li>); })}</ul>
          {([['Já classificados, sem nada a decidir', dentro], ['Eliminados', fora]] as const).map(([txt, l]) => l.length > 0 && <div key={txt} className="flex flex-wrap items-center gap-x-2.5 gap-y-1 px-4 py-2 text-[12.5px] text-dim"><span className="text-faint">{txt}:</span>{l.map(t => <span key={t.id} className="flex items-center gap-1"><TeamCrest {...t} size={17} />{t.sigla}</span>)}</div>)}
          <p className="px-4 pb-3 pt-1 text-[12px] text-faint">Com os critérios de desempate. Empates não entram na conta.</p>
        </>}
      </div>
    </Panel>
  );
}
