/** Relatório do próximo rival: onde ele mais ganha e mais cede, comparado com a liga. */
import { useMemo } from 'react';
import { useGame } from '../state/store';
import type { GameState } from '../game/types';
import { relatorioRival } from '../game/mapaAno';
import { FOCOS, focosAtivos } from '../game/gameplan';
import { usePersistentState } from '../state/persist';

/** 1º é sempre bom para o rival: verde é onde ele sofre */
const tom = (pos: number) => pos <= 10 ? 'text-blood' : pos >= 23 ? 'text-grass' : 'text-dim';

export function RelatorioDoRival({ g, oppId }: { g: GameState; oppId: string }) {
  const { dispatch } = useGame(), r = useMemo(() => relatorioRival(g, oppId), [g, oppId]);
  const [aberto, setAberto] = usePersistentState('home.rival', false);
  if (!r) return null;
  const sigla = g.teams.find(t => t.id === oppId)!.sigla, ativos = focosAtivos(g, g.userTeam), faltam = r.focos.filter(f => !ativos.includes(f));
  const min = (s: string) => s[0].toLowerCase() + s.slice(1);
  return (
    <div className="mt-3 border-t border-line2 pt-3 text-[13px]" data-rival>
      <div className="grid gap-2 sm:grid-cols-2">
        <div><div className="text-faint">Onde o {sigla} mais ganha</div>{r.ganha.map(l => <div key={l.k} className="text-ink">{l.label}: <b>{l.fmt(l.atq)}</b> <span className={tom(l.posAtq)}>({l.posAtq}º da liga)</span></div>)}</div>
        <div><div className="text-faint">Onde o {sigla} mais cede</div>{r.cede.map(l => <div key={l.k} className="text-ink">{l.label}: <b>{l.fmt(l.def)}</b> <span className={tom(l.posDef)}>({l.posDef}ª defesa)</span></div>)}</div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="text-dim">Plano que combina: <b className="text-ink">{r.focos.map(f => min(FOCOS[f].label)).join(' e ')}</b></span>
        {faltam.length > 0 ? <button className="btn btn-sm btn-ghost" onClick={() => { for (const f of ativos.filter(x => !r.focos.includes(x))) dispatch({ type: 'FOCO', foco: f }); for (const f of faltam) dispatch({ type: 'FOCO', foco: f }); }}>Usar este plano</button> : <span className="text-grass">em uso</span>}
        <button className="btn btn-sm btn-ghost ml-auto" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>{aberto ? 'Fechar relatório' : 'Relatório completo'}</button>
      </div>
      {aberto && <div className="mt-2 overflow-x-auto"><table className="tbl">
        <thead><tr><th>{r.jogos} jogos</th><th className="num">Ataque</th><th className="num">Defesa cede</th></tr></thead>
        <tbody>{r.linhas.map(l => <tr key={l.k}><td>{l.label}</td><td className="num whitespace-nowrap">{l.fmt(l.atq)} <span className={`inline-block w-8 ${tom(l.posAtq)}`}>{l.posAtq}º</span></td><td className="num whitespace-nowrap">{l.fmt(l.def)} <span className={`inline-block w-8 ${tom(l.posDef)}`}>{l.posDef}º</span></td></tr>)}</tbody>
      </table><p className="mt-1 text-[11.5px] text-faint">Posição entre os 32 times: verde é onde ele sofre, vermelho é onde ele é forte.</p></div>}
    </div>
  );
}
