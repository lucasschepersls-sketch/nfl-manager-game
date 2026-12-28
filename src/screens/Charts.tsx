import { qtd } from '../game/texto';
import { sobrenome } from '../game/nome';
import { useEffect, useMemo, useState } from 'react';
import { curvaTemporada, vitoriasAcumuladas, type CurvaTemporada } from '../game/curvas';
import { listSlots, readSlot, type SaveMeta } from '../state/saves';
import { normalizeSave } from '../state/store';
import { useGame } from '../state/store';
import { capHitOf, capUsed, fmtM, playersOf, standings, teamById } from '../game/season';
import { pontosAtaque, pontosDefesa } from '../game/premios';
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

/** Recorte dos gráficos de dispersão: liga toda, só a divisão ou só o seu time (rivais de divisão em destaque). */
type Escopo = 'liga' | 'div' | 'meu';
function useEscopo(g: GameState, chave: string) {
  const [esc, setEsc] = usePersistentState<Escopo>(`graf.esc.${chave}`, 'liga');
  const meu = teamById(g, g.userTeam);
  const rival = (teamId?: string | null) => { if (!teamId || teamId === g.userTeam) return false; const t = teamById(g, teamId); return t.conf === meu.conf && t.div === meu.div; };
  const mantem = (teamId?: string | null) => esc === 'liga' || teamId === g.userTeam || (esc === 'div' && rival(teamId));
  const seletor = (
    <select className="sel" aria-label={`Recorte do gráfico ${chave}`} value={esc} onChange={e => setEsc(e.target.value as Escopo)}>
      <option value="liga">Liga toda</option><option value="div">Minha divisão</option><option value="meu">Só meu time</option>
    </select>);
  const legenda = [{ name: 'Seu time', color: SERIES[0], kind: 'dot' as const }, { name: 'Rivais de divisão', color: SERIES[1], kind: 'dot' as const }, ...(esc === 'liga' ? [{ name: 'Resto da liga', color: 'var(--series-neutral)', kind: 'dot' as const }] : [])];
  return { esc, rival, mantem, seletor, legenda };
}

/** Salário × OVR: quem rende acima do que ganha fica abaixo da linha tracejada. */
function SalarioOvr({ g }: { g: GameState }) {
  const { dispatch } = useGame();
  const [pos, setPos] = usePersistentState<Pos>('graf.pos', 'WR');
  const esc = useEscopo(g, 'salário');
  const pts = g.players.filter(p => p.pos === pos && p.ovr >= 55 && p.teamId && esc.mantem(p.teamId)).map(p => ({
    id: p.id, x: p.ovr, y: capHitOf(p), label: p.nome, sub: `${teamById(g, p.teamId!).sigla} · ${p.idade} anos · ${qtd(p.contrato, 'ano')}`, mine: p.teamId === g.userTeam, rival: esc.rival(p.teamId),
    onClick: () => dispatch({ type: 'OPEN_CARD', playerId: p.id }),
  }));
  const meus = pts.filter(p => p.mine);
  return (
    <Panel title="Salário × OVR" right={<div className="flex gap-1.5">{esc.seletor}
      <select className="sel" aria-label="Posição do gráfico de salário" value={pos} onChange={e => setPos(e.target.value as Pos)}>
        {POS.map(p => <option key={p} value={p}>{p}</option>)}
      </select></div>}>
      <div className="mb-2"><Legend items={[...esc.legenda, { name: 'Salário típico pela nota', color: 'rgb(var(--ink-rgb) / .45)', kind: 'dash' }]} /></div>
      <Scatter pts={pts} xName="OVR" yName="Cap hit" fmtY={v => fmtM(v)} />
      <p className="mt-1 text-[12px] text-faint">Abaixo da linha: rende mais do que ganha. Clique num ponto para abrir o jogador.{meus.length ? ` Seus ${pos}: ${meus.map(p => `${sobrenome(p.label)} ${p.x}/${fmtM(p.y)}`).join(', ')}.` : ''}</p>
    </Panel>
  );
}

