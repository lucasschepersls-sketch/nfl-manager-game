/** A carreira inteira em uma tela, do ano mais novo para o mais antigo. */
import { useMemo, useState } from 'react';
import { useGame } from '../state/store';
import { Panel, TeamCrest } from '../components/ui';
import { linhaDoTempo, type TipoMarco } from '../game/linhaTempo';
import { trocasDaCarreira } from '../game/balanco';
import { numerosPorClube } from '../game/clubes';
import { letraAno } from '../game/fimDeAno';
import { Nota } from '../components/FimDeAno';
import { teamById } from '../game/season';

const COR: Record<TipoMarco, string> = { titulo: 'var(--color-goldhi)', temporada: 'var(--color-dim)', contratado: 'var(--color-grass)', demitido: 'var(--color-blood)', dono: 'var(--color-ice)', troca: 'var(--color-gold)', recorde: 'var(--color-grass)' };
const FILTROS: [string, TipoMarco[] | null][] = [['Tudo', null], ['Títulos', ['titulo']], ['Trocas', ['troca']], ['Cargos e donos', ['contratado', 'demitido', 'dono']], ['Recordes', ['recorde']]];
const quando = (ordem: number) => ordem < 100 ? 'Pré-temporada' : ordem < 199 ? `Semana ${ordem - 100}` : ordem < 250 ? 'Playoffs' : ordem === 250 ? 'Fim do ano' : 'Offseason';

export function LinhaTempoScreen() {
  const g = useGame().st.game!, anos = useMemo(() => linhaDoTempo(g), [g]), [f, setF] = useState(0), tipos = FILTROS[f][1];
  const todos = anos.flatMap(a => a.marcos), titulos = todos.filter(m => m.tipo === 'titulo').length, clubes = new Set(anos.map(a => a.teamId)).size, trocas = trocasDaCarreira(g);
  const soma = anos.reduce((s, a) => { const [v, d, e] = (a.campanha ?? '0-0').split('-').map(Number); return [s[0] + v, s[1] + d, s[2] + (e || 0)]; }, [0, 0, 0]);
  const vis = anos.map(a => ({ ...a, marcos: a.marcos.filter(m => !tipos || tipos.includes(m.tipo)) })).filter(a => !tipos || a.marcos.length);
  const nums: [string, string | number][] = [['Temporadas', anos.length], ['Campanha', `${soma[0]}-${soma[1]}${soma[2] ? `-${soma[2]}` : ''}`], ['Títulos', titulos], ['Clubes', clubes], ['Trocas ganhas', `${trocas.filter(t => t.venceu === 'voce').length} de ${trocas.length}`]];
  const porClube = useMemo(() => numerosPorClube(g), [g]);
  return (
    <div className="space-y-4">
    <Panel title="Por clube" pad={false}>
      <div className="overflow-x-auto"><table className="tbl" data-por-clube>
        <thead><tr><th>Clube</th><th className="num">Anos</th><th className="num">Campanha</th><th className="num">Playoffs</th><th className="num">Títulos</th><th className="num">Melhor ano</th><th className="num">Trocas ganhas</th><th>Drafts</th><th className="num">Nota média</th></tr></thead>
        <tbody>{porClube.map(c => { const t = teamById(g, c.teamId); return (
          <tr key={c.teamId}><td><span className="flex items-center gap-2 whitespace-nowrap"><TeamCrest {...t} size={24} /><b className="text-ink">{t.nome}</b></span></td>
            <td className="num whitespace-nowrap">{c.anos.length} <span className="text-faint">({c.anos[0] === c.anos[c.anos.length - 1] ? c.anos[0] : `${c.anos[0]} a ${c.anos[c.anos.length - 1]}`})</span></td>
            <td className="num whitespace-nowrap">{c.v}-{c.d}{c.e ? `-${c.e}` : ''}</td><td className="num">{c.playoffs}</td><td className="num">{c.titulos}</td>
            <td className="num whitespace-nowrap">{c.melhor ? <>{c.melhor.campanha} <span className="text-faint">({c.melhor.ano})</span></> : '-'}</td><td className="num whitespace-nowrap">{c.trocas ? `${c.ganhas} de ${c.trocas}` : '-'}</td>
            <td className="whitespace-nowrap text-dim">{c.drafts.length ? c.drafts.slice(-4).map(d => `${d.ano} ${d.nota}`).join(', ') : '-'}</td><td className="num">{c.notaMedia != null ? <span className="flex justify-end"><Nota n={letraAno(c.notaMedia)} /></span> : '-'}</td></tr>); })}</tbody>
      </table></div>
    </Panel>
    <Panel title="Linha do tempo" pad={false} right={<div className="flex flex-wrap gap-1.5">{FILTROS.map(([n], i) => <button key={n} className={`btn btn-sm ${f === i ? 'btn-gold' : 'btn-ghost'}`} aria-pressed={f === i} onClick={() => setF(i)}>{n}</button>)}</div>}>
      <dl className="flex flex-wrap gap-x-8 gap-y-2 border-b border-line2 px-4 py-3">{nums.map(([n, v]) => <div key={n}><dt className="text-[12px] text-dim">{n}</dt><dd className="font-disp text-[22px] font-bold leading-tight tabular-nums text-ink">{v}</dd></div>)}</dl>
      {!vis.length && <p className="px-4 py-4 text-[13px] text-dim">Nada deste tipo na sua carreira até agora.</p>}
      <ol data-linha-tempo className="px-4 py-3">{vis.map(a => { const t = teamById(g, a.teamId); return (
        <li key={a.ano} className="grid grid-cols-[64px_1fr] gap-x-4 pb-5 last:pb-1">
          <div className="flex flex-col items-center"><TeamCrest {...t} size={38} /><div className="mt-1 text-[14px] font-bold tabular-nums text-ink">{a.ano}</div>{a.campanha && <div className="text-[12px] tabular-nums text-dim">{a.campanha}</div>}</div>
          <ul className="space-y-2 border-l border-line pl-4">{a.marcos.length ? a.marcos.map((m, i) => (
            <li key={i} className="relative text-[13px]"><span className={`absolute -left-[21px] top-[6px] rounded-full ${m.tipo === 'titulo' ? 'h-[11px] w-[11px] -ml-[1px]' : 'h-[9px] w-[9px]'}`} style={{ background: COR[m.tipo] }} />
              <span className="block text-[11.5px] text-faint">{quando(m.ordem)}</span><span className={m.tipo === 'titulo' ? 'text-[16px] font-bold text-ink' : m.tipo === 'demitido' ? 'text-blood' : 'text-ink'}>{m.txt}.</span></li>))
            : <li className="py-1 text-[13px] text-faint">{a.ano === g.settings.temporada ? 'Temporada em andamento.' : 'Sem marcos.'}</li>}</ul>
        </li>); })}</ol>
    </Panel>
    </div>
  );
}
