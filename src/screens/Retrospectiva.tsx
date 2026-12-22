import { useState } from 'react';
import { useGame } from '../state/store';
import { Panel, TeamCrest } from '../components/ui';
import { GraficoTemporada } from '../components/GraficoTemporada';
import { retrospectivas } from '../game/retrospectiva';
import { teamById } from '../game/season';

/** Uma temporada em uma tela: campanha, gráfico, momentos, promessas e conflitos. */
export function RetrospectivaScreen() {
  const { st } = useGame();
  const g = st.game!;
  const l = retrospectivas(g);
  const [ano, setAno] = useState<number | null>(null);
  const r = l.find(x => x.ano === ano) ?? l[0];
  if (!r) return <Panel title="Retrospectiva"><p className="text-[13px] text-dim">A retrospectiva começa a ser escrita na primeira semana que você jogar.</p></Panel>;
  const t = teamById(g, r.teamId);
  const andamento = r.ano === g.settings.temporada && !g.retros?.some(x => x.ano === r.ano);
  return (
    <div className="space-y-5" data-retrospectiva>
      <Panel title={`Temporada ${r.ano}`} right={l.length > 1 ? (
        <select className="sel" aria-label="Temporada" value={r.ano} onChange={e => setAno(+e.target.value)}>{l.map(x => <option key={x.ano} value={x.ano}>{x.ano}</option>)}</select>) : undefined}>
        <div className="mb-4 flex flex-wrap items-center gap-4">
          <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={48} />
          <div><div className="font-disp text-[30px] font-extrabold leading-none text-ink">{r.v}-{r.d}{r.e ? `-${r.e}` : ''}</div>
            <div className="mt-1 text-[13px] text-dim">{t.cidade} {t.nome}. {andamento ? 'Temporada em andamento.' : r.fim === 'Não classificou' ? 'Fora dos playoffs.' : r.fim === 'Campeão' ? 'Campeão do Super Bowl.' : r.fim === 'Vice-campeão' ? 'Vice-campeão.' : r.fim ? `Playoffs até: ${r.fim}.` : ''}</div></div>
        </div>
        <GraficoTemporada g={g} l={r.semanas} />
      </Panel>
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