/** Estatística da temporada × salário: quem produz acima da linha rende mais do que custa. */
const METRICAS: { k: keyof PlayerStats | 'prod'; label: string; pos: Pos[] }[] = [
  { k: 'prod', label: 'Produção total (pontos)', pos: ['QB', 'RB', 'WR', 'TE', 'DL', 'LB', 'CB', 'S'] },
  { k: 'py', label: 'Jardas de passe', pos: ['QB'] }, { k: 'ptd', label: 'TDs de passe', pos: ['QB'] },
  { k: 'ry', label: 'Jardas corridas', pos: ['RB', 'QB'] }, { k: 'rtd', label: 'TDs corridos', pos: ['RB'] },
  { k: 'recYds', label: 'Jardas recebidas', pos: ['WR', 'TE', 'RB'] }, { k: 'rec', label: 'Recepções', pos: ['WR', 'TE', 'RB'] }, { k: 'recTD', label: 'TDs recebidos', pos: ['WR', 'TE'] },
  { k: 'sacks', label: 'Sacks', pos: ['DL', 'LB'] }, { k: 'tackles', label: 'Tackles', pos: ['LB', 'S', 'CB', 'DL'] },
  { k: 'intDef', label: 'Interceptações', pos: ['CB', 'S', 'LB'] }, { k: 'passesDefended', label: 'Passes defendidos', pos: ['CB', 'S'] },
  { k: 'fgM', label: 'Field goals certos', pos: ['K'] }, { k: 'puntYds', label: 'Jardas de punt', pos: ['P'] },
];
function ProducaoSalario({ g }: { g: GameState }) {
  const { dispatch } = useGame();
  const [mk, setMk] = usePersistentState<string>('graf.prodMetrica', 'prod');
  const m = METRICAS.find(x => x.k === mk) ?? METRICAS[0];
  const [pos, setPos] = usePersistentState<Pos | 'todas'>('graf.prodPos', 'todas');
  const posOk = pos === 'todas' || m.pos.includes(pos) ? pos : 'todas';
  const valor = (p: Player) => m.k === 'prod' ? (['DL', 'LB', 'CB', 'S'].includes(p.pos) ? pontosDefesa(p.stats) : pontosAtaque(p.stats)) : p.stats[m.k as keyof PlayerStats];
  const esc = useEscopo(g, 'produção');
  const pts = useMemo(() => g.players
    .filter(p => p.teamId && esc.mantem(p.teamId) && p.stats.jogos > 0 && (posOk === 'todas' ? m.pos.includes(p.pos) : p.pos === posOk))
    .map(p => ({ p, v: Math.round(valor(p) * 10) / 10 })).filter(x => x.v > 0)
    .map(({ p, v }) => ({
      id: p.id, x: capHitOf(p), y: v, label: p.nome, sub: `${p.pos} · ${teamById(g, p.teamId!).sigla} · ${p.stats.jogos} jogos · OVR ${p.ovr}`, mine: p.teamId === g.userTeam, rival: esc.rival(p.teamId),
      onClick: () => dispatch({ type: 'OPEN_CARD', playerId: p.id }),
    })), [g, m, posOk, esc.esc]); // eslint-disable-line react-hooks/exhaustive-deps
  // custo-benefício: produção por $1M de cap (mínimo de 1M para não premiar salário simbólico)
  const custo = [...pts].map(p => ({ ...p, r: p.y / Math.max(1, p.x) })).sort((a, b) => b.r - a.r);
  const fmtV = (v: number) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v * 10) / 10);
  return (
    <Panel title={`${m.label} × Salário`} right={
      <div className="flex gap-1.5">{esc.seletor}
        <select className="sel" aria-label="Estatística comparada ao salário" value={m.k} onChange={e => setMk(e.target.value)}>
          {METRICAS.map(x => <option key={x.k} value={x.k}>{x.label}</option>)}
        </select>
        <select className="sel" aria-label="Posição comparada ao salário" value={posOk} onChange={e => setPos(e.target.value as Pos | 'todas')}>
          <option value="todas">Todas ({m.pos.join('/')})</option>
          {m.pos.map(p => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>}>
      <div className="mb-2"><Legend items={[...esc.legenda, { name: 'Produção esperada pelo salário', color: 'rgb(var(--ink-rgb) / .45)', kind: 'dash' }]} /></div>
      <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
        <Scatter pts={pts} xName="Cap hit" yName={m.label} fmtX={v => fmtM(v)} fmtY={fmtV} trend="linear" />
        <div className="text-[12.5px]">
          <div className="mb-1 font-semibold text-dim">Melhor custo-benefício</div>
          <ol className="space-y-1">
            {custo.slice(0, 6).map((p, i) => (
              <li key={p.id} className={`flex items-baseline gap-1.5 ${p.mine ? 'font-bold text-goldhi' : ''}`}>
                <span className="w-4 text-faint">{i + 1}.</span>
                <button className="player-link truncate" onClick={p.onClick}>{p.label}</button>
                <span className="ml-auto whitespace-nowrap tabular-nums text-dim">{fmtV(p.r)}/$1M</span>
              </li>
            ))}
          </ol>
          {(() => { const meus = custo.filter(p => p.mine); return meus.length ? <p className="mt-2 text-faint">Seu melhor: {meus[0].label} ({custo.indexOf(meus[0]) + 1}º de {custo.length}).</p> : null; })()}
        </div>
      </div>
      <p className="mt-1 text-[12px] text-faint">Acima da linha: produz mais do que o salário sugere. Clique num ponto para abrir o jogador.</p>
    </Panel>
  );
}

/** Folha salarial × resultado: quem tira mais vitórias (ou pontos) de cada dólar. */
function FolhaResultado({ g }: { g: GameState }) {
  const [y, setY] = usePersistentState<'v' | 'pts' | 'saldo'>('graf.folhaY', 'v');
  const tab = useMemo(() => new Map(standings(g).map(r => [r.teamId, r])), [g]);
  const nomeY = { v: 'Vitórias', pts: 'Pontos feitos', saldo: 'Saldo de pontos (+100)' }[y];
  const pts = g.teams.map(t => {
    const r = tab.get(t.id);
    const val = !r ? 0 : y === 'v' ? r.v + r.e * 0.5 : y === 'pts' ? r.pf : r.net + 100;
    return { id: t.id, x: Math.round(capUsed(g, t.id) * 10) / 10, y: Math.max(0, val), label: `${t.cidade} ${t.nome}`, sub: r ? `${r.v}-${r.d}${r.e ? `-${r.e}` : ''} · saldo ${r.net >= 0 ? '+' : ''}${r.net}` : '', mine: t.id === g.userTeam };
  });
  const jogou = pts.some(p => p.y > 0);
  return (
    <Panel title={`Folha × ${nomeY}`} right={
      <select className="sel" aria-label="Medida do resultado" value={y} onChange={e => setY(e.target.value as typeof y)}>
        <option value="v">Vitórias</option><option value="pts">Pontos feitos</option><option value="saldo">Saldo de pontos</option>
      </select>}>
      {jogou ? <Scatter pts={pts} xName="Folha (cap usado)" yName={nomeY} fmtX={v => fmtM(v)} trend="linear" height={260} />
        : <p className="text-[13px] text-faint">Aparece depois dos primeiros jogos da temporada regular.</p>}
      <p className="mt-1 text-[12px] text-faint">Cada ponto é um time. Acima da linha: resultado melhor do que a folha sugere.</p>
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

/** Idade × produção: curva de envelhecimento por posição (histórico real + temporadas simuladas). */
function IdadeProducao({ g }: { g: GameState }) {
  const [pos, setPos] = usePersistentState<Pos>('graf.idadePos', 'RB');
  // curva de envelhecimento pelo método do delta: variação média do OVR do MESMO jogador de um ano para o outro
  // (evita o viés de sobrevivência: só os bons chegam velhos, então a média simples por idade não cai)
  const dados = useMemo(() => {
    const off = g.settings.fase === 'OFF' ? 1 : 0;
    const acc = new Map<string, { s: number; n: number }>();
    const add = (k: string, v: number) => { const e = acc.get(k) ?? { s: 0, n: 0 }; e.s += v; e.n++; acc.set(k, e); };
    for (const p of [...g.players, ...g.faPool]) {
      const hs = [...(p.hist ?? [])].sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < hs.length; i++) {
        if (hs[i][0] !== hs[i - 1][0] + 1) continue;
        const idade = p.idade - off - (g.settings.temporada - hs[i][0]);
        if (idade < 22 || idade > 38) continue;
        const d = hs[i][2] - hs[i - 1][2];
        add(`${p.pos}|${idade}`, d); add(`*|${idade}`, d);
      }
    }
    const serie = (k: string) => { let c = 0, parou = false; return IDADES.map(i => {
      if (i === IDADES[0]) return 0;
      const e = acc.get(`${k}|${i}`); if (parou || !e || e.n < 4) { parou = true; return null; }
      c += e.s / e.n; return Math.round(c * 10) / 10;
    }); };
    return { pos: serie(pos), liga: serie('*'), n: IDADES.reduce((a, i) => a + (acc.get(`${pos}|${i}`)?.n ?? 0), 0) };
  }, [g, pos]);
  const vals = dados.pos.flatMap((v, i) => v == null ? [] : [{ v, idade: IDADES[i] }]);
  const pico = vals.length ? vals.reduce((a, b) => (b.v > a.v ? b : a)) : null;
  const queda = pico ? vals.find(x => x.idade > pico.idade && x.v <= pico.v - 3) : undefined;
  const meus = queda ? playersOf(g, g.userTeam).filter(p => p.pos === pos && p.idade >= queda.idade - 1) : [];
  return (
    <Panel title="Idade × produção" right={
      <select className="sel" aria-label="Posição do gráfico de idade" value={pos} onChange={e => setPos(e.target.value as Pos)}>
        {POS.map(p => <option key={p} value={p}>{p}</option>)}
      </select>}>
      <div className="mb-2"><Legend items={[{ name: pos, color: SERIES[0] }, { name: 'Todas as posições', color: 'var(--series-neutral)', kind: 'dash' }]} /></div>
      {vals.length >= 3 ? <>
        <LineChart x={IDADES} height={220} fmt={v => `${v > 0 ? '+' : ''}${v.toFixed(0)}`} refY={0} xTitle={i => `${IDADES[i]} anos`}
          series={[{ name: pos, color: SERIES[0], values: dados.pos }, { name: 'Todas', color: 'var(--series-neutral)', values: dados.liga, dash: true }]} />
        <p className="mt-1 text-[12px] text-faint">
          {pico && `Pico aos ${pico.idade} anos (+${pico.v.toFixed(0)} sobre os 21). `}
          {queda ? `A queda de 3+ pontos começa por volta dos ${queda.idade}.` : 'Sem queda clara na faixa com dados.'}
          {meus.length > 0 && ` No seu elenco, perto ou depois disso: ${meus.map(p => `${sobrenome(p.nome)} (${p.idade})`).join(', ')}.`}
          {` Variação média do OVR do mesmo jogador de um ano para o outro, somada desde os 21 (${dados.n} pares de temporadas de ${pos}).`}
        </p>
      </> : <p className="text-[13px] text-faint">Poucos dados para esta posição.</p>}
    </Panel>
  );
}
const IDADES = Array.from({ length: 18 }, (_, i) => 21 + i);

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

/** Esta temporada contra uma temporada passada (deste save) ou contra outro save. */
function Comparar({ g, slotId }: { g: GameState; slotId: string | null }) {
  const [saves, setSaves] = useState<SaveMeta[]>([]);
  const [alvo, setAlvo] = usePersistentState<string>('graf.comparar', '');
  const [metrica, setMetrica] = usePersistentState<'v' | 's'>('graf.compMetrica', 'v');
  const [doSave, setDoSave] = useState<CurvaTemporada | null>(null);
  useEffect(() => { listSlots().then(l => setSaves(l.filter(m => m.id !== slotId))); }, [slotId]);
  const atual = useMemo(() => curvaTemporada(g), [g]);
  const passadas = (g.curvas ?? []).filter(c => c.temporada !== g.settings.temporada).slice().reverse();
  useEffect(() => {
    setDoSave(null);
    if (!alvo.startsWith('save:')) return;
    readSlot(alvo.slice(5)).then(raw => {
      const og = raw ? normalizeSave(raw) : null;
      if (!og) return;
      const c = curvaTemporada(og);
      const ult = og.curvas?.[og.curvas.length - 1];
      const usar = c.pf.length ? c : ult;
      if (usar) setDoSave({ ...usar, rotulo: `${teamById(og, usar.teamId).sigla} ${usar.temporada} (outro save)` });
    });
  }, [alvo]);
  const outra: CurvaTemporada | null = alvo.startsWith('t:')
    ? passadas.find(c => `t:${c.temporada}` === alvo) ?? null
    : doSave;
  const serie = (c: CurvaTemporada) => metrica === 'v' ? vitoriasAcumuladas(c) : (() => { let t = 0; return c.pf.map((p, i) => (t += p - c.pa[i])); })();
  const a = serie(atual), b = outra ? serie(outra) : [];
  const n = Math.max(a.length, b.length);
  const pad = (v: number[]) => Array.from({ length: n }, (_, i) => v[i] ?? null);
  const rotOutra = outra ? (outra.rotulo ?? `${teamById(g, outra.teamId).sigla} ${outra.temporada}`) : '';
  return (
    <Panel title="Comparar temporadas" right={outra ? <Legend items={[{ name: `${g.settings.temporada} (atual)`, color: SERIES[0] }, { name: rotOutra, color: SERIES[1] }]} /> : undefined}>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px]">
        <select className="btn btn-sm bg-panel" aria-label="Comparar com" value={alvo} onChange={e => setAlvo(e.target.value)}>
          <option value="">Escolha com o que comparar…</option>
          {passadas.length > 0 && <optgroup label="Este save">{passadas.map(c => <option key={c.temporada} value={`t:${c.temporada}`}>{teamById(g, c.teamId).sigla} {c.temporada}</option>)}</optgroup>}
          {saves.length > 0 && <optgroup label="Outros saves">{saves.map(m => <option key={m.id} value={`save:${m.id}`}>{m.rotulo ? `${m.rotulo} · ` : ''}{m.teamId.toUpperCase()} {m.temporada}</option>)}</optgroup>}
        </select>
        <div className="flex gap-1">
          <button className={`btn btn-sm ${metrica === 'v' ? 'btn-gold' : ''}`} onClick={() => setMetrica('v')}>Vitórias acumuladas</button>
          <button className={`btn btn-sm ${metrica === 's' ? 'btn-gold' : ''}`} onClick={() => setMetrica('s')}>Saldo acumulado</button>
        </div>
      </div>
      {!outra
        ? <p className="text-[13px] text-faint">{passadas.length || saves.length ? 'Escolha uma temporada passada ou outro save para sobrepor à atual.' : 'Termine uma temporada (ou crie outro save) para comparar.'}</p>
        : <LineChart x={Array.from({ length: n }, (_, i) => `J${i + 1}`)} height={190}
            series={[{ name: `${g.settings.temporada}`, color: SERIES[0], values: pad(a) }, { name: rotOutra, color: SERIES[1], values: pad(b) }]}
            refY={metrica === 's' ? 0 : undefined} xTitle={i => `Jogo ${i + 1}`} fmt={v => metrica === 'v' ? String(v) : `${v > 0 ? '+' : ''}${Math.round(v)}`} />}
    </Panel>
  );
}

export default function ChartsScreen() {
  const { st } = useGame();
  const g = st.game!;
  return (
    <div className="space-y-4">
      <Temporada g={g} />
      <Comparar g={g} slotId={st.slotId} />
      <div className="grid gap-4 xl:grid-cols-2">
        <Lideres g={g} />
        <CapPorPosicao g={g} />
      </div>
      <SalarioOvr g={g} />
      <ProducaoSalario g={g} />
      <FolhaResultado g={g} />
      <IdadeProducao g={g} />
      <div className="grid gap-4 xl:grid-cols-2">
        <Historico g={g} />
        <DraftPorRodada g={g} />
      </div>
    </div>
  );
}
