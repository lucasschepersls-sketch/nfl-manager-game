import { useMemo } from 'react';
import { useGame } from '../state/store';
import { capHitOf, fmtM, playersOf, teamById } from '../game/season';
import { Panel } from '../components/ui';
import { usePersistentState } from '../state/persist';
import { BarRows, Columns, Legend, LineChart, Scatter, SERIES } from '../components/charts';
import type { GameState, Player, PlayerStats, Pos } from '../game/types';

const POS: Pos[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K', 'P'];
const LIDERES: { k: keyof PlayerStats; label: string }[] = [
  { k: 'py', label: 'Jardas de passe' }, { k: 'ptd', label: 'TDs de passe' }, { k: 'ry', label: 'Jardas corridas' },
  { k: 'recYds', label: 'Jardas recebidas' }, { k: 'recTD', label: 'TDs recebidos' }, { k: 'sacks', label: 'Sacks' },
  { k: 'tackles', label: 'Tackles' }, { k: 'intDef', label: 'Interceptações' },
];
const pct = (v: number) => `${v.toFixed(0)}%`;

/** Pontos feitos e sofridos do seu time, semana a semana. */
function Temporada({ g }: { g: GameState }) {
  const jogos = g.matches.filter(m => m.jogada && m.fase !== 'PRE' && (m.casa === g.userTeam || m.fora === g.userTeam)).sort((a, b) => a.rodada - b.rodada);
  const linhas = jogos.map(m => {
    const casa = m.casa === g.userTeam;
    const pf = (casa ? m.placarCasa : m.placarFora) ?? 0, pa = (casa ? m.placarFora : m.placarCasa) ?? 0;
    return { m, pf, pa, opp: teamById(g, casa ? m.fora : m.casa).sigla, casa, res: pf > pa ? 'V' : pf < pa ? 'D' : 'E' };
  });
  const media = (l: number[]) => l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0;
  return (
    <Panel title="Sua temporada, semana a semana" right={<Legend items={[{ name: 'Pontos feitos', color: SERIES[0] }, { name: 'Pontos sofridos', color: SERIES[1] }]} />}>
      {linhas.length ? <>
        <LineChart x={linhas.map(l => l.m.fase === 'REG' ? `S${l.m.rodada}` : 'PO')}
          series={[{ name: 'Feitos', color: SERIES[0], values: linhas.map(l => l.pf) }, { name: 'Sofridos', color: SERIES[1], values: linhas.map(l => l.pa) }]}
          yMin={0} xTitle={i => `${linhas[i].m.fase === 'REG' ? `Semana ${linhas[i].m.rodada}` : 'Playoffs'} · ${linhas[i].casa ? 'vs' : '@'} ${linhas[i].opp}`}
          note={i => <div className="mt-1 text-[11px] text-dim">{linhas[i].res === 'V' ? 'Vitória' : linhas[i].res === 'D' ? 'Derrota' : 'Empate'}</div>} />
        <div className="mt-2 flex flex-wrap gap-1">
          {linhas.map((l, i) => <span key={i} title={`${l.casa ? 'vs' : '@'} ${l.opp} ${l.pf}-${l.pa}`}
            className={`tag !px-1.5 font-mono ${l.res === 'V' ? 'border-grass/60 text-grass' : l.res === 'D' ? 'border-blood/60 text-blood' : 'text-dim'}`}>{l.res} {l.opp}</span>)}
        </div>
        <p className="mt-2 text-[12px] text-faint">Média: {media(linhas.map(l => l.pf)).toFixed(1)} feitos · {media(linhas.map(l => l.pa)).toFixed(1)} sofridos por jogo.</p>
      </> : <p className="text-[13px] text-faint">Os gráficos da temporada aparecem depois da primeira partida.</p>}
    </Panel>
  );
}

/** Quanto do teto vai para cada posição, contra a média da liga. */
function CapPorPosicao({ g }: { g: GameState }) {
  const rows = useMemo(() => {
    const share = (teamId: string) => {
      const ros = playersOf(g, teamId);
      const tot = ros.reduce((a, p) => a + capHitOf(p), 0) || 1;
      return Object.fromEntries(POS.map(pos => [pos, (ros.filter(p => p.pos === pos).reduce((a, p) => a + capHitOf(p), 0) / tot) * 100])) as Record<Pos, number>;
    };
    const meu = share(g.userTeam);
    const todos = g.teams.map(t => share(t.id));
    return POS.map(pos => ({ key: pos, label: pos, value: meu[pos], marker: todos.reduce((a, s) => a + s[pos], 0) / todos.length, mine: true,
      sub: `${pos}: ${fmtM(playersOf(g, g.userTeam).filter(p => p.pos === pos).reduce((a, p) => a + capHitOf(p), 0))}` }));
  }, [g]);
  return (
    <Panel title="Cap por posição" right={<Legend items={[{ name: 'Seu time (% da folha)', color: SERIES[0], kind: 'rect' }, { name: 'Média da liga', color: 'var(--color-ink)' }]} />}>
      <BarRows rows={rows} fmt={pct} markerName="média da liga" />
    </Panel>
  );
}

/** Salário × OVR: quem rende acima do que ganha fica abaixo da linha tracejada. */
function SalarioOvr({ g }: { g: GameState }) {
  const { dispatch } = useGame();
  const [pos, setPos] = usePersistentState<Pos>('graf.pos', 'WR');
  const pts = g.players.filter(p => p.pos === pos && p.ovr >= 55).map(p => ({
    id: p.id, x: p.ovr, y: capHitOf(p), label: p.nome, sub: `${teamById(g, p.teamId!).sigla} · ${p.idade} anos · ${p.contrato} ano(s)`, mine: p.teamId === g.userTeam,
    onClick: () => dispatch({ type: 'OPEN_CARD', playerId: p.id }),
  }));
  const meus = pts.filter(p => p.mine);
  return (
    <Panel title="Salário × OVR" right={
      <select className="sel" aria-label="Posição do gráfico de salário" value={pos} onChange={e => setPos(e.target.value as Pos)}>
        {POS.map(p => <option key={p} value={p}>{p}</option>)}
      </select>}>
      <div className="mb-2"><Legend items={[{ name: 'Seu time', color: SERIES[0], kind: 'dot' }, { name: 'Resto da liga', color: 'var(--series-neutral)', kind: 'dot' }, { name: 'Salário típico pela nota', color: 'rgb(var(--ink-rgb) / .45)', kind: 'dash' }]} /></div>
      <Scatter pts={pts} xName="OVR" yName="Cap hit" fmtY={v => fmtM(v)} />
      <p className="mt-1 text-[12px] text-faint">Abaixo da linha: rende mais do que ganha. Clique num ponto para abrir o jogador.{meus.length ? ` Seus ${pos}: ${meus.map(p => `${p.label.split(' ').slice(-1)[0]} ${p.x}/${fmtM(p.y)}`).join(', ')}.` : ''}</p>
    </Panel>
  );
}

/** Líderes da liga numa estatística, com os seus em destaque. */
function Lideres({ g }: { g: GameState }) {
  const { dispatch } = useGame();
  const [k, setK] = usePersistentState<keyof PlayerStats>('graf.lider', 'py');
  const top = [...g.players].filter(p => (p.stats[k] as number) > 0).sort((a, b) => (b.stats[k] as number) - (a.stats[k] as number)).slice(0, 12);
  return (
    <Panel title="Líderes da liga" right={
      <select className="sel" aria-label="Estatística dos líderes" value={k} onChange={e => setK(e.target.value as keyof PlayerStats)}>
        {LIDERES.map(l => <option key={l.k} value={l.k}>{l.label}</option>)}
      </select>}>
      {top.length ? <BarRows fmt={v => Number.isInteger(v) ? v.toLocaleString('pt-BR') : v.toFixed(1)} rows={top.map((p: Player) => ({
        key: p.id, value: p.stats[k] as number, mine: p.teamId === g.userTeam, sub: p.nome,
        label: <button className="truncate text-left hover:underline" onClick={() => dispatch({ type: 'OPEN_CARD', playerId: p.id })}>{p.nome} <span className="text-faint">{teamById(g, p.teamId!).sigla}</span></button>,
      }))} /> : <p className="text-[13px] text-faint">Sem estatísticas nesta temporada ainda.</p>}
    </Panel>
  );
}

/** Acerto do draft: % dos draftados no jogo que viraram titulares, por rodada. */
function DraftPorRodada({ g }: { g: GameState }) {
  const rows = useMemo(() => {
    const todos = [...g.players, ...g.faPool].filter(p => p.draft && p.draft.ano < g.settings.temporada);
    const acerto = (l: Player[]) => l.length ? (l.filter(p => p.status === 'TIT' || p.ovr >= 72).length / l.length) * 100 : 0;
    return [1, 2, 3, 4, 5, 6, 7].map(r => {
      const liga = todos.filter(p => p.draft!.round === r), meus = liga.filter(p => p.draft!.teamId === g.userTeam);
      return { key: String(r), label: `${r}ª rodada`, value: acerto(liga), marker: meus.length ? acerto(meus) : undefined, sub: `${liga.length} escolhas na liga, ${meus.length} suas.` };
    });
  }, [g]);
  const n = rows.reduce((a, r) => a + Number(r.sub.split(' ')[0]), 0);
  return (
    <Panel title="Acerto do draft por rodada" right={<Legend items={[{ name: 'Liga', color: 'var(--series-neutral)', kind: 'rect' }, { name: 'Seu time', color: 'var(--color-ink)' }]} />}>
      {n ? <>
        <BarRows rows={rows} fmt={pct} max={100} markerName="seu time" />
        <p className="mt-2 text-[12px] text-faint">Acerto = virou titular ou chegou a OVR 72+. Conta só os drafts jogados no save ({n} escolhas).</p>
      </> : <p className="text-[13px] text-faint">Aparece depois do primeiro draft jogado no save.</p>}
    </Panel>
  );
}

/** Vitórias e saldo de pontos por temporada da sua franquia. */
function Historico({ g }: { g: GameState }) {
  const seasons = [...(g.historico?.[g.userTeam]?.seasons ?? [])].sort((a, b) => a.temporada - b.temporada);
  if (seasons.length < 1) return (
    <Panel title="Histórico da franquia"><p className="text-[13px] text-faint">Aparece depois da primeira temporada completa.</p></Panel>
  );
  return (
    <Panel title="Histórico da franquia" right={<Legend items={[{ name: 'Vitórias', color: SERIES[0] }, { name: 'Campanha .500', color: 'rgb(var(--ink-rgb) / .45)', kind: 'dash' }]} />}>
      <LineChart x={seasons.map(s => s.temporada)} series={[{ name: 'Vitórias', color: SERIES[0], values: seasons.map(s => s.vitorias) }]}
        yMin={0} yMax={17} refY={8.5} height={170}
        note={i => { const s = seasons[i]; return <div className="mt-1 text-[11px] text-dim">{s.vitorias}-{s.derrotas}{s.empates ? `-${s.empates}` : ''}{s.superBowl ? ' · campeão' : s.playoffs ? ' · playoffs' : ''}</div>; }} />
      <div className="mb-1 mt-3 text-[12px] text-faint">Saldo de pontos por temporada</div>
      <Columns x={seasons.map(s => s.temporada)} values={seasons.map(s => s.pf - s.pc)} height={120} />
    </Panel>
  );
}

export default function ChartsScreen() {
  const { st } = useGame();
  const g = st.game!;
  return (
    <div className="space-y-4">
      <Temporada g={g} />
      <div className="grid gap-4 xl:grid-cols-2">
        <Lideres g={g} />
        <CapPorPosicao g={g} />
      </div>
      <SalarioOvr g={g} />
      <div className="grid gap-4 xl:grid-cols-2">
        <Historico g={g} />
        <DraftPorRodada g={g} />
      </div>
    </div>
  );
}
