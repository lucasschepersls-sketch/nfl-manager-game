import { useState } from 'react';
import { useGame } from '../state/store';
import { Panel, TeamCrest, TimeSigla } from '../components/ui';
import { GraficoTemporada } from '../components/GraficoTemporada';
import { Legend, LineChart, SERIES } from '../components/charts';
import { numerosDe, retrospectivas, rotuloSemana, type Retrospectiva } from '../game/retrospectiva';
import { destinoDaEscolha } from '../game/balanco';
import { PlayerLink } from '../components/PlayerCard';
import { teamById } from '../game/season';

const COR_NOTA = { A: 'text-grass', B: 'text-grass', C: 'text-ink', D: 'text-blood', F: 'text-blood' } as const;
/** Uma temporada em uma tela: campanha, gráfico, momentos, promessas e conflitos. */
export function RetrospectivaScreen() {
  const { st } = useGame();
  const g = st.game!;
  const l = retrospectivas(g);
  const [ano, setAno] = useState<number | null>(null);
  const r = l.find(x => x.ano === ano) ?? l[0];
  const [anoB, setAnoB] = useState<number | null>(null);
  const b = l.find(x => x.ano === anoB && x.ano !== r?.ano);
  if (!r) return <Panel title="Retrospectiva"><p className="text-[13px] text-dim">A retrospectiva começa a ser escrita na primeira semana que você jogar.</p></Panel>;
  const t = teamById(g, r.teamId);
  const andamento = r.ano === g.settings.temporada && !g.retros?.some(x => x.ano === r.ano);
  return (
    <div className="space-y-5" data-retrospectiva>
      <Panel title={`Temporada ${r.ano}`} right={l.length > 1 ? (<div className="flex items-center gap-2">
        <select className="sel" aria-label="Temporada" value={r.ano} onChange={e => setAno(+e.target.value)}>{l.map(x => <option key={x.ano} value={x.ano}>{x.ano}</option>)}</select>
        <select className="sel" aria-label="Comparar com" value={b?.ano ?? ''} onChange={e => setAnoB(+e.target.value || null)}><option value="">Comparar com…</option>{l.filter(x => x.ano !== r.ano).map(x => <option key={x.ano} value={x.ano}>{x.ano}</option>)}</select></div>) : undefined}>
        <div className="mb-4 flex flex-wrap items-center gap-4">
          <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={48} />
          <div><div className="font-disp text-[30px] font-extrabold leading-none text-ink">{r.v}-{r.d}{r.e ? `-${r.e}` : ''}</div>
            <div className="mt-1 text-[13px] text-dim">{t.cidade} {t.nome}. {andamento ? 'Temporada em andamento.' : r.fim === 'Não classificou' ? 'Fora dos playoffs.' : r.fim === 'Campeão' ? 'Campeão do Super Bowl.' : r.fim === 'Vice-campeão' ? 'Vice-campeão.' : r.fim ? `Playoffs até: ${r.fim}.` : ''}</div></div>
        </div>
        <GraficoTemporada g={g} l={r.semanas} />
      </Panel>
      {b && <Comparacao a={r} b={b} />}
      {!!r.trocas?.lista.length && <Panel title="Balanço das trocas" pad={false} right={<span className="text-[12.5px] text-dim">{andamento ? 'até agora' : 'no ano'}: <b className={COR_NOTA[r.trocas.nota!]}>nota {r.trocas.nota}</b></span>}>
        <ul data-balanco>{r.trocas.lista.map((x, i) => (
          <li key={i} className="flex items-start gap-3 border-b border-line2 px-4 py-2.5 text-[13px] last:border-0">
            <b className={`w-6 shrink-0 text-center font-disp text-[22px] leading-none ${COR_NOTA[x.nota]}`}>{x.nota}</b>
            <span className="min-w-0 flex-1"><span className="text-ink">Recebeu {x.recebeu.join(' e ')} por {x.deu.join(' e ')}</span><span className="block text-[12px] text-dim">{x.motivo[0].toUpperCase()}{x.motivo.slice(1)}.</span>
              {x.picks?.map(k => { const d = destinoDaEscolha(g, k.id), p = d && (g.players.find(y => y.id === d.playerId) ?? g.faPool.find(y => y.id === d.playerId)); return d && <span key={k.id} className="block text-[12px] text-dim" data-destino>A {k.nome} virou {p ? <PlayerLink p={p} /> : <b>{d.nome}</b>} ({d.pos}, #{d.geral}{d.teamId !== g.userTeam ? `, ${teamById(g, d.teamId).sigla}` : ''}){d.ovr ? `, hoje ${d.ovr}` : ', fora da liga'}.</span>; })}</span>
            <span className="flex shrink-0 flex-col items-end gap-1 text-[12px] text-faint">{x.parceiros.map(id => <TimeSigla key={id} t={teamById(g, id)} />)}<span>{x.fase === 'OFF' ? 'offseason' : x.fase === 'PRE' ? 'pré-temporada' : `semana ${x.semana}`}</span></span>
          </li>))}</ul>
        <p className="px-4 py-2 text-[11.5px] text-faint">Compara o valor atual de quem chegou e de quem saiu, mais as partidas jogadas desde a troca. Escolha do draft vale pela rodada até ser usada; depois, vale o jogador que saiu dela.</p>
      </Panel>}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Momentos">
          {r.momentos.length ? <ol className="space-y-1.5 text-[13px]">{r.momentos.map((m, i) => (
            <li key={i} className="flex gap-3"><b className="w-9 shrink-0 text-dim">{m.quando}</b><span className={m.tom === 'bom' ? 'text-grass' : m.tom === 'ruim' ? 'text-blood' : 'text-ink'}>{m.txt}</span></li>))}</ol>
            : <p className="text-[13px] text-faint">Nada marcante até aqui.</p>}
        </Panel>
        <Panel title="Vestiário">
          <div className="mb-1 text-[12px] text-dim">Promessas</div>
          {r.promessas.length ? <ul className="space-y-1 text-[13px]">{r.promessas.map((p, i) => <li key={i}><span className={p.ok ? 'text-grass' : 'text-blood'}>{p.ok ? 'Cumprida' : 'Quebrada'}</span> <span className="text-dim">{p.tipo === 'snaps' ? 'titularidade' : 'renovação'} para {p.nome}</span></li>)}</ul>
            : <p className="text-[13px] text-faint">Nenhuma promessa encerrada.</p>}
          <div className="mb-1 mt-4 text-[12px] text-dim">Conflitos</div>
          {r.conflitos.length ? <ul className="space-y-1.5 text-[13px]">{r.conflitos.map((c, i) => <li key={i}><b>{c.a} e {c.b}.</b> <span className="text-dim">{c.fim}</span></li>)}</ul>
            : <p className="text-[13px] text-faint">Nenhum conflito.</p>}
        </Panel>
      </div>
    </div>
  );
}

/** Duas temporadas lado a lado: a mais recente primeiro, com o que mudou em relação à outra. */
function Comparacao({ a: x, b: y }: { a: Retrospectiva; b: Retrospectiva }) {
  const [a, b] = x.ano > y.ano ? [x, y] : [y, x];
  const na = numerosDe(a), nb = numerosDe(b);
  const eixo = [...new Set([...b.semanas, ...a.semanas].filter(s => s.fase !== 'PRE').map(rotuloSemana))].sort((p, q) => (p.startsWith('PO') ? 100 : 0) + +p.replace(/\D/g, '') - (q.startsWith('PO') ? 100 : 0) - +q.replace(/\D/g, ''));
  const moral = (r: Retrospectiva) => { const m = new Map(r.semanas.map(s => [rotuloSemana(s), s.moral])); return eixo.map(k => m.get(k) ?? null); };
  return (
    <Panel title={`${a.ano} e ${b.ano}`}>
      <div className="grid gap-5 lg:grid-cols-2" data-comparacao>
        <div className="overflow-x-auto"><table className="tbl">
          <thead><tr><th /><th className="num">{b.ano}</th><th className="num">{a.ano}</th><th className="num">Mudança</th></tr></thead>
          <tbody>{na.map((l, i) => {
            const va = l.v, vb = nb[i].v, d = va != null && vb != null ? Math.round((va - vb) * 10) / 10 : null;
            return <tr key={l.nome}><td className="text-dim">{l.nome}</td><td className="num">{vb ?? '–'}</td><td className="num">{va ?? '–'}</td>
              <td className={`num font-semibold ${!d || !l.sentido ? 'text-faint' : d * l.sentido > 0 ? 'text-grass' : 'text-blood'}`}>{d == null ? '–' : d === 0 ? '=' : `${d > 0 ? '+' : '−'}${Math.abs(d)}`}</td></tr>;
          })}</tbody>
        </table></div>
        <div><Legend items={[{ name: `Moral em ${a.ano}`, color: SERIES[0] }, { name: `Moral em ${b.ano}`, color: SERIES[1] }]} />
          <LineChart x={eixo} yMin={20} yMax={100} height={200} series={[{ name: String(a.ano), color: SERIES[0], values: moral(a) }, { name: String(b.ano), color: SERIES[1], values: moral(b) }]} /></div>
      </div>
    </Panel>
  );
}
