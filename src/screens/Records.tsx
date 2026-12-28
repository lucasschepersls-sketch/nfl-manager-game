import { qtd } from '../game/texto';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LineChart, SERIES } from '../components/charts';
import { usePersistentState } from '../state/persist';
import { rankingTecnicos, temporadasDoTecnico, type LinhaTecnico } from '../game/tecnicos';
import { useGame } from '../state/store';
import { Panel, TeamCrest } from '../components/ui';
import { GAME_STATS, SEASON_STATS, type RecordMark } from '../game/records';
import type { HistoryLeader } from '../game/types';

const fmt = (v: number) => (Number.isInteger(v) ? v.toLocaleString('pt-BR') : v.toFixed(1));

/** Ranking histórico de técnicos: retrospecto real (desde 1999) + temporadas simuladas. */
function RankingTecnicos() {
  const { st } = useGame();
  const g = st.game!;
  const [ord, setOrd] = usePersistentState<'v' | 'pct' | 'pv' | 'tit'>('rec.tec', 'v');
  const linhas = useMemo(() => rankingTecnicos(g), [g]);
  const ordenadas = [...linhas].filter(l => ord !== 'pct' || l.total.v + l.total.d + l.total.e >= 34).sort((a, b) =>
    ord === 'pct' ? b.total.pct - a.total.pct : ord === 'pv' ? b.total.pv - a.total.pv || b.total.v - a.total.v
      : ord === 'tit' ? b.jogo.titulos - a.jogo.titulos || b.total.v - a.total.v : b.total.v - a.total.v).slice(0, 25);
  const [aberto, setAberto] = useState<LinhaTecnico | null>(null);
  return (
    <>{aberto && <CartaoTecnico l={aberto} onClose={() => setAberto(null)} />}
    <Panel title="Ranking histórico de técnicos" pad={false} right={
      <select className="sel" aria-label="Ordenar técnicos" value={ord} onChange={e => setOrd(e.target.value as typeof ord)}>
        <option value="v">Vitórias</option><option value="pct">Aproveitamento (34+ jogos)</option><option value="pv">Vitórias em playoffs</option><option value="tit">Títulos no jogo</option>
      </select>}>
      <div className="overflow-x-auto">
        <table className="tbl"><thead><tr><th className="num">#</th><th>Técnico</th><th>Times</th><th className="num">Temp.</th><th className="num">Real (até 2025)</th><th className="num">No jogo</th><th className="num">Total</th><th className="num">%</th><th className="num">V playoffs</th><th className="num">Títulos</th></tr></thead>
          <tbody>{ordenadas.map((l, i) => (
            <tr key={l.nome} className={l.humano ? 'font-semibold' : ''}>
              <td className="num text-faint">{i + 1}</td>
              <td><button type="button" className="text-left hover:text-gold hover:underline" onClick={() => setAberto(l)}>{l.nome}</button>{l.atual && <span className="ml-1.5 text-[10.5px] text-gold">{l.atual}</span>}</td>
              <td className="text-[12px] text-dim">{l.times.join(', ') || '–'}</td>
              <td className="num">{l.total.t}</td>
              <td className="num text-dim">{l.real && l.real.t ? rec(l.real) : '–'}</td>
              <td className="num">{l.jogo.t ? rec(l.jogo) : '–'}</td>
              <td className="num font-semibold">{rec(l.total)}</td>
              <td className="num">{(l.total.pct * 100).toFixed(1)}</td>
              <td className="num">{l.total.pv}</td>
              <td className="num">{l.jogo.titulos || '–'}</td>
            </tr>))}</tbody></table>
      </div>
      <p className="px-4 py-2 text-[11.5px] text-faint">Retrospecto real desde 1999 (fonte: nflverse) somado às temporadas jogadas aqui. Vitórias em playoffs no jogo são contadas pela fase alcançada. Clique no nome para ver a carreira.</p>
    </Panel></>
  );
}

const rec = (x: { v: number; d: number; e: number }) => `${x.v}-${x.d}${x.e ? `-${x.e}` : ''}`;

