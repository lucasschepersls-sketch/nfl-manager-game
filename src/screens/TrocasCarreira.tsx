/** As maiores trocas da carreira e quem ganhou cada uma, com o que cada lado rendeu desde então. */
import { useState } from 'react';
import { useGame } from '../state/store';
import { Panel, TeamCrest } from '../components/ui';
import { PlayerLink } from '../components/PlayerCard';
import { ANOS_PLACAR, destinoDaEscolha, trocasDaCarreira, type ItemTroca, type TrocaCarreira } from '../game/balanco';
import { teamById } from '../game/season';
import type { GameState } from '../game/types';

const FILTROS = { maiores: 'Maiores', melhores: 'Melhores', piores: 'Piores' } as const;
type Filtro = keyof typeof FILTROS;
const quando = (x: TrocaCarreira) => `${x.t.temporada}, ${x.t.fase === 'OFF' ? 'offseason' : x.t.fase === 'PRE' ? 'pré-temporada' : `semana ${x.t.semana}`}`;

function Item({ g, i }: { g: GameState; i: ItemTroca }) {
  const d = i.pick ? destinoDaEscolha(g, i.pick) : null, p = g.players.find(x => x.id === (d?.playerId ?? i.playerId)) ?? g.faPool.find(x => x.id === (d?.playerId ?? i.playerId));
  if (i.pick) return <li>{i.nome}{d && <span className="text-dim"> virou {p ? <PlayerLink p={p} /> : d.nome} ({d.pos}{d.ovr ? `, hoje ${d.ovr}` : ''})</span>}</li>;
  return <li>{p ? <PlayerLink p={p} /> : i.nome.replace(/ \([^)]*\)$/, '')} <span className="text-dim">({/\(([^)]*)\)$/.exec(i.nome)?.[1] ?? ''}, {i.ovr}{p ? p.ovr !== i.ovr ? ` → ${p.ovr}` : '' : ', parou'})</span></li>;
}

export function TrocasCarreiraScreen() {
  const g = useGame().st.game!, todas = trocasDaCarreira(g), [f, setF] = useState<Filtro>('maiores'), [tudo, setTudo] = useState(false);
  if (!todas.length) return <Panel title="Trocas da carreira"><p className="text-[13px] text-dim">Cada troca que você fechar aparece aqui, com o placar de quem saiu ganhando.</p></Panel>;
  const n = (v: TrocaCarreira['venceu']) => todas.filter(x => x.venceu === v).length;
  const lista = f === 'maiores' ? todas : todas.filter(x => x.venceu === (f === 'melhores' ? 'voce' : 'eles')).sort((a, b) => f === 'melhores' ? b.saldo - a.saldo : a.saldo - b.saldo);
  const max = Math.max(1, ...todas.map(x => Math.max(x.vd, x.vr))), vis = tudo ? lista : lista.slice(0, 10);
  return (
    <Panel title="Trocas da carreira" pad={false} right={<div className="flex flex-wrap gap-1.5">{(Object.keys(FILTROS) as Filtro[]).map(k => <button key={k} className={`btn btn-sm ${f === k ? 'btn-gold' : 'btn-ghost'}`} aria-pressed={f === k} onClick={() => setF(k)}>{FILTROS[k]}</button>)}</div>}>
      <p className="border-b border-line2 px-4 py-2.5 text-[13px] text-dim"><b className="text-ink">{todas.length} {todas.length > 1 ? 'trocas' : 'troca'}:</b> você ganhou <b className="text-grass">{n('voce')}</b>, perdeu <b className="text-blood">{n('eles')}</b> e {n('empate')} {n('empate') === 1 ? 'ficou equilibrada' : 'ficaram equilibradas'}.</p>
      {!vis.length && <p className="px-4 py-4 text-[13px] text-dim">{f === 'melhores' ? 'Você ainda não ganhou nenhuma troca.' : 'Você ainda não perdeu nenhuma troca.'}</p>}
      <ol data-trocas-carreira>{vis.map(x => { const eu = teamById(g, x.t.a), eles = [x.t.b, ...(x.t.c ? [x.t.c] : [])].map(id => teamById(g, id)), sg = eles.map(t => t.sigla).join(' e ');
        return (
          <li key={`${x.t.id}-${x.t.b}`} className="border-b border-line2 px-4 py-3 last:border-0">
            <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]"><span className="text-dim">{quando(x)}</span>
              <b className={`ml-auto ${x.venceu === 'voce' ? 'text-grass' : x.venceu === 'eles' ? 'text-blood' : 'text-ink'}`}>{x.venceu === 'empate' ? 'Equilibrada' : x.venceu === 'voce' ? `${eu.sigla} ${x.final ? 'ganhou' : 'ganhando'}` : `${sg} ${x.final ? 'ganhou' : 'ganhando'}`}</b></div>
            <div className="grid gap-3 sm:grid-cols-2">{([[eu.sigla, [eu], x.t.itens!.recebeu, x.vr, 'var(--color-gold)'], [sg, eles, x.t.itens!.deu, x.vd, 'var(--color-faint)']] as const).map(([nome, ts, itens, v, cor], k) => (
              <div key={k} className="min-w-0 text-[13px]">
                <div className="flex items-center gap-1.5">{ts.map(t => <TeamCrest key={t.id} {...t} size={18} />)}<span className="text-dim">{nome} recebeu</span><b className="ml-auto tabular-nums text-ink">{v}</b></div>
                <div className="my-1 h-1.5 rounded bg-raise"><div className="h-full rounded" style={{ width: `${v / max * 100}%`, background: cor }} /></div>
                <ul className="space-y-0.5">{itens.map((i, j) => <Item key={j} g={g} i={i} />)}</ul>
              </div>))}</div>
          </li>); })}</ol>
      {lista.length > 10 && <div className="border-t border-line2 px-4 py-2"><button className="btn btn-sm btn-ghost" onClick={() => setTudo(!tudo)}>{tudo ? 'Mostrar só 10' : `Ver as ${lista.length}`}</button></div>}
      <p className="px-4 py-2 text-[11.5px] text-faint">Pontos: o que cada lado já rendeu em campo, em qualquer time, mais o que ainda vale. O placar fecha depois de {ANOS_PLACAR} temporadas.</p>
    </Panel>
  );
}