function CartaoTecnico({ l, onClose }: { l: LinhaTecnico; onClose: () => void }) {
  const { st } = useGame();
  const g = st.game!;
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const temps = temporadasDoTecnico(g, l.nome);
  const team = (id: string) => g.teams.find(t => t.id === id);
  const atual = g.teams.find(t => t.sigla === l.atual);
  const melhor = [...temps].sort((a, b) => b.v - a.v || (b.pf - b.pc) - (a.pf - a.pc))[0];
  const staff = g.staff.find(m => m.funcao === 'Técnico Principal' && m.nome === l.nome);
  return (
    <div className="card-backdrop fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto p-3 sm:items-center sm:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="ct-name" className="player-card relative w-full max-w-[680px] overflow-hidden rounded-xl border border-line bg-panel" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-4 border-b border-line2 py-4 pl-5 pr-14" style={{ borderTop: `5px solid ${atual?.cor ?? 'var(--color-line)'}` }}>
          {atual ? <TeamCrest cor={atual.cor} cor2={atual.cor2} sigla={atual.sigla} conf={atual.conf} size={48} />
            : <div className="grid h-12 w-12 place-items-center rounded-lg border border-line2 text-[12px] text-faint">sem time</div>}
          <div className="min-w-0">
            <div id="ct-name" className="font-disp text-[24px] font-extrabold leading-tight">{l.nome}</div>
            <div className="text-[12.5px] text-dim">
              {atual ? `Head coach de ${atual.cidade} ${atual.nome}` : 'Sem time no momento'}
              {staff && l.times.length > 1 ? `, passou por ${l.times.join(', ')}` : ''}{l.humano ? ' (você)' : ''}
            </div>
          </div>
          <button ref={close} type="button" aria-label="Fechar cartão" className="absolute right-3 top-3 btn btn-sm btn-ghost" onClick={onClose}>✕</button>
        </div>
        <div className="grid grid-cols-2 gap-px border-b border-line2 bg-line2 sm:grid-cols-4">
          {[
            ['Total', rec(l.total), `${(l.total.pct * 100).toFixed(1)}%`],
            ['Real (até 2025)', l.real?.t ? rec(l.real) : '–', l.real?.t ? `${l.real.t} temporadas` : 'sem passagem na NFL real'],
            ['No jogo', l.jogo.t ? rec(l.jogo) : '–', `${qtd(l.jogo.t, 'temporada')}, ${l.jogo.playoffs} nos playoffs`],
            ['Playoffs', `${l.total.pv} V`, l.jogo.titulos ? `${qtd(l.jogo.titulos, 'título')} aqui` : 'nenhum título aqui'],
          ].map(([k, v, s]) => (
            <div key={k} className="bg-panel px-4 py-3">
              <div className="text-[11.5px] text-faint">{k}</div>
              <div className="font-disp text-[20px] font-bold">{v}</div>
              <div className="text-[11.5px] text-dim">{s}</div>
            </div>
          ))}
        </div>
        <div className="space-y-4 px-5 py-4">
          {temps.length === 0 ? <p className="text-[13px] text-faint">Ainda não completou uma temporada neste jogo.</p> : <>
            <div>
              <div className="mb-1 text-[12.5px] font-semibold text-dim">Vitórias por temporada</div>
              <LineChart x={temps.map(t => t.ano)} height={170} yMin={0} yMax={17} refY={8.5} refLabel="campanha .500"
                series={[{ name: 'Vitórias', color: SERIES[0], values: temps.map(t => t.v) }]}
                xTitle={i => `${temps[i].ano}, ${team(temps[i].teamId)?.sigla ?? ''}: ${rec(temps[i])}, ${temps[i].fase}`} />
            </div>
            {melhor && <p className="text-[12.5px] text-dim">Melhor campanha: <b className="text-ink">{rec(melhor)}</b> em {melhor.ano} com {team(melhor.teamId)?.sigla} ({melhor.fase.toLowerCase()}).</p>}
            <div className="max-h-[260px] overflow-y-auto">
              <table className="tbl"><thead><tr><th>Ano</th><th>Time</th><th className="num">Campanha</th><th className="num">PF</th><th className="num">PC</th><th>Fim</th></tr></thead>
                <tbody>{[...temps].reverse().map(t => {
                  const tm = team(t.teamId);
                  return (
                    <tr key={`${t.ano}-${t.teamId}`} className={t.titulo ? 'font-semibold' : ''}>
                      <td>{t.ano}</td>
                      <td>{tm && <span className="inline-flex items-center gap-1.5"><TeamCrest cor={tm.cor} cor2={tm.cor2} sigla={tm.sigla} conf={tm.conf} size={16} />{tm.sigla}</span>}</td>
                      <td className="num">{rec(t)}</td><td className="num">{t.pf}</td><td className="num">{t.pc}</td>
                      <td className={t.titulo ? 'text-gold' : 'text-dim'}>{t.titulo ? '🏆 ' : ''}{t.fase}</td>
                    </tr>);
                })}</tbody></table>
            </div>
          </>}
        </div>
      </div>
    </div>
  );
}

export function RecordsScreen() {
  const { st } = useGame();
  const g = st.game!;
  const R = g.recordes ?? { temporada: {}, jogo: {} };
  const team = (id: string) => g.teams.find(t => t.id === id);

  const Row = ({ label, m, nfl, jogo }: { label: string; m?: RecordMark; nfl: { v: number; nome: string; ano: number }; jogo?: boolean }) => {
    const t = m && team(m.teamId);
    const pct = m ? Math.min(100, (m.v / nfl.v) * 100) : 0;
    const bateu = m && m.v > nfl.v;
    return (
      <tr>
        <td><b>{label}</b></td>
        <td>
          {m && t ? (
            <span className="inline-flex items-center gap-2">
              <TeamCrest cor={t.cor} cor2={t.cor2} sigla={t.sigla} conf={t.conf} size={18} />
              <span>{m.nome}</span>
              <span className="text-faint">{m.ano}{jogo && m.semana ? `, sem. ${m.semana}` : ''}</span>
            </span>
          ) : <span className="text-faint">Ainda sem marca</span>}
        </td>
        <td className={`num ${bateu ? 'text-grass font-bold' : ''}`}>{m ? fmt(m.v) : '–'}</td>
        <td className="min-w-[110px]">
          <div className="h-1.5 rounded-full bg-[rgb(var(--ink-rgb)_/_0.1)]">
            <div className={`h-1.5 rounded-full ${bateu ? 'bg-grass' : 'bg-gold'}`} style={{ width: `${pct}%` }} />
          </div>
        </td>
        <td className="num">{fmt(nfl.v)}</td>
        <td className="text-dim">{nfl.nome} ({nfl.ano})</td>
      </tr>
    );
  };

  const h = g.historico?.[g.userTeam];
  const leaders: [string, HistoryLeader | null | undefined][] = h ? [
    ['Jardas de passe', h.allTimeLeaders.passingYds], ['TD de passe', h.allTimeLeaders.passingTds],
    ['Jardas de corrida', h.allTimeLeaders.rushYds], ['TD de corrida', h.allTimeLeaders.rushTds],
    ['Jardas de recepção', h.allTimeLeaders.receivingYds], ['Sacks', h.allTimeLeaders.sacks], ['Tackles', h.allTimeLeaders.tackles],
  ] : [];

  return (
    <div className="space-y-5">
      <Panel title="Recordes da liga em uma temporada" pad={false}>
        <div className="overflow-x-auto">
          <table className="tbl"><thead><tr><th>Marca</th><th>Recordista na liga</th><th className="num">Valor</th><th>Rumo ao recorde da NFL</th><th className="num">NFL</th><th>Dono do recorde real</th></tr></thead>
            <tbody>{SEASON_STATS.map(x => <Row key={x.k} label={x.label} m={R.temporada[x.k]} nfl={x.nfl} />)}</tbody></table>
        </div>
      </Panel>
      <Panel title="Recordes da liga em um jogo" pad={false}>
        <div className="overflow-x-auto">
          <table className="tbl"><thead><tr><th>Marca</th><th>Recordista na liga</th><th className="num">Valor</th><th>Rumo ao recorde da NFL</th><th className="num">NFL</th><th>Dono do recorde real</th></tr></thead>
            <tbody>{GAME_STATS.map(x => <Row key={x.k} label={x.label} m={R.jogo[x.k]} nfl={x.nfl} jogo />)}</tbody></table>
        </div>
      </Panel>
      <Panel title="Melhores temporadas da franquia" pad={false}>
        {leaders.length === 0 ? <p className="px-4 py-6 text-[13px] text-faint">Os recordes da franquia aparecem depois da primeira temporada completa.</p> : (
          <table className="tbl"><thead><tr><th>Marca</th><th>Jogador</th><th className="num">Valor</th></tr></thead>
            <tbody>{leaders.map(([l, x]) => <tr key={l}><td><b>{l}</b></td><td>{x?.nome ?? <span className="text-faint">–</span>}</td><td className="num">{x ? fmt(x.valor) : '–'}</td></tr>)}</tbody></table>
        )}
      </Panel>
      <RankingTecnicos />
      <p className="text-[12.5px] text-dim">As marcas da liga contam a partir do início desta carreira (temporada regular e playoffs). Quando alguém supera um recorde real da NFL, a notícia sai no feed.</p>
    </div>
  );
}
